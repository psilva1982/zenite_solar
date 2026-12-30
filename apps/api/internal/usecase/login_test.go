package usecase

import (
	"crypto/sha256"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// loginFixture is an installation where nobody has logged in yet.
type loginFixture struct {
	*world
	stationID *int64
}

func newLoginFixture(t *testing.T) *loginFixture {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.token = domain.SolarmanToken{AccessToken: "solarman-token", ExpiresAt: at(29, 10, 0).AddDate(0, 0, 60)}
	w.gateway.devices = w.plants.devices
	*w.accounts = memoryAccounts{}
	*w.plants = memoryPlants{}
	return &loginFixture{world: w}
}

func (f *loginFixture) login() *Login {
	return NewLogin(f.gateway, f.accounts, f.sessions, f.plants, f.clock.Now, "me@example.com", f.stationID)
}

func (f *loginFixture) auth() *Sessions {
	return NewSessions(f.sessions, f.accounts, f.phones, f.clock.Now)
}

func TestLoginRejectsOtherEmailWithoutCallingSolarman(t *testing.T) {
	f := newLoginFixture(t)

	_, err := f.login().Execute(t.Context(), "other@example.com", "secret")
	require.ErrorIs(t, err, domain.ErrInvalidCredentials)
	assert.Empty(t, f.gateway.takeCalls())

	_, err = f.login().Execute(t.Context(), " ME@Example.com ", "secret")
	require.NoError(t, err)
	assert.Contains(t, f.gateway.takeCalls(), "login me@example.com")
}

func TestLoginStoresOnlyHash(t *testing.T) {
	f := newLoginFixture(t)

	issued, err := f.login().Execute(t.Context(), "me@example.com", "secret")

	require.NoError(t, err)
	assert.Regexp(t, `^[A-Za-z0-9_-]{43}$`, issued.Token)
	assert.Equal(t, f.gateway.token.ExpiresAt, issued.ExpiresAt)
	hash := sha256.Sum256([]byte(issued.Token))
	assert.Equal(t, map[string]time.Time{string(hash[:]): issued.ExpiresAt}, f.sessions.rows)
	assert.Equal(t, memoryAccounts{email: "me@example.com", token: f.gateway.token, found: true}, *f.accounts)
}

func TestLoginWithWrongPasswordStoresNothing(t *testing.T) {
	f := newLoginFixture(t)
	f.gateway.err = domain.ErrInvalidCredentials

	_, err := f.login().Execute(t.Context(), "me@example.com", "wrong")

	require.ErrorIs(t, err, domain.ErrInvalidCredentials)
	assert.False(t, f.accounts.found)
	assert.Empty(t, f.sessions.rows)
}

func TestFirstLoginSavesPlant(t *testing.T) {
	second := domain.PlantState{Plant: domain.Plant{SolarmanID: 900, Name: "Sítio"}}

	f := newLoginFixture(t)
	f.gateway.states = append(f.gateway.states, second)
	_, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	assert.EqualValues(t, 895, f.plants.plant.SolarmanID)
	assert.Equal(t, f.gateway.devices, f.plants.devices)
	assert.Contains(t, f.gateway.takeCalls(), "devices 895")

	f = newLoginFixture(t)
	f.gateway.states = append(f.gateway.states, second)
	f.stationID = ptr(int64(900))
	_, err = f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	assert.Equal(t, "Sítio", f.plants.plant.Name)
}

func TestLoginWithoutPlantStoresNothing(t *testing.T) {
	for name, prepare := range map[string]func(*loginFixture){
		"empty account":   func(f *loginFixture) { f.gateway.states = nil },
		"unknown station": func(f *loginFixture) { f.stationID = ptr(int64(1)) },
	} {
		t.Run(name, func(t *testing.T) {
			f := newLoginFixture(t)
			prepare(f)

			_, err := f.login().Execute(t.Context(), "me@example.com", "secret")

			require.ErrorIs(t, err, domain.ErrNoPlant)
			assert.False(t, f.plants.found)
			assert.False(t, f.accounts.found)
			assert.Empty(t, f.sessions.rows)
		})
	}
}

func TestSecondLoginKeepsFirstSession(t *testing.T) {
	f := newLoginFixture(t)
	phone, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	f.gateway.takeCalls()

	browser, err := f.login().Execute(t.Context(), "me@example.com", "secret")

	require.NoError(t, err)
	assert.Equal(t, []string{"login me@example.com", "state"}, f.gateway.takeCalls(),
		"the plant is already known, so the only extra call checks the previous token")
	for _, session := range []IssuedSession{phone, browser} {
		got, err := f.auth().Authenticate(t.Context(), session.Token)
		require.NoError(t, err)
		assert.Equal(t, domain.Session{Email: "me@example.com", ExpiresAt: session.ExpiresAt}, got)
	}

	require.NoError(t, f.auth().Logout(t.Context(), phone.Token))
	_, err = f.auth().Authenticate(t.Context(), phone.Token)
	require.ErrorIs(t, err, domain.ErrSessionExpired)
	_, err = f.auth().Authenticate(t.Context(), browser.Token)
	require.NoError(t, err)
}

// After a password change, a lost device must not stay logged in just because the new login
// arrived before any request showed that the previous token was refused.
func TestLoginAfterPasswordChangeEndsTheOtherSessions(t *testing.T) {
	for name, failure := range map[string]error{
		"previous token refused":     domain.ErrSessionExpired,
		"previous token not checked": domain.ErrQuotaExhausted,
		"previous token sees no plant, as Solarman documents for a wrong token": nil,
	} {
		t.Run(name, func(t *testing.T) {
			f := newLoginFixture(t)
			lost, err := f.login().Execute(t.Context(), "me@example.com", "old password")
			require.NoError(t, err)
			f.gateway.token.AccessToken = "new-token"
			f.gateway.refusedToken, f.gateway.refusal = "solarman-token", failure

			current, err := f.login().Execute(t.Context(), "me@example.com", "new password")

			require.NoError(t, err)
			_, err = f.auth().Authenticate(t.Context(), lost.Token)
			require.ErrorIs(t, err, domain.ErrSessionExpired)
			_, err = f.auth().Authenticate(t.Context(), current.Token)
			require.NoError(t, err)
		})
	}
}

func TestLoginRemovesExpiredSessions(t *testing.T) {
	f := newLoginFixture(t)
	f.sessions.rows["old"] = f.clock.now.Add(-time.Hour)

	_, err := f.login().Execute(t.Context(), "me@example.com", "secret")

	require.NoError(t, err)
	assert.NotContains(t, f.sessions.rows, "old")
	assert.Len(t, f.sessions.rows, 1)
}

func TestAuthenticateExpired(t *testing.T) {
	f := newLoginFixture(t)
	issued, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)

	for _, token := range []string{"", "unknown"} {
		_, err = f.auth().Authenticate(t.Context(), token)
		require.ErrorIs(t, err, domain.ErrSessionExpired)
	}
	f.clock.now = issued.ExpiresAt
	_, err = f.auth().Authenticate(t.Context(), issued.Token)
	require.ErrorIs(t, err, domain.ErrSessionExpired)
}

func TestRevokeAllAfterPasswordChange(t *testing.T) {
	f := newLoginFixture(t)
	phone, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	browser, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)

	require.NoError(t, f.auth().RevokeAll(t.Context()))

	for _, session := range []IssuedSession{phone, browser} {
		_, err := f.auth().Authenticate(t.Context(), session.Token)
		require.ErrorIs(t, err, domain.ErrSessionExpired)
	}
}

func TestRegisterPushDevice(t *testing.T) {
	f := newLoginFixture(t)
	issued, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)

	require.NoError(t, f.auth().RegisterPushDevice(t.Context(), issued.Token, "ExponentPushToken[a]"))

	hash := sha256.Sum256([]byte(issued.Token))
	assert.Equal(t, []memoryDevice{
		{pushToken: "ExponentPushToken[a]", session: string(hash[:]), registeredAt: f.clock.now},
	}, f.phones.rows)
}

// loginWithPhone opens a session and registers a phone for it.
func (f *loginFixture) loginWithPhone(t *testing.T, pushToken string) IssuedSession {
	t.Helper()
	issued, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	require.NoError(t, f.auth().RegisterPushDevice(t.Context(), issued.Token, pushToken))
	return issued
}

func (f *loginFixture) phoneList(t *testing.T) []PushDevice {
	t.Helper()
	devices, err := f.phones.List(t.Context(), f.clock.now)
	require.NoError(t, err)
	return devices
}

func TestLogoutForgetsThePhone(t *testing.T) {
	f := newLoginFixture(t)
	phone := f.loginWithPhone(t, "ExponentPushToken[a]")
	f.loginWithPhone(t, "ExponentPushToken[b]")

	require.NoError(t, f.auth().Logout(t.Context(), phone.Token))

	assert.Equal(t, []PushDevice{{PushToken: "ExponentPushToken[b]", SessionValid: true}}, f.phoneList(t))

	// The phones are still there to be told that the access ended.
	require.NoError(t, f.auth().RevokeAll(t.Context()))

	assert.Equal(t, []PushDevice{{PushToken: "ExponentPushToken[b]"}}, f.phoneList(t))
}

func TestLogoutKeepsTheSessionWhileThePhoneCannotBeRemoved(t *testing.T) {
	f := newLoginFixture(t)
	phone := f.loginWithPhone(t, "ExponentPushToken[a]")
	f.phones.removeErr = errors.New("database is down")

	require.ErrorIs(t, f.auth().Logout(t.Context(), phone.Token), f.phones.removeErr)

	_, err := f.auth().Authenticate(t.Context(), phone.Token)
	require.NoError(t, err)
}

func TestSettingsUpdate(t *testing.T) {
	store := &memorySettings{domain.Settings{TariffPerKWh: 0.95, RefreshInterval: 5 * time.Minute}}
	settings := NewSettings(store)
	want := domain.Settings{TariffPerKWh: 1.1, RefreshInterval: 10 * time.Minute}

	updated, err := settings.Update(t.Context(), want)
	require.NoError(t, err)
	assert.Equal(t, want, updated)

	got, err := settings.Get(t.Context())
	require.NoError(t, err)
	assert.Equal(t, want, got)
}

// Without the inverter, its screen would stay empty forever.
func TestLoginLooksForAMissingInverterAgain(t *testing.T) {
	f := newLoginFixture(t)
	devices := f.gateway.devices
	f.gateway.devices = nil
	_, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)
	require.Empty(t, f.plants.devices)

	f.gateway.devices = devices
	_, err = f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)

	assert.Equal(t, devices, f.plants.devices)
	assert.Equal(t, "Casa", f.plants.plant.Name)
}

func TestLoginWorksWhileTheInverterCannotBeFound(t *testing.T) {
	f := newLoginFixture(t)
	f.gateway.devices = nil
	_, err := f.login().Execute(t.Context(), "me@example.com", "secret")
	require.NoError(t, err)

	f.gateway.failing = map[string]error{"devices": domain.ErrSolarmanUnavailable}
	_, err = f.login().Execute(t.Context(), "me@example.com", "secret")

	require.NoError(t, err)
}

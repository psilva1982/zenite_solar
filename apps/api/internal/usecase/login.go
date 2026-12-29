package usecase

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// IssuedSession carries the token, which exists only here: the API keeps its hash.
type IssuedSession struct {
	Token     string
	ExpiresAt time.Time
}

// Login exchanges the Solarman credentials for a session of this API.
type Login struct {
	gateway      SolarmanGateway
	accounts     AccountStore
	sessions     SessionStore
	plants       PlantStore
	clock        Clock
	allowedEmail string
	stationID    *int64
}

func NewLogin(
	g SolarmanGateway, a AccountStore, s SessionStore, p PlantStore, clock Clock, allowedEmail string, stationID *int64,
) *Login {
	return &Login{
		gateway: g, accounts: a, sessions: s, plants: p, clock: clock, allowedEmail: allowedEmail, stationID: stationID,
	}
}

// Execute logs in. The session expires together with the Solarman token of this login.
func (u *Login) Execute(ctx context.Context, email, password string) (IssuedSession, error) {
	if !strings.EqualFold(strings.TrimSpace(email), u.allowedEmail) {
		return IssuedSession{}, domain.ErrInvalidCredentials
	}
	token, err := u.gateway.Login(ctx, u.allowedEmail, password)
	if err != nil {
		return IssuedSession{}, err
	}
	if err := u.endSessionsOfOldPassword(ctx); err != nil {
		return IssuedSession{}, err
	}
	if err := u.ensurePlant(ctx, token.AccessToken); err != nil {
		return IssuedSession{}, err
	}
	if err := u.accounts.Save(ctx, u.allowedEmail, token); err != nil {
		return IssuedSession{}, err
	}

	now := u.clock()
	if err := u.sessions.DeleteExpired(ctx, now); err != nil {
		return IssuedSession{}, err
	}
	issued := IssuedSession{Token: newSessionToken(), ExpiresAt: token.ExpiresAt}
	if err := u.sessions.Create(ctx, hashToken(issued.Token), now, issued.ExpiresAt); err != nil {
		return IssuedSession{}, err
	}
	return issued, nil
}

// endSessionsOfOldPassword ends the other sessions unless Solarman still accepts the
// previous token. A password change invalidates that token, but this login is about to
// replace it, and then nothing else would reveal that the older sessions must end. When the
// check itself fails, they end too: the other devices only have to log in again.
func (u *Login) endSessionsOfOldPassword(ctx context.Context) error {
	_, previous, found, err := u.accounts.Get(ctx)
	if err != nil || !found {
		return err
	}
	// An empty list does not prove anything: Solarman documents it for a wrong token.
	plants, err := u.gateway.ListPlants(ctx, previous.AccessToken)
	if err == nil && len(plants) > 0 {
		return nil
	}
	return u.sessions.DeleteAll(ctx)
}

// ensurePlant stores the plant and its devices in the first login. The next ones only look
// for the inverter if it is missing.
func (u *Login) ensurePlant(ctx context.Context, accessToken string) error {
	plant, devices, found, err := u.plants.Get(ctx)
	if err != nil || found && inverterSerial(devices) != "" {
		return err
	}
	if found {
		devices, err := u.gateway.ListDevices(ctx, accessToken, plant.SolarmanID)
		if err != nil || len(devices) == 0 {
			return ignoreUnavailable(err)
		}
		return u.plants.Save(ctx, plant, devices)
	}
	states, err := u.gateway.ListPlants(ctx, accessToken)
	if err != nil {
		return err
	}
	for _, state := range states {
		if u.stationID != nil && state.Plant.SolarmanID != *u.stationID {
			continue
		}
		devices, err := u.gateway.ListDevices(ctx, accessToken, state.Plant.SolarmanID)
		if err != nil {
			return err
		}
		return u.plants.Save(ctx, state.Plant, devices)
	}
	return domain.ErrNoPlant
}

// ignoreUnavailable drops the errors that only mean that optional data is missing.
func ignoreUnavailable(err error) error {
	if _, ok := staleReason(err); ok {
		return nil
	}
	return err
}

func newSessionToken() string {
	random := make([]byte, 32)
	_, _ = rand.Read(random) // never fails: it crashes the program instead
	return base64.RawURLEncoding.EncodeToString(random)
}

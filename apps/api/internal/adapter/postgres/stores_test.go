package postgres

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func TestMigrateIsIdempotent(t *testing.T) {
	applied, err := Migrate(t.Context(), databaseURL)

	require.NoError(t, err)
	assert.Zero(t, applied)
}

func TestAccountRoundTrip(t *testing.T) {
	resetDatabase(t)
	store := NewAccountStore(pool)

	_, _, found, err := store.Get(t.Context())
	require.NoError(t, err)
	assert.False(t, found)

	require.NoError(t, store.Save(t.Context(), "old@example.com", domain.SolarmanToken{AccessToken: "old", ExpiresAt: instant}))
	expires := instant.Add(time.Hour)
	require.NoError(t, store.Save(t.Context(), "me@example.com", domain.SolarmanToken{AccessToken: "new", ExpiresAt: expires}))

	email, token, found, err := store.Get(t.Context())
	require.NoError(t, err)
	assert.True(t, found)
	assert.Equal(t, "me@example.com", email)
	assert.Equal(t, "new", token.AccessToken)
	requireSameInstant(t, expires, token.ExpiresAt)
}

func TestSessionLifecycle(t *testing.T) {
	resetDatabase(t)
	store := NewSessionStore(pool)
	phone, browser, old := []byte("phone"), []byte("browser"), []byte("old")
	require.NoError(t, store.Create(t.Context(), phone, instant, instant.Add(time.Hour)))
	require.NoError(t, store.Create(t.Context(), browser, instant, instant.Add(time.Hour)))
	require.NoError(t, store.Create(t.Context(), old, instant.Add(-time.Hour), instant))
	found := func(hash []byte) bool {
		_, found, err := store.Find(t.Context(), hash)
		require.NoError(t, err)
		return found
	}

	expiresAt, ok, err := store.Find(t.Context(), phone)
	require.NoError(t, err)
	assert.True(t, ok)
	requireSameInstant(t, instant.Add(time.Hour), expiresAt)
	assert.False(t, found([]byte("unknown")))

	require.NoError(t, store.DeleteExpired(t.Context(), instant))
	assert.False(t, found(old))
	assert.True(t, found(phone))

	require.NoError(t, store.Delete(t.Context(), phone))
	assert.False(t, found(phone))
	assert.True(t, found(browser), "logging out of one device must keep the others")

	require.NoError(t, store.DeleteAll(t.Context()))
	assert.False(t, found(browser))
}

func TestSettingsDefaults(t *testing.T) {
	resetDatabase(t)

	settings, err := NewSettingsStore(pool).Get(t.Context())

	require.NoError(t, err)
	assert.Equal(t, domain.Settings{TariffPerKWh: 0.95, RefreshInterval: 5 * time.Minute}, settings)
}

func TestSettingsRoundTrip(t *testing.T) {
	resetDatabase(t)
	store := NewSettingsStore(pool)
	want := domain.Settings{TariffPerKWh: 1.0325, RefreshInterval: 15 * time.Minute}

	require.NoError(t, store.Save(t.Context(), want))

	got, err := store.Get(t.Context())
	require.NoError(t, err)
	assert.Equal(t, want, got)
}

func TestPlantSaveReplacesDevices(t *testing.T) {
	resetDatabase(t)
	store := NewPlantStore(pool)
	_, _, found, err := store.Get(t.Context())
	require.NoError(t, err)
	assert.False(t, found)

	full := domain.Plant{
		SolarmanID: 895, Name: "Casa", CapacityKWp: ptr(5.5), Timezone: "America/Sao_Paulo",
		Latitude: ptr(-23.55), Longitude: ptr(-46.63), StartedAt: &instant,
	}
	inverter := domain.Device{SolarmanID: 1, SerialNumber: "INV", Type: domain.DeviceInverter}
	collector := domain.Device{SolarmanID: 2, SerialNumber: "COL", Type: domain.DeviceCollector}
	require.NoError(t, store.Save(t.Context(), full, []domain.Device{inverter, collector}))

	plant, devices, found, err := store.Get(t.Context())
	require.NoError(t, err)
	assert.True(t, found)
	requireSameInstant(t, instant, *plant.StartedAt)
	plant.StartedAt = full.StartedAt
	assert.Equal(t, full, plant)
	assert.Equal(t, []domain.Device{inverter, collector}, devices)

	bare := domain.Plant{SolarmanID: 896, Name: "Nova"}
	require.NoError(t, store.Save(t.Context(), bare, []domain.Device{collector}))

	plant, devices, _, err = store.Get(t.Context())
	require.NoError(t, err)
	assert.Equal(t, bare, plant)
	assert.Equal(t, []domain.Device{collector}, devices)
}

func TestEnergyRoundTrip(t *testing.T) {
	resetDatabase(t)
	store := NewEnergyStore(pool)
	day := func(n int) domain.Date { return domain.Date{Year: 2026, Month: time.December, Day: n} }
	require.NoError(t, store.Upsert(t.Context(), domain.GranularityDay, []domain.EnergyPoint{
		{Start: day(3), EnergyKWh: ptr(3.5)},
		{Start: day(1), EnergyKWh: ptr(1.5), Closed: true},
		{Start: day(2)},
		{Start: day(4), EnergyKWh: ptr(4.5)},
	}, instant))
	require.NoError(t, store.Upsert(t.Context(), domain.GranularityMonth, []domain.EnergyPoint{{Start: day(1), EnergyKWh: ptr(99.0)}}, instant))
	later := instant.Add(time.Hour)
	require.NoError(t, store.Upsert(t.Context(), domain.GranularityDay, []domain.EnergyPoint{{Start: day(3), EnergyKWh: ptr(7.0), Closed: true}}, later))
	require.NoError(t, store.Upsert(t.Context(), domain.GranularityDay, nil, later), "an answer may have nothing to store")

	got, err := store.List(t.Context(), domain.GranularityDay, day(1), day(3))

	require.NoError(t, err)
	require.Len(t, got, 3)
	assert.Equal(t, domain.EnergyPoint{Start: day(1), EnergyKWh: ptr(1.5), Closed: true}, got[0].Point)
	assert.Equal(t, domain.EnergyPoint{Start: day(2)}, got[1].Point)
	assert.Equal(t, domain.EnergyPoint{Start: day(3), EnergyKWh: ptr(7.0), Closed: true}, got[2].Point)
	requireSameInstant(t, instant, got[0].FetchedAt)
	requireSameInstant(t, later, got[2].FetchedAt)
}

func TestCurveSaveReplacesSamples(t *testing.T) {
	resetDatabase(t)
	store := NewCurveStore(pool)
	day := domain.Date{Year: 2026, Month: time.December, Day: 29}
	missing, err := store.Get(t.Context(), day)
	require.NoError(t, err)
	assert.Nil(t, missing)

	save := func(measuredAt *time.Time, closed bool, samples ...domain.PowerSample) {
		require.NoError(t, store.Save(t.Context(), domain.Reading[domain.DayCurve]{
			Value:     domain.DayCurve{Day: day, Samples: samples, Closed: closed},
			Freshness: domain.Freshness{MeasuredAt: measuredAt, FetchedAt: instant},
		}))
	}
	save(&instant, false,
		domain.PowerSample{At: instant.Add(5 * time.Minute), PowerKW: 2}, domain.PowerSample{At: instant, PowerKW: 1})

	got, err := store.Get(t.Context(), day)
	require.NoError(t, err)
	assert.Equal(t, day, got.Value.Day)
	assert.False(t, got.Value.Closed)
	requireSameInstant(t, instant, *got.Freshness.MeasuredAt)
	require.Len(t, got.Value.Samples, 2)
	requireSameInstant(t, instant, got.Value.Samples[0].At)
	assert.InDelta(t, 2.0, got.Value.Samples[1].PowerKW, 1e-9)

	save(nil, true, domain.PowerSample{At: instant, PowerKW: 9})

	got, err = store.Get(t.Context(), day)
	require.NoError(t, err)
	assert.True(t, got.Value.Closed)
	assert.Nil(t, got.Freshness.MeasuredAt)
	require.Len(t, got.Value.Samples, 1)
	assert.InDelta(t, 9.0, got.Value.Samples[0].PowerKW, 1e-9)
}

func TestSnapshotRoundTrip(t *testing.T) {
	resetDatabase(t)
	store := NewSnapshotStore(pool)
	want := domain.InverterReading{
		State: domain.DeviceOnline, SerialNumber: "INV",
		Strings: []domain.StringReading{{Name: "DC1", Voltage: ptr(312.4)}},
	}
	var got domain.InverterReading
	freshness, err := store.Get(t.Context(), "inverter", "", &got)
	require.NoError(t, err)
	assert.Nil(t, freshness)

	require.NoError(t, store.Save(t.Context(), "inverter", "", domain.InverterReading{}, domain.Freshness{FetchedAt: instant}))
	later := instant.Add(time.Hour)
	require.NoError(t, store.Save(t.Context(), "inverter", "", want, domain.Freshness{MeasuredAt: &instant, FetchedAt: later}))
	require.NoError(t, store.Save(t.Context(), "inverter", "2026-12", domain.InverterReading{}, domain.Freshness{FetchedAt: instant}))

	freshness, err = store.Get(t.Context(), "inverter", "", &got)
	require.NoError(t, err)
	assert.Equal(t, want, got)
	requireSameInstant(t, instant, *freshness.MeasuredAt)
	requireSameInstant(t, later, freshness.FetchedAt)
}

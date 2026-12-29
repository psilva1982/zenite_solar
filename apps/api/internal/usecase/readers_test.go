package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func TestConnectionNeedsAValidAccount(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	got, err := w.connector.Current(t.Context())
	require.NoError(t, err)
	assert.Equal(t, Connection{Token: "abc", Plant: w.plants.plant, InverterSerial: "INV"}, got)

	w.accounts.token.ExpiresAt = at(29, 10, 0)
	_, err = w.connector.Current(t.Context())
	require.ErrorIs(t, err, domain.ErrSessionExpired)

	w.accounts.found = false
	_, err = w.connector.Current(t.Context())
	require.ErrorIs(t, err, domain.ErrSessionExpired)
}

func TestStateTTL(t *testing.T) {
	cases := map[string]struct {
		start time.Time
		ttl   time.Duration
	}{
		"day":   {at(29, 10, 0), 5 * time.Minute},
		"night": {at(29, 20, 0), time.Hour},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			w := newWorld(t, tc.start)
			read := func() []string {
				_, err := w.plantReader.State(t.Context())
				require.NoError(t, err)
				return w.gateway.takeCalls()
			}
			require.Equal(t, []string{"state"}, read())

			w.clock.advance(tc.ttl - time.Second)
			assert.Empty(t, read())
			w.clock.advance(time.Second)
			assert.Equal(t, []string{"state"}, read())
		})
	}
}

func TestStateReadsThePlantOfTheAccount(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	other := domain.PlantState{Plant: domain.Plant{SolarmanID: 1, Name: "Outra"}}
	w.gateway.states = append([]domain.PlantState{other}, w.gateway.states...)

	got, err := w.plantReader.State(t.Context())

	require.NoError(t, err)
	assert.Equal(t, "Casa", got.Value.Plant.Name)
	assert.Equal(t, got.Value.MeasuredAt, got.Freshness.MeasuredAt)

	w = newWorld(t, at(29, 10, 0))
	w.gateway.states = nil
	_, err = w.plantReader.State(t.Context())
	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
}

func TestIsNight(t *testing.T) {
	for clock, want := range map[time.Time]bool{
		at(29, 4, 59): true, at(29, 5, 0): false, at(29, 18, 59): false, at(29, 19, 0): true, at(29, 0, 0): true,
	} {
		assert.Equal(t, want, isNight(clock.UTC(), saoPaulo), clock)
	}
}

func TestCurveReopenedAtNight(t *testing.T) {
	w := newWorld(t, at(29, 14, 0))
	today := date(2026, time.December, 29)
	w.gateway.samples[today] = []domain.PowerSample{{At: at(29, 13, 55), PowerKW: 3}}
	read := func() (domain.Reading[domain.DayCurve], []string) {
		got, err := w.curveReader.Day(t.Context(), today)
		require.NoError(t, err)
		return got, w.gateway.takeCalls()
	}
	got, calls := read()
	require.ElementsMatch(t, []string{"state", "curve 2026-12-29"}, calls)
	assert.Equal(t, at(29, 13, 55), *got.Freshness.MeasuredAt)

	w.clock.now = at(29, 20, 0)
	w.measuredAt(at(29, 18, 42))
	w.gateway.samples[today] = append(w.gateway.samples[today], domain.PowerSample{At: at(29, 18, 42), PowerKW: 0})
	got, calls = read()
	assert.ElementsMatch(t, []string{"state", "curve 2026-12-29"}, calls)
	assert.Len(t, got.Value.Samples, 2)
	assert.False(t, got.Value.Closed)

	w.clock.now = at(29, 21, 0)
	got, calls = read()
	assert.Equal(t, []string{"state"}, calls, "nothing was measured since the last fetch")
	assert.False(t, got.Freshness.Stale)
}

func TestCurveOfClosedDayIsNeverFetchedAgain(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	yesterday := date(2026, time.December, 28)

	got, err := w.curveReader.Day(t.Context(), yesterday)
	require.NoError(t, err)
	assert.True(t, got.Value.Closed)
	assert.ElementsMatch(t, []string{"state", "curve 2026-12-28"}, w.gateway.takeCalls())

	w.clock.advance(5 * time.Hour)
	w.measuredAt(w.clock.now)
	_, err = w.curveReader.Day(t.Context(), yesterday)
	require.NoError(t, err)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestDependentIsStaleWhenStateIsStale(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	today := date(2026, time.December, 29)
	_, err := w.curveReader.Day(t.Context(), today)
	require.NoError(t, err)
	_, err = w.energyReader.Days(t.Context(), today)
	require.NoError(t, err)
	w.gateway.takeCalls()
	w.gateway.err = domain.ErrQuotaExhausted

	w.clock.advance(10 * time.Minute)
	curve, err := w.curveReader.Day(t.Context(), today)
	require.NoError(t, err)
	assert.False(t, curve.Freshness.Stale, "still valid")

	w.clock.advance(10 * time.Minute)
	curve, err = w.curveReader.Day(t.Context(), today)
	require.NoError(t, err)
	days, err := w.energyReader.Days(t.Context(), today)
	require.NoError(t, err)

	for _, freshness := range []domain.Freshness{curve.Freshness, days.Freshness} {
		assert.True(t, freshness.Stale)
		assert.Equal(t, domain.StaleQuotaExhausted, freshness.StaleReason)
		assert.Equal(t, at(29, 10, 0), freshness.FetchedAt)
	}
	for _, call := range w.gateway.takeCalls() {
		assert.Equal(t, "state", call)
	}
}

func TestDaysFetchesFromFirstOpenDay(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.storeEnergy(t, domain.GranularityDay, true, at(28, 6, 0), daysOf(time.December, 1, 27)...)
	w.gateway.energy[energyKey{domain.GranularityDay, date(2026, time.December, 28)}] = 24.1

	got, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"state", "day 2026-12-28 to 2026-12-29"}, w.gateway.takeCalls())
	require.Len(t, got.Value, 29)
	assert.Equal(t, date(2026, time.December, 1), got.Value[0].Start)
	assert.InDelta(t, 1.0, *got.Value[0].EnergyKWh, 1e-9)
	assert.InDelta(t, 24.1, *got.Value[27].EnergyKWh, 1e-9)
	assert.Nil(t, got.Value[28].EnergyKWh)
	assert.Equal(t, at(29, 10, 0), got.Freshness.FetchedAt)
	assert.Nil(t, got.Freshness.MeasuredAt)
}

func TestDayClosesAfterLaterMeasurement(t *testing.T) {
	w := newWorld(t, at(29, 6, 15))
	w.measuredAt(at(29, 6, 10))

	got, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.True(t, got.Value[27].Closed)
	assert.False(t, got.Value[28].Closed)

	w = newWorld(t, at(29, 5, 30))
	w.measuredAt(at(28, 18, 42))
	got, err = w.energyReader.Days(t.Context(), date(2026, time.December, 1))
	require.NoError(t, err)
	assert.True(t, got.Value[26].Closed)
	assert.False(t, got.Value[27].Closed, "the collector may still send data of the 28th")
}

func TestDaysStoresMissingDaysAsNull(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))

	got, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))
	require.NoError(t, err)
	require.Len(t, got.Value, 29)
	assert.Nil(t, domain.SumEnergy(got.Value))
	stored, err := w.energies.List(t.Context(), domain.GranularityDay, date(2026, time.December, 1), date(2026, time.December, 31))
	require.NoError(t, err)
	assert.Len(t, stored, 29)
	w.gateway.takeCalls()

	_, err = w.energyReader.Days(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestPastMonthClosedNeverRefetched(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.storeEnergy(t, domain.GranularityDay, true, at(2, 9, 0), daysOf(time.November, 1, 30)...)

	got, err := w.energyReader.Days(t.Context(), date(2026, time.November, 1))

	require.NoError(t, err)
	assert.Len(t, got.Value, 30)
	assert.Equal(t, at(2, 9, 0), got.Freshness.FetchedAt)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestDaysWithoutTodayFallsBackToStored(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.storeEnergy(t, domain.GranularityDay, true, at(28, 6, 0), daysOf(time.December, 1, 28)...)
	_, err := w.plantReader.State(t.Context())
	require.NoError(t, err)
	w.gateway.err = domain.ErrSolarmanUnavailable

	got, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.Len(t, got.Value, 29)
	assert.Nil(t, got.Value[28].EnergyKWh)
	assert.True(t, got.Freshness.Stale)
}

func TestMonthsDerivesOpenMonth(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.energy[energyKey{domain.GranularityMonth, date(2026, time.March, 1)}] = 400
	w.gateway.energy[energyKey{domain.GranularityDay, date(2026, time.December, 2)}] = 20
	w.gateway.energy[energyKey{domain.GranularityDay, date(2026, time.December, 3)}] = 22

	got, err := w.energyReader.Months(t.Context(), 2026)

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"state", "month 2026-01-01 to 2026-11-01", "day 2026-12-01 to 2026-12-29"}, w.gateway.takeCalls())
	require.Len(t, got.Value, 12)
	assert.InDelta(t, 400.0, *got.Value[2].EnergyKWh, 1e-9)
	assert.True(t, got.Value[2].Closed)
	assert.Equal(t, domain.EnergyPoint{Start: date(2026, time.December, 1), EnergyKWh: ptr(42.0)}, got.Value[11])

	_, err = w.energyReader.Months(t.Context(), 2026)
	require.NoError(t, err)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestMonthsInJanuaryHasOnlyTheOpenMonth(t *testing.T) {
	w := newWorld(t, time.Date(2027, time.January, 5, 10, 0, 0, 0, saoPaulo))

	got, err := w.energyReader.Months(t.Context(), 2027)

	require.NoError(t, err)
	assert.Len(t, got.Value, 1)
	assert.ElementsMatch(t, []string{"state", "day 2027-01-01 to 2027-01-05"}, w.gateway.takeCalls())
}

func TestYearsDerivesOpenYear(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.energy[energyKey{domain.GranularityYear, date(2025, time.January, 1)}] = 4800
	w.gateway.energy[energyKey{domain.GranularityMonth, date(2026, time.March, 1)}] = 400

	got, err := w.energyReader.Years(t.Context())

	require.NoError(t, err)
	assert.Contains(t, w.gateway.takeCalls(), "year 2024-01-01 to 2025-01-01")
	assert.Equal(t, []domain.EnergyPoint{
		{Start: date(2024, time.January, 1), Closed: true},
		{Start: date(2025, time.January, 1), EnergyKWh: ptr(4800.0), Closed: true},
		{Start: date(2026, time.January, 1), EnergyKWh: ptr(400.0)},
	}, got.Value)
	assert.Equal(t, at(29, 10, 0), got.Freshness.FetchedAt)
}

func TestYearsWithoutStartDateSkipsEmptyYears(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.plants.plant.StartedAt = nil
	w.gateway.energy[energyKey{domain.GranularityYear, date(2025, time.January, 1)}] = 4800

	got, err := w.energyReader.Years(t.Context())

	require.NoError(t, err)
	require.Len(t, got.Value, 2)
	assert.Equal(t, date(2025, time.January, 1), got.Value[0].Start)
}

func TestBeforeInstallation(t *testing.T) {
	w := newWorld(t, at(29, 10, 0)) // installed on 2024-03-10

	days, err := w.energyReader.Days(t.Context(), date(2024, time.February, 1))
	require.NoError(t, err)
	assert.Len(t, days.Value, 29)
	assert.Nil(t, domain.SumEnergy(days.Value))
	months, err := w.energyReader.Months(t.Context(), 2023)
	require.NoError(t, err)
	assert.Len(t, months.Value, 12)
	curve, err := w.curveReader.Day(t.Context(), date(2024, time.March, 9))
	require.NoError(t, err)
	assert.Empty(t, curve.Value.Samples)
	assert.Empty(t, w.gateway.takeCalls())

	days, err = w.energyReader.Days(t.Context(), date(2024, time.March, 1))
	require.NoError(t, err)
	assert.Len(t, days.Value, 31)
	assert.ElementsMatch(t, []string{"state", "day 2024-03-10 to 2024-03-31"}, w.gateway.takeCalls())
}

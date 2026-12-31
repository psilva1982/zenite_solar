package usecase

import (
	"slices"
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
	w.gateway.samples[yesterday] = []domain.PowerSample{{At: at(28, 10, 0), PowerKW: 2}}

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
	generate := func(w *world) {
		for _, day := range daysOf(time.December, 1, 29) {
			w.gateway.energy[energyKey{domain.GranularityDay, day}] = 20
		}
	}
	w := newWorld(t, at(29, 6, 15))
	generate(w)
	w.measuredAt(at(29, 6, 10))

	got, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.True(t, got.Value[27].Closed)
	assert.False(t, got.Value[28].Closed)

	w = newWorld(t, at(29, 5, 30))
	generate(w)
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
		{Start: date(2024, time.January, 1)}, // a gap closes only after another fetch confirms it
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

// Solarman sometimes answers with success and an empty list.
func TestEmptyAnswerKeepsWhatWasStored(t *testing.T) {
	w := newWorld(t, at(28, 18, 0))
	day := date(2026, time.December, 28)
	samples := []domain.PowerSample{{At: at(28, 10, 0), PowerKW: 2}, {At: at(28, 11, 0), PowerKW: 3}}
	w.gateway.energy[energyKey{domain.GranularityDay, day}] = 24.1
	w.gateway.samples[day] = samples
	read := func() (*float64, domain.Reading[domain.DayCurve]) {
		days, err := w.energyReader.Days(t.Context(), day)
		require.NoError(t, err)
		curve, err := w.curveReader.Day(t.Context(), day)
		require.NoError(t, err)
		return energyOf(days.Value, day), curve
	}
	read()

	delete(w.gateway.energy, energyKey{domain.GranularityDay, day})
	delete(w.gateway.samples, day)
	w.clock.now = at(29, 7, 0)
	w.measuredAt(at(29, 6, 58))
	w.gateway.takeCalls()
	energy, curve := read()
	require.Contains(t, w.gateway.takeCalls(), "curve 2026-12-28")
	require.NotNil(t, energy)
	assert.InDelta(t, 24.1, *energy, 1e-9)
	assert.Equal(t, samples, curve.Value.Samples)
	assert.Equal(t, &samples[1].At, curve.Freshness.MeasuredAt)
	assert.False(t, curve.Value.Closed)

	w.gateway.energy[energyKey{domain.GranularityDay, day}] = 24.3
	w.gateway.samples[day] = append(samples, domain.PowerSample{At: at(28, 12, 0), PowerKW: 1})
	w.clock.now = at(30, 10, 0)
	w.measuredAt(at(30, 9, 58))
	energy, curve = read()
	assert.InDelta(t, 24.3, *energy, 1e-9, "the day was still open")
	assert.Len(t, curve.Value.Samples, 3)
	assert.True(t, curve.Value.Closed)
}

func TestStoredValueClosesEvenIfSolarmanForgetsIt(t *testing.T) {
	w := newWorld(t, at(28, 18, 0))
	day := date(2026, time.December, 28)
	w.gateway.energy[energyKey{domain.GranularityDay, day}] = 24.1
	w.gateway.samples[day] = []domain.PowerSample{{At: at(28, 10, 0), PowerKW: 2}}
	read := func() []string {
		_, err := w.energyReader.Days(t.Context(), day)
		require.NoError(t, err)
		_, err = w.curveReader.Day(t.Context(), day)
		require.NoError(t, err)
		return w.gateway.takeCalls()
	}
	read()
	w.gateway.energy, w.gateway.samples = nil, nil

	for _, day := range []int{29, 30, 31, 32, 33} {
		w.clock.now = at(day, 10, 0)
		w.measuredAt(at(day, 9, 58))
		read()
	}

	stored := w.energies.rows[energyKey{domain.GranularityDay, day}]
	assert.True(t, stored.Point.Closed)
	assert.InDelta(t, 24.1, *stored.Point.EnergyKWh, 1e-9)
	assert.True(t, w.curves.rows[day].Value.Closed)
	assert.Len(t, w.curves.rows[day].Value.Samples, 1)
}

// A gap may be a failure of Solarman, so a second fetch hours later confirms it. After
// that, it must not cost anything else.
func TestGapsOfThePastAreConfirmedOnce(t *testing.T) {
	w := newWorld(t, at(29, 6, 0))
	october := date(2026, time.October, 1)
	w.gateway.energy[energyKey{domain.GranularityDay, october}] = 20
	read := func() []string {
		w.measuredAt(w.clock.now.Add(-time.Minute))
		_, err := w.energyReader.Days(t.Context(), october)
		require.NoError(t, err)
		_, err = w.curveReader.Day(t.Context(), october)
		require.NoError(t, err)
		return slices.DeleteFunc(w.gateway.takeCalls(), func(call string) bool { return call == "state" })
	}
	require.Equal(t, []string{"day 2026-10-01 to 2026-10-31", "curve 2026-10-01"}, read())

	w.clock.advance(5 * time.Hour)
	assert.Empty(t, read())
	w.clock.advance(time.Hour)
	assert.Equal(t, []string{"day 2026-10-02 to 2026-10-31", "curve 2026-10-01"}, read())
	w.clock.advance(24 * time.Hour)
	assert.Empty(t, read())
}

// askedDays reads the days in the two ways that settle them.
var askedDays = map[string]func(t *testing.T, w *world, month domain.Date) []domain.EnergyPoint{
	"Days": func(t *testing.T, w *world, month domain.Date) []domain.EnergyPoint {
		got, err := w.energyReader.Days(t.Context(), month)
		require.NoError(t, err)
		return got.Value
	},
	"AskDays": func(t *testing.T, w *world, month domain.Date) []domain.EnergyPoint {
		got, err := w.energyReader.AskDays(t.Context(), month)
		require.NoError(t, err)
		for _, point := range got.Points {
			missing := !point.Closed && w.gateway.energy[energyKey{domain.GranularityDay, point.Start}] == 0
			assert.Equal(t, missing, slices.Contains(got.Omitted, point.Start), point.Start)
		}
		return got.Points
	},
}

// What was read during the day may be a part of it, however long ago that was.
func TestPartOfADayStaysOpenWhenLeftOut(t *testing.T) {
	december, day := date(2026, time.December, 1), date(2026, time.December, 28)
	for name, ask := range askedDays {
		t.Run(name, func(t *testing.T) {
			w := newWorld(t, at(32, 7, 0))
			w.generate(december, date(2026, time.December, 31), 12)
			w.forget(day)
			w.storeEnergy(t, domain.GranularityDay, false, at(28, 9, 0), day)

			got := ask(t, w, december)[27]

			assert.Equal(t, domain.EnergyPoint{Start: day, EnergyKWh: ptr(1.0)}, got)
		})
	}
	t.Run("curve", func(t *testing.T) {
		w := newWorld(t, at(32, 7, 0))
		samples := []domain.PowerSample{{At: at(28, 8, 55), PowerKW: 2}}
		w.curves.rows[day] = domain.Reading[domain.DayCurve]{
			Value: domain.DayCurve{Day: day, Samples: samples}, Freshness: domain.Freshness{FetchedAt: at(28, 9, 0)},
		}

		got, err := w.curveReader.Day(t.Context(), day)

		require.NoError(t, err)
		assert.Contains(t, w.gateway.takeCalls(), "curve 2026-12-28")
		assert.Equal(t, domain.DayCurve{Day: day, Samples: samples}, got.Value)
	})
}

func TestGapIsFinalOnlyWhenConfirmedHoursLater(t *testing.T) {
	december, gap := date(2026, time.December, 1), date(2026, time.December, 10)
	for name, ask := range askedDays {
		for _, c := range []struct {
			wait   time.Duration
			closed bool
		}{{15 * time.Minute, false}, {24 * time.Hour, true}} {
			t.Run(name+" after "+c.wait.String(), func(t *testing.T) {
				w := newWorld(t, at(20, 12, 0))
				w.generate(december, date(2026, time.December, 21), 12)
				w.forget(gap)
				require.False(t, ask(t, w, december)[9].Closed)
				w.gateway.takeCalls()

				w.clock.advance(c.wait)
				w.measuredAt(w.clock.now.Add(-time.Minute))
				got := ask(t, w, december)[9]

				assert.Contains(t, w.gateway.takeCalls(), "day 2026-12-10 to "+domain.DateOf(w.clock.now, saoPaulo).String())
				assert.Equal(t, domain.EnergyPoint{Start: gap, Closed: c.closed}, got)
			})
		}
	}
	t.Run("AskDays again after 5 minutes", func(t *testing.T) {
		w := newWorld(t, at(20, 12, 0))
		for range 3 {
			assert.False(t, askedDays["AskDays"](t, w, december)[9].Closed)
			w.clock.advance(5 * time.Minute)
		}
	})
}

func TestAskDaysIgnoresTheValidity(t *testing.T) {
	w := newWorld(t, at(29, 12, 0))
	today := date(2026, time.December, 29)
	w.storeEnergy(t, domain.GranularityDay, false, at(29, 11, 59), daysOf(time.December, 1, 29)...)
	w.gateway.energy[energyKey{domain.GranularityDay, today}] = 4.1

	got, err := w.energyReader.AskDays(t.Context(), today)

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"state", "day 2026-12-01 to 2026-12-29"}, w.gateway.takeCalls())
	require.Len(t, got.Points, 29)
	assert.InDelta(t, 4.1, *got.Points[28].EnergyKWh, 1e-9)
	stored, err := w.energies.List(t.Context(), domain.GranularityDay, today, today)
	require.NoError(t, err)
	require.Len(t, stored, 1)
	assert.InDelta(t, 4.1, *stored[0].Point.EnergyKWh, 1e-9)
	assert.Equal(t, at(29, 12, 0), stored[0].FetchedAt)
}

func TestAskDaysTellsWhatWasLeftOut(t *testing.T) {
	today := date(2026, time.December, 29)
	for name, empty := range map[string][]domain.Date{"not in the answer": nil, "without energy in the answer": {today}} {
		t.Run(name, func(t *testing.T) {
			w := newWorld(t, at(29, 12, 0))
			w.storeEnergy(t, domain.GranularityDay, true, at(29, 6, 0), daysOf(time.December, 1, 28)...)
			w.storeDay(t, domain.EnergyPoint{Start: today, EnergyKWh: ptr(4.1)}, at(29, 11, 0))
			w.gateway.empty = empty

			got, err := w.energyReader.AskDays(t.Context(), today)

			require.NoError(t, err)
			assert.Equal(t, []string{"state", "day 2026-12-29 to 2026-12-29"}, w.gateway.takeCalls(), "from the first open day")
			assert.Equal(t, []domain.Date{today}, got.Omitted)
			require.Len(t, got.Points, 29)
			assert.InDelta(t, 4.1, *got.Points[28].EnergyKWh, 1e-9)
		})
	}
}

func TestAskDaysDoesNotReportAFinalGap(t *testing.T) {
	w := newWorld(t, at(29, 12, 0))
	w.storeEnergy(t, domain.GranularityDay, true, at(20, 6, 0), daysOf(time.December, 1, 19)...)
	w.storeEnergy(t, domain.GranularityDay, false, at(28, 6, 0), daysOf(time.December, 20, 28)...)

	got, err := w.energyReader.AskDays(t.Context(), date(2026, time.December, 1))

	require.NoError(t, err)
	assert.Equal(t, daysOf(time.December, 26, 29), got.Omitted)
	assert.True(t, got.Points[19].Closed)
}

// A gap that may still be filled is not stored, so two answers after its 3 days have to confirm it.
func TestAskDaysStoresAGapOnlyAfterItsDaysToArrive(t *testing.T) {
	december, gap := date(2026, time.December, 1), date(2026, time.December, 28)
	w := newWorld(t, at(29, 20, 0))
	w.generate(december, date(2026, time.December, 31), 12)
	w.forget(gap)
	rowAfterAsking := func(now time.Time) *StoredEnergy {
		w.clock.now = now
		w.measuredAt(now.Add(-time.Minute))
		askedDays["AskDays"](t, w, december)
		assert.Equal(t, now, w.energies.rows[energyKey{domain.GranularityDay, domain.DateOf(now, saoPaulo).AddDays(-1)}].FetchedAt)
		if row, isStored := w.energies.rows[energyKey{domain.GranularityDay, gap}]; isStored {
			return &row
		}
		return nil
	}

	for day := 30; day <= 31; day++ {
		assert.Nil(t, rowAfterAsking(at(day, 20, 0)))
	}
	first, second := at(32, 7, 0), at(32, 13, 0)
	assert.Equal(t, &StoredEnergy{Point: domain.EnergyPoint{Start: gap}, FetchedAt: first}, rowAfterAsking(first))
	assert.Equal(t, &StoredEnergy{Point: domain.EnergyPoint{Start: gap, Closed: true}, FetchedAt: second}, rowAfterAsking(second))
}

func TestAskDaysSkipsClosedDays(t *testing.T) {
	w := newWorld(t, at(29, 12, 0))
	w.storeEnergy(t, domain.GranularityDay, true, at(2, 9, 0), daysOf(time.November, 1, 30)...)

	got, err := w.energyReader.AskDays(t.Context(), date(2026, time.November, 1))

	require.NoError(t, err)
	assert.Len(t, got.Points, 30)
	assert.Empty(t, got.Omitted)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestAskDaysFailsInsteadOfOldData(t *testing.T) {
	w := newWorld(t, at(29, 12, 0))
	today := date(2026, time.December, 29)
	w.storeEnergy(t, domain.GranularityDay, false, at(29, 11, 59), daysOf(time.December, 1, 29)...)
	w.gateway.failing = map[string]error{"day": domain.ErrSolarmanUnavailable}

	_, err := w.energyReader.AskDays(t.Context(), today)
	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
	w.gateway.takeCalls()

	w.clock.advance(30 * time.Second)
	_, err = w.energyReader.AskDays(t.Context(), today)

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
	assert.Empty(t, w.gateway.takeCalls())
}

func TestAskDaysNeedsAFreshState(t *testing.T) {
	for _, failure := range []error{domain.ErrSolarmanUnavailable, domain.ErrQuotaExhausted} {
		t.Run(failure.Error(), func(t *testing.T) {
			w := newWorld(t, at(29, 12, 0))
			_, err := w.plantReader.State(t.Context())
			require.NoError(t, err)
			w.gateway.takeCalls()
			w.clock.advance(10 * time.Minute)
			w.gateway.failing = map[string]error{"state": failure}

			_, err = w.energyReader.AskDays(t.Context(), date(2026, time.December, 1))

			require.ErrorIs(t, err, failure)
			assert.Equal(t, []string{"state"}, w.gateway.takeCalls())
		})
	}
}

func TestAskMonths(t *testing.T) {
	month := func(month time.Month) domain.Date { return date(2024, month, 1) }
	w := newWorld(t, at(29, 12, 0)) // installed on 2024-03-10
	w.storeEnergy(t, domain.GranularityMonth, true, at(1, 9, 0), month(time.March))
	for m := time.April; m <= time.November; m++ {
		w.gateway.energy[energyKey{domain.GranularityMonth, month(m)}] = 300
	}

	got, err := w.energyReader.AskMonths(t.Context(), 2024)

	require.NoError(t, err)
	assert.Equal(t, []string{"state", "month 2024-04-01 to 2024-12-01"}, w.gateway.takeCalls())
	require.Len(t, got.Points, 12)
	assert.Equal(t, domain.EnergyPoint{Start: month(time.February), Closed: true}, got.Points[1])
	assert.Equal(t, []domain.Date{month(time.December)}, got.Omitted)

	w.gateway.energy[energyKey{domain.GranularityMonth, month(time.December)}] = 340
	got, err = w.energyReader.AskMonths(t.Context(), 2024)
	require.NoError(t, err)
	assert.Equal(t, []string{"month 2024-12-01 to 2024-12-01"}, w.gateway.takeCalls())
	assert.Equal(t, domain.EnergyPoint{Start: month(time.December), EnergyKWh: ptr(340.0), Closed: true}, got.Points[11])

	_, err = w.energyReader.AskMonths(t.Context(), 2024)
	require.NoError(t, err)
	assert.Empty(t, w.gateway.takeCalls(), "the year is closed")
}

func TestAskDaysIgnoresTheDaysBeforeTheInstallation(t *testing.T) {
	w := newWorld(t, at(29, 12, 0))

	got, err := w.energyReader.AskDays(t.Context(), date(2024, time.March, 1))

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"state", "day 2024-03-10 to 2024-03-31"}, w.gateway.takeCalls())
	require.Len(t, got.Points, 31)
	assert.Equal(t, domain.EnergyPoint{Start: date(2024, time.March, 9), Closed: true}, got.Points[8])
	require.Len(t, got.Omitted, 22)
	assert.Equal(t, date(2024, time.March, 10), got.Omitted[0])

	got, err = w.energyReader.AskDays(t.Context(), date(2024, time.February, 1))

	require.NoError(t, err)
	assert.Len(t, got.Points, 29)
	assert.Empty(t, got.Omitted)
	assert.Empty(t, w.gateway.takeCalls())
}

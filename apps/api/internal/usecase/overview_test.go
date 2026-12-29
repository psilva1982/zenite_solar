package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func (w *world) overview() *GetOverview {
	return NewGetOverview(w.connector, w.plantReader, w.curveReader, w.energyReader, w.inverterReader, w.settings, w.clock.Now)
}

func (w *world) setEnergy(g domain.Granularity, start domain.Date, kwh float64) {
	w.gateway.energy[energyKey{g, start}] = kwh
}

func TestOverviewTodayComparesSameTime(t *testing.T) {
	w := newWorld(t, at(29, 11, 2))
	today, yesterday := date(2026, time.December, 29), date(2026, time.December, 28)
	w.gateway.samples[today] = []domain.PowerSample{{At: at(29, 10, 0), PowerKW: 2}, {At: at(29, 11, 0), PowerKW: 4}} // 3.0 kWh
	w.gateway.samples[yesterday] = []domain.PowerSample{
		{At: at(28, 10, 0), PowerKW: 2}, {At: at(28, 11, 0), PowerKW: 3}, {At: at(28, 12, 0), PowerKW: 9}, // 2.5 kWh until 11:00
	}
	w.setEnergy(domain.GranularityDay, today, 7.7)

	got, err := w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.InDelta(t, 7.7, *got.Today.EnergyKWh, 1e-9, "the energy is the one that Solarman reports")
	assert.InDelta(t, 0.2, *got.Today.ChangeRatio, 1e-9)
	assert.Equal(t, domain.StatusGenerating, got.Status)
	assert.Equal(t, "Casa", got.Plant.Name)
	assert.InDelta(t, 3.2, *got.State.Value.PowerKW, 1e-9)
	assert.Len(t, got.Curve.Value.Samples, 2)
	assert.Equal(t, at(29, 11, 2), got.Today.Freshness.FetchedAt)
	assert.InDelta(t, 0.95, got.TariffPerKWh, 1e-9)
}

func TestOverviewDoesNotCompareASingleSample(t *testing.T) {
	w := newWorld(t, at(29, 11, 2))
	w.gateway.samples[date(2026, time.December, 29)] = []domain.PowerSample{{At: at(29, 11, 0), PowerKW: 4}}
	w.gateway.samples[date(2026, time.December, 28)] = []domain.PowerSample{{At: at(28, 10, 0), PowerKW: 2}, {At: at(28, 11, 0), PowerKW: 3}}

	got, err := w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.Nil(t, got.Today.ChangeRatio, "one sample has no area, and would read as -100%")
}

func TestOverviewMonthComparesSameDay(t *testing.T) {
	cases := map[string]struct {
		now  time.Time
		want float64
	}{
		"29 days of each":        {at(29, 11, 0), 29*2/29.0 - 1},
		"31 days against all":    {at(31, 11, 0), 31*2/(29.0+50) - 1},
		"30 days, with the 30th": {at(30, 11, 0), 30*2/(29.0+50) - 1},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			w := newWorld(t, tc.now)
			for _, day := range daysOf(time.December, 1, 31) {
				w.setEnergy(domain.GranularityDay, day, 2)
			}
			for _, day := range daysOf(time.November, 1, 29) {
				w.setEnergy(domain.GranularityDay, day, 1)
			}
			w.setEnergy(domain.GranularityDay, date(2026, time.November, 30), 50)

			got, err := w.overview().Execute(t.Context())

			require.NoError(t, err)
			assert.InDelta(t, tc.want, *got.Month.ChangeRatio, 1e-9)
		})
	}
}

func TestOverviewSavings(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityDay, date(2026, time.December, 1), 500)
	w.setEnergy(domain.GranularityDay, date(2026, time.December, 29), 12)
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)

	got, err := w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.InDelta(t, 512.0, *got.Month.EnergyKWh, 1e-9)
	assert.InDelta(t, 486.40, *got.MonthSavings, 1e-9)
	assert.InDelta(t, 5312.0, *got.Total.Value, 1e-9)
}

func TestOverviewTotalIsTheCounterOfTheInverter(t *testing.T) {
	cases := map[string]struct {
		counter *float64
		want    float64
		counted bool
	}{
		"energy that the history does not have": {ptr(4961.2), 4961.2, true},
		"no counter":                            {nil, 4800, false},
		"replaced inverter":                     {ptr(35.0), 4800, false},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			w := newWorld(t, at(29, 11, 0))
			w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)
			w.gateway.inverter.ProducedKWh = tc.counter

			got, err := w.overview().Execute(t.Context())

			require.NoError(t, err)
			assert.InDelta(t, tc.want, *got.Total.Value, 1e-9)
			assert.False(t, got.Total.Freshness.Stale)
			assert.Equal(t, tc.counted, got.Total.Freshness.MeasuredAt != nil, "only the counter tells when it was measured")
		})
	}
}

func TestOverviewTotalDuringAnOutage(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)
	w.gateway.inverter.ProducedKWh = ptr(4961.2)
	w.gateway.failing = map[string]error{"inverter": domain.ErrSolarmanUnavailable}

	got, err := w.overview().Execute(t.Context())
	require.NoError(t, err, "the home screen works without the inverter")
	assert.InDelta(t, 4800.0, *got.Total.Value, 1e-9)
	assert.False(t, got.Total.Freshness.Stale)

	w.gateway.failing = nil
	w.clock.advance(2 * time.Minute) // the wait after the failure is over
	_, err = w.overview().Execute(t.Context())
	require.NoError(t, err)
	w.gateway.err = domain.ErrSolarmanUnavailable
	w.clock.advance(6 * time.Minute)
	got, err = w.overview().Execute(t.Context())
	require.NoError(t, err)
	assert.InDelta(t, 4961.2, *got.Total.Value, 1e-9, "the last counter is still closer than the history")
	assert.True(t, got.Total.Freshness.Stale)
}

func TestOverviewWithoutHistory(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))

	got, err := w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.Nil(t, got.Today.EnergyKWh)
	assert.Nil(t, got.Today.ChangeRatio)
	assert.Nil(t, got.Month.EnergyKWh)
	assert.Nil(t, got.Month.ChangeRatio)
	assert.Nil(t, got.MonthSavings)
	assert.Nil(t, got.Total.Value)
}

func TestOverviewWhenOnlyTheCurrentDataIsStored(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	today := date(2026, time.December, 29)
	_, err := w.curveReader.Day(t.Context(), today)
	require.NoError(t, err)
	_, err = w.energyReader.Days(t.Context(), today)
	require.NoError(t, err)

	w.gateway.err = domain.ErrSolarmanUnavailable
	got, err := w.overview().Execute(t.Context())
	require.NoError(t, err)
	assert.Nil(t, got.Today.ChangeRatio)
	assert.Nil(t, got.Total.Value)

	w.gateway.err = domain.ErrSessionExpired
	w.clock.advance(2 * time.Minute) // the wait after the previous failure is over
	_, err = w.overview().Execute(t.Context())
	require.ErrorIs(t, err, domain.ErrSessionExpired)
}

func TestOverviewWithNothingStored(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.gateway.err = domain.ErrSolarmanUnavailable

	_, err := w.overview().Execute(t.Context())

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
}

// The data of a new day has nothing stored yet, and that must not hide the rest.
func TestOverviewOnANewDayDuringAnOutage(t *testing.T) {
	w := newWorld(t, at(30, 11, 0))
	today := date(2026, time.December, 30)
	w.setEnergy(domain.GranularityDay, today, 7)
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)
	w.gateway.samples[today] = []domain.PowerSample{{At: at(30, 11, 0), PowerKW: 3}}
	_, err := w.overview().Execute(t.Context())
	require.NoError(t, err)
	w.gateway.err = domain.ErrSolarmanUnavailable

	w.clock.now = at(31, 9, 0)
	got, err := w.overview().Execute(t.Context())
	require.NoError(t, err)
	neverFetched := domain.Freshness{Stale: true, StaleReason: domain.StaleSolarmanUnavailable}
	assert.Equal(t, domain.Reading[domain.DayCurve]{Freshness: neverFetched}, got.Curve)
	assert.Equal(t, "Casa", got.Plant.Name)
	assert.Nil(t, got.Today.EnergyKWh)
	assert.True(t, got.Today.Freshness.Stale)
	assert.InDelta(t, 7.0, *got.Month.EnergyKWh, 1e-9)
	assert.True(t, got.Month.Freshness.Stale)

	w.clock.now = at(32, 9, 0) // 1 January
	got, err = w.overview().Execute(t.Context())
	require.NoError(t, err)
	assert.Nil(t, got.Month.EnergyKWh)
	assert.Equal(t, neverFetched, got.Month.Freshness)
	assert.InDelta(t, 4800.0, *got.Total.Value, 1e-9)
	assert.True(t, got.Total.Freshness.Stale, "2026 is missing")
}

func TestOverviewTotalTellsWhenAPartIsMissing(t *testing.T) {
	w := newWorld(t, time.Date(2026, time.November, 30, 11, 0, 0, 0, saoPaulo))
	w.setEnergy(domain.GranularityDay, date(2026, time.November, 30), 398)
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4000)
	got, err := w.overview().Execute(t.Context())
	require.NoError(t, err)
	assert.InDelta(t, 4398.0, *got.Total.Value, 1e-9)
	assert.False(t, got.Total.Freshness.Stale)

	w.clock.now = at(1, 11, 0)
	w.measuredAt(at(1, 10, 58))
	w.gateway.failing = map[string]error{"month": domain.ErrSolarmanUnavailable}
	got, err = w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.False(t, got.Month.Freshness.Stale)
	assert.True(t, got.Total.Freshness.Stale, "November is missing from the total")
}

func TestOverviewDoesNotCompareWithAnIncompleteDay(t *testing.T) {
	w := newWorld(t, at(28, 11, 0))
	yesterday, today := date(2026, time.December, 28), date(2026, time.December, 29)
	w.gateway.samples[yesterday] = []domain.PowerSample{{At: at(28, 10, 0), PowerKW: 2}, {At: at(28, 11, 0), PowerKW: 2}}
	_, err := w.curveReader.Day(t.Context(), yesterday)
	require.NoError(t, err)

	w.clock.now = at(29, 15, 0)
	w.measuredAt(at(29, 14, 58))
	w.gateway.samples[today] = []domain.PowerSample{{At: at(29, 10, 0), PowerKW: 2}, {At: at(29, 14, 58), PowerKW: 2}}
	_, err = w.curveReader.Day(t.Context(), today)
	require.NoError(t, err)
	w.gateway.failing = map[string]error{"curve": domain.ErrSolarmanUnavailable}
	got, err := w.overview().Execute(t.Context())

	require.NoError(t, err)
	assert.Nil(t, got.Today.ChangeRatio, "the stored curve of yesterday stops at 11:00")
}

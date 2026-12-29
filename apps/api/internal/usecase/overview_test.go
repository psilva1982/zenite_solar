package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func (w *world) overview() *GetOverview {
	return NewGetOverview(w.connector, w.plantReader, w.curveReader, w.energyReader, w.settings, w.clock.Now)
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
	assert.InDelta(t, 5312.0, *got.TotalEnergyKWh, 1e-9)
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
	assert.Nil(t, got.TotalEnergyKWh)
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
	assert.Nil(t, got.TotalEnergyKWh)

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

package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func (w *world) generation() *GetGeneration {
	return NewGetGeneration(w.connector, w.curveReader, w.energyReader, w.inverterReader, w.settings, w.clock.Now)
}

func TestGenerationMonth(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	december := func(day int) domain.Date { return date(2026, time.December, day) }
	w.setEnergy(domain.GranularityDay, december(1), 20)
	w.setEnergy(domain.GranularityDay, december(2), 10)
	w.setEnergy(domain.GranularityDay, december(3), 28)
	w.setEnergy(domain.GranularityDay, december(29), 2)
	w.setEnergy(domain.GranularityDay, date(2026, time.November, 1), 300)
	w.setEnergy(domain.GranularityDay, date(2026, time.November, 30), 200)

	got, err := w.generation().Execute(t.Context(), domain.PeriodMonth, "2026-12")

	require.NoError(t, err)
	assert.Equal(t, domain.PeriodMonth, got.Period)
	assert.Equal(t, december(1), got.Date)
	assert.Equal(t, "America/Sao_Paulo", got.Location.String())
	assert.Nil(t, got.Curve)
	assert.Len(t, got.Energy.Value, 29)
	assert.InDelta(t, 60.0, *got.TotalKWh, 1e-9)
	assert.InDelta(t, 15.0, *got.AverageKWh, 1e-9)
	assert.InDelta(t, 500.0, *got.PreviousTotalKWh, 1e-9)
	assert.InDelta(t, 57.0, *got.Savings, 1e-9)
	assert.Equal(t, december(3), got.Best.Start)
	assert.Equal(t, december(2), got.Worst.Start, "today is not over, so it cannot be the worst day")
}

func TestGenerationDay(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	first, before := date(2026, time.December, 1), date(2026, time.November, 30)
	w.setEnergy(domain.GranularityDay, first, 24.1)
	w.setEnergy(domain.GranularityDay, before, 22)
	w.gateway.samples[first] = []domain.PowerSample{{At: at(1, 10, 0), PowerKW: 2}}

	got, err := w.generation().Execute(t.Context(), domain.PeriodDay, "2026-12-01")

	require.NoError(t, err)
	assert.Equal(t, first, got.Date)
	assert.Nil(t, got.Energy)
	assert.Len(t, got.Curve.Value.Samples, 1)
	assert.InDelta(t, 24.1, *got.TotalKWh, 1e-9)
	assert.InDelta(t, 22.0, *got.PreviousTotalKWh, 1e-9)
	assert.InDelta(t, 22.90, *got.Savings, 1e-9)
	assert.Nil(t, got.AverageKWh)
	assert.Nil(t, got.Best)
	assert.Nil(t, got.Worst)
}

func TestGenerationYear(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityMonth, date(2026, time.March, 1), 400)
	w.setEnergy(domain.GranularityMonth, date(2025, time.March, 1), 390)
	w.setEnergy(domain.GranularityDay, date(2026, time.December, 1), 20)

	got, err := w.generation().Execute(t.Context(), domain.PeriodYear, "")

	require.NoError(t, err)
	assert.Equal(t, date(2026, time.January, 1), got.Date)
	assert.Len(t, got.Energy.Value, 12)
	assert.InDelta(t, 420.0, *got.TotalKWh, 1e-9)
	assert.InDelta(t, 390.0, *got.PreviousTotalKWh, 1e-9)
	assert.Equal(t, date(2026, time.March, 1), got.Worst.Start, "December is not over")
}

func TestGenerationTotal(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityYear, date(2024, time.January, 1), 3000)
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)

	got, err := w.generation().Execute(t.Context(), domain.PeriodTotal, "")

	require.NoError(t, err)
	assert.Equal(t, date(2024, time.January, 1), got.Date)
	assert.Len(t, got.Energy.Value, 3)
	assert.InDelta(t, 7800.0, *got.TotalKWh, 1e-9)
	assert.Nil(t, got.PreviousTotalKWh)
}

func TestGenerationTotalIsTheCounterOfTheInverter(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityYear, date(2024, time.January, 1), 3000)
	w.setEnergy(domain.GranularityYear, date(2025, time.January, 1), 4800)
	w.gateway.inverter.ProducedKWh = ptr(8000.0)

	got, err := w.generation().Execute(t.Context(), domain.PeriodTotal, "")

	require.NoError(t, err)
	assert.InDelta(t, 8000.0, *got.TotalKWh, 1e-9)
	assert.InDelta(t, 7600.0, *got.Savings, 1e-9)
	assert.InDelta(t, 3900.0, *got.AverageKWh, 1e-9, "the average is the one of the bars")
	assert.InDelta(t, 7800.0, *domain.SumEnergy(got.Energy.Value), 1e-9)
	require.NotNil(t, got.TotalFreshness.MeasuredAt)
	assert.Equal(t, at(29, 10, 58), got.TotalFreshness.MeasuredAt.In(saoPaulo))
}

func TestGenerationOnlyReadsTheCounterForTheTotal(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.gateway.inverter.ProducedKWh = ptr(8000.0)

	for _, period := range []domain.Period{domain.PeriodDay, domain.PeriodMonth, domain.PeriodYear} {
		got, err := w.generation().Execute(t.Context(), period, "")
		require.NoError(t, err)
		assert.Nil(t, got.TotalKWh, period)
	}
	assert.NotContains(t, w.gateway.takeCalls(), "inverter INV")
}

func TestGenerationOutsideThePlantLifeSpendsNothing(t *testing.T) {
	w := newWorld(t, at(29, 11, 0)) // installed on 2024-03-10

	for period, raw := range map[domain.Period]string{
		domain.PeriodDay: "2026-12-30", domain.PeriodMonth: "2027-01", domain.PeriodYear: "2027",
	} {
		_, err := w.generation().Execute(t.Context(), period, raw)
		require.ErrorIs(t, err, domain.ErrInvalidPeriod, raw)
	}
	for period, raw := range map[domain.Period]string{
		domain.PeriodDay: "2024-03-09", domain.PeriodMonth: "2024-02", domain.PeriodYear: "2023",
	} {
		got, err := w.generation().Execute(t.Context(), period, raw)
		require.NoError(t, err, raw)
		assert.Nil(t, got.TotalKWh, raw)
		assert.Nil(t, got.PreviousTotalKWh, raw)
	}
	assert.Empty(t, w.gateway.takeCalls())
}

func TestGenerationKeepsTheReportWithoutThePreviousPeriod(t *testing.T) {
	w := newWorld(t, at(29, 11, 0))
	w.setEnergy(domain.GranularityDay, date(2026, time.December, 1), 20)
	_, err := w.energyReader.Days(t.Context(), date(2026, time.December, 1))
	require.NoError(t, err)
	w.gateway.err = domain.ErrSolarmanUnavailable

	got, err := w.generation().Execute(t.Context(), domain.PeriodMonth, "")

	require.NoError(t, err)
	assert.InDelta(t, 20.0, *got.TotalKWh, 1e-9)
	assert.Nil(t, got.PreviousTotalKWh)
}

func TestGenerationDayTotalHasItsOwnFreshness(t *testing.T) {
	w := newWorld(t, at(29, 9, 0))
	today := date(2026, time.December, 29)
	w.setEnergy(domain.GranularityDay, today, 2)
	_, err := w.generation().Execute(t.Context(), domain.PeriodDay, "")
	require.NoError(t, err)

	w.setEnergy(domain.GranularityDay, today, 18)
	w.gateway.failing = map[string]error{"day": domain.ErrSolarmanUnavailable}
	w.clock.now = at(29, 14, 0)
	w.measuredAt(at(29, 13, 58))
	got, err := w.generation().Execute(t.Context(), domain.PeriodDay, "")

	require.NoError(t, err)
	assert.False(t, got.Curve.Freshness.Stale)
	assert.InDelta(t, 2.0, *got.TotalKWh, 1e-9)
	assert.True(t, got.TotalFreshness.Stale)
	assert.Equal(t, at(29, 9, 0), got.TotalFreshness.FetchedAt)
}

func TestGenerationDayWithoutTheTotal(t *testing.T) {
	w := newWorld(t, at(29, 9, 0))
	w.gateway.failing = map[string]error{"day": domain.ErrQuotaExhausted}

	got, err := w.generation().Execute(t.Context(), domain.PeriodDay, "")

	require.NoError(t, err)
	assert.Nil(t, got.TotalKWh)
	assert.Equal(t, domain.Freshness{Stale: true, StaleReason: domain.StaleQuotaExhausted}, got.TotalFreshness)
}

func TestGenerationSeriesTotalIsAsFreshAsTheSeries(t *testing.T) {
	w := newWorld(t, at(29, 9, 0))

	got, err := w.generation().Execute(t.Context(), domain.PeriodMonth, "")

	require.NoError(t, err)
	assert.Equal(t, got.Energy.Freshness, got.TotalFreshness)
}

func TestGenerationOfTheYearWhenAMonthStartsDuringAnOutage(t *testing.T) {
	november30 := time.Date(2026, time.November, 30, 11, 0, 0, 0, saoPaulo)
	w := newWorld(t, november30)
	w.setEnergy(domain.GranularityMonth, date(2026, time.March, 1), 400)
	_, err := w.generation().Execute(t.Context(), domain.PeriodYear, "")
	require.NoError(t, err)

	w.gateway.err = domain.ErrSolarmanUnavailable
	w.clock.now = at(1, 9, 0)
	got, err := w.generation().Execute(t.Context(), domain.PeriodYear, "")

	require.NoError(t, err)
	assert.InDelta(t, 400.0, *got.TotalKWh, 1e-9)
	assert.Len(t, got.Energy.Value, 12)
	assert.True(t, got.TotalFreshness.Stale)
	assert.Equal(t, november30, got.TotalFreshness.FetchedAt)
}

func TestGenerationOmitsAnIncompletePreviousTotal(t *testing.T) {
	november29 := time.Date(2026, time.November, 29, 18, 0, 0, 0, saoPaulo)
	w := newWorld(t, november29)
	w.setEnergy(domain.GranularityDay, date(2026, time.November, 29), 20)
	_, err := w.energyReader.Days(t.Context(), date(2026, time.November, 1))
	require.NoError(t, err)

	w.clock.now = at(1, 11, 0)
	w.measuredAt(at(1, 10, 58))
	_, err = w.energyReader.Days(t.Context(), date(2026, time.December, 1))
	require.NoError(t, err)
	w.gateway.failing = map[string]error{"day": domain.ErrSolarmanUnavailable}
	got, err := w.generation().Execute(t.Context(), domain.PeriodMonth, "")

	require.NoError(t, err)
	assert.Nil(t, got.PreviousTotalKWh, "30 November is missing")
}

package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func (w *world) alerts() *GetAlerts {
	return NewGetAlerts(w.connector, w.gateway, w.plantReader, w.snapshots, w.refresher, w.clock.Now)
}

func alertNames(report AlertsReport) []string {
	names := []string{}
	for _, alert := range report.List.Value.Alerts {
		names = append(names, alert.Name)
	}
	return names
}

func november(day int) time.Time { return time.Date(2026, time.November, day, 12, 0, 0, 0, saoPaulo) }

func TestAlertsCurrentMonthIncludesOpenFromBefore(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.alerts = []domain.Alert{
		{Name: "december ended", StartedAt: at(3, 9, 0), EndedAt: ptr(at(3, 10, 0))},
		{Name: "november ended", StartedAt: november(5), EndedAt: ptr(november(6))},
		{Name: "november open", StartedAt: november(20)},
		{Name: "december open", StartedAt: at(28, 9, 0)},
	}

	got, err := w.alerts().Execute(t.Context(), "")

	require.NoError(t, err)
	assert.Equal(t, date(2026, time.December, 1), got.Month)
	assert.Equal(t, "America/Sao_Paulo", got.Location.String())
	assert.True(t, got.List.Value.Available)
	assert.Equal(t, []string{"december open", "december ended", "november open"}, alertNames(got), "newest first")
	assert.ElementsMatch(t, []string{"state", "alerts 2026-11-01 to 2026-12-29"}, w.gateway.takeCalls())
}

func TestAlertsWithoutNewMeasurement(t *testing.T) {
	w := newWorld(t, at(29, 13, 30))
	w.measuredAt(at(29, 10, 0))
	read := func() []string {
		_, err := w.alerts().Execute(t.Context(), "2026-12")
		require.NoError(t, err)
		return w.gateway.takeCalls()
	}
	require.Contains(t, read(), "alerts 2026-11-01 to 2026-12-29")

	w.clock.now = at(29, 13, 59)
	assert.NotContains(t, read(), "alerts 2026-11-01 to 2026-12-29")
	w.clock.now = at(29, 14, 0)
	assert.Contains(t, read(), "alerts 2026-11-01 to 2026-12-29", "the offline collector alert appears without measurements")

	w.clock.now = at(29, 21, 0)
	assert.Equal(t, []string{"state"}, read(), "at night only a new measurement matters")
	w.clock.now = at(29, 22, 0)
	w.measuredAt(at(29, 21, 30))
	assert.Contains(t, read(), "alerts 2026-11-01 to 2026-12-29")
}

func TestAlertsLocked(t *testing.T) {
	w := newWorld(t, at(29, 8, 0))
	w.gateway.alertErr = domain.ErrCapabilityLocked
	read := func() []string {
		got, err := w.alerts().Execute(t.Context(), "")
		require.NoError(t, err)
		assert.False(t, got.List.Value.Available)
		assert.False(t, got.List.Freshness.Stale)
		return w.gateway.takeCalls()
	}
	require.Contains(t, read(), "alerts 2026-11-01 to 2026-12-29")

	w.clock.now = at(29, 13, 59)
	assert.NotContains(t, read(), "alerts 2026-11-01 to 2026-12-29")
	w.clock.now = at(29, 14, 0)
	assert.Contains(t, read(), "alerts 2026-11-01 to 2026-12-29")
}

func TestAlertsOfPastMonth(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.alerts = []domain.Alert{
		{Name: "november", StartedAt: november(5), EndedAt: ptr(november(6))},
		{Name: "october", StartedAt: november(1).AddDate(0, 0, -1), EndedAt: ptr(november(2))},
	}
	read := func() (AlertsReport, []string) {
		got, err := w.alerts().Execute(t.Context(), "2026-11")
		require.NoError(t, err)
		return got, w.gateway.takeCalls()
	}

	got, calls := read()
	assert.Equal(t, []string{"november"}, alertNames(got))
	assert.Contains(t, calls, "alerts 2026-11-01 to 2026-11-30")

	w.clock.advance(2 * time.Hour)
	w.measuredAt(w.clock.now)
	_, calls = read()
	assert.Empty(t, calls, "the month is over")
}

func TestAlertsOfPastMonthWaitForTheOpenOnes(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.alerts = []domain.Alert{{Name: "november", StartedAt: november(20)}}
	_, err := w.alerts().Execute(t.Context(), "2026-11")
	require.NoError(t, err)

	w.clock.advance(time.Hour)
	w.gateway.alerts[0].EndedAt = ptr(at(29, 10, 30))
	got, err := w.alerts().Execute(t.Context(), "2026-11")

	require.NoError(t, err)
	assert.NotNil(t, got.List.Value.Alerts[0].EndedAt, "an alert that was open must not stay open forever")
}

func TestAlertsInvalidMonth(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))

	_, err := w.alerts().Execute(t.Context(), "2027-01")
	require.ErrorIs(t, err, domain.ErrInvalidPeriod)

	got, err := w.alerts().Execute(t.Context(), "2024-02")
	require.NoError(t, err)
	assert.Empty(t, got.List.Value.Alerts)
	assert.Empty(t, w.gateway.takeCalls(), "the plant did not exist yet")
}

package usecase

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// TestDailyBudget keeps an app open for a whole day, asking for everything each minute.
func TestDailyBudget(t *testing.T) {
	for minutes, limit := range map[int]int{5: 494, 10: 326, 15: 270} {
		t.Run(fmt.Sprintf("%d minutes", minutes), func(t *testing.T) {
			t.Parallel()
			w := newWorld(t, at(28, 12, 0))
			w.settings.settings.RefreshInterval = time.Duration(minutes) * time.Minute

			calls := callsOfADay(t, w, func() {})

			t.Logf("%d calls", calls)
			assert.LessOrEqual(t, calls, limit)
			assert.Greater(t, calls, limit*8/10, "the data must stay fresh")
		})
	}
}

// TestNoticesFitTheBudget adds a phone that gets the notices to the day of TestDailyBudget.
func TestNoticesFitTheBudget(t *testing.T) {
	w := newWorld(t, at(28, 12, 0))
	w.generate(date(2026, time.November, 1), date(2026, time.December, 29), 10)
	w.addPhone(t, "session-a", phoneA)
	notifier := w.notifier()

	calls := callsOfADay(t, w, func() { require.NoError(t, notifier.Run(t.Context())) })

	t.Logf("%d calls", calls)
	assert.LessOrEqual(t, calls, 500)
	text := noticeText{"Hoje: 10,0 kWh", "Igual à média dos últimos 30 dias"}
	assert.Equal(t, []delivery{{phoneA, text, at(28, 20, 0)}, {phoneA, text, at(29, 20, 0)}}, w.sender.deliveries)
}

// callsOfADay keeps an app open from the 28th, at noon, to the end of the 29th, and returns how
// many calls the 29th made. The day before only warms up.
func callsOfADay(t *testing.T, w *world, eachMinute func()) int {
	t.Helper()
	for ; w.clock.now.Before(at(30, 0, 0)); w.clock.advance(time.Minute) {
		now := w.clock.now
		if now.Equal(at(29, 0, 0)) {
			w.gateway.takeCalls()
		}
		sunrise := time.Date(2026, time.December, now.Day(), 5, 30, 0, 0, saoPaulo)
		if now.Minute()%5 == 0 && !now.Before(sunrise) && !now.After(sunrise.Add(13*time.Hour+15*time.Minute)) {
			w.measuredAt(now)
		}
		_, err := w.overview().Execute(t.Context())
		require.NoError(t, err)
		_, err = w.inverter().Execute(t.Context())
		require.NoError(t, err)
		_, err = w.alerts().Execute(t.Context(), "")
		require.NoError(t, err)
		eachMinute()
	}
	return len(w.gateway.takeCalls())
}

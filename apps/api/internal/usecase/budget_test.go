package usecase

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// TestDailyBudget keeps an app open for a whole day, asking for everything each minute.
func TestDailyBudget(t *testing.T) {
	for minutes, limit := range map[int]int{5: 494, 10: 326, 15: 270} {
		t.Run(fmt.Sprintf("%d minutes", minutes), func(t *testing.T) {
			t.Parallel()
			w := newWorld(t, at(28, 12, 0))
			w.settings.settings.RefreshInterval = time.Duration(minutes) * time.Minute
			for ; w.clock.now.Before(at(30, 0, 0)); w.clock.advance(time.Minute) {
				now := w.clock.now
				if now.Equal(at(29, 0, 0)) {
					w.gateway.takeCalls() // the day before only warms up
				}
				sunrise := time.Date(2026, time.December, now.Day(), 5, 30, 0, 0, saoPaulo)
				if now.Minute()%5 == 0 && !now.Before(sunrise) && !now.After(sunrise.Add(13*time.Hour+15*time.Minute)) {
					w.measuredAt(now)
				}
				today := domain.DateOf(now, saoPaulo)
				_, err := w.plantReader.State(t.Context())
				require.NoError(t, err)
				_, err = w.curveReader.Day(t.Context(), today)
				require.NoError(t, err)
				_, err = w.energyReader.Days(t.Context(), today)
				require.NoError(t, err)
				_, err = w.inverter().Execute(t.Context())
				require.NoError(t, err)
				_, err = w.alerts().Execute(t.Context(), "")
				require.NoError(t, err)
			}

			calls := len(w.gateway.takeCalls())

			t.Logf("%d calls", calls)
			assert.LessOrEqual(t, calls, limit)
			assert.Greater(t, calls, limit*8/10, "the data must stay fresh")
		})
	}
}

package postgres

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func TestReserveStopsAtLimit(t *testing.T) {
	resetDatabase(t)
	counter := NewCallCounter(pool)
	today := domain.Date{Year: 2026, Month: time.December, Day: 29}
	var reserved, refused atomic.Int32
	var wg sync.WaitGroup
	for range 20 {
		wg.Go(func() {
			switch err := counter.Reserve(t.Context(), today, 10); {
			case err == nil:
				reserved.Add(1)
			case errors.Is(err, domain.ErrQuotaExhausted):
				refused.Add(1)
			default:
				t.Error(err)
			}
		})
	}
	wg.Wait()

	assert.EqualValues(t, 10, reserved.Load())
	assert.EqualValues(t, 10, refused.Load())
	require.NoError(t, counter.Record(t.Context(), today), "a login is counted but never refused")
	require.ErrorIs(t, counter.Reserve(t.Context(), today, 11), domain.ErrQuotaExhausted, "the login must have been counted")
	require.NoError(t, counter.Reserve(t.Context(), today.AddDays(1), 10), "each day has its own limit")
}

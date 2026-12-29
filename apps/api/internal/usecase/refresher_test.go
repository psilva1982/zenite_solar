package usecase

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// loadFixture stores a number and counts how many times it is fetched.
type loadFixture struct {
	clock     *fakeClock
	refresher *Refresher
	mu        sync.Mutex
	stored    *domain.Reading[int]
	due       bool
	fetches   atomic.Int32
	fetch     func() (int, error)
}

func newLoadFixture() *loadFixture {
	clock := &fakeClock{now: at(29, 10, 0)}
	return &loadFixture{
		clock: clock, refresher: NewRefresher(clock.Now, slog.New(slog.DiscardHandler)), due: true,
		fetch: func() (int, error) { return 42, nil },
	}
}

func (f *loadFixture) storeOld() {
	f.stored = &domain.Reading[int]{Value: 7, Freshness: domain.Freshness{FetchedAt: at(29, 9, 0)}}
}

func (f *loadFixture) load(ctx context.Context) (domain.Reading[int], error) {
	return Load(ctx, f.refresher, LoadSpec[int]{
		Key: "number",
		Read: func(context.Context) (*domain.Reading[int], error) {
			f.mu.Lock()
			defer f.mu.Unlock()
			return f.stored, nil
		},
		Due: func(stored domain.Reading[int]) bool { return f.due && stored.Value != 42 },
		Fetch: func(ctx context.Context) (domain.Reading[int], error) {
			f.fetches.Add(1)
			value, err := f.fetch()
			if err == nil {
				err = ctx.Err()
			}
			return domain.Reading[int]{Value: value}, err
		},
		Write: func(_ context.Context, r domain.Reading[int]) error {
			f.mu.Lock()
			defer f.mu.Unlock()
			f.stored = &r
			return nil
		},
	})
}

func TestLoadReturnsStoredWhenNotDue(t *testing.T) {
	f := newLoadFixture()
	f.storeOld()
	f.due = false

	got, err := f.load(t.Context())

	require.NoError(t, err)
	assert.Equal(t, *f.stored, got)
	assert.Zero(t, f.fetches.Load())
}

func TestLoadFetchesAndWrites(t *testing.T) {
	f := newLoadFixture()

	got, err := f.load(t.Context())

	require.NoError(t, err)
	want := domain.Reading[int]{Value: 42, Freshness: domain.Freshness{FetchedAt: at(29, 10, 0)}}
	assert.Equal(t, want, got)
	assert.Equal(t, want, *f.stored)
}

func TestLoadFallsBackToStored(t *testing.T) {
	cases := map[domain.StaleReason]error{
		domain.StaleSolarmanUnavailable: domain.ErrSolarmanUnavailable,
		domain.StaleQuotaExhausted:      domain.ErrQuotaExhausted,
	}
	for reason, failure := range cases {
		t.Run(string(reason), func(t *testing.T) {
			f := newLoadFixture()
			f.storeOld()
			f.fetch = func() (int, error) { return 0, failure }

			got, err := f.load(t.Context())

			require.NoError(t, err)
			assert.Equal(t, 7, got.Value)
			assert.Equal(t, domain.Freshness{FetchedAt: at(29, 9, 0), Stale: true, StaleReason: reason}, got.Freshness)
			assert.False(t, f.stored.Freshness.Stale, "the stored value must stay as it is")
		})
	}
}

func TestLoadErrorWithoutStored(t *testing.T) {
	f := newLoadFixture()
	f.fetch = func() (int, error) { return 0, domain.ErrSolarmanUnavailable }

	_, err := f.load(t.Context())
	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)

	_, err = f.load(t.Context())
	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable, "while waiting, the last failure is reported")
	assert.EqualValues(t, 1, f.fetches.Load())
}

func TestLoadSessionExpiredPropagates(t *testing.T) {
	f := newLoadFixture()
	f.storeOld()
	f.fetch = func() (int, error) { return 0, domain.ErrSessionExpired }

	for range 2 {
		_, err := f.load(t.Context())
		require.ErrorIs(t, err, domain.ErrSessionExpired)
	}

	assert.EqualValues(t, 2, f.fetches.Load(), "an expired session must not start a wait")
}

func TestLoadBackoff(t *testing.T) {
	f := newLoadFixture()
	f.storeOld()
	f.fetch = func() (int, error) { return 0, domain.ErrSolarmanUnavailable }
	attempts := func() int32 {
		_, err := f.load(t.Context())
		require.NoError(t, err)
		return f.fetches.Swap(0)
	}
	require.EqualValues(t, 1, attempts())

	for _, wait := range []time.Duration{1, 2, 5, 15, 15} {
		f.clock.advance(wait*time.Minute - time.Second)
		assert.Zero(t, attempts(), "just before %d minutes", wait)
		f.clock.advance(time.Second)
		assert.EqualValues(t, 1, attempts(), "after %d minutes", wait)
	}

	failure := f.fetch
	f.fetch = func() (int, error) { return 1, nil }
	f.clock.advance(15 * time.Minute)
	require.EqualValues(t, 1, attempts())
	f.fetch = failure
	require.EqualValues(t, 1, attempts())
	f.clock.advance(time.Minute)
	assert.EqualValues(t, 1, attempts(), "a success resets the wait")
}

func TestLoadCoalesces(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		f := newLoadFixture()
		release := make(chan struct{})
		f.fetch = func() (int, error) { <-release; return 42, nil }
		var wg sync.WaitGroup
		for range 10 {
			wg.Go(func() {
				got, err := f.load(t.Context())
				assert.NoError(t, err)
				assert.Equal(t, 42, got.Value)
			})
		}
		synctest.Wait()

		close(release)
		wg.Wait()

		assert.EqualValues(t, 1, f.fetches.Load())
	})
}

func TestLoadSurvivesCallerCancel(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		f := newLoadFixture()
		release := make(chan struct{})
		f.fetch = func() (int, error) { <-release; return 42, nil }
		impatient, leave := context.WithCancel(t.Context())
		impatientErr := make(chan error, 1)
		go func() { _, err := f.load(impatient); impatientErr <- err }()
		synctest.Wait()
		patient := make(chan domain.Reading[int], 1)
		go func() {
			got, err := f.load(t.Context())
			assert.NoError(t, err)
			patient <- got
		}()
		synctest.Wait()

		leave()
		require.True(t, errors.Is(<-impatientErr, context.Canceled))
		close(release)

		assert.Equal(t, 42, (<-patient).Value)
		assert.Equal(t, 42, f.stored.Value)
		assert.EqualValues(t, 1, f.fetches.Load())
	})
}

// Old data hides a failure from the user, so the log is the only place that shows its cause.
func TestLoadLogsTheFailureOnce(t *testing.T) {
	var log bytes.Buffer
	clock := &fakeClock{now: at(29, 10, 0)}
	refresher := NewRefresher(clock.Now, slog.New(slog.NewTextHandler(&log, nil)))
	stored := domain.Reading[int]{Value: 1}
	spec := LoadSpec[int]{
		Key:  "curve:2026-12-29",
		Read: func(context.Context) (*domain.Reading[int], error) { return &stored, nil },
		Due:  func(domain.Reading[int]) bool { return true },
		Fetch: func(context.Context) (domain.Reading[int], error) {
			return domain.Reading[int]{}, fmt.Errorf("history: HTTP status 502: %w", domain.ErrSolarmanUnavailable)
		},
	}

	for range 2 {
		got, err := Load(t.Context(), refresher, spec)
		require.NoError(t, err)
		require.True(t, got.Freshness.Stale)
	}

	assert.Equal(t, 1, strings.Count(log.String(), "HTTP status 502"), "the wait does not call Solarman")
	assert.Contains(t, log.String(), "key=curve:2026-12-29")
}

// The fetch runs outside the goroutine of the request, where a panic would end the program.
func TestLoadTurnsPanicIntoError(t *testing.T) {
	f := newLoadFixture()
	f.fetch = func() (int, error) { panic("nil map") }

	_, err := f.load(t.Context())

	require.ErrorContains(t, err, "nil map")
	require.ErrorContains(t, err, "refresher_test.go", "the stack shows where")
}

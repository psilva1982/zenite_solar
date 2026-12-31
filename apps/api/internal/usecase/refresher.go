package usecase

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"runtime/debug"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const fetchTimeout = 25 * time.Second

// retryWaits is how long each consecutive failure keeps Solarman, or the push service, from
// being called again. The last one repeats.
var retryWaits = []time.Duration{time.Minute, 2 * time.Minute, 5 * time.Minute, 15 * time.Minute}

// retryWait returns the wait after the given number of failures in a row.
func retryWait(failures int) time.Duration {
	return retryWaits[min(failures, len(retryWaits))-1]
}

type Clock func() time.Time

// Refresher fetches data on demand. It merges simultaneous fetches of the same data and
// waits after a failure.
type Refresher struct {
	clock  Clock
	logger *slog.Logger
	flight singleflight.Group

	mu       sync.Mutex
	failures map[string]failure
}

type failure struct {
	count   int
	retryAt time.Time
	err     error
}

func NewRefresher(clock Clock, logger *slog.Logger) *Refresher {
	return &Refresher{clock: clock, logger: logger, failures: map[string]failure{}}
}

// LoadSpec tells how to read, renew and store one piece of data. Its functions run in
// sequence, so they can share variables.
type LoadSpec[T any] struct {
	// Key identifies the data. Specs with the same key must have the same T.
	Key   string
	Read  func(ctx context.Context) (*domain.Reading[T], error)
	Due   func(stored domain.Reading[T]) bool
	Fetch func(ctx context.Context) (domain.Reading[T], error) // Load sets FetchedAt
	Write func(ctx context.Context, r domain.Reading[T]) error
}

// Load returns the stored data while it is valid and fetches it otherwise. When Solarman
// fails, it returns the stored data marked as stale.
//
// The fetch does not stop when the caller gives up: other callers may be waiting for it,
// and the call was already counted.
func Load[T any](ctx context.Context, r *Refresher, spec LoadSpec[T]) (domain.Reading[T], error) {
	result := r.flight.DoChan(spec.Key, func() (value any, err error) {
		defer func() {
			// Outside the goroutine of the request, a panic would end the program.
			if cause := recover(); cause != nil {
				err = fmt.Errorf("panic while loading %s: %v\n%s", spec.Key, cause, debug.Stack())
			}
		}()
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), fetchTimeout)
		defer cancel()
		return refresh(ctx, r, spec)
	})
	select {
	case <-ctx.Done():
		return domain.Reading[T]{}, ctx.Err()
	case done := <-result:
		if done.Err != nil {
			return domain.Reading[T]{}, done.Err
		}
		return done.Val.(domain.Reading[T]), nil
	}
}

func refresh[T any](ctx context.Context, r *Refresher, spec LoadSpec[T]) (domain.Reading[T], error) {
	stored, err := spec.Read(ctx)
	if err != nil {
		return domain.Reading[T]{}, err
	}
	if stored != nil && !spec.Due(*stored) {
		return *stored, nil
	}
	if err := r.waiting(spec.Key); err != nil {
		return fallBack(stored, err)
	}

	fetchedAt := r.clock()
	fresh, err := spec.Fetch(ctx)
	if err != nil {
		r.fail(ctx, spec.Key, err)
		return fallBack(stored, err)
	}
	r.succeed(spec.Key)
	fresh.Freshness.FetchedAt = fetchedAt
	if err := spec.Write(ctx, fresh); err != nil {
		return domain.Reading[T]{}, err
	}
	return fresh, nil
}

func fallBack[T any](stored *domain.Reading[T], err error) (domain.Reading[T], error) {
	reason, ok := staleReason(err)
	if !ok || stored == nil {
		return domain.Reading[T]{}, err
	}
	stale := *stored
	stale.Freshness.Stale = true
	stale.Freshness.StaleReason = reason
	return stale, nil
}

// staleReason tells whether old data may stand in for a failure. It may not when the user
// has to log in again or when the API itself is broken.
func staleReason(err error) (domain.StaleReason, bool) {
	switch {
	case errors.Is(err, domain.ErrQuotaExhausted):
		return domain.StaleQuotaExhausted, true
	case errors.Is(err, domain.ErrSolarmanUnavailable), errors.Is(err, domain.ErrCapabilityLocked):
		return domain.StaleSolarmanUnavailable, true
	default:
		return "", false
	}
}

// staleError is the failure that made data stale.
func staleError(reason domain.StaleReason) error {
	if reason == domain.StaleQuotaExhausted {
		return domain.ErrQuotaExhausted
	}
	return domain.ErrSolarmanUnavailable
}

// orStale replaces a failure to get data, when nothing is stored, with an empty reading that
// tells the reason. It is for data without which the rest is still useful.
func orStale[T any](reading domain.Reading[T], err error) (domain.Reading[T], error) {
	reason, ok := staleReason(err)
	if !ok {
		return reading, err
	}
	return domain.Reading[T]{Freshness: domain.Freshness{Stale: true, StaleReason: reason}}, nil
}

// waiting returns the last failure while it is too early to try again.
func (r *Refresher) waiting(key string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if last, ok := r.failures[key]; ok && r.clock().Before(last.retryAt) {
		return last.err
	}
	return nil
}

func (r *Refresher) fail(ctx context.Context, key string, err error) {
	if _, ok := staleReason(err); !ok {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	count := r.failures[key].count + 1
	wait := retryWait(count)
	r.failures[key] = failure{count: count, retryAt: r.clock().Add(wait), err: err}
	r.logger.WarnContext(ctx, "Solarman fetch failed", "key", key, "error", err, "retry_in", wait.String())
}

func (r *Refresher) succeed(key string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.failures, key)
}

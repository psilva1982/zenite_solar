package domain

import "time"

type StaleReason string

const (
	StaleSolarmanUnavailable StaleReason = "solarman_unavailable"
	StaleQuotaExhausted      StaleReason = "quota_exhausted"
)

// Freshness tells how current a value is. Stale means that it expired and could not be
// fetched again; an old measurement caused by the collector is not stale.
type Freshness struct {
	MeasuredAt  *time.Time
	FetchedAt   time.Time
	Stale       bool
	StaleReason StaleReason
}

type Reading[T any] struct {
	Value     T
	Freshness Freshness
}

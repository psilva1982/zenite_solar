package usecase

import (
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	nightStateTTL = time.Hour
	historyTTL    = 15 * time.Minute // power curve and energy
)

// isNight is the part of the day in which the inverter does not work, from 19:00 to 05:00.
func isNight(now time.Time, loc *time.Location) bool {
	hour := now.In(loc).Hour()
	return hour >= 19 || hour < 5
}

// dueAfterMeasurement is the rule of the data that only changes when the plant reports:
// fetching it again before that would spend a call to receive the same answer.
func dueAfterMeasurement(
	now time.Time, ttl time.Duration, f domain.Freshness, state domain.Reading[domain.PlantState],
) bool {
	measuredAt := state.Value.MeasuredAt
	return !state.Freshness.Stale && now.Sub(f.FetchedAt) >= ttl && measuredAt != nil && measuredAt.After(f.FetchedAt)
}

// inheritStale marks expired data as stale when the plant state is stale, because then it
// is not known whether there is anything newer.
func inheritStale(
	now time.Time, ttl time.Duration, f domain.Freshness, state domain.Reading[domain.PlantState],
) domain.Freshness {
	if !f.Stale && state.Freshness.Stale && now.Sub(f.FetchedAt) >= ttl {
		f.Stale = true
		f.StaleReason = state.Freshness.StaleReason
	}
	return f
}

// measuredSince tells whether the plant reported at or after t. Until then, the collector
// may still deliver data from before t.
func measuredSince(state domain.Reading[domain.PlantState], t time.Time) bool {
	return state.Value.MeasuredAt != nil && !state.Value.MeasuredAt.Before(t)
}

// beforeInstallation tells whether the plant did not exist yet on the day.
func beforeInstallation(plant domain.Plant, day domain.Date) bool {
	return plant.StartedAt != nil && day.Before(domain.DateOf(*plant.StartedAt, plant.Location()))
}

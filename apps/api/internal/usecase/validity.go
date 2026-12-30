package usecase

import (
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	nightStateTTL = time.Hour
	historyTTL    = 15 * time.Minute // power curve and energy
	gapTTL        = 6 * time.Hour    // the same, for what is over and still missing
	gapGraceDays  = 3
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

// ttlOfPeriod is how long the data of a period that ends at the given time is valid. After a
// fetch past the end, only a gap keeps the period open, so it is not worth many calls.
func ttlOfPeriod(end, fetchedAt time.Time) time.Duration {
	if fetchedAt.Before(end) {
		return historyTTL
	}
	return gapTTL
}

// gapIsFinal tells whether to stop asking for data that is missing from the answers.
// Solarman may answer with success and an empty list by mistake, so a gap needs some days for
// the data to arrive and a previous fetch, hours earlier, to confirm it. One from before the
// end of the period confirms nothing. previousFetch is zero when there was none.
func gapIsFinal(state domain.Reading[domain.PlantState], end, previousFetch, now time.Time) bool {
	return !previousFetch.Before(end) && now.Sub(previousFetch) >= gapTTL && gapGraceIsOver(state, end)
}

// gapGraceIsOver tells whether the data of a period that ended at the given time already had
// its days to arrive.
func gapGraceIsOver(state domain.Reading[domain.PlantState], end time.Time) bool {
	return measuredSince(state, end.AddDate(0, 0, gapGraceDays))
}

// beforeInstallation tells whether the plant did not exist yet on the day.
func beforeInstallation(plant domain.Plant, day domain.Date) bool {
	return plant.StartedAt != nil && day.Before(domain.DateOf(*plant.StartedAt, plant.Location()))
}

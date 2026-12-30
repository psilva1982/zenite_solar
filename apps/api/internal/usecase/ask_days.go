package usecase

import (
	"context"
	"fmt"
	"slices"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// DaysAnswer is what Solarman says now about the days of a month.
type DaysAnswer struct {
	Points  []domain.EnergyPoint // every day, up to today. One that was left out keeps what was stored
	Omitted []domain.Date        // days that can still change and are not in the answer
}

// AskDays asks for the days that can still change, even if what is stored is valid, and
// stores the answer. It never returns old data in place of a failure.
func (e *EnergyReader) AskDays(ctx context.Context, month domain.Date) (DaysAnswer, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return DaysAnswer{}, err
	}
	const g = domain.GranularityDay
	first, last := e.daysOfMonth(connection, month)
	empty, first := emptyBeforeInstallation(connection.Plant, g, first, last)
	if last.Before(first) {
		return DaysAnswer{Points: empty}, nil
	}
	stored, err := e.storedWindow(ctx, g, first, last)
	if err != nil {
		return DaysAnswer{}, err
	}
	if stored != nil && stored.Value.closed() {
		return DaysAnswer{Points: append(empty, stored.Value.points...)}, nil
	}
	// The days are settled against the state, so an old one will not do.
	state, err := e.plant.State(ctx)
	if err != nil {
		return DaysAnswer{}, err
	}
	if state.Freshness.Stale {
		return DaysAnswer{}, staleError(state.Freshness.StaleReason)
	}

	var before energyWindow // what was stored before the fetch
	var fetched []domain.EnergyPoint
	reading, err := Load(ctx, e.refresher, LoadSpec[DaysAnswer]{
		Key: fmt.Sprintf("ask:%s:%s", g, first),
		// Nothing is returned as stored, so it always fetches and a failure has no old data
		// to fall back to. The waits after a failure still apply.
		Read: func(ctx context.Context) (*domain.Reading[DaysAnswer], error) {
			stored, err := e.storedWindow(ctx, g, first, last)
			if stored != nil {
				before = stored.Value
			}
			return nil, err
		},
		Fetch: func(ctx context.Context) (domain.Reading[DaysAnswer], error) {
			answer, err := e.fetchOpen(ctx, connection, g, first, last, before, state)
			if err != nil {
				return domain.Reading[DaysAnswer]{}, err
			}
			fetched = answer.fetched
			return domain.Reading[DaysAnswer]{Value: DaysAnswer{Points: answer.points, Omitted: omitted(answer)}}, nil
		},
		Write: func(ctx context.Context, r domain.Reading[DaysAnswer]) error {
			return e.energies.Upsert(ctx, g, fetched, r.Freshness.FetchedAt)
		},
	})
	if err != nil {
		return DaysAnswer{}, err
	}
	return DaysAnswer{Points: append(empty, reading.Value.Points...), Omitted: slices.Clone(reading.Value.Omitted)}, nil
}

// omitted returns the periods that Solarman was asked about, did not send and can still change.
func omitted(answer openAnswer) []domain.Date {
	var starts []domain.Date
	for _, point := range answer.fetched {
		if !point.Closed && answer.answered[point.Start].EnergyKWh == nil {
			starts = append(starts, point.Start)
		}
	}
	return starts
}

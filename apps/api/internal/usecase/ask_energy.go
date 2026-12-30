package usecase

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// EnergyAnswer is what Solarman says now about the days of a month or the months of a year.
type EnergyAnswer struct {
	Points  []domain.EnergyPoint // every period, up to today. One that was left out keeps what was stored
	Omitted []domain.Date        // periods that can still change and are not in the answer
}

// sent returns the points without the ones that Solarman left out.
func (a EnergyAnswer) sent() []domain.EnergyPoint {
	return slices.DeleteFunc(slices.Clone(a.Points), func(p domain.EnergyPoint) bool {
		return slices.Contains(a.Omitted, p.Start)
	})
}

// AskDays asks for the days of the month that can still change, even if what is stored is
// valid, and stores what came. It never returns old data in place of a failure.
func (e *EnergyReader) AskDays(ctx context.Context, month domain.Date) (EnergyAnswer, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return EnergyAnswer{}, err
	}
	first, last := e.daysOfMonth(connection, month)
	return e.ask(ctx, connection, domain.GranularityDay, first, last)
}

// AskMonths is AskDays for the months of a past year.
func (e *EnergyReader) AskMonths(ctx context.Context, year int) (EnergyAnswer, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return EnergyAnswer{}, err
	}
	january := domain.Date{Year: year, Month: time.January, Day: 1}
	december := domain.Date{Year: year, Month: time.December, Day: 1}
	return e.ask(ctx, connection, domain.GranularityMonth, january, december)
}

func (e *EnergyReader) ask(
	ctx context.Context, connection Connection, g domain.Granularity, first, last domain.Date,
) (EnergyAnswer, error) {
	empty, first := emptyBeforeInstallation(connection.Plant, g, first, last)
	if last.Before(first) {
		return EnergyAnswer{Points: empty}, nil
	}
	stored, err := e.storedWindow(ctx, g, first, last)
	if err != nil {
		return EnergyAnswer{}, err
	}
	if stored != nil && stored.Value.closed() {
		return EnergyAnswer{Points: append(empty, stored.Value.points...)}, nil
	}
	// The periods are settled against the state, so an old one will not do.
	state, err := e.plant.freshState(ctx)
	if err != nil {
		return EnergyAnswer{}, err
	}

	var before energyWindow // what was stored before the fetch
	var toStore []domain.EnergyPoint
	reading, err := Load(ctx, e.refresher, LoadSpec[EnergyAnswer]{
		Key: fmt.Sprintf("ask:%s:%s", g, first),
		// Nothing is returned as stored, so it always fetches and a failure has no old data
		// to fall back to. The waits after a failure still apply.
		Read: func(ctx context.Context) (*domain.Reading[EnergyAnswer], error) {
			stored, err := e.storedWindow(ctx, g, first, last)
			if stored != nil {
				before = stored.Value
			}
			return nil, err
		},
		Fetch: func(ctx context.Context) (domain.Reading[EnergyAnswer], error) {
			answer, err := e.fetchOpen(ctx, connection, g, first, last, before, state)
			if err != nil {
				return domain.Reading[EnergyAnswer]{}, err
			}
			missing := omitted(answer)
			// Stored now, a gap that may still be filled would count as read at this time, and the app
			// would show what it had until the next measurement. At night, that is the next morning.
			toStore = slices.DeleteFunc(slices.Clone(answer.fetched), func(p domain.EnergyPoint) bool {
				end := nextPeriod(g, p.Start).Start(connection.Plant.Location())
				return slices.Contains(missing, p.Start) && !gapGraceIsOver(state, end)
			})
			return domain.Reading[EnergyAnswer]{Value: EnergyAnswer{Points: answer.points, Omitted: missing}}, nil
		},
		Write: func(ctx context.Context, r domain.Reading[EnergyAnswer]) error {
			return e.energies.Upsert(ctx, g, toStore, r.Freshness.FetchedAt)
		},
	})
	if err != nil {
		return EnergyAnswer{}, err
	}
	return EnergyAnswer{Points: append(empty, reading.Value.Points...), Omitted: slices.Clone(reading.Value.Omitted)}, nil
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

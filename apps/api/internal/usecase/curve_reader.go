package usecase

import (
	"context"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// CurveReader reads the power curve of a day.
type CurveReader struct {
	connector *Connector
	gateway   SolarmanGateway
	curves    CurveStore
	plant     *PlantReader
	refresher *Refresher
	clock     Clock
}

func NewCurveReader(
	connector *Connector, gateway SolarmanGateway, curves CurveStore, plant *PlantReader,
	refresher *Refresher, clock Clock,
) *CurveReader {
	return &CurveReader{
		connector: connector, gateway: gateway, curves: curves, plant: plant, refresher: refresher, clock: clock,
	}
}

func (c *CurveReader) Day(ctx context.Context, day domain.Date) (domain.Reading[domain.DayCurve], error) {
	connection, err := c.connector.Current(ctx)
	if err != nil {
		return domain.Reading[domain.DayCurve]{}, err
	}
	now := c.clock()
	if beforeInstallation(connection.Plant, day) {
		return domain.Reading[domain.DayCurve]{
			Value: domain.DayCurve{Day: day, Closed: true}, Freshness: domain.Freshness{FetchedAt: now},
		}, nil
	}
	stored, err := c.curves.Get(ctx, day)
	if err != nil {
		return domain.Reading[domain.DayCurve]{}, err
	}
	if stored != nil && stored.Value.Closed {
		return *stored, nil
	}
	state, err := c.plant.State(ctx)
	if err != nil {
		return domain.Reading[domain.DayCurve]{}, err
	}

	end := day.AddDays(1).Start(connection.Plant.Location())
	var previous *domain.Reading[domain.DayCurve]
	reading, err := Load(ctx, c.refresher, LoadSpec[domain.DayCurve]{
		Key: "curve:" + day.String(),
		Read: func(ctx context.Context) (_ *domain.Reading[domain.DayCurve], err error) {
			previous, err = c.curves.Get(ctx, day)
			return previous, err
		},
		Due: func(stored domain.Reading[domain.DayCurve]) bool {
			return !stored.Value.Closed && dueAfterMeasurement(now, ttlOfPeriod(end, stored.Freshness.FetchedAt), stored.Freshness, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[domain.DayCurve], error) {
			samples, err := c.gateway.PowerSamples(ctx, connection.Token, connection.Plant, day)
			if err != nil {
				return domain.Reading[domain.DayCurve]{}, err
			}
			closed := measuredSince(state, end)
			if len(samples) == 0 {
				closed = false
				if previous != nil {
					samples = previous.Value.Samples
					closed = gapIsFinal(state, end, previous.Freshness.FetchedAt, now)
				}
			}
			reading := domain.Reading[domain.DayCurve]{
				Value: domain.DayCurve{Day: day, Samples: samples, Closed: closed},
			}
			if len(samples) > 0 {
				reading.Freshness.MeasuredAt = &samples[len(samples)-1].At
			}
			return reading, nil
		},
		Write: c.curves.Save,
	})
	if err != nil {
		return domain.Reading[domain.DayCurve]{}, err
	}
	if !reading.Value.Closed {
		reading.Freshness = inheritStale(now, ttlOfPeriod(end, reading.Freshness.FetchedAt), reading.Freshness, state)
	}
	return reading, nil
}

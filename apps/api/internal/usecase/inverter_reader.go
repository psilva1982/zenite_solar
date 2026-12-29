package usecase

import (
	"context"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const inverterSnapshot = "inverter"

// InverterReader reads the latest measurement of the inverter.
type InverterReader struct {
	connector *Connector
	gateway   SolarmanGateway
	plant     *PlantReader
	settings  SettingsStore
	snapshots SnapshotStore
	refresher *Refresher
	clock     Clock
}

func NewInverterReader(
	connector *Connector, gateway SolarmanGateway, plant *PlantReader, settings SettingsStore,
	snapshots SnapshotStore, refresher *Refresher, clock Clock,
) *InverterReader {
	return &InverterReader{
		connector: connector, gateway: gateway, plant: plant, settings: settings,
		snapshots: snapshots, refresher: refresher, clock: clock,
	}
}

func (i *InverterReader) Current(ctx context.Context) (domain.Reading[domain.InverterReading], error) {
	none := domain.Reading[domain.InverterReading]{}
	connection, err := i.connector.Current(ctx)
	if err != nil {
		return none, err
	}
	now := i.clock()
	if connection.InverterSerial == "" {
		none.Value.State = domain.DeviceUnknown
		none.Freshness.FetchedAt = now
		return none, nil
	}
	settings, err := i.settings.Get(ctx)
	if err != nil {
		return none, err
	}
	state, err := i.plant.State(ctx)
	if err != nil {
		return none, err
	}

	reading, err := Load(ctx, i.refresher, LoadSpec[domain.InverterReading]{
		Key: inverterSnapshot,
		Read: func(ctx context.Context) (*domain.Reading[domain.InverterReading], error) {
			return readSnapshot[domain.InverterReading](ctx, i.snapshots, inverterSnapshot, "")
		},
		Due: func(stored domain.Reading[domain.InverterReading]) bool {
			return dueAfterMeasurement(now, settings.RefreshInterval, stored.Freshness, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[domain.InverterReading], error) {
			value, measuredAt, err := i.gateway.Inverter(ctx, connection.Token, connection.InverterSerial)
			return domain.Reading[domain.InverterReading]{
				Value: value, Freshness: domain.Freshness{MeasuredAt: measuredAt},
			}, err
		},
		Write: func(ctx context.Context, r domain.Reading[domain.InverterReading]) error {
			return i.snapshots.Save(ctx, inverterSnapshot, "", r.Value, r.Freshness)
		},
	})
	if err != nil {
		return none, err
	}
	reading.Freshness = inheritStale(now, settings.RefreshInterval, reading.Freshness, state)
	return reading, nil
}

// lifetimeEnergy is the energy since the installation. The counter of the inverter includes
// what never reached the history of Solarman, for example while the collector was offline. A
// counter below the history belongs to an inverter that replaced another one.
func lifetimeEnergy(
	inverter domain.Reading[domain.InverterReading], years energyReading,
) domain.Reading[*float64] {
	history := domain.SumEnergy(years.Value)
	counter := inverter.Value.ProducedKWh
	if counter == nil || (history != nil && *counter < *history) {
		return domain.Reading[*float64]{Value: history, Freshness: years.Freshness}
	}
	return domain.Reading[*float64]{Value: counter, Freshness: inverter.Freshness}
}

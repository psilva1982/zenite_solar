package usecase

import (
	"context"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const inverterSnapshot = "inverter"

type InverterReport struct {
	Location  *time.Location
	Status    domain.PlantStatus
	Collector domain.DeviceState
	Reading   domain.Reading[domain.InverterReading]
}

// GetInverter reads the electrical measurements of the inverter.
type GetInverter struct {
	connector *Connector
	gateway   SolarmanGateway
	plant     *PlantReader
	settings  SettingsStore
	snapshots SnapshotStore
	refresher *Refresher
	clock     Clock
}

func NewGetInverter(
	connector *Connector, gateway SolarmanGateway, plant *PlantReader, settings SettingsStore,
	snapshots SnapshotStore, refresher *Refresher, clock Clock,
) *GetInverter {
	return &GetInverter{
		connector: connector, gateway: gateway, plant: plant, settings: settings,
		snapshots: snapshots, refresher: refresher, clock: clock,
	}
}

func (u *GetInverter) Execute(ctx context.Context) (InverterReport, error) {
	connection, err := u.connector.Current(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	settings, err := u.settings.Get(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	// The collector state comes with the plant, so it does not need a call of its own.
	state, err := u.plant.State(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	now := u.clock()
	report := InverterReport{
		Location:  connection.Plant.Location(),
		Status:    domain.DeriveStatus(now, state.Value),
		Collector: state.Value.Collector,
	}
	if connection.InverterSerial == "" {
		report.Reading.Value.State = domain.DeviceUnknown
		report.Reading.Freshness.FetchedAt = now
		return report, nil
	}

	report.Reading, err = Load(ctx, u.refresher, LoadSpec[domain.InverterReading]{
		Key: inverterSnapshot,
		Read: func(ctx context.Context) (*domain.Reading[domain.InverterReading], error) {
			return readSnapshot[domain.InverterReading](ctx, u.snapshots, inverterSnapshot, "")
		},
		Due: func(stored domain.Reading[domain.InverterReading]) bool {
			return dueAfterMeasurement(now, settings.RefreshInterval, stored.Freshness, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[domain.InverterReading], error) {
			value, measuredAt, err := u.gateway.Inverter(ctx, connection.Token, connection.InverterSerial)
			return domain.Reading[domain.InverterReading]{
				Value: value, Freshness: domain.Freshness{MeasuredAt: measuredAt},
			}, err
		},
		Write: func(ctx context.Context, r domain.Reading[domain.InverterReading]) error {
			return u.snapshots.Save(ctx, inverterSnapshot, "", r.Value, r.Freshness)
		},
	})
	if err != nil {
		return InverterReport{}, err
	}
	report.Reading.Freshness = inheritStale(now, settings.RefreshInterval, report.Reading.Freshness, state)
	return report, nil
}

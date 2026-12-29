package usecase

import (
	"context"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type InverterReport struct {
	Location  *time.Location
	Status    domain.PlantStatus
	Collector domain.DeviceState
	Reading   domain.Reading[domain.InverterReading]
}

// GetInverter reports the electrical measurements of the inverter.
type GetInverter struct {
	connector *Connector
	plant     *PlantReader
	inverter  *InverterReader
	clock     Clock
}

func NewGetInverter(connector *Connector, plant *PlantReader, inverter *InverterReader, clock Clock) *GetInverter {
	return &GetInverter{connector: connector, plant: plant, inverter: inverter, clock: clock}
}

func (u *GetInverter) Execute(ctx context.Context) (InverterReport, error) {
	connection, err := u.connector.Current(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	// The collector state comes with the plant, so it does not need a call of its own.
	state, err := u.plant.State(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	reading, err := u.inverter.Current(ctx)
	if err != nil {
		return InverterReport{}, err
	}
	return InverterReport{
		Location:  connection.Plant.Location(),
		Status:    domain.DeriveStatus(u.clock(), state.Value),
		Collector: state.Value.Collector,
		Reading:   reading,
	}, nil
}

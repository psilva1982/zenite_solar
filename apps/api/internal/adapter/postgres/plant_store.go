package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type PlantStore struct {
	pool    *pgxpool.Pool
	queries *gen.Queries
}

func NewPlantStore(pool *pgxpool.Pool) *PlantStore {
	return &PlantStore{pool: pool, queries: gen.New(pool)}
}

func (s *PlantStore) Get(ctx context.Context) (domain.Plant, []domain.Device, bool, error) {
	row, err := s.queries.GetPlant(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Plant{}, nil, false, nil
	}
	if err != nil {
		return domain.Plant{}, nil, false, fmt.Errorf("get the plant: %w", err)
	}
	rows, err := s.queries.ListDevices(ctx)
	if err != nil {
		return domain.Plant{}, nil, false, fmt.Errorf("list the devices: %w", err)
	}
	devices := make([]domain.Device, len(rows))
	for i, device := range rows {
		devices[i] = domain.Device{
			SolarmanID: device.SolarmanID, SerialNumber: device.SerialNumber, Type: domain.DeviceType(device.Type),
		}
	}
	return domain.Plant{
		SolarmanID:  row.SolarmanID,
		Name:        row.Name,
		CapacityKWp: row.CapacityKwp,
		Latitude:    row.Latitude,
		Longitude:   row.Longitude,
		Timezone:    row.Timezone,
		StartedAt:   row.StartedAt,
	}, devices, true, nil
}

func (s *PlantStore) Save(ctx context.Context, plant domain.Plant, devices []domain.Device) error {
	rows := make([]gen.InsertDevicesParams, len(devices))
	for i, device := range devices {
		rows[i] = gen.InsertDevicesParams{
			SolarmanID: device.SolarmanID, SerialNumber: device.SerialNumber, Type: string(device.Type),
		}
	}
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.SavePlant(ctx, gen.SavePlantParams{
			SolarmanID:  plant.SolarmanID,
			Name:        plant.Name,
			CapacityKwp: plant.CapacityKWp,
			Timezone:    plant.Timezone,
			Latitude:    plant.Latitude,
			Longitude:   plant.Longitude,
			StartedAt:   plant.StartedAt,
		}); err != nil {
			return err
		}
		if err := queries.DeleteDevices(ctx); err != nil {
			return err
		}
		_, err := queries.InsertDevices(ctx, rows)
		return err
	})
	if err != nil {
		return fmt.Errorf("save the plant: %w", err)
	}
	return nil
}

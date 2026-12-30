package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

type EnergyStore struct {
	pool    *pgxpool.Pool
	queries *gen.Queries
}

func NewEnergyStore(pool *pgxpool.Pool) *EnergyStore {
	return &EnergyStore{pool: pool, queries: gen.New(pool)}
}

func (s *EnergyStore) List(
	ctx context.Context, g domain.Granularity, from, to domain.Date,
) ([]usecase.StoredEnergy, error) {
	rows, err := s.queries.ListGeneration(ctx, gen.ListGenerationParams{
		Granularity: string(g), FirstDay: fromDate(from), LastDay: fromDate(to),
	})
	if err != nil {
		return nil, fmt.Errorf("list the energy by %s: %w", g, err)
	}
	stored := make([]usecase.StoredEnergy, len(rows))
	for i, row := range rows {
		stored[i] = usecase.StoredEnergy{
			Point:     domain.EnergyPoint{Start: toDate(row.PeriodStart), EnergyKWh: row.EnergyKwh, Closed: row.Closed},
			FetchedAt: row.FetchedAt,
		}
	}
	return stored, nil
}

func (s *EnergyStore) Upsert(
	ctx context.Context, g domain.Granularity, points []domain.EnergyPoint, fetchedAt time.Time,
) error {
	rows := make([]gen.UpsertGenerationParams, len(points))
	for i, point := range points {
		rows[i] = gen.UpsertGenerationParams{
			Granularity: string(g),
			PeriodStart: fromDate(point.Start),
			EnergyKwh:   point.EnergyKWh,
			Closed:      point.Closed,
			FetchedAt:   fetchedAt,
		}
	}
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var errs []error
		s.queries.WithTx(tx).UpsertGeneration(ctx, rows).Exec(func(_ int, err error) {
			errs = append(errs, err)
		})
		return errors.Join(errs...)
	})
	if err != nil {
		return fmt.Errorf("save the energy by %s: %w", g, err)
	}
	return nil
}

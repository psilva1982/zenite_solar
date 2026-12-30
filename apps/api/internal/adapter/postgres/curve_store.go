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

type CurveStore struct {
	pool    *pgxpool.Pool
	queries *gen.Queries
}

func NewCurveStore(pool *pgxpool.Pool) *CurveStore {
	return &CurveStore{pool: pool, queries: gen.New(pool)}
}

func (s *CurveStore) Get(ctx context.Context, day domain.Date) (*domain.Reading[domain.DayCurve], error) {
	row, err := s.queries.GetCurve(ctx, fromDate(day))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get the curve of %s: %w", day, err)
	}
	rows, err := s.queries.ListSamples(ctx, fromDate(day))
	if err != nil {
		return nil, fmt.Errorf("list the samples of %s: %w", day, err)
	}
	samples := make([]domain.PowerSample, len(rows))
	for i, sample := range rows {
		samples[i] = domain.PowerSample{At: sample.MeasuredAt, PowerKW: sample.PowerKw}
	}
	return &domain.Reading[domain.DayCurve]{
		Value:     domain.DayCurve{Day: day, Samples: samples, Closed: row.Closed},
		Freshness: domain.Freshness{MeasuredAt: row.MeasuredAt, FetchedAt: row.FetchedAt},
	}, nil
}

func (s *CurveStore) Save(ctx context.Context, r domain.Reading[domain.DayCurve]) error {
	day := fromDate(r.Value.Day)
	rows := make([]gen.InsertSamplesParams, len(r.Value.Samples))
	for i, sample := range r.Value.Samples {
		rows[i] = gen.InsertSamplesParams{Day: day, MeasuredAt: sample.At, PowerKw: sample.PowerKW}
	}
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.SaveCurve(ctx, gen.SaveCurveParams{
			Day:        day,
			MeasuredAt: r.Freshness.MeasuredAt,
			Closed:     r.Value.Closed,
			FetchedAt:  r.Freshness.FetchedAt,
		}); err != nil {
			return err
		}
		if err := queries.DeleteSamples(ctx, day); err != nil {
			return err
		}
		_, err := queries.InsertSamples(ctx, rows)
		return err
	})
	if err != nil {
		return fmt.Errorf("save the curve of %s: %w", r.Value.Day, err)
	}
	return nil
}

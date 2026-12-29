package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type SnapshotStore struct{ queries *gen.Queries }

func NewSnapshotStore(pool *pgxpool.Pool) *SnapshotStore {
	return &SnapshotStore{queries: gen.New(pool)}
}

func (s *SnapshotStore) Get(ctx context.Context, kind, period string, into any) (*domain.Freshness, error) {
	row, err := s.queries.GetSnapshot(ctx, gen.GetSnapshotParams{Kind: kind, Period: period})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get the %s snapshot: %w", kind, err)
	}
	if err := json.Unmarshal(row.Payload, into); err != nil {
		return nil, fmt.Errorf("decode the %s snapshot: %w", kind, err)
	}
	return &domain.Freshness{MeasuredAt: row.MeasuredAt, FetchedAt: row.FetchedAt}, nil
}

func (s *SnapshotStore) Save(ctx context.Context, kind, period string, value any, f domain.Freshness) error {
	payload, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode the %s snapshot: %w", kind, err)
	}
	err = s.queries.SaveSnapshot(ctx, gen.SaveSnapshotParams{
		Kind: kind, Period: period, Payload: payload, MeasuredAt: f.MeasuredAt, FetchedAt: f.FetchedAt,
	})
	if err != nil {
		return fmt.Errorf("save the %s snapshot: %w", kind, err)
	}
	return nil
}

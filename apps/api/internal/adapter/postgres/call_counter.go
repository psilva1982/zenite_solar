package postgres

import (
	"context"
	"errors"
	"fmt"
	"math"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// CallCounter counts the calls to Solarman per day.
type CallCounter struct{ queries *gen.Queries }

func NewCallCounter(pool *pgxpool.Pool) *CallCounter {
	return &CallCounter{queries: gen.New(pool)}
}

// Reserve counts a call, or returns domain.ErrQuotaExhausted when the day already has limit calls.
func (c *CallCounter) Reserve(ctx context.Context, day domain.Date, limit int) error {
	_, err := c.queries.ReserveCall(ctx, gen.ReserveCallParams{
		Day: fromDate(day), CallLimit: int32(min(limit, math.MaxInt32)), //nolint:gosec // bounded above
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrQuotaExhausted
	}
	if err != nil {
		return fmt.Errorf("reserve a Solarman call: %w", err)
	}
	return nil
}

// Record counts a call that must not be refused.
func (c *CallCounter) Record(ctx context.Context, day domain.Date) error {
	if err := c.queries.RecordCall(ctx, fromDate(day)); err != nil {
		return fmt.Errorf("record a Solarman call: %w", err)
	}
	return nil
}

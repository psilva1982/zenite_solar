package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

type PushDeviceStore struct {
	pool    *pgxpool.Pool
	queries *gen.Queries
}

func NewPushDeviceStore(pool *pgxpool.Pool) *PushDeviceStore {
	return &PushDeviceStore{pool: pool, queries: gen.New(pool)}
}

func (s *PushDeviceStore) Register(ctx context.Context, sessionHash []byte, pushToken string, at time.Time) error {
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		// Registrations wait for each other: the delete does not see a row that another one has not committed yet,
		// and the insert would then fail, because each session has one phone. Reads are not blocked.
		if err := queries.LockPushDevices(ctx); err != nil {
			return err
		}
		if err := queries.DeletePushDeviceOfSession(ctx, sessionHash); err != nil {
			return err
		}
		return queries.SavePushDevice(ctx, gen.SavePushDeviceParams{
			PushToken: pushToken, SessionHash: sessionHash, RegisteredAt: at,
		})
	})
	if err != nil {
		return fmt.Errorf("register the phone: %w", err)
	}
	return nil
}

func (s *PushDeviceStore) List(ctx context.Context, now time.Time) ([]usecase.PushDevice, error) {
	rows, err := s.queries.ListPushDevices(ctx, now)
	if err != nil {
		return nil, fmt.Errorf("list the phones: %w", err)
	}
	devices := make([]usecase.PushDevice, len(rows))
	for i, row := range rows {
		devices[i] = usecase.PushDevice{PushToken: row.PushToken, SessionValid: row.SessionValid}
	}
	return devices, nil
}

func (s *PushDeviceStore) Remove(ctx context.Context, pushToken string) error {
	if err := s.queries.DeletePushDevice(ctx, pushToken); err != nil {
		return fmt.Errorf("remove the phone: %w", err)
	}
	return nil
}

func (s *PushDeviceStore) RemoveOfSession(ctx context.Context, sessionHash []byte) error {
	if err := s.queries.DeletePushDeviceOfSession(ctx, sessionHash); err != nil {
		return fmt.Errorf("remove the phone of the session: %w", err)
	}
	return nil
}

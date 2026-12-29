package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
)

type SessionStore struct{ queries *gen.Queries }

func NewSessionStore(pool *pgxpool.Pool) *SessionStore {
	return &SessionStore{queries: gen.New(pool)}
}

func (s *SessionStore) Create(ctx context.Context, hash []byte, createdAt, expiresAt time.Time) error {
	err := s.queries.CreateSession(ctx, gen.CreateSessionParams{TokenHash: hash, CreatedAt: createdAt, ExpiresAt: expiresAt})
	if err != nil {
		return fmt.Errorf("create the session: %w", err)
	}
	return nil
}

func (s *SessionStore) Find(ctx context.Context, hash []byte) (time.Time, bool, error) {
	expiresAt, err := s.queries.FindSession(ctx, hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, fmt.Errorf("find the session: %w", err)
	}
	return expiresAt, true, nil
}

func (s *SessionStore) Delete(ctx context.Context, hash []byte) error {
	if err := s.queries.DeleteSession(ctx, hash); err != nil {
		return fmt.Errorf("delete the session: %w", err)
	}
	return nil
}

func (s *SessionStore) DeleteAll(ctx context.Context) error {
	if err := s.queries.DeleteAllSessions(ctx); err != nil {
		return fmt.Errorf("delete the sessions: %w", err)
	}
	return nil
}

func (s *SessionStore) DeleteExpired(ctx context.Context, now time.Time) error {
	if err := s.queries.DeleteExpiredSessions(ctx, now); err != nil {
		return fmt.Errorf("delete the expired sessions: %w", err)
	}
	return nil
}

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

type AccountStore struct{ queries *gen.Queries }

func NewAccountStore(pool *pgxpool.Pool) *AccountStore {
	return &AccountStore{queries: gen.New(pool)}
}

func (s *AccountStore) Get(ctx context.Context) (string, domain.SolarmanToken, bool, error) {
	row, err := s.queries.GetAccount(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", domain.SolarmanToken{}, false, nil
	}
	if err != nil {
		return "", domain.SolarmanToken{}, false, fmt.Errorf("get the account: %w", err)
	}
	return row.Email, domain.SolarmanToken{AccessToken: row.AccessToken, ExpiresAt: row.ExpiresAt}, true, nil
}

func (s *AccountStore) Save(ctx context.Context, email string, token domain.SolarmanToken) error {
	err := s.queries.SaveAccount(ctx, gen.SaveAccountParams{
		Email: email, AccessToken: token.AccessToken, ExpiresAt: token.ExpiresAt,
	})
	if err != nil {
		return fmt.Errorf("save the account: %w", err)
	}
	return nil
}

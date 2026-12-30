package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type SettingsStore struct{ queries *gen.Queries }

func NewSettingsStore(pool *pgxpool.Pool) *SettingsStore {
	return &SettingsStore{queries: gen.New(pool)}
}

func (s *SettingsStore) Get(ctx context.Context) (domain.Settings, error) {
	row, err := s.queries.GetSettings(ctx)
	if err != nil {
		return domain.Settings{}, fmt.Errorf("get the settings: %w", err)
	}
	return domain.Settings{
		TariffPerKWh:    row.TariffPerKwh,
		RefreshInterval: time.Duration(row.RefreshIntervalMinutes) * time.Minute,
	}, nil
}

func (s *SettingsStore) Save(ctx context.Context, settings domain.Settings) error {
	err := s.queries.SaveSettings(ctx, gen.SaveSettingsParams{
		TariffPerKwh:           settings.TariffPerKWh,
		RefreshIntervalMinutes: int16(settings.RefreshInterval / time.Minute), //nolint:gosec // 5, 10 or 15
	})
	if err != nil {
		return fmt.Errorf("save the settings: %w", err)
	}
	return nil
}

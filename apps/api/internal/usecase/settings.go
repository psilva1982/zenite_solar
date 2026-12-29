package usecase

import (
	"context"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type Settings struct {
	store SettingsStore
}

func NewSettings(s SettingsStore) *Settings {
	return &Settings{store: s}
}

func (u *Settings) Get(ctx context.Context) (domain.Settings, error) {
	return u.store.Get(ctx)
}

// Update returns the settings as stored, because the tariff is rounded to four decimals.
func (u *Settings) Update(ctx context.Context, s domain.Settings) (domain.Settings, error) {
	if err := u.store.Save(ctx, s); err != nil {
		return domain.Settings{}, err
	}
	return u.store.Get(ctx)
}

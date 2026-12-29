// Package usecase implements the operations of the API and defines what they need from outside.
package usecase

import (
	"context"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// AccountStore keeps the Solarman account that the API uses.
type AccountStore interface {
	Get(ctx context.Context) (email string, token domain.SolarmanToken, found bool, err error)
	Save(ctx context.Context, email string, token domain.SolarmanToken) error
}

// SessionStore keeps the sessions of the devices, identified by the hash of their token.
type SessionStore interface {
	Create(ctx context.Context, hash []byte, createdAt, expiresAt time.Time) error
	Find(ctx context.Context, hash []byte) (expiresAt time.Time, found bool, err error)
	Delete(ctx context.Context, hash []byte) error
	DeleteAll(ctx context.Context) error
	DeleteExpired(ctx context.Context, now time.Time) error
}

type SettingsStore interface {
	Get(ctx context.Context) (domain.Settings, error)
	Save(ctx context.Context, s domain.Settings) error
}

type PlantStore interface {
	Get(ctx context.Context) (plant domain.Plant, devices []domain.Device, found bool, err error)
	// Save replaces the plant and all of its devices.
	Save(ctx context.Context, plant domain.Plant, devices []domain.Device) error
}

type StoredEnergy struct {
	Point     domain.EnergyPoint
	FetchedAt time.Time
}

type EnergyStore interface {
	// List returns the stored points between from and to, both included, in order.
	List(ctx context.Context, g domain.Granularity, from, to domain.Date) ([]StoredEnergy, error)
	Upsert(ctx context.Context, g domain.Granularity, points []domain.EnergyPoint, fetchedAt time.Time) error
}

type CurveStore interface {
	// Get returns nil when the day was never fetched.
	Get(ctx context.Context, day domain.Date) (*domain.Reading[domain.DayCurve], error)
	Save(ctx context.Context, r domain.Reading[domain.DayCurve]) error
}

// SnapshotStore keeps the latest value of each kind and period.
type SnapshotStore interface {
	// Get decodes the value into the pointer and returns nil when there is none.
	Get(ctx context.Context, kind, period string, into any) (*domain.Freshness, error)
	Save(ctx context.Context, kind, period string, value any, f domain.Freshness) error
}

// SolarmanGateway reads the plant data. The errors are the ones of the domain package.
type SolarmanGateway interface {
	Login(ctx context.Context, email, password string) (domain.SolarmanToken, error)
	ListPlants(ctx context.Context, token string) ([]domain.PlantState, error)
	ListDevices(ctx context.Context, token string, plantID int64) ([]domain.Device, error)
	// PowerSamples returns the curve of the day in time order.
	PowerSamples(ctx context.Context, token string, plant domain.Plant, day domain.Date) ([]domain.PowerSample, error)
	// Energy returns only the periods that Solarman knows, between from and to, both included.
	Energy(
		ctx context.Context, token string, plant domain.Plant, g domain.Granularity, from, to domain.Date,
	) ([]domain.EnergyPoint, error)
	// Inverter also returns when the values were measured, or nil when Solarman does not tell.
	Inverter(ctx context.Context, token, serialNumber string) (domain.InverterReading, *time.Time, error)
	// Alerts returns domain.ErrCapabilityLocked while the App ID has no access to the alert list.
	Alerts(ctx context.Context, token string, plant domain.Plant, from, to domain.Date) ([]domain.Alert, error)
}

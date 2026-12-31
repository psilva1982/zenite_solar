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

// PushDevice is a phone that gets notices.
type PushDevice struct {
	PushToken    string
	SessionValid bool
}

// PushDeviceStore keeps the phones. They outlive their session, to be told that it ended.
type PushDeviceStore interface {
	// Register leaves one phone per session and one session per phone.
	Register(ctx context.Context, sessionHash []byte, pushToken string, at time.Time) error
	List(ctx context.Context, now time.Time) ([]PushDevice, error)
	Remove(ctx context.Context, pushToken string) error
	RemoveOfSession(ctx context.Context, sessionHash []byte) error
}

// PushTicket is a message that the push service accepted and may still fail to deliver.
type PushTicket struct {
	ID, PushToken string
	SentAt        time.Time
}

// NoticeStore keeps the notices that went out and the tickets whose receipts are still to be read.
type NoticeStore interface {
	WasSent(ctx context.Context, kind domain.NoticeKind, period domain.Date) (bool, error)
	// SaveSent keeps the first notice of each kind and period.
	SaveSent(ctx context.Context, n domain.Notice, at time.Time) error
	SaveTickets(ctx context.Context, tickets []PushTicket) error
	// Tickets returns the ones sent until the time, included.
	Tickets(ctx context.Context, sentUntil time.Time) ([]PushTicket, error)
	ForgetTickets(ctx context.Context, ids []string) error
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

// PushOutcome is what the push service says about the message of one phone.
type PushOutcome struct {
	TicketID     string // empty when the message was refused
	Unregistered bool   // the app is no longer on the phone
	Problem      string // code of any other refusal, such as "MismatchSenderId"
}

type PushSender interface {
	// Send returns one outcome per phone, in the same order.
	Send(ctx context.Context, n domain.Notice, pushTokens []string) ([]PushOutcome, error)
	// Receipts returns only the ones that are ready.
	Receipts(ctx context.Context, ticketIDs []string) (map[string]PushOutcome, error)
}

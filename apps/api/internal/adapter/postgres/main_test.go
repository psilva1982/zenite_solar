package postgres

import (
	"context"
	"log"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
	"github.com/testcontainers/testcontainers-go"
	container "github.com/testcontainers/testcontainers-go/modules/postgres"

	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

var (
	_ usecase.AccountStore  = (*AccountStore)(nil)
	_ usecase.SessionStore  = (*SessionStore)(nil)
	_ usecase.SettingsStore = (*SettingsStore)(nil)
	_ usecase.PlantStore    = (*PlantStore)(nil)
	_ usecase.EnergyStore   = (*EnergyStore)(nil)
	_ usecase.CurveStore    = (*CurveStore)(nil)
	_ usecase.SnapshotStore = (*SnapshotStore)(nil)
)

var (
	databaseURL string
	pool        *pgxpool.Pool
)

func TestMain(m *testing.M) {
	os.Exit(runWithDatabase(m))
}

func runWithDatabase(m *testing.M) int {
	ctx := context.Background()
	db, err := container.Run(ctx, "postgres:18-alpine", container.BasicWaitStrategies())
	defer func() {
		if err := testcontainers.TerminateContainer(db); err != nil {
			log.Printf("terminate PostgreSQL: %v", err)
		}
	}()
	if err != nil {
		log.Printf("start PostgreSQL (is Docker running?): %v", err)
		return 1
	}
	if databaseURL, err = db.ConnectionString(ctx, "sslmode=disable"); err != nil {
		log.Printf("PostgreSQL address: %v", err)
		return 1
	}
	if applied, err := Migrate(ctx, databaseURL); err != nil || applied == 0 {
		log.Printf("migrate: applied %d, error %v", applied, err)
		return 1
	}
	if pool, err = pgxpool.New(ctx, databaseURL); err != nil {
		log.Printf("connect: %v", err)
		return 1
	}
	defer pool.Close()
	return m.Run()
}

func resetDatabase(t *testing.T) {
	t.Helper()
	_, err := pool.Exec(t.Context(), `
		TRUNCATE solarman_account, sessions, settings, plant, devices, generation,
			power_curves, power_samples, snapshots, solarman_calls;
		INSERT INTO settings DEFAULT VALUES;`)
	require.NoError(t, err)
}

func ptr[T any](value T) *T { return &value }

func requireSameInstant(t *testing.T, want, got time.Time) {
	t.Helper()
	require.True(t, want.Equal(got), "want %s, got %s", want, got)
}

var instant = time.Date(2026, 12, 29, 13, 45, 30, 0, time.UTC)

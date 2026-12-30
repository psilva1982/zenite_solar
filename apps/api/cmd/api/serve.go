package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi"
	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres"
	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/solarman"
	"github.com/psilva1982/zenite_solar/apps/api/internal/config"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

const (
	startupTimeout  = 10 * time.Second
	shutdownTimeout = 10 * time.Second
	// A response may wait for a few Solarman fetches in a row.
	writeTimeout = 2 * time.Minute
)

func runServe(ctx context.Context, getenv func(string) string, stdout, stderr io.Writer) int {
	cfg, err := config.Load(getenv)
	if err != nil {
		return fail(stderr, err)
	}
	ctx, stop := signal.NotifyContext(ctx, syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	logger := slog.New(slog.NewJSONHandler(stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))

	pool, err := connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return fail(stderr, err)
	}
	defer pool.Close()
	handler, err := newHandler(cfg, pool, time.Now, logger)
	if err != nil {
		return fail(stderr, err)
	}
	if err := listen(ctx, cfg.HTTPAddr, handler, logger); err != nil {
		return fail(stderr, err)
	}
	return 0
}

func connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	ctx, cancel := context.WithTimeout(ctx, startupTimeout)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("connect to the database: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to the database: %w", err)
	}
	return pool, nil
}

// newHandler builds the API and connects its parts.
func newHandler(cfg config.Config, pool *pgxpool.Pool, clock usecase.Clock, logger *slog.Logger) (http.Handler, error) {
	client := solarman.NewClient(cfg.SolarmanBaseURL, cfg.SolarmanAppID, cfg.SolarmanAppSecret, &http.Client{},
		countCalls(postgres.NewCallCounter(pool), clock, cfg.DailyCallLimit))
	gateway := solarman.NewGateway(client, clock)

	accounts := postgres.NewAccountStore(pool)
	sessions := postgres.NewSessionStore(pool)
	settings := postgres.NewSettingsStore(pool)
	plants := postgres.NewPlantStore(pool)
	snapshots := postgres.NewSnapshotStore(pool)

	refresher := usecase.NewRefresher(clock, logger)
	connector := usecase.NewConnector(accounts, plants, clock)
	plant := usecase.NewPlantReader(connector, gateway, settings, snapshots, refresher, clock)
	curves := usecase.NewCurveReader(connector, gateway, postgres.NewCurveStore(pool), plant, refresher, clock)
	inverter := usecase.NewInverterReader(connector, gateway, plant, settings, snapshots, refresher, clock)
	energies := usecase.NewEnergyReader(connector, gateway, postgres.NewEnergyStore(pool), plant, refresher, clock)

	return httpapi.NewRouter(httpapi.Deps{
		Login:          usecase.NewLogin(gateway, accounts, sessions, plants, clock, cfg.AllowedEmail, cfg.SolarmanStationID),
		Sessions:       usecase.NewSessions(sessions, accounts, postgres.NewPushDeviceStore(pool), clock),
		Settings:       usecase.NewSettings(settings),
		Overview:       usecase.NewGetOverview(connector, plant, curves, energies, inverter, settings, clock),
		Generation:     usecase.NewGetGeneration(connector, curves, energies, inverter, settings, clock),
		Inverter:       usecase.NewGetInverter(connector, plant, inverter, clock),
		Alerts:         usecase.NewGetAlerts(connector, gateway, plant, snapshots, refresher, clock),
		Ping:           pool.Ping,
		AllowedOrigins: cfg.CORSAllowedOrigins,
		CookieSecure:   cfg.CookieSecure,
		InverterName:   cfg.InverterName,
		ClientIPHeader: cfg.ClientIPHeader,
		Logger:         logger,
	})
}

// countCalls enforces the daily limit. Logins stay out of it: whoever knows the e-mail could otherwise
// stop the readings of the day with wrong passwords.
func countCalls(counter *postgres.CallCounter, clock usecase.Clock, limit int) solarman.BeforeRequest {
	return func(ctx context.Context, login bool) error {
		if login {
			return nil
		}
		return counter.Reserve(ctx, domain.DateOf(clock(), time.UTC), limit)
	}
}

// listen serves until ctx ends and then lets the running requests finish.
func listen(ctx context.Context, address string, handler http.Handler, logger *slog.Logger) error {
	listener, err := (&net.ListenConfig{}).Listen(ctx, "tcp", address)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	server := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       2 * time.Minute,
		ErrorLog:          slog.NewLogLogger(logger.Handler(), slog.LevelWarn),
	}
	logger.InfoContext(ctx, "Listening", "address", listener.Addr().String())

	stopped := make(chan error, 1)
	go func() { stopped <- server.Serve(listener) }()
	select {
	case err := <-stopped:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}

	logger.InfoContext(ctx, "Stopping")
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("stop: %w", err)
	}
	return nil
}

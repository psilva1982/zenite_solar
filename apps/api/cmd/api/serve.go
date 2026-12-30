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

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/expo"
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
	push := expo.NewClient(expo.BaseURL, &http.Client{}, time.Now)
	app, err := newApplication(cfg, pool, time.Now, push, logger)
	if err != nil {
		return fail(stderr, err)
	}
	if err := listen(ctx, cfg.HTTPAddr, app.handler, app.notifier.Run, logger); err != nil {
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

type application struct {
	handler  http.Handler
	notifier *usecase.Notifier
}

// newApplication builds the API and connects its parts. The routes and the notices share the readers, and so the
// waits after a failure.
func newApplication(
	cfg config.Config, pool *pgxpool.Pool, clock usecase.Clock, push usecase.PushSender, logger *slog.Logger,
) (application, error) {
	client := solarman.NewClient(cfg.SolarmanBaseURL, cfg.SolarmanAppID, cfg.SolarmanAppSecret, &http.Client{},
		countCalls(postgres.NewCallCounter(pool), clock, cfg.DailyCallLimit))
	gateway := solarman.NewGateway(client, clock)

	accounts := postgres.NewAccountStore(pool)
	sessions := postgres.NewSessionStore(pool)
	settings := postgres.NewSettingsStore(pool)
	plants := postgres.NewPlantStore(pool)
	devices := postgres.NewPushDeviceStore(pool)
	snapshots := postgres.NewSnapshotStore(pool)

	refresher := usecase.NewRefresher(clock, logger)
	connector := usecase.NewConnector(accounts, plants, clock)
	plant := usecase.NewPlantReader(connector, gateway, settings, snapshots, refresher, clock)
	curves := usecase.NewCurveReader(connector, gateway, postgres.NewCurveStore(pool), plant, refresher, clock)
	inverter := usecase.NewInverterReader(connector, gateway, plant, settings, snapshots, refresher, clock)
	energies := usecase.NewEnergyReader(connector, gateway, postgres.NewEnergyStore(pool), plant, refresher, clock)

	handler, err := httpapi.NewRouter(httpapi.Deps{
		Login:          usecase.NewLogin(gateway, accounts, sessions, plants, clock, cfg.AllowedEmail, cfg.SolarmanStationID),
		Sessions:       usecase.NewSessions(sessions, accounts, devices, clock),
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
	if err != nil {
		return application{}, err
	}
	notifier := usecase.NewNotifier(usecase.NotifierDeps{
		Plants:   plants,
		Sessions: sessions,
		Devices:  devices,
		Notices:  postgres.NewNoticeStore(pool),
		Sender:   push,
		Writer:   usecase.NewNoticeWriter(connector, plant, energies, clock),
		Clock:    clock,
		Logger:   logger,
	})
	return application{handler: handler, notifier: notifier}, nil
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

// listen serves and looks for notices until ctx ends. Without the address there are no notices either: the API that
// has it may be the one that already sends them.
func listen(
	ctx context.Context, address string, handler http.Handler, pass func(context.Context) error, logger *slog.Logger,
) error {
	listener, err := (&net.ListenConfig{}).Listen(ctx, "tcp", address)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	return serve(ctx, listener, handler, pass, logger)
}

// serve lets the running requests and the running pass finish when ctx ends.
func serve(
	ctx context.Context, listener net.Listener, handler http.Handler, pass func(context.Context) error,
	logger *slog.Logger,
) error {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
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
	waitForPass := startNotices(ctx, pass, logger)
	var failure error
	select {
	case err := <-stopped:
		failure = fmt.Errorf("serve: %w", err)
		stop()
	case <-ctx.Done():
		logger.InfoContext(ctx, "Stopping")
	}

	// The requests and the pass share one limit, because Docker kills the container 10 seconds after asking it to stop.
	limit, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
	defer cancel()
	if failure == nil {
		if err := server.Shutdown(limit); err != nil && !errors.Is(err, http.ErrServerClosed) {
			failure = fmt.Errorf("stop: %w", err)
		}
	}
	waitForPass(limit)
	return failure
}

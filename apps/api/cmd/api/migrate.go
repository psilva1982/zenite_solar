package main

import (
	"context"
	"fmt"
	"io"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres"
	"github.com/psilva1982/zenite_solar/apps/api/internal/config"
)

func runMigrate(ctx context.Context, getenv func(string) string, stdout, stderr io.Writer) int {
	cfg, err := config.Load(getenv)
	if err != nil {
		return fail(stderr, err)
	}
	applied, err := postgres.Migrate(ctx, cfg.DatabaseURL)
	if err != nil {
		return fail(stderr, err)
	}
	_, _ = fmt.Fprintf(stdout, "Applied %d migrations.\n", applied)
	return 0
}

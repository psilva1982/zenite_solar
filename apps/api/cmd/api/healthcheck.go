package main

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/config"
)

const healthcheckTimeout = 3 * time.Second

// runHealthcheck asks the server of this container if it is healthy, because the image has no shell nor curl.
func runHealthcheck(ctx context.Context, getenv func(string) string, stderr io.Writer) int {
	cfg, err := config.Load(getenv)
	if err != nil {
		return fail(stderr, err)
	}
	ctx, cancel := context.WithTimeout(ctx, healthcheckTimeout)
	defer cancel()
	if err := checkHealth(ctx, cfg.HTTPAddr); err != nil {
		return fail(stderr, err)
	}
	return 0
}

func checkHealth(ctx context.Context, address string) error {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return fmt.Errorf("read HTTP_ADDR: %w", err)
	}
	if host == "" {
		host = "127.0.0.1"
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+net.JoinHostPort(host, port)+"/healthz", nil)
	if err != nil {
		return fmt.Errorf("check the health: %w", err)
	}
	response, err := http.DefaultClient.Do(request) //nolint:gosec // the address is the one of this server
	if err != nil {
		return fmt.Errorf("check the health: %w", err)
	}
	if err := response.Body.Close(); err != nil {
		return fmt.Errorf("check the health: %w", err)
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("the API answered %s", response.Status)
	}
	return nil
}

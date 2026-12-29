package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"

	"golang.org/x/term"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/solarman"
	"github.com/psilva1982/zenite_solar/apps/api/internal/config"
)

func runProbe(
	ctx context.Context,
	args []string,
	getenv func(string) string,
	readPassword func() (string, error),
	stdout, stderr io.Writer,
) int {
	flags := flag.NewFlagSet("probe", flag.ContinueOnError)
	flags.SetOutput(stderr)
	outDir := flags.String("out", "", "directory for the sanitized responses (required)")
	if err := flags.Parse(args); err != nil {
		return 2
	}
	if *outDir == "" {
		flags.Usage()
		return 2
	}

	cfg, err := config.LoadProbe(getenv)
	if err != nil {
		return fail(stderr, err)
	}
	_, _ = fmt.Fprintf(stdout, "Solarman password for %s: ", cfg.AllowedEmail)
	password, err := readPassword()
	_, _ = fmt.Fprintln(stdout)
	if err != nil {
		return fail(stderr, fmt.Errorf("read the password: %w", err))
	}

	client := solarman.NewClient(cfg.SolarmanBaseURL, cfg.SolarmanAppID, cfg.SolarmanAppSecret, &http.Client{}, nil)
	if err := solarman.Probe(ctx, client, cfg.AllowedEmail, password, *outDir, time.Now()); err != nil {
		return fail(stderr, err)
	}
	_, _ = fmt.Fprintf(stdout, "Responses written to %s. Review them before committing.\n", *outDir)
	return 0
}

func readTerminalPassword() (string, error) {
	password, err := term.ReadPassword(int(os.Stdin.Fd())) //nolint:gosec // file descriptors are small
	return string(password), err
}

func fail(stderr io.Writer, err error) int {
	_, _ = fmt.Fprintln(stderr, "error:", err)
	return 1
}

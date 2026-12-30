// Command api runs the Zênite API and its maintenance tasks.
package main

import (
	"context"
	"fmt"
	"io"
	"os"
)

const usage = `Usage: api <command>

Commands:
  serve        start the HTTP server
  migrate      apply the database migrations
  healthcheck  ask the running server if it is healthy
  probe        record sanitized Solarman responses
`

func main() {
	os.Exit(run(context.Background(), os.Args[1:], os.Stdout, os.Stderr))
}

func run(ctx context.Context, args []string, stdout, stderr io.Writer) int {
	command := ""
	if len(args) > 0 {
		command = args[0]
	}
	switch command {
	case "serve":
		return runServe(ctx, os.Getenv, stdout, stderr)
	case "migrate":
		return runMigrate(ctx, os.Getenv, stdout, stderr)
	case "healthcheck":
		return runHealthcheck(ctx, os.Getenv, stderr)
	case "probe":
		return runProbe(ctx, args[1:], os.Getenv, readTerminalPassword, stdout, stderr)
	default:
		_, _ = fmt.Fprint(stderr, usage)
		return 2
	}
}

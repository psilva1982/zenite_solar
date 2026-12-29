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
  serve    start the HTTP server
  migrate  apply the database migrations
  probe    record sanitized Solarman responses
`

func main() {
	os.Exit(run(context.Background(), os.Args[1:], os.Stdout, os.Stderr))
}

func run(ctx context.Context, args []string, stdout, stderr io.Writer) int {
	if len(args) > 0 && args[0] == "probe" {
		return runProbe(ctx, args[1:], os.Getenv, readTerminalPassword, stdout, stderr)
	}
	_, _ = fmt.Fprint(stderr, usage)
	return 2
}

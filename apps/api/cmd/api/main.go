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

func run(_ context.Context, _ []string, _, stderr io.Writer) int {
	_, _ = fmt.Fprint(stderr, usage)
	return 2
}

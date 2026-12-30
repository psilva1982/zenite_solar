// Package testdb runs PostgreSQL in a container for the integration tests.
package testdb

import (
	"context"
	"fmt"
	"log"

	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
)

// Start returns the URL of an empty database and the function that removes it.
func Start(ctx context.Context) (url string, stop func(), err error) {
	db, err := postgres.Run(ctx, "postgres:18-alpine", postgres.BasicWaitStrategies())
	stop = func() {
		if err := testcontainers.TerminateContainer(db); err != nil {
			log.Printf("terminate PostgreSQL: %v", err)
		}
	}
	if err != nil {
		stop()
		return "", nil, fmt.Errorf("start PostgreSQL (is Docker running?): %w", err)
	}
	url, err = db.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		stop()
		return "", nil, fmt.Errorf("address of PostgreSQL: %w", err)
	}
	return url, stop, nil
}

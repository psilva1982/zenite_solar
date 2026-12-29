// Package postgres stores the data of the API in PostgreSQL.
package postgres

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"

	_ "github.com/jackc/pgx/v5/stdlib" // database/sql driver for sql-migrate
	migrate "github.com/rubenv/sql-migrate"
)

//go:embed migrations/*.sql
var migrations embed.FS

// Migrate applies the pending migrations and returns how many there were.
func Migrate(ctx context.Context, databaseURL string) (applied int, err error) {
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		return 0, fmt.Errorf("open the database: %w", err)
	}
	defer func() { err = errors.Join(err, db.Close()) }()

	source := migrate.EmbedFileSystemMigrationSource{FileSystem: migrations, Root: "migrations"}
	applied, err = migrate.MigrationSet{}.ExecContext(ctx, db, "postgres", source, migrate.Up)
	if err != nil {
		return applied, fmt.Errorf("apply migrations: %w", err)
	}
	return applied, nil
}

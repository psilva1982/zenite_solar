# 0003: PostgreSQL with sqlc and sql-migrate

Accepted on 2026-12-29.

## Context

The API needs to keep history, sessions, settings and the number of calls of the day.

## Decision

PostgreSQL, with queries in SQL files. sqlc generates the Go code, using pgx, and reads the schema from the
migrations. sql-migrate applies them from inside the API binary, with the `migrate` command.

## Alternatives

- **SQLite:** enough for one residence and without a second container. PostgreSQL was the choice of the
  project owner.
- **ORM:** hides the SQL and adds a layer that few queries do not justify.

## Consequences

- Queries are checked against the schema when the code is generated.
- The integration tests need Docker, because they use a real PostgreSQL.
- The types that sqlc generates stay inside the repositories.

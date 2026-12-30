-- name: GetSnapshot :one
SELECT payload, measured_at, fetched_at FROM snapshots WHERE kind = @kind AND period = @period;

-- name: SaveSnapshot :exec
INSERT INTO snapshots (kind, period, payload, measured_at, fetched_at)
VALUES (@kind, @period, @payload, @measured_at, @fetched_at)
ON CONFLICT (kind, period) DO UPDATE
SET payload = excluded.payload, measured_at = excluded.measured_at, fetched_at = excluded.fetched_at;

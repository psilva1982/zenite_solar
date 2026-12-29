-- name: GetCurve :one
SELECT measured_at, closed, fetched_at FROM power_curves WHERE day = @day;

-- name: ListSamples :many
SELECT measured_at, power_kw FROM power_samples WHERE day = @day ORDER BY measured_at;

-- name: SaveCurve :exec
INSERT INTO power_curves (day, measured_at, closed, fetched_at)
VALUES (@day, @measured_at, @closed, @fetched_at)
ON CONFLICT (day) DO UPDATE
SET measured_at = excluded.measured_at, closed = excluded.closed, fetched_at = excluded.fetched_at;

-- name: DeleteSamples :exec
DELETE FROM power_samples WHERE day = @day;

-- name: InsertSamples :copyfrom
INSERT INTO power_samples (day, measured_at, power_kw) VALUES (@day, @measured_at, @power_kw);

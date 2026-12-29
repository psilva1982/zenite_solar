-- name: ListGeneration :many
SELECT period_start, energy_kwh, closed, fetched_at
FROM generation
WHERE granularity = @granularity AND period_start BETWEEN @first_day AND @last_day
ORDER BY period_start;

-- name: UpsertGeneration :batchexec
INSERT INTO generation (granularity, period_start, energy_kwh, closed, fetched_at)
VALUES (@granularity, @period_start, @energy_kwh, @closed, @fetched_at)
ON CONFLICT (granularity, period_start) DO UPDATE
SET energy_kwh = excluded.energy_kwh, closed = excluded.closed, fetched_at = excluded.fetched_at;

-- name: ReserveCall :one
INSERT INTO solarman_calls (day, calls) VALUES (@day, 1)
ON CONFLICT (day) DO UPDATE SET calls = solarman_calls.calls + 1
WHERE solarman_calls.calls < @call_limit::int
RETURNING calls;

-- name: RecordCall :exec
INSERT INTO solarman_calls (day, calls) VALUES (@day, 1)
ON CONFLICT (day) DO UPDATE SET calls = solarman_calls.calls + 1;

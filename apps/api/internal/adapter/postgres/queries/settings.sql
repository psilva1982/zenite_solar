-- name: GetSettings :one
SELECT tariff_per_kwh::float8 AS tariff_per_kwh, refresh_interval_minutes FROM settings;

-- name: SaveSettings :exec
INSERT INTO settings (tariff_per_kwh, refresh_interval_minutes)
VALUES (@tariff_per_kwh::float8, @refresh_interval_minutes)
ON CONFLICT (id) DO UPDATE
SET tariff_per_kwh = excluded.tariff_per_kwh, refresh_interval_minutes = excluded.refresh_interval_minutes;

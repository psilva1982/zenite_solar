-- name: GetPlant :one
SELECT solarman_id, name, capacity_kwp, timezone, latitude, longitude, started_at FROM plant;

-- name: SavePlant :exec
INSERT INTO plant (solarman_id, name, capacity_kwp, timezone, latitude, longitude, started_at)
VALUES (@solarman_id, @name, @capacity_kwp, @timezone, @latitude, @longitude, @started_at)
ON CONFLICT (id) DO UPDATE
SET solarman_id = excluded.solarman_id, name = excluded.name, capacity_kwp = excluded.capacity_kwp,
    timezone = excluded.timezone, latitude = excluded.latitude, longitude = excluded.longitude,
    started_at = excluded.started_at;

-- name: ListDevices :many
SELECT solarman_id, serial_number, type FROM devices ORDER BY solarman_id;

-- name: DeleteDevices :exec
DELETE FROM devices;

-- name: InsertDevices :copyfrom
INSERT INTO devices (solarman_id, serial_number, type) VALUES (@solarman_id, @serial_number, @type);

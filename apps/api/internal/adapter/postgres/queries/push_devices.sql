-- name: LockPushDevices :exec
LOCK TABLE push_devices IN SHARE ROW EXCLUSIVE MODE;

-- name: SavePushDevice :exec
INSERT INTO push_devices (push_token, session_hash, registered_at)
VALUES (@push_token, @session_hash, @registered_at)
ON CONFLICT (push_token) DO UPDATE
SET session_hash = excluded.session_hash, registered_at = excluded.registered_at;

-- name: ListPushDevices :many
SELECT d.push_token, EXISTS (
    SELECT 1 FROM sessions s WHERE s.token_hash = d.session_hash AND s.expires_at > @now
) AS session_valid
FROM push_devices d
ORDER BY d.registered_at, d.push_token;

-- name: DeletePushDevice :exec
DELETE FROM push_devices WHERE push_token = @push_token;

-- name: DeletePushDeviceOfSession :exec
DELETE FROM push_devices WHERE session_hash = @session_hash;

-- name: GetAccount :one
SELECT email, access_token, expires_at FROM solarman_account;

-- name: SaveAccount :exec
INSERT INTO solarman_account (email, access_token, expires_at)
VALUES (@email, @access_token, @expires_at)
ON CONFLICT (id) DO UPDATE
SET email = excluded.email, access_token = excluded.access_token, expires_at = excluded.expires_at;

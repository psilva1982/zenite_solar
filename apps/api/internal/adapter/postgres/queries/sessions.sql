-- name: CreateSession :exec
INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (@token_hash, @created_at, @expires_at);

-- name: FindSession :one
SELECT expires_at FROM sessions WHERE token_hash = @token_hash;

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = @token_hash;

-- name: DeleteAllSessions :exec
DELETE FROM sessions;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE expires_at <= @now;

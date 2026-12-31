-- name: NoticeWasSent :one
SELECT EXISTS (SELECT 1 FROM notices WHERE kind = @kind AND period = @period);

-- name: SaveNotice :exec
INSERT INTO notices (kind, period, title, sent_at)
VALUES (@kind, @period, @title, @sent_at)
ON CONFLICT (kind, period) DO NOTHING;

-- name: InsertPushTickets :copyfrom
INSERT INTO push_tickets (id, push_token, sent_at) VALUES (@id, @push_token, @sent_at);

-- name: ListPushTickets :many
SELECT id, push_token, sent_at FROM push_tickets WHERE sent_at <= @sent_until ORDER BY sent_at, id;

-- name: DeletePushTickets :exec
DELETE FROM push_tickets WHERE id = ANY(@ids::text[]);

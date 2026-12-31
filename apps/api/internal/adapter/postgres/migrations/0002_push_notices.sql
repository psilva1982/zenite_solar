-- +migrate Up
CREATE TABLE push_devices (
    push_token text PRIMARY KEY,
    session_hash bytea NOT NULL UNIQUE,
    registered_at timestamptz NOT NULL
);
CREATE TABLE notices (
    kind text NOT NULL CHECK (kind IN ('daily', 'monthly')),
    period date NOT NULL,
    title text NOT NULL,
    sent_at timestamptz NOT NULL,
    PRIMARY KEY (kind, period)
);
CREATE TABLE push_tickets (
    id text PRIMARY KEY,
    push_token text NOT NULL,
    sent_at timestamptz NOT NULL
);

-- +migrate Down
DROP TABLE push_tickets, notices, push_devices;

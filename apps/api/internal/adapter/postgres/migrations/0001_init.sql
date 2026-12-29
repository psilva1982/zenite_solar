-- +migrate Up
CREATE TABLE solarman_account (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    email text NOT NULL,
    access_token text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE settings (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    tariff_per_kwh numeric(8, 4) NOT NULL DEFAULT 0.95 CHECK (tariff_per_kwh >= 0),
    refresh_interval_minutes smallint NOT NULL DEFAULT 5 CHECK (refresh_interval_minutes IN (5, 10, 15))
);
INSERT INTO settings DEFAULT VALUES;
CREATE TABLE plant (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    solarman_id bigint NOT NULL,
    name text NOT NULL,
    capacity_kwp double precision,
    timezone text NOT NULL,
    latitude double precision,
    longitude double precision,
    started_at timestamptz
);
CREATE TABLE devices (
    solarman_id bigint PRIMARY KEY,
    serial_number text NOT NULL,
    type text NOT NULL CHECK (type IN ('inverter', 'collector', 'other'))
);
CREATE TABLE generation (
    granularity text NOT NULL CHECK (granularity IN ('day', 'month', 'year')),
    period_start date NOT NULL,
    energy_kwh double precision,
    closed boolean NOT NULL,
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (granularity, period_start)
);
CREATE TABLE power_curves (
    day date PRIMARY KEY,
    measured_at timestamptz,
    closed boolean NOT NULL,
    fetched_at timestamptz NOT NULL
);
CREATE TABLE power_samples (
    day date NOT NULL REFERENCES power_curves (day) ON DELETE CASCADE,
    measured_at timestamptz NOT NULL,
    power_kw double precision NOT NULL,
    PRIMARY KEY (day, measured_at)
);
CREATE TABLE snapshots (
    kind text NOT NULL,
    period text NOT NULL DEFAULT '',
    payload jsonb NOT NULL,
    measured_at timestamptz,
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (kind, period)
);
CREATE TABLE solarman_calls (
    day date PRIMARY KEY,
    calls integer NOT NULL
);

-- +migrate Down
DROP TABLE solarman_calls, snapshots, power_samples, power_curves, generation, devices, plant, settings, sessions, solarman_account;

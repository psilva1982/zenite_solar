package config

import (
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func env(values map[string]string) func(string) string {
	return func(name string) string { return values[name] }
}

func required() map[string]string {
	return map[string]string{
		"DATABASE_URL":        "postgres://db/zenite",
		"SOLARMAN_APP_ID":     "app-id",
		"SOLARMAN_APP_SECRET": "app-secret",
		"ALLOWED_EMAIL":       "me@example.com",
	}
}

func TestLoadListsAllMissing(t *testing.T) {
	_, err := Load(env(nil))

	require.Error(t, err)
	for _, name := range []string{"DATABASE_URL", "SOLARMAN_APP_ID", "SOLARMAN_APP_SECRET", "ALLOWED_EMAIL"} {
		assert.ErrorContains(t, err, name)
	}
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := Load(env(required()))

	require.NoError(t, err)
	assert.Equal(t, Config{
		DatabaseURL:        "postgres://db/zenite",
		SolarmanBaseURL:    "https://globalapi.solarmanpv.com",
		SolarmanAppID:      "app-id",
		SolarmanAppSecret:  "app-secret",
		DailyCallLimit:     540,
		AllowedEmail:       "me@example.com",
		CORSAllowedOrigins: []string{"http://localhost:8081"},
		CookieSecure:       true,
		HTTPAddr:           ":8080",
		LogLevel:           slog.LevelInfo,
	}, cfg)
}

func TestLoadReadsEveryVariable(t *testing.T) {
	values := required()
	values["SOLARMAN_BASE_URL"] = "https://api.solarmanpv.com/"
	values["SOLARMAN_STATION_ID"] = "895"
	values["SOLARMAN_DAILY_CALL_LIMIT"] = "100"
	values["INVERTER_NAME"] = "Bedin Solar"
	values["CORS_ALLOWED_ORIGINS"] = "https://zenite.example.com, http://localhost:8081"
	values["COOKIE_SECURE"] = "false"
	values["HTTP_ADDR"] = ":9000"
	values["LOG_LEVEL"] = "debug"
	values["CLIENT_IP_HEADER"] = "CF-Connecting-IP"

	cfg, err := Load(env(values))

	require.NoError(t, err)
	assert.Equal(t, "https://api.solarmanpv.com", cfg.SolarmanBaseURL)
	assert.EqualValues(t, 895, *cfg.SolarmanStationID)
	assert.Equal(t, 100, cfg.DailyCallLimit)
	assert.Equal(t, "Bedin Solar", *cfg.InverterName)
	assert.Equal(t, []string{"https://zenite.example.com", "http://localhost:8081"}, cfg.CORSAllowedOrigins)
	assert.False(t, cfg.CookieSecure)
	assert.Equal(t, ":9000", cfg.HTTPAddr)
	assert.Equal(t, slog.LevelDebug, cfg.LogLevel)
	assert.Equal(t, "CF-Connecting-IP", cfg.ClientIPHeader)
}

func TestLoadListsInvalidValuesWithoutEchoingThem(t *testing.T) {
	values := required()
	values["SOLARMAN_BASE_URL"] = "not a url"
	values["SOLARMAN_STATION_ID"] = "x"
	values["SOLARMAN_DAILY_CALL_LIMIT"] = "0"
	values["CORS_ALLOWED_ORIGINS"] = "*"
	values["COOKIE_SECURE"] = "maybe"
	values["LOG_LEVEL"] = "loud"

	_, err := Load(env(values))

	require.Error(t, err)
	for _, name := range []string{"SOLARMAN_BASE_URL", "SOLARMAN_STATION_ID", "SOLARMAN_DAILY_CALL_LIMIT", "CORS_ALLOWED_ORIGINS", "COOKIE_SECURE", "LOG_LEVEL"} {
		assert.ErrorContains(t, err, name)
	}
	assert.NotContains(t, err.Error(), "app-secret")
}

func TestLoadProbeWithoutDatabase(t *testing.T) {
	values := required()
	delete(values, "DATABASE_URL")

	_, err := LoadProbe(env(values))

	require.NoError(t, err)
}

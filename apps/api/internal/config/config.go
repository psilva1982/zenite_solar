// Package config reads and validates the environment variables of the API.
package config

import (
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strconv"
	"strings"
)

type Config struct {
	DatabaseURL        string
	SolarmanBaseURL    string
	SolarmanAppID      string
	SolarmanAppSecret  string
	SolarmanStationID  *int64
	DailyCallLimit     int
	AllowedEmail       string
	InverterName       *string
	CORSAllowedOrigins []string
	CookieSecure       bool
	HTTPAddr           string
	ClientIPHeader     string
	LogLevel           slog.Level
}

// Load reads the configuration of the server. The error lists every missing or
// invalid variable, without its value.
func Load(getenv func(string) string) (Config, error) {
	return load(getenv, true)
}

// LoadProbe is Load for the probe command, which does not use the database.
func LoadProbe(getenv func(string) string) (Config, error) {
	return load(getenv, false)
}

func load(getenv func(string) string, needsDatabase bool) (Config, error) {
	r := reader{getenv: getenv}
	cfg := Config{
		DatabaseURL:        r.optional("DATABASE_URL", ""),
		SolarmanBaseURL:    r.baseURL("SOLARMAN_BASE_URL", "https://globalapi.solarmanpv.com"),
		SolarmanAppID:      r.required("SOLARMAN_APP_ID"),
		SolarmanAppSecret:  r.required("SOLARMAN_APP_SECRET"),
		SolarmanStationID:  r.stationID("SOLARMAN_STATION_ID"),
		DailyCallLimit:     r.positiveInt("SOLARMAN_DAILY_CALL_LIMIT", 540),
		AllowedEmail:       r.required("ALLOWED_EMAIL"),
		CORSAllowedOrigins: r.origins("CORS_ALLOWED_ORIGINS", "http://localhost:8081"),
		CookieSecure:       r.boolean("COOKIE_SECURE", true),
		HTTPAddr:           r.optional("HTTP_ADDR", ":8080"),
		ClientIPHeader:     r.optional("CLIENT_IP_HEADER", ""),
		LogLevel:           r.logLevel("LOG_LEVEL", slog.LevelInfo),
	}
	if name := r.optional("INVERTER_NAME", ""); name != "" {
		cfg.InverterName = &name
	}
	if needsDatabase && cfg.DatabaseURL == "" {
		r.fail("DATABASE_URL", "is required")
	}
	if len(r.errs) > 0 {
		return Config{}, fmt.Errorf("invalid configuration:\n%w", errors.Join(r.errs...))
	}
	return cfg, nil
}

// reader collects every problem instead of stopping at the first one.
type reader struct {
	getenv func(string) string
	errs   []error
}

func (r *reader) fail(name, problem string) {
	r.errs = append(r.errs, fmt.Errorf("%s %s", name, problem))
}

func (r *reader) optional(name, fallback string) string {
	if value := strings.TrimSpace(r.getenv(name)); value != "" {
		return value
	}
	return fallback
}

func (r *reader) required(name string) string {
	value := r.optional(name, "")
	if value == "" {
		r.fail(name, "is required")
	}
	return value
}

func (r *reader) baseURL(name, fallback string) string {
	value := strings.TrimSuffix(r.optional(name, fallback), "/")
	if !isHTTPURL(value) {
		r.fail(name, "must be an http or https URL")
	}
	return value
}

func (r *reader) origins(name, fallback string) []string {
	var origins []string
	for item := range strings.SplitSeq(r.optional(name, fallback), ",") {
		origin := strings.TrimSuffix(strings.TrimSpace(item), "/")
		if origin == "" {
			continue
		}
		if !isHTTPURL(origin) || strings.Contains(origin, "*") || strings.Count(origin, "/") != 2 {
			r.fail(name, "must be a comma-separated list of origins, such as https://zenite.example.com")
			return nil
		}
		origins = append(origins, origin)
	}
	return origins
}

func (r *reader) stationID(name string) *int64 {
	value := r.optional(name, "")
	if value == "" {
		return nil
	}
	id, err := strconv.ParseInt(value, 10, 64)
	if err != nil {
		r.fail(name, "must be an integer")
		return nil
	}
	return &id
}

func (r *reader) positiveInt(name string, fallback int) int {
	number, err := strconv.Atoi(r.optional(name, strconv.Itoa(fallback)))
	if err != nil || number <= 0 {
		r.fail(name, "must be a positive integer")
	}
	return number
}

func (r *reader) boolean(name string, fallback bool) bool {
	value, err := strconv.ParseBool(r.optional(name, strconv.FormatBool(fallback)))
	if err != nil {
		r.fail(name, "must be true or false")
	}
	return value
}

func (r *reader) logLevel(name string, fallback slog.Level) slog.Level {
	var level slog.Level
	if err := level.UnmarshalText([]byte(r.optional(name, fallback.String()))); err != nil {
		r.fail(name, "must be debug, info, warn or error")
	}
	return level
}

func isHTTPURL(value string) bool {
	parsed, err := url.Parse(value)
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}

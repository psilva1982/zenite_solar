package httpapi

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

const (
	validToken = "valid-token"
	webOrigin  = "http://localhost:8081"
)

var expiresAt = time.Date(2027, time.February, 27, 13, 0, 0, 0, time.UTC)

func ptr[T any](value T) *T { return &value }

type fakeLogin struct {
	email, password string
	err             error
}

func (f *fakeLogin) Execute(_ context.Context, email, password string) (usecase.IssuedSession, error) {
	f.email, f.password = email, password
	return usecase.IssuedSession{Token: validToken, ExpiresAt: expiresAt}, f.err
}

type fakeSessions struct {
	loggedOut []string
	phones    map[string]string // push token by session token
	revoked   int
	err       error
}

func (f *fakeSessions) Authenticate(_ context.Context, token string) (domain.Session, error) {
	if f.err != nil {
		return domain.Session{}, f.err
	}
	if token != validToken {
		return domain.Session{}, domain.ErrSessionExpired
	}
	return domain.Session{Email: "me@example.com", ExpiresAt: expiresAt}, nil
}

func (f *fakeSessions) Logout(_ context.Context, token string) error {
	f.loggedOut = append(f.loggedOut, token)
	return nil
}

func (f *fakeSessions) RegisterPushDevice(_ context.Context, token, pushToken string) error {
	f.phones = map[string]string{token: pushToken}
	return nil
}

func (f *fakeSessions) RevokeAll(context.Context) error {
	f.revoked++
	return nil
}

type fakeSettings struct{ value domain.Settings }

func (f *fakeSettings) Get(context.Context) (domain.Settings, error) { return f.value, nil }

func (f *fakeSettings) Update(_ context.Context, s domain.Settings) (domain.Settings, error) {
	f.value = s
	return s, nil
}

// fakeReport answers a use case that has no input.
type fakeReport[T any] struct {
	value T
	err   error
	panic any
}

func (f *fakeReport[T]) Execute(context.Context) (T, error) {
	if f.panic != nil {
		panic(f.panic)
	}
	return f.value, f.err
}

type fakeGeneration struct {
	value  usecase.GenerationReport
	period domain.Period
	date   string
	err    error
}

func (f *fakeGeneration) Execute(_ context.Context, p domain.Period, date string) (usecase.GenerationReport, error) {
	f.period, f.date = p, date
	return f.value, f.err
}

type fakeAlerts struct {
	value usecase.AlertsReport
	month string
	err   error
}

func (f *fakeAlerts) Execute(_ context.Context, month string) (usecase.AlertsReport, error) {
	f.month = month
	return f.value, f.err
}

// app is a router with fake use cases. Tests change the fakes before the request.
type app struct {
	login        *fakeLogin
	sessions     *fakeSessions
	settings     *fakeSettings
	overview     *fakeReport[usecase.Overview]
	generation   *fakeGeneration
	inverter     *fakeReport[usecase.InverterReport]
	alerts       *fakeAlerts
	pingErr      error
	insecure     bool
	inverterName *string
	log          bytes.Buffer

	clientIPHeader string
}

func newApp() *app {
	return &app{
		login: &fakeLogin{}, sessions: &fakeSessions{},
		settings: &fakeSettings{domain.Settings{TariffPerKWh: 0.95, RefreshInterval: 5 * time.Minute}},
		overview: &fakeReport[usecase.Overview]{}, generation: &fakeGeneration{},
		inverter: &fakeReport[usecase.InverterReport]{}, alerts: &fakeAlerts{},
	}
}

func (a *app) router(t *testing.T) http.Handler {
	t.Helper()
	router, err := NewRouter(Deps{
		Login: a.login, Sessions: a.sessions, Settings: a.settings, Overview: a.overview,
		Generation: a.generation, Inverter: a.inverter, Alerts: a.alerts,
		Ping:           func(context.Context) error { return a.pingErr },
		AllowedOrigins: []string{webOrigin},
		CookieSecure:   !a.insecure,
		InverterName:   a.inverterName,
		ClientIPHeader: a.clientIPHeader,
		Logger:         slog.New(slog.NewJSONHandler(&a.log, nil)),
	})
	require.NoError(t, err)
	return router
}

func (a *app) do(t *testing.T, r *http.Request) *httptest.ResponseRecorder {
	t.Helper()
	recorder := httptest.NewRecorder()
	a.router(t).ServeHTTP(recorder, r)
	return recorder
}

func newRequest(method, target, body string) *http.Request {
	var content io.Reader
	if body != "" {
		content = strings.NewReader(body)
	}
	r := httptest.NewRequest(method, target, content)
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	return r
}

func authorized(method, target, body string) *http.Request {
	r := newRequest(method, target, body)
	r.Header.Set("Authorization", "Bearer "+validToken)
	return r
}

func loginBody(client string) string {
	return `{"email":"me@example.com","password":"hunter2","client":"` + client + `"}`
}

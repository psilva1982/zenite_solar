package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func requireProblem(t *testing.T, response *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	require.Equal(t, status, response.Code, response.Body.String())
	require.Equal(t, "application/problem+json", response.Header().Get("Content-Type"))
	var body map[string]any
	require.NoError(t, json.Unmarshal(response.Body.Bytes(), &body))
	require.Equal(t, code, body["code"])
	require.EqualValues(t, status, body["status"])
	require.Equal(t, "about:blank", body["type"])
	require.Equal(t, http.StatusText(status), body["title"])
	require.Contains(t, body, "detail")
}

func TestProblems(t *testing.T) {
	cases := map[string]struct {
		err    error
		status int
		code   string
	}{
		"invalid credentials":  {domain.ErrInvalidCredentials, 401, "invalid_credentials"},
		"session expired":      {domain.ErrSessionExpired, 401, "session_expired"},
		"invalid period":       {domain.ErrInvalidPeriod, 400, "invalid_request"},
		"solarman unavailable": {domain.ErrSolarmanUnavailable, 502, "solarman_unavailable"},
		"no plant":             {domain.ErrNoPlant, 502, "solarman_unavailable"},
		"capability locked":    {domain.ErrCapabilityLocked, 502, "solarman_unavailable"},
		"quota exhausted":      {domain.ErrQuotaExhausted, 503, "quota_exhausted"},
		"unexpected":           {errors.New("password=hunter2 refused by database"), 500, "internal_error"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			a := newApp()
			a.overview.err = fmt.Errorf("deep cause: %w", tc.err)
			r := authorized("GET", "/v1/overview", "")

			response := a.do(t, r)

			assert.NotContains(t, response.Body.String(), "deep cause")
			if tc.status >= 500 || tc.code == "invalid_credentials" { // a wrong App Secret looks like a wrong password
				assert.Contains(t, a.log.String(), "deep cause")
			}
			requireProblem(t, response, tc.status, tc.code)
			requireContract(t, r, response)
		})
	}
}

func TestRequestsOutsideTheContract(t *testing.T) {
	const pushDevicePath = "/v1/sessions/current/push-device"
	cases := map[string]struct {
		request *http.Request
		status  int
		code    string
	}{
		"missing period":    {authorized("GET", "/v1/generation", ""), 400, "invalid_request"},
		"unknown period":    {authorized("GET", "/v1/generation?period=week", ""), 400, "invalid_request"},
		"malformed month":   {authorized("GET", "/v1/alerts?month=12-2026", ""), 400, "invalid_request"},
		"refresh interval":  {authorized("PUT", "/v1/settings", `{"tariffPerKwh":1,"refreshIntervalMinutes":7}`), 400, "invalid_request"},
		"negative tariff":   {authorized("PUT", "/v1/settings", `{"tariffPerKwh":-1,"refreshIntervalMinutes":5}`), 400, "invalid_request"},
		"huge tariff":       {authorized("PUT", "/v1/settings", `{"tariffPerKwh":10000,"refreshIntervalMinutes":5}`), 400, "invalid_request"},
		"malformed JSON":    {authorized("PUT", "/v1/settings", `{`), 400, "invalid_request"},
		"missing body":      {authorized("PUT", "/v1/settings", ""), 400, "invalid_request"},
		"malformed e-mail":  {newRequest("POST", "/v1/sessions", `{"email":"hunter2","password":"hunter2","client":"web"}`), 400, "invalid_request"},
		"unknown client":    {newRequest("POST", "/v1/sessions", `{"email":"a@example.com","password":"hunter2","client":"tv"}`), 400, "invalid_request"},
		"password type":     {newRequest("POST", "/v1/sessions", `{"email":"a@example.com","password":["hunter2"],"client":"web"}`), 400, "invalid_request"},
		"oversized body":    {newRequest("POST", "/v1/sessions", `{"email":"a@example.com","password":"`+strings.Repeat("hunter2", 20_000)+`","client":"web"}`), 400, "invalid_request"},
		"not a push token":  {authorized("PUT", pushDevicePath, `{"pushToken":"abc"}`), 400, "invalid_request"},
		"broken push token": {authorized("PUT", pushDevicePath, `{"pushToken":"ExponentPushToken[hunter2[]"}`), 400, "invalid_request"},
		"long push token":   {authorized("PUT", pushDevicePath, `{"pushToken":"ExponentPushToken[`+strings.Repeat("hunter2", 30)+`]"}`), 400, "invalid_request"},
		"push token type":   {authorized("PUT", pushDevicePath, `{"pushToken":["hunter2"]}`), 400, "invalid_request"},
		"no push token":     {authorized("PUT", pushDevicePath, `{}`), 400, "invalid_request"},
		"empty phone body":  {authorized("PUT", pushDevicePath, ""), 400, "invalid_request"},
		"unknown route":     {authorized("GET", "/v1/unknown", ""), 404, "not_found"},
		"outside /v1":       {newRequest("GET", "/", ""), 404, "not_found"},
		"method":            {authorized("POST", "/v1/overview", `{}`), 404, "not_found"},
		"method of healthz": {newRequest("POST", "/healthz", `{}`), 404, "not_found"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			a := newApp()

			response := a.do(t, tc.request)

			assert.NotContains(t, response.Body.String(), "hunter2")
			assert.NotContains(t, a.log.String(), "hunter2")
			requireProblem(t, response, tc.status, tc.code)
			assert.Empty(t, a.login.email)
			assert.Empty(t, a.sessions.phones)
		})
	}
}

func TestPanicBecomesInternalError(t *testing.T) {
	a := newApp()
	a.overview.panic = "nil map"

	requireProblem(t, a.do(t, authorized("GET", "/v1/overview", "")), http.StatusInternalServerError, "internal_error")
	assert.Contains(t, a.log.String(), "nil map")
	assert.Contains(t, a.log.String(), "problem_test.go", "the stack shows where")
}

func TestSessionStoreFailureIsNotAnExpiredSession(t *testing.T) {
	a := newApp()
	a.sessions.err = errors.New("database is down")

	requireProblem(t, a.do(t, authorized("GET", "/v1/overview", "")), http.StatusInternalServerError, "internal_error")
	assert.Contains(t, a.log.String(), "database is down")
}

func TestAbandonedRequestIsNotAnError(t *testing.T) {
	a := newApp()
	a.overview.err = context.Canceled
	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	a.do(t, authorized("GET", "/v1/overview", "").WithContext(ctx))

	assert.NotContains(t, a.log.String(), `"level":"ERROR"`)
}

func TestHealth(t *testing.T) {
	a := newApp()
	assert.Equal(t, http.StatusOK, a.do(t, newRequest("GET", "/healthz", "")).Code)

	a.pingErr = errors.New("connection refused")
	response := a.do(t, newRequest("GET", "/healthz", ""))
	assert.Equal(t, http.StatusServiceUnavailable, response.Code)
	assert.NotContains(t, response.Body.String(), "connection refused")
	assert.Contains(t, a.log.String(), "connection refused")
}

// Docker asks for the health every 5 seconds. Its answers would hide everything else.
func TestLogSkipsHealthyChecks(t *testing.T) {
	a := newApp()

	a.do(t, newRequest("GET", "/healthz", ""))
	assert.Empty(t, a.log.String())

	a.pingErr = errors.New("connection refused")
	a.do(t, newRequest("GET", "/healthz", ""))
	assert.Contains(t, a.log.String(), `"route":"/healthz","status":503`)
}

func TestLogDescribesTheRequestWithoutSecrets(t *testing.T) {
	a := newApp()
	r := newRequest("POST", "/v1/sessions", loginBody("mobile"))
	r.Header.Set("Authorization", "Bearer some-token")
	r.AddCookie(&http.Cookie{Name: "zenite_session", Value: "cookie-token"})

	a.do(t, r)

	var entry map[string]any
	require.NoError(t, json.Unmarshal(a.log.Bytes(), &entry))
	assert.Equal(t, "POST", entry["method"])
	assert.Equal(t, "/v1/sessions", entry["route"])
	assert.EqualValues(t, 201, entry["status"])
	assert.Contains(t, entry, "duration_ms")
	assert.NotEmpty(t, entry["request_id"])
	for _, secret := range []string{"hunter2", validToken, "some-token", "cookie-token", "me@example.com"} {
		assert.NotContains(t, a.log.String(), secret)
	}
}

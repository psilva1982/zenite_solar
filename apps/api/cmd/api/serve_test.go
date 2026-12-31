package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/expo"
	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres"
	"github.com/psilva1982/zenite_solar/apps/api/internal/config"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/testdb"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

var serverURL string

func TestMain(m *testing.M) {
	os.Exit(func() int {
		address, stop, err := testdb.Start(context.Background())
		if err != nil {
			log.Print(err)
			return 1
		}
		defer stop()
		serverURL = address
		stayOnThisMachine()
		return m.Run()
	}())
}

// stayOnThisMachine ends the tests when the code calls another machine. runServe knows the addresses of the real
// Solarman and of the real Expo, and nothing sent to them can be taken back.
func stayOnThisMachine() {
	transport := http.DefaultTransport.(*http.Transport)
	dial := transport.DialContext
	transport.Proxy = nil
	transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		host, _, _ := net.SplitHostPort(address)
		if !net.ParseIP(host).IsLoopback() {
			panic("a test tried to call " + address)
		}
		return dial(ctx, network, address)
	}
}

// newDatabase returns the URL of a migrated database that only this test uses.
func newDatabase(t *testing.T) string {
	t.Helper()
	admin, err := pgxpool.New(t.Context(), serverURL)
	require.NoError(t, err)
	defer admin.Close()
	name := fmt.Sprintf("test_%d", time.Now().UnixNano())
	_, err = admin.Exec(t.Context(), "CREATE DATABASE "+name)
	require.NoError(t, err)

	address, err := url.Parse(serverURL)
	require.NoError(t, err)
	address.Path = "/" + name
	_, err = postgres.Migrate(t.Context(), address.String())
	require.NoError(t, err)
	return address.String()
}

func environment(values map[string]string) func(string) string {
	return func(name string) string { return values[name] }
}

// plantNow is 11:00 on a Tuesday at the plant.
var plantNow = time.Date(2026, time.December, 29, 14, 0, 0, 0, time.UTC)

// fakeSolarman answers like the real API, as if it were always plantNow.
type fakeSolarman struct {
	*httptest.Server
	down  atomic.Bool
	calls atomic.Int32
}

func newFakeSolarman(t *testing.T) *fakeSolarman {
	f := &fakeSolarman{}
	measured := plantNow.Add(-2 * time.Minute).Unix()
	fixed := map[string]string{
		"/account/v1.0/token": `{"success":true,"access_token":"solarman-token","expires_in":"5184000"}`,
		"/station/v1.0/list": fmt.Sprintf(`{"success":true,"total":1,"stationList":[{"id":895,"name":"Casa",
			"locationLat":-23.5,"locationLng":-46.6,"regionTimezone":"America/Sao_Paulo","installedCapacity":5.4,
			"startOperatingTime":1709262000,"networkStatus":"NORMAL","generationPower":3200,"lastUpdateTime":%d}]}`, measured),
		"/station/v1.0/device": `{"success":true,"total":1,"deviceListItems":[
			{"deviceSn":"INV1","deviceId":1,"deviceType":"INVERTER","connectStatus":1}]}`,
		"/device/v1.0/currentData": fmt.Sprintf(`{"success":true,"deviceSn":"INV1","deviceState":1,"collectionTime":%d,
			"dataList":[{"key":"DV1","value":"312.4","unit":"V","name":"DC Voltage PV1"}]}`, measured),
		"/station/v1.0/alertV2": `{"success":false,"code":"2101009","msg":"no permission"}`,
	}
	history := map[int]string{
		1: fmt.Sprintf(`{"dateTime":%d,"generationPower":3000},{"dateTime":%d,"generationPower":3200}`,
			plantNow.Add(-time.Hour).Unix(), measured),
		2: `{"year":2026,"month":12,"day":28,"generationValue":20},{"year":2026,"month":12,"day":29,"generationValue":7.7}`,
		3: `{"year":2026,"month":11,"generationValue":400}`,
		4: `{"year":2025,"generationValue":4800}`,
	}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.calls.Add(1)
		if f.down.Load() {
			w.WriteHeader(http.StatusBadGateway)
			return
		}
		if r.URL.Path == "/station/v1.0/history" {
			var body struct{ TimeType int }
			_ = json.NewDecoder(r.Body).Decode(&body)
			_, _ = fmt.Fprintf(w, `{"success":true,"stationDataItems":[%s]}`, history[body.TimeType])
			return
		}
		_, _ = io.WriteString(w, fixed[r.URL.Path])
	}))
	t.Cleanup(f.Close)
	return f
}

type testAPI struct {
	t        *testing.T
	handler  http.Handler
	notifier *usecase.Notifier
	solarman *fakeSolarman
	expo     *fakeExpo
	now      atomic.Pointer[time.Time] // refreshes in the background also read it
	token    string
	log      bytes.Buffer
}

func newTestAPI(t *testing.T, extra map[string]string) *testAPI {
	api := &testAPI{t: t, solarman: newFakeSolarman(t), expo: newFakeExpo(t)}
	api.setNow(plantNow)
	values := map[string]string{
		"DATABASE_URL": newDatabase(t), "SOLARMAN_BASE_URL": api.solarman.URL,
		"SOLARMAN_APP_ID": "the-app-id", "SOLARMAN_APP_SECRET": "the-app-secret", "ALLOWED_EMAIL": "me@example.com",
	}
	for name, value := range extra {
		values[name] = value
	}
	cfg, err := config.Load(environment(values))
	require.NoError(t, err)
	pool, err := pgxpool.New(t.Context(), cfg.DatabaseURL)
	require.NoError(t, err)
	t.Cleanup(pool.Close)
	clock := func() time.Time { return *api.now.Load() }
	app, err := newApplication(cfg, pool, clock, expo.NewClient(api.expo.URL, &http.Client{}, clock),
		slog.New(slog.NewJSONHandler(&api.log, nil)))
	require.NoError(t, err)
	api.handler, api.notifier = app.handler, app.notifier
	return api
}

func (a *testAPI) setNow(now time.Time) { a.now.Store(&now) }

func (a *testAPI) do(method, target, body string) (int, string) {
	r := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	if a.token != "" {
		r.Header.Set("Authorization", "Bearer "+a.token)
	}
	w := httptest.NewRecorder()
	a.handler.ServeHTTP(w, r)
	return w.Code, w.Body.String()
}

func (a *testAPI) login() {
	a.t.Helper()
	code, body := a.do("POST", "/v1/sessions", `{"email":"me@example.com","password":"the-password","client":"mobile"}`)
	require.Equal(a.t, http.StatusCreated, code, body)
	var session struct{ Token string }
	require.NoError(a.t, json.Unmarshal([]byte(body), &session))
	a.token = session.Token
}

func TestEveryRouteSurvivesASolarmanOutage(t *testing.T) {
	api := newTestAPI(t, nil)
	api.login()
	routes := []string{
		"/v1/overview", "/v1/generation?period=day", "/v1/generation?period=month",
		"/v1/generation?period=year", "/v1/generation?period=total", "/v1/inverter",
	}
	for _, route := range append(routes, "/v1/alerts") {
		code, body := api.do("GET", route, "")
		require.Equal(t, http.StatusOK, code, "%s: %s", route, body)
		require.NotContains(t, body, `"stale":true`, route)
	}
	_, overview := api.do("GET", "/v1/overview", "")
	assert.Contains(t, overview, `"status":"generating"`)
	assert.Contains(t, overview, `"powerKw":3.2`)
	assert.Contains(t, overview, `"energyKwh":7.7`)
	assert.Contains(t, overview, `"energyKwh":5227.7`, "2025, November and two days of December")
	assert.Contains(t, overview, `"measuredAt":"2026-12-29T10:58:00-03:00"`)

	api.solarman.down.Store(true)
	api.setNow(plantNow.Add(time.Hour))
	for _, route := range routes {
		code, body := api.do("GET", route, "")
		require.Equal(t, http.StatusOK, code, "%s: %s", route, body)
		assert.Contains(t, body, `"stale":true,"staleReason":"solarman_unavailable"`, route)
	}
	api.setNow(plantNow.Add(19 * time.Hour)) // 06:00 of the next day, which has nothing stored
	code, body := api.do("GET", "/v1/overview", "")
	assert.Equal(t, http.StatusOK, code, body)
	assert.Contains(t, body, `"curve":{"freshness":{"fetchedAt":null,"measuredAt":null,"stale":true`)
	assert.Contains(t, body, `"name":"Casa"`)

	code, body = api.do("GET", "/v1/generation?period=day&date=2026-10-01", "")
	assert.Equal(t, http.StatusBadGateway, code)
	assert.Contains(t, body, "solarman_unavailable")

	for _, secret := range []string{"the-app-id", "the-app-secret", "the-password", "solarman-token", api.token, "me@example.com"} {
		assert.NotContains(t, api.log.String(), secret)
	}
}

func TestDailyLimitNeverBlocksTheLogin(t *testing.T) {
	api := newTestAPI(t, map[string]string{"SOLARMAN_DAILY_CALL_LIMIT": "2"}) // plant and devices
	api.login()

	code, body := api.do("GET", "/v1/overview", "")
	assert.Equal(t, http.StatusServiceUnavailable, code)
	assert.Contains(t, body, "quota_exhausted")
	assert.EqualValues(t, 3, api.solarman.calls.Load())

	api.login()
	assert.EqualValues(t, 4, api.solarman.calls.Load())

	api.setNow(plantNow.Add(24 * time.Hour))
	code, _ = api.do("GET", "/v1/overview", "")
	assert.NotEqual(t, http.StatusUnauthorized, code)
	assert.Greater(t, api.solarman.calls.Load(), int32(4), "the count restarts each day")
}

// Someone who knows the e-mail could otherwise stop the readings of the day with wrong passwords.
func TestLoginsDoNotUseTheDailyLimit(t *testing.T) {
	pool, err := pgxpool.New(t.Context(), newDatabase(t))
	require.NoError(t, err)
	defer pool.Close()
	before := countCalls(postgres.NewCallCounter(pool), func() time.Time { return plantNow }, 1)

	for range 10 {
		require.NoError(t, before(t.Context(), true))
	}

	require.NoError(t, before(t.Context(), false))
	assert.ErrorIs(t, before(t.Context(), false), domain.ErrQuotaExhausted)
}

func TestServeListensUntilInterrupted(t *testing.T) {
	ctx, interrupt := context.WithCancel(t.Context())
	output, logs := io.Pipe()
	exit := make(chan int, 1)
	go func() {
		exit <- runServe(ctx, environment(map[string]string{
			"DATABASE_URL": newDatabase(t), "SOLARMAN_APP_ID": "id", "SOLARMAN_APP_SECRET": "secret",
			"ALLOWED_EMAIL": "me@example.com", "HTTP_ADDR": "127.0.0.1:0",
		}), logs, io.Discard)
		_ = logs.Close()
	}()

	lines := bufio.NewScanner(output)
	require.True(t, lines.Scan())
	var started struct{ Address string }
	require.NoError(t, json.Unmarshal(lines.Bytes(), &started))
	go func() { _, _ = io.Copy(io.Discard, output) }()

	for path, want := range map[string]int{"/healthz": http.StatusOK, "/v1/overview": http.StatusUnauthorized} {
		response, err := http.Get("http://" + started.Address + path)
		require.NoError(t, err)
		_ = response.Body.Close()
		assert.Equal(t, want, response.StatusCode, path)
	}

	interrupt()
	select {
	case code := <-exit:
		assert.Zero(t, code)
	case <-time.After(15 * time.Second):
		t.Fatal("the server did not stop")
	}
}

func TestServeWithoutDatabaseFails(t *testing.T) {
	var stderr bytes.Buffer

	code := runServe(t.Context(), environment(map[string]string{
		"DATABASE_URL": "postgres://user:db-password@127.0.0.1:1/zenite", "SOLARMAN_APP_ID": "id",
		"SOLARMAN_APP_SECRET": "secret", "ALLOWED_EMAIL": "me@example.com", "HTTP_ADDR": "127.0.0.1:0",
	}), io.Discard, &stderr)

	assert.Equal(t, 1, code)
	assert.Contains(t, stderr.String(), "database")
	assert.NotContains(t, stderr.String(), "db-password")
}

func TestServeListsMissingConfiguration(t *testing.T) {
	var stderr bytes.Buffer

	code := runServe(t.Context(), environment(nil), io.Discard, &stderr)

	assert.Equal(t, 1, code)
	assert.Contains(t, stderr.String(), "SOLARMAN_APP_ID is required")
}

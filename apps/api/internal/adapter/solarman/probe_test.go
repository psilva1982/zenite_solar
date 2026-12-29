package solarman

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// fakeAccount answers every endpoint that the probe uses and records the request bodies by path.
func fakeAccount(t *testing.T, override map[string]string) (*httptest.Server, map[string][]map[string]any) {
	t.Helper()
	answers := map[string]string{
		"/account/v1.0/token":      `{"success":true,"access_token":"tok-abc","token_type":"bearer","expires_in":"5183999"}`,
		"/station/v1.0/list":       `{"success":true,"total":1,"stationList":[{"id":895,"name":"Casa","generationPower":678.0}]}`,
		"/station/v1.0/device":     `{"success":true,"deviceListItems":[{"deviceSn":"COL1","deviceType":"COLLECTOR"},{"deviceSn":"INV9","deviceType":"INVERTER"}]}`,
		"/station/v1.0/history":    `{"success":true,"stationDataItems":[{"generationPower":678.0}]}`,
		"/device/v1.0/currentData": `{"success":true,"deviceSn":"INV9","dataList":[{"key":"B1","value":"plugged to COL1","unit":"","name":"x"}]}`,
		"/station/v1.0/alertV2":    `{"success":false,"code":"2101009","msg":"locked for me@example.com"}`,
		"/station/v1.0/alert":      `{"success":true,"stationAlertItems":[{"deviceSn":"INV9","showName":"Fault"}]}`,
		"/account/v1.0/balance":    `{"success":true,"total":2543487}`,
	}
	for path, answer := range override {
		answers[path] = answer
	}
	var mu sync.Mutex
	bodies := map[string][]map[string]any{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		mu.Lock()
		defer mu.Unlock()
		bodies[r.URL.Path] = append(bodies[r.URL.Path], body)
		_, _ = io.WriteString(w, answers[r.URL.Path])
	}))
	t.Cleanup(server.Close)
	return server, bodies
}

var probeNow = time.Date(2026, 12, 31, 15, 0, 0, 0, time.UTC)

func TestProbeWritesSanitizedFiles(t *testing.T) {
	server, bodies := fakeAccount(t, nil)
	outDir := filepath.Join(t.TempDir(), "recorded")

	err := Probe(t.Context(), newTestClient(server.URL, nil), "me@example.com", "secret", outDir, probeNow)

	require.NoError(t, err)
	entries, err := os.ReadDir(outDir)
	require.NoError(t, err)
	var names []string
	for _, entry := range entries {
		names = append(names, entry.Name())
		content, err := os.ReadFile(filepath.Join(outDir, entry.Name()))
		require.NoError(t, err)
		for _, secret := range []string{"me@example.com", "tok-abc", "INV9", "COL1", "app-id", "app-secret", "Casa"} {
			assert.NotContains(t, string(content), secret, entry.Name())
		}
	}
	assert.ElementsMatch(t, []string{
		"token.json", "station_list.json", "station_device.json", "history_frame.json", "history_day.json",
		"history_month.json", "history_year.json", "device_current_data.json", "alert_v2.json", "alert_v1.json",
		"balance.json",
	}, names)

	refused, err := os.ReadFile(filepath.Join(outDir, "alert_v2.json"))
	require.NoError(t, err)
	assert.JSONEq(t, `{"code":"2101009","success":false}`, string(refused))

	assert.Equal(t, []map[string]any{
		{"stationId": 895.0, "timeType": 1.0, "startTime": "2026-12-30", "endTime": "2026-12-30"},
		{"stationId": 895.0, "timeType": 2.0, "startTime": "2026-12-02", "endTime": "2026-12-31"},
		{"stationId": 895.0, "timeType": 3.0, "startTime": "2026-01", "endTime": "2026-12"},
		{"stationId": 895.0, "timeType": 4.0, "startTime": "2022", "endTime": "2026"},
	}, bodies["/station/v1.0/history"])
	assert.Equal(t, []map[string]any{{"deviceSn": "INV9"}}, bodies["/device/v1.0/currentData"])
	require.Len(t, bodies["/station/v1.0/alertV2"], 1)
	assert.Subset(t, bodies["/station/v1.0/alertV2"][0], map[string]any{"startTime": "2026-11-01", "endTime": "2026-12-31"},
		"the longest range that the API asks for, to discover whether Solarman accepts it")
}

func TestProbeStopsWhenLoginFails(t *testing.T) {
	server, _ := fakeAccount(t, map[string]string{"/account/v1.0/token": `{"success":false,"code":"2101025"}`})
	outDir := filepath.Join(t.TempDir(), "recorded")

	err := Probe(t.Context(), newTestClient(server.URL, nil), "me@example.com", "secret", outDir, probeNow)

	require.ErrorIs(t, err, domain.ErrInvalidCredentials)
	assert.NoDirExists(t, outDir)
}

func TestProbeWithoutPlantKeepsWhatItGot(t *testing.T) {
	server, _ := fakeAccount(t, map[string]string{"/station/v1.0/list": `{"success":true,"stationList":null}`})
	outDir := filepath.Join(t.TempDir(), "recorded")

	err := Probe(t.Context(), newTestClient(server.URL, nil), "me@example.com", "secret", outDir, probeNow)

	require.ErrorIs(t, err, domain.ErrNoPlant)
	assert.FileExists(t, filepath.Join(outDir, "station_list.json"))
}

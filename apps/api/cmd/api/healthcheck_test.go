package main

import (
	"bytes"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func checkHealthOf(t *testing.T, address string) (code int, stderr string) {
	t.Helper()
	var output bytes.Buffer
	code = runHealthcheck(t.Context(), environment(map[string]string{
		"DATABASE_URL": "postgres://db/zenite", "SOLARMAN_APP_ID": "id", "SOLARMAN_APP_SECRET": "secret",
		"ALLOWED_EMAIL": "me@example.com", "HTTP_ADDR": address,
	}), &output)
	return code, output.String()
}

func TestHealthcheckFollowsTheAPI(t *testing.T) {
	status := http.StatusOK
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/healthz", r.URL.Path)
		w.WriteHeader(status)
	}))
	defer server.Close()
	_, port, err := net.SplitHostPort(server.Listener.Addr().String())
	require.NoError(t, err)

	code, stderr := checkHealthOf(t, ":"+port) // as in production: no host means every address
	assert.Zero(t, code)
	assert.Empty(t, stderr)

	status = http.StatusServiceUnavailable
	code, stderr = checkHealthOf(t, server.Listener.Addr().String())
	assert.Equal(t, 1, code)
	assert.Contains(t, stderr, "503")
}

func TestHealthcheckWithoutServer(t *testing.T) {
	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)
	address := listener.Addr().String()
	require.NoError(t, listener.Close())

	code, stderr := checkHealthOf(t, address)

	assert.Equal(t, 1, code)
	assert.NotEmpty(t, stderr)
}

func TestHealthcheckGivesUp(t *testing.T) {
	release := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { <-release }))
	defer server.Close()
	defer close(release)
	start := time.Now()

	code, _ := checkHealthOf(t, server.Listener.Addr().String())

	assert.Equal(t, 1, code)
	assert.Less(t, time.Since(start), 4*time.Second)
}

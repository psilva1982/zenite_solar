package main

import (
	"bytes"
	"errors"
	"testing"
)

func runProbeForTest(t *testing.T, args []string, env map[string]string) (int, string) {
	t.Helper()
	var stderr bytes.Buffer
	readPassword := func() (string, error) { return "", errors.New("no terminal in tests") }
	getenv := func(name string) string { return env[name] }
	code := runProbe(t.Context(), args, getenv, readPassword, &bytes.Buffer{}, &stderr)
	return code, stderr.String()
}

func TestProbeRequiresOutputDirectory(t *testing.T) {
	code, stderr := runProbeForTest(t, nil, nil)

	if code != 2 || !bytes.Contains([]byte(stderr), []byte("-out")) {
		t.Errorf("code = %d, stderr = %q, want 2 and a mention of -out", code, stderr)
	}
}

func TestProbeListsMissingConfiguration(t *testing.T) {
	code, stderr := runProbeForTest(t, []string{"-out", t.TempDir()}, nil)

	if code != 1 || !bytes.Contains([]byte(stderr), []byte("SOLARMAN_APP_ID is required")) {
		t.Errorf("code = %d, stderr = %q, want 1 and the missing variables", code, stderr)
	}
}

func TestProbeReportsPasswordFailure(t *testing.T) {
	env := map[string]string{"SOLARMAN_APP_ID": "a", "SOLARMAN_APP_SECRET": "b", "ALLOWED_EMAIL": "me@example.com"}

	code, stderr := runProbeForTest(t, []string{"-out", t.TempDir()}, env)

	if code != 1 || !bytes.Contains([]byte(stderr), []byte("no terminal in tests")) {
		t.Errorf("code = %d, stderr = %q, want 1 and the password failure", code, stderr)
	}
}

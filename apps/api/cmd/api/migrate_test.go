package main

import (
	"bytes"
	"testing"
)

func TestMigrateListsMissingConfiguration(t *testing.T) {
	var stderr bytes.Buffer

	code := runMigrate(t.Context(), func(string) string { return "" }, &bytes.Buffer{}, &stderr)

	if code != 1 || !bytes.Contains(stderr.Bytes(), []byte("DATABASE_URL is required")) {
		t.Errorf("code = %d, stderr = %q, want 1 and the missing variables", code, stderr.String())
	}
}

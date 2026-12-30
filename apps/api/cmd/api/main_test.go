package main

import (
	"bytes"
	"testing"
)

func TestRunWithoutValidCommandPrintsUsage(t *testing.T) {
	for _, args := range [][]string{nil, {"unknown"}} {
		var stderr bytes.Buffer

		code := run(t.Context(), args, &bytes.Buffer{}, &stderr)

		if code != 2 {
			t.Errorf("run(%q) = %d, want 2", args, code)
		}
		for _, name := range []string{"serve", "migrate", "probe", "healthcheck"} {
			if !bytes.Contains(stderr.Bytes(), []byte(name)) {
				t.Errorf("usage for %q does not list %s: %s", args, name, stderr.String())
			}
		}
	}
}

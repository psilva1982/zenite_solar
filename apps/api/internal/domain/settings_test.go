package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestEstimatedDailyCalls(t *testing.T) {
	for minutes, want := range map[int]int{5: 494, 10: 326, 15: 270} {
		settings := Settings{RefreshInterval: time.Duration(minutes) * time.Minute}

		assert.Equal(t, want, settings.EstimatedDailyCalls(), "%d minutes", minutes)
	}
}

func TestSavings(t *testing.T) {
	settings := Settings{TariffPerKWh: 0.95}

	assert.InDelta(t, 486.40, *settings.Savings(ptr(512.0)), 1e-9)
	assert.InDelta(t, 0.12, *settings.Savings(ptr(0.123)), 1e-9)
	assert.Nil(t, settings.Savings(nil))
}

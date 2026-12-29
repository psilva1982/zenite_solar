package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func at(hour, minute int) time.Time { return time.Date(2026, 6, 15, hour, minute, 0, 0, time.UTC) }

func TestEnergyUntil(t *testing.T) {
	curve := DayCurve{Samples: []PowerSample{{at(10, 0), 2}, {at(11, 0), 4}}}

	assert.InDelta(t, 3.0, curve.EnergyUntil(at(11, 0)), 1e-9)
	assert.InDelta(t, 3.0, curve.EnergyUntil(at(23, 0)), 1e-9)
	assert.InDelta(t, 1.25, curve.EnergyUntil(at(10, 30)), 1e-9)
	assert.Zero(t, curve.EnergyUntil(at(9, 0)))
	assert.Zero(t, DayCurve{Samples: []PowerSample{{at(10, 0), 2}}}.EnergyUntil(at(11, 0)))
	assert.Zero(t, DayCurve{}.EnergyUntil(at(11, 0)))
}

func TestPeak(t *testing.T) {
	curve := DayCurve{Samples: []PowerSample{{at(10, 0), 2}, {at(11, 0), 4}, {at(12, 0), 4}, {at(13, 0), 1}}}

	assert.Equal(t, &PowerSample{at(11, 0), 4}, curve.Peak())
	assert.Nil(t, DayCurve{}.Peak())
}

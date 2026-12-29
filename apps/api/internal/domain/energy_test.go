package domain

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestSumEnergy(t *testing.T) {
	assert.InDelta(t, 5.0, *SumEnergy([]EnergyPoint{{}, {EnergyKWh: ptr(2.0)}, {EnergyKWh: ptr(3.0)}}), 1e-9)
	assert.Nil(t, SumEnergy([]EnergyPoint{{}, {}}))
	assert.Nil(t, SumEnergy(nil))
}

func TestChangeRatio(t *testing.T) {
	assert.InDelta(t, 0.2, *ChangeRatio(ptr(3.0), ptr(2.5)), 1e-9)
	assert.InDelta(t, -1.0, *ChangeRatio(ptr(0.0), ptr(2.5)), 1e-9)
	assert.Nil(t, ChangeRatio(ptr(3.0), ptr(0.0)))
	assert.Nil(t, ChangeRatio(ptr(3.0), nil))
	assert.Nil(t, ChangeRatio(nil, ptr(2.5)))
}

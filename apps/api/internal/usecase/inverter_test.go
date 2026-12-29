package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func (w *world) inverter() *GetInverter {
	return NewGetInverter(w.connector, w.gateway, w.plantReader, w.settings, w.snapshots, w.refresher, w.clock.Now)
}

func TestInverterFollowsTheRefreshInterval(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.gateway.inverter = domain.InverterReading{State: domain.DeviceOnline, SerialNumber: "INV", TemperatureC: ptr(41.3)}
	read := func() (InverterReport, []string) {
		got, err := w.inverter().Execute(t.Context())
		require.NoError(t, err)
		return got, w.gateway.takeCalls()
	}

	got, calls := read()
	assert.ElementsMatch(t, []string{"state", "inverter INV"}, calls)
	assert.Equal(t, w.gateway.inverter, got.Reading.Value)
	assert.Equal(t, "America/Sao_Paulo", got.Location.String())
	assert.Equal(t, domain.DeviceOnline, got.Collector)
	assert.Equal(t, domain.StatusGenerating, got.Status)
	assert.Equal(t, at(29, 9, 58), got.Reading.Freshness.MeasuredAt.In(saoPaulo))

	w.clock.advance(5 * time.Minute)
	_, calls = read()
	assert.Equal(t, []string{"state"}, calls, "nothing was measured since the last fetch")

	w.clock.advance(5 * time.Minute)
	w.measuredAt(at(29, 10, 8))
	_, calls = read()
	assert.ElementsMatch(t, []string{"state", "inverter INV"}, calls)
}

func TestPlantWithoutInverter(t *testing.T) {
	w := newWorld(t, at(29, 10, 0))
	w.plants.devices = nil

	got, err := w.inverter().Execute(t.Context())

	require.NoError(t, err)
	assert.Equal(t, domain.InverterReading{State: domain.DeviceUnknown}, got.Reading.Value)
	assert.Equal(t, []string{"state"}, w.gateway.takeCalls())
}

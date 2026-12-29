package solarman

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// recorded returns a real response of the plant, written by the probe on 2026-12-29.
func recorded(t *testing.T, name string) response {
	t.Helper()
	content, err := os.ReadFile(filepath.Join("testdata", "recorded", name))
	require.NoError(t, err)
	return response{http.StatusOK, string(content)}
}

func TestRecordedResponses(t *testing.T) {
	measuredAt := time.Date(2026, 12, 29, 14, 17, 27, 0, time.UTC)

	t.Run("token", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "token.json"))
		token, err := gateway.Login(t.Context(), "me@example.com", "secret")
		require.NoError(t, err)
		assert.Equal(t, gatewayNow.Add(5183999*time.Second), token.ExpiresAt)
	})

	t.Run("plant", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "station_list.json"))
		plants, err := gateway.ListPlants(t.Context(), "abc")
		require.NoError(t, err)
		require.Len(t, plants, 1)
		assert.InDelta(t, 1.952, *plants[0].PowerKW, 1e-9)
		assert.Equal(t, domain.DeviceOnline, plants[0].Collector)
		assert.True(t, measuredAt.Equal(*plants[0].MeasuredAt))
		assert.InDelta(t, 3.3, *plants[0].Plant.CapacityKWp, 1e-9)
		assert.Equal(t, "America/Sao_Paulo", plants[0].Plant.Location().String())
		assert.Equal(t, 2023, plants[0].Plant.StartedAt.Year())
	})

	t.Run("devices", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "station_device.json"))
		devices, err := gateway.ListDevices(t.Context(), "abc", 1)
		require.NoError(t, err)
		require.Len(t, devices, 2)
		assert.Equal(t, domain.DeviceCollector, devices[0].Type)
		assert.Equal(t, domain.DeviceInverter, devices[1].Type)
	})

	t.Run("inverter", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "device_current_data.json"))
		reading, at, err := gateway.Inverter(t.Context(), "abc", "INV9")
		require.NoError(t, err)
		assert.True(t, measuredAt.Equal(*at))
		assert.Equal(t, domain.InverterReading{
			State: domain.DeviceOnline, SerialNumber: "INV9",
			Strings: []domain.StringReading{
				{Name: "DC1", Voltage: ptr(102.3), Current: ptr(9.9), PowerKW: ptr(1.01277)},
				{Name: "DC2", Voltage: ptr(108.7), Current: ptr(10.0), PowerKW: ptr(1.087)},
			},
			AC:           domain.ACReading{Voltage: ptr(233.8), Current: ptr(8.2), PowerKW: ptr(1.952), FrequencyHz: ptr(60.01)},
			TemperatureC: ptr(65.3),
			ProducedKWh:  ptr(12310.6),
		}, reading)
	})

	// The area under the curve only matches the energy of the day if the power is in W.
	t.Run("power curve", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "history_frame.json"))
		samples, err := gateway.PowerSamples(t.Context(), "abc", home, december(28))
		require.NoError(t, err)
		assert.Len(t, samples, 163)
		curve := domain.DayCurve{Day: december(28), Samples: samples}
		assert.InDelta(t, 7.6, curve.EnergyUntil(december(29).Start(home.Location())), 0.1)
	})

	for name, tc := range map[string]struct {
		granularity domain.Granularity
		from, to    domain.Date
		count       int
		last        domain.EnergyPoint
	}{
		"day":   {domain.GranularityDay, december(1), december(29), 29, domain.EnergyPoint{Start: december(29), EnergyKWh: ptr(3.2)}},
		"month": {domain.GranularityMonth, january(2026), december(1), 12, domain.EnergyPoint{Start: december(1), EnergyKWh: ptr(245.9)}},
		"year":  {domain.GranularityYear, january(2023), january(2026), 4, domain.EnergyPoint{Start: january(2026), EnergyKWh: ptr(2725.5)}},
	} {
		t.Run("energy by "+name, func(t *testing.T) {
			gateway, _ := newTestGateway(t, recorded(t, "history_"+name+".json"))
			points, err := gateway.Energy(t.Context(), "abc", home, tc.granularity, tc.from, tc.to)
			require.NoError(t, err)
			require.Len(t, points, tc.count)
			assert.Equal(t, tc.last, points[len(points)-1])
		})
	}

	t.Run("alerts are locked", func(t *testing.T) {
		gateway, _ := newTestGateway(t, recorded(t, "alert_v2.json"))
		_, err := gateway.Alerts(t.Context(), "abc", home, december(1), december(29))
		require.ErrorIs(t, err, domain.ErrCapabilityLocked)
	})
}

func january(year int) domain.Date {
	return domain.Date{Year: year, Month: time.January, Day: 1}
}

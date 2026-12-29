package solarman

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func TestMetrics(t *testing.T) {
	var reading domain.InverterReading

	applyMetrics(&reading, []metric{
		{Key: "DV1", Value: "312.4", Unit: "V"},
		{Key: "DC1", Value: "--", Unit: "A"},
		{Key: "DP1", Value: "1280", Unit: "W"},
		{Key: "DV2", Value: "0", Unit: "V"},
		{Key: "DC2", Value: "NaN", Unit: "A"},
		{Key: "DP2", Value: "1.5", Unit: "kW"},
		{Key: "AV1", Value: "221.7", Unit: "V"},
		{Key: "AC1", Value: "11.2", Unit: "A"},
		{Key: "APo_t1", Value: "2480", Unit: "W"},
		{Key: "PG_F1", Value: "60.01", Unit: "Hz"},
		{Key: "AC_RDT_T1", Value: "41.3", Unit: "℃"},
		{Key: "Et_ge0", Value: "12310.60", Unit: "kWh"},
		{Key: "SOMETHING_NEW", Value: "1", Unit: "W"},
	})

	assert.Equal(t, domain.InverterReading{
		Strings: []domain.StringReading{
			{Name: "DC1", Voltage: ptr(312.4), PowerKW: ptr(1.28)},
			{Name: "DC2", Voltage: ptr(0.0), PowerKW: ptr(1.5)},
		},
		AC:           domain.ACReading{Voltage: ptr(221.7), Current: ptr(11.2), PowerKW: ptr(2.48), FrequencyHz: ptr(60.01)},
		TemperatureC: ptr(41.3),
		ProducedKWh:  ptr(12310.6),
	}, reading)
}

// Models name the same measurement differently.
func TestMetricsOfOtherModels(t *testing.T) {
	var reading domain.InverterReading

	applyMetrics(&reading, []metric{
		{Key: "A_Fo1", Value: "60.01", Unit: "Hz"},
		{Key: "T_AC_RDT1", Value: "65.30", Unit: "℃"},
	})

	assert.Equal(t, domain.InverterReading{
		AC: domain.ACReading{FrequencyHz: ptr(60.01)}, TemperatureC: ptr(65.3),
	}, reading)
}

// A total in the wrong scale is worse than the sum of the history.
func TestCounterInAnUnknownUnit(t *testing.T) {
	var reading domain.InverterReading

	applyMetrics(&reading, []metric{{Key: "Et_ge0", Value: "12.31", Unit: "MWh"}})

	assert.Nil(t, reading.ProducedKWh)
}

func TestMissingTemperatureSensor(t *testing.T) {
	var reading domain.InverterReading

	applyMetrics(&reading, []metric{{Key: "T_AC_RDT1", Value: "-100.00", Unit: "℃"}})

	assert.Nil(t, reading.TemperatureC)
}

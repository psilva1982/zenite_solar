package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func ptr[T any](value T) *T { return &value }

func TestLocationFallback(t *testing.T) {
	assert.Equal(t, "America/Sao_Paulo", Plant{Timezone: ""}.Location().String())
	assert.Equal(t, "America/Sao_Paulo", Plant{Timezone: "Nowhere/City"}.Location().String())
	assert.Equal(t, "PRC", Plant{Timezone: "PRC"}.Location().String())
}

func TestSolarWindowUsesCoordinates(t *testing.T) {
	plant := Plant{Timezone: "America/Sao_Paulo", Latitude: ptr(-23.55), Longitude: ptr(-46.63)}

	start, end := plant.SolarWindow(Date{2026, time.June, 15})

	at := func(hour, minute int) time.Time {
		return time.Date(2026, 6, 15, hour, minute, 0, 0, plant.Location())
	}
	assert.WithinRange(t, start, at(7, 35), at(8, 0))
	assert.WithinRange(t, end, at(16, 15), at(16, 40))
}

func TestSolarWindowWithoutUsableCoordinates(t *testing.T) {
	cases := map[string]Plant{
		"missing":       {},
		"only latitude": {Latitude: ptr(-23.55)},
		"zeroed":        {Latitude: ptr(0.0), Longitude: ptr(0.0)},
		"no sunrise":    {Latitude: ptr(80.0), Longitude: ptr(10.0)},
	}
	for name, plant := range cases {
		t.Run(name, func(t *testing.T) {
			start, end := plant.SolarWindow(Date{2026, time.June, 15})

			assert.Equal(t, "07:00", start.Format("15:04"))
			assert.Equal(t, "17:00", end.Format("15:04"))
		})
	}
}

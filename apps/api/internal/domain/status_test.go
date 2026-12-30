package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestDeriveStatus(t *testing.T) {
	plant := Plant{} // without coordinates the window is 07:00-17:00
	at := func(day, hour, minute int) time.Time {
		return time.Date(2026, 6, day, hour, minute, 0, 0, plant.Location())
	}
	const yesterday, today = 14, 15
	cases := []struct {
		name     string
		now      time.Time
		measured *time.Time
		powerKW  *float64
		want     PlantStatus
	}{
		{"recent with power", at(today, 10, 0), ptr(at(today, 9, 55)), ptr(3.0), StatusGenerating},
		{"recent without power", at(today, 10, 0), ptr(at(today, 9, 55)), ptr(0.0), StatusResting},
		{"recent with unknown power", at(today, 10, 0), ptr(at(today, 9, 55)), nil, StatusResting},
		{"exactly 30 minutes", at(today, 14, 30), ptr(at(today, 14, 0)), ptr(3.0), StatusGenerating},
		{"31 minutes", at(today, 14, 31), ptr(at(today, 14, 0)), ptr(3.0), StatusNoData},
		{"stopped in the afternoon, seen at night", at(today, 22, 0), ptr(at(today, 14, 0)), ptr(3.0), StatusNoData},
		{"stopped at dusk", at(today, 22, 0), ptr(at(today, 17, 40)), ptr(0.1), StatusResting},
		{"before sunrise after a full day", at(today, 6, 30), ptr(at(yesterday, 17, 50)), ptr(0.1), StatusResting},
		{"before sunrise after a failure", at(today, 6, 30), ptr(at(yesterday, 14, 0)), ptr(3.0), StatusNoData},
		{"inside the window without news", at(today, 7, 5), ptr(at(yesterday, 17, 50)), ptr(0.1), StatusNoData},
		{"never measured", at(today, 10, 0), nil, nil, StatusNoData},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := DeriveStatus(tc.now, PlantState{Plant: plant, PowerKW: tc.powerKW, MeasuredAt: tc.measured})

			assert.Equal(t, tc.want, got)
		})
	}
}

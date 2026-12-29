package domain

import (
	"math"
	"time"
)

type Settings struct {
	TariffPerKWh    float64
	RefreshInterval time.Duration
}

// EstimatedDailyCalls is the highest number of Solarman calls in a day with an app always open.
func (s Settings) EstimatedDailyCalls() int {
	const (
		daytimeMinutes = 14 * 60 // 05:00 to 19:00
		curve          = daytimeMinutes / 15
		energy         = daytimeMinutes / 15
		alerts         = daytimeMinutes / 30
		nightPlant     = 10
		nightCatchUp   = 8
	)
	plantAndInverter := 2 * (daytimeMinutes / int(s.RefreshInterval.Minutes()))
	return plantAndInverter + curve + energy + alerts + nightPlant + nightCatchUp
}

// Savings returns the value in BRL of the energy, rounded to cents.
func (s Settings) Savings(energyKWh *float64) *float64 {
	if energyKWh == nil {
		return nil
	}
	savings := math.Round(*energyKWh*s.TariffPerKWh*100) / 100
	return &savings
}

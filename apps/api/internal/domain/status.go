package domain

import "time"

const recentMeasurement = 30 * time.Minute

type PlantStatus string

const (
	StatusGenerating PlantStatus = "generating"
	StatusResting    PlantStatus = "resting"
	StatusNoData     PlantStatus = "no_data"
)

// DeriveStatus separates a plant that rests, because the sun is down, from one whose
// collector stopped reporting while it should be working.
func DeriveStatus(now time.Time, s PlantState) PlantStatus {
	if s.MeasuredAt == nil {
		return StatusNoData
	}
	if now.Sub(*s.MeasuredAt) <= recentMeasurement {
		if s.PowerKW != nil && *s.PowerKW > 0 {
			return StatusGenerating
		}
		return StatusResting
	}

	today := DateOf(now, s.Plant.Location())
	start, end := s.Plant.SolarWindow(today)
	if now.Before(start) {
		_, end = s.Plant.SolarWindow(today.AddDays(-1))
	} else if !now.After(end) {
		return StatusNoData
	}
	if s.MeasuredAt.Before(end) {
		return StatusNoData
	}
	return StatusResting
}

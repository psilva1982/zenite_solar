package domain

type Granularity string

const (
	GranularityDay   Granularity = "day"
	GranularityMonth Granularity = "month"
	GranularityYear  Granularity = "year"
)

// EnergyPoint is the energy of the day, month or year that begins at Start. A nil energy
// means that Solarman has no data for it.
type EnergyPoint struct {
	Start     Date
	EnergyKWh *float64
	Closed    bool
}

// SumEnergy ignores missing values and returns nil when all of them are missing.
func SumEnergy(points []EnergyPoint) *float64 {
	var sum *float64
	for _, point := range points {
		if point.EnergyKWh == nil {
			continue
		}
		if sum == nil {
			sum = new(float64)
		}
		*sum += *point.EnergyKWh
	}
	return sum
}

// AverageEnergy ignores what is missing and what is zero. It returns nil when nothing is left.
func AverageEnergy(points []EnergyPoint) *float64 {
	var sum float64
	var count int
	for _, point := range points {
		if point.EnergyKWh == nil || *point.EnergyKWh == 0 {
			continue
		}
		sum += *point.EnergyKWh
		count++
	}
	if count == 0 {
		return nil
	}
	average := sum / float64(count)
	return &average
}

// ChangeRatio returns 0.08 when current is 8% above previous, or nil when they cannot be compared.
func ChangeRatio(current, previous *float64) *float64 {
	if current == nil || previous == nil || *previous == 0 {
		return nil
	}
	ratio := (*current - *previous) / *previous
	return &ratio
}

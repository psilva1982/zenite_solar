package domain

import "time"

type PowerSample struct {
	At      time.Time
	PowerKW float64
}

// DayCurve is the power of a day, in time order. A closed day will not change anymore.
type DayCurve struct {
	Day     Date
	Samples []PowerSample
	Closed  bool
}

// Peak returns the sample with the highest power, or nil without samples.
func (c DayCurve) Peak() *PowerSample {
	var peak *PowerSample
	for i := range c.Samples {
		if peak == nil || c.Samples[i].PowerKW > peak.PowerKW {
			peak = &c.Samples[i]
		}
	}
	return peak
}

// EnergyUntil integrates the curve up to t with the trapezoidal rule, in kWh.
func (c DayCurve) EnergyUntil(t time.Time) float64 {
	total := 0.0
	for i := 1; i < len(c.Samples); i++ {
		from, to := c.Samples[i-1], c.Samples[i]
		if !from.At.Before(t) {
			break
		}
		if to.At.After(t) {
			elapsed := t.Sub(from.At).Hours() / to.At.Sub(from.At).Hours()
			to = PowerSample{At: t, PowerKW: from.PowerKW + (to.PowerKW-from.PowerKW)*elapsed}
		}
		total += (from.PowerKW + to.PowerKW) / 2 * to.At.Sub(from.At).Hours()
	}
	return total
}

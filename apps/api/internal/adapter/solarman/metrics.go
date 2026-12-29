package solarman

import (
	"strings"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// metric is an item of dataList. The keys depend on the inverter model.
type metric struct {
	Key   string      `json:"key"`
	Value looseNumber `json:"value"`
	Unit  string      `json:"unit"`
}

func (m metric) powerKW() *float64 {
	value := m.Value.float()
	if strings.EqualFold(m.Unit, "kW") {
		return value
	}
	return wattsToKW(value)
}

// energyKWh ignores other units, because no recorded response shows how they are written.
func (m metric) energyKWh() *float64 {
	if !strings.EqualFold(m.Unit, "kWh") {
		return nil
	}
	return m.Value.float()
}

// missingSensor is the temperature that the inverter reports for a sensor that it does not have.
const missingSensor = -100

// applyMetrics is the only place that knows the dataList keys. Unknown keys are ignored.
func applyMetrics(r *domain.InverterReading, metrics []metric) {
	first := domain.StringReading{Name: "DC1"}
	second := domain.StringReading{Name: "DC2"}
	for _, m := range metrics {
		switch m.Key {
		case "DV1":
			first.Voltage = m.Value.float()
		case "DC1":
			first.Current = m.Value.float()
		case "DP1":
			first.PowerKW = m.powerKW()
		case "DV2":
			second.Voltage = m.Value.float()
		case "DC2":
			second.Current = m.Value.float()
		case "DP2":
			second.PowerKW = m.powerKW()
		case "AV1":
			r.AC.Voltage = m.Value.float()
		case "AC1":
			r.AC.Current = m.Value.float()
		case "APo_t1":
			r.AC.PowerKW = m.powerKW()
		case "A_Fo1", "PG_F1":
			r.AC.FrequencyHz = m.Value.float()
		case "T_AC_RDT1", "AC_RDT_T1":
			if value := m.Value.float(); value != nil && *value != missingSensor {
				r.TemperatureC = value
			}
		case "Et_ge0":
			r.ProducedKWh = m.energyKWh()
		}
	}
	for _, input := range []domain.StringReading{first, second} {
		if input.Voltage != nil || input.Current != nil || input.PowerKW != nil {
			r.Strings = append(r.Strings, input)
		}
	}
}

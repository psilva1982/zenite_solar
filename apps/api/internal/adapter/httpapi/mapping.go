package httpapi

import (
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

// Every instant of a reading uses the time zone of the plant (loc).

func toOverview(o usecase.Overview, inverterName *string) gen.Overview {
	loc := o.Plant.Location()
	return gen.Overview{
		Status: gen.PlantStatus(o.Status),
		Plant:  gen.OverviewPlant{Name: o.Plant.Name, CapacityKwp: o.Plant.CapacityKWp, InverterName: inverterName},
		Power: gen.OverviewPower{
			PowerKw:        o.State.Value.PowerKW,
			CollectorState: gen.DeviceState(o.State.Value.Collector),
			Freshness:      toFreshness(o.State.Freshness, loc),
		},
		Curve: toCurve(o.Curve, loc),
		Today: gen.OverviewToday{
			EnergyKwh:   o.Today.EnergyKWh,
			ChangeRatio: o.Today.ChangeRatio,
			Freshness:   toFreshness(o.Today.Freshness, loc),
		},
		Month: gen.OverviewMonth{
			EnergyKwh:    o.Month.EnergyKWh,
			ChangeRatio:  o.Month.ChangeRatio,
			Savings:      o.MonthSavings,
			TariffPerKwh: o.TariffPerKWh,
			Freshness:    toFreshness(o.Month.Freshness, loc),
		},
		Total: gen.OverviewTotal{EnergyKwh: o.Total.Value, Freshness: toFreshness(o.Total.Freshness, loc)},
	}
}

func toGeneration(r usecase.GenerationReport) gen.Generation {
	generation := gen.Generation{
		Period:           gen.Period(r.Period),
		Date:             toDate(r.Date),
		TotalKwh:         r.TotalKWh,
		TotalFreshness:   toFreshness(r.TotalFreshness, r.Location),
		AverageKwh:       r.AverageKWh,
		PreviousTotalKwh: r.PreviousTotalKWh,
		Savings:          r.Savings,
		Best:             toOptionalPoint(r.Best),
		Worst:            toOptionalPoint(r.Worst),
	}
	if r.Curve != nil {
		curve := toCurve(*r.Curve, r.Location)
		generation.Curve = &curve
	}
	if r.Energy != nil {
		generation.Energy = &gen.EnergySeries{
			Items:     mapAll(r.Energy.Value, toPoint),
			Freshness: toFreshness(r.Energy.Freshness, r.Location),
		}
	}
	return generation
}

func toInverter(r usecase.InverterReport) gen.Inverter {
	reading := r.Reading.Value
	inverter := gen.Inverter{
		Status:         gen.PlantStatus(r.Status),
		InverterState:  gen.DeviceState(reading.State),
		CollectorState: gen.DeviceState(r.Collector),
		Strings: mapAll(reading.Strings, func(s domain.StringReading) gen.InverterString {
			return gen.InverterString{Name: s.Name, Voltage: s.Voltage, Current: s.Current, PowerKw: s.PowerKW}
		}),
		Ac: gen.InverterOutput{
			Voltage:     reading.AC.Voltage,
			Current:     reading.AC.Current,
			PowerKw:     reading.AC.PowerKW,
			FrequencyHz: reading.AC.FrequencyHz,
		},
		TemperatureC: reading.TemperatureC,
		Freshness:    toFreshness(r.Reading.Freshness, r.Location),
	}
	if reading.SerialNumber != "" {
		inverter.SerialNumber = &reading.SerialNumber
	}
	return inverter
}

func toAlerts(r usecase.AlertsReport) gen.Alerts {
	return gen.Alerts{
		Month:     r.Month.String()[:len("2006-01")],
		Available: r.List.Value.Available,
		Items: mapAll(r.List.Value.Alerts, func(a domain.Alert) gen.Alert {
			return gen.Alert{
				Name:      a.Name,
				Level:     (*gen.AlertLevel)(a.Level),
				StartedAt: a.StartedAt.In(r.Location),
				EndedAt:   toOptionalTime(a.EndedAt, r.Location),
			}
		}),
		Freshness: toFreshness(r.List.Freshness, r.Location),
	}
}

func toSettings(s domain.Settings) gen.Settings {
	return gen.Settings{
		TariffPerKwh:           s.TariffPerKWh,
		RefreshIntervalMinutes: gen.RefreshIntervalMinutes(s.RefreshInterval / time.Minute),
		EstimatedDailyCalls:    s.EstimatedDailyCalls(),
	}
}

func toCurve(c domain.Reading[domain.DayCurve], loc *time.Location) gen.PowerCurve {
	toSample := func(s domain.PowerSample) gen.PowerSample {
		return gen.PowerSample{At: s.At.In(loc), PowerKw: s.PowerKW}
	}
	curve := gen.PowerCurve{Samples: mapAll(c.Value.Samples, toSample), Freshness: toFreshness(c.Freshness, loc)}
	if peak := c.Value.Peak(); peak != nil {
		sample := toSample(*peak)
		curve.Peak = &sample
	}
	return curve
}

func toPoint(p domain.EnergyPoint) gen.EnergyPoint {
	return gen.EnergyPoint{Start: toDate(p.Start), EnergyKwh: p.EnergyKWh}
}

func toOptionalPoint(p *domain.EnergyPoint) *gen.EnergyPoint {
	if p == nil {
		return nil
	}
	point := toPoint(*p)
	return &point
}

func toFreshness(f domain.Freshness, loc *time.Location) gen.Freshness {
	freshness := gen.Freshness{
		MeasuredAt: toOptionalTime(f.MeasuredAt, loc),
		Stale:      f.Stale,
	}
	if !f.FetchedAt.IsZero() {
		freshness.FetchedAt = toOptionalTime(&f.FetchedAt, loc)
	}
	if f.Stale {
		reason := gen.StaleReason(f.StaleReason)
		freshness.StaleReason = &reason
	}
	return freshness
}

func toDate(d domain.Date) openapi_types.Date {
	return openapi_types.Date{Time: d.Start(time.UTC)}
}

func toOptionalTime(t *time.Time, loc *time.Location) *time.Time {
	if t == nil {
		return nil
	}
	local := t.In(loc)
	return &local
}

// mapAll returns an empty slice instead of nil, which would become null in JSON.
func mapAll[From, To any](items []From, convert func(From) To) []To {
	mapped := make([]To, len(items))
	for i, item := range items {
		mapped[i] = convert(item)
	}
	return mapped
}

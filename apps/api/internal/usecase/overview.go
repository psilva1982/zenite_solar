package usecase

import (
	"context"
	"time"

	"golang.org/x/sync/errgroup"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type Overview struct {
	Status       domain.PlantStatus
	Plant        domain.Plant
	State        domain.Reading[domain.PlantState]
	Curve        domain.Reading[domain.DayCurve]
	Today        EnergySummary
	Month        EnergySummary
	MonthSavings *float64
	Total        domain.Reading[*float64] // since the installation
	TariffPerKWh float64
}

// EnergySummary compares with the same part of the previous day or month.
type EnergySummary struct {
	EnergyKWh   *float64
	ChangeRatio *float64
	Freshness   domain.Freshness
}

// GetOverview gathers the data of the home screen.
type GetOverview struct {
	connector *Connector
	plant     *PlantReader
	curves    *CurveReader
	energies  *EnergyReader
	inverter  *InverterReader
	settings  SettingsStore
	clock     Clock
}

func NewGetOverview(
	connector *Connector, plant *PlantReader, curves *CurveReader, energies *EnergyReader,
	inverter *InverterReader, settings SettingsStore, clock Clock,
) *GetOverview {
	return &GetOverview{
		connector: connector, plant: plant, curves: curves, energies: energies, inverter: inverter,
		settings: settings, clock: clock,
	}
}

func (u *GetOverview) Execute(ctx context.Context) (Overview, error) {
	connection, err := u.connector.Current(ctx)
	if err != nil {
		return Overview{}, err
	}
	settings, err := u.settings.Get(ctx)
	if err != nil {
		return Overview{}, err
	}
	now := u.clock()
	today := domain.DateOf(now, connection.Plant.Location())
	firstOfMonth := domain.Date{Year: today.Year, Month: today.Month, Day: 1}

	var state domain.Reading[domain.PlantState]
	var curve, yesterday domain.Reading[domain.DayCurve]
	var days, previousDays, years energyReading
	var inverter domain.Reading[domain.InverterReading]
	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() (err error) { state, err = u.plant.State(groupCtx); return err })
	// Without the rest, the screen is still useful. A new day starts with nothing stored.
	group.Go(func() (err error) { curve, err = orStale(u.curves.Day(groupCtx, today)); return err })
	group.Go(func() (err error) {
		yesterday, err = orStale(u.curves.Day(groupCtx, today.AddDays(-1)))
		return err
	})
	group.Go(func() (err error) { days, err = orStale(u.energies.Days(groupCtx, today)); return err })
	group.Go(func() (err error) {
		previousDays, err = orStale(u.energies.Days(groupCtx, firstOfMonth.AddDays(-1)))
		return err
	})
	group.Go(func() (err error) { years, err = orStale(u.energies.Years(groupCtx)); return err })
	group.Go(func() (err error) { inverter, err = orStale(u.inverter.Current(groupCtx)); return err })
	if err := group.Wait(); err != nil {
		return Overview{}, err
	}

	month := EnergySummary{EnergyKWh: domain.SumEnergy(days.Value), Freshness: days.Freshness}
	if !previousDays.Freshness.Stale {
		month.ChangeRatio = domain.ChangeRatio(month.EnergyKWh, domain.SumEnergy(untilDay(previousDays.Value, today.Day)))
	}
	return Overview{
		Status: domain.DeriveStatus(now, state.Value),
		Plant:  state.Value.Plant,
		State:  state,
		Curve:  curve,
		Today: EnergySummary{
			EnergyKWh:   energyOf(days.Value, today),
			ChangeRatio: changeSinceYesterday(curve.Value, yesterday),
			Freshness:   days.Freshness,
		},
		Month:        month,
		MonthSavings: settings.Savings(month.EnergyKWh),
		Total:        lifetimeEnergy(inverter, years),
		TariffPerKWh: settings.TariffPerKWh,
	}, nil
}

// changeSinceYesterday compares both curves up to the time of the last sample of today. A
// stale curve of yesterday may stop before that.
func changeSinceYesterday(today domain.DayCurve, yesterday domain.Reading[domain.DayCurve]) *float64 {
	if len(today.Samples) < 2 || yesterday.Freshness.Stale {
		return nil
	}
	last := today.Samples[len(today.Samples)-1].At
	current := today.EnergyUntil(last)
	previous := yesterday.Value.EnergyUntil(last.Add(-24 * time.Hour))
	return domain.ChangeRatio(&current, &previous)
}

func untilDay(days []domain.EnergyPoint, day int) []domain.EnergyPoint {
	return days[:min(day, len(days))]
}

func energyOf(points []domain.EnergyPoint, start domain.Date) *float64 {
	for _, point := range points {
		if point.Start == start {
			return point.EnergyKWh
		}
	}
	return nil
}

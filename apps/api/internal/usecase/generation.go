package usecase

import (
	"context"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type GenerationReport struct {
	Period           domain.Period
	Date             domain.Date // first day of the period
	Location         *time.Location
	Energy           *domain.Reading[[]domain.EnergyPoint] // nil for PeriodDay
	Curve            *domain.Reading[domain.DayCurve]      // only for PeriodDay
	TotalKWh         *float64
	AverageKWh       *float64
	PreviousTotalKWh *float64
	Savings          *float64
	Best             *domain.EnergyPoint
	Worst            *domain.EnergyPoint // ignores the period that is not over
}

// GetGeneration reports the energy of a day, month, year or of the whole life of the plant.
type GetGeneration struct {
	connector *Connector
	curves    *CurveReader
	energies  *EnergyReader
	settings  SettingsStore
	clock     Clock
}

func NewGetGeneration(
	connector *Connector, curves *CurveReader, energies *EnergyReader, settings SettingsStore, clock Clock,
) *GetGeneration {
	return &GetGeneration{connector: connector, curves: curves, energies: energies, settings: settings, clock: clock}
}

func (u *GetGeneration) Execute(ctx context.Context, p domain.Period, rawDate string) (GenerationReport, error) {
	connection, err := u.connector.Current(ctx)
	if err != nil {
		return GenerationReport{}, err
	}
	date, err := domain.ParsePeriodDate(p, rawDate, domain.DateOf(u.clock(), connection.Plant.Location()))
	if err != nil {
		return GenerationReport{}, err
	}
	settings, err := u.settings.Get(ctx)
	if err != nil {
		return GenerationReport{}, err
	}

	report := GenerationReport{Period: p, Date: date, Location: connection.Plant.Location()}
	if p == domain.PeriodDay {
		err = u.addDay(ctx, &report)
	} else {
		err = u.addSeries(ctx, &report)
	}
	if err != nil {
		return GenerationReport{}, err
	}
	report.Savings = settings.Savings(report.TotalKWh)
	return report, nil
}

func (u *GetGeneration) addDay(ctx context.Context, report *GenerationReport) error {
	curve, err := u.curves.Day(ctx, report.Date)
	if err != nil {
		return err
	}
	report.Curve = &curve
	report.TotalKWh, err = u.energies.Day(ctx, report.Date)
	if err != nil {
		return err
	}
	report.PreviousTotalKWh, err = u.energies.Day(ctx, report.Date.AddDays(-1))
	return ignoreUnavailable(err)
}

func (u *GetGeneration) addSeries(ctx context.Context, report *GenerationReport) error {
	energy, err := u.series(ctx, report.Period, report.Date)
	if err != nil {
		return err
	}
	report.Energy = &energy
	summarize(report, energy.Value)

	if report.Period == domain.PeriodTotal {
		report.Date = energy.Value[0].Start // there is always at least the current year
		return nil
	}
	before := domain.Date{Year: report.Date.Year - 1, Month: time.January, Day: 1}
	if report.Period == domain.PeriodMonth {
		before = report.Date.AddDays(-1)
	}
	previous, err := u.series(ctx, report.Period, before)
	report.PreviousTotalKWh = domain.SumEnergy(previous.Value)
	return ignoreUnavailable(err)
}

func (u *GetGeneration) series(ctx context.Context, p domain.Period, date domain.Date) (energyReading, error) {
	switch p {
	case domain.PeriodMonth:
		return u.energies.Days(ctx, date)
	case domain.PeriodYear:
		return u.energies.Months(ctx, date.Year)
	default:
		return u.energies.Years(ctx)
	}
}

func summarize(report *GenerationReport, points []domain.EnergyPoint) {
	report.TotalKWh = domain.SumEnergy(points)
	known := 0
	for i := range points {
		point := &points[i]
		if point.EnergyKWh == nil {
			continue
		}
		known++
		if report.Best == nil || *point.EnergyKWh > *report.Best.EnergyKWh {
			report.Best = point
		}
		if point.Closed && (report.Worst == nil || *point.EnergyKWh < *report.Worst.EnergyKWh) {
			report.Worst = point
		}
	}
	if known > 0 {
		average := *report.TotalKWh / float64(known)
		report.AverageKWh = &average
	}
}

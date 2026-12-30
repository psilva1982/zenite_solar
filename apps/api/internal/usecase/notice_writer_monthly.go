package usecase

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// monthlyNoticeTTL is how long the summary may wait for a phone that is off.
const monthlyNoticeTTL = 72 * time.Hour

// Monthly follows the rules of Daily.
func (w *NoticeWriter) Monthly(ctx context.Context, month domain.Date, isLastTry bool) (*domain.Notice, error) {
	connection, err := w.connector.Current(ctx)
	if err != nil {
		return nil, fmt.Errorf("write the monthly notice: %w", err)
	}
	month.Day = 1
	text, err := w.describeMonth(ctx, connection.Plant, month, isLastTry)
	notice := domain.Notice{Kind: domain.NoticeMonthly, Period: month, ExpiresAt: w.clock().Add(monthlyNoticeTTL)}
	return finishNotice(notice, text, err, missingMonthlyTitle(month), isLastTry)
}

func (w *NoticeWriter) describeMonth(
	ctx context.Context, plant domain.Plant, month domain.Date, isLastTry bool,
) (noticeText, error) {
	state, err := w.plant.freshState(ctx)
	if err != nil {
		return noticeText{}, err
	}
	loc, measuredAt := plant.Location(), state.Value.MeasuredAt
	if !measuredSince(state, month.Start(loc)) {
		return silentCollectorText(missingMonthlyTitle(month), measuredAt, loc), nil
	}
	answer, err := w.energies.AskDays(ctx, month)
	if err != nil {
		return noticeText{}, err
	}
	figures := monthlyFigures{month: month, energy: domain.SumEnergy(answer.Points)}
	// DeriveStatus does not serve: in the morning, the inverter may not have started yet.
	lastDay := nextPeriod(domain.GranularityMonth, month).AddDays(-1)
	if _, end := plant.SolarWindow(lastDay); !measuredSince(state, end) {
		figures.stoppedAt = measuredAt
		return describeStoppedMonth(figures, answer, loc, isLastTry)
	}
	return w.describeWholeMonth(ctx, plant, figures, answer, isLastTry)
}

// describeStoppedMonth waits only for the days up to the last measurement: the collector sent
// nothing about the others.
func describeStoppedMonth(
	figures monthlyFigures, answer EnergyAnswer, loc *time.Location, isLastTry bool,
) (noticeText, error) {
	stoppedOn := domain.DateOf(*figures.stoppedAt, loc)
	mayCome := slices.ContainsFunc(answer.Omitted, func(day domain.Date) bool { return !stoppedOn.Before(day) })
	if !isProduction(figures.energy) || mayCome && !isLastTry {
		return noticeText{}, leftOut(figures.month)
	}
	return monthlyText(figures, loc), nil
}

// describeWholeMonth reads the earlier years only when no day is missing, because without the
// whole month there is no comparison.
func (w *NoticeWriter) describeWholeMonth(
	ctx context.Context, plant domain.Plant, figures monthlyFigures, answer EnergyAnswer, isLastTry bool,
) (noticeText, error) {
	if figures.energy == nil || len(answer.Omitted) > 0 && !isLastTry {
		return noticeText{}, leftOut(figures.month)
	}
	figures.missingDays = missingDays(plant, answer)
	if figures.missingDays > 0 {
		return monthlyText(figures, plant.Location()), nil
	}
	previous, err := w.monthInEarlierYears(ctx, plant, figures.month)
	if holdsNotice(err, isLastTry) {
		return noticeText{}, err
	}
	figures.average = domain.AverageEnergy(previous)
	for _, point := range previous {
		figures.years = append(figures.years, point.Start.Year)
	}
	return monthlyText(figures, plant.Location()), nil
}

// monthInEarlierYears returns the same month of the earlier years that have production in it,
// in order. It returns none of them when it fails to read one: an average never has only a part.
func (w *NoticeWriter) monthInEarlierYears(
	ctx context.Context, plant domain.Plant, month domain.Date,
) ([]domain.EnergyPoint, error) {
	var points []domain.EnergyPoint
	oldest := month.Year - yearsWithoutStartDate
	if plant.StartedAt != nil {
		oldest = domain.DateOf(*plant.StartedAt, plant.Location()).Year
	}
	for year := month.Year - 1; year >= oldest; year-- {
		start := domain.Date{Year: year, Month: month.Month, Day: 1}
		if beforeInstallation(plant, start) {
			break // the plant did not work for the whole month
		}
		answer, err := w.energies.AskMonths(ctx, year)
		if err != nil {
			return nil, err
		}
		if plant.StartedAt == nil && domain.SumEnergy(answer.Points) == nil {
			break // most likely, the plant did not exist yet
		}
		if slices.Contains(answer.Omitted, start) {
			return nil, leftOut(start)
		}
		if energy := energyOf(answer.Points, start); isProduction(energy) {
			points = append(points, domain.EnergyPoint{Start: start, EnergyKWh: energy})
		}
	}
	slices.Reverse(points)
	return points, nil
}

// missingDays counts the days without production. One that Solarman left out counts even if a
// value was stored before, because it may not be the whole day.
func missingDays(plant domain.Plant, answer EnergyAnswer) int {
	missing := 0
	for _, day := range answer.Points {
		isMissing := !isProduction(day.EnergyKWh) || slices.Contains(answer.Omitted, day.Start)
		if isMissing && !beforeInstallation(plant, day.Start) {
			missing++
		}
	}
	return missing
}

// isProduction is false for a zero, which Solarman may send for a period without data.
func isProduction(energy *float64) bool { return energy != nil && *energy != 0 }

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
	state, err := fresh(w.plant.State(ctx))
	if err != nil {
		return noticeText{}, err
	}
	answer, err := w.energies.AskDays(ctx, month)
	if err != nil {
		return noticeText{}, err
	}
	figures := monthlyFigures{month: month, energy: domain.SumEnergy(answer.Points)}
	loc, measuredAt := plant.Location(), state.Value.MeasuredAt
	// DeriveStatus does not serve: in the morning, the inverter may not have started yet.
	lastDay := nextPeriod(domain.GranularityMonth, month).AddDays(-1)
	if _, end := plant.SolarWindow(lastDay); !measuredSince(state, end) {
		if measuredAt == nil || !isProduction(figures.energy) {
			return silentCollectorText(missingMonthlyTitle(month), measuredAt, loc), nil
		}
		figures.stoppedAt = measuredAt
		return monthlyText(figures, loc), nil
	}
	return w.describeWholeMonth(ctx, plant, figures, answer, isLastTry)
}

// describeWholeMonth reads the earlier years only when no day is missing, because without the
// whole month there is no comparison.
func (w *NoticeWriter) describeWholeMonth(
	ctx context.Context, plant domain.Plant, figures monthlyFigures, answer DaysAnswer, isLastTry bool,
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
		months, err := fresh(w.energies.Months(ctx, year))
		if err != nil {
			return nil, err
		}
		if plant.StartedAt == nil && domain.SumEnergy(months.Value) == nil {
			break // most likely, the plant did not exist yet
		}
		point := byStart(months.Value)[start]
		if point.EnergyKWh == nil && !point.Closed {
			return nil, leftOut(start)
		}
		if isProduction(point.EnergyKWh) {
			points = append(points, point)
		}
	}
	slices.Reverse(points)
	return points, nil
}

// missingDays counts the days without production. One that Solarman left out counts even if a
// value was stored before, because it may not be the whole day.
func missingDays(plant domain.Plant, answer DaysAnswer) int {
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

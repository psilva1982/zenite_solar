package usecase

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// averageDays is how many days before the one of the notice are in its average.
const averageDays = 30

// NoticeWriter reads the figures of a notice and puts them into words.
type NoticeWriter struct {
	connector *Connector
	plant     *PlantReader
	energies  *EnergyReader
	clock     Clock
}

func NewNoticeWriter(connector *Connector, plant *PlantReader, energies *EnergyReader, clock Clock) *NoticeWriter {
	return &NoticeWriter{connector: connector, plant: plant, energies: energies, clock: clock}
}

// Daily returns nil while something that may still come is missing. In the last try it writes
// what there is. The error is never a failure of Solarman, except domain.ErrSessionExpired.
func (w *NoticeWriter) Daily(ctx context.Context, day domain.Date, isLastTry bool) (*domain.Notice, error) {
	connection, err := w.connector.Current(ctx)
	if err != nil {
		return nil, fmt.Errorf("write the daily notice: %w", err)
	}
	loc := connection.Plant.Location()
	text, err := w.describeDay(ctx, day, loc, isLastTry)
	notice := domain.Notice{Kind: domain.NoticeDaily, Period: day, ExpiresAt: day.AddDays(1).Start(loc)}
	return finishNotice(notice, text, err, missingDailyTitle(), isLastTry)
}

func (w *NoticeWriter) describeDay(
	ctx context.Context, day domain.Date, loc *time.Location, isLastTry bool,
) (noticeText, error) {
	state, err := fresh(w.plant.State(ctx))
	if err != nil {
		return noticeText{}, err
	}
	if domain.DeriveStatus(w.clock(), state.Value) != domain.StatusNoData {
		return w.describeWholeDay(ctx, day, loc, isLastTry)
	}
	measuredAt := state.Value.MeasuredAt
	if !measuredSince(state, day.Start(loc)) {
		return silentCollectorText(missingDailyTitle(), measuredAt, loc), nil
	}
	days, err := w.askUntil(ctx, day)
	if err != nil {
		return noticeText{}, err
	}
	return dailyText(dailyFigures{energy: energyOf(days, day), stoppedAt: measuredAt}, loc), nil
}

// describeWholeDay reads the comparison first: while it fails, asking for the days again
// would only spend calls.
func (w *NoticeWriter) describeWholeDay(
	ctx context.Context, day domain.Date, loc *time.Location, isLastTry bool,
) (noticeText, error) {
	first := day.AddDays(-averageDays)
	compared, comparisonErr := w.daysOfEarlierMonths(ctx, first, day)
	if holdsNotice(comparisonErr, isLastTry) {
		return noticeText{}, comparisonErr
	}
	days, err := w.askUntil(ctx, day)
	if err != nil {
		return noticeText{}, err
	}
	figures := dailyFigures{energy: energyOf(days, day)}
	if comparisonErr == nil {
		compared = slices.DeleteFunc(append(compared, days...), func(p domain.EnergyPoint) bool {
			return p.Start.Before(first) || !p.Start.Before(day)
		})
		figures.average = domain.AverageEnergy(compared)
	}
	return dailyText(figures, loc), nil
}

// daysOfEarlierMonths returns the days of the months from the one of first to the one before
// the day. It fails when a month was not read, because an average never has only a part of them.
func (w *NoticeWriter) daysOfEarlierMonths(ctx context.Context, first, day domain.Date) ([]domain.EnergyPoint, error) {
	var days []domain.EnergyPoint
	current := domain.Date{Year: day.Year, Month: day.Month, Day: 1}
	for month := first; month.Before(current); month = nextPeriod(domain.GranularityMonth, month) {
		reading, err := fresh(w.energies.Days(ctx, month))
		if err != nil {
			return nil, err
		}
		canChange := slices.ContainsFunc(reading.Value, func(p domain.EnergyPoint) bool { return !p.Closed })
		if canChange && domain.SumEnergy(reading.Value) == nil {
			return nil, leftOut(month)
		}
		days = append(days, reading.Value...)
	}
	return days, nil
}

// askUntil returns the days of the month, up to the given one, that Solarman sends now. It
// fails without the last: what was stored earlier may not be the whole day.
func (w *NoticeWriter) askUntil(ctx context.Context, day domain.Date) ([]domain.EnergyPoint, error) {
	answer, err := w.energies.AskDays(ctx, day)
	if err != nil {
		return nil, err
	}
	days := slices.DeleteFunc(answer.Points, func(p domain.EnergyPoint) bool {
		return slices.Contains(answer.Omitted, p.Start)
	})
	if energyOf(days, day) == nil {
		return nil, leftOut(day)
	}
	return days, nil
}

// finishNotice puts the text in the notice. When the figures were not read, there is no notice
// yet, and the last try tells it.
func finishNotice(
	notice domain.Notice, text noticeText, err error, missingTitle string, isLastTry bool,
) (*domain.Notice, error) {
	if isUnread(err) {
		if !isLastTry {
			return nil, nil
		}
		text, err = unreadText(missingTitle), nil
	}
	if err != nil {
		return nil, fmt.Errorf("write the %s notice: %w", notice.Kind, err)
	}
	notice.Title, notice.Body = text.title, text.body
	return &notice, nil
}

// fresh turns an old reading into the failure that made it old, because a notice never shows
// old figures.
func fresh[T any](reading domain.Reading[T], err error) (domain.Reading[T], error) {
	if err == nil && reading.Freshness.Stale {
		err = staleError(reading.Freshness.StaleReason)
	}
	return reading, err
}

// isUnread tells a failure of Solarman, which may pass, from the ones that the caller must see.
func isUnread(err error) bool {
	_, ok := staleReason(err)
	return ok
}

// holdsNotice tells whether a failure to read the comparison stops the notice. The last try goes
// without a comparison that was not read.
func holdsNotice(err error, isLastTry bool) bool {
	return err != nil && (!isLastTry || !isUnread(err))
}

// leftOut is the failure of an answer that came without the period.
func leftOut(start domain.Date) error {
	return fmt.Errorf("%w: the answer has no energy for %s", domain.ErrSolarmanUnavailable, start)
}

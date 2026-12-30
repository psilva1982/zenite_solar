package domain

import (
	"fmt"
	"time"
)

// Date is a calendar day, without time or zone.
type Date struct {
	Year  int
	Month time.Month
	Day   int
}

func DateOf(t time.Time, loc *time.Location) Date {
	year, month, day := t.In(loc).Date()
	return Date{year, month, day}
}

// Start returns the first instant of the day in the zone.
func (d Date) Start(loc *time.Location) time.Time {
	return time.Date(d.Year, d.Month, d.Day, 0, 0, 0, 0, loc)
}

func (d Date) AddDays(n int) Date {
	return DateOf(time.Date(d.Year, d.Month, d.Day+n, 0, 0, 0, 0, time.UTC), time.UTC)
}

func (d Date) Before(o Date) bool {
	return d.Start(time.UTC).Before(o.Start(time.UTC))
}

func (d Date) String() string {
	return fmt.Sprintf("%04d-%02d-%02d", d.Year, d.Month, d.Day)
}

type Period string

const (
	PeriodDay   Period = "day"
	PeriodMonth Period = "month"
	PeriodYear  Period = "year"
	PeriodTotal Period = "total"
)

// ParsePeriodDate returns the first day of the period that raw names, or of the current
// period when raw is empty. The total period has no date of its own and accepts only "".
func ParsePeriodDate(p Period, raw string, today Date) (Date, error) {
	var layout string
	var current Date
	switch p {
	case PeriodDay:
		layout, current = time.DateOnly, today
	case PeriodMonth:
		layout, current = "2006-01", Date{today.Year, today.Month, 1}
	case PeriodYear:
		layout, current = "2006", Date{today.Year, time.January, 1}
	case PeriodTotal:
		if raw != "" {
			return Date{}, fmt.Errorf("%w: the total period has no date", ErrInvalidPeriod)
		}
		return Date{today.Year, time.January, 1}, nil
	default:
		return Date{}, fmt.Errorf("%w: unknown period", ErrInvalidPeriod)
	}
	if raw == "" {
		return current, nil
	}
	parsed, err := time.Parse(layout, raw)
	if err != nil {
		return Date{}, fmt.Errorf("%w: the date does not match the period", ErrInvalidPeriod)
	}
	date := DateOf(parsed, time.UTC)
	if today.Before(date) {
		return Date{}, fmt.Errorf("%w: the date is in the future", ErrInvalidPeriod)
	}
	return date, nil
}

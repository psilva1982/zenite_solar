package postgres

import (
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// The date columns have no zone, and pgx represents them as midnight UTC.
func toDate(t time.Time) domain.Date   { return domain.DateOf(t, time.UTC) }
func fromDate(d domain.Date) time.Time { return d.Start(time.UTC) }

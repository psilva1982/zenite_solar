package usecase

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	alertsSnapshot  = "alerts"
	alertsTTL       = 30 * time.Minute
	lockedAlertsTTL = 6 * time.Hour
)

type AlertsReport struct {
	Month    domain.Date
	Location *time.Location
	List     domain.Reading[domain.AlertList]
}

// GetAlerts reads the alerts of a month, the newest first.
type GetAlerts struct {
	connector *Connector
	gateway   SolarmanGateway
	plant     *PlantReader
	snapshots SnapshotStore
	refresher *Refresher
	clock     Clock
}

func NewGetAlerts(
	connector *Connector, gateway SolarmanGateway, plant *PlantReader, snapshots SnapshotStore,
	refresher *Refresher, clock Clock,
) *GetAlerts {
	return &GetAlerts{
		connector: connector, gateway: gateway, plant: plant, snapshots: snapshots, refresher: refresher, clock: clock,
	}
}

// storedAlerts is final when the month is over and every alert has ended.
type storedAlerts struct {
	List  domain.AlertList
	Final bool
}

func (u *GetAlerts) Execute(ctx context.Context, rawMonth string) (AlertsReport, error) {
	connection, err := u.connector.Current(ctx)
	if err != nil {
		return AlertsReport{}, err
	}
	loc := connection.Plant.Location()
	today := domain.DateOf(u.clock(), loc)
	month, err := domain.ParsePeriodDate(domain.PeriodMonth, rawMonth, today)
	if err != nil {
		return AlertsReport{}, err
	}
	next := nextPeriod(domain.GranularityMonth, month)
	if beforeInstallation(connection.Plant, next.AddDays(-1)) {
		return alertsReport(month, loc, domain.Reading[storedAlerts]{
			Value:     storedAlerts{List: domain.AlertList{Available: true}},
			Freshness: domain.Freshness{FetchedAt: u.clock()},
		}), nil
	}

	period := month.String()[:len("2006-01")]
	read := func(ctx context.Context) (*domain.Reading[storedAlerts], error) {
		return readSnapshot[storedAlerts](ctx, u.snapshots, alertsSnapshot, period)
	}
	stored, err := read(ctx)
	if err != nil {
		return AlertsReport{}, err
	}
	if stored != nil && stored.Value.Final {
		return alertsReport(month, loc, *stored), nil
	}
	state, err := u.plant.State(ctx)
	if err != nil {
		return AlertsReport{}, err
	}

	now := u.clock()
	from, to := month, next.AddDays(-1)
	if today.Before(next) {
		// Alerts from the previous month may still be active.
		previous := month.AddDays(-1)
		from, to = domain.Date{Year: previous.Year, Month: previous.Month, Day: 1}, today
	}
	reading, err := Load(ctx, u.refresher, LoadSpec[storedAlerts]{
		Key:  alertsSnapshot + ":" + period,
		Read: read,
		Due: func(stored domain.Reading[storedAlerts]) bool {
			return !stored.Value.Final && alertsDue(now, loc, stored, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[storedAlerts], error) {
			alerts, err := u.gateway.Alerts(ctx, connection.Token, connection.Plant, from, to)
			if errors.Is(err, domain.ErrCapabilityLocked) {
				return domain.Reading[storedAlerts]{}, nil
			}
			if err != nil {
				return domain.Reading[storedAlerts]{}, err
			}
			alerts = alertsOfMonth(alerts, month, today, loc)
			active := slices.ContainsFunc(alerts, func(a domain.Alert) bool { return a.EndedAt == nil })
			return domain.Reading[storedAlerts]{Value: storedAlerts{
				List:  domain.AlertList{Available: true, Alerts: alerts},
				Final: !active && measuredSince(state, next.Start(loc)),
			}}, nil
		},
		Write: func(ctx context.Context, r domain.Reading[storedAlerts]) error {
			return u.snapshots.Save(ctx, alertsSnapshot, period, r.Value, r.Freshness)
		},
	})
	if err != nil {
		return AlertsReport{}, err
	}
	if reading.Value.List.Available && !reading.Value.Final {
		reading.Freshness = inheritStale(now, alertsTTL, reading.Freshness, state)
	}
	return alertsReport(month, loc, reading), nil
}

// alertsDue does not wait for a measurement during the day: the alert about an offline
// collector appears precisely when there are none.
func alertsDue(
	now time.Time, loc *time.Location, stored domain.Reading[storedAlerts], state domain.Reading[domain.PlantState],
) bool {
	age := now.Sub(stored.Freshness.FetchedAt)
	switch {
	case !stored.Value.List.Available:
		return age >= lockedAlertsTTL
	case isNight(now, loc):
		return dueAfterMeasurement(now, alertsTTL, stored.Freshness, state)
	default:
		return age >= alertsTTL
	}
}

// alertsOfMonth keeps the alerts that started in the month and, in the current month, the
// older ones that are still active.
func alertsOfMonth(alerts []domain.Alert, month, today domain.Date, loc *time.Location) []domain.Alert {
	isCurrent := month.Year == today.Year && month.Month == today.Month
	kept := slices.DeleteFunc(slices.Clone(alerts), func(a domain.Alert) bool {
		started := domain.DateOf(a.StartedAt, loc)
		inMonth := started.Year == month.Year && started.Month == month.Month
		return !inMonth && (!isCurrent || a.EndedAt != nil)
	})
	slices.SortStableFunc(kept, func(a, b domain.Alert) int { return b.StartedAt.Compare(a.StartedAt) })
	return kept
}

func alertsReport(month domain.Date, loc *time.Location, reading domain.Reading[storedAlerts]) AlertsReport {
	return AlertsReport{
		Month:    month,
		Location: loc,
		List:     domain.Reading[domain.AlertList]{Value: reading.Value.List, Freshness: reading.Freshness},
	}
}

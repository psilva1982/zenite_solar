package usecase

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// yearsWithoutStartDate is how far back to look when Solarman does not tell when the plant started.
const yearsWithoutStartDate = 10

// EnergyReader reads the energy per day, month and year. The open month is the sum of its
// days and the open year the sum of its months, so they agree with each other and do not
// need calls of their own.
type EnergyReader struct {
	connector *Connector
	gateway   SolarmanGateway
	energies  EnergyStore
	plant     *PlantReader
	refresher *Refresher
	clock     Clock
}

type energyReading = domain.Reading[[]domain.EnergyPoint]

func NewEnergyReader(
	connector *Connector, gateway SolarmanGateway, energies EnergyStore, plant *PlantReader,
	refresher *Refresher, clock Clock,
) *EnergyReader {
	return &EnergyReader{
		connector: connector, gateway: gateway, energies: energies, plant: plant, refresher: refresher, clock: clock,
	}
}

// Day returns the energy of a single day, or nil when it is not known.
func (e *EnergyReader) Day(ctx context.Context, day domain.Date) (*float64, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil || beforeInstallation(connection.Plant, day) {
		return nil, err
	}
	days, err := e.Days(ctx, day)
	if err != nil {
		return nil, err
	}
	return energyOf(days.Value, day), nil
}

// Days returns every day of the month, up to today.
func (e *EnergyReader) Days(ctx context.Context, month domain.Date) (energyReading, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return energyReading{}, err
	}
	first := domain.Date{Year: month.Year, Month: month.Month, Day: 1}
	last := nextPeriod(domain.GranularityMonth, first).AddDays(-1)
	if today := e.today(connection); today.Before(last) {
		last = today
	}
	return e.periods(ctx, connection, domain.GranularityDay, first, last)
}

// Months returns every month of the year, up to the current one.
func (e *EnergyReader) Months(ctx context.Context, year int) (energyReading, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return energyReading{}, err
	}
	today := e.today(connection)
	january := domain.Date{Year: year, Month: time.January, Day: 1}
	if year != today.Year {
		december := domain.Date{Year: year, Month: time.December, Day: 1}
		return e.periods(ctx, connection, domain.GranularityMonth, january, december)
	}
	current := domain.Date{Year: year, Month: today.Month, Day: 1}
	days, err := e.Days(ctx, current)
	if err != nil {
		return energyReading{}, err
	}
	if current == january {
		return withOpenPeriod(energyReading{}, current, days), nil
	}
	previous := domain.Date{Year: year, Month: current.Month - 1, Day: 1}
	past, err := e.periods(ctx, connection, domain.GranularityMonth, january, previous)
	if err != nil {
		return energyReading{}, err
	}
	return withOpenPeriod(past, current, days), nil
}

// Years returns every year since the installation, up to the current one.
func (e *EnergyReader) Years(ctx context.Context) (energyReading, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return energyReading{}, err
	}
	current := domain.Date{Year: e.today(connection).Year, Month: time.January, Day: 1}
	months, err := e.Months(ctx, current.Year)
	if err != nil {
		return energyReading{}, err
	}
	first := domain.Date{Year: current.Year - yearsWithoutStartDate, Month: time.January, Day: 1}
	startedAt := connection.Plant.StartedAt
	if startedAt != nil {
		first.Year = domain.DateOf(*startedAt, connection.Plant.Location()).Year
	}
	if !first.Before(current) {
		return withOpenPeriod(energyReading{}, current, months), nil
	}
	previous := domain.Date{Year: current.Year - 1, Month: time.January, Day: 1}
	past, err := e.periods(ctx, connection, domain.GranularityYear, first, previous)
	if err != nil {
		return energyReading{}, err
	}
	if startedAt == nil {
		withData := slices.IndexFunc(past.Value, func(p domain.EnergyPoint) bool { return p.EnergyKWh != nil })
		if withData < 0 {
			withData = len(past.Value)
		}
		past.Value = past.Value[withData:]
	}
	return withOpenPeriod(past, current, months), nil
}

func (e *EnergyReader) today(connection Connection) domain.Date {
	return domain.DateOf(e.clock(), connection.Plant.Location())
}

// withOpenPeriod appends the sum of the parts of the current period. The result is as old
// as the oldest value that can still change.
func withOpenPeriod(past energyReading, current domain.Date, parts energyReading) energyReading {
	freshness := parts.Freshness
	canChange := slices.ContainsFunc(past.Value, func(p domain.EnergyPoint) bool { return !p.Closed })
	if canChange && past.Freshness.FetchedAt.Before(freshness.FetchedAt) {
		freshness.FetchedAt = past.Freshness.FetchedAt
	}
	if past.Freshness.Stale {
		freshness.Stale = true
		freshness.StaleReason = past.Freshness.StaleReason
	}
	open := domain.EnergyPoint{Start: current, EnergyKWh: domain.SumEnergy(parts.Value)}
	return energyReading{Value: append(slices.Clone(past.Value), open), Freshness: freshness}
}

// periods returns every period that starts between first and last. The ones before the
// installation are empty and are not fetched.
func (e *EnergyReader) periods(
	ctx context.Context, connection Connection, g domain.Granularity, first, last domain.Date,
) (energyReading, error) {
	var empty []domain.EnergyPoint
	for !last.Before(first) && beforeInstallation(connection.Plant, nextPeriod(g, first).AddDays(-1)) {
		empty = append(empty, domain.EnergyPoint{Start: first, Closed: true})
		first = nextPeriod(g, first)
	}
	if last.Before(first) {
		return energyReading{Value: empty, Freshness: domain.Freshness{FetchedAt: e.clock()}}, nil
	}
	window, err := e.window(ctx, connection, g, first, last)
	if err != nil {
		return energyReading{}, err
	}
	return energyReading{Value: append(empty, window.Value.points...), Freshness: window.Freshness}, nil
}

// energyWindow has one point per period, without gaps.
type energyWindow struct {
	points  []domain.EnergyPoint
	open    int  // index of the first point that can still change
	missing bool // some point was never fetched
}

func (w energyWindow) closed() bool { return w.open == len(w.points) }

func (e *EnergyReader) window(
	ctx context.Context, connection Connection, g domain.Granularity, first, last domain.Date,
) (domain.Reading[energyWindow], error) {
	stored, err := e.storedWindow(ctx, g, first, last)
	if err != nil {
		return domain.Reading[energyWindow]{}, err
	}
	if stored != nil && stored.Value.closed() {
		return *stored, nil
	}
	state, err := e.plant.State(ctx)
	if err != nil {
		return domain.Reading[energyWindow]{}, err
	}

	now := e.clock()
	var known, fetched []domain.EnergyPoint
	reading, err := Load(ctx, e.refresher, LoadSpec[energyWindow]{
		Key: fmt.Sprintf("energy:%s:%s", g, first),
		Read: func(ctx context.Context) (*domain.Reading[energyWindow], error) {
			stored, err := e.storedWindow(ctx, g, first, last)
			if stored != nil {
				known = stored.Value.points[:stored.Value.open]
			}
			return stored, err
		},
		Due: func(stored domain.Reading[energyWindow]) bool {
			return stored.Value.missing ||
				!stored.Value.closed() && dueAfterMeasurement(now, historyTTL, stored.Freshness, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[energyWindow], error) {
			from := first
			if len(known) > 0 {
				from = nextPeriod(g, known[len(known)-1].Start)
			}
			answer, err := e.gateway.Energy(ctx, connection.Token, connection.Plant, g, from, last)
			if err != nil {
				return domain.Reading[energyWindow]{}, err
			}
			fetched = completePoints(g, from, last, answer, func(end domain.Date) bool {
				return measuredSince(state, end.Start(connection.Plant.Location()))
			})
			return domain.Reading[energyWindow]{Value: newEnergyWindow(append(slices.Clone(known), fetched...))}, nil
		},
		Write: func(ctx context.Context, r domain.Reading[energyWindow]) error {
			return e.energies.Upsert(ctx, g, fetched, r.Freshness.FetchedAt)
		},
	})
	if err != nil {
		return domain.Reading[energyWindow]{}, err
	}
	if !reading.Value.closed() {
		reading.Freshness = inheritStale(now, historyTTL, reading.Freshness, state)
	}
	return reading, nil
}

// storedWindow returns nil when nothing of the window was fetched yet. Its freshness is
// the one of the oldest point that can still change or, without any, of the newest point.
func (e *EnergyReader) storedWindow(
	ctx context.Context, g domain.Granularity, first, last domain.Date,
) (*domain.Reading[energyWindow], error) {
	rows, err := e.energies.List(ctx, g, first, last)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	points := make([]domain.EnergyPoint, len(rows))
	var newest, oldestOpen time.Time
	for i, row := range rows {
		points[i] = row.Point
		if row.FetchedAt.After(newest) {
			newest = row.FetchedAt
		}
		if !row.Point.Closed && (oldestOpen.IsZero() || row.FetchedAt.Before(oldestOpen)) {
			oldestOpen = row.FetchedAt
		}
	}
	fetchedAt := newest
	if !oldestOpen.IsZero() {
		fetchedAt = oldestOpen
	}
	window := newEnergyWindow(completePoints(g, first, last, points, nil))
	window.missing = len(rows) < len(window.points)
	return &domain.Reading[energyWindow]{Value: window, Freshness: domain.Freshness{FetchedAt: fetchedAt}}, nil
}

func newEnergyWindow(points []domain.EnergyPoint) energyWindow {
	open := slices.IndexFunc(points, func(p domain.EnergyPoint) bool { return !p.Closed })
	if open < 0 {
		open = len(points)
	}
	return energyWindow{points: points, open: open}
}

// completePoints returns one point per period, empty when known does not have it. When
// closed is given, it decides whether the period that ends before the date is closed.
func completePoints(
	g domain.Granularity, first, last domain.Date, known []domain.EnergyPoint, closed func(end domain.Date) bool,
) []domain.EnergyPoint {
	byStart := make(map[domain.Date]domain.EnergyPoint, len(known))
	for _, point := range known {
		byStart[point.Start] = point
	}
	var points []domain.EnergyPoint
	for start := first; !last.Before(start); start = nextPeriod(g, start) {
		point := byStart[start]
		point.Start = start
		if closed != nil {
			point.Closed = closed(nextPeriod(g, start))
		}
		points = append(points, point)
	}
	return points
}

func nextPeriod(g domain.Granularity, start domain.Date) domain.Date {
	switch g {
	case domain.GranularityMonth:
		return domain.DateOf(time.Date(start.Year, start.Month+1, 1, 0, 0, 0, 0, time.UTC), time.UTC)
	case domain.GranularityYear:
		return domain.Date{Year: start.Year + 1, Month: time.January, Day: 1}
	default:
		return start.AddDays(1)
	}
}

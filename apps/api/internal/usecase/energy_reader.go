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
func (e *EnergyReader) Day(ctx context.Context, day domain.Date) (domain.Reading[*float64], error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return domain.Reading[*float64]{}, err
	}
	if beforeInstallation(connection.Plant, day) {
		return domain.Reading[*float64]{Freshness: domain.Freshness{FetchedAt: e.clock()}}, nil
	}
	days, err := e.Days(ctx, day)
	return domain.Reading[*float64]{Value: energyOf(days.Value, day), Freshness: days.Freshness}, err
}

// Days returns every day of the month, up to today.
func (e *EnergyReader) Days(ctx context.Context, month domain.Date) (energyReading, error) {
	connection, err := e.connector.Current(ctx)
	if err != nil {
		return energyReading{}, err
	}
	first, last := e.daysOfMonth(connection, month)
	return e.periods(ctx, connection, domain.GranularityDay, first, last)
}

// daysOfMonth returns the first day of the month and its last one, or today in the current month.
func (e *EnergyReader) daysOfMonth(connection Connection, month domain.Date) (first, last domain.Date) {
	first = domain.Date{Year: month.Year, Month: month.Month, Day: 1}
	last = nextPeriod(domain.GranularityMonth, first).AddDays(-1)
	if today := e.today(connection); today.Before(last) {
		last = today
	}
	return first, last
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
	if current == january {
		return withOpenPeriod(energyReading{}, current, days), err
	}
	if days, err = orStale(days, err); err != nil {
		return energyReading{}, err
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
	months, monthsErr := e.Months(ctx, current.Year)
	first := domain.Date{Year: current.Year - yearsWithoutStartDate, Month: time.January, Day: 1}
	startedAt := connection.Plant.StartedAt
	if startedAt != nil {
		first.Year = domain.DateOf(*startedAt, connection.Plant.Location()).Year
	}
	if !first.Before(current) {
		return withOpenPeriod(energyReading{}, current, months), monthsErr
	}
	if months, err = orStale(months, monthsErr); err != nil {
		return energyReading{}, err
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
// as the oldest value that can still change, not counting parts that were never fetched.
func withOpenPeriod(past energyReading, current domain.Date, parts energyReading) energyReading {
	freshness := parts.Freshness
	canChange := slices.ContainsFunc(past.Value, func(p domain.EnergyPoint) bool { return !p.Closed })
	if freshness.FetchedAt.IsZero() || canChange && past.Freshness.FetchedAt.Before(freshness.FetchedAt) {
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
	empty, first := emptyBeforeInstallation(connection.Plant, g, first, last)
	if last.Before(first) {
		return energyReading{Value: empty, Freshness: domain.Freshness{FetchedAt: e.clock()}}, nil
	}
	window, err := e.window(ctx, connection, g, first, last)
	if err != nil {
		return energyReading{}, err
	}
	return energyReading{Value: append(empty, window.Value.points...), Freshness: window.Freshness}, nil
}

// emptyBeforeInstallation returns the periods that ended before the installation, and the
// start of the first one that did not.
func emptyBeforeInstallation(
	plant domain.Plant, g domain.Granularity, first, last domain.Date,
) ([]domain.EnergyPoint, domain.Date) {
	var empty []domain.EnergyPoint
	for !last.Before(first) && beforeInstallation(plant, nextPeriod(g, first).AddDays(-1)) {
		empty = append(empty, domain.EnergyPoint{Start: first, Closed: true})
		first = nextPeriod(g, first)
	}
	return empty, first
}

// energyWindow has one point per period, without gaps.
type energyWindow struct {
	points []domain.EnergyPoint
	open   int                          // index of the first point that can still change
	stored map[domain.Date]StoredEnergy // the points that were already fetched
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
	end := nextPeriod(g, last).Start(connection.Plant.Location())
	var before energyWindow // what was stored before the fetch
	var fetched []domain.EnergyPoint
	reading, err := Load(ctx, e.refresher, LoadSpec[energyWindow]{
		Key: fmt.Sprintf("energy:%s:%s", g, first),
		Read: func(ctx context.Context) (*domain.Reading[energyWindow], error) {
			stored, err := e.storedWindow(ctx, g, first, last)
			if stored != nil {
				before = stored.Value
			}
			return stored, err
		},
		Due: func(stored domain.Reading[energyWindow]) bool {
			neverFetched := len(stored.Value.stored) < len(stored.Value.points)
			ttl := ttlOfPeriod(end, stored.Freshness.FetchedAt)
			return neverFetched || !stored.Value.closed() && dueAfterMeasurement(now, ttl, stored.Freshness, state)
		},
		Fetch: func(ctx context.Context) (domain.Reading[energyWindow], error) {
			answer, err := e.fetchOpen(ctx, connection, g, first, last, before, state)
			if err != nil {
				return domain.Reading[energyWindow]{}, err
			}
			fetched = answer.fetched
			return domain.Reading[energyWindow]{Value: newEnergyWindow(answer.points)}, nil
		},
		Write: func(ctx context.Context, r domain.Reading[energyWindow]) error {
			return e.energies.Upsert(ctx, g, fetched, r.Freshness.FetchedAt)
		},
	})
	if err != nil {
		return domain.Reading[energyWindow]{}, err
	}
	if !reading.Value.closed() {
		reading.Freshness = inheritStale(now, ttlOfPeriod(end, reading.Freshness.FetchedAt), reading.Freshness, state)
	}
	return reading, nil
}

type openAnswer struct {
	points   []domain.EnergyPoint               // the whole window
	fetched  []domain.EnergyPoint               // the ones that were asked for, to be stored
	answered map[domain.Date]domain.EnergyPoint // what Solarman sent
}

// fetchOpen asks Solarman for the periods from the first open one on and settles which of
// them can still change. before is the stored window, empty when nothing was fetched yet.
func (e *EnergyReader) fetchOpen(
	ctx context.Context, connection Connection, g domain.Granularity, first, last domain.Date,
	before energyWindow, state domain.Reading[domain.PlantState],
) (openAnswer, error) {
	known := before.points[:before.open]
	from := first
	if len(known) > 0 {
		from = nextPeriod(g, known[len(known)-1].Start)
	}
	now := e.clock()
	answer, err := e.gateway.Energy(ctx, connection.Token, connection.Plant, g, from, last)
	if err != nil {
		return openAnswer{}, err
	}
	answered := byStart(answer)
	fetched := completePoints(g, from, last, answered)
	for i := range fetched {
		end := nextPeriod(g, fetched[i].Start).Start(connection.Plant.Location())
		settle(&fetched[i], before.stored[fetched[i].Start], state, end, now)
	}
	return openAnswer{points: append(slices.Clone(known), fetched...), fetched: fetched, answered: answered}, nil
}

// settle decides whether a point that was just fetched can still change. When Solarman
// answers without the period, the stored value stays. stored is empty when the period was
// never fetched.
func settle(
	point *domain.EnergyPoint, stored StoredEnergy, state domain.Reading[domain.PlantState], end, now time.Time,
) {
	if point.EnergyKWh != nil {
		point.Closed = measuredSince(state, end)
		return
	}
	point.EnergyKWh = stored.Point.EnergyKWh
	point.Closed = stored.Point.Closed || gapIsFinal(state, end, stored.FetchedAt, now)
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
	stored := make(map[domain.Date]StoredEnergy, len(rows))
	var newest, oldestOpen time.Time
	for i, row := range rows {
		points[i] = row.Point
		stored[row.Point.Start] = row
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
	window := newEnergyWindow(completePoints(g, first, last, byStart(points)))
	window.stored = stored
	return &domain.Reading[energyWindow]{Value: window, Freshness: domain.Freshness{FetchedAt: fetchedAt}}, nil
}

func newEnergyWindow(points []domain.EnergyPoint) energyWindow {
	open := slices.IndexFunc(points, func(p domain.EnergyPoint) bool { return !p.Closed })
	if open < 0 {
		open = len(points)
	}
	return energyWindow{points: points, open: open}
}

func byStart(points []domain.EnergyPoint) map[domain.Date]domain.EnergyPoint {
	indexed := make(map[domain.Date]domain.EnergyPoint, len(points))
	for _, point := range points {
		indexed[point.Start] = point
	}
	return indexed
}

// completePoints returns one point per period, empty when known does not have it.
func completePoints(
	g domain.Granularity, first, last domain.Date, known map[domain.Date]domain.EnergyPoint,
) []domain.EnergyPoint {
	var points []domain.EnergyPoint
	for start := first; !last.Before(start); start = nextPeriod(g, start) {
		point := known[start]
		point.Start = start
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

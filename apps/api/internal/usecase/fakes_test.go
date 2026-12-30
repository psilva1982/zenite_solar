package usecase

import (
	"bytes"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func ptr[T any](value T) *T { return &value }

var saoPaulo = domain.Plant{Timezone: "America/Sao_Paulo"}.Location()

// at is an instant of December 2026 in the zone of the plant.
func at(day, hour, minute int) time.Time {
	return time.Date(2026, time.December, day, hour, minute, 0, 0, saoPaulo)
}

func date(year int, month time.Month, day int) domain.Date {
	return domain.Date{Year: year, Month: month, Day: day}
}

type fakeClock struct{ now time.Time }

func (c *fakeClock) Now() time.Time          { return c.now }
func (c *fakeClock) advance(d time.Duration) { c.now = c.now.Add(d) }

type memoryAccounts struct {
	email string
	token domain.SolarmanToken
	found bool
}

func (m *memoryAccounts) Get(context.Context) (string, domain.SolarmanToken, bool, error) {
	return m.email, m.token, m.found, nil
}

func (m *memoryAccounts) Save(_ context.Context, email string, token domain.SolarmanToken) error {
	m.email, m.token, m.found = email, token, true
	return nil
}

type memorySettings struct{ settings domain.Settings }

func (m *memorySettings) Get(context.Context) (domain.Settings, error) { return m.settings, nil }

func (m *memorySettings) Save(_ context.Context, s domain.Settings) error {
	m.settings = s
	return nil
}

type memoryPlants struct {
	plant   domain.Plant
	devices []domain.Device
	found   bool
}

func (m *memoryPlants) Get(context.Context) (domain.Plant, []domain.Device, bool, error) {
	return m.plant, m.devices, m.found, nil
}

func (m *memoryPlants) Save(_ context.Context, plant domain.Plant, devices []domain.Device) error {
	m.plant, m.devices, m.found = plant, devices, true
	return nil
}

type energyKey struct {
	granularity domain.Granularity
	start       domain.Date
}

type memoryEnergy struct {
	mu   sync.Mutex
	rows map[energyKey]StoredEnergy
}

func (m *memoryEnergy) List(_ context.Context, g domain.Granularity, from, to domain.Date) ([]StoredEnergy, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var list []StoredEnergy
	for day := from; !to.Before(day); day = day.AddDays(1) {
		if row, ok := m.rows[energyKey{g, day}]; ok {
			list = append(list, row)
		}
	}
	return list, nil
}

func (m *memoryEnergy) Upsert(_ context.Context, g domain.Granularity, points []domain.EnergyPoint, fetchedAt time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, point := range points {
		m.rows[energyKey{g, point.Start}] = StoredEnergy{Point: point, FetchedAt: fetchedAt}
	}
	return nil
}

type memoryCurves struct {
	mu   sync.Mutex
	rows map[domain.Date]domain.Reading[domain.DayCurve]
}

func (m *memoryCurves) Get(_ context.Context, day domain.Date) (*domain.Reading[domain.DayCurve], error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if row, ok := m.rows[day]; ok {
		return &row, nil
	}
	return nil, nil
}

func (m *memoryCurves) Save(_ context.Context, r domain.Reading[domain.DayCurve]) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rows[r.Value.Day] = r
	return nil
}

type storedSnapshot struct {
	payload   []byte
	freshness domain.Freshness
}

// memorySnapshots encodes the values, so that the tests notice what JSON would lose.
type memorySnapshots struct {
	mu   sync.Mutex
	rows map[string]storedSnapshot
}

func (m *memorySnapshots) Get(_ context.Context, kind, period string, into any) (*domain.Freshness, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	row, ok := m.rows[kind+"/"+period]
	if !ok {
		return nil, nil
	}
	return &row.freshness, json.Unmarshal(row.payload, into)
}

func (m *memorySnapshots) Save(_ context.Context, kind, period string, value any, f domain.Freshness) error {
	payload, err := json.Marshal(value)
	if err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rows[kind+"/"+period] = storedSnapshot{payload, domain.Freshness{MeasuredAt: f.MeasuredAt, FetchedAt: f.FetchedAt}}
	return nil
}

// fakeGateway answers with its fields and records the calls that would reach Solarman.
type fakeGateway struct {
	mu       sync.Mutex
	calls    []string
	err      error
	token    domain.SolarmanToken
	states   []domain.PlantState
	devices  []domain.Device
	samples  map[domain.Date][]domain.PowerSample
	energy   map[energyKey]float64
	empty    []domain.Date // days or months that come without energy
	inverter domain.InverterReading
	alerts   []domain.Alert
	alertErr error

	failing      map[string]error // by the beginning of the call: "day", "day 2026-11"
	refusedToken string           // ListPlants answers refusal to this token
	refusal      error
	during       map[string]func() // what happens while a call waits, by the beginning of the call
}

func (g *fakeGateway) record(format string, args ...any) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	call := fmt.Sprintf(format, args...)
	g.calls = append(g.calls, call)
	for beginning, happen := range g.during {
		if strings.HasPrefix(call, beginning) {
			happen()
		}
	}
	for beginning, err := range g.failing {
		if strings.HasPrefix(call, beginning) {
			return err
		}
	}
	return g.err
}

func (g *fakeGateway) takeCalls() []string {
	g.mu.Lock()
	defer g.mu.Unlock()
	calls := g.calls
	g.calls = nil
	return calls
}

func (g *fakeGateway) Login(_ context.Context, email, _ string) (domain.SolarmanToken, error) {
	return g.token, g.record("login %s", email)
}

func (g *fakeGateway) ListPlants(_ context.Context, token string) ([]domain.PlantState, error) {
	if err := g.record("state"); err != nil {
		return nil, err
	}
	if g.refusedToken != "" && token == g.refusedToken {
		return nil, g.refusal
	}
	return g.states, nil
}

func (g *fakeGateway) ListDevices(_ context.Context, _ string, plantID int64) ([]domain.Device, error) {
	return g.devices, g.record("devices %d", plantID)
}

func (g *fakeGateway) PowerSamples(_ context.Context, _ string, _ domain.Plant, day domain.Date) ([]domain.PowerSample, error) {
	return g.samples[day], g.record("curve %s", day)
}

func (g *fakeGateway) Energy(
	_ context.Context, _ string, _ domain.Plant, granularity domain.Granularity, from, to domain.Date,
) ([]domain.EnergyPoint, error) {
	var points []domain.EnergyPoint
	for day := from; !to.Before(day); day = day.AddDays(1) {
		if value, ok := g.energy[energyKey{granularity, day}]; ok {
			points = append(points, domain.EnergyPoint{Start: day, EnergyKWh: &value})
		} else if slices.Contains(g.empty, day) {
			points = append(points, domain.EnergyPoint{Start: day})
		}
	}
	return points, g.record("%s %s to %s", granularity, from, to)
}

func (g *fakeGateway) Inverter(_ context.Context, _, serial string) (domain.InverterReading, *time.Time, error) {
	return g.inverter, g.states[0].MeasuredAt, g.record("inverter %s", serial)
}

func (g *fakeGateway) Alerts(_ context.Context, _ string, _ domain.Plant, from, to domain.Date) ([]domain.Alert, error) {
	if err := g.record("alerts %s to %s", from, to); err != nil {
		return nil, err
	}
	return g.alerts, g.alertErr
}

// world is a logged-in installation of the API with everything in memory.
type world struct {
	clock     *fakeClock
	gateway   *fakeGateway
	accounts  *memoryAccounts
	settings  *memorySettings
	plants    *memoryPlants
	energies  *memoryEnergy
	curves    *memoryCurves
	snapshots *memorySnapshots
	sessions  *memorySessions
	phones    *memoryDevices
	notices   *memoryNotices
	sender    *fakeSender
	log       bytes.Buffer // of the notifier

	refresher      *Refresher
	connector      *Connector
	plantReader    *PlantReader
	curveReader    *CurveReader
	energyReader   *EnergyReader
	inverterReader *InverterReader
	noticeWriter   *NoticeWriter
}

func newWorld(t *testing.T, now time.Time) *world {
	t.Helper()
	plant := domain.Plant{
		SolarmanID: 895, Name: "Casa", CapacityKWp: ptr(5.5), Timezone: "America/Sao_Paulo",
		StartedAt: ptr(time.Date(2024, time.March, 10, 9, 0, 0, 0, saoPaulo)),
	}
	w := &world{
		clock:     &fakeClock{now: now},
		accounts:  &memoryAccounts{email: "me@example.com", token: domain.SolarmanToken{AccessToken: "abc", ExpiresAt: at(31, 0, 0).AddDate(1, 0, 0)}, found: true},
		settings:  &memorySettings{domain.Settings{TariffPerKWh: 0.95, RefreshInterval: 5 * time.Minute}},
		plants:    &memoryPlants{plant: plant, devices: []domain.Device{{SolarmanID: 1, SerialNumber: "COL", Type: domain.DeviceCollector}, {SolarmanID: 2, SerialNumber: "INV", Type: domain.DeviceInverter}}, found: true},
		energies:  &memoryEnergy{rows: map[energyKey]StoredEnergy{}},
		curves:    &memoryCurves{rows: map[domain.Date]domain.Reading[domain.DayCurve]{}},
		snapshots: &memorySnapshots{rows: map[string]storedSnapshot{}},
		sessions:  &memorySessions{rows: map[string]time.Time{}},
		notices:   &memoryNotices{},
		gateway: &fakeGateway{
			samples: map[domain.Date][]domain.PowerSample{},
			energy:  map[energyKey]float64{},
		},
	}
	w.phones = &memoryDevices{sessions: w.sessions}
	w.sender = &fakeSender{clock: w.clock, outcomes: map[string]PushOutcome{}, receipts: map[string]PushOutcome{}}
	w.gateway.states = []domain.PlantState{{Plant: plant, PowerKW: ptr(3.2), Collector: domain.DeviceOnline, MeasuredAt: ptr(now.Add(-2 * time.Minute))}}
	w.refresher = NewRefresher(w.clock.Now, slog.New(slog.DiscardHandler))
	w.connector = NewConnector(w.accounts, w.plants, w.clock.Now)
	w.plantReader = NewPlantReader(w.connector, w.gateway, w.settings, w.snapshots, w.refresher, w.clock.Now)
	w.curveReader = NewCurveReader(w.connector, w.gateway, w.curves, w.plantReader, w.refresher, w.clock.Now)
	w.energyReader = NewEnergyReader(w.connector, w.gateway, w.energies, w.plantReader, w.refresher, w.clock.Now)
	w.inverterReader = NewInverterReader(w.connector, w.gateway, w.plantReader, w.settings, w.snapshots, w.refresher, w.clock.Now)
	w.noticeWriter = NewNoticeWriter(w.connector, w.plantReader, w.energyReader, w.clock.Now)
	return w
}

// notifier starts the routine again, without what it had in memory.
func (w *world) notifier() *Notifier {
	return NewNotifier(NotifierDeps{
		Plants: w.plants, Sessions: w.sessions, Devices: w.phones, Notices: w.notices, Sender: w.sender,
		Writer: w.noticeWriter, Clock: w.clock.Now, Logger: slog.New(slog.NewTextHandler(&w.log, nil)),
	})
}

func (w *world) measuredAt(t time.Time) { w.gateway.states[0].MeasuredAt = &t }

// generate makes Solarman answer with the same energy for every day from the first to the last.
func (w *world) generate(from, to domain.Date, kwh float64) {
	for day := from; !to.Before(day); day = day.AddDays(1) {
		w.gateway.energy[energyKey{domain.GranularityDay, day}] = kwh
	}
}

// forget makes Solarman answer without the days.
func (w *world) forget(days ...domain.Date) {
	for _, day := range days {
		delete(w.gateway.energy, energyKey{domain.GranularityDay, day})
	}
}

// storeEnergy saves 1 kWh for each period.
func (w *world) storeEnergy(t *testing.T, g domain.Granularity, closed bool, fetchedAt time.Time, starts ...domain.Date) {
	t.Helper()
	points := make([]domain.EnergyPoint, len(starts))
	for i, start := range starts {
		points[i] = domain.EnergyPoint{Start: start, EnergyKWh: ptr(1.0), Closed: closed}
	}
	require.NoError(t, w.energies.Upsert(t.Context(), g, points, fetchedAt))
}

func daysOf(month time.Month, from, to int) []domain.Date {
	var days []domain.Date
	for day := from; day <= to; day++ {
		days = append(days, date(2026, month, day))
	}
	return days
}

// memorySessions maps the hash of the token to its expiration.
type memorySessions struct{ rows map[string]time.Time }

func (m *memorySessions) Create(_ context.Context, hash []byte, _, expiresAt time.Time) error {
	m.rows[string(hash)] = expiresAt
	return nil
}

func (m *memorySessions) Find(_ context.Context, hash []byte) (time.Time, bool, error) {
	expiresAt, found := m.rows[string(hash)]
	return expiresAt, found, nil
}

func (m *memorySessions) Delete(_ context.Context, hash []byte) error {
	delete(m.rows, string(hash))
	return nil
}

func (m *memorySessions) DeleteAll(context.Context) error {
	clear(m.rows)
	return nil
}

func (m *memorySessions) DeleteExpired(_ context.Context, now time.Time) error {
	for hash, expiresAt := range m.rows {
		if !now.Before(expiresAt) {
			delete(m.rows, hash)
		}
	}
	return nil
}

type memoryDevice struct {
	pushToken, session string
	registeredAt       time.Time
}

// memoryDevices follows the PostgreSQL store.
type memoryDevices struct {
	sessions  *memorySessions
	rows      []memoryDevice
	removeErr error
}

func (m *memoryDevices) Register(_ context.Context, sessionHash []byte, pushToken string, at time.Time) error {
	m.rows = slices.DeleteFunc(m.rows, func(d memoryDevice) bool {
		return d.session == string(sessionHash) || d.pushToken == pushToken
	})
	m.rows = append(m.rows, memoryDevice{pushToken: pushToken, session: string(sessionHash), registeredAt: at})
	slices.SortFunc(m.rows, func(a, b memoryDevice) int {
		return cmp.Or(a.registeredAt.Compare(b.registeredAt), cmp.Compare(a.pushToken, b.pushToken))
	})
	return nil
}

func (m *memoryDevices) List(_ context.Context, now time.Time) ([]PushDevice, error) {
	devices := make([]PushDevice, len(m.rows))
	for i, row := range m.rows {
		expiresAt, found := m.sessions.rows[row.session]
		devices[i] = PushDevice{PushToken: row.pushToken, SessionValid: found && now.Before(expiresAt)}
	}
	return devices, nil
}

func (m *memoryDevices) Remove(_ context.Context, pushToken string) error {
	if m.removeErr != nil {
		return m.removeErr
	}
	m.rows = slices.DeleteFunc(m.rows, func(d memoryDevice) bool { return d.pushToken == pushToken })
	return nil
}

func (m *memoryDevices) RemoveOfSession(_ context.Context, sessionHash []byte) error {
	if m.removeErr != nil {
		return m.removeErr
	}
	m.rows = slices.DeleteFunc(m.rows, func(d memoryDevice) bool { return d.session == string(sessionHash) })
	return nil
}

type sentNotice struct {
	kind   domain.NoticeKind
	period domain.Date
	title  string
	sentAt time.Time
}

// memoryNotices follows the PostgreSQL store.
type memoryNotices struct {
	sent      []sentNotice
	tickets   []PushTicket
	saves     int   // calls to SaveSent
	saveErr   error // of SaveSent
	ticketErr error // of SaveTickets
}

func (m *memoryNotices) WasSent(_ context.Context, kind domain.NoticeKind, period domain.Date) (bool, error) {
	return slices.ContainsFunc(m.sent, func(n sentNotice) bool { return n.kind == kind && n.period == period }), nil
}

func (m *memoryNotices) SaveSent(ctx context.Context, n domain.Notice, at time.Time) error {
	m.saves++
	if m.saveErr != nil {
		return m.saveErr
	}
	if n.Kind != domain.NoticeDaily && n.Kind != domain.NoticeMonthly {
		return fmt.Errorf("the table does not take the kind %q", n.Kind)
	}
	if sent, _ := m.WasSent(ctx, n.Kind, n.Period); !sent {
		m.sent = append(m.sent, sentNotice{n.Kind, n.Period, n.Title, at})
	}
	return nil
}

func (m *memoryNotices) SaveTickets(_ context.Context, tickets []PushTicket) error {
	if m.ticketErr != nil {
		return m.ticketErr
	}
	m.tickets = append(m.tickets, tickets...)
	slices.SortFunc(m.tickets, func(a, b PushTicket) int {
		return cmp.Or(a.SentAt.Compare(b.SentAt), cmp.Compare(a.ID, b.ID))
	})
	return nil
}

func (m *memoryNotices) Tickets(_ context.Context, sentUntil time.Time) ([]PushTicket, error) {
	return slices.DeleteFunc(slices.Clone(m.tickets), func(t PushTicket) bool { return t.SentAt.After(sentUntil) }), nil
}

func (m *memoryNotices) ForgetTickets(_ context.Context, ids []string) error {
	m.tickets = slices.DeleteFunc(m.tickets, func(t PushTicket) bool { return slices.Contains(ids, t.ID) })
	return nil
}

// delivery is a message that the push service took for one phone.
type delivery struct {
	pushToken string
	text      noticeText
	at        time.Time
}

// fakeSender takes every message, except the ones that its fields refuse.
type fakeSender struct {
	clock      *fakeClock
	err        error                  // of Send
	receiptErr error                  // of Receipts
	outcomes   map[string]PushOutcome // refusals, by push token
	receipts   map[string]PushOutcome // the ones that are ready, by ticket ID
	tries      []time.Time            // when Send was called
	deliveries []delivery
	asked      [][]string // the ticket IDs of each call to Receipts
}

func (s *fakeSender) Send(_ context.Context, n domain.Notice, pushTokens []string) ([]PushOutcome, error) {
	s.tries = append(s.tries, s.clock.now)
	if s.err != nil {
		return nil, s.err
	}
	if !s.clock.now.Before(n.ExpiresAt) {
		return nil, errors.New("the notice has expired")
	}
	outcomes := make([]PushOutcome, len(pushTokens))
	for i, token := range pushTokens {
		if refusal, ok := s.outcomes[token]; ok {
			outcomes[i] = refusal
			continue
		}
		s.deliveries = append(s.deliveries, delivery{token, noticeText{n.Title, n.Body}, s.clock.now})
		outcomes[i].TicketID = fmt.Sprintf("ticket-%d", len(s.deliveries))
	}
	return outcomes, nil
}

func (s *fakeSender) Receipts(_ context.Context, ticketIDs []string) (map[string]PushOutcome, error) {
	s.asked = append(s.asked, ticketIDs)
	if s.receiptErr != nil {
		return nil, s.receiptErr
	}
	ready := map[string]PushOutcome{}
	for _, id := range ticketIDs {
		if receipt, ok := s.receipts[id]; ok {
			ready[id] = receipt
		}
	}
	return ready, nil
}

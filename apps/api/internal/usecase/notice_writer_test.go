package usecase

import (
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

var (
	december30 = date(2026, time.December, 30)

	fullDay = noticeText{"Hoje: 9,4 kWh", "12% acima da média dos últimos 30 dias (8,4 kWh)"}
	dayOnly = noticeText{"Hoje: 9,4 kWh", ""}
	noDay   = noticeText{"Sem a produção de hoje", "Não consegui ler os dados da Solarman. Veja mais tarde no app."}
)

// newDailyWorld is on December 30, at 20:00. The days before the last 30 have another energy, to
// show up in the average if they were counted.
func newDailyWorld(t *testing.T) *world {
	t.Helper()
	w := newWorld(t, at(30, 20, 0))
	w.measuredAt(at(30, 18, 40))
	w.generate(date(2026, time.November, 1), date(2026, time.November, 29), 20)
	w.generate(date(2026, time.November, 30), date(2026, time.December, 29), 8.4)
	w.generate(december30, december30, 9.4)
	return w
}

// daily returns nil when the notice has to wait.
func (w *world) daily(t *testing.T, isLastTry bool) *noticeText {
	t.Helper()
	notice, err := w.noticeWriter.Daily(t.Context(), domain.DateOf(w.clock.now, saoPaulo), isLastTry)
	require.NoError(t, err)
	return textOf(notice)
}

func textOf(notice *domain.Notice) *noticeText {
	if notice == nil {
		return nil
	}
	return &noticeText{notice.Title, notice.Body}
}

func (w *world) storeDay(t *testing.T, point domain.EnergyPoint, fetchedAt time.Time) {
	t.Helper()
	require.NoError(t, w.energies.Upsert(t.Context(), domain.GranularityDay, []domain.EnergyPoint{point}, fetchedAt))
}

func TestDailyNotice(t *testing.T) {
	w := newDailyWorld(t)
	w.storeEnergy(t, domain.GranularityDay, true, at(1, 20, 0), daysOf(time.November, 1, 29)...)
	w.storeDay(t, domain.EnergyPoint{Start: date(2026, time.November, 30), EnergyKWh: ptr(8.4), Closed: true}, at(1, 20, 0))

	got, err := w.noticeWriter.Daily(t.Context(), december30, false)

	require.NoError(t, err)
	assert.Equal(t, &domain.Notice{
		Kind: domain.NoticeDaily, Period: december30, Title: fullDay.title, Body: fullDay.body, ExpiresAt: at(31, 0, 0),
	}, got)
	assert.Equal(t, []string{"state", "day 2026-12-01 to 2026-12-30"}, w.gateway.takeCalls())
}

func TestDailyAverageCrossesThreeMonths(t *testing.T) {
	w := newWorld(t, time.Date(2027, time.March, 1, 20, 0, 0, 0, saoPaulo))
	w.generate(date(2027, time.January, 1), date(2027, time.January, 29), 50)
	w.generate(date(2027, time.January, 30), date(2027, time.January, 31), 10)
	w.generate(date(2027, time.February, 1), date(2027, time.February, 28), 4)
	w.generate(date(2027, time.March, 1), date(2027, time.March, 1), 8.8)

	assert.Equal(t, &noticeText{"Hoje: 8,8 kWh", "100% acima da média dos últimos 30 dias (4,4 kWh)"}, w.daily(t, false))
}

func TestDailyAverageIgnoresEmptyDays(t *testing.T) {
	for name, prepare := range map[string]func(t *testing.T, w *world){
		"missing and zero": func(_ *testing.T, w *world) {
			w.forget(date(2026, time.December, 10))
			w.generate(date(2026, time.December, 11), date(2026, time.December, 11), 0)
		},
		"left out, with an old value stored": func(t *testing.T, w *world) {
			yesterday := date(2026, time.December, 29)
			w.forget(yesterday)
			w.storeDay(t, domain.EnergyPoint{Start: yesterday, EnergyKWh: ptr(0.5)}, at(29, 9, 0))
		},
		"missing in a month that has others": func(_ *testing.T, w *world) {
			w.forget(date(2026, time.November, 30))
		},
		"left out of a month that has others, with an old value stored": func(t *testing.T, w *world) {
			last := date(2026, time.November, 30)
			w.forget(last)
			w.storeDay(t, domain.EnergyPoint{Start: last, EnergyKWh: ptr(0.5)}, at(0, 9, 0))
		},
		"a whole month that is empty and closed": func(t *testing.T, w *world) {
			w.forget(daysOf(time.November, 1, 30)...)
			for _, day := range daysOf(time.November, 1, 30) {
				w.storeDay(t, domain.EnergyPoint{Start: day, Closed: true}, at(5, 20, 0))
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			w := newDailyWorld(t)
			prepare(t, w)
			assert.Equal(t, &fullDay, w.daily(t, false))
		})
	}
}

func TestDailyZeroIsReal(t *testing.T) {
	w := newDailyWorld(t)
	w.generate(december30, december30, 0)

	assert.Equal(t, &noticeText{"Hoje: 0,0 kWh", "100% abaixo da média dos últimos 30 dias (8,4 kWh)"}, w.daily(t, false))
}

func TestDailyCollectorStoppedToday(t *testing.T) {
	w := newDailyWorld(t)
	w.measuredAt(at(30, 12, 10))
	w.generate(december30, december30, 4.1)

	got := w.daily(t, false)

	assert.Equal(t, &noticeText{"Hoje, até 12:10: 4,1 kWh", collectorStoppedBody}, got)
	assert.Equal(t, []string{"state", "day 2026-12-01 to 2026-12-30"}, w.gateway.takeCalls(), "the average is not read")
}

func TestDailyCollectorSilentSinceBefore(t *testing.T) {
	yesterday := at(29, 12, 10)
	for name, c := range map[string]struct {
		measuredAt *time.Time
		body       string
	}{
		"yesterday": {&yesterday, "O coletor não envia dados desde 29/12 às 12:10. Confira o Wi-Fi de casa."},
		"never":     {nil, "O coletor não envia dados. Confira o Wi-Fi de casa."},
	} {
		t.Run(name, func(t *testing.T) {
			w := newDailyWorld(t)
			w.gateway.states[0].MeasuredAt = c.measuredAt

			assert.Equal(t, &noticeText{"Sem a produção de hoje", c.body}, w.daily(t, false))
			assert.Equal(t, []string{"state"}, w.gateway.takeCalls())
		})
	}
}

// What was read at noon must not pass for the whole day.
func TestDailyWaitsForToday(t *testing.T) {
	for name, measuredAt := range map[string]time.Time{
		"collector working":       at(30, 18, 40),
		"collector stopped today": at(30, 12, 10),
	} {
		t.Run(name, func(t *testing.T) {
			w := newDailyWorld(t)
			w.measuredAt(measuredAt)
			w.storeDay(t, domain.EnergyPoint{Start: december30, EnergyKWh: ptr(4.1)}, at(30, 12, 0))
			w.forget(december30)

			assert.Nil(t, w.daily(t, false))
			assert.Equal(t, &noDay, w.daily(t, true))
		})
	}
}

func TestDailyWaitsForTheComparison(t *testing.T) {
	failing := map[string]error{"day 2026-11": domain.ErrSolarmanUnavailable}
	for name, prepare := range map[string]func(t *testing.T, w *world){
		"never read and failing": func(_ *testing.T, w *world) { w.gateway.failing = failing },
		"old and failing": func(t *testing.T, w *world) {
			w.storeEnergy(t, domain.GranularityDay, false, at(1, 9, 0), daysOf(time.November, 1, 30)...)
			w.gateway.failing = failing
		},
		"empty answer": func(_ *testing.T, w *world) { w.forget(daysOf(time.November, 1, 30)...) },
	} {
		t.Run(name, func(t *testing.T) {
			w := newDailyWorld(t)
			prepare(t, w)

			assert.Nil(t, w.daily(t, false))
			assert.Equal(t, []string{"state", "day 2026-11-01 to 2026-11-30"}, w.gateway.takeCalls(), "December waits too")
			assert.Equal(t, &dayOnly, w.daily(t, true))
		})
	}
}

func TestDailyAsksForTheComparisonAgain(t *testing.T) {
	for name, prepare := range map[string]func(t *testing.T, w *world){
		"never read": func(*testing.T, *world) {},
		"with a part of each day stored": func(t *testing.T, w *world) {
			for _, day := range daysOf(time.November, 1, 30) {
				w.storeEnergy(t, domain.GranularityDay, false, day.Start(saoPaulo).Add(9*time.Hour), day)
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			w := newDailyWorld(t)
			prepare(t, w)
			w.forget(daysOf(time.November, 1, 30)...)
			require.Nil(t, w.daily(t, false))

			w.clock.advance(5 * time.Minute)
			w.generate(date(2026, time.November, 1), date(2026, time.November, 29), 20)
			w.generate(date(2026, time.November, 30), date(2026, time.November, 30), 8.4)

			assert.Equal(t, &fullDay, w.daily(t, false))
		})
	}
}

func TestDailyUnread(t *testing.T) {
	for _, failure := range []error{domain.ErrSolarmanUnavailable, domain.ErrQuotaExhausted} {
		for _, call := range []string{"state", "day 2026-12"} {
			t.Run(call+" "+failure.Error(), func(t *testing.T) {
				w := newDailyWorld(t)
				w.gateway.failing = map[string]error{call: failure}

				assert.Nil(t, w.daily(t, false))
				assert.Equal(t, &noDay, w.daily(t, true))
			})
		}
	}
}

// An old state cannot tell whether the collector stopped.
func TestDailyStaleState(t *testing.T) {
	w := newDailyWorld(t)
	w.clock.now = at(30, 19, 0)
	w.measuredAt(at(29, 12, 10))
	_, err := w.plantReader.State(t.Context())
	require.NoError(t, err)
	w.clock.now = at(30, 20, 0)
	w.gateway.takeCalls()
	w.gateway.failing = map[string]error{"state": domain.ErrSolarmanUnavailable}

	assert.Nil(t, w.daily(t, false))
	assert.Equal(t, &noDay, w.daily(t, true))
	assert.Equal(t, []string{"state"}, w.gateway.takeCalls())
}

// writerSteps has the beginning of every call that the two notices make.
var writerSteps = map[string]struct {
	newWorld func(t *testing.T) *world
	write    func(t *testing.T, w *world, isLastTry bool) (*domain.Notice, error)
	calls    []string
}{
	"daily": {newDailyWorld, func(t *testing.T, w *world, isLastTry bool) (*domain.Notice, error) {
		return w.noticeWriter.Daily(t.Context(), december30, isLastTry)
	}, []string{"state", "day 2026-11", "day 2026-12"}},
	"monthly": {newMonthlyWorld, func(t *testing.T, w *world, isLastTry bool) (*domain.Notice, error) {
		return w.noticeWriter.Monthly(t.Context(), december, isLastTry)
	}, []string{"state", "day 2026-12", "month 2025", "month 2024"}},
}

func TestWriterReportsARefusedToken(t *testing.T) {
	assertWriterReports(t, domain.ErrSessionExpired)

	for name, step := range writerSteps {
		t.Run(name+" without an account", func(t *testing.T) {
			w := step.newWorld(t)
			w.accounts.found = false
			_, err := step.write(t, w, true)
			require.ErrorIs(t, err, domain.ErrSessionExpired)
		})
	}
}

func TestWriterReportsWhatIsNotAFailureOfSolarman(t *testing.T) {
	assertWriterReports(t, errors.New("the database is down"))
}

func assertWriterReports(t *testing.T, failure error) {
	t.Helper()
	for name, step := range writerSteps {
		for _, call := range step.calls {
			for _, isLastTry := range []bool{false, true} {
				t.Run(name+" "+call, func(t *testing.T) {
					w := step.newWorld(t)
					w.gateway.failing = map[string]error{call: failure}

					notice, err := step.write(t, w, isLastTry)

					require.ErrorIs(t, err, failure)
					assert.Nil(t, notice)
				})
			}
		}
	}
}

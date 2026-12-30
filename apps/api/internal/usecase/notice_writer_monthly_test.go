package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

var (
	december = date(2026, time.December, 1)

	fullMonth = noticeText{"Dezembro: 372 kWh", "6% acima da média dos dezembros de 2024 e 2025 (351 kWh)"}
	monthOnly = noticeText{"Dezembro: 372 kWh", ""}
	noMonth   = noticeText{"Sem o resumo de dezembro", "Não consegui ler os dados da Solarman. Veja mais tarde no app."}
)

// newMonthlyWorld is on January 1, 2027, at 7:00.
func newMonthlyWorld(t *testing.T) *world {
	t.Helper()
	w := newWorld(t, at(32, 7, 0))
	w.measuredAt(at(32, 6, 50))
	w.generate(december, date(2026, time.December, 31), 12)
	w.generateMonth(date(2024, time.December, 1), 340)
	w.generateMonth(date(2025, time.December, 1), 362)
	return w
}

func (w *world) generateMonth(month domain.Date, kwh float64) {
	w.gateway.energy[energyKey{domain.GranularityMonth, month}] = kwh
}

func (w *world) forgetMonth(month domain.Date) {
	delete(w.gateway.energy, energyKey{domain.GranularityMonth, month})
}

func (w *world) installedAt(t *time.Time) {
	w.plants.plant.StartedAt = t
	w.gateway.states[0].Plant.StartedAt = t
}

// monthly returns nil when the notice of December has to wait.
func (w *world) monthly(t *testing.T, isLastTry bool) *noticeText {
	t.Helper()
	notice, err := w.noticeWriter.Monthly(t.Context(), december, isLastTry)
	require.NoError(t, err)
	return textOf(notice)
}

func TestMonthlyNotice(t *testing.T) {
	w := newMonthlyWorld(t)

	got, err := w.noticeWriter.Monthly(t.Context(), december, false)

	require.NoError(t, err)
	assert.Equal(t, &domain.Notice{
		Kind: domain.NoticeMonthly, Period: december, Title: fullMonth.title, Body: fullMonth.body, ExpiresAt: at(35, 7, 0),
	}, got)
	assert.Equal(t, []string{
		"state", "day 2026-12-01 to 2026-12-31", "month 2025-01-01 to 2025-12-01", "month 2024-03-01 to 2024-12-01",
	}, w.gateway.takeCalls())
}

func TestMonthlyPeriodIsTheFirstDay(t *testing.T) {
	got, err := newMonthlyWorld(t).noticeWriter.Monthly(t.Context(), date(2026, time.December, 31), false)

	require.NoError(t, err)
	assert.Equal(t, december, got.Period)
}

func TestMonthlySkipsTheInstallationMonth(t *testing.T) {
	w := newWorld(t, time.Date(2027, time.April, 1, 7, 0, 0, 0, saoPaulo)) // installed on 2024-03-10
	march := date(2027, time.March, 1)
	w.generate(march, date(2027, time.March, 31), 12)
	w.generateMonth(date(2024, time.March, 1), 100)
	w.generateMonth(date(2025, time.March, 1), 340)
	w.generateMonth(date(2026, time.March, 1), 362)

	got, err := w.noticeWriter.Monthly(t.Context(), march, false)

	require.NoError(t, err)
	assert.Equal(t, &noticeText{"Março: 372 kWh", "6% acima da média dos marços de 2025 e 2026 (351 kWh)"}, textOf(got))
}

func TestMonthlySleepingInverter(t *testing.T) {
	w := newMonthlyWorld(t)
	w.measuredAt(at(31, 18, 40))

	assert.Equal(t, &fullMonth, w.monthly(t, false))
}

func TestMonthlyCollectorStopped(t *testing.T) {
	const silentBody = "O coletor não envia dados desde 28/11 às 14:00. Confira o Wi-Fi de casa."
	lastDay := at(31, 12, 10)
	november := time.Date(2026, time.November, 28, 14, 0, 0, 0, saoPaulo)
	for name, c := range map[string]struct {
		measuredAt *time.Time
		prepare    func(w *world)
		want       noticeText
	}{
		"on the last day, with days missing": {
			&lastDay, func(w *world) { w.forget(daysOf(time.December, 30, 31)...) },
			noticeText{"Dezembro, até 31/12 às 12:10: 348 kWh", collectorStoppedBody},
		},
		"before the month, without data": {
			&november, func(w *world) { w.forget(daysOf(time.December, 1, 31)...) },
			noticeText{"Sem o resumo de dezembro", silentBody},
		},
		"before the month, with zeros": {
			&november, func(w *world) { w.generate(december, date(2026, time.December, 31), 0) },
			noticeText{"Sem o resumo de dezembro", silentBody},
		},
		"at an unknown time": {
			nil, func(*world) {},
			noticeText{"Sem o resumo de dezembro", "O coletor não envia dados. Confira o Wi-Fi de casa."},
		},
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			w.gateway.states[0].MeasuredAt = c.measuredAt
			c.prepare(w)

			assert.Equal(t, &c.want, w.monthly(t, false))
			assert.Equal(t, []string{"state", "day 2026-12-01 to 2026-12-31"}, w.gateway.takeCalls())
		})
	}
}

func TestMonthlyWaitsForMissingDays(t *testing.T) {
	lastDay := date(2026, time.December, 31)
	for name, c := range map[string]struct {
		prepare func(t *testing.T, w *world)
		want    noticeText
	}{
		"two days": {
			func(_ *testing.T, w *world) { w.forget(date(2026, time.December, 10), date(2026, time.December, 20)) },
			noticeText{"Dezembro: 348 kWh", "2 dias sem dados ou sem produção, por isso não há comparação."},
		},
		"one that was read at noon": {
			func(t *testing.T, w *world) {
				w.forget(lastDay)
				w.storeDay(t, domain.EnergyPoint{Start: lastDay, EnergyKWh: ptr(4.1)}, at(31, 12, 0))
			},
			noticeText{"Dezembro: 364 kWh", "1 dia sem dados ou sem produção, por isso não há comparação."},
		},
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			c.prepare(t, w)

			assert.Nil(t, w.monthly(t, false))
			assert.Equal(t, &c.want, w.monthly(t, true))
			assert.NotContains(t, w.gateway.takeCalls(), "month 2025-01-01 to 2025-12-01")
		})
	}
}

func TestMonthlyDoesNotWaitForWhatWillNotCome(t *testing.T) {
	w := newMonthlyWorld(t)
	w.storeDay(t, domain.EnergyPoint{Start: december, Closed: true}, at(10, 9, 0)) // a final gap
	w.generate(date(2026, time.December, 20), date(2026, time.December, 20), 0)

	want := noticeText{"Dezembro: 348 kWh", "2 dias sem dados ou sem produção, por isso não há comparação."}
	assert.Equal(t, &want, w.monthly(t, false))
}

func TestMonthlyWaitsForEveryYear(t *testing.T) {
	failing := func(year string) func(*testing.T, *world) {
		return func(_ *testing.T, w *world) {
			w.gateway.failing = map[string]error{"month " + year: domain.ErrSolarmanUnavailable}
		}
	}
	for name, prepare := range map[string]func(t *testing.T, w *world){
		"2025 failing": func(t *testing.T, w *world) {
			_, err := w.energyReader.Months(t.Context(), 2024)
			require.NoError(t, err)
			failing("2025")(t, w)
		},
		"2024 failing": failing("2024"),
		"2025 old and failing": func(t *testing.T, w *world) {
			w.storeEnergy(t, domain.GranularityMonth, false, at(1, 9, 0), date(2025, time.December, 1))
			failing("2025")(t, w)
		},
		"2024 without the month": func(_ *testing.T, w *world) {
			w.forgetMonth(date(2024, time.December, 1))
			w.generateMonth(date(2024, time.November, 1), 350)
		},
		"2024 empty": func(_ *testing.T, w *world) { w.forgetMonth(date(2024, time.December, 1)) },
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			prepare(t, w)

			assert.Nil(t, w.monthly(t, false))
			assert.Equal(t, &monthOnly, w.monthly(t, true), "never the average of only one year")
		})
	}
}

func TestMonthlyIgnoresEmptyYears(t *testing.T) {
	for name, prepare := range map[string]func(t *testing.T, w *world){
		"zero": func(_ *testing.T, w *world) { w.generateMonth(date(2024, time.December, 1), 0) },
		"a final gap": func(t *testing.T, w *world) {
			var months []domain.EnergyPoint
			for month := time.March; month <= time.December; month++ {
				months = append(months, domain.EnergyPoint{Start: date(2024, month, 1), Closed: true})
			}
			require.NoError(t, w.energies.Upsert(t.Context(), domain.GranularityMonth, months, at(1, 9, 0)))
		},
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			prepare(t, w)

			assert.Equal(t, &noticeText{"Dezembro: 372 kWh", "3% acima de dezembro de 2025 (362 kWh)"}, w.monthly(t, false))
		})
	}
}

func TestMonthlyWithoutPreviousYears(t *testing.T) {
	for name, c := range map[string]struct {
		installedAt time.Time
		title       string
	}{
		"installed earlier in the year": {time.Date(2026, time.June, 5, 9, 0, 0, 0, saoPaulo), "Dezembro: 372 kWh"},
		"installed during the month":    {at(10, 9, 0), "Dezembro: 264 kWh"},
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			w.installedAt(&c.installedAt)

			assert.Equal(t, &noticeText{c.title, ""}, w.monthly(t, false))
			assert.Len(t, w.gateway.takeCalls(), 2, "the state and the days")
		})
	}
}

func TestMonthlyWithoutStartDate(t *testing.T) {
	t.Run("stops at the first year without data", func(t *testing.T) {
		w := newMonthlyWorld(t)
		w.installedAt(nil)

		assert.Equal(t, &fullMonth, w.monthly(t, false))
		calls := w.gateway.takeCalls()
		assert.Contains(t, calls, "month 2023-01-01 to 2023-12-01")
		assert.NotContains(t, calls, "month 2022-01-01 to 2022-12-01")
	})
	t.Run("has a limit", func(t *testing.T) {
		w := newMonthlyWorld(t)
		w.installedAt(nil)
		for year := 2010; year <= 2025; year++ {
			w.generateMonth(date(year, time.December, 1), 351)
		}

		want := noticeText{"Dezembro: 372 kWh", "6% acima da média dos dezembros de 2016 a 2025 (351 kWh)"}
		assert.Equal(t, &want, w.monthly(t, false))
	})
	t.Run("a failure is not a year without data", func(t *testing.T) {
		w := newMonthlyWorld(t)
		w.installedAt(nil)
		w.gateway.failing = map[string]error{"month 2024": domain.ErrQuotaExhausted}

		assert.Nil(t, w.monthly(t, false))
		assert.Equal(t, &monthOnly, w.monthly(t, true))
	})
}

func TestMonthlyUnread(t *testing.T) {
	fail := func(call string, failure error) func(*world) {
		return func(w *world) { w.gateway.failing = map[string]error{call: failure} }
	}
	for name, prepare := range map[string]func(w *world){
		"state unavailable": fail("state", domain.ErrSolarmanUnavailable),
		"state over quota":  fail("state", domain.ErrQuotaExhausted),
		"days unavailable":  fail("day", domain.ErrSolarmanUnavailable),
		"days over quota":   fail("day", domain.ErrQuotaExhausted),
		"empty answer":      func(w *world) { w.forget(daysOf(time.December, 1, 31)...) },
	} {
		t.Run(name, func(t *testing.T) {
			w := newMonthlyWorld(t)
			prepare(w)

			assert.Nil(t, w.monthly(t, false))
			assert.Equal(t, &noMonth, w.monthly(t, true))
		})
	}
}

// An old state cannot tell whether the collector stopped.
func TestMonthlyStaleState(t *testing.T) {
	w := newMonthlyWorld(t)
	w.clock.now = at(32, 6, 50)
	w.measuredAt(at(31, 12, 10))
	_, err := w.plantReader.State(t.Context())
	require.NoError(t, err)
	w.clock.now = at(32, 7, 0)
	w.gateway.takeCalls()
	w.gateway.failing = map[string]error{"state": domain.ErrSolarmanUnavailable}

	assert.Nil(t, w.monthly(t, false))
	assert.Equal(t, &noMonth, w.monthly(t, true))
	assert.Equal(t, []string{"state"}, w.gateway.takeCalls())
}

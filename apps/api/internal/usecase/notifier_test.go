package usecase

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	phoneA = "ExponentPushToken[a]"
	phoneB = "ExponentPushToken[b]"
)

var (
	errExpoDown     = errors.New("expo is down")
	errDatabaseDown = errors.New("the database is down")

	accessEnded = noticeText{"Entre de novo no Zênite", "Seu acesso venceu e os avisos estão parados."}
)

// notifierFixture is a world with the routine running and one phone, of the session "a".
type notifierFixture struct {
	*world
	routine *Notifier
}

func newNotifierFixture(t *testing.T, w *world) *notifierFixture {
	t.Helper()
	w.addPhone(t, "a", phoneA)
	return &notifierFixture{world: w, routine: w.notifier()}
}

// addPhone logs in on a phone, which registers itself.
func (w *world) addPhone(t *testing.T, session, pushToken string) {
	t.Helper()
	require.NoError(t, w.sessions.Create(t.Context(), []byte(session), w.clock.now, w.clock.now.AddDate(0, 0, 60)))
	require.NoError(t, w.phones.Register(t.Context(), []byte(session), pushToken, w.clock.now))
}

func (w *world) endSession(t *testing.T, session string) {
	t.Helper()
	require.NoError(t, w.sessions.Delete(t.Context(), []byte(session)))
}

func (w *world) phoneTokens() []string {
	tokens := []string{}
	for _, row := range w.phones.rows {
		tokens = append(tokens, row.pushToken)
	}
	return tokens
}

// runUntil runs the routine at each minute, from the first to the last.
func (f *notifierFixture) runUntil(t *testing.T, from, to time.Time) {
	t.Helper()
	f.eachMinute(t, from, to, func(err error) { require.NoError(t, err, "at %s", f.clock.now) })
}

// failUntil is runUntil for when every run must report the failure.
func (f *notifierFixture) failUntil(t *testing.T, from, to time.Time, want error) {
	t.Helper()
	f.eachMinute(t, from, to, func(err error) { require.ErrorIs(t, err, want, "at %s", f.clock.now) })
}

// failures runs the routine at each minute and returns when it reported the failure.
func (f *notifierFixture) failures(t *testing.T, from, to time.Time, want error) []time.Time {
	t.Helper()
	var times []time.Time
	f.eachMinute(t, from, to, func(err error) {
		if err != nil {
			require.ErrorIs(t, err, want, "at %s", f.clock.now)
			times = append(times, f.clock.now)
		}
	})
	return times
}

func (f *notifierFixture) eachMinute(t *testing.T, from, to time.Time, check func(error)) {
	t.Helper()
	for f.clock.now = from; ; f.clock.advance(time.Minute) {
		check(f.routine.Run(t.Context()))
		if !f.clock.now.Before(to) {
			return
		}
	}
}

func TestDailyNoticeGoesOutOnce(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))

	f.runUntil(t, at(30, 19, 58), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
	assert.Equal(t, []sentNotice{{domain.NoticeDaily, december30, fullDay.title, at(30, 20, 0)}}, f.notices.sent)
}

func TestDailyNoticeAfterARestart(t *testing.T) {
	t.Run("in the same evening", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.runUntil(t, at(30, 20, 5), at(30, 20, 10))
		f.routine = f.notifier()
		f.runUntil(t, at(30, 20, 11), at(30, 23, 59))
		assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 5)}}, f.sender.deliveries)
	})
	t.Run("on the next day", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.runUntil(t, at(31, 9, 0), at(31, 19, 59))
		assert.Empty(t, f.sender.deliveries)
		assert.Empty(t, f.gateway.takeCalls())
	})
}

func TestNoticesFollowTheZoneOfThePlant(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.plants.plant.Timezone = "America/Manaus" // one hour behind the clock of the tests

	f.runUntil(t, at(30, 19, 58), at(31, 0, 59))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 21, 0)}}, f.sender.deliveries)
}

func TestNoticesWithoutAPlant(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	*f.plants = memoryPlants{}
	f.endSession(t, "a")
	f.notices.tickets = []PushTicket{{ID: "ticket", PushToken: phoneA, SentAt: at(30, 19, 0)}}

	f.runUntil(t, at(30, 20, 0), at(30, 20, 5))

	assert.Empty(t, f.sender.deliveries)
	assert.Empty(t, f.sender.asked)
	assert.Empty(t, f.gateway.takeCalls())
}

func TestMonthlyNoticeGoesOutOnce(t *testing.T) {
	f := newNotifierFixture(t, newMonthlyWorld(t))
	january := date(2027, time.January, 1)
	f.generate(january, january.AddDays(1), 12)

	f.runUntil(t, at(32, 6, 58), at(32, 18, 39))
	f.measuredAt(at(32, 18, 40))
	f.runUntil(t, at(32, 18, 40), at(32, 23, 59))
	f.runUntil(t, at(33, 0, 0), at(33, 18, 39))
	f.measuredAt(at(33, 18, 40))
	f.runUntil(t, at(33, 18, 40), at(33, 23, 59))

	sameAsAverage := noticeText{"Hoje: 12,0 kWh", "Igual à média dos últimos 30 dias"}
	assert.Equal(t, []delivery{
		{phoneA, fullMonth, at(32, 7, 0)},
		{phoneA, sameAsAverage, at(32, 20, 0)},
		{phoneA, sameAsAverage, at(33, 20, 0)},
	}, f.sender.deliveries)
	assert.Equal(t, []sentNotice{
		{domain.NoticeMonthly, december, fullMonth.title, at(32, 7, 0)},
		{domain.NoticeDaily, january, sameAsAverage.title, at(32, 20, 0)},
		{domain.NoticeDaily, january.AddDays(1), sameAsAverage.title, at(33, 20, 0)},
	}, f.notices.sent)
}

// An answer with a day left out is not a failure, so only the routine limits how often it asks.
func TestIncompleteMonthlyNoticeIsTriedAFewTimes(t *testing.T) {
	f := newNotifierFixture(t, newMonthlyWorld(t))
	f.forget(date(2026, time.December, 15))

	f.runUntil(t, at(32, 6, 58), at(32, 19, 59))

	text := noticeText{"Dezembro: 360 kWh", "1 dia sem dados ou sem produção, por isso não há comparação."}
	assert.Equal(t, []delivery{{phoneA, text, at(32, 12, 0)}}, f.sender.deliveries)
	assert.Equal(t, 21, f.countCalls("day 2026-12"), "each 15 minutes, from 7:00 to 12:00")
}

func (w *world) countCalls(beginning string) int {
	count := 0
	for _, call := range w.gateway.takeCalls() {
		if strings.HasPrefix(call, beginning) {
			count++
		}
	}
	return count
}

func TestIncompleteDailyNoticeIsTriedEachFiveMinutes(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.forget(december30)

	// 21:28 is the last try before the limit. The one at 21:30 does not wait for 21:33.
	f.runUntil(t, at(30, 20, 3), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, noDay, at(30, 21, 30)}}, f.sender.deliveries)
	assert.Equal(t, 19, f.countCalls("day 2026-12"))
}

// A notice that was not written must not look, to the app, like an answer of that time: no measurement comes after it
// until the morning, so the History would not ask again.
func TestHistoryAfterANoticeWithoutToday(t *testing.T) {
	for name, isAppOpened := range map[string]bool{"app opened at 15:00": true, "app not opened that day": false} {
		t.Run(name, func(t *testing.T) {
			f := newNotifierFixture(t, newDailyWorld(t))
			if isAppOpened {
				f.clock.now = at(30, 15, 0)
				f.measuredAt(at(30, 14, 58))
				f.generate(december30, december30, 6)
				f.assertHistoryTotal(t, domain.PeriodDay, "2026-12-30", 6)
				f.measuredAt(at(30, 18, 40))
			}
			f.forget(december30)
			f.runUntil(t, at(30, 20, 0), at(30, 21, 44))
			require.Equal(t, []delivery{{phoneA, noDay, at(30, 21, 30)}}, f.sender.deliveries)
			f.generate(december30, december30, 9.4)

			for _, now := range []time.Time{at(30, 22, 0), at(30, 23, 30)} {
				f.clock.now = now
				f.assertHistoryTotal(t, domain.PeriodDay, "2026-12-30", 9.4)
			}
		})
	}
}

func TestHistoryAfterAMonthlyNoticeWithoutTheLastDay(t *testing.T) {
	lastDay := date(2026, time.December, 31)
	f := newNotifierFixture(t, newMonthlyWorld(t))
	f.generate(december, lastDay.AddDays(-1), 10)
	f.generate(lastDay, lastDay, 6)
	f.clock.now = at(31, 15, 0)
	f.measuredAt(at(31, 14, 58))
	f.assertHistoryTotal(t, domain.PeriodMonth, "2026-12", 306)
	f.forget(lastDay)

	f.measuredAt(at(32, 6, 50))
	f.runUntil(t, at(32, 7, 0), at(32, 12, 9))
	text := noticeText{"Dezembro: 306 kWh", "1 dia sem dados ou sem produção, por isso não há comparação."}
	require.Equal(t, []delivery{{phoneA, text, at(32, 12, 0)}}, f.sender.deliveries)
	f.generate(lastDay, lastDay, 10)

	for _, hour := range []int{13, 15, 17} {
		f.clock.now = at(32, hour, 5)
		f.measuredAt(at(32, hour, 3))
		f.assertHistoryTotal(t, domain.PeriodMonth, "2026-12", 310)
	}
}

// assertHistoryTotal opens the History now. The total must not be marked as old.
func (w *world) assertHistoryTotal(t *testing.T, period domain.Period, date string, want float64) {
	t.Helper()
	report, err := w.generation().Execute(t.Context(), period, date)
	require.NoError(t, err)
	assert.False(t, report.TotalFreshness.Stale)
	if assert.NotNil(t, report.TotalKWh, "at %s", w.clock.now) {
		assert.InDelta(t, want, *report.TotalKWh, 1e-9, "at %s", w.clock.now)
	}
}

func TestOutageEndsAtHalfPastNine(t *testing.T) {
	for name, beginning := range map[string]string{"nothing answers": "", "only the state answers": "day"} {
		t.Run(name, func(t *testing.T) {
			f := newNotifierFixture(t, newDailyWorld(t))
			f.gateway.failing = map[string]error{beginning: domain.ErrSolarmanUnavailable}

			f.runUntil(t, at(30, 19, 0), at(30, 19, 59))
			assert.Empty(t, f.gateway.takeCalls())
			f.runUntil(t, at(30, 20, 0), at(30, 23, 59))

			assert.Equal(t, []delivery{{phoneA, noDay, at(30, 21, 30)}}, f.sender.deliveries)
			calls := len(f.gateway.takeCalls())
			t.Logf("%d calls", calls)
			assert.LessOrEqual(t, calls, 18)
		})
	}
}

func TestQuotaThatComesBackAtNine(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.gateway.err = domain.ErrQuotaExhausted
	f.runUntil(t, at(30, 20, 0), at(30, 20, 59))
	require.Empty(t, f.sender.deliveries)

	f.gateway.err = nil
	f.runUntil(t, at(30, 21, 0), at(30, 21, 15))

	require.Len(t, f.sender.deliveries, 1)
	assert.Equal(t, fullDay, f.sender.deliveries[0].text)
}

func TestExpoDownKeepsTheNotice(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.sender.err = errExpoDown
	f.failUntil(t, at(30, 20, 0), at(30, 20, 0), errExpoDown)
	assert.NotEmpty(t, f.gateway.takeCalls())

	assert.Equal(t, minutesOf(30, 20, 1, 3, 8), f.failures(t, at(30, 20, 1), at(30, 20, 10), errExpoDown))
	assert.Empty(t, f.notices.sent)
	f.sender.err = nil
	f.runUntil(t, at(30, 20, 11), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 23)}}, f.sender.deliveries)
	assert.Empty(t, f.gateway.takeCalls())
}

// minutesOf returns the instants of an hour of December 2026.
func minutesOf(day, hour int, minutes ...int) []time.Time {
	times := make([]time.Time, len(minutes))
	for i, minute := range minutes {
		times[i] = at(day, hour, minute)
	}
	return times
}

// Expo may take a message and answer with an error, and then each new try shows the notice again.
func TestExpoThatAlwaysFailsIsCalledAFewTimes(t *testing.T) {
	endSession := func(t *testing.T, f *notifierFixture) { f.endSession(t, "a") }
	for name, c := range map[string]struct {
		newWorld     func(t *testing.T) *world
		prepare      func(t *testing.T, f *notifierFixture)
		opensAt, end time.Time
		tries        int // the ones at 0, 1, 3 and 8 minutes, and then one each 15 minutes
	}{
		"daily":   {newDailyWorld, nil, at(30, 20, 0), at(30, 23, 59), 4 + (239-8)/15},
		"access":  {newDailyWorld, endSession, at(30, 20, 0), at(30, 23, 59), 4 + (239-8)/15},
		"monthly": {newMonthlyWorld, nil, at(32, 7, 0), at(32, 19, 59), 4 + (779-8)/15},
	} {
		t.Run(name, func(t *testing.T) {
			f := newNotifierFixture(t, c.newWorld(t))
			if c.prepare != nil {
				c.prepare(t, f)
			}
			f.sender.err = errExpoDown

			failures := f.failures(t, c.opensAt, c.end, errExpoDown)

			require.Len(t, f.sender.tries, c.tries)
			for i, minutes := range []int{0, 1, 3, 8, 23, 38} {
				assert.Equal(t, c.opensAt.Add(time.Duration(minutes)*time.Minute), f.sender.tries[i])
			}
			assert.Equal(t, f.sender.tries, failures, "each one goes to the log")
		})
	}
}

func TestExpoThatWorksAgainStartsTheWaitsOver(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.phones.rows = nil
	endAnotherSession := func(session, pushToken string) {
		f.addPhone(t, session, pushToken)
		f.endSession(t, session)
	}
	endAnotherSession("a", phoneA)
	f.sender.err = errExpoDown
	require.Equal(t, minutesOf(30, 20, 0, 1, 3), f.failures(t, at(30, 20, 0), at(30, 20, 7), errExpoDown))
	f.sender.err = nil
	f.runUntil(t, at(30, 20, 8), at(30, 20, 9))
	require.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 8)}}, f.sender.deliveries)

	endAnotherSession("b", phoneB)
	f.sender.err = errExpoDown

	assert.Equal(t, minutesOf(30, 20, 10, 11, 13), f.failures(t, at(30, 20, 10), at(30, 20, 17), errExpoDown))
}

func TestWaitingNoticeGoesToThePhonesOfTheMoment(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.sender.err = errExpoDown
	require.Equal(t, minutesOf(30, 20, 0, 1, 3), f.failures(t, at(30, 20, 0), at(30, 20, 4), errExpoDown))

	f.addPhone(t, "b", phoneB)
	f.endSession(t, "a")
	f.sender.err = nil
	f.runUntil(t, at(30, 20, 5), at(30, 23, 59))

	// Each notice has its own waits, so the access one does not wait for the other.
	assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 5)}, {phoneB, fullDay, at(30, 20, 8)}}, f.sender.deliveries)
}

// Solarman may take long to answer. A phone that lost access meanwhile must not get the numbers.
func TestSessionThatEndsWhileTheFiguresAreRead(t *testing.T) {
	const lastCall = "day 2026-12"

	t.Run("for every phone", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.addPhone(t, "b", phoneB)
		f.gateway.during = map[string]func(){lastCall: func() { clear(f.sessions.rows) }}

		f.runUntil(t, at(30, 20, 0), at(30, 20, 0))
		assert.Empty(t, f.sender.deliveries)
		assert.Empty(t, f.notices.sent)
		assert.NotEmpty(t, f.gateway.takeCalls())

		f.runUntil(t, at(30, 20, 1), at(30, 20, 59))
		f.addPhone(t, "new", phoneA)
		f.runUntil(t, at(30, 21, 0), at(30, 23, 59))
		assert.Equal(t, []delivery{
			{phoneA, accessEnded, at(30, 20, 1)}, {phoneB, accessEnded, at(30, 20, 1)}, {phoneA, fullDay, at(30, 21, 0)},
		}, f.sender.deliveries)
		assert.Len(t, f.notices.sent, 1)
		assert.Empty(t, f.gateway.takeCalls(), "the notice was ready")
	})
	t.Run("for the phone that logs out", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.addPhone(t, "b", phoneB)
		f.gateway.during = map[string]func(){lastCall: func() {
			_ = f.phones.RemoveOfSession(t.Context(), []byte("a"))
			delete(f.sessions.rows, "a")
		}}

		f.runUntil(t, at(30, 20, 0), at(30, 23, 59))

		assert.Equal(t, []delivery{{phoneB, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
	})
	t.Run("because it expires", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.sessions.rows["a"] = at(30, 20, 0).Add(10 * time.Second)
		f.gateway.during = map[string]func(){lastCall: func() { f.clock.advance(20 * time.Second) }}

		f.runUntil(t, at(30, 20, 0), at(30, 20, 0))

		assert.Empty(t, f.sender.deliveries)
		assert.Empty(t, f.notices.sent)
	})
}

func TestMidnightDropsTheNotice(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.sender.err = errExpoDown
	require.NotEmpty(t, f.failures(t, at(30, 20, 0), at(30, 23, 59), errExpoDown))
	f.runUntil(t, at(31, 0, 0), at(31, 0, 5))

	f.sender.err = nil
	f.runUntil(t, at(31, 0, 6), at(31, 19, 59))
	assert.Empty(t, f.sender.deliveries)
	assert.Empty(t, f.notices.sent)

	f.generate(date(2026, time.December, 31), date(2026, time.December, 31), 20)
	f.measuredAt(at(31, 18, 40))
	f.runUntil(t, at(31, 20, 0), at(31, 23, 59))
	require.Len(t, f.sender.deliveries, 1)
	assert.Equal(t, "Hoje: 20,0 kWh", f.sender.deliveries[0].text.title, "not the one of the day before")
	assert.Equal(t, at(31, 20, 0), f.sender.deliveries[0].at, "without the wait of the day before")
}

func TestWithoutPhonesNothingIsRead(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.phones.rows = nil

	f.runUntil(t, at(30, 20, 0), at(30, 21, 59))
	assert.Empty(t, f.gateway.takeCalls())
	assert.Empty(t, f.notices.sent)
	f.addPhone(t, "b", phoneB)
	f.runUntil(t, at(30, 22, 0), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneB, fullDay, at(30, 22, 0)}}, f.sender.deliveries)
}

func TestEndedSessionIsToldOnce(t *testing.T) {
	newFixture := func(t *testing.T) *notifierFixture {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.clock.now = at(30, 15, 0)
		f.endSession(t, "a")
		return f
	}

	t.Run("and the phone is forgotten", func(t *testing.T) {
		f := newFixture(t)
		f.runUntil(t, at(30, 15, 0), at(31, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 0)}}, f.sender.deliveries)
		assert.Empty(t, f.phoneTokens())
		assert.Empty(t, f.gateway.takeCalls())
		assert.Empty(t, f.notices.sent)
	})
	t.Run("whatever Expo says about it", func(t *testing.T) {
		f := newFixture(t)
		f.sender.outcomes[phoneA] = PushOutcome{Problem: "MismatchSenderId"}
		f.runUntil(t, at(30, 20, 0), at(30, 20, 0))
		assert.Empty(t, f.phoneTokens())
	})
	t.Run("after Expo comes back", func(t *testing.T) {
		f := newFixture(t)
		f.sender.err = errExpoDown
		require.NotEmpty(t, f.failures(t, at(30, 20, 0), at(30, 20, 7), errExpoDown))
		assert.Equal(t, []string{phoneA}, f.phoneTokens())
		f.sender.err = nil
		f.runUntil(t, at(30, 20, 8), at(30, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 8)}}, f.sender.deliveries)
	})
	t.Run("while the database does not forget the phone", func(t *testing.T) {
		f := newFixture(t)
		f.phones.removeErr = errDatabaseDown
		f.failUntil(t, at(30, 20, 0), at(30, 20, 5), errDatabaseDown)
		f.phones.removeErr = nil
		f.runUntil(t, at(30, 20, 6), at(30, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 0)}}, f.sender.deliveries)
		assert.Empty(t, f.phoneTokens())

		f.addPhone(t, "a", phoneA)
		f.endSession(t, "a")
		f.runUntil(t, at(31, 0, 0), at(31, 23, 59))
		assert.Len(t, f.sender.deliveries, 2, "it is told again when another session ends")
	})
	t.Run("and again when another session ends", func(t *testing.T) {
		f := newFixture(t)
		f.runUntil(t, at(30, 23, 59), at(30, 23, 59))
		f.addPhone(t, "a", phoneA)
		f.endSession(t, "a")
		f.runUntil(t, at(31, 0, 0), at(31, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 23, 59)}, {phoneA, accessEnded, at(31, 20, 0)}}, f.sender.deliveries)
	})
}

func TestEachPhoneGetsItsOwnNotice(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.addPhone(t, "b", phoneB)
	f.endSession(t, "a")

	f.runUntil(t, at(30, 19, 58), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 0)}, {phoneB, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
	assert.Equal(t, []string{phoneB}, f.phoneTokens())
}

func TestLoginBeforeMidnightStillGetsTheDay(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.endSession(t, "a")
	f.runUntil(t, at(30, 20, 0), at(30, 21, 39))

	f.addPhone(t, "new", phoneA)
	f.runUntil(t, at(30, 21, 40), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 0)}, {phoneA, fullDay, at(30, 21, 40)}}, f.sender.deliveries)
}

func TestRefusedTokenEndsTheSessions(t *testing.T) {
	refused := map[string]error{"state": domain.ErrSessionExpired}

	t.Run("in the evening", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.gateway.failing = refused
		f.runUntil(t, at(30, 20, 0), at(30, 20, 0))
		assert.Empty(t, f.sessions.rows)
		assert.Empty(t, f.sender.deliveries)
		assert.Contains(t, f.log.String(), "session")

		f.runUntil(t, at(30, 20, 1), at(30, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(30, 20, 1)}}, f.sender.deliveries)
		assert.Equal(t, []string{"state"}, f.gateway.takeCalls())
		assert.Empty(t, f.notices.sent)
	})
	t.Run("in the morning, told in the evening", func(t *testing.T) {
		f := newNotifierFixture(t, newMonthlyWorld(t))
		f.gateway.failing = refused
		f.runUntil(t, at(32, 7, 0), at(32, 23, 59))
		assert.Equal(t, []delivery{{phoneA, accessEnded, at(32, 20, 0)}}, f.sender.deliveries)
		assert.Equal(t, []string{"state"}, f.gateway.takeCalls())
	})
}

func TestUnregisteredPhoneIsRemoved(t *testing.T) {
	t.Run("when sending", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.addPhone(t, "b", phoneB)
		f.sender.outcomes[phoneA] = PushOutcome{Unregistered: true}
		f.runUntil(t, at(30, 20, 0), at(30, 23, 59))
		assert.Equal(t, []delivery{{phoneB, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
		assert.Equal(t, []string{phoneB}, f.phoneTokens())
		assert.Len(t, f.notices.sent, 1)
	})
	t.Run("in the receipt", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.addPhone(t, "b", phoneB)
		f.sender.receipts["ticket-1"] = PushOutcome{Unregistered: true}
		f.sender.receipts["ticket-2"] = PushOutcome{}
		f.runUntil(t, at(30, 20, 0), at(30, 20, 15))
		assert.Equal(t, []string{phoneB}, f.phoneTokens())
		assert.Empty(t, f.notices.tickets)
	})
	t.Run("in the receipt, after the database comes back", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.sender.receipts["ticket-1"] = PushOutcome{Unregistered: true}
		f.phones.removeErr = errDatabaseDown
		f.runUntil(t, at(30, 20, 0), at(30, 20, 14))
		f.failUntil(t, at(30, 20, 15), at(30, 20, 16), errDatabaseDown)
		f.phones.removeErr = nil
		f.runUntil(t, at(30, 20, 17), at(30, 20, 17))
		assert.Empty(t, f.phoneTokens())
		assert.Empty(t, f.notices.tickets)
	})
}

// Nobody could get the notice, so who registers before midnight still does.
func TestNoticeForUnregisteredPhonesIsNotRecorded(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.sender.outcomes[phoneA] = PushOutcome{Unregistered: true}
	f.runUntil(t, at(30, 20, 0), at(30, 21, 59))
	assert.Empty(t, f.notices.sent)
	assert.Empty(t, f.phoneTokens())

	f.addPhone(t, "b", phoneB)
	f.runUntil(t, at(30, 22, 0), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneB, fullDay, at(30, 22, 0)}}, f.sender.deliveries)
	assert.Len(t, f.notices.sent, 1)
}

func TestOtherProblemsOfAPhoneGoToTheLog(t *testing.T) {
	assertLogged := func(t *testing.T, f *notifierFixture, code string) {
		t.Helper()
		assert.Equal(t, 1, strings.Count(f.log.String(), code), f.log.String())
		assert.NotContains(t, f.log.String(), "PushToken")
		assert.Equal(t, []string{phoneA}, f.phoneTokens(), "the phone stays")
		assert.Empty(t, f.notices.tickets)
	}

	t.Run("when sending", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		f.sender.outcomes[phoneA] = PushOutcome{Problem: "MismatchSenderId"}
		f.runUntil(t, at(30, 20, 0), at(30, 23, 59))
		assertLogged(t, f, "MismatchSenderId")
		assert.Contains(t, f.log.String(), "kind=daily")
		assert.Len(t, f.notices.sent, 1, "Expo accepted the request")
	})
	t.Run("in the receipt", func(t *testing.T) {
		f := newNotifierFixture(t, newDailyWorld(t))
		// The database does not keep the zone.
		f.notices.tickets = []PushTicket{{ID: "ticket", PushToken: phoneA, SentAt: at(30, 7, 0).UTC()}}
		f.sender.receipts["ticket"] = PushOutcome{Problem: "MessageRateExceeded"}
		f.runUntil(t, at(30, 7, 15), at(30, 7, 20))
		assertLogged(t, f, "MessageRateExceeded")
		assert.Contains(t, f.log.String(), "sent_at=2026-12-30T07:00:00.000-03:00", "the time tells which notice it was")
	})
}

func TestReceiptsAreAskedAfterFifteenMinutes(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))

	f.runUntil(t, at(30, 20, 0), at(30, 20, 14))
	assert.Empty(t, f.sender.asked)
	f.runUntil(t, at(30, 20, 15), at(30, 20, 17))
	assert.Equal(t, [][]string{{"ticket-1"}, {"ticket-1"}, {"ticket-1"}}, f.sender.asked)

	f.sender.receipts["ticket-1"] = PushOutcome{}
	f.runUntil(t, at(30, 20, 18), at(30, 23, 59))
	assert.Len(t, f.sender.asked, 4)
	assert.Empty(t, f.notices.tickets)
}

func TestReceiptsAreForgottenAfterADay(t *testing.T) {
	for name, failure := range map[string]error{"not ready": nil, "Expo is down": errExpoDown} {
		t.Run(name, func(t *testing.T) {
			f := newNotifierFixture(t, newDailyWorld(t))
			recent := PushTicket{ID: "recent", PushToken: phoneA, SentAt: at(29, 12, 0)}
			f.notices.tickets = []PushTicket{{ID: "old", PushToken: phoneA, SentAt: at(29, 11, 59)}, recent}
			f.sender.receiptErr = failure

			f.clock.now = at(30, 12, 0)
			require.ErrorIs(t, f.routine.Run(t.Context()), failure)

			assert.Equal(t, [][]string{{"recent"}}, f.sender.asked)
			assert.Equal(t, []PushTicket{recent}, f.notices.tickets)

			f.sender.receiptErr = nil
			f.runUntil(t, at(30, 12, 1), at(30, 12, 1))
			assert.Len(t, f.sender.asked, 1, "nothing left to ask")
			assert.Empty(t, f.notices.tickets)
		})
	}
}

func TestReceiptsAreAskedInParts(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	for i := range 1001 {
		id := fmt.Sprintf("ticket-%04d", i)
		f.notices.tickets = append(f.notices.tickets, PushTicket{ID: id, PushToken: phoneA, SentAt: at(30, 11, 0)})
		f.sender.receipts[id] = PushOutcome{}
	}

	f.runUntil(t, at(30, 12, 0), at(30, 12, 5))

	require.Len(t, f.sender.asked, 2)
	assert.Len(t, f.sender.asked[0], 1000)
	assert.Equal(t, []string{"ticket-1000"}, f.sender.asked[1])
}

func TestAcceptedNoticeIsNotSentAgain(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.notices.saveErr = errDatabaseDown
	f.failUntil(t, at(30, 20, 0), at(30, 20, 5), errDatabaseDown)

	f.notices.saveErr = nil
	f.runUntil(t, at(30, 20, 6), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
	assert.Equal(t, []sentNotice{{domain.NoticeDaily, december30, fullDay.title, at(30, 20, 0)}}, f.notices.sent)
	assert.Equal(t, 7, f.notices.saves, "nothing is saved after it is recorded")
}

func TestNoticeWithoutItsTicketsIsNotSentAgain(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.notices.ticketErr = errDatabaseDown
	f.failUntil(t, at(30, 20, 0), at(30, 20, 0), errDatabaseDown)

	f.runUntil(t, at(30, 20, 1), at(30, 23, 59))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 0)}}, f.sender.deliveries)
	assert.Len(t, f.notices.sent, 1)
}

// panickyTickets panics after a sending, when its tickets are saved.
type panickyTickets struct{ NoticeStore }

func (panickyTickets) SaveTickets(context.Context, []PushTicket) error { panic("tickets") }

func TestAcceptedNoticeIsNotSentAgainWhateverComesAfter(t *testing.T) {
	notices := map[string]struct {
		prepare func(t *testing.T, f *notifierFixture)
		text    noticeText
	}{
		"daily":  {func(*testing.T, *notifierFixture) {}, fullDay},
		"access": {func(t *testing.T, f *notifierFixture) { f.endSession(t, "a") }, accessEnded},
	}
	followUps := map[string]func(t *testing.T, f *notifierFixture){
		"fails": func(t *testing.T, f *notifierFixture) {
			f.notices.ticketErr = errDatabaseDown
			require.ErrorIs(t, f.routine.Run(t.Context()), errDatabaseDown)
			f.notices.ticketErr = nil
		},
		"panics": func(t *testing.T, f *notifierFixture) {
			f.routine.deps.Notices = panickyTickets{f.notices}
			require.Panics(t, func() { _ = f.routine.Run(t.Context()) })
			f.routine.deps.Notices = f.notices
		},
	}
	next := map[string]func(f *notifierFixture){
		"the next minute": func(*notifierFixture) {},
		"a restart":       func(f *notifierFixture) { f.routine = f.notifier() },
	}
	for name, notice := range notices {
		for problem, followUp := range followUps {
			for moment, comes := range next {
				t.Run(name+" "+problem+", then "+moment, func(t *testing.T) {
					f := newNotifierFixture(t, newDailyWorld(t))
					notice.prepare(t, f)
					followUp(t, f)
					comes(f)

					f.runUntil(t, at(30, 20, 1), at(30, 23, 59))

					assert.Equal(t, []delivery{{phoneA, notice.text, at(30, 20, 0)}}, f.sender.deliveries)
				})
			}
		}
	}
}

// Only the failures of Solarman have to wait.
func TestDatabaseFailureOfANoticeIsTriedAgainAtOnce(t *testing.T) {
	f := newNotifierFixture(t, newDailyWorld(t))
	f.gateway.failing = map[string]error{"day": errDatabaseDown}
	f.failUntil(t, at(30, 20, 0), at(30, 20, 1), errDatabaseDown)

	f.gateway.failing = nil
	f.runUntil(t, at(30, 20, 2), at(30, 20, 2))

	assert.Equal(t, []delivery{{phoneA, fullDay, at(30, 20, 2)}}, f.sender.deliveries)
}

func TestAFailureDoesNotStopTheOtherNotices(t *testing.T) {
	f := newNotifierFixture(t, newMonthlyWorld(t))
	f.addPhone(t, "b", phoneB)
	f.endSession(t, "b")
	january := date(2027, time.January, 1)
	f.generate(january, january, 12)
	f.measuredAt(at(32, 18, 40))
	f.notices.tickets = []PushTicket{{ID: "ticket", PushToken: phoneA, SentAt: at(32, 19, 0)}}
	f.sender.receiptErr = errExpoDown
	f.phones.removeErr = errors.New("the phone was not removed")
	f.gateway.failing = map[string]error{"month": errDatabaseDown}

	f.clock.now = at(32, 20, 0)
	err := f.routine.Run(t.Context())

	require.ErrorIs(t, err, errExpoDown)
	require.ErrorIs(t, err, f.phones.removeErr)
	require.ErrorIs(t, err, errDatabaseDown)
	assert.Equal(t, []delivery{
		{phoneB, accessEnded, at(32, 20, 0)},
		{phoneA, noticeText{"Hoje: 12,0 kWh", "Igual à média dos últimos 30 dias"}, at(32, 20, 0)},
	}, f.sender.deliveries)
}

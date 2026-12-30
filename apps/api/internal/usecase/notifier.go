package usecase

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type NotifierDeps struct {
	Plants   PlantStore
	Sessions SessionStore
	Devices  PushDeviceStore
	Notices  NoticeStore
	Sender   PushSender
	Writer   *NoticeWriter
	Clock    Clock
	Logger   *slog.Logger
}

// Notifier sends each notice once. What it keeps in memory is only what the stores do not know
// yet, so after a restart it goes on from them.
type Notifier struct {
	deps           NotifierDeps
	daily, monthly pendingNotice
	access         sendingPause
	told           []string // phones that got the access notice and were not removed yet
}

// pendingNotice is what is known about a notice that is not recorded yet.
type pendingNotice struct {
	period     domain.Date
	retryAt    time.Time      // when to read the figures again, after an incomplete answer
	notice     *domain.Notice // ready, but not recorded
	sending    sendingPause
	acceptedAt time.Time // zero while the push service has not accepted it
}

// sendingPause keeps a notice from being sent again right after a failure. The push service may
// have taken the message and failed only to answer, so each new try may show it once more.
type sendingPause struct {
	failures int
	until    time.Time
}

// schedule is when a notice may go out: today, from opensAt to midnight.
type schedule struct {
	kind       domain.NoticeKind
	period     domain.Date
	opensAt    time.Time
	lastTryAt  time.Time // from here on, it goes out with what there is
	retryAfter time.Duration
	write      func(ctx context.Context, period domain.Date, isLastTry bool) (*domain.Notice, error)
}

func NewNotifier(d NotifierDeps) *Notifier { return &Notifier{deps: d} }

// Run sends what should have gone out by now and did not. It is meant to run every minute, one at a time.
func (n *Notifier) Run(ctx context.Context) error {
	// The plant comes from the store because the access to Solarman may have ended.
	plant, _, found, err := n.deps.Plants.Get(ctx)
	if err != nil || !found {
		return err
	}
	now, loc := n.deps.Clock(), plant.Location()
	today := domain.DateOf(now, loc)
	daily := n.dailySchedule(today, loc)

	errs := []error{n.readReceipts(ctx, now, loc)}
	if !now.Before(daily.opensAt) {
		errs = append(errs, n.tellEndedSessions(ctx, now, today.AddDays(1).Start(loc)))
	}
	if today.Day == 1 {
		errs = append(errs, n.sendOnce(ctx, now, n.monthlySchedule(today, loc), &n.monthly))
	}
	errs = append(errs, n.sendOnce(ctx, now, daily, &n.daily))
	return errors.Join(errs...)
}

func (n *Notifier) dailySchedule(today domain.Date, loc *time.Location) schedule {
	return schedule{
		kind:    domain.NoticeDaily,
		period:  today,
		opensAt: clockTime(today, 20, 0, loc),
		// The quota of Solarman comes back at 21:00, and the next try may be some minutes later.
		lastTryAt:  clockTime(today, 21, 30, loc),
		retryAfter: 5 * time.Minute,
		write:      n.deps.Writer.Daily,
	}
}

// monthlySchedule is for the first day of a month, about the month before.
func (n *Notifier) monthlySchedule(today domain.Date, loc *time.Location) schedule {
	month := today.AddDays(-1)
	month.Day = 1
	return schedule{
		kind:      domain.NoticeMonthly,
		period:    month,
		opensAt:   clockTime(today, 7, 0, loc),
		lastTryAt: clockTime(today, 12, 0, loc),
		// The morning is long: every 5 minutes, incomplete answers could spend the quota.
		retryAfter: 15 * time.Minute,
		write:      n.deps.Writer.Monthly,
	}
}

func clockTime(day domain.Date, hour, minute int, loc *time.Location) time.Time {
	return time.Date(day.Year, day.Month, day.Day, hour, minute, 0, 0, loc)
}

// sendOnce sends the notice of the schedule and records it, unless this was done before.
func (n *Notifier) sendOnce(ctx context.Context, now time.Time, s schedule, p *pendingNotice) error {
	if now.Before(s.opensAt) {
		return nil
	}
	if p.period != s.period {
		*p = pendingNotice{period: s.period} // the window of the other one ended
	}
	if !p.acceptedAt.IsZero() {
		return n.record(ctx, p)
	}
	if now.Before(p.sending.until) {
		return nil
	}
	wasSent, err := n.deps.Notices.WasSent(ctx, s.kind, s.period)
	if err != nil || wasSent {
		return err
	}
	pushTokens, err := n.phones(ctx, true)
	if err != nil || len(pushTokens) == 0 {
		return err
	}
	if p.notice == nil {
		if err := n.write(ctx, now, s, p); err != nil || p.notice == nil {
			return err
		}
		// Solarman may take long to answer, and a phone that lost access meanwhile must not get the numbers.
		pushTokens, err = n.phones(ctx, true)
		if err != nil || len(pushTokens) == 0 {
			return err
		}
	}
	outcomes, err := n.send(ctx, now, *p.notice, pushTokens, &p.sending)
	if err != nil {
		return err
	}
	// It is recorded before anything else that may fail, to not go out again. If nobody could get
	// it, who registers before midnight still does.
	if slices.ContainsFunc(outcomes, func(o PushOutcome) bool { return !o.Unregistered }) {
		p.acceptedAt = now
		err = n.record(ctx, p)
	}
	return errors.Join(err, n.followUp(ctx, now, s.kind, pushTokens, outcomes))
}

// send must not be called before the end of the pause.
func (n *Notifier) send(
	ctx context.Context, now time.Time, notice domain.Notice, pushTokens []string, pause *sendingPause,
) ([]PushOutcome, error) {
	outcomes, err := n.deps.Sender.Send(ctx, notice, pushTokens)
	if err != nil {
		pause.failures++
		pause.until = now.Add(retryWait(pause.failures))
		return nil, fmt.Errorf("send the %s notice: %w", notice.Kind, err)
	}
	*pause = sendingPause{}
	return outcomes, nil
}

// write leaves the notice empty while something that may still come is missing.
func (n *Notifier) write(ctx context.Context, now time.Time, s schedule, p *pendingNotice) error {
	isLastTry := !now.Before(s.lastTryAt)
	if !isLastTry && now.Before(p.retryAt) {
		return nil
	}
	notice, err := s.write(ctx, s.period, isLastTry)
	if errors.Is(err, domain.ErrSessionExpired) {
		n.deps.Logger.WarnContext(ctx, "the access to Solarman ended, and so does every session")
		return n.deps.Sessions.DeleteAll(ctx)
	}
	if err != nil {
		return err
	}
	p.notice, p.retryAt = notice, now.Add(s.retryAfter)
	return nil
}

// record keeps the notice as pending when it fails, and the next run only tries to record it.
func (n *Notifier) record(ctx context.Context, p *pendingNotice) error {
	if err := n.deps.Notices.SaveSent(ctx, *p.notice, p.acceptedAt); err != nil {
		return err
	}
	*p = pendingNotice{}
	return nil
}

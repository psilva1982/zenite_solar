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

const (
	// receiptDelay is how long the push service may take to know whether a message arrived.
	receiptDelay = 15 * time.Minute
	// receiptTTL is how long it keeps the receipts.
	receiptTTL = 24 * time.Hour
	// maxReceipts is the most that it takes in one request.
	maxReceipts = 1000
)

// phones returns the push tokens of the phones whose session is valid at this moment, or of the
// ones whose session ended.
func (n *Notifier) phones(ctx context.Context, sessionValid bool) ([]string, error) {
	devices, err := n.deps.Devices.List(ctx, n.deps.Clock())
	if err != nil {
		return nil, err
	}
	var pushTokens []string
	for _, device := range devices {
		if device.SessionValid == sessionValid {
			pushTokens = append(pushTokens, device.PushToken)
		}
	}
	return pushTokens, nil
}

// tellEndedSessions asks for a new login on the phones without a session. Each one is told once,
// because it is removed right after.
func (n *Notifier) tellEndedSessions(ctx context.Context, now, midnight time.Time) error {
	ended, err := n.phones(ctx, false)
	if err != nil {
		return err
	}
	untold := slices.DeleteFunc(slices.Clone(ended), func(token string) bool { return slices.Contains(n.told, token) })
	if len(untold) == 0 {
		return n.removeTold(ctx, ended)
	}
	if now.Before(n.access.until) {
		return nil
	}
	text := accessText()
	notice := domain.Notice{Kind: domain.NoticeAccess, Title: text.title, Body: text.body, ExpiresAt: midnight}
	outcomes, err := n.send(ctx, now, notice, untold, &n.access)
	if err != nil {
		return err
	}
	// The phones go before anything else that may fail, to not be told again.
	err = n.removeTold(ctx, ended)
	return errors.Join(err, n.followUp(ctx, now, notice.Kind, untold, outcomes))
}

// removeTold keeps in memory the phones that it could not remove.
func (n *Notifier) removeTold(ctx context.Context, pushTokens []string) error {
	n.told = pushTokens
	var left []string
	var errs []error
	for _, token := range pushTokens {
		if err := n.deps.Devices.Remove(ctx, token); err != nil {
			left = append(left, token)
			errs = append(errs, err)
		}
	}
	n.told = left
	return errors.Join(errs...)
}

// followUp does what the push service says about each phone and keeps the tickets, whose receipts
// tell later whether the messages arrived.
func (n *Notifier) followUp(
	ctx context.Context, now time.Time, kind domain.NoticeKind, pushTokens []string, outcomes []PushOutcome,
) error {
	logger := n.deps.Logger.With("kind", kind)
	var tickets []PushTicket
	var errs []error
	for i, outcome := range outcomes {
		if outcome.TicketID != "" {
			tickets = append(tickets, PushTicket{ID: outcome.TicketID, PushToken: pushTokens[i], SentAt: now})
		}
		errs = append(errs, n.heed(ctx, logger, pushTokens[i], outcome))
	}
	logger.InfoContext(ctx, "notice sent", "phones", len(pushTokens), "accepted", len(tickets))
	return errors.Join(append(errs, n.deps.Notices.SaveTickets(ctx, tickets))...)
}

// heed removes a phone that no longer has the app. Any other refusal only goes to the log,
// without the push token.
func (n *Notifier) heed(ctx context.Context, logger *slog.Logger, pushToken string, o PushOutcome) error {
	if o.Problem != "" {
		logger.WarnContext(ctx, "the push service refused a message", "problem", o.Problem)
	}
	if o.Unregistered {
		return n.deps.Devices.Remove(ctx, pushToken)
	}
	return nil
}

// readReceipts asks whether the messages arrived, until there is an answer or it can no longer come.
func (n *Notifier) readReceipts(ctx context.Context, now time.Time, loc *time.Location) error {
	tickets, err := n.deps.Notices.Tickets(ctx, now.Add(-receiptDelay))
	if err != nil {
		return err
	}
	var settled, asked []string
	for _, ticket := range tickets {
		if now.Sub(ticket.SentAt) > receiptTTL {
			settled = append(settled, ticket.ID)
		} else if len(asked) < maxReceipts {
			asked = append(asked, ticket.ID)
		}
	}
	var receipts map[string]PushOutcome
	var errs []error
	if len(asked) > 0 {
		if receipts, err = n.deps.Sender.Receipts(ctx, asked); err != nil {
			errs = append(errs, fmt.Errorf("read the push receipts: %w", err))
		}
	}
	for _, ticket := range tickets {
		receipt, isReady := receipts[ticket.ID]
		if !isReady {
			continue
		}
		// The ticket does not have the kind of the notice, but the time tells it.
		logger := n.deps.Logger.With("sent_at", ticket.SentAt.In(loc))
		if err := n.heed(ctx, logger, ticket.PushToken, receipt); err != nil {
			errs = append(errs, err) // the ticket stays, to try again
			continue
		}
		settled = append(settled, ticket.ID)
	}
	if len(settled) > 0 {
		errs = append(errs, n.deps.Notices.ForgetTickets(ctx, settled))
	}
	return errors.Join(errs...)
}

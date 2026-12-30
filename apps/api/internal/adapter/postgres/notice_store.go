package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/postgres/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

type NoticeStore struct{ queries *gen.Queries }

func NewNoticeStore(pool *pgxpool.Pool) *NoticeStore {
	return &NoticeStore{queries: gen.New(pool)}
}

func (s *NoticeStore) WasSent(ctx context.Context, kind domain.NoticeKind, period domain.Date) (bool, error) {
	sent, err := s.queries.NoticeWasSent(ctx, gen.NoticeWasSentParams{Kind: string(kind), Period: fromDate(period)})
	if err != nil {
		return false, fmt.Errorf("check the %s notice: %w", kind, err)
	}
	return sent, nil
}

func (s *NoticeStore) SaveSent(ctx context.Context, n domain.Notice, at time.Time) error {
	err := s.queries.SaveNotice(ctx, gen.SaveNoticeParams{
		Kind: string(n.Kind), Period: fromDate(n.Period), Title: n.Title, SentAt: at,
	})
	if err != nil {
		return fmt.Errorf("save the %s notice: %w", n.Kind, err)
	}
	return nil
}

func (s *NoticeStore) SaveTickets(ctx context.Context, tickets []usecase.PushTicket) error {
	rows := make([]gen.InsertPushTicketsParams, len(tickets))
	for i, ticket := range tickets {
		rows[i] = gen.InsertPushTicketsParams{ID: ticket.ID, PushToken: ticket.PushToken, SentAt: ticket.SentAt}
	}
	if _, err := s.queries.InsertPushTickets(ctx, rows); err != nil {
		return fmt.Errorf("save the push tickets: %w", err)
	}
	return nil
}

func (s *NoticeStore) Tickets(ctx context.Context, sentUntil time.Time) ([]usecase.PushTicket, error) {
	rows, err := s.queries.ListPushTickets(ctx, sentUntil)
	if err != nil {
		return nil, fmt.Errorf("list the push tickets: %w", err)
	}
	tickets := make([]usecase.PushTicket, len(rows))
	for i, row := range rows {
		tickets[i] = usecase.PushTicket{ID: row.ID, PushToken: row.PushToken, SentAt: row.SentAt}
	}
	return tickets, nil
}

func (s *NoticeStore) ForgetTickets(ctx context.Context, ids []string) error {
	if err := s.queries.DeletePushTickets(ctx, ids); err != nil {
		return fmt.Errorf("forget the push tickets: %w", err)
	}
	return nil
}

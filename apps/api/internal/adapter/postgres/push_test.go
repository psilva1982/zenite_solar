package postgres

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

var (
	sessionA = []byte("session-a")
	sessionB = []byte("session-b")
)

func createSessions(t *testing.T, expiresAt time.Time, hashes ...[]byte) {
	t.Helper()
	store := NewSessionStore(pool)
	for _, hash := range hashes {
		require.NoError(t, store.Create(t.Context(), hash, instant, expiresAt))
	}
}

func requirePushDevices(t *testing.T, now time.Time, want ...usecase.PushDevice) {
	t.Helper()
	got, err := NewPushDeviceStore(pool).List(t.Context(), now)
	require.NoError(t, err)
	require.ElementsMatch(t, want, got)
}

func TestPushDeviceFollowsTheSession(t *testing.T) {
	resetDatabase(t)
	store := NewPushDeviceStore(pool)
	expiresAt := instant.Add(time.Hour)
	createSessions(t, expiresAt, sessionA)
	require.NoError(t, store.Register(t.Context(), sessionA, "token-a", instant))

	requirePushDevices(t, instant, usecase.PushDevice{PushToken: "token-a", SessionValid: true})
	// The session ends exactly when it expires, as for a request.
	requirePushDevices(t, expiresAt, usecase.PushDevice{PushToken: "token-a"})
	requirePushDevices(t, expiresAt.Add(time.Second), usecase.PushDevice{PushToken: "token-a"})

	require.NoError(t, NewSessionStore(pool).DeleteAll(t.Context()))

	requirePushDevices(t, instant, usecase.PushDevice{PushToken: "token-a"})
}

func TestRegisterAgainKeepsOnePhone(t *testing.T) {
	tests := []struct {
		name  string
		again []byte
		token string
		// The token of a second phone, on the other session, or empty.
		other string
		// The session of the phone that is left, to tell which registration survived.
		kept []byte
	}{
		{name: "same token in another session", again: sessionB, token: "token-a", kept: sessionB},
		{name: "new token in the same session", again: sessionA, token: "token-new", kept: sessionA},
		{
			name:  "token of one phone in the session of another",
			other: "token-b", again: sessionB, token: "token-a", kept: sessionB,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			resetDatabase(t)
			store := NewPushDeviceStore(pool)
			createSessions(t, instant.Add(time.Hour), sessionA, sessionB)
			require.NoError(t, store.Register(t.Context(), sessionA, "token-a", instant))
			if test.other != "" {
				require.NoError(t, store.Register(t.Context(), sessionB, test.other, instant))
			}

			require.NoError(t, store.Register(t.Context(), test.again, test.token, instant.Add(time.Minute)))

			requirePushDevices(t, instant, usecase.PushDevice{PushToken: test.token, SessionValid: true})
			require.NoError(t, store.RemoveOfSession(t.Context(), test.kept))
			requirePushDevices(t, instant)
		})
	}
}

func TestRegisterAtTheSameTime(t *testing.T) {
	resetDatabase(t)
	store := NewPushDeviceStore(pool)
	sessions := [][]byte{sessionA, sessionB}
	const calls, rounds = 8, 20

	for range rounds {
		start := make(chan struct{})
		errs := make(chan error, 2*calls)
		for i := range calls {
			// New tokens for one session, and one phone that moves between the two sessions.
			go func() {
				<-start
				errs <- store.Register(t.Context(), sessionA, fmt.Sprintf("token-%d", i), instant)
			}()
			go func() {
				<-start
				errs <- store.Register(t.Context(), sessions[i%2], "token-moving", instant)
			}()
		}
		close(start)
		for range 2 * calls {
			require.NoError(t, <-errs)
		}
	}

	// The last registrations of each session are the ones that stay.
	require.NoError(t, store.Register(t.Context(), sessionA, "token-a", instant))
	require.NoError(t, store.Register(t.Context(), sessionB, "token-moving", instant))
	requirePushDevices(t, instant,
		usecase.PushDevice{PushToken: "token-a"}, usecase.PushDevice{PushToken: "token-moving"})
}

func TestPushDevicesAreListedByRegistration(t *testing.T) {
	resetDatabase(t)
	store := NewPushDeviceStore(pool)
	require.NoError(t, store.Register(t.Context(), sessionA, "token-b", instant))
	require.NoError(t, store.Register(t.Context(), sessionB, "token-c", instant.Add(-time.Minute)))
	require.NoError(t, store.Register(t.Context(), []byte("session-c"), "token-a", instant))

	got, err := store.List(t.Context(), instant)

	require.NoError(t, err)
	require.Equal(t, []usecase.PushDevice{{PushToken: "token-c"}, {PushToken: "token-a"}, {PushToken: "token-b"}}, got)
}

func TestRemovePushDevice(t *testing.T) {
	resetDatabase(t)
	store := NewPushDeviceStore(pool)
	require.NoError(t, store.Register(t.Context(), sessionA, "token-a", instant))
	require.NoError(t, store.Register(t.Context(), sessionB, "token-b", instant))

	require.NoError(t, store.Remove(t.Context(), "token-a"))
	requirePushDevices(t, instant, usecase.PushDevice{PushToken: "token-b"})
	require.NoError(t, store.RemoveOfSession(t.Context(), sessionB))
	requirePushDevices(t, instant)

	require.NoError(t, store.Remove(t.Context(), "token-a"))
	require.NoError(t, store.RemoveOfSession(t.Context(), sessionB))
}

func TestNoticeIsSentOnce(t *testing.T) {
	resetDatabase(t)
	store := NewNoticeStore(pool)
	period := domain.Date{Year: 2026, Month: time.December, Day: 1}
	requireSent := func(kind domain.NoticeKind, day domain.Date, want bool) {
		t.Helper()
		sent, err := store.WasSent(t.Context(), kind, day)
		require.NoError(t, err)
		require.Equal(t, want, sent)
	}
	requireSent(domain.NoticeDaily, period, false)

	notice := domain.Notice{Kind: domain.NoticeDaily, Period: period, Title: "first"}
	require.NoError(t, store.SaveSent(t.Context(), notice, instant))

	requireSent(domain.NoticeDaily, period, true)
	requireSent(domain.NoticeDaily, domain.Date{Year: 2026, Month: time.December, Day: 2}, false)
	requireSent(domain.NoticeMonthly, period, false)

	notice.Title = "second"
	require.NoError(t, store.SaveSent(t.Context(), notice, instant.Add(time.Hour)))

	var title string
	var sentAt time.Time
	require.NoError(t, pool.QueryRow(t.Context(), "SELECT title, sent_at FROM notices").Scan(&title, &sentAt))
	require.Equal(t, "first", title)
	requireSameInstant(t, instant, sentAt)
}

func TestTickets(t *testing.T) {
	resetDatabase(t)
	store := NewNoticeStore(pool)
	require.NoError(t, store.SaveTickets(t.Context(), nil))
	require.NoError(t, store.SaveTickets(t.Context(), []usecase.PushTicket{
		{ID: "ticket-late", PushToken: "token-a", SentAt: instant.Add(time.Second)},
		{ID: "ticket-b", PushToken: "token-b", SentAt: instant},
		{ID: "ticket-a", PushToken: "token-a", SentAt: instant},
		{ID: "ticket-early", PushToken: "token-a", SentAt: instant.Add(-time.Minute)},
	}))
	requireTickets := func(sentUntil time.Time, ids ...string) []usecase.PushTicket {
		t.Helper()
		tickets, err := store.Tickets(t.Context(), sentUntil)
		require.NoError(t, err)
		got := []string{}
		for _, ticket := range tickets {
			got = append(got, ticket.ID)
		}
		require.Equal(t, append([]string{}, ids...), got)
		return tickets
	}

	tickets := requireTickets(instant, "ticket-early", "ticket-a", "ticket-b")
	require.Equal(t, "token-b", tickets[2].PushToken)
	requireSameInstant(t, instant, tickets[2].SentAt)

	require.NoError(t, store.ForgetTickets(t.Context(), nil))
	require.NoError(t, store.ForgetTickets(t.Context(), []string{}))
	requireTickets(instant, "ticket-early", "ticket-a", "ticket-b")

	require.NoError(t, store.ForgetTickets(t.Context(), []string{"ticket-early", "ticket-a", "ticket-b", "unknown"}))

	requireTickets(instant)
	requireTickets(instant.Add(time.Hour), "ticket-late")
}

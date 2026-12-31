package expo

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

var _ usecase.PushSender = (*Client)(nil)

const (
	tokenA = "ExponentPushToken[a]"
	tokenB = "ExponentPushToken[b]"
	tokenC = "ExponentPushToken[c]"
	tokenD = "ExponentPushToken[d]"
)

var (
	now      = time.Date(2026, time.December, 30, 20, 0, 0, 0, time.FixedZone("plant", -3*60*60))
	midnight = now.Add(4 * time.Hour)
)

type recordedRequest struct {
	method, path, contentType, body string
}

// fakeExpo gives the same answer to every request and records them.
func fakeExpo(t *testing.T, status int, answer string) (*Client, *[]recordedRequest) {
	t.Helper()
	var requests []recordedRequest
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		requests = append(requests, recordedRequest{r.Method, r.URL.Path, r.Header.Get("Content-Type"), string(body)})
		w.WriteHeader(status)
		_, _ = io.WriteString(w, answer)
	}))
	t.Cleanup(server.Close)
	return newTestClient(server.URL), &requests
}

func newTestClient(url string) *Client {
	return NewClient(url, http.DefaultClient, func() time.Time { return now })
}

func dailyNotice() domain.Notice {
	return domain.Notice{
		Kind:      domain.NoticeDaily,
		Period:    domain.Date{Year: 2026, Month: time.December, Day: 30},
		Title:     "Hoje: 9,4 kWh",
		Body:      "12% acima da média dos últimos 30 dias (8,4 kWh)",
		ExpiresAt: midnight,
	}
}

func okTickets(n int) string {
	return `{"data":[` + strings.TrimSuffix(strings.Repeat(`{"status":"ok","id":"t"},`, n), ",") + `]}`
}

func TestSendWritesTheMessage(t *testing.T) {
	monthly := domain.Notice{
		Kind:      domain.NoticeMonthly,
		Period:    domain.Date{Year: 2026, Month: time.December, Day: 1},
		Title:     "Dezembro",
		Body:      "Resumo",
		ExpiresAt: now.Add(90 * time.Second),
	}
	access := domain.Notice{Kind: domain.NoticeAccess, Title: "Acesso", ExpiresAt: now.Add(time.Hour + 999*time.Millisecond)}

	cases := []struct {
		name   string
		notice domain.Notice
		want   string
	}{
		{"daily", dailyNotice(), `[{"to":"ExponentPushToken[a]","title":"Hoje: 9,4 kWh",
			"body":"12% acima da média dos últimos 30 dias (8,4 kWh)",
			"channelId":"daily","tag":"daily-2026-12-30","priority":"high","ttl":14400,
			"data":{"period":"day","date":"2026-12-30"}}]`},
		{"monthly", monthly, `[{"to":"ExponentPushToken[a]","title":"Dezembro","body":"Resumo",
			"channelId":"monthly","tag":"monthly-2026-12","priority":"high","ttl":90,
			"data":{"period":"month","date":"2026-12"}}]`},
		{"access without body", access, `[{"to":"ExponentPushToken[a]","title":"Acesso",
			"channelId":"access","tag":"access","priority":"high","ttl":3600}]`},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			client, requests := fakeExpo(t, http.StatusOK, okTickets(1))

			_, err := client.Send(t.Context(), c.notice, []string{tokenA})

			require.NoError(t, err)
			require.Len(t, *requests, 1)
			got := (*requests)[0]
			assert.Equal(t, http.MethodPost, got.method)
			assert.Equal(t, "/send", got.path)
			assert.Equal(t, "application/json", got.contentType)
			assert.JSONEq(t, c.want, got.body)
		})
	}
}

func TestSendWritesOneMessagePerPhone(t *testing.T) {
	client, requests := fakeExpo(t, http.StatusOK, okTickets(2))

	_, err := client.Send(t.Context(), domain.Notice{Kind: domain.NoticeAccess, Title: "x", ExpiresAt: midnight},
		[]string{tokenA, tokenB})

	require.NoError(t, err)
	assert.JSONEq(t, `[
		{"to":"ExponentPushToken[a]","title":"x","channelId":"access","tag":"access","priority":"high","ttl":14400},
		{"to":"ExponentPushToken[b]","title":"x","channelId":"access","tag":"access","priority":"high","ttl":14400}
	]`, (*requests)[0].body)
}

func TestSendReadsTheTickets(t *testing.T) {
	client, _ := fakeExpo(t, http.StatusOK, `{"data":[
		{"status":"ok","id":"ticket-a"},
		{"status":"error","message":"\"ExponentPushToken[b]\" is not registered","details":{"error":"DeviceNotRegistered"}},
		{"status":"error","message":"wrong sender","details":{"error":"MismatchSenderId"}},
		{"status":"error","message":"something"}
	]}`)

	outcomes, err := client.Send(t.Context(), dailyNotice(), []string{tokenA, tokenB, tokenC, tokenD})

	require.NoError(t, err)
	assert.Equal(t, []usecase.PushOutcome{
		{TicketID: "ticket-a"},
		{Unregistered: true},
		{Problem: "MismatchSenderId"},
		{Problem: "unknown"},
	}, outcomes)
}

// Expo may have taken the messages, so a failure here would send them again.
func TestSendTakesAMalformedTicketAsAProblemOfItsPhone(t *testing.T) {
	client, _ := fakeExpo(t, http.StatusOK, `{"data":[
		{"status":"ok"},
		{"status":"ExponentPushToken[b]","id":"ticket-b"},
		{},
		{"status":"ok","id":"ticket-d"}
	]}`)

	outcomes, err := client.Send(t.Context(), dailyNotice(), []string{tokenA, tokenB, tokenC, tokenD})

	require.NoError(t, err)
	assert.Equal(t, []usecase.PushOutcome{
		{Problem: "malformed_ticket"},
		{Problem: "malformed_ticket"},
		{Problem: "malformed_ticket"},
		{TicketID: "ticket-d"},
	}, outcomes)
}

func TestSendFails(t *testing.T) {
	cases := []struct {
		name   string
		status int
		answer string
		says   string
	}{
		{"status 500", http.StatusInternalServerError, "ExponentPushToken[a]", "500"},
		{"refused request", http.StatusBadRequest,
			`{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS","message":"ExponentPushToken[a]"}]}`,
			"PUSH_TOO_MANY_EXPERIENCE_IDS"},
		{"errors with 200", http.StatusOK,
			`{"errors":[{"code":"TOO_MANY_REQUESTS","message":"ExponentPushToken[a]"}]}`, "TOO_MANY_REQUESTS"},
		{"status 500 with tickets", http.StatusInternalServerError, okTickets(2), "500"},
		{"HTML page", http.StatusOK, "<html>ExponentPushToken[a]</html>", "unreadable"},
		{"fewer tickets than phones", http.StatusOK, okTickets(1), "tickets"},
		{"more tickets than phones", http.StatusOK, okTickets(3), "tickets"},
		{"no data", http.StatusOK, `{}`, "unreadable"},
		{"null data", http.StatusOK, `{"data":null}`, "tickets"},
		{"data without a list", http.StatusOK, `{"data":{}}`, "unreadable"},
		{"answer over the limit", http.StatusOK, okTickets(2) + strings.Repeat(" ", 1<<20), "too large"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			client, _ := fakeExpo(t, c.status, c.answer)

			outcomes, err := client.Send(t.Context(), dailyNotice(), []string{tokenA, tokenB})

			require.ErrorContains(t, err, c.says)
			assert.NotContains(t, err.Error(), "ExponentPushToken")
			assert.Nil(t, outcomes)
		})
	}
}

func TestSendFailsWhenExpoIsDown(t *testing.T) {
	server := httptest.NewServer(http.NotFoundHandler())
	server.Close()

	_, err := newTestClient(server.URL).Send(t.Context(), dailyNotice(), []string{tokenA})

	require.Error(t, err)
	assert.NotContains(t, err.Error(), "ExponentPushToken")
}

func TestSendStopsWithTheContext(t *testing.T) {
	client, requests := fakeExpo(t, http.StatusOK, okTickets(1))
	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	_, err := client.Send(ctx, dailyNotice(), []string{tokenA})

	require.ErrorIs(t, err, context.Canceled)
	assert.Empty(t, *requests)
}

func TestSendDoesNotCallExpo(t *testing.T) {
	expired := dailyNotice()
	expired.ExpiresAt = now
	almostExpired := dailyNotice()
	almostExpired.ExpiresAt = now.Add(999 * time.Millisecond)

	cases := []struct {
		name   string
		notice domain.Notice
		phones []string
		says   string
	}{
		{"expired notice", expired, []string{tokenA}, "expired"},
		{"less than a second left", almostExpired, []string{tokenA}, "expired"},
		{"too many phones", dailyNotice(), slices.Repeat([]string{tokenA}, 101), "100"},
		{"no phone", dailyNotice(), nil, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			client, requests := fakeExpo(t, http.StatusOK, okTickets(1))

			outcomes, err := client.Send(t.Context(), c.notice, c.phones)

			if c.says == "" {
				require.NoError(t, err)
			} else {
				require.ErrorContains(t, err, c.says)
				assert.NotContains(t, err.Error(), "ExponentPushToken")
			}
			assert.Empty(t, outcomes)
			assert.Empty(t, *requests)
		})
	}
}

func TestSendTakesAHundredPhones(t *testing.T) {
	client, _ := fakeExpo(t, http.StatusOK, okTickets(100))

	outcomes, err := client.Send(t.Context(), dailyNotice(), slices.Repeat([]string{tokenA}, 100))

	require.NoError(t, err)
	assert.Len(t, outcomes, 100)
}

func TestReceipts(t *testing.T) {
	client, requests := fakeExpo(t, http.StatusOK, `{"data":{
		"a":{"status":"ok"},
		"b":{"status":"error","message":"ExponentPushToken[b]","details":{"error":"DeviceNotRegistered"}},
		"c":{"status":"error","details":{"error":"MessageRateExceeded"}},
		"d":{"status":"error"}
	}}`)

	receipts, err := client.Receipts(t.Context(), []string{"a", "b", "c", "d", "not-ready"})

	require.NoError(t, err)
	assert.Equal(t, map[string]usecase.PushOutcome{
		"a": {},
		"b": {Unregistered: true},
		"c": {Problem: "MessageRateExceeded"},
		"d": {Problem: "unknown"},
	}, receipts)
	require.Len(t, *requests, 1)
	got := (*requests)[0]
	assert.Equal(t, http.MethodPost, got.method)
	assert.Equal(t, "/getReceipts", got.path)
	assert.JSONEq(t, `{"ids":["a","b","c","d","not-ready"]}`, got.body)
}

func TestReceiptsFails(t *testing.T) {
	cases := []struct {
		name   string
		status int
		answer string
		says   string
	}{
		{"status 500", http.StatusInternalServerError, "", "500"},
		{"errors", http.StatusOK,
			`{"errors":[{"code":"PUSH_TOO_MANY_RECEIPTS","message":"ExponentPushToken[a]"}]}`, "PUSH_TOO_MANY_RECEIPTS"},
		{"unknown status", http.StatusOK, `{"data":{"a":{"status":"later"}}}`, "malformed"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			client, _ := fakeExpo(t, c.status, c.answer)

			receipts, err := client.Receipts(t.Context(), []string{"a"})

			require.ErrorContains(t, err, c.says)
			assert.NotContains(t, err.Error(), "ExponentPushToken")
			assert.Nil(t, receipts)
		})
	}
}

func TestReceiptsLimits(t *testing.T) {
	ids := make([]string, 1001)
	for i := range ids {
		ids[i] = fmt.Sprint(i)
	}
	client, requests := fakeExpo(t, http.StatusOK, `{"data":{}}`)

	none, err := client.Receipts(t.Context(), nil)
	require.NoError(t, err)
	assert.Empty(t, none)
	_, err = client.Receipts(t.Context(), ids)
	require.ErrorContains(t, err, "1000")
	assert.Empty(t, *requests)

	_, err = client.Receipts(t.Context(), ids[:1000])
	require.NoError(t, err)
	assert.Len(t, *requests, 1)
}

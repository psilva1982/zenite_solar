// Package expo sends notices to the phones through the Expo push service.
//
// Expo repeats the push token in the messages of its errors, so only the error codes are read.
package expo

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

const BaseURL = "https://exp.host/--/api/v2/push"

const (
	requestTimeout  = 10 * time.Second
	maxResponseSize = 1 << 20
	// The most that Expo takes in one request.
	maxMessages = 100
	maxReceipts = 1000
)

type Client struct {
	baseURL    string
	httpClient *http.Client
	clock      func() time.Time
}

func NewClient(baseURL string, httpClient *http.Client, clock func() time.Time) *Client {
	return &Client{baseURL: baseURL, httpClient: httpClient, clock: clock}
}

type message struct {
	To        string       `json:"to"`
	Title     string       `json:"title"`
	Body      string       `json:"body,omitempty"`
	ChannelID string       `json:"channelId"`
	Tag       string       `json:"tag"`
	Priority  string       `json:"priority"`
	TTL       int64        `json:"ttl"`
	Data      *messageData `json:"data,omitempty"`
}

// messageData tells the app which screen the notice opens.
type messageData struct {
	Period domain.Period `json:"period"`
	Date   string        `json:"date"`
}

// result is a push ticket or a push receipt: both report a failure in the same way.
type result struct {
	Status  string `json:"status"`
	ID      string `json:"id"`
	Details struct {
		Error string `json:"error"`
	} `json:"details"`
}

// Send returns an error only when no message can be taken as accepted.
func (c *Client) Send(ctx context.Context, n domain.Notice, pushTokens []string) ([]usecase.PushOutcome, error) {
	if len(pushTokens) == 0 {
		return nil, nil
	}
	if len(pushTokens) > maxMessages {
		return nil, fmt.Errorf("expo: %d messages, the limit is %d", len(pushTokens), maxMessages)
	}
	// Without a TTL Expo keeps the message for weeks, so an expired notice must not go out.
	ttl := int64(n.ExpiresAt.Sub(c.clock()) / time.Second)
	if ttl <= 0 {
		return nil, fmt.Errorf("expo: the %s notice has expired", n.Kind)
	}

	template := newMessage(n, ttl)
	messages := make([]message, len(pushTokens))
	for i, token := range pushTokens {
		messages[i] = template
		messages[i].To = token
	}
	var tickets []result
	if err := c.post(ctx, "/send", messages, &tickets); err != nil {
		return nil, err
	}
	if len(tickets) != len(messages) {
		return nil, fmt.Errorf("expo: /send: %d tickets for %d messages", len(tickets), len(messages))
	}

	outcomes := make([]usecase.PushOutcome, len(tickets))
	for i, ticket := range tickets {
		outcomes[i] = ticket.sent()
	}
	return outcomes, nil
}

// Receipts returns only the receipts that are ready, by ticket ID.
func (c *Client) Receipts(ctx context.Context, ticketIDs []string) (map[string]usecase.PushOutcome, error) {
	if len(ticketIDs) == 0 {
		return nil, nil
	}
	if len(ticketIDs) > maxReceipts {
		return nil, fmt.Errorf("expo: %d receipts, the limit is %d", len(ticketIDs), maxReceipts)
	}
	var receipts map[string]result
	if err := c.post(ctx, "/getReceipts", map[string][]string{"ids": ticketIDs}, &receipts); err != nil {
		return nil, err
	}

	outcomes := make(map[string]usecase.PushOutcome, len(receipts))
	for id, receipt := range receipts {
		outcome, err := receipt.outcome()
		if err != nil {
			return nil, fmt.Errorf("expo: /getReceipts: %w", err)
		}
		outcomes[id] = outcome
	}
	return outcomes, nil
}

func newMessage(n domain.Notice, ttl int64) message {
	kind := string(n.Kind)
	m := message{Title: n.Title, Body: n.Body, ChannelID: kind, Tag: kind, Priority: "high", TTL: ttl}
	switch n.Kind {
	case domain.NoticeDaily:
		m.Data = &messageData{Period: domain.PeriodDay, Date: n.Period.String()}
	case domain.NoticeMonthly:
		m.Data = &messageData{Period: domain.PeriodMonth, Date: n.Period.Start(time.UTC).Format("2006-01")}
	}
	if m.Data != nil {
		m.Tag += "-" + m.Data.Date
	}
	return m
}

// sent reads a push ticket. One that makes no sense is a problem of that phone only: Expo may have taken the messages, and
// a failure would send them again to every phone.
func (r result) sent() usecase.PushOutcome {
	outcome, err := r.outcome()
	if err != nil || r.Status == "ok" && r.ID == "" {
		return usecase.PushOutcome{Problem: "malformed_ticket"}
	}
	if r.Status == "ok" {
		outcome.TicketID = r.ID
	}
	return outcome
}

func (r result) outcome() (usecase.PushOutcome, error) {
	switch {
	case r.Status == "ok":
		return usecase.PushOutcome{}, nil
	case r.Status != "error":
		return usecase.PushOutcome{}, errors.New("malformed answer: unknown status")
	case r.Details.Error == "DeviceNotRegistered":
		return usecase.PushOutcome{Unregistered: true}, nil
	case r.Details.Error == "":
		return usecase.PushOutcome{Problem: "unknown"}, nil
	default:
		return usecase.PushOutcome{Problem: r.Details.Error}, nil
	}
}

// post sends the body and decodes the data of the answer. It never quotes either of them in an error.
func (c *Client) post(ctx context.Context, path string, body, data any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return fmt.Errorf("expo: encode %s request: %w", path, err)
	}
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()

	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("expo: build %s request: %w", path, err)
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := c.httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("expo: %s: %w", path, err)
	}
	defer func() { _ = response.Body.Close() }()

	content, err := io.ReadAll(io.LimitReader(response.Body, maxResponseSize+1))
	if err != nil {
		return fmt.Errorf("expo: read %s answer: %w", path, err)
	}
	if len(content) > maxResponseSize {
		return fmt.Errorf("expo: %s: answer too large", path)
	}

	var envelope struct {
		Data   json.RawMessage `json:"data"`
		Errors []struct {
			Code string `json:"code"`
		} `json:"errors"`
	}
	unreadable := json.Unmarshal(content, &envelope) != nil
	codes := make([]string, len(envelope.Errors))
	for i, e := range envelope.Errors {
		codes[i] = e.Code
	}
	if response.StatusCode != http.StatusOK || len(codes) > 0 {
		return fmt.Errorf("expo: %s: request refused with HTTP status %d, codes [%s]",
			path, response.StatusCode, strings.Join(codes, ", "))
	}
	if unreadable || json.Unmarshal(envelope.Data, data) != nil {
		return fmt.Errorf("expo: %s: unreadable answer", path)
	}
	return nil
}

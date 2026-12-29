// Package solarman talks to the Solarman OpenAPI and maps its data to the domain.
package solarman

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	requestTimeout  = 10 * time.Second
	maxResponseSize = 10 << 20
	maxAttempts     = 2
)

// BeforeRequest runs before every HTTP request, retries included. An error blocks the request.
type BeforeRequest func(ctx context.Context, login bool) error

type Client struct {
	baseURL    string
	appID      string
	appSecret  string
	httpClient *http.Client
	before     BeforeRequest
}

func NewClient(baseURL, appID, appSecret string, httpClient *http.Client, before BeforeRequest) *Client {
	if before == nil {
		before = func(context.Context, bool) error { return nil }
	}
	return &Client{baseURL: baseURL, appID: appID, appSecret: appSecret, httpClient: httpClient, before: before}
}

// apiError is a failure that Solarman reported in the response body.
type apiError struct {
	path string
	code string
	kind error
}

func (e *apiError) Error() string {
	return fmt.Sprintf("%s: solarman code %q: %v", e.path, e.code, e.kind)
}

func (e *apiError) Unwrap() error { return e.kind }

func (c *Client) token(ctx context.Context, email, password string) (json.RawMessage, error) {
	hash := sha256.Sum256([]byte(password))
	return c.send(ctx, request{
		path:  "/account/v1.0/token",
		query: url.Values{"appId": {c.appID}, "language": {"en"}},
		login: true,
		body: map[string]string{
			"appSecret": c.appSecret,
			"email":     email,
			"password":  hex.EncodeToString(hash[:]),
		},
	})
}

func (c *Client) post(ctx context.Context, accessToken, path string, body any) (json.RawMessage, error) {
	return c.send(ctx, request{
		path:        path,
		query:       url.Values{"language": {"en"}},
		accessToken: accessToken,
		body:        body,
	})
}

type request struct {
	path        string
	query       url.Values
	accessToken string
	login       bool
	body        any
}

func (c *Client) send(ctx context.Context, r request) (json.RawMessage, error) {
	payload, err := json.Marshal(r.body)
	if err != nil {
		return nil, fmt.Errorf("encode %s request: %w", r.path, err)
	}
	var lastErr error
	for range maxAttempts {
		if err := c.before(ctx, r.login); err != nil {
			return nil, fmt.Errorf("%s: %w", r.path, err)
		}
		raw, retry, err := c.attempt(ctx, r, payload)
		if err == nil {
			return raw, nil
		}
		lastErr = err
		if !retry || ctx.Err() != nil {
			break
		}
	}
	return nil, lastErr
}

func (c *Client) attempt(ctx context.Context, r request, payload []byte) (raw json.RawMessage, retry bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()

	httpRequest, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+r.path+"?"+r.query.Encode(), bytes.NewReader(payload))
	if err != nil {
		return nil, false, fmt.Errorf("%w: %s: cannot build the request", domain.ErrSolarmanUnavailable, r.path)
	}
	httpRequest.Header.Set("Content-Type", "application/json")
	if r.accessToken != "" {
		httpRequest.Header.Set("Authorization", "bearer "+r.accessToken)
	}

	response, err := c.httpClient.Do(httpRequest)
	if err != nil {
		return nil, true, unavailable(r.path, err)
	}
	defer func() { _ = response.Body.Close() }()

	content, err := io.ReadAll(io.LimitReader(response.Body, maxResponseSize))
	if err != nil {
		return nil, true, unavailable(r.path, err)
	}
	if response.StatusCode >= http.StatusInternalServerError {
		return nil, true, fmt.Errorf("%w: %s: HTTP status %d", domain.ErrSolarmanUnavailable, r.path, response.StatusCode)
	}
	if err := checkEnvelope(content, r, response.StatusCode); err != nil {
		return nil, false, err
	}
	return content, false, nil
}

// unavailable drops the *url.Error wrapper, whose text includes the URL and therefore the App ID.
func unavailable(path string, err error) error {
	var urlErr *url.Error
	if errors.As(err, &urlErr) {
		err = urlErr.Err
	}
	return fmt.Errorf("%w: %s: %w", domain.ErrSolarmanUnavailable, path, err)
}

// checkEnvelope finds the errors that Solarman sends with HTTP status 200.
func checkEnvelope(content []byte, r request, status int) error {
	var envelope struct {
		Success bool            `json:"success"`
		Code    json.RawMessage `json:"code"`
	}
	if err := json.Unmarshal(content, &envelope); err != nil {
		return fmt.Errorf("%w: %s: unreadable response with HTTP status %d", domain.ErrSolarmanUnavailable, r.path, status)
	}
	if envelope.Success {
		return nil
	}
	code := strings.Trim(string(envelope.Code), `"`)
	return &apiError{path: r.path, code: code, kind: errorKind(code, r.login)}
}

func errorKind(code string, login bool) error {
	switch code {
	case "2101010":
		return domain.ErrQuotaExhausted
	case "2101009":
		return domain.ErrCapabilityLocked
	case "2101017", "2101019", "2101025", "2101028":
		if login {
			return domain.ErrInvalidCredentials
		}
		return domain.ErrSessionExpired
	default:
		return domain.ErrSolarmanUnavailable
	}
}

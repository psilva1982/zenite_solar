package solarman

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type recordedRequest struct {
	method, path, authorization string
	query                       map[string][]string
	body                        map[string]any
}

type response struct {
	status int
	body   string
}

// fakeSolarman answers with the given responses in order, repeating the last one.
func fakeSolarman(t *testing.T, responses ...response) (*httptest.Server, *[]recordedRequest) {
	t.Helper()
	var requests []recordedRequest
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		var body map[string]any
		_ = json.Unmarshal(raw, &body)
		answer := responses[min(len(requests), len(responses)-1)]
		requests = append(requests, recordedRequest{r.Method, r.URL.Path, r.Header.Get("Authorization"), r.URL.Query(), body})
		w.WriteHeader(answer.status)
		_, _ = io.WriteString(w, answer.body)
	}))
	t.Cleanup(server.Close)
	return server, &requests
}

const okBody = `{"code":null,"msg":null,"success":true}`

func newTestClient(url string, before BeforeRequest) *Client {
	return NewClient(url, "app-id", "app-secret", http.DefaultClient, before)
}

func TestTokenSendsHashedPassword(t *testing.T) {
	server, requests := fakeSolarman(t, response{200, `{"success":true,"access_token":"abc"}`})

	raw, err := newTestClient(server.URL, nil).token(t.Context(), "me@example.com", "secret")

	require.NoError(t, err)
	assert.JSONEq(t, `{"success":true,"access_token":"abc"}`, string(raw))
	require.Len(t, *requests, 1)
	got := (*requests)[0]
	assert.Equal(t, http.MethodPost, got.method)
	assert.Equal(t, "/account/v1.0/token", got.path)
	assert.Equal(t, map[string][]string{"appId": {"app-id"}, "language": {"en"}}, got.query)
	assert.Equal(t, map[string]any{
		"appSecret": "app-secret",
		"email":     "me@example.com",
		"password":  "2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b",
	}, got.body)
}

func TestPostSendsBearer(t *testing.T) {
	server, requests := fakeSolarman(t, response{200, okBody})

	_, err := newTestClient(server.URL, nil).post(t.Context(), "abc", "/station/v1.0/list", map[string]any{"page": 1})

	require.NoError(t, err)
	got := (*requests)[0]
	assert.Equal(t, "/station/v1.0/list", got.path)
	assert.Equal(t, "bearer abc", got.authorization)
	assert.Equal(t, map[string][]string{"language": {"en"}}, got.query)
	assert.Equal(t, map[string]any{"page": 1.0}, got.body)
}

func TestErrorInHTTP200(t *testing.T) {
	cases := []struct {
		code        string
		login, post error
	}{
		{"2101010", domain.ErrQuotaExhausted, domain.ErrQuotaExhausted},
		{"2101009", domain.ErrCapabilityLocked, domain.ErrCapabilityLocked},
		{"2101017", domain.ErrInvalidCredentials, domain.ErrSessionExpired},
		{"2101019", domain.ErrInvalidCredentials, domain.ErrSessionExpired},
		{"2101025", domain.ErrInvalidCredentials, domain.ErrSessionExpired},
		{"2101028", domain.ErrInvalidCredentials, domain.ErrSessionExpired},
		{"2101002", domain.ErrSolarmanUnavailable, domain.ErrSolarmanUnavailable},
	}
	for _, tc := range cases {
		t.Run(tc.code, func(t *testing.T) {
			server, requests := fakeSolarman(t, response{200, `{"code":"` + tc.code + `","msg":"x","success":false}`})
			client := newTestClient(server.URL, nil)

			_, loginErr := client.token(t.Context(), "me@example.com", "secret")
			_, postErr := client.post(t.Context(), "abc", "/x", nil)

			require.ErrorIs(t, loginErr, tc.login)
			require.ErrorIs(t, postErr, tc.post)
			assert.ErrorContains(t, postErr, tc.code)
			assert.Len(t, *requests, 2, "business errors must not be retried")
		})
	}
}

func TestRetriesOnceOn5xx(t *testing.T) {
	server, requests := fakeSolarman(t, response{503, ""}, response{200, okBody})
	reserved := 0
	client := newTestClient(server.URL, func(context.Context, bool) error { reserved++; return nil })

	_, err := client.post(t.Context(), "abc", "/x", nil)

	require.NoError(t, err)
	assert.Len(t, *requests, 2)
	assert.Equal(t, 2, reserved)
}

func TestGivesUpAfterSecond5xx(t *testing.T) {
	server, requests := fakeSolarman(t, response{503, ""})

	_, err := newTestClient(server.URL, nil).post(t.Context(), "abc", "/x", nil)

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
	assert.Len(t, *requests, 2)
}

func TestUnreadableBodyIsUnavailable(t *testing.T) {
	server, _ := fakeSolarman(t, response{200, "<html>maintenance</html>"})

	_, err := newTestClient(server.URL, nil).post(t.Context(), "abc", "/x", nil)

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
}

func TestBeforeRequestBlocks(t *testing.T) {
	server, requests := fakeSolarman(t, response{200, okBody})
	var logins []bool
	client := newTestClient(server.URL, func(_ context.Context, login bool) error {
		logins = append(logins, login)
		return domain.ErrQuotaExhausted
	})

	_, postErr := client.post(t.Context(), "abc", "/x", nil)
	_, loginErr := client.token(t.Context(), "me@example.com", "secret")

	require.ErrorIs(t, postErr, domain.ErrQuotaExhausted)
	require.ErrorIs(t, loginErr, domain.ErrQuotaExhausted)
	assert.Empty(t, *requests)
	assert.Equal(t, []bool{false, true}, logins)
}

func TestErrorsHideSecrets(t *testing.T) {
	server, _ := fakeSolarman(t, response{200, okBody})
	server.Close()
	client := newTestClient(server.URL, nil)

	_, loginErr := client.token(t.Context(), "me@example.com", "secret")
	_, postErr := client.post(t.Context(), "access-abc", "/x", nil)

	require.ErrorIs(t, loginErr, domain.ErrSolarmanUnavailable)
	require.ErrorIs(t, postErr, domain.ErrSolarmanUnavailable)
	for _, secret := range []string{"app-id", "app-secret", "secret", "me@example.com", "access-abc"} {
		assert.NotContains(t, loginErr.Error(), secret)
		assert.NotContains(t, postErr.Error(), secret)
	}
}

package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

func sessionCookie(t *testing.T, response *httptest.ResponseRecorder) *http.Cookie {
	t.Helper()
	cookies := response.Result().Cookies() //nolint:bodyclose // the recorder has nothing to close
	require.Len(t, cookies, 1)
	return cookies[0]
}

func TestWebLoginSetsCookie(t *testing.T) {
	response := newApp().do(t, newRequest("POST", "/v1/sessions", loginBody("web")))

	require.Equal(t, http.StatusCreated, response.Code)
	assert.NotContains(t, response.Body.String(), validToken)
	cookie := sessionCookie(t, response)
	assert.Equal(t, "zenite_session", cookie.Name)
	assert.Equal(t, validToken, cookie.Value)
	assert.True(t, cookie.HttpOnly)
	assert.True(t, cookie.Secure)
	assert.Equal(t, http.SameSiteStrictMode, cookie.SameSite)
	assert.Equal(t, "/", cookie.Path)
	assert.Empty(t, cookie.Domain)
	assert.Equal(t, expiresAt, cookie.Expires)
}

func TestMobileLoginReturnsToken(t *testing.T) {
	response := newApp().do(t, newRequest("POST", "/v1/sessions", loginBody("mobile")))

	require.Equal(t, http.StatusCreated, response.Code)
	assert.Contains(t, response.Body.String(), validToken)
	assert.Empty(t, response.Header().Values("Set-Cookie"))
}

func TestCookieSecureFalse(t *testing.T) {
	a := newApp()
	a.insecure = true

	cookie := sessionCookie(t, a.do(t, newRequest("POST", "/v1/sessions", loginBody("web"))))

	assert.False(t, cookie.Secure)
	assert.True(t, cookie.HttpOnly)
}

func TestAuthenticatesByCookieAndBearer(t *testing.T) {
	cases := map[string]struct {
		cookie, authorization string
		want                  int
	}{
		"cookie":                    {validToken, "", 200},
		"bearer":                    {"", "Bearer " + validToken, 200},
		"lowercase scheme":          {"", "bearer " + validToken, 200},
		"bearer wins":               {"old", "Bearer " + validToken, 200},
		"wrong bearer still wins":   {validToken, "Bearer old", 401},
		"another scheme is ignored": {validToken, "Basic abc", 200},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			r := newRequest("GET", "/v1/sessions/current", "")
			if tc.cookie != "" {
				r.AddCookie(&http.Cookie{Name: "zenite_session", Value: tc.cookie})
			}
			if tc.authorization != "" {
				r.Header.Set("Authorization", tc.authorization)
			}

			assert.Equal(t, tc.want, newApp().do(t, r).Code)
		})
	}
}

func TestMissingSession(t *testing.T) {
	a := newApp()
	for _, r := range []*http.Request{
		newRequest("GET", "/v1/sessions/current", ""),
		newRequest("DELETE", "/v1/sessions/current", ""),
		newRequest("PUT", "/v1/sessions/current/push-device", `{"pushToken":"ExponentPushToken[a]"}`),
		newRequest("GET", "/v1/overview", ""),
		newRequest("GET", "/v1/generation?period=day", ""),
		newRequest("GET", "/v1/inverter", ""),
		newRequest("GET", "/v1/alerts", ""),
		newRequest("GET", "/v1/settings", ""),
		newRequest("PUT", "/v1/settings", `{"tariffPerKwh":1,"refreshIntervalMinutes":5}`),
		newRequest("GET", "/v1/unknown", ""),
		newRequest("GET", "/v1/sessions", ""),
	} {
		requireProblem(t, a.do(t, r), http.StatusUnauthorized, "session_expired")
	}
	assert.Equal(t, http.StatusOK, a.do(t, newRequest("GET", "/healthz", "")).Code)
}

func TestLogoutClearsCookie(t *testing.T) {
	a := newApp()

	response := a.do(t, authorized("DELETE", "/v1/sessions/current", ""))

	require.Equal(t, http.StatusNoContent, response.Code)
	assert.Equal(t, []string{validToken}, a.sessions.loggedOut)
	assert.Contains(t, response.Header().Get("Set-Cookie"), "Max-Age=0")
	cookie := sessionCookie(t, response)
	assert.Equal(t, "zenite_session", cookie.Name)
	assert.Empty(t, cookie.Value)
	assert.Equal(t, "/", cookie.Path)
}

func TestUnknownOriginRejected(t *testing.T) {
	const settings = `{"tariffPerKwh":1.1,"refreshIntervalMinutes":10}`
	for origin, want := range map[string]int{
		"https://evil.example": 403, "null": 403, "http://localhost:8081.evil.example": 403, "": 200, webOrigin: 200,
	} {
		t.Run(origin, func(t *testing.T) {
			a := newApp()
			r := authorized("PUT", "/v1/settings", settings)
			if origin != "" {
				r.Header.Set("Origin", origin)
			}

			response := a.do(t, r)

			if want == http.StatusOK {
				assert.Equal(t, want, response.Code)
				return
			}
			requireProblem(t, response, want, "origin_not_allowed")
			assert.Empty(t, response.Header().Get("Access-Control-Allow-Origin"))
			assert.InDelta(t, 0.95, a.settings.value.TariffPerKWh, 1e-9, "nothing changed")
		})
	}
}

func TestLoginFromUnknownOriginRejected(t *testing.T) {
	a := newApp()
	r := newRequest("POST", "/v1/sessions", loginBody("web"))
	r.Header.Set("Origin", "https://evil.example")

	requireProblem(t, a.do(t, r), http.StatusForbidden, "origin_not_allowed")
	assert.Empty(t, a.login.email)
}

func TestCORSPreflight(t *testing.T) {
	preflight := func(origin string) http.Header {
		r := newRequest("OPTIONS", "/v1/settings", "")
		r.Header.Set("Origin", origin)
		r.Header.Set("Access-Control-Request-Method", "PUT")
		r.Header.Set("Access-Control-Request-Headers", "content-type")
		return newApp().do(t, r).Header()
	}

	allowed := preflight(webOrigin)
	assert.Equal(t, webOrigin, allowed.Get("Access-Control-Allow-Origin"))
	assert.Equal(t, "true", allowed.Get("Access-Control-Allow-Credentials"))
	assert.Equal(t, "PUT", allowed.Get("Access-Control-Allow-Methods"))
	assert.Empty(t, preflight("https://evil.example").Get("Access-Control-Allow-Origin"))
}

func TestCORSAppliesToErrors(t *testing.T) {
	r := newRequest("GET", "/v1/overview", "")
	r.Header.Set("Origin", webOrigin)

	response := newApp().do(t, r)

	assert.Equal(t, http.StatusUnauthorized, response.Code)
	assert.Equal(t, webOrigin, response.Header().Get("Access-Control-Allow-Origin"), "the browser hides the error otherwise")
}

func TestLoginRateLimit(t *testing.T) {
	synctest.Test(t, func(t *testing.T) { // the fake clock starts at the beginning of a minute
		router := newApp().router(t)
		login := func(address string) *httptest.ResponseRecorder {
			r := newRequest("POST", "/v1/sessions", loginBody("mobile"))
			r.RemoteAddr = address
			r.Header.Set("X-Forwarded-For", time.Now().String()) // must not reset the limit
			response := httptest.NewRecorder()
			router.ServeHTTP(response, r)
			return response
		}
		for range 5 {
			require.Equal(t, http.StatusCreated, login("192.0.2.1:1000").Code)
		}

		requireProblem(t, login("192.0.2.1:2000"), http.StatusTooManyRequests, "too_many_attempts")
		assert.Equal(t, http.StatusCreated, login("192.0.2.2:1000").Code)

		response := httptest.NewRecorder()
		r := authorized("GET", "/v1/settings", "")
		r.RemoteAddr = "192.0.2.1:3000"
		router.ServeHTTP(response, r)
		assert.Equal(t, http.StatusOK, response.Code, "only logins are limited")

		time.Sleep(2 * time.Minute)
		assert.Equal(t, http.StatusCreated, login("192.0.2.1:1000").Code)
	})
}

func TestLoginRateLimitPerVisitorBehindProxy(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		a.clientIPHeader = visitorHeader
		router := a.router(t)
		login := func(visitor string) *httptest.ResponseRecorder {
			r := newRequest("POST", "/v1/sessions", loginBody("mobile"))
			r.RemoteAddr = "172.18.0.2:1000" // the proxy, the same for everybody
			r.Header.Set(visitorHeader, visitor)
			response := httptest.NewRecorder()
			router.ServeHTTP(response, r)
			return response
		}
		for range 5 {
			require.Equal(t, http.StatusCreated, login("203.0.113.7").Code)
		}

		requireProblem(t, login("203.0.113.7"), http.StatusTooManyRequests, "too_many_attempts")
		assert.Equal(t, http.StatusCreated, login("203.0.113.8").Code)
	})
}

// visitor sends requests through a proxy, always from the same address and never over the limit per minute.
type visitor struct {
	address string
	router  http.Handler
}

func (v visitor) send(r *http.Request) *httptest.ResponseRecorder {
	time.Sleep(20 * time.Second) // of the fake clock
	r.RemoteAddr = "172.18.0.2:1000"
	r.Header.Set(visitorHeader, v.address)
	response := httptest.NewRecorder()
	v.router.ServeHTTP(response, r)
	return response
}

func (v visitor) login() *httptest.ResponseRecorder {
	return v.send(newRequest("POST", "/v1/sessions", loginBody("mobile")))
}

func newVisitors(t *testing.T, a *app) (first, second visitor) {
	a.clientIPHeader = visitorHeader
	router := a.router(t)
	return visitor{guesser, router}, visitor{owner, router}
}

func TestTenWrongPasswordsBlockTheLogin(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		wrong, other := newVisitors(t, a)
		a.login.err = domain.ErrInvalidCredentials
		for range 10 {
			requireProblem(t, wrong.login(), http.StatusUnauthorized, "invalid_credentials")
		}

		*a.login = fakeLogin{} // from here on, the password is right
		response := wrong.login()
		requireProblem(t, response, http.StatusTooManyRequests, "login_blocked")
		assert.Empty(t, a.login.email, "a blocked login must not reach Solarman")
		seconds, err := strconv.Atoi(response.Header().Get("Retry-After"))
		require.NoError(t, err)
		assert.Equal(t, 3600-20, seconds)

		assert.Equal(t, http.StatusCreated, other.login().Code)

		time.Sleep(time.Hour)
		assert.Equal(t, http.StatusCreated, wrong.login().Code)
	})
}

func TestBlockedAddressKeepsItsSessions(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		home, _ := newVisitors(t, a)
		a.login.err = domain.ErrInvalidCredentials
		for range 10 {
			home.login()
		}
		requireProblem(t, home.login(), http.StatusTooManyRequests, "login_blocked")

		assert.Equal(t, http.StatusOK, home.send(authorized("GET", "/v1/settings", "")).Code)
	})
}

func TestOnlyWrongCredentialsCount(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		home, _ := newVisitors(t, a)
		for _, cause := range []error{domain.ErrSolarmanUnavailable, domain.ErrSessionExpired} {
			a.login.err = cause
			for range 10 {
				home.login()
			}
		}
		for range 10 {
			home.send(newRequest("POST", "/v1/sessions", `{"email":"me@example.com"}`))
		}

		a.login.err = nil
		assert.Equal(t, http.StatusCreated, home.login().Code)
	})
}

func TestLoginClearsTheFailures(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		home, _ := newVisitors(t, a)
		for range 2 {
			a.login.err = domain.ErrInvalidCredentials
			for range 9 {
				require.Equal(t, http.StatusUnauthorized, home.login().Code)
			}
			a.login.err = nil
			require.Equal(t, http.StatusCreated, home.login().Code)
		}
	})
}

// leavingLogin answers like Solarman to someone who closes the connection before the answer.
type leavingLogin struct {
	leave context.CancelFunc
	calls int
}

func (l *leavingLogin) Execute(ctx context.Context, _, _ string) (usecase.IssuedSession, error) {
	l.calls++
	l.leave()
	if ctx.Err() != nil {
		return usecase.IssuedSession{}, ctx.Err()
	}
	return usecase.IssuedSession{}, domain.ErrInvalidCredentials
}

func TestLeavingDoesNotHideWrongPasswords(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		login := &leavingLogin{}
		router, err := NewRouter(Deps{Login: login, ClientIPHeader: visitorHeader, Logger: slog.New(slog.DiscardHandler)})
		require.NoError(t, err)
		wrong := visitor{guesser, router}

		for range 12 {
			ctx, cancel := context.WithCancel(t.Context())
			login.leave = cancel
			wrong.send(newRequest("POST", "/v1/sessions", loginBody("mobile")).WithContext(ctx))
		}

		assert.Equal(t, 10, login.calls)
	})
}

func TestBlockIsLoggedWithoutCredentials(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		a := newApp()
		wrong, _ := newVisitors(t, a)
		a.login.err = domain.ErrInvalidCredentials
		for range 12 {
			wrong.login()
		}

		assert.Equal(t, 1, strings.Count(a.log.String(), `"level":"WARN","msg":"Login blocked"`))
		assert.NotContains(t, a.log.String(), "me@example.com")
		assert.NotContains(t, a.log.String(), "hunter2")
	})
}

func TestExpiredSolarmanTokenRevokesSessions(t *testing.T) {
	a := newApp()
	a.overview.err = domain.ErrSessionExpired

	requireProblem(t, a.do(t, authorized("GET", "/v1/overview", "")), http.StatusUnauthorized, "session_expired")
	assert.Equal(t, 1, a.sessions.revoked)
}

func TestUnknownTokenDoesNotRevoke(t *testing.T) {
	a := newApp()
	r := newRequest("GET", "/v1/overview", "")
	r.Header.Set("Authorization", "Bearer guess")

	requireProblem(t, a.do(t, r), http.StatusUnauthorized, "session_expired")
	assert.Zero(t, a.sessions.revoked)
}

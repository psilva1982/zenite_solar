package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/synctest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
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

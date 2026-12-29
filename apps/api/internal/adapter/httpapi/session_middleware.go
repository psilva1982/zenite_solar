package httpapi

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/httprate"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	sessionCookieName  = "zenite_session"
	loginsPerMinute    = 5
	bearerScheme       = "Bearer "
	deleteCookieMaxAge = -1 // http.Cookie writes it as Max-Age=0
)

// currentSession is what the session middleware leaves in the context.
type currentSession struct {
	domain.Session
	token string
}

type sessionKey struct{}

func sessionFrom(ctx context.Context) currentSession {
	session, _ := ctx.Value(sessionKey{}).(currentSession)
	return session
}

func isLogin(r *http.Request) bool {
	return r.Method == http.MethodPost && r.URL.Path == basePath+"/sessions"
}

// authenticate requires a valid session on every route except the login.
func (s *server) authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if isLogin(r) {
			next.ServeHTTP(w, r)
			return
		}
		token := requestToken(r)
		session, err := s.Sessions.Authenticate(r.Context(), token)
		if errors.Is(err, domain.ErrSessionExpired) {
			// Not s.fail, which would end every session because of one unknown token.
			writeProblem(w, http.StatusUnauthorized, codeSessionExpired)
			return
		}
		if err != nil {
			s.fail(w, r, err)
			return
		}
		ctx := context.WithValue(r.Context(), sessionKey{}, currentSession{Session: session, token: token})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// requestToken prefers the header of the mobile app over the cookie of the web app.
func requestToken(r *http.Request) string {
	header := r.Header.Get("Authorization")
	if len(header) > len(bearerScheme) && strings.EqualFold(header[:len(bearerScheme)], bearerScheme) {
		return header[len(bearerScheme):]
	}
	if cookie, err := r.Cookie(sessionCookieName); err == nil {
		return cookie.Value
	}
	return ""
}

// limitLogins slows down password guessing. It uses the address of the connection, because
// clients can forge the headers that carry another one.
func limitLogins() func(http.Handler) http.Handler {
	limiter := httprate.LimitBy(loginsPerMinute, time.Minute,
		func(r *http.Request) (string, error) {
			host, _, err := net.SplitHostPort(r.RemoteAddr)
			return httprate.CanonicalizeIP(host), err
		},
		httprate.WithLimitHandler(func(w http.ResponseWriter, _ *http.Request) {
			writeProblem(w, http.StatusTooManyRequests, codeTooManyAttempts)
		}),
	)
	return func(next http.Handler) http.Handler {
		limited := limiter(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isLogin(r) {
				limited.ServeHTTP(w, r)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func (s *server) sessionCookie(token string, expiresAt time.Time) *string {
	return s.cookieHeader(token, expiresAt, 0)
}

func (s *server) clearedCookie() *string {
	return s.cookieHeader("", time.Time{}, deleteCookieMaxAge)
}

func (s *server) cookieHeader(token string, expiresAt time.Time, maxAge int) *string {
	cookie := http.Cookie{ //nolint:gosec // Secure is false only when COOKIE_SECURE says so
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		Expires:  expiresAt,
		MaxAge:   maxAge,
		Secure:   s.CookieSecure,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
	}
	header := cookie.String()
	return &header
}

package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
	nethttpmiddleware "github.com/oapi-codegen/nethttp-middleware"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// Codes are part of the contract: the apps choose the message to show from them.
const (
	codeInvalidCredentials  = "invalid_credentials" //nolint:gosec // an error code, not a credential
	codeSessionExpired      = "session_expired"
	codeInvalidRequest      = "invalid_request"
	codeNotFound            = "not_found"
	codeOriginNotAllowed    = "origin_not_allowed"
	codeTooManyAttempts     = "too_many_attempts"
	codeLoginBlocked        = "login_blocked"
	codeSolarmanUnavailable = "solarman_unavailable"
	codeQuotaExhausted      = "quota_exhausted"
	codeInternalError       = "internal_error"
)

// statusClientClosedRequest only appears in the log: nobody is there to receive it.
const statusClientClosedRequest = 499

// problemOf is the only place that maps domain errors to HTTP.
func problemOf(err error) (status int, code string) {
	switch {
	case errors.Is(err, domain.ErrInvalidCredentials):
		return http.StatusUnauthorized, codeInvalidCredentials
	case errors.Is(err, domain.ErrSessionExpired):
		return http.StatusUnauthorized, codeSessionExpired
	case errors.Is(err, domain.ErrInvalidPeriod):
		return http.StatusBadRequest, codeInvalidRequest
	case errors.Is(err, domain.ErrQuotaExhausted):
		return http.StatusServiceUnavailable, codeQuotaExhausted
	case errors.Is(err, domain.ErrSolarmanUnavailable),
		errors.Is(err, domain.ErrCapabilityLocked),
		errors.Is(err, domain.ErrNoPlant):
		return http.StatusBadGateway, codeSolarmanUnavailable
	default:
		return http.StatusInternalServerError, codeInternalError
	}
}

// fail answers an error of a use case. The cause goes only to the log.
func (s *server) fail(w http.ResponseWriter, r *http.Request, err error) {
	ctx := r.Context()
	if ctx.Err() != nil {
		w.WriteHeader(statusClientClosedRequest)
		return
	}
	status, code := problemOf(err)
	// Solarman gives the same answer for a wrong password and for a wrong App Secret, and only
	// the person who runs the API can tell them apart.
	if status >= http.StatusInternalServerError || code == codeInvalidCredentials {
		level := slog.LevelWarn
		if code == codeInternalError {
			level = slog.LevelError
		}
		s.Logger.Log(ctx, level, "Request failed", "request_id", middleware.GetReqID(ctx), "code", code, "error", err)
	}
	if code == codeInvalidCredentials && isLogin(r) {
		s.countWrongPassword(r)
	}
	if code == codeSessionExpired {
		// Solarman refused the token that every session depends on.
		if err := s.Sessions.RevokeAll(ctx); err != nil {
			s.Logger.ErrorContext(ctx, "Cannot revoke the sessions", "error", err)
		}
	}
	writeProblem(w, status, code)
}

func rejectInvalidRequest(
	_ context.Context, err error, w http.ResponseWriter, r *http.Request, opts nethttpmiddleware.ErrorHandlerOpts,
) {
	if opts.StatusCode == http.StatusNotFound {
		notFound(w, r)
		return
	}
	invalidRequest(w, r, err)
}

// invalidRequest does not tell the cause, because its text may include the password.
func invalidRequest(w http.ResponseWriter, _ *http.Request, _ error) {
	writeProblem(w, http.StatusBadRequest, codeInvalidRequest)
}

func notFound(w http.ResponseWriter, _ *http.Request) {
	writeProblem(w, http.StatusNotFound, codeNotFound)
}

func writeProblem(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	// The status is already sent, so a failure here has nobody to be reported to.
	_ = json.NewEncoder(w).Encode(gen.Problem{
		Type: "about:blank", Title: http.StatusText(status), Status: status, Code: code,
	})
}

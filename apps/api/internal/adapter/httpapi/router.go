// Package httpapi exposes the use cases over HTTP, following the OpenAPI contract.
package httpapi

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	nethttpmiddleware "github.com/oapi-codegen/nethttp-middleware"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

const (
	basePath       = "/v1"
	maxRequestBody = 64 << 10
	healthRoute    = "/healthz"
)

type LoginService interface {
	Execute(ctx context.Context, email, password string) (usecase.IssuedSession, error)
}

type SessionService interface {
	Authenticate(ctx context.Context, token string) (domain.Session, error)
	Logout(ctx context.Context, token string) error
	RegisterPushDevice(ctx context.Context, token, pushToken string) error
	RevokeAll(ctx context.Context) error
}

type SettingsService interface {
	Get(ctx context.Context) (domain.Settings, error)
	Update(ctx context.Context, s domain.Settings) (domain.Settings, error)
}

type OverviewService interface {
	Execute(ctx context.Context) (usecase.Overview, error)
}

type GenerationService interface {
	Execute(ctx context.Context, p domain.Period, rawDate string) (usecase.GenerationReport, error)
}

type InverterService interface {
	Execute(ctx context.Context) (usecase.InverterReport, error)
}

type AlertsService interface {
	Execute(ctx context.Context, rawMonth string) (usecase.AlertsReport, error)
}

type Deps struct {
	Login      LoginService
	Sessions   SessionService
	Settings   SettingsService
	Overview   OverviewService
	Generation GenerationService
	Inverter   InverterService
	Alerts     AlertsService

	Ping           func(ctx context.Context) error
	AllowedOrigins []string // origins of the web app, even when it shares the host with the API
	CookieSecure   bool
	InverterName   *string
	ClientIPHeader string // header with the address of the visitor, when a proxy always fills it
	Logger         *slog.Logger
}

// NewRouter builds the handler of the whole API.
func NewRouter(d Deps) (http.Handler, error) {
	spec, err := gen.GetSpec()
	if err != nil {
		return nil, fmt.Errorf("load the OpenAPI contract: %w", err)
	}
	validate := nethttpmiddleware.OapiRequestValidatorWithOptions(spec, &nethttpmiddleware.Options{
		Options:              openapi3filter.Options{AuthenticationFunc: openapi3filter.NoopAuthenticationFunc},
		DoNotValidateServers: true,
		Prefix:               basePath,
		ErrorHandlerWithOpts: rejectInvalidRequest,
	})

	s := &server{Deps: d, guard: newLoginGuard()}
	r := chi.NewRouter()
	r.Use(middleware.RequestID, s.logRequests, s.recoverPanics, s.allowOrigins(), s.rejectUnknownOrigins)
	r.NotFound(notFound)
	r.MethodNotAllowed(notFound)
	r.Get(healthRoute, s.health)
	r.Route(basePath, func(r chi.Router) {
		r.Use(
			middleware.SetHeader("Cache-Control", "no-store"),
			middleware.RequestSize(maxRequestBody),
			s.refuseBlockedLogins,
			s.limitLogins(),
			s.authenticate,
			validate,
		)
		handler := gen.NewStrictHandlerWithOptions(s, nil, gen.StrictHTTPServerOptions{
			RequestErrorHandlerFunc:  invalidRequest,
			ResponseErrorHandlerFunc: s.fail,
		})
		gen.HandlerWithOptions(handler, gen.ChiServerOptions{BaseRouter: r, ErrorHandlerFunc: invalidRequest})
	})
	return r, nil
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	if err := s.Ping(r.Context()); err != nil {
		s.Logger.ErrorContext(r.Context(), "Database is unreachable", "error", err)
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusOK)
}

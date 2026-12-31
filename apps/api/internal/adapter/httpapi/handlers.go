package httpapi

import (
	"context"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// server implements the operations of the contract.
type server struct {
	Deps
	guard *loginGuard
}

var _ gen.StrictServerInterface = (*server)(nil)

func (s *server) CreateSession(
	ctx context.Context, request gen.CreateSessionRequestObject,
) (gen.CreateSessionResponseObject, error) {
	issued, err := s.Login.Execute(ctx, string(request.Body.Email), request.Body.Password)
	if err != nil {
		return nil, err
	}
	response := gen.CreateSession201JSONResponse{Body: gen.CreatedSession{ExpiresAt: issued.ExpiresAt.UTC()}}
	if request.Body.Client == gen.Web {
		// Scripts must not be able to read the token, so the body does not have it.
		response.Headers.SetCookie = s.sessionCookie(issued.Token, issued.ExpiresAt)
	} else {
		response.Body.Token = &issued.Token
	}
	return response, nil
}

func (s *server) GetCurrentSession(
	ctx context.Context, _ gen.GetCurrentSessionRequestObject,
) (gen.GetCurrentSessionResponseObject, error) {
	session := sessionFrom(ctx)
	return gen.GetCurrentSession200JSONResponse{Email: session.Email, ExpiresAt: session.ExpiresAt.UTC()}, nil
}

func (s *server) DeleteCurrentSession(
	ctx context.Context, _ gen.DeleteCurrentSessionRequestObject,
) (gen.DeleteCurrentSessionResponseObject, error) {
	if err := s.Sessions.Logout(ctx, sessionFrom(ctx).token); err != nil {
		return nil, err
	}
	return gen.DeleteCurrentSession204Response{
		Headers: gen.DeleteCurrentSession204ResponseHeaders{SetCookie: s.clearedCookie()},
	}, nil
}

func (s *server) RegisterPushDevice(
	ctx context.Context, request gen.RegisterPushDeviceRequestObject,
) (gen.RegisterPushDeviceResponseObject, error) {
	if err := s.Sessions.RegisterPushDevice(ctx, sessionFrom(ctx).token, request.Body.PushToken); err != nil {
		return nil, err
	}
	return gen.RegisterPushDevice204Response{}, nil
}

func (s *server) GetOverview(
	ctx context.Context, _ gen.GetOverviewRequestObject,
) (gen.GetOverviewResponseObject, error) {
	overview, err := s.Overview.Execute(ctx)
	if err != nil {
		return nil, err
	}
	return gen.GetOverview200JSONResponse(toOverview(overview, s.InverterName)), nil
}

func (s *server) GetGeneration(
	ctx context.Context, request gen.GetGenerationRequestObject,
) (gen.GetGenerationResponseObject, error) {
	report, err := s.Generation.Execute(ctx, domain.Period(request.Params.Period), valueOrEmpty(request.Params.Date))
	if err != nil {
		return nil, err
	}
	return gen.GetGeneration200JSONResponse(toGeneration(report)), nil
}

func (s *server) GetInverter(
	ctx context.Context, _ gen.GetInverterRequestObject,
) (gen.GetInverterResponseObject, error) {
	report, err := s.Inverter.Execute(ctx)
	if err != nil {
		return nil, err
	}
	return gen.GetInverter200JSONResponse(toInverter(report)), nil
}

func (s *server) GetAlerts(
	ctx context.Context, request gen.GetAlertsRequestObject,
) (gen.GetAlertsResponseObject, error) {
	report, err := s.Alerts.Execute(ctx, valueOrEmpty(request.Params.Month))
	if err != nil {
		return nil, err
	}
	return gen.GetAlerts200JSONResponse(toAlerts(report)), nil
}

func (s *server) GetSettings(
	ctx context.Context, _ gen.GetSettingsRequestObject,
) (gen.GetSettingsResponseObject, error) {
	settings, err := s.Settings.Get(ctx)
	if err != nil {
		return nil, err
	}
	return gen.GetSettings200JSONResponse(toSettings(settings)), nil
}

func (s *server) UpdateSettings(
	ctx context.Context, request gen.UpdateSettingsRequestObject,
) (gen.UpdateSettingsResponseObject, error) {
	settings, err := s.Settings.Update(ctx, domain.Settings{
		TariffPerKWh:    request.Body.TariffPerKwh,
		RefreshInterval: time.Duration(request.Body.RefreshIntervalMinutes) * time.Minute,
	})
	if err != nil {
		return nil, err
	}
	return gen.UpdateSettings200JSONResponse(toSettings(settings)), nil
}

func valueOrEmpty(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

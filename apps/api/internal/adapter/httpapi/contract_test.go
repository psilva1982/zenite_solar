package httpapi

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers/gorillamux"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/adapter/httpapi/gen"
	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

// requireContract checks the response against the OpenAPI document.
func requireContract(t *testing.T, r *http.Request, response *httptest.ResponseRecorder) {
	t.Helper()
	spec, err := gen.GetSpec()
	require.NoError(t, err)
	router, err := gorillamux.NewRouter(spec)
	require.NoError(t, err)
	route, params, err := router.FindRoute(r)
	require.NoError(t, err)
	err = openapi3filter.ValidateResponse(t.Context(), &openapi3filter.ResponseValidationInput{
		RequestValidationInput: &openapi3filter.RequestValidationInput{Request: r, PathParams: params, Route: route},
		Status:                 response.Code,
		Header:                 response.Header(),
		Body:                   io.NopCloser(response.Body),
		Options:                &openapi3filter.Options{IncludeResponseStatus: true, MultiError: true},
	})
	require.NoError(t, err)
}

var (
	december29 = domain.Date{Year: 2026, Month: time.December, Day: 29}
	fetchedAt  = time.Date(2026, time.December, 29, 14, 2, 0, 0, time.UTC)
	measuredAt = time.Date(2026, time.December, 29, 14, 0, 0, 0, time.UTC)
	fresh      = domain.Freshness{MeasuredAt: &measuredAt, FetchedAt: fetchedAt}
	stale      = domain.Freshness{FetchedAt: fetchedAt, Stale: true, StaleReason: domain.StaleQuotaExhausted}
	// Nothing is stored and Solarman failed.
	neverFetched = domain.Freshness{Stale: true, StaleReason: domain.StaleSolarmanUnavailable}
	curve        = domain.Reading[domain.DayCurve]{
		Value: domain.DayCurve{Day: december29, Samples: []domain.PowerSample{
			{At: measuredAt.Add(-5 * time.Minute), PowerKW: 3.4}, {At: measuredAt, PowerKW: 3.2},
		}},
		Freshness: fresh,
	}
	zone = domain.Plant{Timezone: "America/Sao_Paulo"}
)

const (
	freshJSON        = `{"measuredAt":"2026-12-29T11:00:00-03:00","fetchedAt":"2026-12-29T11:02:00-03:00","stale":false,"staleReason":null}`
	staleJSON        = `{"measuredAt":null,"fetchedAt":"2026-12-29T11:02:00-03:00","stale":true,"staleReason":"quota_exhausted"}`
	neverFetchedJSON = `{"measuredAt":null,"fetchedAt":null,"stale":true,"staleReason":"solarman_unavailable"}`
	curveJSON        = `{"samples":[{"at":"2026-12-29T10:55:00-03:00","powerKw":3.4},{"at":"2026-12-29T11:00:00-03:00","powerKw":3.2}],
		"peak":{"at":"2026-12-29T10:55:00-03:00","powerKw":3.4},"freshness":` + freshJSON + `}`
	emptyCurveJSON = `{"samples":[],"peak":null,"freshness":` + staleJSON + `}`
)

func TestContract(t *testing.T) {
	cases := []struct {
		name    string
		prepare func(*app)
		request *http.Request
		status  int
		want    string
	}{
		{
			name: "web login", request: newRequest("POST", "/v1/sessions", loginBody("web")), status: 201,
			want: `{"expiresAt":"2027-02-27T13:00:00Z","token":null}`,
		},
		{
			name: "mobile login", request: newRequest("POST", "/v1/sessions", loginBody("mobile")), status: 201,
			want: `{"expiresAt":"2027-02-27T13:00:00Z","token":"valid-token"}`,
		},
		{
			name: "session", request: authorized("GET", "/v1/sessions/current", ""), status: 200,
			want: `{"email":"me@example.com","expiresAt":"2027-02-27T13:00:00Z"}`,
		},
		{name: "logout", request: authorized("DELETE", "/v1/sessions/current", ""), status: 204},
		{
			name: "register phone", status: 204,
			request: authorized("PUT", "/v1/sessions/current/push-device", `{"pushToken":"ExponentPushToken[a]"}`),
		},
		{
			name: "overview",
			prepare: func(a *app) {
				a.inverterName = ptr("Inversor 3 kW")
				a.overview.value = usecase.Overview{
					Status: domain.StatusGenerating,
					Plant:  domain.Plant{Name: "Casa", CapacityKWp: ptr(5.4), Timezone: "America/Sao_Paulo"},
					State: domain.Reading[domain.PlantState]{
						Value: domain.PlantState{PowerKW: ptr(3.2), Collector: domain.DeviceOnline}, Freshness: fresh,
					},
					Curve:        curve,
					Today:        usecase.EnergySummary{EnergyKWh: ptr(7.7), ChangeRatio: ptr(0.08), Freshness: fresh},
					Month:        usecase.EnergySummary{EnergyKWh: ptr(512.0), ChangeRatio: ptr(-0.1), Freshness: stale},
					MonthSavings: ptr(486.4),
					Total:        domain.Reading[*float64]{Value: ptr(5312.0), Freshness: fresh},
					TariffPerKWh: 0.95,
				}
			},
			request: authorized("GET", "/v1/overview", ""), status: 200,
			want: `{"status":"generating","plant":{"name":"Casa","capacityKwp":5.4,"inverterName":"Inversor 3 kW"},
				"power":{"powerKw":3.2,"collectorState":"online","freshness":` + freshJSON + `},
				"curve":` + curveJSON + `,
				"today":{"energyKwh":7.7,"changeRatio":0.08,"freshness":` + freshJSON + `},
				"month":{"energyKwh":512,"changeRatio":-0.1,"savings":486.4,"tariffPerKwh":0.95,"freshness":` + staleJSON + `},
				"total":{"energyKwh":5312,"freshness":` + freshJSON + `}}`,
		},
		{
			name: "overview without data",
			prepare: func(a *app) {
				a.overview.value = usecase.Overview{
					Status: domain.StatusNoData, Plant: zone,
					State: domain.Reading[domain.PlantState]{
						Value: domain.PlantState{Collector: domain.DeviceUnknown}, Freshness: stale,
					},
					Curve: domain.Reading[domain.DayCurve]{Freshness: stale},
					Today: usecase.EnergySummary{Freshness: stale}, Month: usecase.EnergySummary{Freshness: stale},
					Total: domain.Reading[*float64]{Freshness: neverFetched},
				}
			},
			request: authorized("GET", "/v1/overview", ""), status: 200,
			want: `{"status":"no_data","plant":{"name":"","capacityKwp":null,"inverterName":null},
				"power":{"powerKw":null,"collectorState":"unknown","freshness":` + staleJSON + `},
				"curve":` + emptyCurveJSON + `,
				"today":{"energyKwh":null,"changeRatio":null,"freshness":` + staleJSON + `},
				"month":{"energyKwh":null,"changeRatio":null,"savings":null,"tariffPerKwh":0,"freshness":` + staleJSON + `},
				"total":{"energyKwh":null,"freshness":` + neverFetchedJSON + `}}`,
		},
		{
			name: "generation of a month",
			prepare: func(a *app) {
				first := domain.EnergyPoint{Start: domain.Date{Year: 2026, Month: time.December, Day: 1}, EnergyKWh: ptr(20.0), Closed: true}
				last := domain.EnergyPoint{Start: december29}
				a.generation.value = usecase.GenerationReport{
					Period: domain.PeriodMonth, Date: first.Start, Location: zone.Location(),
					Energy: &domain.Reading[[]domain.EnergyPoint]{
						Value: []domain.EnergyPoint{first, last}, Freshness: fresh,
					},
					TotalKWh: ptr(20.0), AverageKWh: ptr(20.0), PreviousTotalKWh: ptr(500.0), Savings: ptr(19.0),
					Best: &first, Worst: &first, TotalFreshness: fresh,
				}
			},
			request: authorized("GET", "/v1/generation?period=month&date=2026-12", ""), status: 200,
			want: `{"period":"month","date":"2026-12-01","curve":null,
				"energy":{"items":[{"start":"2026-12-01","energyKwh":20},{"start":"2026-12-29","energyKwh":null}],"freshness":` + freshJSON + `},
				"totalKwh":20,"totalFreshness":` + freshJSON + `,"averageKwh":20,"previousTotalKwh":500,"savings":19,
				"best":{"start":"2026-12-01","energyKwh":20},"worst":{"start":"2026-12-01","energyKwh":20}}`,
		},
		{
			name: "generation of a day",
			prepare: func(a *app) {
				a.generation.value = usecase.GenerationReport{
					Period: domain.PeriodDay, Date: december29, Location: zone.Location(), Curve: &curve,
					TotalFreshness: stale,
				}
			},
			request: authorized("GET", "/v1/generation?period=day", ""), status: 200,
			want: `{"period":"day","date":"2026-12-29","energy":null,"curve":` + curveJSON + `,"totalKwh":null,"totalFreshness":` + staleJSON + `,"averageKwh":null,
				"previousTotalKwh":null,"savings":null,"best":null,"worst":null}`,
		},
		{
			name: "inverter",
			prepare: func(a *app) {
				a.inverter.value = usecase.InverterReport{
					Location: zone.Location(), Status: domain.StatusGenerating, Collector: domain.DeviceOnline,
					Reading: domain.Reading[domain.InverterReading]{Freshness: fresh, Value: domain.InverterReading{
						State: domain.DeviceAlarm, SerialNumber: "INV1", TemperatureC: ptr(41.3),
						Strings: []domain.StringReading{
							{Name: "DC1", Voltage: ptr(230.1), Current: ptr(7.0), PowerKW: ptr(1.61)}, {Name: "DC2"},
						},
						AC: domain.ACReading{Voltage: ptr(220.0), Current: ptr(14.5), PowerKW: ptr(3.2), FrequencyHz: ptr(60.0)},
					}},
				}
			},
			request: authorized("GET", "/v1/inverter", ""), status: 200,
			want: `{"status":"generating","serialNumber":"INV1","inverterState":"alarm","collectorState":"online",
				"strings":[{"name":"DC1","voltage":230.1,"current":7,"powerKw":1.61},{"name":"DC2","voltage":null,"current":null,"powerKw":null}],
				"ac":{"voltage":220,"current":14.5,"powerKw":3.2,"frequencyHz":60},"temperatureC":41.3,"freshness":` + freshJSON + `}`,
		},
		{
			name: "plant without inverter",
			prepare: func(a *app) {
				a.inverter.value = usecase.InverterReport{
					Location: zone.Location(), Status: domain.StatusNoData, Collector: domain.DeviceOffline,
					Reading: domain.Reading[domain.InverterReading]{
						Freshness: stale, Value: domain.InverterReading{State: domain.DeviceUnknown},
					},
				}
			},
			request: authorized("GET", "/v1/inverter", ""), status: 200,
			want: `{"status":"no_data","serialNumber":null,"inverterState":"unknown","collectorState":"offline","strings":[],
				"ac":{"voltage":null,"current":null,"powerKw":null,"frequencyHz":null},"temperatureC":null,"freshness":` + staleJSON + `}`,
		},
		{
			name: "alerts",
			prepare: func(a *app) {
				a.alerts.value = usecase.AlertsReport{
					Month: domain.Date{Year: 2026, Month: time.December, Day: 1}, Location: zone.Location(),
					List: domain.Reading[domain.AlertList]{Freshness: fresh, Value: domain.AlertList{
						Available: true,
						Alerts: []domain.Alert{
							{Name: "Grid fault", Level: ptr(domain.AlertFault), StartedAt: measuredAt, EndedAt: &fetchedAt},
							{Name: "Offline", StartedAt: measuredAt},
						},
					}},
				}
			},
			request: authorized("GET", "/v1/alerts?month=2026-12", ""), status: 200,
			want: `{"month":"2026-12","available":true,"items":[
				{"name":"Grid fault","level":"fault","startedAt":"2026-12-29T11:00:00-03:00","endedAt":"2026-12-29T11:02:00-03:00"},
				{"name":"Offline","level":null,"startedAt":"2026-12-29T11:00:00-03:00","endedAt":null}],"freshness":` + freshJSON + `}`,
		},
		{
			name: "alerts not enabled",
			prepare: func(a *app) {
				a.alerts.value = usecase.AlertsReport{
					Month: december29, Location: zone.Location(), List: domain.Reading[domain.AlertList]{Freshness: stale},
				}
			},
			request: authorized("GET", "/v1/alerts", ""), status: 200,
			want: `{"month":"2026-12","available":false,"items":[],"freshness":` + staleJSON + `}`,
		},
		{
			name: "settings", request: authorized("GET", "/v1/settings", ""), status: 200,
			want: `{"tariffPerKwh":0.95,"refreshIntervalMinutes":5,"estimatedDailyCalls":494}`,
		},
		{
			name:    "update settings",
			request: authorized("PUT", "/v1/settings", `{"tariffPerKwh":1.1,"refreshIntervalMinutes":15}`), status: 200,
			want: `{"tariffPerKwh":1.1,"refreshIntervalMinutes":15,"estimatedDailyCalls":270}`,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			a := newApp()
			if tc.prepare != nil {
				tc.prepare(a)
			}

			response := a.do(t, tc.request)

			require.Equal(t, tc.status, response.Code, response.Body.String())
			if tc.want == "" {
				assert.Empty(t, response.Body.String())
			} else {
				assert.JSONEq(t, tc.want, response.Body.String())
			}
			assert.Equal(t, "no-store", response.Header().Get("Cache-Control"))
			requireContract(t, tc.request, response)
		})
	}
}

func TestInputReachesTheUseCase(t *testing.T) {
	a := newApp()
	a.do(t, newRequest("POST", "/v1/sessions", loginBody("web")))
	assert.Equal(t, "me@example.com", a.login.email)
	assert.Equal(t, "hunter2", a.login.password)

	a.do(t, authorized("PUT", "/v1/sessions/current/push-device", `{"pushToken":"ExpoPushToken[a]"}`))
	assert.Equal(t, map[string]string{validToken: "ExpoPushToken[a]"}, a.sessions.phones)

	a.do(t, authorized("GET", "/v1/generation?period=year&date=2025", ""))
	assert.Equal(t, domain.PeriodYear, a.generation.period)
	assert.Equal(t, "2025", a.generation.date)

	a.do(t, authorized("GET", "/v1/alerts?month=2026-11", ""))
	assert.Equal(t, "2026-11", a.alerts.month)

	a.do(t, authorized("PUT", "/v1/settings", `{"tariffPerKwh":1.1,"refreshIntervalMinutes":10}`))
	assert.Equal(t, domain.Settings{TariffPerKWh: 1.1, RefreshInterval: 10 * time.Minute}, a.settings.value)
}

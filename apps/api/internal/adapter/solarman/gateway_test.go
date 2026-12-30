package solarman

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
	"github.com/psilva1982/zenite_solar/apps/api/internal/usecase"
)

var _ usecase.SolarmanGateway = (*Gateway)(nil)

var (
	gatewayNow = time.Date(2026, 12, 29, 12, 0, 0, 0, time.UTC)
	home       = domain.Plant{SolarmanID: 895, Timezone: "America/Sao_Paulo"}
)

func ptr[T any](value T) *T { return &value }

func docs(t *testing.T, name string) response {
	t.Helper()
	content, err := os.ReadFile(filepath.Join("testdata", "docs", name))
	require.NoError(t, err)
	return response{http.StatusOK, string(content)}
}

func ok(body string) response { return response{http.StatusOK, body} }

func newTestGateway(t *testing.T, responses ...response) (*Gateway, *[]recordedRequest) {
	t.Helper()
	server, requests := fakeSolarman(t, responses...)
	return NewGateway(newTestClient(server.URL, nil), func() time.Time { return gatewayNow }), requests
}

func december(day int) domain.Date {
	return domain.Date{Year: 2026, Month: time.December, Day: day}
}

func TestLoginExpiry(t *testing.T) {
	cases := map[string]struct {
		answer response
		want   time.Duration
	}{
		"text":    {docs(t, "token.json"), 5183999 * time.Second},
		"number":  {ok(`{"success":true,"access_token":"t","expires_in":3600}`), time.Hour},
		"missing": {ok(`{"success":true,"access_token":"t"}`), 60 * 24 * time.Hour},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			gateway, _ := newTestGateway(t, tc.answer)

			token, err := gateway.Login(t.Context(), "me@example.com", "secret")

			require.NoError(t, err)
			assert.Equal(t, domain.SolarmanToken{AccessToken: "t", ExpiresAt: gatewayNow.Add(tc.want)}, token)
		})
	}
}

func TestLoginWithoutTokenIsUnavailable(t *testing.T) {
	gateway, _ := newTestGateway(t, ok(`{"success":true}`))

	_, err := gateway.Login(t.Context(), "me@example.com", "secret")

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
}

func TestListPlants(t *testing.T) {
	gateway, requests := newTestGateway(t, docs(t, "station_list.json"))

	plants, err := gateway.ListPlants(t.Context(), "abc")

	require.NoError(t, err)
	require.Len(t, plants, 1)
	got := plants[0]
	assert.InDelta(t, 0.678, *got.PowerKW, 1e-9)
	assert.Equal(t, "2020-02-02T05:34:52Z", got.MeasuredAt.UTC().Format(time.RFC3339))
	assert.Equal(t, "2019-12-22T16:00:00Z", got.Plant.StartedAt.UTC().Format(time.RFC3339))
	assert.Equal(t, domain.DeviceOffline, got.Collector)
	got.Plant.StartedAt = nil
	assert.Equal(t, domain.Plant{
		SolarmanID: 895, Name: "001_OPENAPI_Alert", CapacityKWp: ptr(6754.0), Timezone: "PRC",
		Latitude: ptr(32.025278437978635), Longitude: ptr(120.4771381250024),
	}, got.Plant)
	assert.Equal(t, "bearer abc", (*requests)[0].authorization)
}

func TestListPlantsWithoutMeasurement(t *testing.T) {
	gateway, _ := newTestGateway(t, ok(`{"success":true,"stationList":[{"id":1,"generationPower":null,"lastUpdateTime":null}]}`))

	plants, err := gateway.ListPlants(t.Context(), "abc")

	require.NoError(t, err)
	assert.Equal(t, []domain.PlantState{{Plant: domain.Plant{SolarmanID: 1}, Collector: domain.DeviceUnknown}}, plants)
}

func TestNetworkStatus(t *testing.T) {
	for status, want := range map[string]domain.DeviceState{
		"NORMAL": domain.DeviceOnline, "ALL_OFFLINE": domain.DeviceOffline, "PARTIAL": domain.DeviceUnknown,
	} {
		gateway, _ := newTestGateway(t, ok(`{"success":true,"stationList":[{"id":1,"networkStatus":"`+status+`"}]}`))

		plants, err := gateway.ListPlants(t.Context(), "abc")

		require.NoError(t, err)
		assert.Equal(t, want, plants[0].Collector, status)
	}
}

func TestListDevicesTypes(t *testing.T) {
	gateway, requests := newTestGateway(t, ok(`{"success":true,"deviceListItems":[
		{"deviceId":1,"deviceSn":"A","deviceType":"COLLECTOR"},
		{"deviceId":2,"deviceSn":"B","deviceType":"C0LLECTOR"},
		{"deviceId":3,"deviceSn":"C","deviceType":"INVERTER"},
		{"deviceId":4,"deviceSn":"D","deviceType":"MICRO_INVERTER"},
		{"deviceId":5,"deviceSn":"E","deviceType":"METER"}]}`))

	devices, err := gateway.ListDevices(t.Context(), "abc", 895)

	require.NoError(t, err)
	assert.Equal(t, []domain.Device{
		{SolarmanID: 1, SerialNumber: "A", Type: domain.DeviceCollector},
		{SolarmanID: 2, SerialNumber: "B", Type: domain.DeviceCollector},
		{SolarmanID: 3, SerialNumber: "C", Type: domain.DeviceInverter},
		{SolarmanID: 4, SerialNumber: "D", Type: domain.DeviceInverter},
		{SolarmanID: 5, SerialNumber: "E", Type: domain.DeviceOther},
	}, devices)
	assert.InDelta(t, 895, (*requests)[0].body["stationId"], 0)
}

func TestPowerSamples(t *testing.T) {
	gateway, requests := newTestGateway(t, ok(`{"success":true,"stationDataItems":[
		{"dateTime":1798545900.000000000,"generationPower":2500.0},
		{"dateTime":"1798545600","generationPower":1500.0},
		{"dateTime":1798546200,"generationPower":null},
		{"dateTime":null,"generationPower":9.0},
		{"dateTime":1798545900,"generationPower":2600.0}]}`))

	samples, err := gateway.PowerSamples(t.Context(), "abc", home, december(29))

	require.NoError(t, err)
	first := time.Unix(1798545600, 0).In(home.Location())
	assert.Equal(t, []domain.PowerSample{
		{At: first, PowerKW: 1.5},
		{At: first.Add(5 * time.Minute), PowerKW: 2.5},
	}, samples, "ordered, without missing values and without repeated instants")
	assert.Equal(t, map[string]any{
		"stationId": 895.0, "timeType": 1.0, "startTime": "2026-12-29", "endTime": "2026-12-29",
	}, (*requests)[0].body)
}

func ranges(requests []recordedRequest) (list [][3]any) {
	for _, r := range requests {
		list = append(list, [3]any{r.body["timeType"], r.body["startTime"], r.body["endTime"]})
	}
	return list
}

func TestEnergySplitsAt30Days(t *testing.T) {
	gateway, requests := newTestGateway(t, docs(t, "station_history.json"), ok(`{"success":true,"stationDataItems":[{"year":2026,"month":12,"day":31,"generationValue":9.5}]}`))

	points, err := gateway.Energy(t.Context(), "abc", home, domain.GranularityDay, december(1), december(31))

	require.NoError(t, err)
	assert.Equal(t, []domain.EnergyPoint{
		{Start: december(1), EnergyKWh: ptr(14.3)}, {Start: december(2)}, {Start: december(31), EnergyKWh: ptr(9.5)},
	}, points)
	assert.Equal(t, [][3]any{{2.0, "2026-12-01", "2026-12-30"}, {2.0, "2026-12-31", "2026-12-31"}}, ranges(*requests))

	gateway, requests = newTestGateway(t, docs(t, "station_history.json"))
	_, err = gateway.Energy(t.Context(), "abc", home, domain.GranularityDay, december(1), december(30))
	require.NoError(t, err)
	assert.Len(t, *requests, 1)
}

func TestEnergyFormats(t *testing.T) {
	january := func(year int) domain.Date { return domain.Date{Year: year, Month: time.January, Day: 1} }

	gateway, requests := newTestGateway(t, ok(`{"success":true,"stationDataItems":[{"year":2026,"month":3,"day":null,"generationValue":400}]}`))
	months, err := gateway.Energy(t.Context(), "abc", home, domain.GranularityMonth, january(2026), december(1))
	require.NoError(t, err)
	assert.Equal(t, []domain.EnergyPoint{{Start: domain.Date{Year: 2026, Month: time.March, Day: 1}, EnergyKWh: ptr(400.0)}}, months)
	assert.Equal(t, [][3]any{{3.0, "2026-01", "2026-12"}}, ranges(*requests))

	gateway, requests = newTestGateway(t, ok(`{"success":true,"stationDataItems":[{"year":2025,"generationValue":4800},{"generationValue":1}]}`))
	years, err := gateway.Energy(t.Context(), "abc", home, domain.GranularityYear, january(2024), january(2026))
	require.NoError(t, err)
	assert.Equal(t, []domain.EnergyPoint{{Start: january(2025), EnergyKWh: ptr(4800.0)}}, years)
	assert.Equal(t, [][3]any{{4.0, "2024", "2026"}}, ranges(*requests))

	gateway, requests = newTestGateway(t, ok(`{"success":true,"stationDataItems":[]}`))
	_, err = gateway.Energy(t.Context(), "abc", home, domain.GranularityMonth, january(2025), december(1))
	require.NoError(t, err)
	assert.Equal(t, [][3]any{{3.0, "2025-01", "2025-12"}, {3.0, "2026-01", "2026-12"}}, ranges(*requests))
}

func TestNullLists(t *testing.T) {
	gateway, _ := newTestGateway(t, ok(`{"success":true,"stationList":null,"stationDataItems":null,"deviceListItems":null,"stationAlertItems":null,"dataList":null}`))
	ctx := t.Context()

	plants, err := gateway.ListPlants(ctx, "abc")
	require.NoError(t, err)
	assert.Empty(t, plants)
	devices, err := gateway.ListDevices(ctx, "abc", 895)
	require.NoError(t, err)
	assert.Empty(t, devices)
	samples, err := gateway.PowerSamples(ctx, "abc", home, december(29))
	require.NoError(t, err)
	assert.Empty(t, samples)
	points, err := gateway.Energy(ctx, "abc", home, domain.GranularityDay, december(1), december(2))
	require.NoError(t, err)
	assert.Empty(t, points)
	alerts, err := gateway.Alerts(ctx, "abc", home, december(1), december(29))
	require.NoError(t, err)
	assert.Empty(t, alerts)
	reading, measuredAt, err := gateway.Inverter(ctx, "abc", "INV")
	require.NoError(t, err)
	assert.Nil(t, measuredAt)
	assert.Equal(t, domain.InverterReading{State: domain.DeviceUnknown, SerialNumber: "INV"}, reading)
}

func TestInverter(t *testing.T) {
	gateway, requests := newTestGateway(t, docs(t, "device_current_data.json"))

	reading, measuredAt, err := gateway.Inverter(t.Context(), "abc", "dev1800078101")

	require.NoError(t, err)
	assert.Equal(t, "2020-02-02T05:34:52Z", measuredAt.UTC().Format(time.RFC3339))
	assert.Equal(t, domain.InverterReading{
		State:        domain.DeviceOnline,
		SerialNumber: "dev1800078101",
		Strings:      []domain.StringReading{{Name: "DC1", Voltage: ptr(312.4), Current: ptr(4.1), PowerKW: ptr(1.28)}},
		AC:           domain.ACReading{PowerKW: ptr(2.5), FrequencyHz: ptr(60.01)},
	}, reading)
	assert.Equal(t, map[string]any{"deviceSn": "dev1800078101"}, (*requests)[0].body)
}

func TestInverterState(t *testing.T) {
	for state, want := range map[string]domain.DeviceState{
		"1": domain.DeviceOnline, "2": domain.DeviceAlarm, "3": domain.DeviceOffline, "0": domain.DeviceUnknown,
	} {
		gateway, _ := newTestGateway(t, ok(`{"success":true,"deviceState":`+state+`}`))

		reading, _, err := gateway.Inverter(t.Context(), "abc", "INV")

		require.NoError(t, err)
		assert.Equal(t, want, reading.State, state)
	}
}

func TestAlerts(t *testing.T) {
	gateway, requests := newTestGateway(t, ok(`{"success":true,"total":6,"stationAlertItems":[
		{"alertName":"Ended","level":0,"alertStartTime":1798545600,"alertEndTime":1798545900,"status":0},
		{"alertName":"Null end","level":1,"alertStartTime":1798545600,"alertEndTime":null,"status":0},
		{"alertName":"Zero end","level":2,"alertStartTime":1798545600,"alertEndTime":0,"status":0},
		{"alertName":"Ongoing","level":7,"alertStartTime":1798545600,"alertEndTime":1798545900,"status":1},
		{"alertName":"No start","level":0,"alertStartTime":null}]}`), ok(`{"success":true,"total":6,"stationAlertItems":[
		{"alertName":"Second page","level":null,"alertStartTime":1798545600,"status":1}]}`))

	alerts, err := gateway.Alerts(t.Context(), "abc", home, december(1), december(29))

	require.NoError(t, err)
	start := time.Unix(1798545600, 0).In(home.Location())
	end := start.Add(5 * time.Minute)
	assert.Equal(t, []domain.Alert{
		{Name: "Ended", Level: ptr(domain.AlertNotice), StartedAt: start, EndedAt: &end},
		{Name: "Null end", Level: ptr(domain.AlertWarning), StartedAt: start},
		{Name: "Zero end", Level: ptr(domain.AlertFault), StartedAt: start},
		{Name: "Ongoing", StartedAt: start},
		{Name: "Second page", StartedAt: start},
	}, alerts)
	require.Len(t, *requests, 2)
	assert.Equal(t, "/station/v1.0/alertV2", (*requests)[0].path)
	assert.Equal(t, map[string]any{
		"stationId": 895.0, "startTime": "2026-12-01", "endTime": "2026-12-29", "page": 1.0, "size": 100.0,
	}, (*requests)[0].body)
	assert.InDelta(t, 2, (*requests)[1].body["page"], 0)
}

func TestUnexpectedFormatIsUnavailable(t *testing.T) {
	gateway, _ := newTestGateway(t, ok(`{"success":true,"stationList":"soon"}`))

	_, err := gateway.ListPlants(t.Context(), "abc")

	require.ErrorIs(t, err, domain.ErrSolarmanUnavailable)
}

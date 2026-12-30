package solarman

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const (
	defaultTokenLifetime = 60 * 24 * time.Hour
	maxDaysPerRequest    = 30
	maxMonthsPerRequest  = 12
	alertPageSize        = 100
	maxAlertPages        = 5
)

// Values of timeType in the station history.
const (
	historyFrames = iota + 1
	historyDays
	historyMonths
	historyYears
)

// Gateway maps the Solarman responses to the domain.
type Gateway struct {
	client *Client
	now    func() time.Time
}

func NewGateway(c *Client, now func() time.Time) *Gateway {
	return &Gateway{client: c, now: now}
}

func (g *Gateway) Login(ctx context.Context, email, password string) (domain.SolarmanToken, error) {
	raw, err := g.client.token(ctx, email, password)
	if err != nil {
		return domain.SolarmanToken{}, err
	}
	var answer struct {
		AccessToken string      `json:"access_token"`
		ExpiresIn   looseNumber `json:"expires_in"`
	}
	if err := decode(raw, &answer); err != nil {
		return domain.SolarmanToken{}, err
	}
	if answer.AccessToken == "" {
		return domain.SolarmanToken{}, fmt.Errorf("%w: the login response has no token", domain.ErrSolarmanUnavailable)
	}
	lifetime := defaultTokenLifetime
	if seconds := answer.ExpiresIn.float(); seconds != nil && *seconds > 0 {
		lifetime = time.Duration(*seconds) * time.Second
	}
	return domain.SolarmanToken{AccessToken: answer.AccessToken, ExpiresAt: g.now().Add(lifetime)}, nil
}

func (g *Gateway) ListPlants(ctx context.Context, token string) ([]domain.PlantState, error) {
	var answer struct {
		Stations []struct {
			ID                 int64       `json:"id"`
			Name               string      `json:"name"`
			Latitude           looseNumber `json:"locationLat"`
			Longitude          looseNumber `json:"locationLng"`
			Timezone           string      `json:"regionTimezone"`
			InstalledCapacity  looseNumber `json:"installedCapacity"`
			StartOperatingTime looseNumber `json:"startOperatingTime"`
			NetworkStatus      string      `json:"networkStatus"`
			GenerationPower    looseNumber `json:"generationPower"`
			LastUpdateTime     looseNumber `json:"lastUpdateTime"`
		} `json:"stationList"`
	}
	if err := g.post(ctx, token, "/station/v1.0/list", map[string]any{"page": 1, "size": 50}, &answer); err != nil {
		return nil, err
	}
	states := make([]domain.PlantState, len(answer.Stations))
	for i, station := range answer.Stations {
		plant := domain.Plant{
			SolarmanID:  station.ID,
			Name:        station.Name,
			CapacityKWp: station.InstalledCapacity.float(),
			Latitude:    station.Latitude.float(),
			Longitude:   station.Longitude.float(),
			Timezone:    station.Timezone,
		}
		plant.StartedAt = station.StartOperatingTime.instant(plant.Location())
		states[i] = domain.PlantState{
			Plant:      plant,
			PowerKW:    wattsToKW(station.GenerationPower.float()),
			Collector:  collectorState(station.NetworkStatus),
			MeasuredAt: station.LastUpdateTime.instant(plant.Location()),
		}
	}
	return states, nil
}

func (g *Gateway) ListDevices(ctx context.Context, token string, plantID int64) ([]domain.Device, error) {
	var answer struct {
		Items []struct {
			ID           int64  `json:"deviceId"`
			SerialNumber string `json:"deviceSn"`
			Type         string `json:"deviceType"`
		} `json:"deviceListItems"`
	}
	body := map[string]any{"stationId": plantID, "page": 1, "size": 50}
	if err := g.post(ctx, token, "/station/v1.0/device", body, &answer); err != nil {
		return nil, err
	}
	devices := make([]domain.Device, len(answer.Items))
	for i, item := range answer.Items {
		devices[i] = domain.Device{SolarmanID: item.ID, SerialNumber: item.SerialNumber, Type: deviceType(item.Type)}
	}
	return devices, nil
}

func (g *Gateway) PowerSamples(
	ctx context.Context, token string, plant domain.Plant, day domain.Date,
) ([]domain.PowerSample, error) {
	items, err := g.history(ctx, token, plant, historyFrames, day.String(), day.String())
	if err != nil {
		return nil, err
	}
	samples := make([]domain.PowerSample, 0, len(items))
	for _, item := range items {
		at, power := item.DateTime.instant(plant.Location()), wattsToKW(item.GenerationPower.float())
		if at != nil && power != nil {
			samples = append(samples, domain.PowerSample{At: *at, PowerKW: *power})
		}
	}
	slices.SortStableFunc(samples, func(a, b domain.PowerSample) int { return a.At.Compare(b.At) })
	return slices.CompactFunc(samples, func(a, b domain.PowerSample) bool { return a.At.Equal(b.At) }), nil
}

func (g *Gateway) Energy(
	ctx context.Context, token string, plant domain.Plant, granularity domain.Granularity, from, to domain.Date,
) ([]domain.EnergyPoint, error) {
	var points []domain.EnergyPoint
	for _, request := range energyRequests(granularity, from, to) {
		items, err := g.history(ctx, token, plant, request.timeType, request.start, request.end)
		if err != nil {
			return nil, err
		}
		for _, item := range items {
			if item.Year == 0 {
				continue
			}
			points = append(points, domain.EnergyPoint{
				Start:     domain.Date{Year: item.Year, Month: time.Month(max(item.Month, 1)), Day: max(item.Day, 1)},
				EnergyKWh: item.GenerationValue.float(),
			})
		}
	}
	slices.SortFunc(points, func(a, b domain.EnergyPoint) int { return cmp.Compare(a.Start.String(), b.Start.String()) })
	return points, nil
}

func (g *Gateway) Inverter(
	ctx context.Context, token, serialNumber string,
) (domain.InverterReading, *time.Time, error) {
	var answer struct {
		State          int         `json:"deviceState"`
		CollectionTime looseNumber `json:"collectionTime"`
		DataList       []metric    `json:"dataList"`
	}
	body := map[string]any{"deviceSn": serialNumber}
	if err := g.post(ctx, token, "/device/v1.0/currentData", body, &answer); err != nil {
		return domain.InverterReading{}, nil, err
	}
	reading := domain.InverterReading{State: currentDataState(answer.State), SerialNumber: serialNumber}
	applyMetrics(&reading, answer.DataList)
	return reading, answer.CollectionTime.instant(time.UTC), nil
}

func (g *Gateway) Alerts(
	ctx context.Context, token string, plant domain.Plant, from, to domain.Date,
) ([]domain.Alert, error) {
	var alerts []domain.Alert
	received := 0
	for page := 1; page <= maxAlertPages; page++ {
		var answer struct {
			Total int         `json:"total"`
			Items []alertItem `json:"stationAlertItems"`
		}
		err := g.post(ctx, token, "/station/v1.0/alertV2", map[string]any{
			"stationId": plant.SolarmanID, "startTime": from.String(), "endTime": to.String(),
			"page": page, "size": alertPageSize,
		}, &answer)
		if err != nil {
			return nil, err
		}
		for _, item := range answer.Items {
			if alert, ok := item.toDomain(plant.Location()); ok {
				alerts = append(alerts, alert)
			}
		}
		received += len(answer.Items)
		if len(answer.Items) == 0 || received >= answer.Total {
			break
		}
	}
	return alerts, nil
}

type alertItem struct {
	Name   string      `json:"alertName"`
	Level  looseNumber `json:"level"`
	Start  looseNumber `json:"alertStartTime"`
	End    looseNumber `json:"alertEndTime"`
	Status int         `json:"status"`
}

func (i alertItem) toDomain(loc *time.Location) (alert domain.Alert, ok bool) {
	const ongoing = 1
	start := i.Start.instant(loc)
	if start == nil {
		return domain.Alert{}, false
	}
	alert = domain.Alert{Name: i.Name, Level: alertLevel(i.Level), StartedAt: *start}
	if i.Status != ongoing {
		alert.EndedAt = i.End.instant(loc)
	}
	return alert, true
}

type historyItem struct {
	DateTime        looseNumber `json:"dateTime"`
	Year            int         `json:"year"`
	Month           int         `json:"month"`
	Day             int         `json:"day"`
	GenerationPower looseNumber `json:"generationPower"`
	GenerationValue looseNumber `json:"generationValue"`
}

func (g *Gateway) history(
	ctx context.Context, token string, plant domain.Plant, timeType int, start, end string,
) ([]historyItem, error) {
	var answer struct {
		Items []historyItem `json:"stationDataItems"`
	}
	err := g.post(ctx, token, "/station/v1.0/history", map[string]any{
		"stationId": plant.SolarmanID, "timeType": timeType, "startTime": start, "endTime": end,
	}, &answer)
	return answer.Items, err
}

func (g *Gateway) post(ctx context.Context, token, path string, body, answer any) error {
	raw, err := g.client.post(ctx, token, path, body)
	if err != nil {
		return err
	}
	if err := decode(raw, answer); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	return nil
}

func decode(raw json.RawMessage, answer any) error {
	if err := json.Unmarshal(raw, answer); err != nil {
		return fmt.Errorf("%w: unexpected format: %w", domain.ErrSolarmanUnavailable, err)
	}
	return nil
}

type energyRequest struct {
	timeType   int
	start, end string
}

// energyRequests splits the range into the sizes that Solarman accepts.
func energyRequests(granularity domain.Granularity, from, to domain.Date) []energyRequest {
	var requests []energyRequest
	switch granularity {
	case domain.GranularityDay:
		for start := from; !to.Before(start); start = start.AddDays(maxDaysPerRequest) {
			end := start.AddDays(maxDaysPerRequest - 1)
			if to.Before(end) {
				end = to
			}
			requests = append(requests, energyRequest{historyDays, start.String(), end.String()})
		}
	case domain.GranularityMonth:
		first, last := from.Year*12+int(from.Month)-1, to.Year*12+int(to.Month)-1
		for start := first; start <= last; start += maxMonthsPerRequest {
			end := min(start+maxMonthsPerRequest-1, last)
			requests = append(requests, energyRequest{historyMonths, monthText(start), monthText(end)})
		}
	case domain.GranularityYear:
		requests = append(requests, energyRequest{historyYears, fmt.Sprintf("%04d", from.Year), fmt.Sprintf("%04d", to.Year)})
	}
	return requests
}

// monthText formats a number of months since year zero.
func monthText(months int) string {
	return fmt.Sprintf("%04d-%02d", months/12, months%12+1)
}

func collectorState(networkStatus string) domain.DeviceState {
	switch networkStatus {
	case "NORMAL":
		return domain.DeviceOnline
	case "ALL_OFFLINE":
		return domain.DeviceOffline
	default:
		return domain.DeviceUnknown
	}
}

// currentDataState does not apply to /station/v1.0/device, which numbers the states differently.
func currentDataState(state int) domain.DeviceState {
	switch state {
	case 1:
		return domain.DeviceOnline
	case 2:
		return domain.DeviceAlarm
	case 3:
		return domain.DeviceOffline
	default:
		return domain.DeviceUnknown
	}
}

func deviceType(solarmanType string) domain.DeviceType {
	switch {
	case solarmanType == "COLLECTOR" || solarmanType == "C0LLECTOR": // both spellings exist
		return domain.DeviceCollector
	case strings.Contains(solarmanType, "INVERTER"):
		return domain.DeviceInverter
	default:
		return domain.DeviceOther
	}
}

func alertLevel(level looseNumber) *domain.AlertLevel {
	levels := map[looseNumber]domain.AlertLevel{
		"0": domain.AlertNotice, "1": domain.AlertWarning, "2": domain.AlertFault,
	}
	if known, ok := levels[level]; ok {
		return &known
	}
	return nil
}

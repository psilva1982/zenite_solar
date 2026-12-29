package solarman

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// Probe calls each endpoint that the API uses once and writes the sanitized responses to
// outDir. An endpoint that Solarman refuses is recorded as such and does not stop the others.
func Probe(ctx context.Context, c *Client, email, password, outDir string, now time.Time) error {
	tokenResponse, err := c.token(ctx, email, password)
	if err != nil {
		return fmt.Errorf("log in: %w", err)
	}
	var login struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(tokenResponse, &login); err != nil {
		return fmt.Errorf("read the login response: %w", err)
	}

	p := &probe{client: c, accessToken: login.AccessToken, secrets: []string{email, login.AccessToken}}
	p.add("token", tokenResponse)
	plantErr := p.run(ctx, now)
	return errors.Join(p.write(outDir), plantErr)
}

type recording struct {
	name string
	raw  json.RawMessage
}

type probe struct {
	client      *Client
	accessToken string
	secrets     []string
	recordings  []recording
}

func (p *probe) run(ctx context.Context, now time.Time) error {
	var plants struct {
		StationList []struct {
			ID int64 `json:"id"`
		} `json:"stationList"`
	}
	p.call(ctx, "station_list", "/station/v1.0/list", map[string]any{"page": 1, "size": 50}, &plants)
	if len(plants.StationList) == 0 {
		return domain.ErrNoPlant
	}
	stationID := plants.StationList[0].ID

	var devices struct {
		Items []struct {
			SerialNumber string `json:"deviceSn"`
			Type         string `json:"deviceType"`
		} `json:"deviceListItems"`
	}
	p.call(ctx, "station_device", "/station/v1.0/device", map[string]any{"stationId": stationID, "page": 1, "size": 50}, &devices)
	inverter := ""
	for _, device := range devices.Items {
		p.secrets = append(p.secrets, device.SerialNumber)
		if inverter == "" && strings.Contains(device.Type, "INVERTER") {
			inverter = device.SerialNumber
		}
	}

	history := func(name string, timeType int, start, end string) {
		p.call(ctx, name, "/station/v1.0/history", map[string]any{
			"stationId": stationID, "timeType": timeType, "startTime": start, "endTime": end,
		}, nil)
	}
	today := now.Format(time.DateOnly)
	yesterday := now.AddDate(0, 0, -1).Format(time.DateOnly)
	firstDay := now.AddDate(0, 0, 1-min(now.Day(), 30)).Format(time.DateOnly)
	history("history_frame", 1, yesterday, yesterday)
	history("history_day", 2, firstDay, today)
	history("history_month", 3, now.Format("2006")+"-01", now.Format("2006-01"))
	history("history_year", 4, now.AddDate(-4, 0, 0).Format("2006"), now.Format("2006"))

	if inverter != "" {
		p.call(ctx, "device_current_data", "/device/v1.0/currentData", map[string]any{"deviceSn": inverter}, nil)
	}
	// The longest range that the API asks for, to discover whether Solarman accepts it.
	firstOfMonth := now.AddDate(0, 0, 1-now.Day())
	alerts := map[string]any{
		"stationId": stationID, "startTime": firstOfMonth.AddDate(0, -1, 0).Format(time.DateOnly), "endTime": today,
		"page": 1, "size": 50,
	}
	p.call(ctx, "alert_v2", "/station/v1.0/alertV2", alerts, nil)
	p.call(ctx, "alert_v1", "/station/v1.0/alert", alerts, nil)
	p.call(ctx, "balance", "/account/v1.0/balance", map[string]any{"appId": p.client.appID}, nil)
	return nil
}

func (p *probe) add(name string, raw json.RawMessage) {
	p.recordings = append(p.recordings, recording{name: name, raw: raw})
}

// call records the response and, when target is not nil, also decodes it.
func (p *probe) call(ctx context.Context, name, path string, body, target any) {
	raw, err := p.client.post(ctx, p.accessToken, path, body)
	if err != nil {
		p.add(name, refusal(err))
		return
	}
	p.add(name, raw)
	if target != nil {
		// An unexpected format is recorded anyway: discovering it is the purpose of the probe.
		_ = json.Unmarshal(raw, target)
	}
}

func refusal(err error) json.RawMessage {
	var code *string
	var apiErr *apiError
	if errors.As(err, &apiErr) {
		code = &apiErr.code
	}
	raw, _ := json.Marshal(map[string]any{"code": code, "success": false})
	return raw
}

func (p *probe) write(outDir string) error {
	if err := os.MkdirAll(outDir, 0o750); err != nil {
		return fmt.Errorf("create the output directory: %w", err)
	}
	for _, r := range p.recordings {
		clean, err := Sanitize(r.raw, p.secrets)
		if err != nil {
			return fmt.Errorf("%s: %w", r.name, err)
		}
		if err := os.WriteFile(filepath.Join(outDir, r.name+".json"), append(clean, '\n'), 0o600); err != nil {
			return fmt.Errorf("write %s: %w", r.name, err)
		}
	}
	return nil
}

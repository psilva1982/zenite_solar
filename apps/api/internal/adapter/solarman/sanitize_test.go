package solarman

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSanitizeKeepsOnlyTechnicalValues(t *testing.T) {
	raw := `{
		"code": null, "msg": "sent to me@example.com", "success": true, "total": 1,
		"access_token": "secret-token", "token_type": "bearer", "expires_in": "5183999", "uid": 77,
		"stationList": [{
			"id": 895, "name": "Casa do Paulo", "locationLat": -23.5, "locationLng": -46.6,
			"locationAddress": "Rua A, 1", "contactPhone": 11999, "regionNationId": 44, "regionLevel1": 156922,
			"regionTimezone": "America/Sao_Paulo", "type": "HOUSE_ROOF", "networkStatus": "NORMAL",
			"installedCapacity": 5.5, "generationPower": 678.0, "cumulativeGeneration": 14.3,
			"lastUpdateTime": 1580621692.000000000
		}],
		"deviceSn": "SER123", "deviceId": 200203179, "userId": 9, "deviceType": "INVERTER",
		"alertName": "Fault on SER123",
		"tags": ["private"],
		"dataList": [
			{"key": "SN1", "value": "OTHER9", "unit": null, "name": "SN"},
			{"key": "DV1", "value": "312.4", "unit": "V", "name": "DC Voltage PV1"},
			{"key": "X", "value": "id SER123", "unit": "", "name": "X"}
		]
	}`

	got, err := Sanitize([]byte(raw), []string{"SER123", ""})

	require.NoError(t, err)
	assert.JSONEq(t, `{
		"code": null, "msg": "REDACTED", "success": true, "total": 1,
		"access_token": "REDACTED", "token_type": "bearer", "expires_in": "5183999", "uid": 1,
		"stationList": [{
			"id": 1, "name": "REDACTED", "locationLat": 1, "locationLng": 1,
			"locationAddress": "REDACTED", "contactPhone": 1, "regionNationId": 1, "regionLevel1": 1,
			"regionTimezone": "America/Sao_Paulo", "type": "HOUSE_ROOF", "networkStatus": "NORMAL",
			"installedCapacity": 5.5, "generationPower": 678.0, "cumulativeGeneration": 14.3,
			"lastUpdateTime": 1580621692.000000000
		}],
		"deviceSn": "REDACTED", "deviceId": 1, "userId": 1, "deviceType": "INVERTER",
		"alertName": "REDACTED",
		"tags": ["REDACTED"],
		"dataList": [
			{"key": "SN1", "value": "REDACTED", "unit": null, "name": "SN"},
			{"key": "DV1", "value": "312.4", "unit": "V", "name": "DC Voltage PV1"},
			{"key": "X", "value": "REDACTED", "unit": "", "name": "X"}
		]
	}`, string(got))
	assert.Contains(t, string(got), "1580621692.000000000", "number formats must survive")
}

func TestSanitizeRejectsInvalidJSON(t *testing.T) {
	_, err := Sanitize([]byte("<html>"), nil)

	require.Error(t, err)
}

func TestSanitizeKeepsOnlyMeasurementsInDataList(t *testing.T) {
	cases := []struct{ key, value, want string }{
		{"DV1", "312.4", "312.4"},
		{"T", "-3", "-3"},
		{"Et_ge0", "123456.78", "123456.78"},
		{"INV_ST1", "Normal", "REDACTED"},
		{"MAC1", "34:EA:E7:00:11:22", "REDACTED"},
		{"IP", "192.168.0.10", "REDACTED"},
		{"P1", "860000000000001", "REDACTED"}, // an IMEI looks like a number
		{"IMEI", "8600", "REDACTED"},          // short, but the key gives it away
		{"X", "2306123456", "REDACTED"},       // a serial that is not in the device list
		{"INV_SN", "12", "REDACTED"},
	}
	for _, tc := range cases {
		t.Run(tc.key, func(t *testing.T) {
			raw := `{"dataList":[{"key":"` + tc.key + `","value":"` + tc.value + `"}]}`

			got, err := Sanitize([]byte(raw), nil)

			require.NoError(t, err)
			assert.JSONEq(t, `{"dataList":[{"key":"`+tc.key+`","value":"`+tc.want+`"}]}`, string(got))
		})
	}
}

func TestSanitizeRemovesNumericIdentifiers(t *testing.T) {
	got, err := Sanitize([]byte(`{"deviceSn":2306123456,"parentSn":7,"imei":860000000000001,"mac":5,"total":3}`), nil)

	require.NoError(t, err)
	assert.JSONEq(t, `{"deviceSn":1,"parentSn":1,"imei":1,"mac":1,"total":3}`, string(got))
}

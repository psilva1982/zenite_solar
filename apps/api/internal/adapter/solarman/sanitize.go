package solarman

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

const redacted = "REDACTED"

// Strings are personal until proven otherwise: only these keys keep their text.
var (
	plainTextKeys = []string{
		"deviceType", "networkStatus", "regionTimezone", "type", "code", "alertName", "showName",
		"dateTime", "lastUpdateTime", "token_type", "expires_in",
	}
	dataListTextKeys = []string{"key", "name", "unit"}
)

var (
	// personalNumber matches coordinates, phones, regions and identifiers. "lat" must start a
	// word, otherwise it would also match cumulativeGeneration.
	personalNumber = regexp.MustCompile(`^lat|Lat|(?i:lng|longitude|phone|region|uid|userid|imei|iccid)|[iI]d$|(?i:sn|mac)$`)
	// measurement is a number too short to be a serial number, an IMEI or an ICCID.
	measurement = regexp.MustCompile(`^-?\d{1,9}(\.\d+)?$`)
	// identifierKey matches the dataList keys that never hold a measurement.
	identifierKey = regexp.MustCompile(`(?i)^sn|sn$|sn\d+$|mac|imei|iccid`)
)

// Sanitize removes personal data from a Solarman response, so that it can be committed as
// test data. Any value containing one of the serials is removed, whatever its key.
func Sanitize(raw json.RawMessage, serials []string) (json.RawMessage, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var document any
	if err := decoder.Decode(&document); err != nil {
		return nil, fmt.Errorf("decode response to sanitize: %w", err)
	}
	s := sanitizer{}
	for _, serial := range serials {
		if serial != "" {
			s.secrets = append(s.secrets, strings.ToLower(serial))
		}
	}
	clean, err := json.MarshalIndent(s.value("", document, false), "", "  ")
	if err != nil {
		return nil, fmt.Errorf("encode sanitized response: %w", err)
	}
	return clean, nil
}

type sanitizer struct {
	secrets []string
}

func (s sanitizer) value(key string, value any, inDataList bool) any {
	switch v := value.(type) {
	case map[string]any:
		return s.object(v, inDataList)
	case []any:
		items := make([]any, len(v))
		for i, item := range v {
			items[i] = s.value("", item, key == "dataList")
		}
		return items
	case string:
		allowed := slices.Contains(plainTextKeys, key) || inDataList && slices.Contains(dataListTextKeys, key)
		if !allowed || s.hasSecret(v) {
			return redacted
		}
		return v
	case json.Number:
		if personalNumber.MatchString(key) || s.hasSecret(v.String()) {
			return 1
		}
		return v
	default:
		return v
	}
}

func (s sanitizer) object(object map[string]any, inDataList bool) map[string]any {
	clean := make(map[string]any, len(object))
	for key, value := range object {
		clean[key] = s.value(key, value, inDataList)
	}
	if _, hasValue := object["value"]; inDataList && hasValue {
		dataKey, _ := object["key"].(string)
		clean["value"] = s.measurement(dataKey, object["value"])
	}
	return clean
}

// measurement keeps only plain numbers: a dataList also carries serial numbers, network
// addresses and SIM card identifiers under keys that depend on the device.
func (s sanitizer) measurement(dataKey string, value any) any {
	if value == nil {
		return nil
	}
	text := fmt.Sprint(value)
	if identifierKey.MatchString(dataKey) || !measurement.MatchString(text) || s.hasSecret(text) {
		return redacted
	}
	return value
}

func (s sanitizer) hasSecret(text string) bool {
	text = strings.ToLower(text)
	return slices.ContainsFunc(s.secrets, func(secret string) bool { return strings.Contains(text, secret) })
}

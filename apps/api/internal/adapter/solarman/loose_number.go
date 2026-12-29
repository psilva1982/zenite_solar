package solarman

import (
	"math"
	"strconv"
	"strings"
	"time"
)

// looseNumber accepts a JSON number, text or null: Solarman documents several numbers as
// text and sends them either way.
type looseNumber string

func (n *looseNumber) UnmarshalJSON(raw []byte) error {
	text := strings.Trim(string(raw), `" `)
	if text == "null" {
		text = ""
	}
	*n = looseNumber(text)
	return nil
}

// float returns nil when there is no usable number.
func (n looseNumber) float() *float64 {
	value, err := strconv.ParseFloat(string(n), 64)
	if err != nil || math.IsNaN(value) || math.IsInf(value, 0) {
		return nil
	}
	return &value
}

// instant reads Unix seconds. Zero means that there is no instant.
func (n looseNumber) instant(loc *time.Location) *time.Time {
	seconds := n.float()
	if seconds == nil || *seconds <= 0 {
		return nil
	}
	at := time.Unix(int64(*seconds), 0).In(loc)
	return &at
}

func wattsToKW(watts *float64) *float64 {
	if watts == nil {
		return nil
	}
	kw := *watts / 1000
	return &kw
}

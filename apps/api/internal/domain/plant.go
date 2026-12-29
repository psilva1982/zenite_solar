package domain

import (
	"time"
	_ "time/tzdata" // the container image has no zone database

	"github.com/nathan-osman/go-sunrise"
)

const (
	defaultTimezone = "America/Sao_Paulo"
	// solarMargin covers the time that the inverter takes to start and to stop.
	solarMargin = time.Hour
)

type DeviceState string

const (
	DeviceOnline  DeviceState = "online"
	DeviceAlarm   DeviceState = "alarm"
	DeviceOffline DeviceState = "offline"
	DeviceUnknown DeviceState = "unknown"
)

type DeviceType string

const (
	DeviceInverter  DeviceType = "inverter"
	DeviceCollector DeviceType = "collector"
	DeviceOther     DeviceType = "other"
)

type Device struct {
	SolarmanID   int64
	SerialNumber string
	Type         DeviceType
}

type Plant struct {
	SolarmanID  int64
	Name        string
	CapacityKWp *float64
	Latitude    *float64
	Longitude   *float64
	Timezone    string
	StartedAt   *time.Time
}

// PlantState is the latest measurement of the plant.
type PlantState struct {
	Plant      Plant
	PowerKW    *float64
	Collector  DeviceState
	MeasuredAt *time.Time
}

func (p Plant) Location() *time.Location {
	if p.Timezone != "" {
		if loc, err := time.LoadLocation(p.Timezone); err == nil {
			return loc
		}
	}
	loc, err := time.LoadLocation(defaultTimezone)
	if err != nil {
		return time.UTC // unreachable: the zone database is embedded
	}
	return loc
}

// SolarWindow returns the part of the day in which the inverter must be reporting.
func (p Plant) SolarWindow(d Date) (start, end time.Time) {
	loc := p.Location()
	sunrise := time.Date(d.Year, d.Month, d.Day, 6, 0, 0, 0, loc)
	sunset := time.Date(d.Year, d.Month, d.Day, 18, 0, 0, 0, loc)
	if p.hasCoordinates() {
		rise, set := sunTimes(*p.Latitude, *p.Longitude, d)
		if !rise.IsZero() && !set.IsZero() {
			sunrise, sunset = rise.In(loc), set.In(loc)
		}
	}
	return sunrise.Add(solarMargin), sunset.Add(-solarMargin)
}

// hasCoordinates treats 0,0 as missing: it is what an unset location looks like.
func (p Plant) hasCoordinates() bool {
	return p.Latitude != nil && p.Longitude != nil && (*p.Latitude != 0 || *p.Longitude != 0)
}

func sunTimes(latitude, longitude float64, d Date) (rise, set time.Time) {
	return sunrise.SunriseSunset(latitude, longitude, d.Year, d.Month, d.Day)
}

// Package domain holds the entities and rules of the plant, free of frameworks and I/O.
package domain

import "errors"

var (
	ErrInvalidCredentials  = errors.New("invalid credentials")
	ErrSessionExpired      = errors.New("session expired")
	ErrQuotaExhausted      = errors.New("solarman call quota exhausted")
	ErrSolarmanUnavailable = errors.New("solarman unavailable")
	ErrCapabilityLocked    = errors.New("solarman capability not enabled for this app")
	ErrInvalidPeriod       = errors.New("invalid period")
	ErrNoPlant             = errors.New("no plant found in the account")
)

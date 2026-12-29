package domain

import "time"

type SolarmanToken struct {
	AccessToken string
	ExpiresAt   time.Time
}

// Session is a logged-in device.
type Session struct {
	Email     string
	ExpiresAt time.Time
}

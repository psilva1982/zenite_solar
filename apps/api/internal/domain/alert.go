package domain

import "time"

type AlertLevel string

const (
	AlertNotice  AlertLevel = "notice"
	AlertWarning AlertLevel = "warning"
	AlertFault   AlertLevel = "fault"
)

// Alert is active while EndedAt is nil.
type Alert struct {
	Name      string
	Level     *AlertLevel
	StartedAt time.Time
	EndedAt   *time.Time
}

// AlertList is unavailable while Solarman has not enabled the alert endpoint for the App ID.
type AlertList struct {
	Available bool
	Alerts    []Alert
}

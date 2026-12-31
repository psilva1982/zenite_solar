package domain

import "time"

type NoticeKind string

const (
	NoticeDaily   NoticeKind = "daily"
	NoticeMonthly NoticeKind = "monthly"
	NoticeAccess  NoticeKind = "access"
)

// Notice is a message for the phones. Period is the day, or the first day of the month, and is zero for the access.
type Notice struct {
	Kind        NoticeKind
	Period      Date
	Title, Body string
	ExpiresAt   time.Time
}

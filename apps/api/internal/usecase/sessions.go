package usecase

import (
	"context"
	"crypto/sha256"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// Sessions manages the logged-in devices.
type Sessions struct {
	sessions SessionStore
	accounts AccountStore
	phones   PushDeviceStore
	clock    Clock
}

func NewSessions(s SessionStore, a AccountStore, d PushDeviceStore, clock Clock) *Sessions {
	return &Sessions{sessions: s, accounts: a, phones: d, clock: clock}
}

// Authenticate returns domain.ErrSessionExpired for unknown and expired tokens alike.
func (u *Sessions) Authenticate(ctx context.Context, token string) (domain.Session, error) {
	if token == "" {
		return domain.Session{}, domain.ErrSessionExpired
	}
	expiresAt, found, err := u.sessions.Find(ctx, hashToken(token))
	if err != nil {
		return domain.Session{}, err
	}
	if !found || !u.clock().Before(expiresAt) {
		return domain.Session{}, domain.ErrSessionExpired
	}
	email, _, found, err := u.accounts.Get(ctx)
	if err != nil {
		return domain.Session{}, err
	}
	if !found {
		return domain.Session{}, domain.ErrSessionExpired
	}
	return domain.Session{Email: email, ExpiresAt: expiresAt}, nil
}

// RegisterPushDevice sets the phone that gets the notices of the session of the token.
func (u *Sessions) RegisterPushDevice(ctx context.Context, token, pushToken string) error {
	return u.phones.Register(ctx, hashToken(token), pushToken, u.clock())
}

// Logout ends only the session of the token. The phone goes first: if that fails, the session
// stays, and the web can try again. The mobile app ignores the failure and drops its token.
func (u *Sessions) Logout(ctx context.Context, token string) error {
	hash := hashToken(token)
	if err := u.phones.RemoveOfSession(ctx, hash); err != nil {
		return err
	}
	return u.sessions.Delete(ctx, hash)
}

// RevokeAll ends every session. It is for when Solarman refuses the stored token, for
// example after a password change: no device can get data until someone logs in again.
// The phones stay, to be told that the access ended.
func (u *Sessions) RevokeAll(ctx context.Context) error {
	return u.sessions.DeleteAll(ctx)
}

func hashToken(token string) []byte {
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}

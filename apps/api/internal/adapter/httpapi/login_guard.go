package httpapi

import (
	"context"
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/go-chi/chi/v5/middleware"
)

const (
	maxLoginFailures    = 10
	loginFailureWindow  = time.Hour
	loginBlockDuration  = time.Hour
	maxTrackedAddresses = 10_000
)

// loginGuard blocks the addresses that get the password wrong too many times. It lives in memory: a restart
// forgives everyone, and nobody outside can cause one.
type loginGuard struct {
	mu        sync.Mutex
	addresses map[string]*loginAttempts
}

type loginAttempts struct {
	failures     []time.Time // oldest first
	blockedUntil time.Time
}

func newLoginGuard() *loginGuard {
	return &loginGuard{addresses: make(map[string]*loginAttempts)}
}

// blockedFor returns how long the address still has to wait, or zero when it may try.
func (g *loginGuard) blockedFor(address string, now time.Time) time.Duration {
	g.mu.Lock()
	defer g.mu.Unlock()
	attempts, found := g.addresses[address]
	if !found {
		return 0
	}
	return max(0, attempts.blockedUntil.Sub(now))
}

// fail records a wrong password and tells whether it blocked the address.
func (g *loginGuard) fail(address string, now time.Time) (blocked bool) {
	g.mu.Lock()
	defer g.mu.Unlock()
	attempts, found := g.addresses[address]
	if !found {
		if len(g.addresses) >= maxTrackedAddresses {
			g.forgetOne(now)
		}
		attempts = &loginAttempts{}
		g.addresses[address] = attempts
	}
	for len(attempts.failures) > 0 && now.Sub(attempts.failures[0]) > loginFailureWindow {
		attempts.failures = attempts.failures[1:]
	}
	attempts.failures = append(attempts.failures, now)
	if len(attempts.failures) < maxLoginFailures {
		return false
	}
	attempts.failures = nil
	attempts.blockedUntil = now.Add(loginBlockDuration)
	return true
}

func (g *loginGuard) succeed(address string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	delete(g.addresses, address)
}

// forgetOne makes room for a new address. Blocked addresses go last, or many others could end a block.
func (g *loginGuard) forgetOne(now time.Time) {
	var chosen string
	var chosenBlocked bool
	var chosenTime time.Time
	for address, attempts := range g.addresses {
		blocked, moment := attempts.blockedUntil.After(now), attempts.blockedUntil
		if last := len(attempts.failures) - 1; !blocked && last >= 0 {
			moment = attempts.failures[last]
		}
		better := !blocked && chosenBlocked || blocked == chosenBlocked && moment.Before(chosenTime)
		if chosen == "" || better {
			chosen, chosenBlocked, chosenTime = address, blocked, moment
		}
	}
	delete(g.addresses, chosen)
}

// refuseBlockedLogins stops a blocked address before its password reaches Solarman. The failures are
// counted in fail, which knows the reason of each one.
func (s *server) refuseBlockedLogins(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isLogin(r) {
			next.ServeHTTP(w, r)
			return
		}
		address := s.clientAddress(r)
		if wait := s.guard.blockedFor(address, time.Now()); wait > 0 {
			w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
			writeProblem(w, http.StatusTooManyRequests, codeLoginBlocked)
			return
		}
		wrapped := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		// A login goes on when the client leaves. Its wrong password would not count otherwise.
		next.ServeHTTP(wrapped, r.WithContext(context.WithoutCancel(r.Context())))
		if wrapped.Status() == http.StatusCreated {
			s.guard.succeed(address)
		}
	})
}

func (s *server) countWrongPassword(r *http.Request) {
	address := s.clientAddress(r)
	if s.guard.fail(address, time.Now()) {
		s.Logger.WarnContext(r.Context(), "Login blocked",
			"request_id", middleware.GetReqID(r.Context()), "address", address, "duration", loginBlockDuration.String())
	}
}

package httpapi

import (
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	guesser = "203.0.113.7"
	owner   = "203.0.113.8"
)

var guardStart = time.Date(2026, time.December, 30, 12, 0, 0, 0, time.UTC)

// failTimes makes the address fail once per minute and tells whether the last one blocked it.
func failTimes(g *loginGuard, address string, times int, from time.Time) (blocked bool) {
	for i := range times {
		blocked = g.fail(address, from.Add(time.Duration(i)*time.Minute))
	}
	return blocked
}

func TestGuardBlocksTheTenthFailure(t *testing.T) {
	g := newLoginGuard()

	require.False(t, failTimes(g, guesser, 9, guardStart))
	now := guardStart.Add(9 * time.Minute)
	assert.Zero(t, g.blockedFor(guesser, now))

	require.True(t, g.fail(guesser, now))
	assert.Equal(t, time.Hour, g.blockedFor(guesser, now))
	assert.Equal(t, time.Minute, g.blockedFor(guesser, now.Add(59*time.Minute)))
	assert.Zero(t, g.blockedFor(owner, now), "the others are free")
}

func TestGuardForgetsOldFailures(t *testing.T) {
	g := newLoginGuard()
	failTimes(g, guesser, 9, guardStart)

	assert.False(t, g.fail(guesser, guardStart.Add(time.Hour+time.Second)), "the first one is over an hour old")
}

func TestGuardStartsAgainAfterTheBlock(t *testing.T) {
	g := newLoginGuard()
	failTimes(g, guesser, 10, guardStart)
	free := guardStart.Add(9*time.Minute + time.Hour)

	assert.Zero(t, g.blockedFor(guesser, free))
	assert.False(t, failTimes(g, guesser, 9, free))
}

func TestGuardForgivesAfterALogin(t *testing.T) {
	g := newLoginGuard()
	failTimes(g, guesser, 9, guardStart)

	g.succeed(guesser)

	assert.False(t, failTimes(g, guesser, 9, guardStart.Add(10*time.Minute)))
}

func TestGuardLimitsItsMemory(t *testing.T) {
	g := newLoginGuard()
	failTimes(g, guesser, 10, guardStart.Add(-time.Minute)) // the oldest, but blocked
	now := guardStart.Add(10 * time.Minute)
	for i := range maxTrackedAddresses - 1 {
		g.fail(fmt.Sprintf("address-%d", i), now.Add(time.Duration(i)*time.Millisecond))
	}
	require.Len(t, g.addresses, maxTrackedAddresses)

	later := now.Add(time.Minute)
	g.fail(owner, later)

	assert.Len(t, g.addresses, maxTrackedAddresses)
	assert.Contains(t, g.addresses, owner)
	assert.NotContains(t, g.addresses, "address-0")
	assert.NotZero(t, g.blockedFor(guesser, later), "a block does not end because others came")
}

func TestGuardLimitsItsMemoryWhenEveryoneIsBlocked(t *testing.T) {
	g := newLoginGuard()
	for i := range maxTrackedAddresses {
		g.addresses[fmt.Sprintf("address-%d", i)] = &loginAttempts{blockedUntil: guardStart.Add(time.Hour + time.Duration(i))}
	}

	g.fail(owner, guardStart)

	assert.Len(t, g.addresses, maxTrackedAddresses)
	assert.NotContains(t, g.addresses, "address-0", "its block would end first")
}

func TestGuardIsSafeForConcurrentUse(t *testing.T) {
	g := newLoginGuard()
	var group sync.WaitGroup
	for range 50 {
		group.Go(func() {
			g.fail(guesser, guardStart)
			g.blockedFor(guesser, guardStart)
			g.succeed(owner)
		})
	}
	group.Wait()

	assert.NotZero(t, g.blockedFor(guesser, guardStart))
}

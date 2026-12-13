package ws

import "time"

const (
	moveBucketCapacity  = 5.0
	moveRefillPerSecond = 10.0
)

type moveRateLimiter struct {
	tokens     float64
	lastRefill time.Time
}

func newMoveRateLimiter(now time.Time) moveRateLimiter {
	return moveRateLimiter{tokens: moveBucketCapacity, lastRefill: now}
}

func (l *moveRateLimiter) allow(moving bool, now time.Time) bool {
	if !moving {
		return true
	}
	elapsed := now.Sub(l.lastRefill).Seconds()
	if elapsed > 0 {
		l.tokens = min(moveBucketCapacity, l.tokens+elapsed*moveRefillPerSecond)
	}
	l.lastRefill = now
	if l.tokens < 1 {
		return false
	}
	l.tokens--
	return true
}

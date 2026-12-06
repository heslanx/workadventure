package ws

import (
	"testing"
	"time"
)

func TestMoveRateLimiterStartsAtCapacityAndRefillsContinuously(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	limiter := newMoveRateLimiter(now)
	for i := 0; i < 5; i++ {
		if !limiter.allow(true, now) {
			t.Fatalf("initial move %d was denied", i+1)
		}
	}
	if limiter.allow(true, now) {
		t.Fatal("sixth move was allowed without refill")
	}
	if limiter.allow(true, now.Add(50*time.Millisecond)) {
		t.Fatal("half a token allowed a move")
	}
	if limiter.allow(true, now.Add(99*time.Millisecond)) {
		t.Fatal("0.99 tokens allowed a move")
	}
	if !limiter.allow(true, now.Add(100*time.Millisecond)) {
		t.Fatal("one full refilled token was denied")
	}
}

func TestMoveRateLimiterCapsRefillAtFiveTokens(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	limiter := newMoveRateLimiter(now)
	for i := 0; i < 5; i++ {
		if !limiter.allow(true, now) {
			t.Fatalf("initial move %d was denied", i+1)
		}
	}
	refilledAt := now.Add(10 * time.Second)
	for i := 0; i < 5; i++ {
		if !limiter.allow(true, refilledAt) {
			t.Fatalf("capped refill move %d was denied", i+1)
		}
	}
	if limiter.allow(true, refilledAt) {
		t.Fatal("refill exceeded the five-token capacity")
	}
}

func TestStoppedMoveBypassesLimiterWithoutConsumingTokens(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	limiter := newMoveRateLimiter(now)
	for i := 0; i < 4; i++ {
		if !limiter.allow(true, now) {
			t.Fatalf("initial move %d was denied", i+1)
		}
	}
	if !limiter.allow(false, now) {
		t.Fatal("stopped move was denied")
	}
	if limiter.tokens != 1 {
		t.Fatalf("stopped move consumed a token: %v remain", limiter.tokens)
	}
	if !limiter.allow(true, now) {
		t.Fatal("moving request could not spend the token preserved by the stop")
	}
}

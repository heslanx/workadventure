const BURST: f64 = 5.0;
const TOKENS_PER_SECOND: f64 = 10.0;
const MILLIS_PER_SECOND: f64 = 1000.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MoveVerdict {
    Forward,
    Denied,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MovingTransition {
    Started,
    Stopped,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MoveAdmission {
    pub verdict: MoveVerdict,
    pub transition: Option<MovingTransition>,
}

#[derive(Debug, Clone)]
pub struct MoveRateLimiter {
    tokens: f64,
    last_refill_ms: Option<u64>,
}

impl MoveRateLimiter {
    pub fn new() -> Self {
        Self { tokens: BURST, last_refill_ms: None }
    }

    pub fn try_consume(&mut self, now_ms: u64) -> bool {
        if let Some(last_refill_ms) = self.last_refill_ms {
            let elapsed_ms = now_ms.saturating_sub(last_refill_ms);
            self.tokens = (self.tokens + elapsed_ms as f64 * TOKENS_PER_SECOND / MILLIS_PER_SECOND).min(BURST);
        }
        self.last_refill_ms = Some(now_ms);

        if self.tokens < 1.0 {
            return false;
        }
        self.tokens -= 1.0;
        true
    }
}

impl Default for MoveRateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone)]
pub struct MoveState {
    limiter: MoveRateLimiter,
    moving: bool,
}

impl MoveState {
    pub fn new() -> Self {
        Self { limiter: MoveRateLimiter::new(), moving: false }
    }

    pub fn judge(&mut self, moving: bool, now_ms: u64) -> MoveAdmission {
        let transition = match (self.moving, moving) {
            (false, true) => Some(MovingTransition::Started),
            (true, false) => Some(MovingTransition::Stopped),
            _ => None,
        };
        self.moving = moving;
        let verdict =
            if !moving || self.limiter.try_consume(now_ms) { MoveVerdict::Forward } else { MoveVerdict::Denied };
        MoveAdmission { verdict, transition }
    }

    pub fn release(&mut self) -> Option<MovingTransition> {
        if self.moving {
            self.moving = false;
            Some(MovingTransition::Stopped)
        } else {
            None
        }
    }
}

impl Default for MoveState {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_bucket_starts_with_five_and_denies_the_sixth_move() {
        let mut limiter = MoveRateLimiter::new();
        for _ in 0..5 {
            assert!(limiter.try_consume(0));
        }
        assert!(!limiter.try_consume(0));
    }

    #[test]
    fn token_bucket_refills_one_token_per_hundred_milliseconds_and_keeps_fractions() {
        let mut limiter = MoveRateLimiter::new();
        for _ in 0..5 {
            assert!(limiter.try_consume(0));
        }
        assert!(!limiter.try_consume(0));
        assert!(!limiter.try_consume(50));
        assert!(limiter.try_consume(100));
        assert!(!limiter.try_consume(150));
        assert!(limiter.try_consume(200));
    }

    #[test]
    fn token_bucket_caps_refill_at_its_burst_capacity() {
        let mut limiter = MoveRateLimiter::new();
        for _ in 0..5 {
            assert!(limiter.try_consume(0));
        }
        for _ in 0..5 {
            assert!(limiter.try_consume(60_000));
        }
        assert!(!limiter.try_consume(60_000));
    }

    #[test]
    fn backward_time_adds_no_tokens_and_updates_the_refill_time() {
        let mut limiter = MoveRateLimiter::new();
        for _ in 0..5 {
            assert!(limiter.try_consume(100));
        }
        assert!(!limiter.try_consume(100));
        assert!(!limiter.try_consume(50));
        assert!(!limiter.try_consume(100));
        assert!(limiter.try_consume(150));
    }

    #[test]
    fn stops_bypass_the_empty_bucket_and_movement_changes_are_reported_once() {
        let mut state = MoveState::new();
        for _ in 0..5 {
            assert_eq!(state.judge(true, 0).verdict, MoveVerdict::Forward);
        }
        let denied = state.judge(true, 0);
        assert_eq!(denied.verdict, MoveVerdict::Denied);
        assert_eq!(denied.transition, None);

        let stop = state.judge(false, 0);
        assert_eq!(stop.verdict, MoveVerdict::Forward);
        assert_eq!(stop.transition, Some(MovingTransition::Stopped));
        assert_eq!(state.judge(false, 0).transition, None);
        assert_eq!(state.judge(true, 0).verdict, MoveVerdict::Denied, "stop does not refill or consume tokens");
    }

    #[test]
    fn release_clears_a_walking_socket_once() {
        let mut state = MoveState::new();
        assert_eq!(state.judge(true, 0).transition, Some(MovingTransition::Started));
        assert_eq!(state.release(), Some(MovingTransition::Stopped));
        assert_eq!(state.release(), None);
    }
}

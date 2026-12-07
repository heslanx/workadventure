use std::collections::HashMap;
use std::sync::Arc;

use super::Storage;

#[derive(Clone, Copy, Default)]
pub(super) struct RevisionState {
    pub(super) claimed: u64,
    pub(super) written: u64,
}

#[derive(Default)]
pub(super) struct Versions {
    pub(super) generations: HashMap<String, u64>,
    pub(super) revisions: HashMap<String, RevisionState>,
}

/// A revision reserved for one WAM edit. Dropping an uncommitted claim releases it.
pub(crate) struct RevisionClaim {
    pub(super) storage: Arc<Storage>,
    pub(super) rel: String,
    pub(super) generation: u64,
    pub(super) base: u64,
    pub(super) revision: u64,
    pub(super) committed: bool,
}

impl RevisionClaim {
    pub(crate) fn revision(&self) -> u64 {
        self.revision
    }

    pub(crate) fn commit(mut self) {
        self.committed = true;
    }
}

impl Drop for RevisionClaim {
    fn drop(&mut self) {
        if self.committed {
            return;
        }
        let key = self.rel.trim_start_matches('/');
        let mut versions = self.storage.versions.lock();
        if versions.generations.get(key).copied().unwrap_or(0) == self.generation
            && let Some(state) = versions.revisions.get_mut(key)
            && state.claimed == self.revision
            && state.written < self.revision
        {
            state.claimed = self.base;
            drop(versions);
        }
    }
}

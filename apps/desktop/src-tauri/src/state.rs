//! Process-wide state shared by Tauri commands.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

#[derive(Default)]
pub struct AppState {
    /// Cancellation flag of the running plan/apply operation.
    cancel: Mutex<Option<Arc<AtomicBool>>>,
    /// One long operation at a time (plan, apply, undo).
    busy: AtomicBool,
}

/// RAII guard that clears the busy flag when dropped.
pub struct BusyGuard<'a> {
    state: &'a AppState,
}

impl Drop for BusyGuard<'_> {
    fn drop(&mut self) {
        self.state.busy.store(false, Ordering::SeqCst);
    }
}

impl AppState {
    pub fn try_busy(&self) -> Option<BusyGuard<'_>> {
        if self
            .busy
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_ok()
        {
            Some(BusyGuard { state: self })
        } else {
            None
        }
    }

    pub fn set_cancel(&self, flag: Option<Arc<AtomicBool>>) {
        if let Ok(mut slot) = self.cancel.lock() {
            *slot = flag;
        }
    }

    pub fn cancel(&self) {
        if let Ok(slot) = self.cancel.lock()
            && let Some(flag) = slot.as_ref()
        {
            flag.store(true, Ordering::SeqCst);
        }
    }
}

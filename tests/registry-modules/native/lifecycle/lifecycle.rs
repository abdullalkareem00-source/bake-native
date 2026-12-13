// Lifecycle on Windows: thread-safe app lifecycle state tracker with subscription management.
// Spec: Lifecycle.native.ts next to this file. Copied into the app by `bake add lifecycle`
// (registry/modules/lifecycle); the app owns it.

use crate::lifecycle_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

type Listener = Arc<dyn Fn(AppLifecycleState) + Send + Sync>;

/// `native.Lifecycle`: tracks foreground/inactive/background state on Windows.
///
/// The host window loop may call [`LifecycleModule::set_state`] when focus or minimization
/// changes; active JS subscribers receive every distinct state transition.
pub struct LifecycleModule {
    state: Arc<Mutex<AppLifecycleState>>,
    listeners: Arc<Mutex<Vec<(u64, Listener)>>>,
    next_id: AtomicU64,
}

impl Default for LifecycleModule {
    fn default() -> Self {
        Self {
            state: Arc::new(Mutex::new(AppLifecycleState::Active)),
            listeners: Arc::new(Mutex::new(Vec::new())),
            next_id: AtomicU64::new(1),
        }
    }
}

impl LifecycleModule {
    /// Updates the current lifecycle state and notifies all active subscribers if it changed.
    pub fn set_state(&self, next: AppLifecycleState) {
        let changed = {
            let mut guard = self.state.lock().unwrap();
            if *guard == next {
                false
            } else {
                *guard = next.clone();
                true
            }
        };
        if !changed {
            return;
        }
        let snapshot: Vec<Listener> = self
            .listeners
            .lock()
            .unwrap()
            .iter()
            .map(|(_, l)| Arc::clone(l))
            .collect();
        for listener in snapshot {
            listener(next.clone());
        }
    }
}

impl LifecycleSpec for LifecycleModule {
    fn get_state(&self) -> Result<AppLifecycleState, ModuleError> {
        Ok(self.state.lock().unwrap().clone())
    }

    fn on_state_change(
        &self,
        emit: Box<dyn Fn(AppLifecycleState) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let listener: Listener = Arc::from(emit);
        self.listeners.lock().unwrap().push((id, listener));
        let listeners = Arc::clone(&self.listeners);
        Ok(Box::new(move || {
            listeners.lock().unwrap().retain(|(entry_id, _)| *entry_id != id);
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_active_and_notifies_subscribers() {
        let lifecycle = LifecycleModule::default();
        assert_eq!(lifecycle.get_state().unwrap(), AppLifecycleState::Active);

        let seen = Arc::new(Mutex::new(Vec::new()));
        let seen_clone = Arc::clone(&seen);
        let stop = lifecycle
            .on_state_change(Box::new(move |s| {
                seen_clone.lock().unwrap().push(s);
            }))
            .unwrap();

        lifecycle.set_state(AppLifecycleState::Inactive);
        lifecycle.set_state(AppLifecycleState::Inactive); // duplicate ignored
        lifecycle.set_state(AppLifecycleState::Background);
        stop();
        lifecycle.set_state(AppLifecycleState::Active); // unsubscribed

        assert_eq!(
            *seen.lock().unwrap(),
            vec![AppLifecycleState::Inactive, AppLifecycleState::Background]
        );
        assert_eq!(lifecycle.get_state().unwrap(), AppLifecycleState::Active);
    }
}

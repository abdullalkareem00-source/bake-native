// Notifications on Windows: local notification scheduling, badge tracking, push token storage,
// and in-process notification event delivery. Spec: Notifications.native.ts next to this file.
// Copied into the app by `bake add notifications` (registry/modules/notifications); the app owns it.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::notifications_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

type ListenerMap = HashMap<u64, Arc<dyn Fn(NotificationPayload) + Send + Sync>>;

struct Inner {
    badge_count: i64,
    push_token: Option<String>,
    pending: HashMap<String, Arc<AtomicBool>>,
    receive_listeners: ListenerMap,
    response_listeners: ListenerMap,
}

pub struct NotificationsModule {
    next_id: AtomicU64,
    inner: Arc<Mutex<Inner>>,
}

impl Default for NotificationsModule {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            inner: Arc::new(Mutex::new(Inner {
                badge_count: 0,
                push_token: None,
                pending: HashMap::new(),
                receive_listeners: HashMap::new(),
                response_listeners: HashMap::new(),
            })),
        }
    }
}

impl NotificationsModule {
    fn emit_receive(inner: &Arc<Mutex<Inner>>, payload: NotificationPayload) {
        let listeners: Vec<_> = {
            let guard = inner.lock().unwrap();
            guard.receive_listeners.values().cloned().collect()
        };
        for listener in listeners {
            listener(payload.clone());
        }
    }
}

impl NotificationsSpec for NotificationsModule {
    fn schedule_local(&self, request: LocalNotificationRequest) -> Result<String, ModuleError> {
        let title = request.title.trim().to_string();
        if title.is_empty() {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Notifications.scheduleLocal: title must not be empty",
            ));
        }
        let delay = request.delaySeconds.unwrap_or(0.0);
        if !delay.is_finite() || delay < 0.0 {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Notifications.scheduleLocal: delaySeconds must be finite and >= 0",
            ));
        }
        if let Some(badge) = request.badge {
            if badge < 0 {
                return Err(ModuleError::new(
                    "E_ARGUMENT",
                    "Notifications.scheduleLocal: badge must be >= 0",
                ));
            }
        }
        let id = request
            .id
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| format!("notif-{}", self.next_id.fetch_add(1, Ordering::Relaxed)));
        let payload = NotificationPayload {
            id: id.clone(),
            title: Some(title),
            body: request.body,
            data: request.data,
        };
        if let Some(badge) = request.badge {
            self.inner.lock().unwrap().badge_count = badge;
        }

        let cancelled = Arc::new(AtomicBool::new(false));
        {
            let mut guard = self.inner.lock().unwrap();
            if let Some(prev) = guard.pending.insert(id.clone(), cancelled.clone()) {
                prev.store(true, Ordering::Relaxed);
            }
        }

        let inner = self.inner.clone();
        let id_copy = id.clone();
        if delay > 0.0 {
            let sleep_dur = Duration::try_from_secs_f64(delay).map_err(|_| {
                ModuleError::new(
                    "E_ARGUMENT",
                    "Notifications.scheduleLocal: delaySeconds is out of range",
                )
            })?;
            std::thread::spawn(move || {
                std::thread::sleep(sleep_dur);
                if cancelled.load(Ordering::Relaxed) {
                    return;
                }
                inner.lock().unwrap().pending.remove(&id_copy);
                Self::emit_receive(&inner, payload);
            });
        } else {
            self.inner.lock().unwrap().pending.remove(&id_copy);
            Self::emit_receive(&inner, payload);
        }
        Ok(id)
    }

    fn cancel(&self, id: String) -> Result<(), ModuleError> {
        if let Some(flag) = self.inner.lock().unwrap().pending.remove(&id) {
            flag.store(true, Ordering::Relaxed);
        }
        Ok(())
    }

    fn cancel_all(&self) -> Result<(), ModuleError> {
        let mut guard = self.inner.lock().unwrap();
        for (_, flag) in guard.pending.drain() {
            flag.store(true, Ordering::Relaxed);
        }
        Ok(())
    }

    fn get_badge_count(&self) -> Result<i64, ModuleError> {
        Ok(self.inner.lock().unwrap().badge_count)
    }

    fn set_badge_count(&self, count: i64) -> Result<(), ModuleError> {
        if count < 0 {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Notifications.setBadgeCount: count must be >= 0",
            ));
        }
        self.inner.lock().unwrap().badge_count = count;
        Ok(())
    }

    fn get_push_token(&self) -> Result<Option<String>, ModuleError> {
        Ok(self.inner.lock().unwrap().push_token.clone())
    }

    fn get_device_push_token(&self) -> Result<Option<DevicePushToken>, ModuleError> {
        Ok(None)
    }

    fn on_token_change(&self, _emit: Box<dyn Fn(String) + Send + Sync>) -> Result<Subscription, ModuleError> {
        Ok(Box::new(|| {}))
    }

    fn get_initial_response(&self) -> Result<Option<NotificationPayload>, ModuleError> {
        Ok(None)
    }

    fn on_receive(
        &self,
        emit: Box<dyn Fn(NotificationPayload) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        let token = self.next_id.fetch_add(1, Ordering::Relaxed);
        self.inner
            .lock()
            .unwrap()
            .receive_listeners
            .insert(token, Arc::from(emit));
        let inner = self.inner.clone();
        Ok(Box::new(move || {
            inner.lock().unwrap().receive_listeners.remove(&token);
        }))
    }

    fn on_response(
        &self,
        emit: Box<dyn Fn(NotificationPayload) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        let token = self.next_id.fetch_add(1, Ordering::Relaxed);
        self.inner
            .lock()
            .unwrap()
            .response_listeners
            .insert(token, Arc::from(emit));
        let inner = self.inner.clone();
        Ok(Box::new(move || {
            inner.lock().unwrap().response_listeners.remove(&token);
        }))
    }
}

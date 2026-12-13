use crate::{DesktopHostHandle, DesktopModuleResult, JsiValue};
use futures_util::FutureExt;
use std::{
    collections::HashMap,
    future::Future,
    panic::{AssertUnwindSafe, catch_unwind},
};

const PANIC_ERROR: &str = "E_NATIVE: native module panicked";

// Keep unwinding app callbacks inside Rust. Only the failed call is discarded, never retried.
pub(crate) fn guard_module_call<T>(call: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    catch_unwind(AssertUnwindSafe(call)).unwrap_or_else(|_| Err(PANIC_ERROR.into()))
}

type Method =
    Box<dyn Fn(u32, &[JsiValue], &DesktopHostHandle) -> DesktopModuleResult + Send + Sync>;

enum Member {
    Function(Method),
    Event { call: Method, active: bool },
    Constant(JsiValue),
}

/// Members exposed to the bundle on one desktop host as `native.<name>`.
/// Build the definition before loading the bundle. Duplicate and inaccessible names are programmer errors.
pub struct ModuleDefinition {
    pub(crate) name: &'static str,
    members: HashMap<&'static str, Member>,
}

impl ModuleDefinition {
    pub fn new(name: &'static str) -> Self {
        assert!(
            name.starts_with(|c: char| c.is_ascii_uppercase()) && identifier(name),
            "invalid native module name: {name}"
        );
        Self {
            name,
            members: HashMap::new(),
        }
    }

    /// A synchronous method runs on the JS thread. Return Err to throw.
    pub fn function<Args, R: Into<JsiValue>>(
        self,
        name: &'static str,
        call: impl Invoke<Args, Result<R, String>>,
    ) -> Self {
        self.raw_function(checked_method(name), move |_, args, _| {
            DesktopModuleResult::Sync(call.invoke(args).and_then(|r| r.map(Into::into)))
        })
    }

    /// The future runs on the desktop Tokio runtime. Return Err to reject the JS promise.
    pub fn async_function<Args, R: Into<JsiValue>, F>(
        self,
        name: &'static str,
        call: impl Invoke<Args, F>,
    ) -> Self
    where
        F: Future<Output = Result<R, String>> + Send + 'static,
    {
        self.raw_function(checked_method(name), move |id, args, host| {
            match guard_module_call(|| call.invoke(args))
                .and_then(|future| Ok((crate::async_runtime()?, future)))
            {
                Ok((runtime, future)) => {
                    let host = host.clone();
                    runtime.spawn(async move {
                        let work = async move { future.await.map(Into::into) };
                        let result = AssertUnwindSafe(work)
                            .catch_unwind()
                            .await
                            .unwrap_or_else(|_| Err(PANIC_ERROR.into()));
                        host.settle_promise(id, result);
                    });
                }
                Err(error) => host.settle_promise(id, Err(error)),
            }
            DesktopModuleResult::AsyncPending
        })
    }

    pub fn constant(self, name: &'static str, value: JsiValue) -> Self {
        self.member(name, Member::Constant(value))
    }

    /// Adapter for a registry module, including its `onX(active)` event subscriptions.
    pub fn raw_function(
        self,
        name: &'static str,
        call: impl Fn(u32, &[JsiValue], &DesktopHostHandle) -> DesktopModuleResult
        + Send
        + Sync
        + 'static,
    ) -> Self {
        let call = Box::new(call);
        let member = if is_event(name) {
            Member::Event {
                call,
                active: false,
            }
        } else {
            Member::Function(call)
        };
        self.member(name, member)
    }

    fn member(mut self, name: &'static str, member: Member) -> Self {
        assert!(
            identifier(name) && !matches!(name, "then" | "toJSON"),
            "invalid native member: {name}"
        );
        assert!(
            self.members.insert(name, member).is_none(),
            "duplicate native member: {name}"
        );
        self
    }

    pub(crate) fn invoke(
        &mut self,
        name: &str,
        id: u32,
        args: &[JsiValue],
        host: &DesktopHostHandle,
    ) -> Option<DesktopModuleResult> {
        match self.members.get_mut(name)? {
            Member::Function(call) => Some(call(id, args, host)),
            Member::Constant(_) => None,
            Member::Event { call, active } => {
                let [JsiValue::Bool(start)] = args else {
                    return Some(DesktopModuleResult::Sync(Err(
                        "E_ARGUMENT: expected subscription state".into(),
                    )));
                };
                let result = call(id, args, &host.subscription_handle());
                *active = *start && matches!(result, DesktopModuleResult::Sync(Ok(_)));
                Some(result)
            }
        }
    }

    pub(crate) fn cancel_subscriptions(&mut self, host: &DesktopHostHandle) {
        for member in self.members.values_mut() {
            if let Member::Event { call, active } = member {
                if std::mem::take(active) {
                    call(0, &[JsiValue::Bool(false)], &host.subscription_handle());
                }
            }
        }
    }

    /// The bootstrap installs `[name]` as a method and `[name, value]` as a readonly constant.
    pub(crate) fn bindings(&self) -> JsiValue {
        JsiValue::Array(
            self.members
                .iter()
                .map(|(&name, member)| {
                    let mut entry = vec![JsiValue::from(name)];
                    if let Member::Constant(value) = member {
                        entry.push(value.clone());
                    }
                    JsiValue::Array(entry)
                })
                .collect(),
        )
    }
}

fn is_event(name: &str) -> bool {
    name.strip_prefix("on")
        .is_some_and(|s| s.starts_with(|c: char| c.is_ascii_uppercase()))
}

fn checked_method(name: &'static str) -> &'static str {
    assert!(!is_event(name), "reserved event name: {name}");
    name
}

fn identifier(name: &str) -> bool {
    name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
}

trait Argument: Sized {
    fn read(value: &JsiValue) -> Option<Self>;
}

impl Argument for String {
    fn read(value: &JsiValue) -> Option<Self> {
        value.as_str().map(str::to_owned)
    }
}
impl Argument for f64 {
    fn read(value: &JsiValue) -> Option<Self> {
        value.as_f64()
    }
}
impl Argument for bool {
    fn read(value: &JsiValue) -> Option<Self> {
        value.as_bool()
    }
}
impl Argument for JsiValue {
    fn read(value: &JsiValue) -> Option<Self> {
        Some(value.clone())
    }
}

// Args distinguishes the different Fn implementations without exposing tuple syntax to callers.
pub trait Invoke<Args, R>: Send + Sync + 'static {
    fn invoke(&self, args: &[JsiValue]) -> Result<R, String>;
}

macro_rules! callable {
    ($($arg:ident : $ty:ident),*) => {
        impl<F, R, $($ty: Argument),*> Invoke<($($ty,)*), R> for F
        where F: Fn($($ty),*) -> R + Send + Sync + 'static {
            fn invoke(&self, args: &[JsiValue]) -> Result<R, String> {
                let [$($arg),*] = args else { return Err("E_ARGUMENT: wrong argument count".into()) };
                Ok(self($($ty::read($arg).ok_or_else(|| {
                    format!("E_ARGUMENT: expected {}", std::any::type_name::<$ty>())
                })?),*))
            }
        }
    };
}

callable!();
callable!(a: A);
callable!(a: A, b: B);
callable!(a: A, b: B, c: C);
callable!(a: A, b: B, c: C, d: D);

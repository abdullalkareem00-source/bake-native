// Included only in a greenfield app linking Swift modules. See RegistryBridge.swift.
use bake_host_gpui::{DesktopHostHandle, DesktopModuleResult, JsiValue, ModuleDefinition};
use bake_jsi::{
    BakeJsiValueRaw as RawValue, bake_jsi_value_array_push, bake_jsi_value_free,
    bake_jsi_value_new_array,
};
use std::{ffi::c_void, sync::Arc};

unsafe extern "C" {
    fn bake_mac_module_create(index: usize) -> *mut c_void;
    fn bake_mac_module_release(module: *mut c_void);
    fn bake_mac_module_call(
        module: *mut c_void,
        index: usize,
        args: *const RawValue,
        callback: *mut c_void,
        deliver: extern "C" fn(*mut c_void, *const RawValue, bool),
        release: extern "C" fn(*mut c_void),
        failed: &mut bool,
    ) -> *mut RawValue;
}

struct Callback {
    host: DesktopHostHandle,
    id: u32,
    event: Option<String>,
}

extern "C" fn deliver(ctx: *mut c_void, raw: *const RawValue, failed: bool) {
    // Swift borrows the callback and value for this invocation.
    let (callback, value) = unsafe { (&*ctx.cast::<Callback>(), JsiValue::from_raw(raw)) };
    if let Some(event) = &callback.event {
        callback.host.emit_host_event(event, value);
    } else {
        let result = if failed {
            Err(value.to_lossy_string())
        } else {
            Ok(value)
        };
        callback.host.settle_promise(callback.id, result);
    }
}

extern "C" fn release(ctx: *mut c_void) {
    // Swift transfers the box back once, upon releasing the last callback reference.
    unsafe { drop(Box::from_raw(ctx.cast::<Callback>())) };
}

struct SwiftModule(*mut c_void);

// GPUI dispatches methods on its main thread. The retained Swift reference can drop on any thread.
unsafe impl Send for SwiftModule {}
unsafe impl Sync for SwiftModule {}

impl Drop for SwiftModule {
    fn drop(&mut self) {
        unsafe { bake_mac_module_release(self.0) };
    }
}

impl SwiftModule {
    fn call(
        &self,
        index: usize,
        args: &[JsiValue],
        callback: Option<Callback>,
    ) -> Result<JsiValue, String> {
        let callback = callback.map_or(std::ptr::null_mut(), |c| Box::into_raw(Box::new(c)).cast());
        let mut failed = false;

        // The argument tree is borrowed, the returned tree is transferred to us.
        unsafe {
            let array = bake_jsi_value_new_array(args.len());
            for arg in args {
                bake_jsi_value_array_push(array, arg.to_raw());
            }
            let raw = bake_mac_module_call(
                self.0,
                index,
                array,
                callback,
                deliver,
                release,
                &mut failed,
            );
            bake_jsi_value_free(array);
            if raw.is_null() {
                return Ok(JsiValue::Undefined);
            }
            let value = JsiValue::from_raw(raw);
            bake_jsi_value_free(raw);
            if failed {
                Err(value.to_lossy_string())
            } else {
                Ok(value)
            }
        }
    }
}

pub(super) fn swift_module(
    index: usize,
    name: &'static str,
    members: &[(&'static str, &'static str)],
) -> ModuleDefinition {
    let module = Arc::new(SwiftModule(unsafe { bake_mac_module_create(index) }));
    let mut definition = ModuleDefinition::new(name);
    for (i, &(key, kind)) in members.iter().enumerate() {
        if kind == "constant" {
            definition = definition.constant(
                key,
                module.call(i, &[], None).expect("nonthrowing constant"),
            );
            continue;
        }
        let module = module.clone();
        definition = definition.raw_function(key, move |id, args, host| {
            let promise = kind == "asyncFunction";
            let event = kind == "event" && args.first() == Some(&JsiValue::Bool(true));
            let callback = (promise || event).then(|| Callback {
                host: host.clone(),
                id,
                event: event.then(|| format!("{name}.{key}")),
            });
            let result = module.call(i, args, callback);
            if promise {
                if result.is_err() {
                    host.settle_promise(id, result);
                }
                DesktopModuleResult::AsyncPending
            } else {
                DesktopModuleResult::Sync(result)
            }
        });
    }
    definition
}

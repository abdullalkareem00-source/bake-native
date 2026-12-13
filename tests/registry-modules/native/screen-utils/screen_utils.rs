// ScreenUtils on Windows: kernel32 PowerCreateRequest / PowerSetRequest / PowerClearRequest for
// process-scoped display keep-awake and user32 GetSystemMetrics for display orientation.
// Spec: ScreenUtils.native.ts next to this file. Copied into the app by `bake add screen-utils`
// (registry/modules/screen-utils); the app owns it.

use std::sync::Mutex;

use crate::screen_utils_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

#[derive(Default)]
pub struct ScreenUtilsModule {
    power_request: Mutex<Option<win32::PowerRequestHandle>>,
}

impl Drop for ScreenUtilsModule {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.power_request.lock() {
            if let Some(handle) = guard.take() {
                win32::release_keep_awake(handle);
            }
        }
    }
}

impl ScreenUtilsSpec for ScreenUtilsModule {
    fn set_keep_awake(&self, enabled: bool) -> Result<(), ModuleError> {
        let mut guard = self.power_request.lock().unwrap();
        if enabled {
            if guard.is_none() {
                *guard = Some(win32::acquire_keep_awake()?);
            }
        } else if let Some(handle) = guard.take() {
            win32::release_keep_awake(handle);
        }
        Ok(())
    }

    fn get_brightness(&self) -> Result<f64, ModuleError> {
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: ScreenUtils.getBrightness is not available without monitor WMI/DXVA access",
        ))
    }

    fn set_brightness(&self, value: f64) -> Result<(), ModuleError> {
        if !value.is_finite() || !(0.0..=1.0).contains(&value) {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "ScreenUtils.setBrightness: value must be finite and in [0, 1]",
            ));
        }
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: ScreenUtils.setBrightness is not available without monitor WMI/DXVA access",
        ))
    }

    fn get_orientation(&self) -> Result<ScreenOrientation, ModuleError> {
        Ok(win32::orientation())
    }

    fn lock_orientation(&self, _lock: OrientationLock) -> Result<(), ModuleError> {
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: ScreenUtils.lockOrientation is not supported on desktop",
        ))
    }

    fn unlock_orientation(&self) -> Result<(), ModuleError> {
        Ok(())
    }

    fn prevent_screen_capture(&self, _enabled: bool) -> Result<(), ModuleError> {
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: ScreenUtils.preventScreenCapture requires a host HWND (SetWindowDisplayAffinity)",
        ))
    }

    fn on_orientation_change(
        &self,
        _emit: Box<dyn Fn(ScreenOrientation) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        Ok(Box::new(|| {}))
    }
}

mod win32 {
    use std::ffi::c_void;

    use crate::screen_utils_spec::ScreenOrientation;
    use bake_runtime::modules::ModuleError;

    const POWER_REQUEST_CONTEXT_VERSION: u32 = 0;
    const POWER_REQUEST_CONTEXT_SIMPLE_STRING: u32 = 0x0000_0001;
    const POWER_REQUEST_DISPLAY_REQUIRED: u32 = 0;
    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;

    pub struct PowerRequestHandle(*mut c_void);
    unsafe impl Send for PowerRequestHandle {}

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct ReasonContextDetailed {
        localized_reason_module: *mut c_void,
        localized_reason_id: u32,
        reason_string_count: u32,
        reason_strings: *mut *mut u16,
    }

    #[repr(C)]
    union ReasonContextReason {
        detailed: ReasonContextDetailed,
        simple_reason_string: *mut u16,
    }

    #[repr(C)]
    struct ReasonContext {
        version: u32,
        flags: u32,
        reason: ReasonContextReason,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn PowerCreateRequest(context: *const ReasonContext) -> *mut c_void;
        fn PowerSetRequest(power_request: *mut c_void, request_type: u32) -> i32;
        fn PowerClearRequest(power_request: *mut c_void, request_type: u32) -> i32;
        fn CloseHandle(handle: *mut c_void) -> i32;
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetSystemMetrics(index: i32) -> i32;
    }

    pub fn acquire_keep_awake() -> Result<PowerRequestHandle, ModuleError> {
        let mut reason: Vec<u16> = "BakeNative ScreenUtils keep-awake\0".encode_utf16().collect();
        let ctx = ReasonContext {
            version: POWER_REQUEST_CONTEXT_VERSION,
            flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING,
            reason: ReasonContextReason {
                simple_reason_string: reason.as_mut_ptr(),
            },
        };
        let invalid = (-1isize) as *mut c_void;
        let handle = unsafe { PowerCreateRequest(&ctx) };
        if handle.is_null() || handle == invalid {
            return Err(ModuleError::new("E_FAILED", "PowerCreateRequest failed"));
        }
        let ok = unsafe { PowerSetRequest(handle, POWER_REQUEST_DISPLAY_REQUIRED) };
        if ok == 0 {
            unsafe { CloseHandle(handle) };
            return Err(ModuleError::new("E_FAILED", "PowerSetRequest failed"));
        }
        Ok(PowerRequestHandle(handle))
    }

    pub fn release_keep_awake(handle: PowerRequestHandle) {
        unsafe {
            PowerClearRequest(handle.0, POWER_REQUEST_DISPLAY_REQUIRED);
            CloseHandle(handle.0);
        }
    }

    pub fn orientation() -> ScreenOrientation {
        let w = unsafe { GetSystemMetrics(SM_CXSCREEN) };
        let h = unsafe { GetSystemMetrics(SM_CYSCREEN) };
        if w <= 0 || h <= 0 {
            ScreenOrientation::Unknown
        } else if w >= h {
            ScreenOrientation::LandscapeLeft
        } else {
            ScreenOrientation::Portrait
        }
    }
}

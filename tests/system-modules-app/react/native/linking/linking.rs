// Linking on Windows: ShellExecuteW, URL protocol registry lookup and initial launch URL.
// Spec: Linking.native.ts next to this file. Copied into the app by `bake add linking`
// (registry/modules/linking); the app owns it.

use crate::linking_spec::*;
use bake_runtime::modules::ModuleError;

/// `native.Linking`: the async members run on a worker thread (the generated glue), so
/// ShellExecuteW, which may start an app and block on it, is off the JS thread.
#[derive(Default)]
pub struct LinkingModule;

impl LinkingSpec for LinkingModule {
    fn open_url(&self, url: String) -> Result<(), ModuleError> {
        open_url_win32(&url)
    }

    fn can_open_url(&self, url: String) -> Result<bool, ModuleError> {
        Ok(scheme_of(&url).is_some_and(|s| scheme_handled(&s)))
    }

    fn get_initial_url(&self) -> Result<Option<String>, ModuleError> {
        Ok(initial_url())
    }

    fn get_initial_url_sync(&self) -> Result<Option<String>, ModuleError> {
        Ok(initial_url())
    }

    fn open_settings(&self) -> Result<(), ModuleError> {
        open_url_win32(settings_url(packaged(), false))
    }

    fn open_notification_settings(&self) -> Result<(), ModuleError> {
        open_url_win32(settings_url(packaged(), true))
    }
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn scheme_of(url: &str) -> Option<String> {
    let idx = url.find(':')?;
    let s = &url[..idx];
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'-' | b'.')) {
        return None;
    }
    Some(s.to_ascii_lowercase())
}

fn initial_url() -> Option<String> {
    std::env::var("BAKE_INITIAL_URL").ok().filter(|v| !v.is_empty())
}

fn open_url_win32(url: &str) -> Result<(), ModuleError> {
    #[link(name = "shell32")]
    unsafe extern "system" {
        fn ShellExecuteW(
            hwnd: *mut core::ffi::c_void,
            op: *const u16,
            file: *const u16,
            params: *const u16,
            dir: *const u16,
            show: i32,
        ) -> isize;
    }
    const SW_SHOWNORMAL: i32 = 1;
    let op = wide("open");
    let file = wide(url);
    let rc = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if rc <= 32 {
        return Err(ModuleError::new("E_OPEN_URL", format!("ShellExecuteW failed ({rc})")));
    }
    Ok(())
}

fn scheme_handled(scheme: &str) -> bool {
    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn RegOpenKeyExW(
            hkey: isize,
            subkey: *const u16,
            options: u32,
            sam: u32,
            out: *mut isize,
        ) -> i32;
        fn RegCloseKey(hkey: isize) -> i32;
    }
    const HKEY_CLASSES_ROOT: isize = 0x80000000u32 as i32 as isize;
    const KEY_READ: u32 = 0x20019;
    let key = wide(scheme);
    let mut handle: isize = 0;
    let rc = unsafe { RegOpenKeyExW(HKEY_CLASSES_ROOT, key.as_ptr(), 0, KEY_READ, &mut handle) };
    if rc == 0 {
        unsafe { RegCloseKey(handle) };
        true
    } else {
        false
    }
}

/// The Settings page openSettings (or openNotificationSettings) opens.
fn settings_url(packaged: bool, notifications: bool) -> &'static str {
    match (notifications, packaged) {
        (true, _) => "ms-settings:notifications",
        (false, true) => "ms-settings:appsfeatures-app",
        (false, false) => "ms-settings:privacy",
    }
}

/// Whether the process has package identity (GetCurrentPackageFamilyName answers
/// APPMODEL_ERROR_NO_PACKAGE without it).
fn packaged() -> bool {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentPackageFamilyName(len: *mut u32, name: *mut u16) -> i32;
    }
    const APPMODEL_ERROR_NO_PACKAGE: i32 = 15700;
    let mut len = 0u32;
    unsafe { GetCurrentPackageFamilyName(&mut len, std::ptr::null_mut()) != APPMODEL_ERROR_NO_PACKAGE }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_pages() {
        assert_eq!(settings_url(true, false), "ms-settings:appsfeatures-app");
        assert_eq!(settings_url(false, false), "ms-settings:privacy");
        assert_eq!(settings_url(true, true), "ms-settings:notifications");
        assert_eq!(settings_url(false, true), "ms-settings:notifications");
    }

    /// `cargo test` runs unpackaged.
    #[test]
    fn a_test_process_is_unpackaged() {
        assert!(!packaged());
    }
}

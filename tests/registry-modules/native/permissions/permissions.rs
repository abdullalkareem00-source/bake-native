// Permissions on Windows: reads Windows Privacy ConsentStore capability settings from the user
// registry (HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore)
// for desktop apps. Spec: Permissions.native.ts next to this file. Copied into the app by
// `bake add permissions` (registry/modules/permissions); the app owns it.

use crate::permissions_spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct PermissionsModule;

impl PermissionsSpec for PermissionsModule {
    fn status(&self, name: PermissionName) -> Result<PermissionState, ModuleError> {
        Ok(win32::capability_status(&name))
    }

    fn request(&self, name: PermissionName) -> Result<PermissionState, ModuleError> {
        // Desktop Windows apps cannot trigger modal runtime prompts for privacy capabilities;
        // return the current ConsentStore state (apps can direct users to Settings via Linking).
        Ok(win32::capability_status(&name))
    }

    fn can_ask_again(&self, _name: PermissionName) -> Result<bool, ModuleError> {
        // Desktop Win32 apps cannot display modal OS runtime permission prompts.
        Ok(false)
    }
}

fn consent_store_key(name: &PermissionName) -> Option<&'static str> {
    match name {
        PermissionName::Camera => Some("webcam"),
        PermissionName::Microphone => Some("microphone"),
        PermissionName::Location | PermissionName::LocationAlways => Some("location"),
        PermissionName::Photos => Some("picturesLibrary"),
        PermissionName::Contacts => Some("contacts"),
        PermissionName::Calendars => Some("appointments"),
        PermissionName::Bluetooth => Some("bluetoothSync"),
        PermissionName::Notifications | PermissionName::Biometrics => None,
    }
}

fn map_consent_value(value: Option<&str>) -> PermissionState {
    match value.map(|v| v.trim().to_ascii_lowercase()).as_deref() {
        Some("allow") => PermissionState::Granted,
        Some("deny") => PermissionState::Denied,
        Some("prompt") => PermissionState::Undetermined,
        // Desktop Win32 apps without an explicit ConsentStore deny entry default to granted.
        _ => PermissionState::Granted,
    }
}

mod win32 {
    use super::{consent_store_key, map_consent_value};
    use crate::permissions_spec::{PermissionName, PermissionState};
    use std::ffi::c_void;

    const HKEY_CURRENT_USER: isize = 0x8000_0001u32 as i32 as isize;
    const RRF_RT_REG_SZ: u32 = 0x2;
    const ERROR_SUCCESS: i32 = 0;

    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn RegGetValueW(
            key: isize,
            sub: *const u16,
            value: *const u16,
            flags: u32,
            kind: *mut u32,
            data: *mut c_void,
            len: *mut u32,
        ) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn read_reg_sz(subkey: &str, value_name: &str) -> Option<String> {
        let sub = wide(subkey);
        let val = wide(value_name);
        let mut len = 0u32;
        unsafe {
            if RegGetValueW(
                HKEY_CURRENT_USER,
                sub.as_ptr(),
                val.as_ptr(),
                RRF_RT_REG_SZ,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                &mut len,
            ) != ERROR_SUCCESS
                || len == 0
            {
                return None;
            }
            let mut buf = vec![0u16; (len as usize).div_ceil(2) + 1];
            if RegGetValueW(
                HKEY_CURRENT_USER,
                sub.as_ptr(),
                val.as_ptr(),
                RRF_RT_REG_SZ,
                std::ptr::null_mut(),
                buf.as_mut_ptr().cast(),
                &mut len,
            ) != ERROR_SUCCESS
            {
                return None;
            }
            let nul = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            Some(String::from_utf16_lossy(&buf[..nul]))
        }
    }

    pub fn capability_status(name: &PermissionName) -> PermissionState {
        if matches!(name, PermissionName::Biometrics) {
            return PermissionState::Restricted;
        }
        if matches!(name, PermissionName::Notifications) {
            return PermissionState::Granted;
        }
        let Some(cap) = consent_store_key(name) else {
            return PermissionState::Granted;
        };
        let non_packaged = format!(
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{cap}\\NonPackaged"
        );
        if let Some(v) = read_reg_sz(&non_packaged, "Value") {
            return map_consent_value(Some(&v));
        }
        let base = format!(
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{cap}"
        );
        map_consent_value(read_reg_sz(&base, "Value").as_deref())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn consent_store_mapping() {
        assert_eq!(map_consent_value(Some("Allow")), PermissionState::Granted);
        assert_eq!(map_consent_value(Some("Deny")), PermissionState::Denied);
        assert_eq!(map_consent_value(Some("Prompt")), PermissionState::Undetermined);
        assert_eq!(map_consent_value(None), PermissionState::Granted);
    }

    #[test]
    fn capability_keys() {
        assert_eq!(consent_store_key(&PermissionName::Camera), Some("webcam"));
        assert_eq!(consent_store_key(&PermissionName::Microphone), Some("microphone"));
        assert_eq!(consent_store_key(&PermissionName::Location), Some("location"));
        assert_eq!(consent_store_key(&PermissionName::Notifications), None);
    }
}

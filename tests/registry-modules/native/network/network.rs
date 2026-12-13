// Network on Windows: wininet InternetGetConnectedState for connectivity state and a background
// watcher thread for change notifications. Spec: Network.native.ts next to this file. Copied into
// the app by `bake add network` (registry/modules/network); the app owns it.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use crate::network_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

#[derive(Default)]
pub struct NetworkModule;

impl NetworkSpec for NetworkModule {
    fn get_state(&self) -> Result<NetworkState, ModuleError> {
        Ok(win32::current_state())
    }

    fn on_change(
        &self,
        emit: Box<dyn Fn(NetworkState) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        let running = Arc::new(AtomicBool::new(true));
        let flag = running.clone();
        std::thread::spawn(move || {
            let mut last = win32::current_state();
            while flag.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_secs(2));
                if !flag.load(Ordering::Relaxed) {
                    break;
                }
                let next = win32::current_state();
                if next.isConnected != last.isConnected
                    || next.isInternetReachable != last.isInternetReachable
                    || next.connectionType != last.connectionType
                {
                    last = next.clone();
                    emit(next);
                }
            }
        });
        Ok(Box::new(move || {
            running.store(false, Ordering::Relaxed);
        }))
    }
}

mod win32 {
    use crate::network_spec::{NetworkState, NetworkType};

    const INTERNET_CONNECTION_MODEM: u32 = 0x01;
    const INTERNET_CONNECTION_LAN: u32 = 0x02;
    const INTERNET_CONNECTION_PROXY: u32 = 0x04;
    const INTERNET_CONNECTION_OFFLINE: u32 = 0x20;

    #[link(name = "wininet")]
    unsafe extern "system" {
        fn InternetGetConnectedState(flags: *mut u32, reserved: u32) -> i32;
    }

    pub fn current_state() -> NetworkState {
        let mut flags: u32 = 0;
        let ok = unsafe { InternetGetConnectedState(&mut flags, 0) } != 0;
        let offline = (flags & INTERNET_CONNECTION_OFFLINE) != 0;
        let connected = ok && !offline;
        let connection_type = if !connected {
            NetworkType::None
        } else if (flags & INTERNET_CONNECTION_LAN) != 0 {
            NetworkType::Ethernet
        } else if (flags & INTERNET_CONNECTION_MODEM) != 0 {
            NetworkType::Cellular
        } else if (flags & INTERNET_CONNECTION_PROXY) != 0 {
            NetworkType::Other
        } else {
            NetworkType::Unknown
        };
        NetworkState {
            isConnected: connected,
            isInternetReachable: connected,
            connectionType: connection_type,
        }
    }
}

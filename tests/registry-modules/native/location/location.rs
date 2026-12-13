// Location on Windows: stores watch options and reports E_UNAVAILABLE for GPS fixes unless
// wired to a WinRT Windows.Devices.Geolocation.Geolocator provider. Spec: Location.native.ts
// next to this file. Copied into the app by `bake add location` (registry/modules/location);
// the app owns it.

use std::sync::Mutex;

use crate::location_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

#[derive(Default)]
pub struct LocationModule {
    watch_options: Mutex<Option<LocationOptions>>,
}

impl LocationSpec for LocationModule {
    fn get_current_position(&self, options: Option<LocationOptions>) -> Result<LocationCoords, ModuleError> {
        if let Some(ref opts) = options {
            validate_options(opts, "getCurrentPosition")?;
        }
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: Location.getCurrentPosition requires WinRT Windows.Devices.Geolocation integration",
        ))
    }

    fn configure_watch(&self, options: LocationOptions) -> Result<(), ModuleError> {
        validate_options(&options, "configureWatch")?;
        *self.watch_options.lock().unwrap() = Some(options);
        Ok(())
    }

    fn on_location(
        &self,
        _emit: Box<dyn Fn(LocationCoords) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        Err(ModuleError::new(
            "E_UNAVAILABLE",
            "Windows: Location.onLocation requires WinRT Windows.Devices.Geolocation integration",
        ))
    }
}

fn validate_options(options: &LocationOptions, method: &str) -> Result<(), ModuleError> {
    if let Some(dist) = options.distanceInterval {
        if !dist.is_finite() || dist < 0.0 {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                format!("Location.{method}: distanceInterval must be finite and >= 0"),
            ));
        }
    }
    if let Some(time_ms) = options.timeIntervalMs {
        if time_ms < 0 {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                format!("Location.{method}: timeIntervalMs must be >= 0"),
            ));
        }
    }
    Ok(())
}

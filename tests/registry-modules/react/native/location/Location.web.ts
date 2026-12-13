// Location on the web: navigator.geolocation.getCurrentPosition and watchPosition.
// Spec: Location.native.ts.
import { registerWebModule } from '@bake-native/core';
import type { Location, LocationCoords, LocationOptions } from './Location.native';

function failure(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

function finiteOrUndefined(v: number | null | undefined): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function validateOptions(options: LocationOptions | null | undefined, method: string): void {
  if (!options) return;
  if (options.distanceInterval !== undefined) {
    if (!Number.isFinite(options.distanceInterval) || options.distanceInterval < 0) {
      throw failure('E_ARGUMENT', `Location.${method}: distanceInterval must be finite and >= 0`);
    }
  }
  if (options.timeIntervalMs !== undefined) {
    if (!Number.isInteger(options.timeIntervalMs) || options.timeIntervalMs < 0) {
      throw failure('E_ARGUMENT', `Location.${method}: timeIntervalMs must be an integer >= 0`);
    }
  }
}

function toPositionOptions(options?: LocationOptions | null): PositionOptions {
  const high = options?.accuracy === 'high' || options?.accuracy === 'best';
  return {
    enableHighAccuracy: high,
    maximumAge: options?.timeIntervalMs ?? 0,
  };
}

function toCoords(pos: GeolocationPosition): LocationCoords {
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    altitude: finiteOrUndefined(pos.coords.altitude),
    accuracy: finiteOrUndefined(pos.coords.accuracy),
    heading: finiteOrUndefined(pos.coords.heading),
    speed: finiteOrUndefined(pos.coords.speed),
    timestamp: pos.timestamp,
  };
}

let watchOptions: LocationOptions | null = null;

const web: Location = {
  async getCurrentPosition(options) {
    validateOptions(options, 'getCurrentPosition');
    const geo = globalThis.navigator?.geolocation;
    if (!geo) {
      throw failure('E_UNAVAILABLE', 'Location.getCurrentPosition: Geolocation API is unavailable');
    }
    return new Promise((resolve, reject) => {
      geo.getCurrentPosition(
        (pos) => resolve(toCoords(pos)),
        (err) => {
          const code = err.code === 1 ? 'E_PERMISSION' : err.code === 2 ? 'E_UNAVAILABLE' : 'E_FAILED';
          reject(failure(code, err.message || 'Location request failed'));
        },
        toPositionOptions(options),
      );
    });
  },
  async configureWatch(options) {
    validateOptions(options, 'configureWatch');
    watchOptions = options;
  },
  onLocation(emit) {
    const geo = globalThis.navigator?.geolocation;
    if (!geo) {
      throw failure('E_UNAVAILABLE', 'Location.onLocation: Geolocation API is unavailable');
    }
    const id = geo.watchPosition(
      (pos) => emit(toCoords(pos)),
      () => {},
      toPositionOptions(watchOptions),
    );
    return () => {
      geo.clearWatch(id);
    };
  },
};

registerWebModule('Location', web);

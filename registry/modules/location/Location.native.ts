// Location: current GPS coordinates and continuous location update events.
//
//   import { Location } from '../native/location/Location.native';
//   const pos = await Location.getCurrentPosition({ accuracy: 'balanced' });
//   await Location.configureWatch({ accuracy: 'high', distanceInterval: 10 });
//   const stop = Location.onLocation((coords) => console.log(coords.latitude, coords.longitude));
//
// The spec for Location.swift (iOS 17+ / macOS 14+: CoreLocation CLLocationUpdate.liveUpdates),
// Location.kt (Android: LocationManager), location.rs (Windows) and Location.web.ts.
import { NativeModuleRegistry, type Int, type NativeModule, type Unsubscribe } from '@bake-native/core';

/** Requested accuracy tier for location fixes. */
export type LocationAccuracy = 'lowest' | 'low' | 'balanced' | 'high' | 'best';

/** Options controlling accuracy and update frequency. */
export interface LocationOptions {
  /** Desired location accuracy. */
  accuracy?: LocationAccuracy;
  /** Minimum distance change in meters between updates. */
  distanceInterval?: number;
  /** Desired minimum interval in milliseconds between updates. */
  timeIntervalMs?: Int;
}

/** Geographic coordinates and kinematics from a location fix. */
export interface LocationCoords {
  /** Latitude in decimal degrees. */
  latitude: number;
  /** Longitude in decimal degrees. */
  longitude: number;
  /** Altitude in meters above sea level, when available. */
  altitude?: number;
  /** Horizontal accuracy radius in meters, when available. */
  accuracy?: number;
  /** Course / heading in degrees clockwise from true north, when available. */
  heading?: number;
  /** Ground speed in meters per second, when available. */
  speed?: number;
  /** Unix timestamp in milliseconds when the fix was recorded. */
  timestamp: number;
}

/**
 * Current device location and live location updates.
 * @permission location
 * @throws E_ARGUMENT negative or non-finite `distanceInterval` or negative `timeIntervalMs`
 * @throws E_PERMISSION location permission has not been granted
 * @throws E_UNAVAILABLE location services are unavailable on this host
 * @throws E_FAILED location fix failed or timed out
 */
export interface Location extends NativeModule {
  /** Resolves with a single current location fix. */
  getCurrentPosition(options?: LocationOptions): Promise<LocationCoords>;
  /** Configures accuracy and intervals applied to subsequent `onLocation` subscriptions. */
  configureWatch(options: LocationOptions): Promise<void>;
  /** Emits each new location fix while subscribed. */
  onLocation(listener: (coords: LocationCoords) => void): Unsubscribe;
}

export const Location = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Location>('Location');

declare module '@bake-native/core' {
  interface NativeModules {
    Location: Location;
  }
}

import type { NativeView } from '@bake-native/core';

export type MapType = 'standard' | 'satellite' | 'hybrid';

export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapMarkerEvent {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
}

/**
 * Interactive geographic map view: MKMapView on iOS / macOS, MapView on Android, MapControl on Windows, and an interactive web map element on the web.
 * @role region
 * @size css
 * @interactive
 */
export interface MapView extends NativeView {
  /**
   * Center latitude in degrees.
   * @default 37.7749
   */
  latitude?: number;
  /**
   * Center longitude in degrees.
   * @default -122.4194
   */
  longitude?: number;
  /**
   * Vertical span of the visible region in degrees.
   * @default 0.05
   */
  latitudeDelta?: number;
  /**
   * Horizontal span of the visible region in degrees.
   * @default 0.05
   */
  longitudeDelta?: number;
  /**
   * Visual tile style of the map surface.
   * @default 'standard'
   */
  mapType?: MapType;
  /**
   * Display the user's current geographic location indicator on the map.
   * @default false
   */
  showsUserLocation?: boolean;
  /** JSON-encoded array of marker objects ({ id, latitude, longitude, title }). */
  markersJson?: string;
  /** The map tiles and viewport finished initializing. */
  onMapReady(): void;
  /**
   * The visible geographic region changed from user panning, zooming, or animation.
   * @throttle 150
   */
  onRegionChange(event: MapRegion): void;
  /** A marker pin on the map was selected. */
  onMarkerPress(event: MapMarkerEvent): void;
  /** Smoothly animate the map viewport to the specified geographic region. */
  animateToRegion(latitude: number, longitude: number, latitudeDelta: number, longitudeDelta: number): Promise<void>;
  /** Adjust the map viewport to frame all markers supplied in markersJson. */
  fitToMarkers(): Promise<void>;
}

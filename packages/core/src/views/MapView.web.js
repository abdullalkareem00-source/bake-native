// Web implementation of the MapView native view (packages/core/src/views/MapView.native.ts).
// Renders an interactive map viewport with pointer panning, throttled regionchange events,
// optional user-location indicator, clickable markers from markersJson, and region commands.

const DEFAULTS = /* @__PURE__ */ Object.freeze({
  latitude: 37.7749,
  latitudeDelta: 0.05,
  longitude: -122.4194,
  longitudeDelta: 0.05,
  mapType: 'standard',
  markersJson: null,
  showsUserLocation: false,
});

const MAP_BACKGROUNDS = {
  standard: 'linear-gradient(135deg, #e8eef5 0%, #dce7dc 100%)',
  satellite: 'linear-gradient(135deg, #1b2838 0%, #243b2e 100%)',
  hybrid: 'linear-gradient(135deg, #22303c 0%, #2f4638 100%)',
};

export function defineMapViewElement() {
  if (typeof customElements === 'undefined' || customElements.get('bake-map-view')) return;

  class MapViewElement extends HTMLElement {
    #props = { ...DEFAULTS };
    #queued = false;
    #changed = new Set(Object.keys(DEFAULTS));
    #surface = null;
    #markersLayer = null;
    #userDot = null;
    #region = {
      latitude: DEFAULTS.latitude,
      longitude: DEFAULTS.longitude,
      latitudeDelta: DEFAULTS.latitudeDelta,
      longitudeDelta: DEFAULTS.longitudeDelta,
    };
    #markers = [];
    #drag = null;
    #regionchange = { last: -Infinity, held: null, timer: 0 };

    get latitude() {
      return this.#props.latitude;
    }
    set latitude(value) {
      this.#set('latitude', value ?? DEFAULTS.latitude);
    }

    get latitudeDelta() {
      return this.#props.latitudeDelta;
    }
    set latitudeDelta(value) {
      this.#set('latitudeDelta', value ?? DEFAULTS.latitudeDelta);
    }

    get longitude() {
      return this.#props.longitude;
    }
    set longitude(value) {
      this.#set('longitude', value ?? DEFAULTS.longitude);
    }

    get longitudeDelta() {
      return this.#props.longitudeDelta;
    }
    set longitudeDelta(value) {
      this.#set('longitudeDelta', value ?? DEFAULTS.longitudeDelta);
    }

    get mapType() {
      return this.#props.mapType;
    }
    set mapType(value) {
      this.#set('mapType', value ?? DEFAULTS.mapType);
    }

    get markersJson() {
      return this.#props.markersJson;
    }
    set markersJson(value) {
      this.#set('markersJson', value ?? DEFAULTS.markersJson);
    }

    get showsUserLocation() {
      return this.#props.showsUserLocation;
    }
    set showsUserLocation(value) {
      this.#set('showsUserLocation', value ?? DEFAULTS.showsUserLocation);
    }

    #set(name, value) {
      if (Object.is(this.#props[name], value)) return;
      this.#props[name] = value;
      this.#changed.add(name);
      if (this.#queued) return;
      this.#queued = true;
      queueMicrotask(() => {
        this.#queued = false;
        this.flush();
      });
    }

    flush() {
      if (!this.isConnected || !this.#changed.size) return;
      const changed = this.#changed;
      this.#changed = new Set();
      this.update(changed);
    }

    connectedCallback() {
      if (!this.style.display) this.style.display = 'inline-block';
      if (!this.#surface) {
        const surface = document.createElement('div');
        surface.style.position = 'relative';
        surface.style.width = '100%';
        surface.style.height = '100%';
        surface.style.overflow = 'hidden';
        surface.style.touchAction = 'none';
        surface.style.userSelect = 'none';

        const markersLayer = document.createElement('div');
        markersLayer.style.position = 'absolute';
        markersLayer.style.inset = '0';
        surface.appendChild(markersLayer);

        const userDot = document.createElement('div');
        userDot.style.position = 'absolute';
        userDot.style.left = '50%';
        userDot.style.top = '50%';
        userDot.style.width = '12px';
        userDot.style.height = '12px';
        userDot.style.borderRadius = '9999px';
        userDot.style.background = '#007aff';
        userDot.style.border = '2px solid #ffffff';
        userDot.style.transform = 'translate(-50%, -50%)';
        userDot.style.display = 'none';
        surface.appendChild(userDot);

        surface.addEventListener('pointerdown', (ev) => {
          if (ev.target !== surface && ev.target !== markersLayer) return;
          this.#drag = {
            pointerId: ev.pointerId,
            startX: ev.clientX,
            startY: ev.clientY,
            lat: this.#region.latitude,
            lng: this.#region.longitude,
          };
          surface.setPointerCapture?.(ev.pointerId);
        });
        surface.addEventListener('pointermove', (ev) => {
          if (!this.#drag || ev.pointerId !== this.#drag.pointerId) return;
          const w = surface.clientWidth || 300;
          const h = surface.clientHeight || 300;
          const dx = ev.clientX - this.#drag.startX;
          const dy = ev.clientY - this.#drag.startY;
          this.#region = {
            ...this.#region,
            latitude: Math.max(-85, Math.min(85, this.#drag.lat + (dy / h) * this.#region.latitudeDelta)),
            longitude: Math.max(-180, Math.min(180, this.#drag.lng - (dx / w) * this.#region.longitudeDelta)),
          };
          this.#renderMarkers();
          this.#emitRegionChange();
        });
        const endDrag = (ev) => {
          if (!this.#drag || ev.pointerId !== this.#drag.pointerId) return;
          this.#drag = null;
        };
        surface.addEventListener('pointerup', endDrag);
        surface.addEventListener('pointercancel', endDrag);

        this.#surface = surface;
        this.#markersLayer = markersLayer;
        this.#userDot = userDot;
        this.appendChild(surface);
      }
      this.flush();
      this.dispatchEvent(new CustomEvent('mapready', { detail: null }));
    }

    disconnectedCallback() {
      if (this.#regionchange.timer) {
        clearTimeout(this.#regionchange.timer);
        this.#regionchange.timer = 0;
      }
    }

    #emitRegionChange() {
      const detail = { ...this.#region };
      const t = this.#regionchange;
      const now = performance.now();
      if (now - t.last >= 150) {
        t.last = now;
        this.dispatchEvent(new CustomEvent('regionchange', { detail }));
        return;
      }
      t.held = { detail };
      if (t.timer) return;
      t.timer = setTimeout(
        () => {
          t.timer = 0;
          t.last = performance.now();
          const held = t.held;
          t.held = null;
          if (held) this.dispatchEvent(new CustomEvent('regionchange', held));
        },
        t.last + 150 - now,
      );
    }

    #parseMarkers(raw) {
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
          (m) => m && typeof m.id === 'string' && typeof m.latitude === 'number' && typeof m.longitude === 'number',
        );
      } catch {
        return [];
      }
    }

    #renderMarkers() {
      if (!this.#markersLayer) return;
      this.#markersLayer.replaceChildren();
      const { latitude, longitude, latitudeDelta, longitudeDelta } = this.#region;
      const latSpan = latitudeDelta || 0.001;
      const lngSpan = longitudeDelta || 0.001;
      for (const marker of this.#markers) {
        const x = 0.5 + (marker.longitude - longitude) / lngSpan;
        const y = 0.5 - (marker.latitude - latitude) / latSpan;
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.textContent = marker.title || marker.id;
        pin.style.position = 'absolute';
        pin.style.left = `${x * 100}%`;
        pin.style.top = `${y * 100}%`;
        pin.style.transform = 'translate(-50%, -100%)';
        pin.style.cursor = 'pointer';
        pin.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.dispatchEvent(
            new CustomEvent('markerpress', {
              detail: {
                id: marker.id,
                latitude: marker.latitude,
                longitude: marker.longitude,
                title: String(marker.title ?? ''),
              },
            }),
          );
        });
        this.#markersLayer.appendChild(pin);
      }
    }

    update(changed) {
      if (
        changed.has('latitude') ||
        changed.has('longitude') ||
        changed.has('latitudeDelta') ||
        changed.has('longitudeDelta')
      ) {
        this.#region = {
          latitude: this.latitude,
          longitude: this.longitude,
          latitudeDelta: this.latitudeDelta,
          longitudeDelta: this.longitudeDelta,
        };
      }
      if (changed.has('mapType') && this.#surface) {
        this.#surface.style.background = MAP_BACKGROUNDS[this.mapType] ?? MAP_BACKGROUNDS.standard;
      }
      if (changed.has('showsUserLocation') && this.#userDot) {
        this.#userDot.style.display = this.showsUserLocation ? 'block' : 'none';
      }
      if (changed.has('markersJson')) {
        this.#markers = this.#parseMarkers(this.markersJson);
      }
      this.#renderMarkers();
    }

    async animateToRegion(latitude, longitude, latitudeDelta, longitudeDelta) {
      this.#region = { latitude, longitude, latitudeDelta, longitudeDelta };
      this.#renderMarkers();
      this.#emitRegionChange();
    }

    async fitToMarkers() {
      if (!this.#markers.length) return;
      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLng = Infinity;
      let maxLng = -Infinity;
      for (const m of this.#markers) {
        if (m.latitude < minLat) minLat = m.latitude;
        if (m.latitude > maxLat) maxLat = m.latitude;
        if (m.longitude < minLng) minLng = m.longitude;
        if (m.longitude > maxLng) maxLng = m.longitude;
      }
      this.#region = {
        latitude: (minLat + maxLat) / 2,
        longitude: (minLng + maxLng) / 2,
        latitudeDelta: Math.max(0.01, (maxLat - minLat) * 1.2),
        longitudeDelta: Math.max(0.01, (maxLng - minLng) * 1.2),
      };
      this.#renderMarkers();
      this.#emitRegionChange();
    }
  }

  customElements.define('bake-map-view', MapViewElement);
}

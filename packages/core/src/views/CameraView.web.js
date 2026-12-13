// Web implementation of the CameraView native view (packages/core/src/views/CameraView.native.ts).
// Renders a live <video> preview backed by navigator.mediaDevices.getUserMedia, captures still
// frames onto a <canvas> for takePhoto, and records video clips with MediaRecorder.

const DEFAULTS = /* @__PURE__ */ Object.freeze({
  active: true,
  barcodeScanning: false,
  facing: 'back',
  torch: false,
  zoom: 0,
});

export function defineCameraViewElement() {
  if (typeof customElements === 'undefined' || customElements.get('bake-camera-view')) return;

  class CameraViewElement extends HTMLElement {
    #props = { ...DEFAULTS };
    #queued = false;
    #changed = new Set(Object.keys(DEFAULTS));
    #video = null;
    #stream = null;
    #recorder = null;
    #chunks = [];
    #scanTimer = 0;
    #barcodescanned = { last: -Infinity, held: null, timer: 0 };

    get active() {
      return this.#props.active;
    }
    set active(value) {
      this.#set('active', value ?? DEFAULTS.active);
    }

    get barcodeScanning() {
      return this.#props.barcodeScanning;
    }
    set barcodeScanning(value) {
      this.#set('barcodeScanning', value ?? DEFAULTS.barcodeScanning);
    }

    get facing() {
      return this.#props.facing;
    }
    set facing(value) {
      this.#set('facing', value ?? DEFAULTS.facing);
    }

    get torch() {
      return this.#props.torch;
    }
    set torch(value) {
      this.#set('torch', value ?? DEFAULTS.torch);
    }

    get zoom() {
      return this.#props.zoom;
    }
    set zoom(value) {
      this.#set('zoom', value ?? DEFAULTS.zoom);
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
      const cs = getComputedStyle(this);
      if (!this.style.width && cs.width === 'auto') this.style.width = '320px';
      if (!this.style.aspectRatio && cs.aspectRatio === 'auto') this.style.aspectRatio = '320 / 240';
      if (!this.#video) {
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        video.style.display = 'block';
        this.#video = video;
        this.appendChild(video);
      }
      this.flush();
    }

    disconnectedCallback() {
      this.#stopScanner();
      this.#stopStream();
    }

    #emitBarcodeScanned(detail) {
      const t = this.#barcodescanned;
      const now = performance.now();
      if (now - t.last >= 300) {
        t.last = now;
        this.dispatchEvent(new CustomEvent('barcodescanned', { detail }));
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
          if (held) this.dispatchEvent(new CustomEvent('barcodescanned', held));
        },
        t.last + 300 - now,
      );
    }

    #emitError(code, message) {
      this.dispatchEvent(new CustomEvent('cameraerror', { detail: { code, message } }));
    }

    #stopStream() {
      if (this.#stream) {
        for (const track of this.#stream.getTracks()) track.stop();
        this.#stream = null;
      }
      if (this.#video) this.#video.srcObject = null;
    }

    async #startStream() {
      this.#stopStream();
      if (!this.active) return;
      const mediaDevices = globalThis.navigator?.mediaDevices;
      if (!mediaDevices?.getUserMedia) {
        this.#emitError('E_UNAVAILABLE', 'navigator.mediaDevices.getUserMedia is not available');
        return;
      }
      try {
        const facingMode = this.facing === 'front' ? 'user' : 'environment';
        const stream = await mediaDevices.getUserMedia({ video: { facingMode }, audio: false });
        if (!this.isConnected || !this.active) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        this.#stream = stream;
        if (this.#video) {
          this.#video.srcObject = stream;
          await this.#video.play?.().catch(() => {});
        }
        await this.#applyTrackConstraints();
        this.dispatchEvent(new CustomEvent('cameraready', { detail: null }));
        if (this.barcodeScanning) this.#startScanner();
      } catch (err) {
        const code = err?.name === 'NotAllowedError' ? 'E_PERMISSION_DENIED' : 'E_CAMERA_FAILED';
        this.#emitError(code, err?.message ?? String(err));
      }
    }

    async #applyTrackConstraints() {
      const track = this.#stream?.getVideoTracks?.()[0];
      if (!track?.applyConstraints) return;
      const caps = track.getCapabilities?.() ?? {};
      const advanced = {};
      if ('torch' in caps) advanced.torch = this.torch;
      if ('zoom' in caps && caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
        const clamped = Math.min(1, Math.max(0, this.zoom));
        advanced.zoom = caps.zoom.min + clamped * (caps.zoom.max - caps.zoom.min);
      }
      if (Object.keys(advanced).length) {
        await track.applyConstraints({ advanced: [advanced] }).catch(() => {});
      }
    }

    #startScanner() {
      this.#stopScanner();
      if (!this.barcodeScanning || !this.#video || typeof globalThis.BarcodeDetector !== 'function') return;
      const detector = new globalThis.BarcodeDetector();
      this.#scanTimer = setInterval(async () => {
        if (!this.#video || this.#video.readyState < 2) return;
        try {
          const codes = await detector.detect(this.#video);
          if (codes?.length) {
            this.#emitBarcodeScanned({
              data: codes[0].rawValue ?? '',
              format: codes[0].format ?? 'unknown',
            });
          }
        } catch {
          // Ignore transient frame detection errors.
        }
      }, 300);
    }

    #stopScanner() {
      if (this.#scanTimer) {
        clearInterval(this.#scanTimer);
        this.#scanTimer = 0;
      }
      if (this.#barcodescanned.timer) {
        clearTimeout(this.#barcodescanned.timer);
        this.#barcodescanned.timer = 0;
      }
    }

    update(changed) {
      if (changed.has('active') || changed.has('facing')) {
        if (this.active) this.#startStream();
        else {
          this.#stopScanner();
          this.#stopStream();
        }
      } else if (changed.has('torch') || changed.has('zoom')) {
        this.#applyTrackConstraints();
      }
      if (changed.has('barcodeScanning')) {
        if (this.barcodeScanning && this.#stream) this.#startScanner();
        else this.#stopScanner();
      }
    }

    async takePhoto(quality) {
      if (!this.#video || !this.#stream) {
        throw Object.assign(new Error('Camera stream is not active'), { code: 'E_UNAVAILABLE' });
      }
      const width = this.#video.videoWidth || this.clientWidth || 320;
      const height = this.#video.videoHeight || this.clientHeight || 240;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw Object.assign(new Error('Canvas 2D context unavailable'), { code: 'E_UNAVAILABLE' });
      }
      ctx.drawImage(this.#video, 0, 0, width, height);
      const q = Math.min(1, Math.max(0, Number.isFinite(quality) ? quality : 0.9));
      return canvas.toDataURL('image/jpeg', q);
    }

    async startRecording() {
      if (!this.#stream || typeof globalThis.MediaRecorder !== 'function') {
        throw Object.assign(new Error('Video recording is not available'), { code: 'E_UNAVAILABLE' });
      }
      if (this.#recorder && this.#recorder.state === 'recording') return;
      this.#chunks = [];
      const recorder = new globalThis.MediaRecorder(this.#stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.#chunks.push(ev.data);
      };
      this.#recorder = recorder;
      recorder.start();
    }

    async stopRecording() {
      const recorder = this.#recorder;
      if (!recorder || recorder.state === 'inactive') {
        throw Object.assign(new Error('No active recording'), { code: 'E_UNAVAILABLE' });
      }
      return new Promise((resolve, reject) => {
        recorder.onstop = () => {
          const blob = new Blob(this.#chunks, { type: recorder.mimeType || 'video/webm' });
          this.#chunks = [];
          this.#recorder = null;
          resolve(URL.createObjectURL(blob));
        };
        recorder.onerror = (ev) => {
          this.#recorder = null;
          reject(Object.assign(new Error(ev?.error?.message ?? 'Recording failed'), { code: 'E_CAMERA_FAILED' }));
        };
        recorder.stop();
      });
    }
  }

  customElements.define('bake-camera-view', CameraViewElement);
}

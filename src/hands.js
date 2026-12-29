import { clamp } from './geometry.js';
const palette = ['#60ffe1', '#ffacfb'];
const bones = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
];
const palm = (pts) =>
  [0, 1].map((i) => (pts[0][i] + pts[5][i] + pts[9][i] * 2 + pts[13][i] + pts[17][i]) / 6);

// At most two tracks. Keep them distinct even when detector order changes.
// Associate by predicted position with a small handedness penalty. Never
// connect a newly acquired track to its stale screen position.
export class Blades {
  constructor() {
    this.clear();
  }
  clear() {
    this.slots = [null, null];
  }
  get visible() {
    return this.slots.filter((h) => h?.visible);
  }
  update(detections, t, W, H, paintTime = t) {
    const inputs = detections.slice(0, 2).map((h) => {
      const [u, v] = palm(h.points);
      return {
        ...h,
        u,
        v,
        x: W * clamp((u - 0.13) / 0.74, 0, 1),
        y: H * clamp((v - 0.12) / 0.76, 0, 1),
      };
    });
    const cost = (p, h) => {
      if (!h || t - h.t > 460) return 0.34;
      const dt = Math.min(75, t - h.t);
      return Math.hypot(p.u - h.u - h.du * dt, p.v - h.v - h.dv * dt) + (p.side !== h.side ? 0.074 : 0);
    };
    const total = (i) => inputs.reduce((sum, p, k) => sum + cost(p, this.slots[i ^ k]), 0);
    const first = total(0) <= total(1) ? 0 : 1;
    const strokes = [];
    for (let id = 0; id < 2; id++) {
      const h = this.slots[id],
        p = inputs[first ^ id];
      if (!p) {
        if (h) {
          h.visible = false;
          h.trail = [];
        }
        continue;
      }
      const dt = h ? t - h.t : 0;
      const dist = h ? Math.hypot(h.u - p.u, h.v - p.v) : 0;
      const reset = !h?.visible || dt < 1 || dt > 460 || dist > 0.38 || dist > dt * 0.005 + 0.09;
      const fresh = {
        ...p,
        id,
        t,
        visible: true,
        color: palette[id],
        du: 0,
        dv: 0,
        trail: [],
        active: false,
      };
      if (!reset) {
        const k = 1 - Math.exp(-dt / (dist > 0.012 ? 19 : 38));
        fresh.du = 0.35 * h.du + (0.65 * (p.u - h.u)) / dt;
        fresh.dv = 0.35 * h.dv + (0.65 * (p.v - h.v)) / dt;
        fresh.x = h.x + (p.x - h.x) * k;
        fresh.y = h.y + (p.y - h.y) * k;
        const speed = (Math.hypot((fresh.x - h.x) / W, (fresh.y - h.y) / H) * 1000) / dt;
        fresh.active = speed > (h.active ? 0.24 : 0.30);
        fresh.trail = h.trail.filter((q) => paintTime - q.t < 155);
        if (fresh.active) {
          if (!h.active || !fresh.trail.length) fresh.trail = [{ x: h.x, y: h.y, t: paintTime }];
          fresh.trail.push({ x: fresh.x, y: fresh.y, t: paintTime });
          strokes.push({ ax: h.x, ay: h.y, bx: fresh.x, by: fresh.y, id, t, begin: !h.active });
        }
      }
      this.slots[id] = fresh;
    }
    return strokes;
  }
  draw(c, now, gold) {
    for (const h of this.visible) {
      const color = gold ? '#ffd976' : h.color;
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++)
        for (let i = 1; i < h.trail.length; i++) {
          const a = h.trail[i - 1],
            b = h.trail[i],
            fade = clamp(1 - (now - b.t) / 160, 0, 1);
          if (fade <= 0) continue;
          c.globalAlpha = fade * (pass ? 1 : 0.53);
          c.strokeStyle = pass ? 'white' : color;
          c.lineWidth = (pass ? 4 : 15) * fade + 1;
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
      c.globalAlpha = 1;
      c.strokeStyle = color;
      c.lineWidth = 2.5;
      c.fillStyle = 'white';
      c.shadowColor = color;
      c.shadowBlur = 10;
      c.beginPath();
      c.arc(h.x, h.y, 12, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(h.x, h.y, h.active ? 7 : 4, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
}

export class Camera {
  constructor(blades, onData, onFailure) {
    this.blades = blades;
    this.onData = onData;
    this.onFailure = onFailure;
    this.frame = document.createElement('canvas');
    this.buffer = this.frame.getContext('2d', { willReadFrequently: true });
    this.video = document.querySelector('video');
    this.container = document.querySelector('#cam');
    this.ctx = document.querySelector('#skeleton').getContext('2d');
    this.label = document.querySelector('#tracking');
    this.version = 0;
  }
  async start() {
    this.stop();
    const version = this.version;
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error('Camera access needs localhost or HTTPS. Use the included launcher.');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30 },
        facingMode: 'user',
      },
      audio: false,
    });
    if (version !== this.version) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stream = stream;
    stream.getVideoTracks()[0].onended = () =>
      this.onFailure(Error('Your camera disconnected. Please reconnect it and retry.'));
    this.video.srcObject = stream;
    try {
      await this.video.play();
    } catch (e) {
      if (version !== this.version) return false;
      throw e;
    }
    if (version !== this.version) return false;
    this.frame.width = Math.min(480, this.video.videoWidth);
    this.frame.height = Math.round((this.frame.width * this.video.videoHeight) / this.video.videoWidth);
    this.container.hidden = false;
    this.label.textContent = 'Starting tracker';
    const worker = (this.worker = new Worker(new URL('./tracker.worker.js', import.meta.url)));
    return new Promise((resolve, reject) => {
      const timer = (this.timeout = setTimeout(
        () =>
          reject(
            Error(
              'Hand tracking took too long to load. Reload in desktop Chrome with graphics acceleration enabled.'
            )
          ),
        20000
      ));
      const fail = (e) => {
        if (version === this.version) {
          clearTimeout(timer);
          if (this.running) this.onFailure(e);
          else reject(e);
        }
      };
      worker.onerror = (e) =>
        fail(Error(e.message || 'Camera worker could not load. Use the included local server.'));
      worker.onmessage = ({ data }) => {
        if (version !== this.version) return;
        if (data.error) {
          console.error(data.error);
          fail(
            Error(
              'Hand tracking failed. Open the full project in a recent desktop Chrome browser with WebGL enabled.'
            )
          );
          return;
        }
        if (data.ready) {
          clearTimeout(timer);
          this.running = true;
          this.lastTime = -1;
          this.busy = false;
          this.received = performance.now();
          this.pump(version, fail);
          resolve(true);
          return;
        }
        this.received = performance.now();
        this.busy = false;
        this.onData(data.hands, data.t);
        this.preview();
      };
    });
  }
  pump(version, fail) {
    const frame = async (now) => {
      if (version !== this.version) return;
      this.raf = requestAnimationFrame(frame);
      if (document.hidden) {
        this.received = now;
        return;
      }
      if (now - this.received > 7000) {
        fail(Error('No camera frames received. Check your camera and try again.'));
        return;
      }
      const v = this.video;
      if (this.busy || v.readyState < 2 || v.currentTime === this.lastTime || now - this.lastSent < 31)
        return;
      this.lastSent = now;
      this.busy = true;
      this.lastTime = v.currentTime;
      try {
        const { width, height } = this.frame;
        this.buffer.drawImage(v, 0, 0, width, height);
        const bitmap = this.buffer.getImageData(0, 0, width, height);
        if (version !== this.version) return;
        this.worker.postMessage({ bitmap, t: performance.now() }, [bitmap.data.buffer]);
      } catch (e) {
        fail(e);
      }
    };
    this.raf = requestAnimationFrame(frame);
  }
  preview() {
    const c = this.ctx,
      visible = this.blades.visible;
    this.container.classList.toggle('active', !!visible.length);
    this.label.textContent = ['Show a hand', '1 hand tracked', '2 hands tracked'][visible.length];
    c.clearRect(0, 0, 320, 240);
    // Match the overlay to the exact frame that produced these landmarks.
    if (this.running && !this.busy) {
      c.save();
      c.translate(320, 0);
      c.scale(-1, 1);
      c.drawImage(this.frame, 0, 0, 320, 240);
      c.restore();
    }
    c.strokeStyle = 'rgba(255,255,255,.7)';
    c.lineWidth = 1.5;
    c.setLineDash([5, 5]);
    c.strokeRect(0.13 * 320, 0.12 * 240, 0.74 * 320, 0.76 * 240);
    c.setLineDash([]);
    for (const h of visible) {
      c.lineWidth = 2.6;
      c.strokeStyle = h.color;
      for (const chain of bones) {
        c.beginPath();
        for (const i of chain) c.lineTo(h.points[i][0] * 320, h.points[i][1] * 240);
        c.stroke();
      }
      c.fillStyle = 'white';
      for (const [x, y] of h.points) {
        c.beginPath();
        c.arc(x * 320, y * 240, 2.5, 0, 7);
        c.fill();
      }
      c.fillStyle = h.color;
      c.beginPath();
      c.arc(h.u * 320, h.v * 240, 7, 0, 7);
      c.fill();
    }
  }
  stop() {
    ++this.version;
    clearTimeout(this.timeout);
    cancelAnimationFrame(this.raf);
    this.worker?.terminate();
    this.worker = null;
    this.running = false;
    this.busy = false;
    if (this.stream)
      this.stream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    this.stream = null;
    this.video.srcObject = null;
    this.buffer.clearRect(0, 0, this.frame.width, this.frame.height);
    this.container.hidden = true;
    this.blades.clear();
    this.preview();
  }
}

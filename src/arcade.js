import { hit, split, titles, colors, clamp } from './geometry.js';
const rnd = (a, b) => a + Math.random() * (b - a);
const comboTotal = (n) => (n > 5 ? 15 + (n - 5) * 3 : [0, 1, 3, 5, 8, 15][n]);
const powerText = ['Freeze', '2× score', '+1 HP', '+5 seconds', 'Shield ready'];
export const clock = (ms) =>
  Math.floor(Math.ceil(ms / 1000) / 60) + ':' + String(Math.ceil(ms / 1000) % 60).padStart(2, '0');

export class Sound {
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      this.ctx.resume().catch(() => {});
    } catch {}
  }
  play(type) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      t = c.currentTime;
    const [freq, end, duration, kind] = {
      slice: [1050, 130, 0.115, 'triangle'],
      tick: [830, 760, 0.072, 'sine'],
      combo: [510, 1150, 0.21, 'sine'],
      miss: [250, 65, 0.27, 'triangle'],
      power: [420, 910, 0.26, 'triangle'],
      frenzy: [310, 1560, 0.45, 'triangle'],
      boom: [115, 26, 0.49, 'sawtooth'],
    }[type];
    const gain = c.createGain(),
      o = c.createOscillator();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.type = kind;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    o.connect(gain);
    gain.connect(c.destination);
    o.start();
    o.stop(t + duration);
  }
}

export class Arcade {
  constructor(w, h, release, sound) {
    this.release = release;
    this.sound = sound;
    this.W = w;
    this.H = h;
    this.reset();
  }
  reset() {
    this.dispose();
    this.shapes = [];
    this.pieces = [];
    this.effects = [];
    this.strokes = [];
    this.frames = this.measured = 0;
    this.score = this.sliced = this.misses = this.bombs = this.bestCombo = 0;
    this.hp = 3;
    this.elapsed = this.freeze = this.doubled = this.frenzy = this.ending = this.shake = 0;
    this.remaining = 60000;
    this.next = 350;
    this.threshold = 20;
    this.shield = false;
    this.reason = '';
    this.combo = [{}, {}];
    this.tutorial = false;
  }
  dispose() {
    this.pieces?.forEach(this.release);
  }
  get u() {
    return Math.min(this.H / 600, this.W / 760);
  }
  get boost() {
    return (this.frenzy > 0 ? 2 : 1) * (this.doubled > 0 ? 2 : 1);
  }
  resize(w, h) {
    const x = w / this.W,
      y = h / this.H,
      old = this.u;
    this.W = w;
    this.H = h;
    for (const s of [...this.shapes, ...this.pieces, ...this.effects]) {
      s.x *= x;
      s.y *= y;
      s.vx *= x;
      s.vy *= y;
      s.size *= this.u / old;
    }
    this.strokes = [];
  }
  make(type, x, y, vx, vy) {
    return {
      type,
      x,
      y,
      vx,
      vy,
      size: this.u * 1.06,
      rot: [rnd(0, 6), rnd(0, 6), rnd(0, 6)],
      spin: [rnd(-0.045, 0.045), rnd(0.022, 0.065) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.04, 0.04)],
      safe: this.frenzy > 0,
    };
  }
  practice() {
    this.reset();
    this.tutorial = true;
    const s = this.make(0, this.W * 0.585, this.H * 0.48, 0, 0);
    s.size = this.u * 1.55;
    this.shapes.push(s);
  }
  spawn() {
    const phase = Math.min(3, Math.floor(this.elapsed / 15000)),
      bonus = this.frenzy > 0;
    const count = bonus ? (Math.random() < 0.35 ? 3 : 2) : Math.random() < 0.28 + phase * 0.14 ? 2 : 1;
    const interval = bonus ? 500 : 1500 - phase * 100;
    this.next = this.elapsed + interval * (this.freeze > 0 ? 1.4 : 1);
    const margin = this.u * 60,
      left = Math.max(this.W * 0.14, margin),
      right = this.W * 0.77 - margin;
    const gap = Math.min(this.u * rnd(101, 139), (right - left) / Math.max(1, count - 1)),
      spread = (gap * (count - 1)) / 2;
    const start = rnd(left + spread, right - spread),
      land = rnd(left + spread, right - spread);
    let bomb = false;
    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      let type = Math.floor(Math.random() * 3);
      if (!bonus && roll < 0.11) type = 4 + Math.floor(Math.random() * 5);
      else if (!bonus && !bomb && roll < 0.21 + Math.min(0.11, this.elapsed * 0.0000018)) {
        type = 3;
        bomb = true;
      }
      const x = start - spread + i * gap;
      // Same 0.38 gravity as the desktop prototype, scaled to viewport height.
      const launch = rnd(-19.15, -17.05),
        flight = (-2 * launch) / 0.38;
      const s = this.make(type, x, this.H * 1.09, (land - start) / flight, (launch * this.H) / 600);
      this.shapes.push(s);
    }
  }
  pop(x, y, msg, color = '#fff', size = 21) {
    this.effects.push({ kind: 'text', x, y, msg, color, size, life: 840, age: 0 });
  }
  burst(s, bomb = false) {
    const { x, y, type } = s;
    if (bomb) {
      this.shake = 310;
      this.sound.play('boom');
      this.effects.push({ kind: 'boom', x, y, life: 750, age: 0 });
      this.pop(x, y - this.u * 45, 'BOOM!', '#ffdf73', 35);
    }
    const amount = bomb ? 92 : type < 3 ? 16 : 36;
    for (let i = 0; i < amount; i++) {
      const a = rnd(0, Math.PI * 2),
        speed = this.u * rnd(2, bomb ? 13 : 7);
      this.effects.push({
        kind: 'spark',
        x,
        y,
        age: 0,
        life: rnd(280, 670),
        size: rnd(1.5, 4) * this.u,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        color: bomb ? ['#ff5927', '#ffcd4e', '#ff4048', '#ffeed2'][i % 4] : colors[type],
      });
    }
  }
  damage(x, y, bomb) {
    if (this.reason) return;
    this.combo = [{}, {}];
    if (this.shield) {
      this.shield = false;
      this.pop(x, y, 'Blocked!', '#5dfbcc');
      this.sound.play('power');
      return;
    }
    this.hp--;
    this.pop(x, y, bomb ? '−1 HP' : 'Missed!  −1 HP', '#ff7186');
    if (!bomb) this.sound.play('miss');
    if (!this.hp) this.finish('Game over');
  }
  finish(reason) {
    this.reason = reason;
    this.ending = 900;
  }
  power(s) {
    let msg = powerText[s.type - 4];
    switch (s.type) {
      case 4:
        this.freeze = 5000;
        break;
      case 5:
        this.doubled = 8000;
        break;
      case 6:
        if (this.hp < 3) this.hp++;
        else {
          this.score += 3 * this.boost;
          msg = 'Full HP  +' + 3 * this.boost;
        }
        break;
      case 7:
        this.remaining += 5000;
        break;
      case 8:
        this.shield = true;
        break;
    }
    this.pop(s.x, s.y, msg, colors[s.type]);
    this.sound.play('power');
  }
  award(s, w) {
    const c = this.combo[w.id];
    c.n = w.begin || !c.n || w.t - c.t > 300 ? 1 : c.n + 1;
    c.t = w.t;
    const earned = (comboTotal(c.n) - comboTotal(c.n - 1)) * this.boost;
    this.sliced++;
    this.score += earned;
    this.bestCombo = Math.max(c.n, this.bestCombo);
    this.pop(s.x, s.y, '+' + earned, '#fff7cd', 23);
    if (c.n >= 2) this.pop(s.x, s.y - 32 * this.u, c.n + ' hit combo!', '#ffdc6c', 24);
    this.sound.play(c.n > 1 ? 'combo' : 'slice');
    if (this.sliced >= this.threshold && !this.frenzy) {
      this.frenzy = 5000;
      this.threshold += 20;
      this.next = this.elapsed;
      this.shapes = this.shapes.filter((s) => s.type !== 3);
      this.shapes.forEach((s) => (s.safe = true));
      this.sound.play('frenzy');
      this.pop(this.W / 2, this.H * 0.42, 'Frenzy!', '#ffda64', 56);
      this.pop(this.W / 2, this.H * 0.5, 'No bombs  /  Double points', '#ffe9b0', 18);
    }
  }
  collide() {
    for (const w of this.strokes) {
      if (w.begin) this.combo[w.id] = {};
      const contacts = [];
      for (const s of this.shapes) {
        if (s.y > this.H + 30 * this.u) continue;
        const t = hit(s, w);
        if (Number.isFinite(t)) contacts.push({ s, t });
      }
      contacts.sort((a, b) => a.t - b.t);
      for (const { s } of contacts) {
        const i = this.shapes.indexOf(s);
        if (i < 0 || this.reason) continue;
        this.shapes.splice(i, 1);
        this.burst(s, s.type === 3);
        if (s.type < 3) {
          this.pieces.push(...split(s, w));
          if (this.tutorial) {
            this.sound.play('slice');
            this.pop(s.x, s.y, 'Nice slice!', '#7affdf', 30);
          } else this.award(s, w);
        } else if (s.type === 3) {
          this.bombs++;
          this.damage(s.x, s.y + 24 * this.u, true);
        } else this.power(s);
      }
    }
    this.strokes = [];
  }
  step(ms, animateOnly = false) {
    const dt = Math.min(3, ms * 0.06),
      k = dt * (this.freeze > 0 ? 0.43 : 1) * 0.75,
      g = (0.38 * this.H) / 600;
    const move = (s) => {
      s.x += s.vx * k;
      s.y += (s.vy + 0.5 * g * k) * k;
      s.vy += g * k;
      s.rot = s.rot.map((x, i) => x + s.spin[i] * k);
    };
    if (this.reason) this.ending = Math.max(0, this.ending - ms);
    else if (!animateOnly) {
      if (!this.tutorial) {
        const prev = Math.ceil(this.remaining / 1000);
        this.elapsed += ms;
        this.remaining = Math.max(0, this.remaining - ms);
        for (const f of ['freeze', 'doubled', 'frenzy']) this[f] = Math.max(0, this[f] - ms);
        if (!this.remaining) this.finish("Time's up!");
        else if (prev <= 11 && prev !== Math.ceil(this.remaining / 1000)) this.sound.play('tick');
        if (!this.reason && this.elapsed >= this.next) this.spawn();
      }
      if (!this.reason) this.collide();
      if (!this.tutorial) {
        this.shapes = this.shapes.filter((s) => {
          move(s);
          if (s.vy < 0 || s.y <= this.H + 55 * this.u) return true;
          if (!this.reason && s.type < 3 && !s.safe && !this.frenzy) {
            this.misses++;
            this.damage(s.x, this.H - 36 * this.u, false);
          }
          return false;
        });
      }
    }
    this.pieces = this.pieces.filter((s) => {
      move(s);
      s.z += s.vz * k;
      s.age += ms;
      if (s.y > this.H + 135 * this.u || s.age > 4750) {
        this.release(s);
        return false;
      }
      return true;
    });
    this.shake = Math.max(0, this.shake - ms);
    this.effects = this.effects.filter((e) => {
      e.age += ms;
      if (e.age >= e.life) return false;
      if (e.kind === 'spark') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += 0.14 * dt * this.u;
      }
      return true;
    });
  }
  render(r, c, t, reduce) {
    const u = this.u;
    const shake = reduce ? 0 : (this.shake / 310) * 6 * u,
      dx = Math.sin(t * 0.14) * shake,
      dy = Math.cos(t * 0.19) * shake;
    c.save();
    c.translate(dx, dy);
    const shifted = (s) => (shake ? { ...s, x: s.x + dx, y: s.y + dy } : s);
    for (const s of this.shapes) {
      const x = s.x,
        y = s.y;
      r.draw(shifted(s), s.type === 3 ? 0.14 + 0.12 * Math.sin(t * 0.014) : 0);
      if (s.type === 3) text(c, '!', x, y, 34 * u, 'white');
      if (s.type > 3) {
        circle(c, x, y, 48 * u, colors[s.type], 2 * u);
        text(c, ['❄', '2×', '♥', '+5', '◆'][s.type - 4], x, y, 23 * u, '#fff');
        text(c, titles[s.type].toUpperCase(), x, y - 60 * u, 14 * u, colors[s.type]);
      }
      if (this.tutorial) {
        circle(c, x, y, u * (60 + 4 * Math.sin(t * 0.004)), '#a4f7ff', 1.6 * u);
        text(c, 'SWIPE HERE', x, y + 86 * u, 14 * u, 'white');
      }
    }
    for (const s of this.pieces) r.draw(s);
    c.lineCap = 'round';
    for (const e of this.effects) {
      const f = e.age / e.life;
      c.globalAlpha = 1 - f;
      if (e.kind === 'spark') {
        c.strokeStyle = e.color;
        c.lineWidth = e.size;
        c.beginPath();
        c.moveTo(e.x, e.y);
        c.lineTo(e.x - e.vx * 1.5, e.y - e.vy * 1.5);
        c.stroke();
      } else if (e.kind === 'boom') {
        const b = (1 - (1 - f) ** 2) * u;
        for (const [k, col] of [
          [160, '#ff5b222e'],
          [91, '#ff4f19'],
          [64, '#ffc83c'],
          [32, '#fff7cf'],
        ])
          circle(c, e.x, e.y, k * b, col);
        circle(c, e.x, e.y, 155 * b, '#ffdd78', 5 * u * (1 - f));
        circle(c, e.x, e.y, 115 * b, '#ff803c', 2 * u);
      }
    }
    if (!reduce && this.shake > 130) {
      c.globalAlpha = (this.shake - 130) / 800;
      c.fillStyle = '#ff5730';
      c.fillRect(0, 0, this.W, this.H);
    }
    for (const e of this.effects)
      if (e.kind === 'text') {
        c.globalAlpha = 1 - (e.age / e.life) ** 2;
        text(
          c,
          e.msg.toUpperCase(),
          clamp(e.x, 103 * u, this.W - 103 * u),
          Math.max(this.H * 0.19, e.y - (54 * u * e.age) / e.life),
          e.size * u,
          e.color,
          true
        );
      }
    c.restore();
  }
}
function text(c, str, x, y, size, col, italic = false) {
  c.font = italic ? size + 'px Blade' : 'bold ' + size + 'px Space';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, size * 0.14);
  c.strokeStyle = '#08142acd';
  c.strokeText(str, x, y);
  c.fillStyle = col;
  c.fillText(str, x, y);
}
function circle(c, x, y, r, color, weight = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (weight) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

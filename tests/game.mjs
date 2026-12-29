// Run with Node.js 18+ only for development. No npm install needed.
import assert from 'node:assert/strict';
import { hit, split } from '../src/geometry.js';
import { Arcade } from '../src/arcade.js';
import { Blades } from '../src/hands.js';
const g = new Arcade(1280, 720, () => {}, { play() {} });
const swipe = (ax, ay, bx, by, id = 0, t = 50) => ({ ax, ay, bx, by, id, t });
const base = swipe(240, 300, 550, 300);
for (let type = 0; type < 9; type++) {
  for (let j = 0; j < 20; j++) {
    const s = g.make(type, 400, 300, 0, 0);
    s.rot = [j * 0.1, j * 0.2, j * 0.3];
    const a = (Math.PI * j) / 20,
      x = 100 * Math.cos(a),
      y = 100 * Math.sin(a);
    const w = swipe(400 - x, 300 - y, 400 + x, 300 + y);
    assert(Number.isFinite(hit(s, w)));
    assert.equal(hit(s, swipe(30, 30, 34, 44)), Infinity);
    if (type < 3) {
      const halves = split(s, w);
      assert.equal(halves.length, 2);
      for (const part of halves) {
        const caps = part.faces.filter((f) => f.cap);
        assert.equal(caps.length, 1);
        const cap = caps[0];
        assert(cap.v.length >= 3);
        assert(Math.abs(cap.n[0] * x + cap.n[1] * y) < 0.00001);
        for (const v of cap.v) assert(Math.abs(v[0] * cap.n[0] + v[1] * cap.n[1]) < 0.002);
      }
    }
  }
}
const blades = new Blades();
const hand = (x, y, side = 'A') => ({ side, points: Array(21).fill([x, y]) });
function track(list, t) {
  return blades.update(list, t, 1280, 720);
}
assert.equal(track([hand(0.3, 0.5), hand(0.7, 0.5, 'B')], 1).length, 0);
assert.equal(track([hand(0.3, 0.5), hand(0.7, 0.5, 'B')], 36).length, 0);
const swipes = track([hand(0.7, 0.59, 'B'), hand(0.35, 0.5)], 70);
assert.equal(swipes.length, 2);
assert.equal(swipes[0].ay, swipes[0].by);
assert.equal(swipes[1].ax, swipes[1].bx);
track([], 100);
assert.equal(track([hand(0.5, 0.6)], 130).length, 0);
g.practice();
g.strokes = [swipe(550, 345, 850, 345)];
g.step(16);
assert.equal(g.shapes.length, 0);
assert.equal(g.pieces.length, 2);
assert.equal(g.score, 0);
g.reset();
const add = (type, x = 400, y = 300) => g.shapes.push(g.make(type, x, y, 0, 0));
for (let i = 0; i < 5; i++) add(1, 300 + 45 * i);
g.strokes = [base, base];
g.collide();
assert.equal(g.score, 15);
assert.equal(g.bestCombo, 5);
g.reset();
add(0);
add(1, 750);
g.strokes = [base, swipe(750, 170, 750, 410, 1)];
g.collide();
assert.equal(g.sliced, 2);
assert.equal(g.score, 2);
const cut = (type) => {
  add(type);
  g.strokes = [base];
  g.collide();
};
cut(8);
cut(3);
assert.equal(g.hp, 3);
assert(!g.shield);
assert(g.effects.some((e) => e.kind === 'boom'));
cut(3);
assert.equal(g.hp, 2);
cut(6);
assert.equal(g.hp, 3);
cut(4);
cut(5);
cut(7);
assert.equal(g.doubled, 8000);
assert.equal(g.freeze, 5000);
assert.equal(g.remaining, 65000);
g.sliced = 19;
add(3, 100);
cut(1);
assert.equal(g.frenzy, 5000);
assert.equal(g.boost, 4);
g.spawn();
assert(g.shapes.every((s) => s.type < 3 && s.safe));
g.resize(1920, 1080);
assert(g.shapes.every((s) => s.x > 0 && s.x < 1920));
g.reset();
g.remaining = 10;
g.step(16);
assert(g.reason);
g.reset();
for (let j = 0; j < 3; j++) {
  add(0, 200, 1450);
  g.step(16);
}
assert.equal(g.hp, 0);
assert.equal(g.reason, 'Game over');
console.log(
  'Passed 180 hit/miss pairs, 60 directional mesh splits, hand assignment, reacquisition, practice, dual swipes, combo, five powers, bombs, Frenzy, resize, timeout and HP checks.'
);

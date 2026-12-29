import { renderer, split } from './geometry.js';
import { backdrop } from './scenery.js';
const $ = (s) => document.querySelector(s);
const hero = split(
  { type: 1, rot: [-0.38, 0.52, -0.32], x: 0, y: 0, vx: 0, vy: 0, size: 1 },
  { ax: -35, ay: 24, bx: 35, by: -24 }
);
function art(r, W, H, t) {
  const u = Math.min(H, W / 1.6) / 800;
  const X = W * 0.72,
    Y = H * 0.5;
  const object = (type, x, y, size, rot) =>
    r.draw({ type, x: X + x * u, y: Y + (y + 7 * Math.sin(t * 0.002 + type)) * u, size: size * u, rot });
  object(0, -243, -179, 1.13, [0, 0, 0]);
  object(2, 236, -112, 1.12, [0.4, t * 0.0007, 0.22]);
  for (const piece of hero) {
    piece.x = X + (112 + piece.sign * 16) * u;
    piece.y = Y + (92 + piece.sign * 27 + Math.sin(t * 0.002) * 6) * u;
    piece.rot = [piece.sign * 0.33, piece.sign * 0.2, Math.sin(t * 0.00085) * 0.22];
    piece.size = 1.25 * u;
    r.draw(piece);
  }
}
import { Arcade, Sound, clock } from './arcade.js';
import { Camera, Blades } from './hands.js';

const show = (id, visible) => ($(id).hidden = !visible);
const set = (id, v) => {
  const node = $(id);
  if (node.textContent !== String(v)) node.textContent = v;
};
const fx = $('#fx'),
  c = fx.getContext('2d');
const audio = new Sound(),
  blades = new Blades();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lowPower = false,
  slowFrames = 0,
  slowGraphics = 0;
let state = 'home',
  game,
  W,
  H,
  high = 0,
  clockUntil = 0,
  afterCount,
  lastSeen = 0,
  visibleSince = 0;
let hold = 0,
  holding = null,
  oldHealth = -1,
  toastTimer = 0,
  screenAt = 0;
try {
  high = Number(localStorage.getItem('sn-best')) || 0;
} catch {}
set('#best', high);
const camera = new Camera(blades, handleFrames, cameraFailed);
function handleFrames(hands, t) {
  if (document.hidden) return;
  // Lower the 3D surface resolution if camera results repeatedly arrive late.
  // The HUD, video and hand coordinates stay at the original screen size.
  if (performance.now() - t > 130) slowFrames++;
  else slowFrames = Math.max(0, slowFrames - 1);
  const swipes = blades.update(hands, t, W, H, performance.now());
  if (hands.length) {
    lastSeen = performance.now();
    if (!visibleSince) visibleSince = lastSeen;
  } else visibleSince = 0;
  if ((state === 'play' || state === 'practice') && !document.hidden && !game.reason)
    game.strokes.push(...swipes);
}
function change(next) {
  const redraw = (state === 'home') !== (next === 'home');
  screenAt = performance.now();
  state = next;
  document.body.dataset.state = state;
  for (const [id, flag] of Object.entries({
    practice: state === 'practice',
    hud: ['play', 'lost', 'paused', 'resume'].includes(state),
    pauseBtn: state === 'play',
    homeBtn: state !== 'home',
    count: ['count', 'resume'].includes(state),
    layer: ['help', 'loading', 'error', 'paused', 'lost', 'over'].includes(state),
  }))
    show('#' + id, flag);
  hold = 0;
  holding = null;
  visibleSince = 0;
  if (game) game.strokes = [];
  if (redraw && W) backdrop($('#scenery'), W, H, next === 'home');
  if (state !== 'play') document.body.classList.remove('ice', 'gold');
}
function panel(mode, kicker, title, details, actions) {
  change(mode);
  set('#kicker', kicker);
  set('#heading', title);
  $('#details').innerHTML = details;
  const node = $('#actions');
  node.replaceChildren();
  actions.forEach(([name, fn], i) => {
    const b = document.createElement('button');
    b.className = i ? 'neutral' : 'action';
    b.textContent = name;
    b.onclick = fn;
    node.appendChild(b);
  });
}
function help() {
  panel(
    'help',
    'How to play',
    'Learn the moves',
    [
      [
        'Raise a hand',
        'Face the webcam in good light. Use either palm or both. Stay inside the dashed guide.',
      ],
      [
        'Move slowly to aim',
        'Swipe quickly across a shape to slice it in that direction. Chain hits for combos.',
      ],
      [
        'Avoid red pentagons',
        'Hitting a bomb or missing a normal shape costs a heart. You have 3 lives and 60 seconds.',
      ],
      [
        'Chase bonuses',
        'Ringed shapes give a power-up. Every 20 cuts starts 5 seconds of bomb-free Frenzy with double points.',
      ],
    ]
      .map(
        ([name, desc], i) =>
          '<div class="lesson"><span class="num">0' +
          (i + 1) +
          '</span><div><b>' +
          name +
          '</b><br>' +
          desc +
          '</div></div>'
      )
      .join(''),
    [
      ['Play with camera', start],
      ['Back', home],
    ]
  );
}
function home() {
  camera.stop();
  game?.reset();
  set('#best', high);
  change('home');
}
function cameraFailed(e) {
  if (state === 'home') return;
  console.error(e);
  const messages = {
    NotAllowedError:
      'Camera permission is blocked. Allow camera access in your browser and system settings, then try again.',
    NotFoundError: 'No camera found. Connect a webcam or turn on your built-in camera.',
    NotReadableError: 'Your camera is busy or unavailable. Close other camera apps and try again.',
  };
  camera.stop();
  panel('error', 'Camera setup', 'Camera unavailable', '', [
    ['Try again', start],
    ['Back', home],
  ]);
  set('#details', messages[e.name] || e.message || 'Please try again using Chrome and localhost.');
}
async function start() {
  audio.unlock();
  game.reset();
  panel(
    'loading',
    'Camera setup',
    'Get ready',
    'Allow camera access when prompted. Tracking runs on this device. Your video is not recorded.',
    [['Cancel', home]]
  );
  try {
    if (!(await camera.start()) || state !== 'loading') return;
    game.practice();
    change('practice');
  } catch (e) {
    if (state === 'loading') cameraFailed(e);
  }
}
function countdown(seconds, reset) {
  clockUntil = performance.now() + seconds * 1000;
  afterCount = reset;
  set('#count', seconds);
  change(reset ? 'count' : 'resume');
}
function pause(lost = false) {
  if (game.reason) return;
  if (lost)
    panel(
      'lost',
      'Game paused',
      'Hand out of view',
      'Bring a hand back inside the camera guide and hold still to resume.',
      [['Quit', home]]
    );
  else
    panel(
      'paused',
      'Game paused',
      'Take a breath',
      'Hold your palm cursor over a button for one second, or click to select.',
      [
        ['Resume', () => countdown(2, false)],
        ['Quit', home],
      ]
    );
}
function results() {
  const best = game.score > high;
  high = Math.max(game.score, high);
  try {
    localStorage.setItem('sn-best', high);
  } catch {}
  panel(
    'over',
    best ? 'New best score' : 'Best score  ' + high,
    game.reason,
    '<div class="num">' +
      game.score +
      '</div><div class="stats">' +
      [
        ['Sliced', game.sliced],
        ['Combo', game.bestCombo],
        ['Missed', game.misses],
        ['Bombs', game.bombs],
      ]
        .map(([label, value]) => '<div><small>' + label + '</small><strong>' + value + '</strong></div>')
        .join('') +
      '</div><p class="small">Hold your cursor over a button for one second.</p>',
    [
      [
        'Play again',
        () => {
          game.reset();
          countdown(3, true);
        },
      ],
      ['Quit', home],
    ]
  );
}
function handsMenu(t) {
  if (!['over', 'paused'].includes(state) || t - screenAt < 450) return;
  const target = [...$('#actions').children].find((b) => {
    const box = b.getBoundingClientRect();
    return blades.visible.some(
      (h) => h.x >= box.left && h.x <= box.right && h.y >= box.top && h.y <= box.bottom
    );
  });
  if (!target || holding !== target) {
    hold = t;
    holding = target;
    return;
  }
  const box = target.getBoundingClientRect();
  c.strokeStyle = 'white';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(box.left, box.bottom + 8);
  c.lineTo(box.left + box.width * Math.min(1, (t - hold) / 1000), box.bottom + 8);
  c.stroke();
  if (t - hold >= 1000) target.click();
}
function hud() {
  if (oldHealth !== game.hp) {
    oldHealth = game.hp;
    $('#hearts').innerHTML = [0, 1, 2]
      .map((i) => '<svg class="' + (i >= game.hp ? 'lost' : '') + '"><use href="#heart"/></svg>')
      .join('');
  }
  set('#score', game.score);
  set('#time', clock(game.remaining));
  $('#time').style.color = game.remaining <= 10000 ? '#ff697f' : '';
  $('#timer span').style.width = Math.min(100, game.remaining / 600) + '%';
  const charge = Math.max(0, Math.min(20, 20 + game.sliced - game.threshold));
  set('#frenzy', game.frenzy ? 'Frenzy ×' + game.boost : 'Frenzy ' + charge + ' / 20');
  $('#charge span').style.width = (game.frenzy ? game.frenzy / 50 : charge * 5) + '%';
  set(
    '#powers',
    [
      game.freeze ? 'Freeze ' + Math.ceil(game.freeze / 1000) + 's' : '',
      game.doubled ? '2× score ' + Math.ceil(game.doubled / 1000) + 's' : '',
      game.shield ? 'Shield' : '',
    ]
      .filter(Boolean)
      .join('   •   ')
  );
  document.body.classList.toggle('gold', game.frenzy > 0);
  document.body.classList.toggle('ice', game.freeze > 0 && !game.frenzy);
}
function notice(v) {
  set('#toast', v);
  show('#toast', true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => show('#toast', false), 2500);
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice('Use your browser’s fullscreen shortcut.');
  }
}
function toggleAudio() {
  audio.unlock();
  audio.muted = !audio.muted;
  $('#audioBtn use').setAttribute('href', audio.muted ? '#muted' : '#sound');
  if (!audio.muted) audio.play('tick');
}
$('#fullBtn').onclick = fullscreen;
$('#audioBtn').onclick = toggleAudio;
$('#helpBtn').onclick = help;
$('#start').onclick = start;
$('#homeBtn').onclick = home;
$('#pauseBtn').onclick = () => pause();
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.key.toLowerCase()) {
    case 'f':
      fullscreen();
      break;
    case 'm':
      toggleAudio();
      break;
    case 'p':
      if (state === 'play') pause();
      else if (state === 'paused') countdown(2, false);
      break;
    case 'd':
      $('#fps').hidden = !$('#fps').hidden;
      break;
    case 'escape':
      if (state === 'play') pause();
      else if (state === 'help') home();
      break;
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (['play', 'resume', 'count'].includes(state)) {
      if (state === 'count') game.reset();
      pause();
    }
    blades.clear();
    lastSeen = visibleSince = 0;
  } else camera.received = performance.now();
});
window.addEventListener('pagehide', home);

function resize(p) {
  W = innerWidth;
  H = innerHeight;
  const scale = Math.min(1, Math.sqrt((lowPower ? 454000 : 2073600) / (W * H)));
  p.resizeCanvas(Math.round(W * scale), Math.round(H * scale), true);
  fx.width = p.width;
  fx.height = p.height;
  c.setTransform(p.width / W, 0, 0, p.height / H, 0, 0);
  game.resize(W, H);
  backdrop($('#scenery'), W, H, state === 'home');
  blades.clear();
}
function drawFrame(p, r, ms, t) {
  c.clearRect(0, 0, W, H);
  r.begin(W, H);
  if (state === 'home') {
    art(r, W, H, reduced.matches ? 0 : t);
    if (!reduced.matches) {
      const u = Math.min(H, W / 1.6) / 800;
      c.save();
      c.translate(W * 0.72, H * 0.5);
      for (let i = 0; i < 27; i++) {
        const f = (t * 0.0006 + i * 0.31) % 1,
          a = i * 2.4;
        const x = (112 + Math.cos(a) * 103 * f) * u,
          y = (92 + Math.sin(a) * 80 * f + f * f * 26) * u;
        c.fillStyle = i % 3 ? '#ffdc6c' : '#6dfff1';
        c.globalAlpha = 1 - f;
        c.fillRect(x, y, u * (2 + (i % 4)), u * (2 + (i % 4)));
      }
      c.restore();
    }
    return;
  }
  if (camera.running && blades.visible.length && t - camera.received > 480) {
    blades.clear();
    visibleSince = 0;
    camera.preview();
  }
  if (state === 'practice') {
    game.step(ms);
    if (!game.shapes.length) countdown(3, true);
  }
  if (state === 'count' || state === 'resume') {
    const remaining = clockUntil - t;
    if (state === 'count') game.step(ms, true);
    if (remaining > 0) {
      const n = Math.ceil(remaining / 1000);
      if ($('#count').textContent !== String(n)) audio.play('tick');
      set('#count', n);
    } else {
      if (afterCount) game.reset();
      if (!blades.visible.length) pause(true);
      else {
        change('play');
        audio.play('power');
      }
    }
  }
  if (state === 'play') {
    if (!game.reason && t - lastSeen > 850) pause(true);
    else {
      game.step(ms);
      if (game.reason && !game.ending) {
        results();
        return;
      }
    }
  }
  if (state === 'lost' && visibleSince && t - visibleSince > 650) countdown(2, false);
  if (['play', 'paused', 'resume', 'lost'].includes(state)) hud();
  if (['play', 'count', 'resume', 'practice', 'lost'].includes(state))
    game.render(r, c, t, reduced.matches);
  if (camera.running) {
    blades.draw(c, t, game.frenzy > 0);
    handsMenu(t);
  }
}
function failure(text) {
  set('#failure', text);
  show('#failure', true);
}
if (location.protocol !== 'file:') {
  if (!window.p5 || !document.createElement('canvas').getContext('webgl2'))
    failure(
      'This game requires WebGL 2. Enable graphics acceleration in your desktop browser and reload.'
    );
  else
    new p5((p) => {
      let r,
        last = 0,
        since = 0,
        frames = 0,
        rate = 60;
      p.setup = () => {
        p.pixelDensity(1);
        p.createCanvas(innerWidth, innerHeight, p.WEBGL).parent('game');
        r = renderer(p);
        game = new Arcade(innerWidth, innerHeight, r.free, audio);
        resize(p);
        last = since = performance.now();
      };
      p.windowResized = () => resize(p);
      p.draw = () => {
        const t = performance.now();
        frames++;
        const target = lowPower ? (state === 'play' ? 50 : 20) : 60;
        if (rate !== target) {
          rate = target;
          p.frameRate(rate);
        }
        if (!lowPower && (slowFrames >= 4 || slowGraphics >= 3)) {
          lowPower = true;
          resize(p);
        }
        if (state === 'play' && !game.reason) {
          game.frames = (game.frames || 0) + 1;
          game.measured = (game.measured || 0) + (t - last);
        }
        if (t - since > 1000) {
          if (state === 'play' && (frames * 1000) / (t - since) < 29) slowGraphics++;
          else slowGraphics = 0;
          const avg = game.measured
            ? '   •   Round avg ' + ((game.frames * 1000) / game.measured).toFixed(1)
            : '';
          set(
            '#fps',
            Math.round((frames * 1000) / (t - since)) + ' FPS' + avg + (lowPower ? '  •  Lite' : '')
          );
          since = t;
          frames = 0;
        }
        drawFrame(p, r, Math.min(500, t - last), t);
        last = t;
      };
    });
}

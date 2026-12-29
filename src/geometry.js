// Convex solids, orthographic collision, clipping and WebGL rendering.
// Geometry is in the same right/down/+toward-camera space as the p5 canvas.
export const colors = [
  '#26aaff',
  '#ffb626',
  '#28ec91',
  '#ff3658',
  '#63ecff',
  '#ffd456',
  '#ff71b4',
  '#ae84ff',
  '#32ecda',
];
export const titles = [
  'Sphere',
  'Cube',
  'Prism',
  'Bomb',
  'Freeze',
  '2× score',
  '+1 HP',
  '+5s',
  'Shield',
];
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const tau = 2 * Math.PI,
  sub = (a, b) => a.map((x, i) => x - b[i]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = ([x, y, z], [i, j, k]) => [y * k - z * j, z * i - x * k, x * j - y * i],
  unit = (a) => {
    const d = Math.hypot(...a) || 1;
    return a.map((v) => v / d);
  },
  center = (v) => v.reduce((a, b) => a.map((x, i) => x + b[i] / v.length), [0, 0, 0]);

function face(...v) {
  let n = unit(cross(sub(v[1], v[0]), sub(v[2], v[0])));
  if (dot(n, v[0]) < 0) {
    v.reverse();
    n = n.map((x) => -x);
  }
  return { v, n };
}
function prism(k, r, d, start) {
  const front = Array.from({ length: k }, (_, i) => [
    r * Math.cos(start + (i * tau) / k),
    r * Math.sin(start + (i * tau) / k),
    d,
  ]);
  const back = front.map(([x, y]) => [x, y, -d]);
  return [
    face(...front),
    face(...back),
    ...front.map((v, i) => {
      const j = (i + 1) % k;
      return face(v, front[j], back[j], back[i]);
    }),
  ];
}
function sphere(r, rows = 14, cols = 24) {
  const grid = Array.from({ length: rows + 1 }, (_, i) =>
    Array.from({ length: cols }, (_, j) => {
      const a = (Math.PI * i) / rows,
        b = (tau * j) / cols;
      return [r * Math.sin(a) * Math.cos(b), -r * Math.cos(a), r * Math.sin(a) * Math.sin(b)];
    })
  );
  const result = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = grid[i],
        b = grid[i + 1],
        k = (j + 1) % cols;
      if (i) result.push(face(a[j], a[k], b[k]));
      if (i < rows - 1) result.push(face(a[j], b[k], b[j]));
    }
  return result;
}
function gem() {
  const ring = [
    [34, 0, 0],
    [0, 0, 34],
    [-34, 0, 0],
    [0, 0, -34],
  ];
  return ring.flatMap((v, i) => [42, -42].map((y) => face([0, y, 0], v, ring[(i + 1) % 4])));
}
export const solids = [
  sphere(32),
  prism(4, 40, 40 / Math.SQRT2, Math.PI / 4),
  prism(3, 39, 24, -Math.PI / 2),
  prism(5, 36, 23, -Math.PI / 2),
  prism(6, 34, 20, 0),
  gem(),
  sphere(31, 10, 16),
  prism(8, 33, 14, Math.PI / 8),
  prism(6, 35, 18, -Math.PI / 2),
];
// Rx Ry Rz, matching the order in which p5 applies the model matrix.
function rotation([a, b, c]) {
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cc = Math.cos(c),
    sc = Math.sin(c);
  return ([x, y, z]) => {
    const i = x * cc - y * sc,
      j = y * cc + x * sc,
      k = i * cb + z * sb,
      l = z * cb - i * sb;
    return [k, j * ca - l * sa, j * sa + l * ca];
  };
}
const unique = solids.map((mesh) => [...new Set(mesh.flatMap((f) => f.v))]);
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function hull(v) {
  v.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (points) => {
    const arr = [];
    for (const p of points) {
      while (arr.length > 1 && side(arr.at(-2), arr.at(-1), p) <= 1e-7) arr.pop();
      arr.push(p);
    }
    return arr.slice(0, -1);
  };
  return chain(v).concat(chain(v.reverse()));
}
// Return earliest point on the stroke, so multiple contacts score in swipe order.
export function hit(s, w) {
  const a = [(w.ax - s.x) / s.size, (w.ay - s.y) / s.size],
    b = [(w.bx - s.x) / s.size, (w.by - s.y) / s.size];
  const x = b[0] - a[0],
    y = b[1] - a[1],
    d = x * x + y * y;
  if (!d) return Infinity;
  const t = clamp(-(a[0] * x + a[1] * y) / d, 0, 1);
  if (Math.hypot(a[0] + x * t, a[1] + y * t) > 50) return Infinity;
  const poly = hull(unique[s.type].map(rotation(s.rot)));
  let lo = 0,
    hi = 1;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      f = side(p, q, a),
      g = side(p, q, b) - f;
    if (Math.abs(g) < 1e-8) {
      if (f < 0) return Infinity;
    } else if (g > 0) lo = Math.max(lo, -f / g);
    else hi = Math.min(hi, -f / g);
    if (lo > hi) return Infinity;
  }
  return lo;
}
function add(arr, p) {
  if (!arr.some((q) => Math.hypot(...sub(p, q)) < 0.003)) arr.push(p);
}
// Sutherland–Hodgman polygon clipping against one plane, then seal the cut.
function clip(faces, n, offset, sign) {
  const result = [],
    rim = [];
  for (const f of faces) {
    const v = [];
    f.v.forEach((a, i) => {
      const b = f.v[(i + 1) % f.v.length],
        da = dot(a, n) - offset,
        db = dot(b, n) - offset;
      if (da * sign >= 0) add(v, a);
      if (da >= 0 !== db >= 0) {
        const p = a.map((x, j) => x + ((b[j] - x) * da) / (da - db));
        add(v, p);
        add(rim, p);
      }
      if (Math.abs(da) < 1e-6) add(rim, a);
    });
    if (v.length >= 3) result.push({ v, n: f.n });
  }
  if (rim.length >= 3) {
    const c = center(rim),
      u = [-n[1], n[0], 0];
    const angle = (p) => Math.atan2(p[2] - c[2], dot(sub(p, c), u));
    rim.sort((a, b) => angle(a) - angle(b));
    if (sign === 1) rim.reverse();
    result.push({ v: rim, n: n.map((x) => -x * sign), cap: true });
  }
  return result;
}
export function split(s, w) {
  const n = unit([w.ay - w.by, w.bx - w.ax, 0]),
    rotate = rotation(s.rot);
  const mesh = solids[s.type].map((f) => ({ v: f.v.map(rotate), n: rotate(f.n) }));
  const distances = unique[s.type].map((p) => dot(n, rotate(p)));
  const lo = Math.min(...distances),
    hi = Math.max(...distances),
    margin = (hi - lo) * 0.12;
  const offset = clamp((n[0] * (w.ax - s.x) + n[1] * (w.ay - s.y)) / s.size, lo + margin, hi - margin);
  return [-1, 1].map((sign) => {
    const faces = clip(mesh, n, offset, sign),
      pivot = center(faces.flatMap((f) => f.v));
    const delta = pivot.map((v, i) => (v + 4 * sign * n[i]) * s.size);
    return {
      faces,
      pivot,
      sign,
      n,
      type: s.type,
      x: s.x + delta[0],
      y: s.y + delta[1],
      z: delta[2],
      vx: s.vx + sign * n[0] * s.size * 4.2,
      vy: s.vy + sign * n[1] * s.size * 4.2,
      vz: (Math.random() - 0.5) * s.size * 2,
      size: s.size,
      rot: [0, 0, 0],
      spin: [sign * (0.045 * n[1] + 0.02), sign * (-0.072 * n[0] + 0.018), sign * 0.052],
      age: 0,
    };
  });
}

// Cached native p5.Geometry. The shader shades the curved outer surface and
// applies a lighter material to the newly created flat interior.
export function renderer(p) {
  const shader = p.createShader(
    `
 precision highp float;
 attribute vec3 aPosition,aNormal;
 attribute vec2 aTexCoord;
 uniform mat4 uModelViewMatrix,uProjectionMatrix;
 uniform mat3 uNormalMatrix;
 varying vec3 N; varying float cap;
 void main(){
   N=normalize(uNormalMatrix*aNormal);cap=aTexCoord.x;
   gl_Position=uProjectionMatrix*uModelViewMatrix*vec4(aPosition,1.);
 }`,
    `
 precision highp float;
 uniform vec3 tintColor;
 varying vec3 N; varying float cap;
 void main(){
   vec3 n=normalize(N);
   float d=dot(n,normalize(vec3(-.48,-.75,.63)));
   float gloss=pow(max(0.,dot(n,normalize(vec3(-.32,-.49,.81)))),28.);
   float rim=pow(1.-abs(n.z),3.);
   vec3 base=mix(tintColor,vec3(1.),cap*.73);
   vec3 c=base*(.46+.68*max(0.,d)+.18*d)+vec3(.018,.027,.093);
   c+=vec3(.63,.92,1.)*(.46*gloss+.25*rim)+max(0.,d-.54)*.33;
   gl_FragColor=vec4(c,1.);
 }`
  );
  const rgb = colors.map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255));
  let id = 0;
  function build(faces, type) {
    const g = new p5.Geometry();
    g.gid = 'solid' + ++id;
    for (const f of faces) {
      const offset = g.vertices.length;
      for (const v of f.v) {
        g.vertices.push(p.createVector(...v));
        g.vertexNormals.push(p.createVector(...((type === 0 || type === 6) && !f.cap ? unit(v) : f.n)));
        g.uvs.push(f.cap ? 1 : 0, 0);
      }
      for (let j = 1; j < f.v.length - 1; j++) g.faces.push([offset, offset + j, offset + j + 1]);
    }
    return g;
  }
  const cache = solids.map(build);
  return {
    begin(w, h) {
      p.clear();
      p.ortho(-w / 2, w / 2, -h / 2, h / 2, -10000, 10000);
      p.noStroke();
      p.shader(shader);
      p.translate(-w / 2, -h / 2);
    },
    draw(s, flash = 0) {
      p.push();
      p.translate(s.x, s.y, s.z || 0);
      p.rotateX(s.rot[0]);
      p.rotateY(s.rot[1]);
      p.rotateZ(s.rot[2]);
      p.scale(s.size);
      if (s.pivot) p.translate(...s.pivot.map((x) => -x));
      shader.setUniform(
        'tintColor',
        rgb[s.type].map((c) => c + flash * (1 - c))
      );
      p.model(s.faces ? (s.gpu ??= build(s.faces, s.type)) : cache[s.type]);
      p.pop();
    },
    free(s) {
      if (s.gpu) {
        p.freeGeometry(s.gpu);
        s.gpu = null;
      }
    },
  };
}

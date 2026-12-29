// A layered night landscape, drawn only when the viewport changes.
export function backdrop(canvas, w, h, menu) {
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d'),
    m = Math.min(w / 1.55, h);
  let seed = 72;
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const sx = menu ? w * 0.728 : w * 0.68,
    sy = h * (menu ? 0.441 : 0.58),
    r = m * (menu ? 0.334 : 0.264);
  const gradient = (g, ...stops) => {
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    return g;
  };
  c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, h), '#081332', '#1a4771', '#207987', '#123952');
  c.fillRect(0, 0, w, h);
  c.fillStyle = gradient(
    c.createRadialGradient(sx, sy, r * 0.58, sx, sy, r * 1.86),
    '#fa849252',
    '#e8899e3b',
    '#ffb3ac00'
  );
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 270; i++) {
    c.fillStyle = 'rgba(185,237,255,' + rnd() * 0.75 + ')';
    c.beginPath();
    c.arc(w * rnd(), h * rnd() * 0.75, 0.2 + rnd() * 1.2, 0, 7);
    c.fill();
  }
  c.save();
  c.translate(sx, sy);
  c.strokeStyle = '#ffb6ae44';
  c.lineWidth = 1.3;
  for (const d of [1.044, 1.19]) {
    c.beginPath();
    c.arc(0, 0, r * d, 0, 7);
    c.stroke();
  }
  c.fillStyle = gradient(c.createLinearGradient(0, -r, 0, r), '#ffb07e', '#ff5568', '#ee3472');
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.clip();
  for (let i = 0; i < 4200; i++) {
    c.fillStyle = rnd() < 0.45 ? '#fff4c111' : '#8e214409';
    c.fillRect((rnd() * 2 - 1) * r, (rnd() * 2 - 1) * r, 1 + rnd() * 4, 1 + rnd() * 2);
  }
  for (let i = 0; i < 7; i++) {
    c.fillStyle = '#4c3c60';
    c.fillRect(-r, (i * 0.092 + 0.35) * r, 2 * r, (0.012 + i * 0.006) * r);
  }
  c.restore();
  const poly = (points, col) => {
    c.fillStyle = col;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  };
  for (let i = 0; i < 28; i++) {
    const x = rnd() * w,
      y = (0.12 + rnd() * 0.59) * h,
      d = (0.05 + rnd() * 0.28) * w;
    poly(
      [
        [x - d, y],
        [x - d * 0.35, y - 1],
        [x - d * 0.27, y - 5],
        [x, y - 5],
        [x + d * 0.4, y - 9],
        [x + d * 0.52, y - 3],
        [x + d, y],
      ],
      '#aad6d91c'
    );
  }
  function pine(x, y, H, col) {
    for (let i = 0; i < 5; i++) {
      const a = i * 0.15 * H,
        b = (i + 2) * 0.15 * H;
      poly(
        [
          [x, y - H + a],
          [x + b * 0.29, y - H + b],
          [x, y - H + b * 0.95],
          [x - b * 0.26, y - H + b],
        ],
        col
      );
    }
    c.fillStyle = col;
    c.fillRect(x - H * 0.023, y - H * 0.3, H * 0.05, H * 0.4);
  }
  function temple(x, y, z, col) {
    c.save();
    c.translate(x, y);
    c.scale(z, z);
    c.fillStyle = col;
    c.fillRect(-1, -189, 2, 189);
    for (let i = 0; i < 5; i++) {
      let a = 56 - i * 6,
        b = -11 - i * 29;
      c.fillStyle = col;
      c.fillRect(-a * 0.6, b - 11, a * 1.2, 35);
      c.beginPath();
      c.moveTo(-a * 1.38, b - 4);
      c.quadraticCurveTo(-a * 0.79, b + 6, 0, b - 25 - i);
      c.quadraticCurveTo(a * 0.79, b + 6, a * 1.38, b - 4);
      c.lineTo(a, b + 6);
      c.lineTo(-a, b + 6);
      c.fill();
      for (let j = -2; j <= 2; j++) {
        c.fillStyle = rnd() < 0.3 ? '#ffd67b99' : '#fa966746';
        c.fillRect(a * j * 0.19 - 1, b + 9, 2, 5);
      }
    }
    c.restore();
  }
  for (let j = 0; j < 5; j++) {
    let col = ['#28436a', '#20365b', '#16294b', '#101f3c', '#091631'][j],
      ps = [];
    for (let i = 0; i <= 120; i++) {
      const x = (w * i) / 120,
        y =
          h *
          (0.54 +
            j * 0.121 +
            0.078 * Math.sin(i * 0.11 + j * 3) +
            0.04 * Math.cos(i * 0.2 + j) -
            0.12 * Math.pow((i - 60) / 60, 4) +
            rnd() * 0.03);
      ps.push([x, y]);
      if (j >= 2)
        for (let k = 0; k < 4; k++) pine(x + (k * w) / 480, y + 3, m * (0.012 + rnd() * 0.06), col);
      if ((i === 111 && j === 2) || (i === 57 && j === 1) || (i === 6 && j === 3))
        temple(x, y + 12, m * (i === 57 ? 0.00055 : 0.0011), col);
    }
    poly([[0, h], ...ps, [w, h]], col);
  }
  for (let i = 0; i < 24; i++) {
    const x = rnd() * 0.1 * w,
      y = h * (1 + rnd() * 0.13);
    pine(i % 2 ? x : w - x, y, m * (0.13 + 0.33 * rnd()), '#061027');
  }
  c.fillStyle = gradient(c.createLinearGradient(0, h * 0.8, 0, h), '#070e2100', '#050d23ab');
  c.fillRect(0, h * 0.8, w, h * 0.2);
}

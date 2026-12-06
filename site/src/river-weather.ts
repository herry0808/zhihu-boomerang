import { h } from './ui';

/** 河岸的风和水光（队友原作，换成只动位置和透明度、不让大图层每帧重画的写法）
 *  树冠摆动、落叶、水面碎光画在 canvas 上；水波和布旗是原画抠出来的小片，只做变形 */
type P = [number, number];
const W = 1536, H = 1024;

// 水波、远水、旗子、晾的布：原画上的轮廓（1536×1024）
const PATCHES: [string, P[]][] = [
  ['ripple', [[650, 599], [734, 565], [782, 580], [806, 616], [944, 651], [1080, 651], [1052, 675], [964, 687], [968, 739], [1087, 765], [1213, 789], [1235, 832], [1310, 862], [1420, 876], [1534, 848], [1535, 1001], [1221, 971], [1020, 908], [885, 887], [825, 894], [801, 861], [815, 723], [791, 697], [764, 665], [717, 639], [682, 631], [650, 645]]],
  ['far-water', [[1018, 216], [1358, 201], [1527, 197], [1534, 292], [1214, 286], [1145, 322], [1021, 287], [1000, 263]]],
  ['pennant', [[570, 325], [617, 303], [607, 353], [603, 398], [585, 366]]],
  ['linen', [[640, 353], [673, 358], [667, 385], [642, 389]]],
  ['linen second', [[684, 355], [705, 355], [706, 380], [694, 381], [694, 372], [686, 373]]],
];

function patch(cls: string, pts: P[]) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, hh = Math.max(...ys) - y;
  return h('i', { class: `rv-motion ${cls}`, 'aria-hidden': 'true', style: {
    left: (x / W) * 100 + '%', top: (y / H) * 100 + '%', width: (w / W) * 100 + '%', height: (hh / H) * 100 + '%',
    clipPath: 'polygon(' + pts.map(([a, b]) => `${((a - x) / w) * 100}% ${((b - y) / hh) * 100}%`).join(',') + ')',
    backgroundSize: `${(W / w) * 100}% ${(H / hh) * 100}%`,
    backgroundPosition: `${(x / (W - w)) * 100}% ${(y / (H - hh)) * 100}%`,
  } });
}

export function animateWeather(scene: HTMLElement, paintUrl: string) {
  for (const [cls, pts] of PATCHES) scene.append(patch(cls, pts));
  const flock = h('div', { class: 'rv-flock', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  scene.append(flock);

  // 下面的数字按队友的 900×600 小稿量
  const layer = h('canvas', { class: 'rv-weather', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  layer.width = 1350;
  layer.height = 900;
  scene.append(layer);
  const ctx = layer.getContext('2d');
  if (!ctx) return () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const painting = new Image();
  const panes: { c: CanvasRenderingContext2D; pane: HTMLCanvasElement; x: number; y: number; amp: number }[] = [];
  const canopies = [[212, 0, 182, 104, 4.7], [49, 176, 181, 85, 3.8], [487, 97, 122, 70, 2.5]];
  painting.onload = () => {
    const s = painting.naturalWidth / 900;
    for (const [x, y, w, hh, amp] of canopies) {
      const pane = h('canvas', { class: 'rv-canopy', 'aria-hidden': 'true', style: { left: x / 9 + '%', top: y / 6 + '%', width: w / 9 + '%', height: hh / 6 + '%' } }) as HTMLCanvasElement;
      pane.width = Math.round(w * s);
      pane.height = Math.round(hh * s);
      const c = pane.getContext('2d');
      if (c) { scene.insertBefore(pane, layer); panes.push({ c, pane, x: x * s, y: y * s, amp: amp * s }); }
    }
  };
  painting.src = paintUrl;

  const banks = [[733, 146, 128, 14, 19, 0.45], [424, 352, 20, 10, 8, 0.71], [505, 394, 31, 12, 12, 0.86], [514, 441, 38, 12, 12, 0.74], [555, 478, 59, 15, 13, 0.66], [623, 521, 57, 14, 12, 0.56], [721, 554, 76, 16, 11, 0.48], [844, 559, 43, 12, 8, 0.48]];
  const hash = (n: number) => { const v = Math.sin(n * 12.9898 + 4.375) * 43758.545; return v - Math.floor(v); };
  const flecks: { x: number; y: number; len: number; phase: number; rate: number; str: number }[] = [];
  for (const [cx, cy, rx, ry, count, str] of banks) for (let i = 0; i < count; i++) {
    const n = flecks.length + 1, a = hash(n) * Math.PI * 2, r = Math.sqrt(hash(n + 81));
    flecks.push({ x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r, len: 3 + hash(n + 77) * 12, phase: hash(n + 48) * 6.28, rate: 0.9 + 0.55 * hash(n + 25), str });
  }
  const g = ctx;
  function water(t: number) {
    for (const p of flecks) {
      const ph = t * p.rate + p.phase;
      const light = Math.pow(0.5 + 0.5 * Math.sin(ph * 2 + 0.68 * Math.sin(ph)), 2);
      const x = p.x + 3.7 * Math.sin(ph), y = p.y + 1.4 * Math.cos(ph * 0.8);
      const w = p.len * (0.38 + 0.62 * light), hh = 0.43 + 0.55 * light;
      g.fillStyle = y < 200 ? '#f4f1d4' : y < 458 ? '#ffdc8d' : '#e4e7bf';
      g.globalAlpha = p.str * light;
      g.beginPath();
      g.moveTo(x - w, y + 0.4);
      g.quadraticCurveTo(x - w * 0.2, y - hh, x + w, y - 0.6);
      g.quadraticCurveTo(x + w * 0.2, y + hh, x - w, y + 0.4);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const leaves: [number, number, number, number, number, number, number, string][] = [[266, 48, 95, 76, 8.5, 0.16, 2.6, '#8e833d'], [263, 65, 91, 72, 10, 0.74, 2.3, '#b09a53'], [131, 215, 56, 58, 8, 0.24, 2.4, '#aa923a'], [168, 205, 69, 73, 10.5, 0.66, 2.1, '#c1a54b'], [550, 135, 53, 30, 11, 0.37, 1.6, '#868549']];
  function wind(t: number) {
    for (const { c, pane, x, y, amp } of panes) {
      const gust = Math.sin(t * 1.65 + x * 0.012) + 0.35 * Math.sin(t * 3.2 + y * 0.035);
      for (let i = 0; i < pane.height; i += 4) {
        const band = Math.min(4, pane.height - i), depth = 1 - i / pane.height;
        const off = amp * (0.2 + 0.8 * depth) * (gust + 0.24 * Math.sin(t * 2 + i * 0.045));
        c.drawImage(painting, x + off, y + i, pane.width, band, 0, i, pane.width, band);
      }
    }
    for (const [x, y, dx, dy, period, offset, size, color] of leaves) {
      const u = (t / period + offset) % 1;
      if (u > 0.74) continue;
      const f = u / 0.74, ph = f * 6.28;
      g.save();
      g.translate(x + dx * f + 5 * Math.sin(ph * 1.6), y + dy * f * f + 4 * Math.sin(ph * 1.8));
      g.rotate(ph * 1.45 + 0.7 * Math.sin(ph * 1.8));
      g.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(ph)));
      g.globalAlpha = Math.min(1, f * 9, (1 - f) * 7) * 0.88;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-size, 0);
      g.quadraticCurveTo(0, -size, size, 0);
      g.quadraticCurveTo(0, size * 0.82, -size, 0);
      g.fill();
      g.restore();
    }
  }
  let req = 0, last = 0, elapsed = 0;
  function draw(now: number) {
    req = requestAnimationFrame(draw);
    if (now - last < 1000 / 25) return;
    elapsed += last ? Math.min((now - last) / 1000, 0.15) : 0;
    last = now;
    g.setTransform(1.5, 0, 0, 1.5, 0, 0);
    g.clearRect(0, 0, 900, 600);
    wind(elapsed);
    water(elapsed);
  }
  function sync() {
    cancelAnimationFrame(req);
    last = 0;
    if (!motion.matches && !document.hidden) req = requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  sync();
  return () => {
    cancelAnimationFrame(req);
    painting.onload = null;
    motion.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
  };
}

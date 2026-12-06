/**
 * 知乎回旋镖 ·「时间裂隙 2015 ⇄ 2026」开屏动画模块
 * - 2015 侧（严格裁剪）：流动晨风弧带、翻飞梧桐落叶、柔和晨雾与暖光浮尘
 * - 2026 侧（严格裁剪）：双层斜织夜雨、湿滑路面透视涟漪、霓虹与橱窗水面倒影
 * - 裂隙交互：PC 鼠标左右滑动 / 手机上下划动，实时拉动十年；缝隙中心带微光菱形指引
 * - 点击进入：双画向两侧推开并扑向镜头，接 3D 时空隧道（星芒流光 + 穿梭圆环 + 年份飞掠）直入棋盘
 */
import { audio } from './audio';

export interface SplashOptions {
  container?: HTMLElement;
  assets?: Partial<{
    img2015: string;
    img2026: string;
    logo: string;
  }>;
  title?: string;
  subtitle?: string;
  cueText?: string;
  onEnter?: (meta: { x: number; y: number }) => void;
}

export interface SplashHandle {
  destroy(): void;
  replay(): void;
}

interface Pt {
  x: number;
  y: number;
}

interface Leaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  ang: number;
  va: number;
  ph: number;
  f: number;
  color: string;
}

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ph: number;
  f: number;
}

interface BreezeRibbon {
  yFrac: number;
  amp: number;
  len: number;
  speed: number;
  offset: number;
  alpha: number;
  width: number;
}

interface RainDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  near: boolean;
  alpha: number;
}

interface Ripple {
  x: number;
  y: number;
  t: number;
  maxR: number;
  dur: number;
  warm: boolean;
}

interface Glint {
  xFrac: number;
  yFrac: number;
  h: number;
  ph: number;
  f: number;
  warm: boolean;
}

interface SeamEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface WarpBokeh {
  angle: number;
  dist0: number;
  speed: number;
  radius: number;
  warm: boolean;
  alpha: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeInCubic = (t: number) => t * t * t;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const isReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isPortrait = () => innerHeight > innerWidth * 1.05 || innerWidth <= 760;

function resolveAsset(path: string): string {
  const map = (globalThis as { __SPLASH_ASSETS__?: Record<string, string> }).__SPLASH_ASSETS__;
  return map?.[path] ?? path;
}

function impastoSvgUrl(): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520">' +
    '<filter id="f" x="0" y="0" width="100%" height="100%">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.036" numOctaves="3" seed="7" stitchTiles="stitch"/>' +
    '<feColorMatrix type="saturate" values="0"/>' +
    '<feDiffuseLighting surfaceScale="2.6" lighting-color="#fff"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting>' +
    '</filter><rect width="520" height="520" filter="url(#f)"/></svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') node.className = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) node.append(kid);
  return node;
}

export function mountSplash(options: SplashOptions = {}): SplashHandle {
  const host = options.container ?? document.body;
  const src2015 = resolveAsset(options.assets?.img2015 ?? 'assets/c-2015.webp');
  const src2026 = resolveAsset(options.assets?.img2026 ?? 'assets/c-2026.webp');
  const srcLogo = resolveAsset(options.assets?.logo ?? 'assets/boomerang.svg');

  const root = el('div', { class: 'zp-splash' });
  root.style.setProperty('--zp-impasto', impastoSvgUrl());

  const img15 = el('img', { class: 'zp-splash-img zp-splash-img-2015', src: src2015, alt: '', decoding: 'async' }) as HTMLImageElement;
  const img26 = el('img', { class: 'zp-splash-img zp-splash-img-2026', src: src2026, alt: '', decoding: 'async' }) as HTMLImageElement;
  const stage = el('div', { class: 'zp-splash-stage' }, img15, img26);
  const cam = el('div', { class: 'zp-splash-cam' }, stage);

  const grain = el('div', { class: 'zp-splash-grain', 'aria-hidden': 'true' });
  const scrim = el('div', { class: 'zp-splash-scrim', 'aria-hidden': 'true' });
  const fxCv = el('canvas', { class: 'zp-splash-fx', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const warpCv = el('canvas', { class: 'zp-splash-warp', 'aria-hidden': 'true' }) as HTMLCanvasElement;

  const era15 = el('div', { class: 'zp-splash-era zp-splash-era-2015', 'aria-hidden': 'true' }, '2015');
  const era26 = el('div', { class: 'zp-splash-era zp-splash-era-2026', 'aria-hidden': 'true' }, '2026');

  const kicker = el(
    'div',
    { class: 'zp-splash-kicker' },
    el('img', { src: srcLogo, alt: '' }),
    el('span', {}, '2015 — 2026'),
  );
  const titleEl = el('h1', { class: 'zp-splash-title' }, options.title ?? '知乎回旋镖');
  const subEl = el(
    'p',
    { class: 'zp-splash-sub' },
    options.subtitle ?? '十年前知乎吵过的问题，今天谁说中了？',
  );
  const cueTextEl = el('span', { class: 'zp-splash-cue-text' }, '');
  const cueEl = el(
    'div',
    { class: 'zp-splash-cue' },
    el('span', { class: 'zp-splash-ring', 'aria-hidden': 'true' }, el('i'), el('i'), el('b')),
    cueTextEl,
  );
  const ui = el('div', { class: 'zp-splash-ui' }, kicker, titleEl, subEl, cueEl);

  const trigger = el('button', {
    class: 'zp-splash-trigger',
    type: 'button',
    'aria-label': '轻点穿梭时空进入知乎回旋镖',
  }) as HTMLButtonElement;

  const cursorEl = el(
    'div',
    { class: 'zp-splash-cursor', 'aria-hidden': 'true' },
    el('span', { class: 'zp-splash-cursor-dot' }),
    el('span', { class: 'zp-splash-cursor-label' }, '穿梭时空'),
  );

  root.append(cam, grain, scrim, fxCv, era15, era26, ui, warpCv, trigger, cursorEl);
  host.append(root);

  const fxCtx = fxCv.getContext('2d')!;
  const warpCtx = warpCv.getContext('2d')!;

  let W = innerWidth;
  let H = innerHeight;
  let dpr = Math.min(2, devicePixelRatio || 1);
  let raf = 0;
  let destroyed = false;
  let exiting = false;
  let enteredFired = false;
  let startAt = performance.now();
  let lastFrame = startAt;
  let exitAt = 0;
  let clickPt: Pt = { x: W * 0.5, y: H * 0.5 };
  let riftPos = 0.5;
  let riftTarget = 0.5;
  let lastRiftPos = 0.5;
  let touchDragCoord: number | null = null;
  let touchMoved = false;
  let windGustBoost = 0;

  const timers: number[] = [];
  let leaves: Leaf[] = [];
  let dust: Dust[] = [];
  let ribbons: BreezeRibbon[] = [];
  let rain: RainDrop[] = [];
  let ripples: Ripple[] = [];
  let glints: Glint[] = [];
  let embers: SeamEmber[] = [];
  let warpBokeh: WarpBokeh[] = [];
  let buf15: HTMLCanvasElement | null = null;
  let buf26: HTMLCanvasElement | null = null;
  let bufPort: boolean | null = null;
  let lastRippleSpawn = 0;
  let lastPtrRipple = 0;
  const ptr = { x: -999, y: -999, px: -999, py: -999, cx: -120, cy: -120, active: false };

  const WARP_YEARS = ['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'];

  function clearTimers() {
    while (timers.length) clearTimeout(timers.pop());
  }

  function later(fn: () => void, ms: number) {
    timers.push(window.setTimeout(fn, ms));
  }

  function applyLayoutFraming() {
    const port = isPortrait();
    img15.style.setProperty('--zp-bx', `${(port ? 0.39 : 0.5) * 100}%`);
    img15.style.setProperty('--zp-by', `${(port ? 0.42 : 0.5) * 100}%`);
    img26.style.setProperty('--zp-bx', `${(port ? 0.7 : 0.5) * 100}%`);
    img26.style.setProperty('--zp-by', `${(port ? 0.65 : 0.5) * 100}%`);
    cueTextEl.textContent = options.cueText ?? (port ? '上下滑动对照十年 · 轻点穿梭时空' : '左右滑动对照十年 · 轻点穿梭时空');
  }

  function seedAtmosphere() {
    const scale = Math.max(0.45, Math.min(1, (W * H) / (1440 * 900)));
    const leafColors = ['#e6c35c', '#cfa53d', '#f2da88', '#92a84a'];

    leaves = Array.from({ length: Math.round(28 * scale) }, (_, i) => ({
      x: rnd(-40, W * 0.85),
      y: rnd(-H * 0.2, H * 0.85),
      vx: rnd(48, 108),
      vy: rnd(26, 62),
      size: rnd(5.5, 10.5),
      ang: rnd(0, 6.28),
      va: rnd(-2.8, 2.8),
      ph: rnd(0, 6.28),
      f: rnd(1.2, 2.5),
      color: leafColors[i % leafColors.length],
    }));

    dust = Array.from({ length: Math.round(32 * scale) }, () => ({
      x: rnd(0, W),
      y: rnd(H * 0.1, H * 0.92),
      vx: rnd(16, 36),
      vy: rnd(-10, 6),
      r: rnd(1.3, 3.0),
      ph: rnd(0, 6.28),
      f: rnd(0.8, 1.9),
    }));

    ribbons = Array.from({ length: 6 }, (_, i) => ({
      yFrac: 0.24 + i * 0.11,
      amp: rnd(10, 24),
      len: rnd(150, 280),
      speed: rnd(150, 260),
      offset: rnd(0, W),
      alpha: rnd(0.16, 0.3),
      width: rnd(1.3, 2.4),
    }));

    rain = Array.from({ length: Math.round(136 * scale) }, (_, i) => {
      const near = i % 2 === 0;
      return {
        x: rnd(-40, W + 140),
        y: rnd(0, H),
        vx: near ? -165 : -115,
        vy: near ? rnd(860, 1120) : rnd(580, 760),
        len: near ? rnd(22, 38) : rnd(12, 20),
        near,
        alpha: near ? rnd(0.24, 0.44) : rnd(0.12, 0.24),
      };
    });

    glints = Array.from({ length: Math.round(28 * scale) }, (_, i) => ({
      xFrac: rnd(0.25, 0.96),
      yFrac: rnd(0.58, 0.96),
      h: rnd(10, 26),
      ph: rnd(0, 6.28),
      f: rnd(2.2, 4.6),
      warm: i % 3 !== 0,
    }));

    ripples = [];
    embers = [];

    warpBokeh = Array.from({ length: 18 }, (_, i) => ({
      angle: (i / 18) * Math.PI * 2 + rnd(-0.18, 0.18),
      dist0: rnd(0.06, 0.34),
      speed: rnd(0.55, 1.35),
      radius: rnd(42, 118),
      warm: i % 3 !== 1,
      alpha: rnd(0.1, 0.24),
    }));
  }

  function resize() {
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [fxCv, warpCv]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    warpCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buf15 = null;
    buf26 = null;
    applyLayoutFraming();
    seedAtmosphere();
  }

  function spawnEmber(x: number, y: number, side: -1 | 1, speed = 80) {
    embers.push({
      x,
      y,
      vx: side * rnd(18, speed) + rnd(-12, 12),
      vy: rnd(-35, 35),
      life: rnd(0.45, 0.95),
      maxLife: 0.95,
      r: rnd(1.0, 2.2),
      color: side < 0 ? '#ffe494' : '#8ed0ff',
    });
    if (embers.length > 140) embers = embers.slice(-140);
  }

  function spawnRipple(x: number, y: number, maxR = rnd(20, 40)) {
    const warm = x > W * 0.72 || Math.random() < 0.35;
    ripples.push({ x, y, t: 0, maxR, dur: rnd(0.7, 1.15), warm });
    if (ripples.length > 26) ripples.shift();
  }

  function getSeamLine(port: boolean) {
    if (port) {
      const yFrac = 0.36 + clamp01((riftPos - 0.18) / 0.64) * 0.22;
      const yMid = H * yFrac;
      const tiltH = H * 0.025;
      return {
        x0: -10,
        y0: yMid + tiltH,
        x1: W + 10,
        y1: yMid - tiltH,
        yFrac,
      };
    }
    const tiltW = W * 0.06;
    return {
      x0: riftPos * W + tiltW,
      y0: -10,
      x1: riftPos * W - tiltW,
      y1: H + 10,
      yFrac: 0.5,
    };
  }

  function draw2015Breeze(dt: number, elapsed: number, port: boolean, line: ReturnType<typeof getSeamLine>) {
    fxCtx.save();
    fxCtx.beginPath();
    if (port) {
      fxCtx.moveTo(0, 0);
      fxCtx.lineTo(W, 0);
      fxCtx.lineTo(W, line.y1);
      fxCtx.lineTo(0, line.y0);
    } else {
      fxCtx.moveTo(0, 0);
      fxCtx.lineTo(line.x0, 0);
      fxCtx.lineTo(line.x1, H);
      fxCtx.lineTo(0, H);
    }
    fxCtx.closePath();
    fxCtx.clip();

    const gust = 1 + windGustBoost + Math.max(0, Math.sin(elapsed * 0.9)) * 0.45;
    windGustBoost = Math.max(0, windGustBoost - dt * 1.6);

    // 1. 柔和流动晨雾
    for (let m = 0; m < 2; m++) {
      const mx = ((elapsed * (22 + m * 12) + m * W * 0.45) % (W + 420)) - 210;
      const my = H * (m === 0 ? 0.38 : 0.62);
      const mist = fxCtx.createRadialGradient(mx, my, 10, mx, my, port ? 170 : 280);
      mist.addColorStop(0, 'rgba(255, 248, 224, 0.14)');
      mist.addColorStop(1, 'rgba(255, 248, 224, 0)');
      fxCtx.fillStyle = mist;
      fxCtx.fillRect(0, 0, W, H);
    }

    // 2. 画家笔触微风流线
    fxCtx.lineCap = 'round';
    for (const rb of ribbons) {
      const headX = ((elapsed * rb.speed * gust + rb.offset) % (W + rb.len * 2)) - rb.len;
      const baseY = (port ? H * 0.52 : H) * rb.yFrac;
      const grad = fxCtx.createLinearGradient(headX - rb.len, baseY, headX, baseY);
      grad.addColorStop(0, 'rgba(255, 248, 224, 0)');
      grad.addColorStop(0.45, `rgba(255, 248, 224, ${rb.alpha})`);
      grad.addColorStop(1, 'rgba(255, 248, 224, 0)');
      fxCtx.strokeStyle = grad;
      fxCtx.lineWidth = rb.width;
      fxCtx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const px = headX - rb.len * (1 - t);
        const py = baseY + Math.sin(t * Math.PI * 2 + elapsed * 2.4 + rb.yFrac * 10) * rb.amp + t * 18;
        if (s === 0) fxCtx.moveTo(px, py);
        else fxCtx.lineTo(px, py);
      }
      fxCtx.stroke();
    }

    // 3. 随风翻飞的梧桐落叶
    for (const lf of leaves) {
      lf.x += (lf.vx * gust + Math.sin(elapsed * lf.f + lf.ph) * 22) * dt;
      lf.y += (lf.vy + Math.cos(elapsed * lf.f * 0.8 + lf.ph) * 14) * dt;
      lf.ang += lf.va * dt * gust;
      if (lf.x > W + 30 || lf.y > (port ? H * 0.65 : H) + 30) {
        if (Math.random() < 0.5) {
          lf.x = rnd(-40, W * 0.55);
          lf.y = rnd(-30, -8);
        } else {
          lf.x = -24;
          lf.y = rnd(10, H * (port ? 0.45 : 0.72));
        }
      }
      fxCtx.save();
      fxCtx.globalAlpha = 0.84;
      fxCtx.translate(lf.x, lf.y);
      fxCtx.rotate(lf.ang);
      fxCtx.scale(1, 0.34 + 0.66 * Math.abs(Math.sin(elapsed * lf.f * 1.8 + lf.ph)));
      fxCtx.fillStyle = lf.color;
      fxCtx.beginPath();
      fxCtx.ellipse(0, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }

    // 4. 暖金浮尘
    for (const d of dust) {
      d.x += (d.vx * gust + Math.sin(elapsed + d.ph) * 8) * dt;
      d.y += (d.vy + Math.cos(elapsed * d.f + d.ph) * 6) * dt;
      if (d.x > W + 14) d.x = -14;
      if (d.y < -14) d.y = H * 0.85;
      fxCtx.globalAlpha = 0.28 + 0.62 * Math.abs(Math.sin(elapsed * d.f + d.ph));
      const g2 = fxCtx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r * 2.6);
      g2.addColorStop(0, '#fff4cf');
      g2.addColorStop(1, 'rgba(255, 224, 140, 0)');
      fxCtx.fillStyle = g2;
      fxCtx.beginPath();
      fxCtx.arc(d.x, d.y, d.r * 2.6, 0, Math.PI * 2);
      fxCtx.fill();
    }
    fxCtx.restore();
  }

  function draw2026Rain(now: number, dt: number, elapsed: number, port: boolean, line: ReturnType<typeof getSeamLine>) {
    fxCtx.save();
    fxCtx.beginPath();
    if (port) {
      fxCtx.moveTo(0, line.y0);
      fxCtx.lineTo(W, line.y1);
      fxCtx.lineTo(W, H);
      fxCtx.lineTo(0, H);
    } else {
      fxCtx.moveTo(line.x0, 0);
      fxCtx.lineTo(W, 0);
      fxCtx.lineTo(W, H);
      fxCtx.lineTo(line.x1, H);
    }
    fxCtx.closePath();
    fxCtx.clip();

    // 1. 路边橱窗暖光呼吸 + 湿滑街道霓虹倒影
    const flick = 0.84 + 0.1 * Math.sin(elapsed * 6.8) + 0.06 * Math.sin(elapsed * 13.4);
    const lantern = fxCtx.createRadialGradient(W * 0.9, H * 0.56, 10, W * 0.9, H * 0.56, port ? 170 : 280);
    lantern.addColorStop(0, `rgba(255, 198, 98, ${0.2 * flick})`);
    lantern.addColorStop(1, 'rgba(255, 180, 80, 0)');
    fxCtx.fillStyle = lantern;
    fxCtx.fillRect(0, 0, W, H);

    for (const gl of glints) {
      const a = Math.max(0, Math.sin(elapsed * gl.f + gl.ph)) ** 2 * 0.45;
      if (a < 0.03) continue;
      const gx = gl.xFrac * W + Math.sin(elapsed * 2 + gl.ph) * 2;
      const gy = (port ? H * (0.64 + (gl.yFrac - 0.58) * 0.78) : H * gl.yFrac);
      fxCtx.fillStyle = gl.warm ? `rgba(255, 212, 128, ${a})` : `rgba(116, 192, 255, ${a})`;
      fxCtx.beginPath();
      fxCtx.ellipse(gx, gy, 1.8, gl.h * 0.5, 0, 0, Math.PI * 2);
      fxCtx.fill();
    }

    // 2. 双景深斜织夜雨
    fxCtx.lineCap = 'round';
    for (const r of rain) {
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.y > H + 30) {
        r.y = rnd(-60, -10);
        r.x = rnd(-20, W + 160);
      }
      if (r.x < -60) r.x = W + 80;
      const warmZone = r.x > W * 0.76 && r.y > H * 0.35;
      fxCtx.strokeStyle = warmZone ? `rgba(255, 224, 162, ${r.alpha * 1.15})` : `rgba(196, 226, 255, ${r.alpha})`;
      fxCtx.lineWidth = r.near ? 1.35 : 0.85;
      fxCtx.beginPath();
      fxCtx.moveTo(r.x, r.y);
      fxCtx.lineTo(r.x + (r.vx / r.vy) * r.len, r.y + r.len);
      fxCtx.stroke();
    }

    // 3. 湿滑路面雨滴涟漪（自动随机溅落 + 鼠标经过互动涟漪）
    if (now - lastRippleSpawn > 95) {
      const minY = port ? H * 0.78 : H * 0.68;
      const minX = port ? W * 0.1 : Math.max(W * 0.28, line.x1 + 30);
      if (minX < W - 20) spawnRipple(rnd(minX, W - 20), rnd(minY, H - 24));
      lastRippleSpawn = now;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.t += dt;
      if (rp.t >= rp.dur) {
        ripples.splice(i, 1);
        continue;
      }
      const k = clamp01(rp.t / rp.dur);
      const a = (1 - k) * 0.68;
      const rx = 4 + k * rp.maxR;
      const ry = rx * 0.28;
      fxCtx.strokeStyle = rp.warm ? `rgba(255, 224, 152, ${a})` : `rgba(162, 214, 255, ${a})`;
      fxCtx.lineWidth = 1.25 * (1 - k * 0.4);
      fxCtx.beginPath();
      fxCtx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    fxCtx.restore();
  }

  function drawSeam(dt: number, elapsed: number, port: boolean, line: ReturnType<typeof getSeamLine>) {
    const speed = Math.abs(riftPos - lastRiftPos) / Math.max(0.008, dt);
    lastRiftPos = riftPos;
    const surge = Math.min(1, speed * 0.65);

    fxCtx.save();
    fxCtx.lineCap = 'round';

    // 细腻纤长的流金裂隙与白热细脊（还原初版 C 的干净精致感）
    const coreGrad = fxCtx.createLinearGradient(line.x0, line.y0, line.x1, line.y1);
    coreGrad.addColorStop(0, 'rgba(255, 232, 160, 0.35)');
    coreGrad.addColorStop(0.5, 'rgba(255, 250, 224, 0.96)');
    coreGrad.addColorStop(1, 'rgba(164, 214, 255, 0.42)');
    fxCtx.shadowColor = 'rgba(255, 224, 136, 0.72)';
    fxCtx.shadowBlur = 10 + surge * 4;
    fxCtx.strokeStyle = coreGrad;
    fxCtx.lineWidth = elapsed < 0.95 ? 2.4 : 1.6 + surge * 0.5;
    fxCtx.beginPath();
    fxCtx.moveTo(line.x0, line.y0);
    fxCtx.lineTo(line.x1, line.y1);
    fxCtx.stroke();

    fxCtx.shadowBlur = 0;
    fxCtx.strokeStyle = 'rgba(255, 253, 244, 0.92)';
    fxCtx.lineWidth = 0.9;
    fxCtx.beginPath();
    fxCtx.moveTo(line.x0, line.y0);
    fxCtx.lineTo(line.x1, line.y1);
    fxCtx.stroke();

    const mx = (line.x0 + line.x1) * 0.5;
    const my = (line.y0 + line.y1) * 0.5;

    // 缝隙逸出的轻柔时间微粒（划动时加密喷发）
    const emitChance = elapsed < 0.95 ? 0.7 : 0.18 + surge * 0.65;
    if (Math.random() < emitChance) {
      const count = elapsed < 0.95 || surge > 0.3 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const t = rnd(0.08, 0.92);
        const px = line.x0 + (line.x1 - line.x0) * t;
        const py = line.y0 + (line.y1 - line.y0) * t;
        spawnEmber(px, py, Math.random() < 0.5 ? -1 : 1, 60 + surge * 140);
      }
    }

    for (let i = embers.length - 1; i >= 0; i--) {
      const em = embers[i];
      em.life -= dt;
      if (em.life <= 0) {
        embers.splice(i, 1);
        continue;
      }
      em.x += em.vx * dt;
      em.y += em.vy * dt;
      fxCtx.globalAlpha = clamp01(em.life / em.maxLife);
      fxCtx.fillStyle = em.color;
      fxCtx.beginPath();
      fxCtx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      fxCtx.fill();
    }

    if (ptr.x > -900) {
      const nearSeam = port ? Math.abs(ptr.y - my) < 84 : Math.abs(ptr.x - mx) < 84;
      cursorEl.classList.toggle('is-hot', nearSeam);
    }

    fxCtx.restore();
  }

  function makeCoverBuffer(img: HTMLImageElement, bw: number, bh: number, bx: number, by: number): HTMLCanvasElement | null {
    if (!img.complete || img.naturalWidth <= 0) return null;
    try {
      const cv = document.createElement('canvas');
      cv.width = bw;
      cv.height = bh;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const sc = Math.max(bw / iw, bh / ih);
      const dw = iw * sc;
      const dh = ih * sc;
      const dx = (bw - dw) * bx;
      const dy = (bh - dh) * by;
      ctx.drawImage(img, dx, dy, dw, dh);
      return cv;
    } catch {
      return null;
    }
  }

  function ensureWarpBuffers(port: boolean) {
    if (bufPort !== port) {
      buf15 = null;
      buf26 = null;
      bufPort = port;
    }
    const bw = 420;
    const bh = Math.max(220, Math.round(bw * (H / Math.max(1, W))));
    if (!buf15) buf15 = makeCoverBuffer(img15, bw, bh, port ? 0.39 : 0.5, port ? 0.42 : 0.5);
    if (!buf26) buf26 = makeCoverBuffer(img26, bw, bh, port ? 0.7 : 0.5, port ? 0.65 : 0.5);
  }

  /** 裂隙光瀑 · 油画径向时空穿跃（无圈无硬线，全程贴合双时代油画光影） */
  function drawWarpTunnel(exitElapsed: number, port: boolean, line: ReturnType<typeof getSeamLine>) {
    warpCtx.clearRect(0, 0, W, H);
    if (!exiting) return;

    const total = 0.96;
    const vx = W * 0.5 + (clickPt.x - W * 0.5) * 0.28;
    const vy = H * 0.48 + (clickPt.y - H * 0.48) * 0.28;
    const rushAlpha = clamp01(exitElapsed / 0.12) * (1 - clamp01((exitElapsed - 0.62) / 0.24));

    if (rushAlpha > 0.01) {
      ensureWarpBuffers(port);
      const p = clamp01((exitElapsed - 0.06) / 0.56);
      const ep = easeInCubic(p);

      // 0. 不透明暗琥珀靛蓝底场（防止底层棋盘在光幕峰值前透出）
      warpCtx.save();
      const bg = warpCtx.createRadialGradient(vx, vy, 12, vx, vy, Math.hypot(W, H) * 0.72);
      bg.addColorStop(0, `rgba(26, 22, 18, ${rushAlpha})`);
      bg.addColorStop(0.55, `rgba(16, 20, 34, ${rushAlpha})`);
      bg.addColorStop(1, `rgba(8, 11, 20, ${rushAlpha})`);
      warpCtx.fillStyle = bg;
      warpCtx.fillRect(0, 0, W, H);

      // 1. 油画径向拉近叠影（9 层从 2015 晨光笔触冲入 2026 夜雨笔触，光学径向模糊）
      if (buf15 || buf26) {
        for (let i = 0; i < 9; i++) {
          const frac = i / 8;
          const sc = 1.04 + ep * 1.45 + frac * (0.28 + ep * 1.65);
          const rot = (i - 4) * 0.009 * ep;
          const w15 = (1 - clamp01((p - 0.15) / 0.6)) * (0.34 - frac * 0.21);
          const w26 = clamp01((p - 0.12) / 0.52) * (0.36 - frac * 0.21);
          const dw = W * sc;
          const dh = H * sc;

          warpCtx.save();
          warpCtx.translate(vx, vy);
          warpCtx.rotate(rot);
          if (buf15 && w15 > 0.01) {
            warpCtx.globalAlpha = w15 * rushAlpha;
            warpCtx.drawImage(buf15, -dw * 0.5, -dh * 0.5, dw, dh);
          }
          if (buf26 && w26 > 0.01) {
            warpCtx.globalAlpha = w26 * rushAlpha;
            warpCtx.drawImage(buf26, -dw * 0.5, -dh * 0.5, dw, dh);
          }
          warpCtx.restore();
        }

        // 高速色散叠影（暖琥珀偏左 + 雨夜靛蓝偏右）
        warpCtx.save();
        warpCtx.globalCompositeOperation = 'lighter';
        const disp = 14 * ep;
        const sc = 1.18 + ep * 1.65;
        if (buf15) {
          warpCtx.globalAlpha = 0.16 * rushAlpha * (1 - p * 0.35);
          warpCtx.drawImage(buf15, vx - W * sc * 0.5 - disp, vy - H * sc * 0.5, W * sc, H * sc);
        }
        if (buf26) {
          warpCtx.globalAlpha = 0.18 * rushAlpha * (0.35 + p * 0.65);
          warpCtx.drawImage(buf26, vx - W * sc * 0.5 + disp, vy - H * sc * 0.5, W * sc, H * sc);
        }
        warpCtx.restore();
      }

      // 2. 初段裂隙光瀑展开（0.00 - 0.30s 沿裂隙角度向外泼洒柔和金白体积光）
      const tearK = clamp01(exitElapsed / 0.3);
      if (tearK < 1) {
        const tAlpha = Math.sin(Math.PI * tearK) * 0.86;
        const spread = 18 + easeInCubic(tearK) * Math.max(W, H) * 0.55;
        const ldx = line.x1 - line.x0;
        const ldy = line.y1 - line.y0;
        const len = Math.hypot(ldx, ldy) + 160;
        const ang = Math.atan2(ldy, ldx);
        const mx = (line.x0 + line.x1) * 0.5;
        const my = (line.y0 + line.y1) * 0.5;

        warpCtx.save();
        warpCtx.globalCompositeOperation = 'lighter';
        warpCtx.translate(mx, my);
        warpCtx.rotate(ang);
        const spill = warpCtx.createLinearGradient(0, -spread * 0.5, 0, spread * 0.5);
        spill.addColorStop(0, 'rgba(255, 220, 130, 0)');
        spill.addColorStop(0.38, `rgba(255, 224, 146, ${tAlpha * 0.48})`);
        spill.addColorStop(0.5, `rgba(255, 248, 226, ${tAlpha})`);
        spill.addColorStop(0.62, `rgba(156, 210, 255, ${tAlpha * 0.42})`);
        spill.addColorStop(1, 'rgba(156, 210, 255, 0)');
        warpCtx.fillStyle = spill;
        warpCtx.fillRect(-len * 0.5, -spread * 0.5, len, spread);
        warpCtx.restore();
      }

      // 3. 胶片漏光（Light Leak）与失焦镜头光斑（无任何描边，纯径向光晕）
      warpCtx.save();
      warpCtx.globalCompositeOperation = 'lighter';
      const leak1 = warpCtx.createRadialGradient(
        W * (0.28 + ep * 0.16),
        H * (0.34 + ep * 0.1),
        0,
        W * (0.28 + ep * 0.16),
        H * (0.34 + ep * 0.1),
        Math.max(W, H) * 0.62,
      );
      leak1.addColorStop(0, `rgba(255, 214, 128, ${0.42 * rushAlpha})`);
      leak1.addColorStop(0.45, `rgba(245, 178, 86, ${0.18 * rushAlpha})`);
      leak1.addColorStop(1, 'rgba(245, 178, 86, 0)');
      warpCtx.fillStyle = leak1;
      warpCtx.fillRect(0, 0, W, H);

      const leak2 = warpCtx.createRadialGradient(
        W * (0.76 - ep * 0.14),
        H * (0.68 - ep * 0.12),
        0,
        W * (0.76 - ep * 0.14),
        H * (0.68 - ep * 0.12),
        Math.max(W, H) * 0.56,
      );
      leak2.addColorStop(0, `rgba(132, 198, 255, ${0.34 * rushAlpha})`);
      leak2.addColorStop(0.45, `rgba(64, 140, 235, ${0.14 * rushAlpha})`);
      leak2.addColorStop(1, 'rgba(64, 140, 235, 0)');
      warpCtx.fillStyle = leak2;
      warpCtx.fillRect(0, 0, W, H);

      const diag = Math.hypot(W, H);
      for (const bk of warpBokeh) {
        const d = (bk.dist0 + ep * bk.speed * 0.58) * diag * 0.55;
        const bx = vx + Math.cos(bk.angle) * d;
        const by = vy + Math.sin(bk.angle) * d * 0.72;
        const r = bk.radius * (0.75 + ep * 1.1);
        const a = bk.alpha * rushAlpha * (1 - clamp01(ep * 0.45));
        if (a <= 0.008) continue;
        const bgGrad = warpCtx.createRadialGradient(bx, by, 0, bx, by, r);
        if (bk.warm) {
          bgGrad.addColorStop(0, `rgba(255, 236, 178, ${a})`);
          bgGrad.addColorStop(0.45, `rgba(245, 206, 118, ${a * 0.45})`);
          bgGrad.addColorStop(1, 'rgba(245, 206, 118, 0)');
        } else {
          bgGrad.addColorStop(0, `rgba(184, 224, 255, ${a})`);
          bgGrad.addColorStop(0.45, `rgba(116, 184, 248, ${a * 0.42})`);
          bgGrad.addColorStop(1, 'rgba(116, 184, 248, 0)');
        }
        warpCtx.fillStyle = bgGrad;
        warpCtx.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      warpCtx.restore();

      // 4. 中央单一居中年份跳切（2015 → 2026）
      const yearK = clamp01((exitElapsed - 0.1) / 0.46);
      if (yearK > 0 && yearK < 1) {
        const idx = Math.min(WARP_YEARS.length - 1, Math.floor(yearK * WARP_YEARS.length));
        const yAlpha = Math.sin(Math.PI * yearK) * rushAlpha;
        const yScale = 0.94 + easeInCubic(yearK) * 0.34;
        warpCtx.save();
        warpCtx.translate(vx, vy);
        warpCtx.scale(yScale, yScale);
        warpCtx.textAlign = 'center';
        warpCtx.textBaseline = 'middle';
        warpCtx.font = `900 ${port ? 46 : 64}px ${getComputedStyle(root).getPropertyValue('--zp-mono') || 'monospace'}`;
        warpCtx.fillStyle = `rgba(255, 249, 232, ${yAlpha})`;
        warpCtx.shadowColor = `rgba(14, 16, 26, ${0.82 * yAlpha})`;
        warpCtx.shadowBlur = 22;
        warpCtx.fillText(WARP_YEARS[idx], 0, 0);
        warpCtx.restore();
      }

      warpCtx.restore();
    }

    // 5. 0.48s 起暖日羊皮纸高光爆开，0.62s 达到纯白暖金峰值触发 onEnter 后柔和溶出
    const veilK = clamp01((exitElapsed - 0.48) / (total - 0.48));
    if (veilK > 0) {
      const ek = easeInOutCubic(veilK);
      const peakA = veilK < 0.3 ? clamp01(veilK / 0.3) : 1 - clamp01((veilK - 0.3) / 0.7);
      const rad = warpCtx.createRadialGradient(vx, vy, 0, vx, vy, Math.hypot(W, H) * (0.34 + ek * 0.95));
      rad.addColorStop(0, `rgba(255, 251, 240, ${peakA})`);
      rad.addColorStop(0.55, `rgba(246, 232, 200, ${peakA * 0.98})`);
      rad.addColorStop(1, `rgba(243, 231, 207, ${peakA * 0.98})`);
      warpCtx.fillStyle = rad;
      warpCtx.fillRect(0, 0, W, H);
    }
  }

  function frame(now: number) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);

    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const elapsed = (now - startAt) / 1000;
    const exitElapsed = exiting ? (now - exitAt) / 1000 : 0;
    const port = isPortrait();

    // 0.08-0.92s 金光斩开至 50%
    if (!exiting && elapsed < 0.94) {
      const k = easeInOutCubic(clamp01((elapsed - 0.08) / 0.82));
      const start = port ? 0.74 : 1.08;
      riftPos = start - (start - 0.5) * k;
      riftTarget = riftPos;
    } else if (!exiting) {
      riftPos += (riftTarget - riftPos) * Math.min(1, dt * 8);
    }

    root.style.setProperty('--zp-split', `${(riftPos * 100).toFixed(2)}%`);
    const yFrac = 0.36 + clamp01((riftPos - 0.18) / 0.64) * 0.22;
    root.style.setProperty('--zp-split-mob', `${((yFrac / 0.64) * 100).toFixed(2)}%`);

    // 2015 / 2026 角标随裂隙偏向轻微放大呼吸
    const e15 = 1 + clamp01((riftPos - 0.5) * 1.4) * 0.08;
    const e26 = 1 + clamp01((0.5 - riftPos) * 1.4) * 0.08;
    root.style.setProperty('--zp-e15', e15.toFixed(3));
    root.style.setProperty('--zp-e26', e26.toFixed(3));

    fxCtx.clearRect(0, 0, W, H);

    const line = getSeamLine(port);
    if (!exiting) {
      draw2015Breeze(dt, elapsed, port, line);
      draw2026Rain(now, dt, elapsed, port, line);
      drawSeam(dt, elapsed, port, line);
    }

    drawWarpTunnel(exitElapsed, port, line);

    if (ptr.active) {
      ptr.cx += (ptr.x - ptr.cx) * 0.24;
      ptr.cy += (ptr.y - ptr.cy) * 0.24;
      cursorEl.style.transform = `translate3d(${ptr.cx.toFixed(1)}px, ${ptr.cy.toFixed(1)}px, 0)`;
    }
  }

  function startIntro() {
    audio.setMood('splash');
    clearTimers();
    cancelAnimationFrame(raf);

    exiting = false;
    enteredFired = false;
    riftPos = 0.5;
    riftTarget = 0.5;
    lastRiftPos = 0.5;
    windGustBoost = 0;

    root.classList.remove('is-ready', 'is-settled', 'is-exiting');
    root.style.setProperty('--zp-px', '0px');
    root.style.setProperty('--zp-py', '0px');
    root.style.setProperty('--zp-split', '108%');
    root.style.setProperty('--zp-split-mob', '78%');
    warpCtx.clearRect(0, 0, W, H);

    resize();

    if (isReduced()) {
      root.classList.add('is-ready', 'is-settled');
      root.style.setProperty('--zp-split', '50%');
      root.style.setProperty('--zp-split-mob', '78%');
      return;
    }

    startAt = performance.now();
    lastFrame = startAt;
    requestAnimationFrame(() => {
      if (!destroyed) root.classList.add('is-ready');
    });
    later(() => {
      if (!destroyed && !exiting) root.classList.add('is-settled');
    }, 1250);

    raf = requestAnimationFrame(frame);
  }

  function enterNow(x: number, y: number) {
    if (destroyed || exiting) return;
    exiting = true;
    audio.warp();
    clickPt = { x, y };
    exitAt = performance.now();
    root.classList.add('is-exiting');

    if (isReduced()) {
      later(() => {
        if (!enteredFired) {
          enteredFired = true;
          options.onEnter?.({ x, y });
        }
        destroy();
      }, 220);
      return;
    }

    later(() => {
      if (!destroyed && !enteredFired) {
        enteredFired = true;
        options.onEnter?.({ x, y });
      }
    }, 620);

    later(destroy, 980);
  }

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || isReduced() || exiting) return;
    const dx = ptr.px < -900 ? 0 : e.clientX - ptr.px;
    const dy = ptr.py < -900 ? 0 : e.clientY - ptr.py;
    ptr.px = ptr.x = e.clientX;
    ptr.py = ptr.y = e.clientY;

    if (!ptr.active) {
      ptr.active = true;
      ptr.cx = e.clientX;
      ptr.cy = e.clientY;
      root.classList.add('has-cursor');
    }

    const nx = e.clientX / Math.max(1, W) - 0.5;
    const ny = e.clientY / Math.max(1, H) - 0.5;
    root.style.setProperty('--zp-px', `${(nx * -18).toFixed(1)}px`);
    root.style.setProperty('--zp-py', `${(ny * -12).toFixed(1)}px`);

    const port = isPortrait();
    if ((performance.now() - startAt) / 1000 > 0.94) {
      riftTarget = clamp01(0.18 + (e.clientX / Math.max(1, W)) * 0.64);
      if (Math.hypot(dx, dy) > 8) audio.rift(Math.min(1, Math.hypot(dx, dy) / 48));
    }

    // 在 2015 侧划过时带起微风，在 2026 湿路面划过时溅起雨滴涟漪
    const line = getSeamLine(port);
    const on2015 = port ? e.clientY < (line.y0 + line.y1) * 0.5 : e.clientX < (line.x0 + line.x1) * 0.5;
    if (on2015 && Math.hypot(dx, dy) > 6) {
      windGustBoost = Math.min(0.95, windGustBoost + 0.12);
    } else if (!on2015 && e.clientY > (port ? H * 0.78 : H * 0.68) && performance.now() - lastPtrRipple > 75 && Math.hypot(dx, dy) > 4) {
      spawnRipple(e.clientX, e.clientY, rnd(16, 30));
      lastPtrRipple = performance.now();
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 0 || exiting) return;
    touchDragCoord = isPortrait() ? e.touches[0].clientY : e.touches[0].clientX;
    touchMoved = false;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (touchDragCoord === null || e.touches.length === 0 || exiting) return;
    const port = isPortrait();
    const c = port ? e.touches[0].clientY : e.touches[0].clientX;
    if (Math.abs(c - touchDragCoord) > 10) { touchMoved = true; audio.rift(0.6); }
    riftTarget = clamp01(0.18 + (c / Math.max(1, port ? H : W)) * 0.64);
  };

  const onPointerLeave = () => {
    ptr.active = false;
    ptr.px = ptr.py = -999;
    root.classList.remove('has-cursor');
  };

  const onTriggerClick = (e: MouseEvent) => {
    if (touchMoved) {
      touchMoved = false;
      return;
    }
    enterNow(e.clientX || W * 0.5, e.clientY || H * 0.5);
  };

  const onResize = () => resize();

  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !destroyed && !isReduced()) {
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  root.addEventListener('pointermove', onPointerMove, { passive: true });
  root.addEventListener('pointerleave', onPointerLeave);
  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchmove', onTouchMove, { passive: true });
  trigger.addEventListener('click', onTriggerClick);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimers();
    cancelAnimationFrame(raf);
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    root.removeEventListener('pointermove', onPointerMove);
    root.removeEventListener('pointerleave', onPointerLeave);
    root.removeEventListener('touchstart', onTouchStart);
    root.removeEventListener('touchmove', onTouchMove);
    trigger.removeEventListener('click', onTriggerClick);
    root.remove();
    if ((location.hash.replace(/^#/, '') || '/') === '/') audio.setMood('river');
  }

  startIntro();

  return {
    destroy,
    replay() {
      if (destroyed || !root.isConnected) {
        const next = mountSplash(options);
        this.destroy = next.destroy;
        this.replay = next.replay;
        return;
      }
      startIntro();
    },
  };
}

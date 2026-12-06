/** 时间感：拖太阳穿越年份、按一天排的章节光线、落日与萤火虫、停下才落的卡片和数字 */
import { h, wait, reduced, asset } from './ui';
import { audio } from './audio';
import { odometer } from './odometer';

/* ---------- 一天的光线：每章一个时刻，上一章的底边颜色就是下一章的顶边 ---------- */
export const DAY = {
  dawn: { top: '#e9ead8', bg: '#f3e7cf', low: '#f0c983', dark: false },
  noon: { top: '#f0c983', bg: '#f2d39b', low: '#eab47f', dark: false },
  after: { top: '#eab47f', bg: '#e8a682', low: '#e69b92', dark: false },
  dusk: { top: '#e69b92', bg: '#e09f91', low: '#dca0a3', dark: false },
  plum: { top: '#4a3a69', bg: '#473a68', low: '#433b68', dark: true },
  night: { top: '#433b68', bg: '#373d69', low: '#2c416c', dark: true },
  midnight: { top: '#2c416c', bg: '#1d2b4c', low: '#121a2e', dark: true },
} as const;
export type Time = keyof typeof DAY;

export function paint(s: HTMLElement, time: Time) {
  const d = DAY[time];
  s.style.setProperty('--bg-top', d.top);
  s.style.setProperty('--bg', d.bg);
  s.style.setProperty('--bg-low', d.low);
  s.dataset.time = time;
  s.classList.toggle('dark', d.dark);
}

/* ---------- 滚动停下来才动：像 ardia 的数字，等人停住看时才开始数 ---------- */
let lastScroll = 0;
addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });

// 本页的观察器，换页面时统一停掉
const observers = new Set<IntersectionObserver>();
addEventListener('hashchange', () => { observers.forEach((o) => o.disconnect()); observers.clear(); });
function watch(cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) {
  const io = new IntersectionObserver(cb, opts);
  observers.add(io);
  return io;
}

/** el 进入视野、并且滚动已经停下（还在视野里）时，执行一次 fn */
function whenSettled(el: HTMLElement, fn: () => void, threshold = 0.3) {
  if (reduced()) { fn(); return; }
  let visible = false, polling = false;
  const io = watch(([e]) => {
    visible = e.isIntersecting;
    if (!visible || polling) return;
    polling = true;
    const check = () => {
      if (!el.isConnected) { io.disconnect(); observers.delete(io); return; }
      if (!visible) { polling = false; return; }
      if (performance.now() - lastScroll < 180) { requestAnimationFrame(check); return; }
      io.disconnect(); observers.delete(io);
      fn();
    };
    requestAnimationFrame(check);
  }, { threshold });
  io.observe(el);
}

/** el 露出一截就执行一次 fn（不等滚动停下：跟着镜头一路滑进来时就开始落，不会先空着再一下子冒出来） */
function whenSeen(el: HTMLElement, fn: () => void, threshold = 0.12) {
  if (reduced()) { fn(); return; }
  const io = watch(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect(); observers.delete(io);
    fn();
  }, { threshold, rootMargin: '0px 0px -6% 0px' });
  io.observe(el);
}

const PLAIN = /^\d+(\.\d+)?$/;

/** 一个会滚上去的数字：每一位是一条 0–9 的竖条，看到时从 0 滚到自己那一位（只动 transform，不重画卡片，不闪）；不是普通数字的原样显示 */
export function countNum(value: string | number) {
  const v = String(value);
  if (!PLAIN.test(v)) return h('span', { class: 'count' }, v);
  return h('span', { class: 'count roll', 'data-count': v, 'aria-label': v },
    ...v.split('').map((c) => /\d/.test(c)
      ? h('span', { class: 'odo-col' }, h('span', { class: 'odo-strip', 'data-d': c }, ...'0123456789'.split('').map((d) => h('span', { class: 'odo-d' }, d))))
      : h('span', {}, c)));
}

function runCount(el: HTMLElement, delay: number) {
  const strips = [...el.querySelectorAll<HTMLElement>('.odo-strip')];
  strips.forEach((s, i) => {
    if (delay >= 0) s.style.transition = `transform 1.1s cubic-bezier(.2,.8,.2,1) ${delay + (strips.length - 1 - i) * 70}ms`;
    s.style.transform = `translate3d(0, ${-Number(s.dataset.d)}em, 0)`;
  });
}

/** 一章里：卡片看到哪张落哪张（略歪着落下来），卡上的数字从 0 数上去，进度条拉满 */
export function settle(sec: HTMLElement, opts: { land?: string } = {}) {
  const lands = [...sec.querySelectorAll<HTMLElement>(opts.land || '.bento > .card')];
  const counts = [...sec.querySelectorAll<HTMLElement>('[data-count]')];
  const bars = [...sec.querySelectorAll<HTMLElement>('.fil[data-w]')];
  if (reduced()) {
    bars.forEach((f) => { f.style.transform = `scaleX(${Number(f.dataset.w) / 100})`; });
    counts.forEach((c) => runCount(c, -1));
    return;
  }
  let batch = 0, batchAt = 0;
  const reveal = (el: HTMLElement) => {
    // 同一时刻一起落下的，按先后错开一点
    const now = performance.now();
    if (now - batchAt > 400) { batch = 0; batchAt = now; }
    const delay = batch++ * 120;
    if (el.classList.contains('land')) setTimeout(() => { el.classList.add('landed'); if (el.isConnected) audio.cardLand(); }, delay);
    el.querySelectorAll<HTMLElement>('[data-count]').forEach((c) => runCount(c, delay + 160));
    el.querySelectorAll<HTMLElement>('.fil[data-w]').forEach((f, k) => setTimeout(() => { f.style.transform = `scaleX(${Number(f.dataset.w) / 100})`; }, delay + 200 + k * 220));
  };
  lands.forEach((c, i) => {
    c.classList.add('land');
    c.style.setProperty('--tilt', `${i % 2 ? 0.7 : -0.8}deg`);
    whenSeen(c, () => reveal(c));
  });
  // 不在卡片里的数字和进度条，各自看到时再动
  [...counts, ...bars].filter((x) => !lands.some((l) => l.contains(x))).forEach((x) => whenSeen(x, () => reveal(x.parentElement || x)));
}

/* ---------- 落日 + 萤火虫：到了最后一章，太阳沉到山后，萤火虫出来 ---------- */
export function sunset(sec: HTMLElement) {
  const flies = h('div', { class: 'fireflies' });
  for (let i = 0; i < 18; i++) {
    const f = h('span');
    f.style.setProperty('--x', `${4 + Math.random() * 92}%`);
    f.style.setProperty('--y', `${40 + Math.random() * 55}%`);
    f.style.setProperty('--dx', `${(Math.random() - 0.5) * 60}px`);
    f.style.setProperty('--dy', `${-20 - Math.random() * 50}px`);
    f.style.animationDuration = `${5 + Math.random() * 5}s`;
    f.style.animationDelay = `${-Math.random() * 8}s`;
    flies.append(f);
  }
  const scene = h('div', { class: 'dusk-scene', 'aria-hidden': 'true' },
    h('div', { class: 'ds-glow' }),
    h('div', { class: 'ds-sun' }),
    h('div', { class: 'ds-hills', html: `<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path class="b" d="M0 120 C160 60 320 40 470 92 C610 140 720 70 860 58 C990 48 1100 84 1200 70 V300 H0Z"/><path class="f" d="M0 196 C190 150 360 132 540 170 C700 204 820 150 980 140 C1080 134 1150 150 1200 160 V300 H0Z"/></svg>` }),
    flies,
  );
  sec.prepend(scene);
  // 停下来看这一章时，太阳慢慢沉到山后，天黑了萤火虫才出来；萤火虫只在这一章看得见时飞
  const io = watch(([e]) => flies.classList.toggle('awake', e.isIntersecting));
  requestAnimationFrame(() => io.observe(sec));
  whenSettled(sec, () => sec.classList.add('sunset'), 0.1);
}

/* ---------- 拖太阳穿越年份 ---------- */
type RGB = [number, number, number];
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
// 天色：s=0 天刚亮，s=1 正午（和“揭晓”那一章的金色接上）
const SKY: { s: number; top: RGB; low: RGB; back: RGB; front: RGB }[] = [
  { s: 0, top: hex('#56628f'), low: hex('#f0b39a'), back: hex('#4c5a6e'), front: hex('#2d3e4c') },
  { s: 0.45, top: hex('#8fb0cf'), low: hex('#f6dcc0'), back: hex('#6f8b6c'), front: hex('#3d5f47') },
  { s: 1, top: hex('#f3d79c'), low: hex('#f2d39b'), back: hex('#97a560'), front: hex('#4e7a40') },
];
function skyAt(s: number) {
  let i = 0;
  while (i < SKY.length - 2 && s > SKY[i + 1].s) i++;
  const a = SKY[i], b = SKY[i + 1];
  const k = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s)));
  return { top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), back: mix(a.back, b.back, k), front: mix(a.front, b.front, k) };
}

/** 同一时间只有一段穿越；新的一段开始或换页面时，旧的那段收起 */
let current: ((ok: boolean) => void) | null = null;

/**
 * 全屏的一片天：按住太阳拖，年份跟着走。往后是太阳升起（from<to），倒回去是太阳落下（from>to）。
 * 点一下太阳或“让太阳自己走”，太阳自己走完。走到头返回 true；中途换了页面返回 false。
 */
export function timeTravel(from: number, to: number, label = '看看谁说中了', arrive = `${to}，这就揭晓`): Promise<boolean> {
  current?.(false);
  if (reduced()) return Promise.resolve(true);
  return new Promise((done) => {
    const fwd = to >= from;
    const span = Math.abs(to - from);
    const sStart = fwd ? 0 : 1, sEnd = fwd ? 1 : 0;
    const yearAt = (v: number) => Math.round(from + (to - from) * Math.abs(v - sStart));

    const root = h('div', { class: 'sky', role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'sky-art');
    const track = document.createElementNS(svgNS, 'path'); track.setAttribute('class', 'track');
    const trail = document.createElementNS(svgNS, 'path'); trail.setAttribute('class', 'trail');
    const ticks = document.createElementNS(svgNS, 'g');
    const hillB = document.createElementNS(svgNS, 'path');
    const hillF = document.createElementNS(svgNS, 'path');
    svg.append(hillB, track, trail, ticks);
    // 前面那座山单独一层，盖在太阳前面：天刚亮时太阳只露出半个
    const front = document.createElementNS(svgNS, 'svg');
    front.setAttribute('class', 'sky-art front');
    front.append(hillF);

    const sun = h('button', { class: 'sky-sun', type: 'button', role: 'slider', 'aria-label': `拖动太阳，从 ${from} 到 ${to}`, 'aria-valuemin': Math.min(from, to), 'aria-valuemax': Math.max(from, to), 'aria-valuenow': from });
    const odo = odometer(from);
    const yearEl = h('div', { class: 'sky-year' }, odo.el);
    const hint = h('div', { class: 'sky-hint' }, fwd ? `拖着太阳，去 ${to}` : `拖着太阳，回 ${to}`);
    const auto = h('button', { class: 'sky-auto', type: 'button' }, '让太阳自己走');
    const walker = h('img', { class: 'sky-walker', src: asset('assets/kanshan-walk-1.png'), alt: '' }) as HTMLImageElement;
    const text = h('div', { class: 'sky-text' }, h('div', { class: 'sky-label' }, `${from} → ${to} · ${label}`), yearEl, hint, auto);
    root.append(svg, sun, front, walker, text, h('div', { class: 'sky-grain' }));
    root.classList.add('painted'); root.prepend(h('div', { class: 'sky-clouds' }));
    // 天空打开时，背后的页面不能点、不能滚、键盘也进不去
    const app = document.getElementById('app');
    app?.setAttribute('inert', '');
    document.body.append(root);
    document.documentElement.style.overflow = 'hidden';

    // 几何：横屏时弧线从左下的山后升到正上方，右半边放字；竖屏时字在上面，弧线在字和山之间
    let W = 0, H = 0, pts: { x: number; y: number }[] = [];
    const N = 400;
    function layout() {
      W = innerWidth; H = innerHeight;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      front.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const portrait = H > W * 1.1;
      root.classList.toggle('portrait', portrait);
      const hb = 0.74, hf = portrait ? 0.78 : 0.76;
      const P0 = portrait ? { x: W * 0.16, y: H * 0.73 } : { x: W * 0.1, y: H * 0.71 };
      let topY = H * 0.16;
      if (portrait) {
        const tb = text.getBoundingClientRect().bottom;
        topY = Math.min(Math.max(H * 0.4, tb + 40), P0.y - 90);
      }
      const P1 = portrait ? { x: W * 0.12, y: topY - H * 0.02 } : { x: W * 0.13, y: topY };
      const P2 = portrait ? { x: W * 0.84, y: topY + H * 0.02 } : { x: W * 0.5, y: topY };
      pts = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, u = 1 - t;
        return { x: u * u * P0.x + 2 * u * t * P1.x + t * t * P2.x, y: u * u * P0.y + 2 * u * t * P1.y + t * t * P2.y };
      });
      const d = `M${P0.x} ${P0.y} Q${P1.x} ${P1.y} ${P2.x} ${P2.y}`;
      track.setAttribute('d', d); trail.setAttribute('d', d);
      const len = trail.getTotalLength();
      trail.style.strokeDasharray = `${len}`;
      trail.dataset.len = String(len);
      hillB.setAttribute('d', `M0 ${H * hb} C${W * 0.18} ${H * (hb - 0.06)} ${W * 0.36} ${H * (hb - 0.07)} ${W * 0.52} ${H * (hb - 0.01)} C${W * 0.68} ${H * (hb + 0.04)} ${W * 0.82} ${H * (hb - 0.06)} ${W} ${H * (hb - 0.03)} V${H} H0Z`);
      hillF.setAttribute('d', `M0 ${H * hf} C${W * 0.2} ${H * (hf - 0.05)} ${W * 0.4} ${H * (hf - 0.02)} ${W * 0.6} ${H * (hf + 0.01)} C${W * 0.78} ${H * (hf + 0.03)} ${W * 0.9} ${H * (hf - 0.04)} ${W} ${H * (hf - 0.02)} V${H} H0Z`);
      root.style.setProperty('--hill', `${H * (1 - hf) + 6}px`);
      // 年份刻度：每年一个点，年份多就隔一年标一个字；终点那一年一闪一闪
      ticks.replaceChildren();
      const every = span > 11 ? 2 : 1;
      for (let k = 0; k <= span; k++) {
        const v = fwd ? k / Math.max(1, span) : 1 - k / Math.max(1, span);
        const ix = Math.round(v * N);
        const p = pts[ix], q = pts[Math.min(N, ix + 1)], o = pts[Math.max(0, ix - 1)];
        const nx = -(q.y - o.y), ny = q.x - o.x, nl = Math.hypot(nx, ny) || 1;
        const g = document.createElementNS(svgNS, 'g');
        g.setAttribute('class', k === span ? 'tick end' : 'tick');
        g.dataset.year = String(fwd ? from + k : from - k);
        const c = document.createElementNS(svgNS, 'circle');
        c.setAttribute('cx', String(p.x)); c.setAttribute('cy', String(p.y)); c.setAttribute('r', '5');
        g.append(c);
        if (k % every === 0 || k === span) {
          const tx = document.createElementNS(svgNS, 'text');
          tx.setAttribute('x', String(p.x - (nx / nl) * 26)); tx.setAttribute('y', String(p.y - (ny / nl) * 26 + 5));
          tx.setAttribute('text-anchor', 'middle');
          tx.textContent = g.dataset.year;
          g.append(tx);
        }
        ticks.append(g);
      }
      render();
    }

    let s = sStart, lastYear = from, frame = 0;
    let state: 'idle' | 'drag' | 'auto' | 'arrive' | 'closed' = 'idle';
    function render(v = s) {
      const p = pts[Math.round(v * N)];
      sun.style.transform = `translate(${p.x}px, ${p.y}px)`;
      const c = skyAt(v);
      root.style.setProperty('--sky-top', c.top);
      root.style.setProperty('--sky-low', c.low);
      hillB.style.fill = c.back; hillF.style.fill = c.front;
      root.dataset.tone = v > 0.5 ? 'light' : 'dark';
      root.style.setProperty('--v', v.toFixed(4));
      const len = Number(trail.dataset.len || 0);
      // 走过的那段轨迹亮起来（倒回去时亮的是太阳到终点这一段）
      trail.style.strokeDashoffset = fwd ? `${len * (1 - v)}` : `${-len * v}`;
      const prog = Math.abs(v - sStart);
      const [wa, wb] = root.classList.contains('portrait') ? [0.42, 0.8] : [0.2, 0.9];
      walker.style.transform = `translateX(${(fwd ? wa + prog * (wb - wa) : wb - prog * (wb - wa)) * W}px)${fwd ? '' : ' scaleX(-1)'}`;
      const y = yearAt(v);
      // 大年份跟着太阳连续滚（里程表），不整块跳
      odo.set(from + (to - from) * prog);
      if (y !== lastYear) {
        lastYear = y;
        audio.yearTick(prog);
        frame ^= 1; walker.src = asset(`assets/kanshan-walk-${frame + 1}.png`);
      }
      sun.setAttribute('aria-valuenow', String(y));
      ticks.querySelectorAll<SVGGElement>('.tick').forEach((g) => {
        const gy = Number(g.dataset.year);
        g.classList.toggle('past', fwd ? gy <= y : gy >= y);
      });
    }

    // 收尾只走一次：走到头 ok=true，换页面或被新的一段顶掉 ok=false
    let timers: number[] = [];
    function close(ok: boolean) {
      if (state === 'closed') return;
      state = 'closed';
      timers.forEach(clearTimeout); timers = [];
      removeEventListener('resize', layout);
      removeEventListener('keydown', onKey);
      removeEventListener('hashchange', onLeave);
      app?.removeAttribute('inert');
      document.documentElement.style.overflow = '';
      root.remove();
      if (current === close) current = null;
      done(ok);
    }
    current = close;
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    function arriveNow() {
      if (state === 'arrive' || state === 'closed') return;
      state = 'arrive';
      audio.arrive();
      s = sEnd; render();
      root.classList.add('arrive');
      hint.textContent = arrive;
      auto.remove();
      later(() => { root.classList.add('out'); later(() => close(true), 450); }, 900);
    }
    // 显示的年份到了终点就算到了，和进入下一章用同一个判断
    function setS(v: number) {
      s = Math.min(1, Math.max(0, v));
      render();
      if (yearAt(s) === to) arriveNow();
    }
    function autoRun() {
      if (state !== 'idle') return;
      state = 'auto'; root.classList.add('busy', 'touched');
      const s0 = s, dur = 600 + 1500 * Math.abs(sEnd - s0);
      const t0 = performance.now();
      const step = (t: number) => {
        if (state !== 'auto') return;
        const k = Math.min(1, (t - t0) / dur);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        s = s0 + (sEnd - s0) * e; render();
        if (k < 1) requestAnimationFrame(step); else { state = 'idle'; arriveNow(); }
      };
      requestAnimationFrame(step);
    }

    // 拖：记住按下时手指和太阳中心的距离，整条弧上找最近的点（弧线不自交，不会跳）
    let drag: { id: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
    function nearest(x: number, y: number) {
      let best = 0, bd = Infinity;
      for (let i = 0; i <= N; i++) {
        const d = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best / N;
    }
    sun.addEventListener('pointerdown', (e) => {
      if (state !== 'idle' || drag) return;
      e.preventDefault();
      try { sun.setPointerCapture(e.pointerId); } catch { /* 拿不到也能拖 */ }
      const p = pts[Math.round(s * N)];
      drag = { id: e.pointerId, dx: e.clientX - p.x, dy: e.clientY - p.y, x: e.clientX, y: e.clientY, moved: false };
      state = 'drag';
      root.classList.add('grabbing', 'touched');
      render();
    });
    sun.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId || state !== 'drag') return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      setS(nearest(e.clientX - drag.dx, e.clientY - drag.dy));
    });
    const release = (e: PointerEvent, tapAllowed: boolean) => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag;
      drag = null;
      root.classList.remove('grabbing');
      if (state !== 'drag') return;
      state = 'idle';
      if (d.moved && e.type === 'pointerup') setS(nearest(e.clientX - d.dx, e.clientY - d.dy));
      else if (!d.moved && tapAllowed) autoRun();
    };
    sun.addEventListener('pointerup', (e) => release(e, true));
    sun.addEventListener('pointercancel', (e) => release(e, false));
    sun.addEventListener('lostpointercapture', (e) => release(e, false));
    auto.addEventListener('click', () => autoRun());
    function onKey(e: KeyboardEvent) {
      if (state !== 'idle') return;
      if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(e.key)) root.classList.add('keys');
      const stepS = 1 / Math.max(1, span), dir = fwd ? 1 : -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); root.classList.add('touched'); setS(s + stepS * dir); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); root.classList.add('touched'); setS(s - stepS * dir); }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'End') { e.preventDefault(); autoRun(); }
    }
    function onLeave() { close(false); }
    addEventListener('resize', layout);
    addEventListener('keydown', onKey);
    addEventListener('hashchange', onLeave);
    layout();
    requestAnimationFrame(() => root.classList.add('in'));
    sun.focus({ preventScroll: true });

    // 一会儿没人碰：太阳顺着弧线往前探一小步再回来，告诉人往哪拖。只画，不改真正的进度
    const nudge = () => {
      if (state !== 'idle' || root.classList.contains('touched')) return;
      const peek = (sEnd - sStart) * 0.06, t0 = performance.now();
      const step = (t: number) => {
        if (state !== 'idle' || root.classList.contains('touched')) { if (state !== 'closed') render(); return; }
        const k = Math.min(1, (t - t0) / 900);
        render(s + peek * Math.sin(Math.PI * k));
        if (k < 1) requestAnimationFrame(step); else later(nudge, 2600);
      };
      requestAnimationFrame(step);
    };
    if (span === 0) arriveNow(); else later(nudge, 1800);
  });
}


/* ---------- 一镜到底 ---------- */
/** 镜头：x、y 是平移（画面宽高的百分比），s 是放大倍数 */
type Cam = { x: number; y: number; s: number };
/** 画里会动的东西：草地上的花粉和风、山坡上落叶、黄昏水面的碎光和归鸟、夜里的雨和灯 */
export type Fx = 'meadow' | 'noon' | 'dusk' | 'night';
/** mx / bx：竖屏 / 横屏时画面横向取哪一段（背景横向位置，百分比）；dark：这一章压深色、字用浅色 */
export type Shot = { img: string; from: Cam; to: Cam; mx?: number; bx?: number; dark?: boolean; fx?: Fx };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeIO = (t: number) => 0.5 - Math.cos(Math.PI * clamp01(t)) / 2;
const easeIO3 = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const camMix = (a: Cam, b: Cam, k: number): Cam => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s: a.s + (b.s - a.s) * k });
const portrait = () => innerHeight > innerWidth;

/** 慢慢滑到 el 的顶上（比浏览器自带的平滑滚动更慢、更匀），用户一动滚轮或手指就交还给用户 */
export function glide(el: HTMLElement, ms = 1400): Promise<void> {
  const y0 = scrollY;
  const y1 = Math.min(el.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight);
  if (reduced() || Math.abs(y1 - y0) < 4) { scrollTo(0, y1); return Promise.resolve(); }
  return new Promise((done) => {
    const t0 = performance.now();
    let stop = false;
    const quit = () => { stop = true; };
    const opts = { passive: true, once: true } as AddEventListenerOptions;
    addEventListener('wheel', quit, opts); addEventListener('touchstart', quit, opts); addEventListener('keydown', quit, opts);
    const end = () => { removeEventListener('wheel', quit); removeEventListener('touchstart', quit); removeEventListener('keydown', quit); done(); };
    const step = (now: number) => {
      const k = clamp01((now - t0) / ms);
      // 用户动了，或者已经离开这一页，就停下交还
      if (stop || !el.isConnected) { end(); return; }
      scrollTo(0, y0 + (y1 - y0) * easeIO3(k));
      if (k < 1) requestAnimationFrame(step);
      else end();
    };
    requestAnimationFrame(step);
  });
}

/**
 * 油画固定在屏幕后面，滚到哪一章，镜头就在那一章的画里慢慢推、慢慢移；
 * 两章交界处，前一幅往上滑着淡出，后一幅从下面滑上来接住，中间一层薄雾掠过接缝。
 * 同一幅画的相邻两章，镜头连着走，不换画。
 */
export function shotStage(flow: HTMLElement) {
  const light = h('div', { class: 'stage-scrim light' });
  const dark = h('div', { class: 'stage-scrim dark' });
  // 每幅画一层，画一直挂在自己那层上、不换：换图会让浏览器重新解码，屏幕先黑一下（或缺几块）再出来
  const drift = h('div', { class: 'stage-drift' });
  const cam = h('div', { class: 'stage-cam' }, drift);
  const pool = new Map<string, HTMLElement>();
  const ready = new Map<HTMLElement, Promise<void>>();
  const layerOf = (img: string) => {
    let l = pool.get(img);
    if (!l) {
      // decoding=sync：画到屏幕前一定先解码好，宁可晚一帧也不出黑块
      const im = h('img', { src: img, alt: '', decoding: 'sync', draggable: 'false' }) as HTMLImageElement;
      l = h('div', { class: 'stage-layer wait' }, im);
      // 画还没下载、解码好之前不露面（底下那幅一直留着）；好了再淡进来，不会先空一块
      const lay = l;
      ready.set(l, new Promise<void>((ok) => {
        // 去掉 wait 后图还要 0.6 秒淡进来，淡完才算好，期间底下那幅还垫着
        const go = () => { if (!im.naturalWidth) return; lay.classList.remove('wait'); setTimeout(() => { lay.dataset.ok = '1'; kick(); ok(); }, 650); };
        // 解码失败不当成好了：等它真正加载成功再露面，失败就一直用上一幅能看的
        if (im.decode) im.decode().then(go, () => im.addEventListener('load', () => im.decode().then(go, go), { once: true }));
        else im.addEventListener('load', go, { once: true });
      }));
      l.dataset.img = img; l.style.opacity = '0'; l.classList.add('off');
      drift.append(l); pool.set(img, l);
    }
    return l;
  };
  const isReady = (l: HTMLElement) => l.dataset.ok === '1';
  // 上一幅真正显示出来的画：新画还没好时，先由它垫在底下
  let lastGood: HTMLElement | null = null, under: HTMLElement | null = null, underUntil = 0;
  // 离开这一页时要一起收掉的定时器和挂在页面上的东西
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const extras = new Set<HTMLElement>();
  // 正在淡出的旧画 → 接替它的那幅：淡出期间跟着新画一起走镜头
  const fading = new Map<HTMLElement, string>();
  const mist = h('div', { class: 'stage-mist' });
  const rays = h('canvas', { class: 'fx-rays' }) as HTMLCanvasElement, gust = h('div', { class: 'fx-gust' });
  // 太阳在哪（屏幕坐标）：平地起高楼时跟着那团光走；平时为空，光从画右上方照进来
  const sunPt = { x: NaN, y: NaN };
  const cv = h('canvas', { class: 'fx-canvas' }) as HTMLCanvasElement;
  // 草叶和光点放在压暗层上面，深色页面里也看得清
  const root = h('div', { class: 'stage', 'aria-hidden': 'true' }, cam, rays, gust, mist, light, dark, cv, h('div', { class: 'stage-grain' }));
  flow.before(root);
  document.body.classList.add('shot');
  const list: { el: HTMLElement; shot: Shot }[] = [];
  const seenImg = new Set<string>();
  let raf = 0;

  let shown = new Set<HTMLElement>();
  let warmNb: string | null = null;
  // 平地起高楼期间要提前画好的那幅（2026 年的草地）
  const warmImg = new Set<string>();
  const put = (shot: Shot, c: Cam, o = 1, dy = 0) => {
    const layer = layerOf(shot.img);
    shown.add(layer);
    const bx = portrait() ? shot.mx : shot.bx;
    layer.style.setProperty('--bx', bx != null ? `${bx}%` : '');
    const lim = ((c.s - 1) / 2) * 100;
    const x = Math.max(-lim, Math.min(lim, c.x)), y = Math.max(-lim, Math.min(lim, c.y));
    layer.style.transform = `translate3d(${x}%, ${y + dy}%, 0) scale(${c.s})`;
    if (!fading.has(layer)) { layer.style.opacity = String(o); layer.style.zIndex = ''; }
    return layer;
  };
  const camAt = (k: number, p: number) => camMix(list[k].shot.from, list[k].shot.to, easeIO(p));
  const isDark = (k: number) => (list[k].el.classList.contains('dark') ? 1 : 0);
  // 每种动效此刻占多少（换画时两边各按进度分）
  const fxw: Record<Fx, number> = { meadow: 0, noon: 0, dusk: 0, night: 0 };
  const fxLayer: Partial<Record<Fx, HTMLElement>> = {};
  const setFx = (a: Shot, wa: number, layA: HTMLElement, b?: Shot, wb = 0, layB?: HTMLElement) => {
    (Object.keys(fxw) as Fx[]).forEach((f) => (fxw[f] = 0));
    if (a.fx) { fxw[a.fx] += wa; fxLayer[a.fx] = layA; }
    if (b?.fx && layB) { fxw[b.fx] += wb; if (b.fx !== a.fx || wb > wa) fxLayer[b.fx] = layB; }
    gust.style.opacity = String(Math.min(1, fxw.meadow));
  };

  function update() {
    raf = 0;
    if (!list.length) return;
    const vh = innerHeight, c = vh * 0.5, Z = vh * 0.5;
    const rs = list.map((l) => l.el.getBoundingClientRect());
    let i = rs.findIndex((r) => r.bottom > c);
    if (i < 0) i = rs.length - 1;
    const pOf = (k: number) => clamp01((c - rs[k].top) / Math.max(1, rs[k].height));
    let k = -1, d = 0;
    if (i > 0 && c - rs[i].top < Z) { k = i - 1; d = c - rs[i].top; }
    else if (i < rs.length - 1 && rs[i].bottom - c < Z) { k = i; d = c - rs[i].bottom; }
    let dk: number;
    shown = new Set();
    // 换画的交界处留一点余量：两幅画几乎全是一边（停在一章顶上、触控板轻轻一抖）时只放那一幅，
    // 不然每抖一下另一幅整屏大图就上台下台一次，显卡重画整屏，看起来就是闪
    let solo = i;
    if (k >= 0 && list[k].shot.img !== list[k + 1].shot.img) {
      const w0 = smooth((d + Z) / (2 * Z));
      if (w0 < 0.02) { solo = k; k = -1; } else if (w0 > 0.98) { solo = k + 1; k = -1; }
    }
    if (k < 0) {
      i = solo;
      const la = put(list[i].shot, camAt(i, pOf(i)));
      mist.style.opacity = '0';
      setFx(list[i].shot, 1, la);
      dk = isDark(i);
    } else {
      const w = smooth((d + Z) / (2 * Z));
      const A = list[k].shot, B = list[k + 1].shot;
      const ca = camAt(k, pOf(k)), cb = camAt(k + 1, pOf(k + 1));
      if (A.img === B.img) {
        const la = put(A, camMix(ca, cb, w));
        mist.style.opacity = '0';
        setFx(A, 1, la);
      } else {
        // 跟着往下滚：前一幅往上滑走、稍稍推近；后一幅从下面滑上来、从稍远处落定
        const la = put(A, { ...ca, s: ca.s * (1 + 0.08 * w) }, 1, -12 * w);
        const lb = put(B, { ...cb, s: cb.s * (1 + 0.06 * (1 - w)) }, smooth(w * 1.15 - 0.08), 14 * (1 - w));
        lb.style.zIndex = '1'; la.style.zIndex = '';
        setFx(A, 1 - w, la, B, w, lb);
        mist.style.opacity = String(Math.sin(Math.PI * w) * 0.45);
        mist.style.transform = `translate3d(0, ${(0.5 - w) * 70}%, 0)`;
      }
      dk = isDark(k) + (isDark(k + 1) - isDark(k)) * w;
    }
    light.style.opacity = String(1 - dk);
    dark.style.opacity = String(dk);
    // 同一时刻最多两幅画在台上：此刻要看的，加上快滚到的下一幅（几乎看不见，先让显卡画好）。
    // 其余的画不参与绘制（只在内存里留着解码好的图）：满屏大图层一多，显卡内存不够，就会一块块闪黑
    const cur = list[i].shot.img;
    const toNext = rs[i].bottom - c, toPrev = c - rs[i].top;
    // 预备的那幅要稳：两边都有不同的画时，已经预备着的那幅除非另一边明显更近才换；
    // 只有一边有时就一直留着它。来回换会让整屏大图层反复上台下台（display 切换），显卡重画，看起来就是闪
    const nextImg = list[i + 1]?.shot.img, prevImg = list[i - 1]?.shot.img;
    const okN = !!nextImg && nextImg !== cur && toNext < vh * 1.2, okP = !!prevImg && prevImg !== cur && toPrev < vh * 1.2;
    let pick: string | null = null;
    if (okN && okP) {
      if (warmNb === prevImg && toPrev < toNext + vh * 0.25) pick = prevImg!;
      else if (warmNb === nextImg && toNext < toPrev + vh * 0.25) pick = nextImg!;
      else pick = toNext <= toPrev ? nextImg! : prevImg!;
    } else pick = okN ? nextImg! : okP ? prevImg! : null;
    warmNb = pick;
    const warm = new Set<string>(warmImg);
    if (pick) warm.add(pick);
    warm.forEach((img) => layerOf(img));
    fading.forEach((img, l) => {
      const t = pool.get(img);
      if (t) { l.style.transform = t.style.transform; l.style.setProperty('--bx', t.style.getPropertyValue('--bx')); }
    });
    const good = [...shown].find((l) => isReady(l) && +l.style.opacity > 0.5);
    // 刚换下来的那幅在底下再垫 0.5 秒：跳章时新画第一次上屏，显卡还没画完的那几帧露出的是它，不是黑底
    const now = performance.now();
    if (good && good !== lastGood) { if (lastGood) { under = lastGood; underUntil = now + 500; later(kick, 520); } lastGood = good; }
    if (under && (now > underUntil || shown.has(under))) under = null;
    const keep = !good && lastGood && !shown.has(lastGood) ? lastGood : under;
    pool.forEach((l, img) => {
      const on = shown.has(l) || fading.has(l) || l === keep || warm.has(img);
      l.classList.toggle('off', !on);
      if (shown.has(l) || fading.has(l)) return;
      if (l === keep) { l.style.opacity = '1'; l.style.zIndex = '-1'; return; }
      l.style.opacity = warm.has(img) ? '0.001' : '0';
      l.style.zIndex = '';
    });
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(update); };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
  const ro = new ResizeObserver(kick);
  ro.observe(flow);
  const fine = matchMedia('(any-pointer: fine)').matches && !reduced();
  const move = (e: PointerEvent) => {
    // 只改镜头这一层的变量：改在整台上会让所有子层（含整屏纹理）跟着重画，鼠标一动整屏闪
    cam.style.setProperty('--px', `${(e.clientX / innerWidth - 0.5) * -18}px`);
    cam.style.setProperty('--py', `${(e.clientY / innerHeight - 0.5) * -12}px`);
  };
  if (fine) addEventListener('pointermove', move, { passive: true });
  const stopFx = reduced() ? () => {} : fxLoop(cv, rays, sunPt, fxw, (f) => fxLayer[f]);
  const load = (u: string) => {
    if (seenImg.has(u)) return;
    seenImg.add(u);
    const im = new Image(); im.src = u; im.decode?.().catch(() => {});
    held.push(im);
  };
  const held: HTMLImageElement[] = [];

  return {
    add(el: HTMLElement, shot: Shot) {
      load(shot.img);
      if (shot.dark) el.classList.add('dark');
      list.push({ el, shot });
      kick();
    },
    preload(imgs: string[]) { imgs.forEach(load); },
    /** 画里某一点（按原图像素）此刻在屏幕上的位置；这幅画不在台上时返回 null */
    point(img: string, ix: number, iy: number, iw = 1672, ih = 941) {
      update();
      const layer = pool.get(img);
      if (!layer || !shown.has(layer)) return null;
      const r = layer.getBoundingClientRect();
      const k = Math.max(r.width / iw, r.height / ih);
      const px = posX(layer);
      return { x: r.left + (r.width - iw * k) * px + ix * k, y: r.top + (r.height - ih * k) * 0.5 + iy * k };
    },
    /**
     * 平地起高楼：草地和信箱一动不动，远处那片山（region，原图像素）从下往上长成 next 里的城；
     * 天上日月轮转 N 圈，年份从 from 走到 to。走完这幅画就换成 next。
     */
    timelapse(o: { img: string; next: string; region: { x: number; y: number; w: number; h: number }; box: Pt; from: number; to: number; ms?: number; iw?: number; ih?: number }): Promise<void> {
      const iw = o.iw ?? 1672, ih = o.ih ?? 941;
      const swap = () => { list.forEach((l) => { if (l.shot.img === o.img) l.shot = { ...l.shot, img: o.next }; }); update(); };
      if (reduced()) { swap(); return Promise.resolve(); }
      update();
      const layer = layerOf(o.img);
      warmImg.add(o.next); update();
      const R = o.region;
      // 城从下往上显出来：一扇“窗”往上升、窗里的城反向等量下移，城本身不动；全是平移，不用每帧重画
      const cityImg = h('div', { class: 'tl-img' });
      cityImg.style.backgroundImage = `url("${o.next}")`;
      const win = h('div', { class: 'tl-win' }, cityImg);
      const city = h('div', { class: 'tl-city' }, win);
      let ch = 0;
      const glow = h('div', { class: 'tl-glow' });
      let size = '';
      const place = () => {
        const W = layer.offsetWidth, H = layer.offsetHeight;
        if (size === `${W}x${H}/${posX(layer)}`) return;
        size = `${W}x${H}/${posX(layer)}`;
        const k = Math.max(W / iw, H / ih);
        const ox = (W - iw * k) * posX(layer), oy = (H - ih * k) * 0.5;
        Object.assign(city.style, { left: `${ox + R.x * k}px`, top: `${oy + R.y * k}px`, width: `${R.w * k}px`, height: `${R.h * k}px` });
        Object.assign(cityImg.style, { backgroundSize: `${iw * k}px ${ih * k}px`, backgroundPosition: `${-R.x * k}px ${-R.y * k}px` });
        ch = R.h * k;
        glow.style.left = `${ox + o.box.x * k}px`; glow.style.top = `${oy + o.box.y * k}px`;
      };
      place();
      layer.append(city, glow);
      // 太阳只慢慢走一段弧；地上云影飞快掠过，年份一直往前跳，是延时摄影的感觉
      const warm = h('div', { class: 'tl-warm' }), shade = h('div', { class: 'tl-shade' });
      const sun = h('div', { class: 'tl-sun' }, h('i'));
      const sky = h('div', { class: 'tl-sky' }, shade, warm, sun);
      cam.after(sky);
      const odo = odometer(o.from);
      const yr = odo.el;
      const cap = h('span', {}, '你的信在信箱里，等着');
      const label = h('div', { class: 'tl-year', 'aria-live': 'polite' }, cap, h('div', {}, yr, h('i', {}, '年')));
      document.body.append(label); extras.add(label);
      root.classList.add('tl');
      const ms = o.ms ?? 7600;
      return new Promise((done) => {
        const t0 = performance.now();
        let last = o.from;
        const step = (now: number) => {
          if (!root.isConnected) { label.remove(); sunPt.x = sunPt.y = NaN; return done(); }
          place();
          const u = clamp01((now - t0) / ms);
          const a = easeIO(u);
          // 太阳只在画里那片天上走（远山上方、两边树冠之间），光才能从树缝里透下来
          const sp = imgPos(layer, 0.5 + 0.27 * a, 0.075 - 0.045 * Math.sin(Math.PI * a));
          const sx = sp.x, sy = sp.y;
          sun.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
          sunPt.x = sx; sunPt.y = sy;
          sun.style.opacity = String(smooth(u / 0.12) * (1 - 0.35 * smooth((u - 0.9) / 0.1)));
          warm.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
          const T = ch * (1 - 1.2 * smooth((u - 0.1) / 0.72));
          win.style.transform = `translate3d(0, ${T}px, 0)`; cityImg.style.transform = `translate3d(0, ${-T}px, 0)`;
          glow.style.opacity = String(0.55 + 0.25 * Math.sin(now / 300));
          // 年份像里程表一样往上滚：个位一直转，进位时十位跟着滚一格；比太阳先到
          const v = o.from + (o.to - o.from) * smooth((u - 0.03) / 0.62);
          odo.set(v);
          const y = Math.floor(v + 0.001);
          if (y !== last) { last = y; audio.yearTick(u); }
          if (u < 1) { requestAnimationFrame(step); return; }
          // 到了：整幅画淡成今天，压暗层慢慢回来；不停在这里干等，下一章接着就往下滑
          audio.arrive();
          cap.textContent = `${o.to - o.from} 年过去了`;
          sunPt.x = sunPt.y = NaN;
          label.classList.add('done');
          sky.classList.add('out');
          root.classList.remove('tl'); root.classList.add('tl-out');
          // 新画先在底下就位（镜头和旧画一模一样），旧画连同长出来的城一起慢慢淡掉；镜头不换、不跳
          fading.set(layer, o.next); layer.style.zIndex = '2';
          warmImg.delete(o.next);
          swap();
          // 新画解码好了才开始淡（早在开头就挂上了，平常不用等）
          ready.get(layerOf(o.next))!.then(() => {
            if (!root.isConnected) return;
            layer.style.transition = 'opacity .85s ease';
            requestAnimationFrame(() => { layer.style.opacity = '0'; });
            later(() => { fading.delete(layer); layer.style.transition = ''; city.remove(); glow.remove(); update(); }, 950);
          });
          later(() => { sky.remove(); root.classList.remove('tl-out'); }, 1900);
          later(() => { label.classList.add('out'); later(() => { label.remove(); extras.delete(label); }, 800); }, 700);
          later(done, 450);
        };
        requestAnimationFrame(step);
      });
    },
    destroy() {
      stopFx();
      cancelAnimationFrame(raf);
      timers.forEach((t) => clearTimeout(t)); timers.clear();
      extras.forEach((e) => e.remove()); extras.clear();
      sunPt.x = sunPt.y = NaN;
      removeEventListener('scroll', kick);
      removeEventListener('resize', kick);
      removeEventListener('pointermove', move);
      ro.disconnect();
      root.remove();
      document.body.classList.remove('shot');
    },
  };
}

/* ---------- 画里会动的东西 ---------- */
// 一颗发光的小点，先画好一张，之后按大小贴
function dotSprite(rgb: string) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.25, `rgba(${rgb},.8)`); r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return c;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** 画在这一层里横向取哪儿（0 最左、1 最右），和 CSS 里 object-position 的 --bx 一致 */
function posX(layer: HTMLElement) {
  const v = parseFloat(layer.style.getPropertyValue('--bx'));
  return isNaN(v) ? (portrait() ? 0.68 : 0.5) : v / 100;
}
/** 画里某处（按画面宽高的比例）此刻在屏幕上的位置 */
function imgPos(layer: HTMLElement | undefined, fx: number, fy: number, iw = 1672, ih = 941) {
  if (!layer) return { x: innerWidth * fx, y: innerHeight * fy };
  const r = layer.getBoundingClientRect();
  const k = Math.max(r.width / iw, r.height / ih);
  const px = posX(layer);
  return { x: r.left + (r.width - iw * k) * px + fx * iw * k, y: r.top + (r.height - ih * k) * 0.5 + fy * ih * k, k };
}
/**
 * 穿过树叶的光束：把画里亮的地方（天空、树缝）挑出来，再以太阳为中心往外拉长叠加，
 * 光就只从树叶缝里透出来、跟着画走。做法同游戏里的“体积光 / god rays”径向模糊。
 */
function godRays(out: HTMLCanvasElement) {
  const S = matchMedia('(pointer: coarse)').matches ? 5 : 4;
  const o = out.getContext('2d')!;
  const bp = document.createElement('canvas'), b = bp.getContext('2d')!;
  const tmp = document.createElement('canvas'), m = tmp.getContext('2d')!;
  const cache = new Map<string, HTMLCanvasElement | null>();
  const ok = 'filter' in b;
  const passOf = (url: string) => {
    if (cache.has(url)) return cache.get(url)!;
    cache.set(url, null);
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = 480; c.height = Math.round((480 * im.height) / im.width);
      const x = c.getContext('2d')!;
      // 只留下最亮的那些地方（约亮度七成以上），再染成暖金色
      x.filter = 'grayscale(1) brightness(.8) contrast(7)'; x.drawImage(im, 0, 0, c.width, c.height); x.filter = 'none';
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ffd89a'; x.fillRect(0, 0, c.width, c.height);
      cache.set(url, c);
    };
    im.src = url;
    return null;
  };
  const blur = (dst: CanvasRenderingContext2D, src: HTMLCanvasElement, sx: number, sy: number, n: number, step: number, a0: number, decay: number) => {
    dst.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const s = 1 + i * step;
      dst.globalAlpha = a0 * decay ** i;
      dst.drawImage(src, sx * (1 - s), sy * (1 - s), src.width * s, src.height * s);
    }
    dst.globalAlpha = 1; dst.globalCompositeOperation = 'source-over';
  };
  return (layer: HTMLElement | undefined, lx: number, ly: number, power: number) => {
    if (!ok || !layer || power < 0.01 || !layer.dataset.img || layer.style.opacity === '0') { out.style.opacity = '0'; return; }
    const src = passOf(layer.dataset.img);
    if (!src) { out.style.opacity = '0'; return; }
    const bw = Math.ceil(innerWidth / S), bh = Math.ceil(innerHeight / S);
    if (bp.width !== bw || bp.height !== bh) { bp.width = tmp.width = out.width = bw; bp.height = tmp.height = out.height = bh; }
    const r = layer.getBoundingClientRect();
    const k = Math.max(r.width / 1672, r.height / 941);
    const px = posX(layer);
    b.clearRect(0, 0, bw, bh);
    b.drawImage(src, (r.left + (r.width - 1672 * k) * px) / S, (r.top + (r.height - 941 * k) * 0.5) / S, (1672 * k) / S, (941 * k) / S);
    // 地上被照亮的小路不算光源，只要上半截的天和树缝
    b.globalCompositeOperation = 'destination-in';
    const fade = b.createLinearGradient(0, 0, 0, bh); fade.addColorStop(0, '#000'); fade.addColorStop(0.3, '#000'); fade.addColorStop(0.58, 'rgba(0,0,0,0)');
    b.fillStyle = fade; b.fillRect(0, 0, bw, bh);
    // 只有太阳附近的亮处才算光源，离太阳远的亮块不再各自拖出一道光
    const sx = lx / S, sy = ly / S;
    const near = b.createRadialGradient(sx, sy, 0, sx, sy, bw * 0.36);
    near.addColorStop(0, '#000'); near.addColorStop(0.35, '#000'); near.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = near; b.fillRect(0, 0, bw, bh);
    b.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, bw, bh); blur(m, bp, sx, sy, 16, 0.028, 0.2, 0.92);
    o.clearRect(0, 0, bw, bh); blur(o, tmp, sx, sy, 8, 0.14, 0.34, 0.84);
    out.style.opacity = String(Math.min(1, power));
  };
}

function fxLoop(cv: HTMLCanvasElement, raysCv: HTMLCanvasElement, light: { x: number; y: number }, w: Record<Fx, number>, layerOf: (f: Fx) => HTMLElement | undefined) {
  const rays = godRays(raysCv);
  const src = { x: NaN, y: NaN, p: 0, img: '' };
  const g = cv.getContext('2d')!;
  let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now();
  const gold = dotSprite('255,226,150'), warm = dotSprite('255,214,150'), cool = dotSprite('220,232,255');
  type P = { x: number; y: number; vx: number; vy: number; r: number; ph: number; f: number; a?: number };
  let pollen: P[] = [], leaves: P[] = [], glints: P[] = [], rain: P[] = [], birds: P[] = [], flies: P[] = [];
  // 跟着鼠标的：草叶被风压弯、划过撒下的光点、点一下溅开的东西、水面的涟漪
  type B = { x: number; y: number; h: number; ang: number; hue: string; ph: number; th: number; bend: number; v: number };
  type M = { x: number; y: number; vx: number; vy: number; life: number; r: number; img: HTMLCanvasElement; g: number; leaf?: string; a?: number };
  let blades: B[] = [], motes: M[] = [];
  const rings: { x: number; y: number; t: number }[] = [];
  const wake: { x: number; y: number; s: number }[] = [];
  const ptr = { x: -999, y: -999, px: -999, py: -999, dx: 0, hot: 0, on: false, cut: 0 };
  const HUES = ['206,222,128', '240,226,146', '255,226,140', '178,206,104'];
  const top = () => (Object.keys(w) as Fx[]).reduce((a, b) => (w[b] > w[a] ? b : a), 'meadow' as Fx);
  const seed = () => {
    const m = Math.max(0.45, Math.min(1, (W * H) / (1440 * 900)));
    pollen = Array.from({ length: Math.round(54 * m) }, () => ({ x: rnd(0, W), y: rnd(H * 0.15, H), vx: rnd(6, 22), vy: rnd(-14, -3), r: rnd(1.4, 3.6), ph: rnd(0, 6.3), f: rnd(0.6, 1.8) }));
    leaves = Array.from({ length: Math.round(12 * m) }, () => ({ x: rnd(0, W), y: rnd(-H, H), vx: rnd(-26, -10), vy: rnd(24, 48), r: rnd(5, 9), ph: rnd(0, 6.3), f: rnd(1.2, 2.6), a: rnd(0, 6.3) }));
    glints = Array.from({ length: Math.round(46 * m) }, () => ({ x: rnd(0.3, 0.92), y: rnd(0.56, 0.99), vx: 0, vy: 0, r: rnd(4, 13), ph: rnd(0, 6.3), f: rnd(2, 5) }));
    rain = Array.from({ length: Math.round(110 * m) }, () => ({ x: rnd(0, W), y: rnd(0, H), vx: -60, vy: rnd(620, 900), r: rnd(12, 26), ph: 0, f: 0, a: rnd(0.12, 0.32) }));
    birds = Array.from({ length: 4 }, (_, i) => ({ x: W * (0.2 + i * 0.3), y: H * rnd(0.12, 0.3), vx: rnd(-34, -22), vy: rnd(-3, 3), r: rnd(6, 10), ph: rnd(0, 6.3), f: rnd(5, 7) }));
    flies = Array.from({ length: Math.round(16 * m) }, () => ({ x: rnd(0.45, 0.98), y: rnd(0.55, 0.95), vx: 0, vy: 0, r: rnd(2, 3.4), ph: rnd(0, 6.3), f: rnd(0.4, 0.9) }));
    blades = Array.from({ length: Math.min(610, Math.round(W * 0.48)) }, (_, i) => {
      const d = Math.random();
      return { x: Math.random() * W, y: H * (0.49 + d * 0.54), h: (15 + 76 * d) * rnd(0.57, 1.19), ang: rnd(6, 47), hue: HUES[i % 4], ph: rnd(0, 6), th: 0.8 + 2.4 * d, bend: 0, v: 0 };
    });
  };
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  };
  const wrap = (p: P, pad = 20) => {
    if (p.x > W + pad) p.x = -pad; if (p.x < -pad) p.x = W + pad;
    if (p.y < -pad) p.y = H + pad; if (p.y > H + pad) p.y = -pad;
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    g.clearRect(0, 0, W, H);
    // 光束：平地起高楼时从那团太阳光里射出；平时从画的右上方斜照下来，随树叶轻轻晃
    {
      const L = layerOf('meadow');
      const lit = !isNaN(light.x);
      const q = lit ? light : imgPos(L, 0.8 + Math.sin(t * 0.25) * 0.015, -0.05);
      const qp = lit ? 0.95 : w.meadow * (0.62 + 0.08 * Math.sin(t * 0.7));
      // 光源换位置（太阳出来、落下、换章）时慢慢挪过去，光束不会一下子跳到别处
      if (isNaN(src.x)) { src.x = q.x; src.y = q.y; src.p = qp; }
      // 换了一幅画（亮处不一样），光束从无慢慢长出来，不会一下子亮一大片
      const img = L?.dataset.img || '';
      if (img !== src.img) { src.img = img; src.p = 0; }
      const e = 1 - Math.exp(-dt * 2.6);
      src.x += (q.x - src.x) * e; src.y += (q.y - src.y) * e; src.p += (qp - src.p) * Math.min(1, qp > src.p ? e * 0.5 : e * 1.6);
      rays(L, src.x, src.y, src.p);
    }
    // 草地：金色的花粉顺着风慢慢飘、一闪一闪
    if (w.meadow > 0.01 || w.noon > 0.01) {
      const a0 = w.meadow + w.noon * 0.45;
      const n = w.meadow > 0.01 ? pollen.length : Math.round(pollen.length * 0.4);
      for (let i = 0; i < n; i++) {
        const p = pollen[i];
        p.x += (p.vx + Math.sin(t * 0.7 + p.ph) * 10) * dt; p.y += (p.vy + Math.cos(t * p.f + p.ph) * 8) * dt; wrap(p);
        g.globalAlpha = a0 * (0.25 + 0.75 * Math.abs(Math.sin(t * p.f + p.ph)));
        const s = p.r * 4; g.drawImage(gold, p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    // 山坡：大树上的叶子一片片打着旋落下来
    if (w.noon > 0.01) {
      for (const p of leaves) {
        p.x += (p.vx + Math.sin(t * p.f + p.ph) * 30) * dt; p.y += p.vy * dt; p.a! += dt * p.f;
        if (p.y > H + 20) { p.y = rnd(-60, -10); p.x = rnd(W * 0.4, W * 1.05); }
        wrap(p, 30);
        g.globalAlpha = w.noon * 0.85;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a!); g.scale(1, 0.45 + 0.4 * Math.sin(t * p.f * 2 + p.ph));
        g.fillStyle = p.ph > 3 ? '#b9cf62' : '#e2c45c';
        g.beginPath(); g.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
    }
    // 黄昏：太阳底下的水面碎光，远处几只归鸟
    if (w.dusk > 0.01) {
      const L = layerOf('dusk');
      const sun = imgPos(L, 0.73, 0.43);
      const sk = (sun as { k?: number }).k || 1;
      const pulse = 0.75 + 0.25 * Math.sin(t * 1.3);
      g.globalAlpha = w.dusk * 0.55 * pulse;
      const sr = 260 * sk; g.drawImage(warm, sun.x - sr / 2, sun.y - sr / 2, sr, sr);
      for (const p of glints) {
        const q = imgPos(L, p.x + Math.sin(t * 0.3 + p.ph) * 0.004, p.y);
        const near = 1 - Math.min(1, Math.abs(p.x - 0.73) * 3.2);
        const a = Math.max(0, Math.sin(t * p.f + p.ph)) ** 3 * (0.35 + 0.65 * near);
        if (a < 0.02) continue;
        g.globalAlpha = w.dusk * a;
        g.fillStyle = '#ffe2b0';
        g.beginPath(); g.ellipse(q.x, q.y, p.r * sk, 1.3, 0, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(70,34,46,.75)'; g.lineWidth = 1.6; g.lineCap = 'round';
      for (const p of birds) {
        p.x += p.vx * dt; p.y += (p.vy + Math.sin(t * 0.8 + p.ph) * 6) * dt;
        if (p.x < -40) { p.x = W + rnd(40, 300); p.y = H * rnd(0.1, 0.32); }
        const fl = Math.sin(t * p.f + p.ph) * p.r * 0.7;
        g.globalAlpha = w.dusk * 0.8;
        g.beginPath(); g.moveTo(p.x - p.r, p.y - fl); g.quadraticCurveTo(p.x - p.r * 0.4, p.y - fl * 0.2, p.x, p.y); g.quadraticCurveTo(p.x + p.r * 0.4, p.y - fl * 0.2, p.x + p.r, p.y - fl); g.stroke();
      }
    }
    // 夜里：细雨斜斜落下，灯笼和窗里的光轻轻晃，花边几只萤火虫
    if (w.night > 0.01) {
      const L = layerOf('night');
      g.lineWidth = 1; g.lineCap = 'round';
      for (const p of rain) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > H + 30) { p.y = rnd(-80, -10); p.x = rnd(0, W + 60); }
        g.globalAlpha = w.night * p.a!;
        g.strokeStyle = '#d6e2ff';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.vx * 0.03, p.y + p.r); g.stroke();
      }
      const flick = 0.82 + 0.1 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1 + 1);
      for (const [fx, fy, r0] of [[0.92, 0.36, 150], [0.75, 0.6, 320], [0.6, 0.56, 200]] as const) {
        const q = imgPos(L, fx, fy); const r = r0 * ((q as { k?: number }).k || 1);
        g.globalAlpha = w.night * 0.42 * flick;
        g.drawImage(warm, q.x - r / 2, q.y - r / 2, r, r);
      }
      for (const p of flies) {
        const q = imgPos(L, p.x + Math.sin(t * p.f + p.ph) * 0.02, p.y + Math.cos(t * p.f * 0.8 + p.ph) * 0.02);
        // 鼠标靠近时，萤火虫往鼠标那边偏一点、亮一点
        const near = ptr.px > -900 ? Math.max(0, 1 - Math.hypot(q.x - ptr.x, q.y - ptr.y) / 260) : 0;
        q.x += (ptr.x - q.x) * near * 0.35; q.y += (ptr.y - q.y) * near * 0.35;
        g.globalAlpha = w.night * Math.min(1, Math.max(0, Math.sin(t * p.f * 2 + p.ph)) ** 2 + near * 0.6);
        const s = p.r * 5; g.drawImage(p.ph > 3 ? warm : cool, q.x - s / 2, q.y - s / 2, s, s);
      }
    }
    // 草地：鼠标划过的地方起风。风走过的一路草都被压弯，留下一道慢慢立回去的痕迹；
    // 每片草叶像弹簧，立回去时轻轻晃几下。叶片根粗梢细，根部深绿、梢头迎光发亮，叶脊有一道细高光
    ptr.hot += ((ptr.on && w.meadow > 0.3 ? 1 : 0) - ptr.hot) * 0.17;
    for (let i = wake.length - 1; i >= 0; i--) { wake[i].s *= 0.955; if (wake[i].s < 0.04) wake.splice(i, 1); }
    if (w.meadow > 0.01) {
      if (ptr.hot > 0.015) {
        const glow = 460;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.55 * ptr.hot * w.meadow;
        g.drawImage(warm, ptr.x - glow / 2, ptr.y - glow * 0.32, glow, glow * 0.64);
        g.globalCompositeOperation = 'source-over';
      }
      g.lineCap = 'round';
      for (const b of blades) {
        let target = 0;
        for (const q of wake) {
          const dx = b.x - q.x, dy = (b.y - b.h * 0.48 - q.y) * 1.24;
          if (dx > 230 || dx < -230 || dy > 230 || dy < -230) continue;
          const f = Math.max(0, 1 - Math.hypot(dx, dy) / 230) ** 1.3 * q.s;
          if (f > target) target = f;
        }
        b.v += (target - b.bend) * 0.16; b.v *= 0.8; b.bend += b.v;
        const push = Math.min(1.2, Math.abs(b.bend)) * w.meadow;
        if (push < 0.02) continue;
        const wave = Math.sin(now / 200 + b.ph) * 8;
        const curl = b.ang * 0.6 + (ptr.dx * 2.6 + 26 + wave) * b.bend;
        const tx = b.x + curl, ty = b.y - b.h + push * (12 + wave * 0.3);
        const cx = b.x + curl * 0.22, cy = ty + b.h * 0.4, hw = b.th * 1.5;
        const al = Math.min(1, push * 1.8);
        const grad = g.createLinearGradient(b.x, b.y, tx, ty);
        grad.addColorStop(0, `rgba(58,92,36,0)`);
        grad.addColorStop(0.22, `rgba(86,124,48,${al * 0.85})`);
        grad.addColorStop(0.62, `rgba(${b.hue},${al})`);
        grad.addColorStop(1, `rgba(255,250,214,${al})`);
        g.globalAlpha = 1;
        g.fillStyle = grad;
        g.beginPath(); g.moveTo(b.x - hw, b.y);
        g.quadraticCurveTo(cx - hw * 0.5, cy, tx, ty);
        g.quadraticCurveTo(cx + hw * 0.5, cy, b.x + hw, b.y);
        g.closePath(); g.fill();
        // 叶脊上一道细细的高光，只亮在上半截
        if (b.th > 1.2) {
          g.globalAlpha = al * 0.9;
          g.strokeStyle = 'rgba(255,252,226,.9)'; g.lineWidth = Math.max(0.6, b.th * 0.32);
          const mx = (cx + tx) / 2 - hw * 0.15, my = (cy + ty) / 2;
          g.beginPath(); g.moveTo(mx, my); g.quadraticCurveTo((mx + tx) / 2 - hw * 0.1, (my + ty) / 2, tx, ty); g.stroke();
        }
        if (push > 0.3 && b.th > 1.6) {
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = Math.min(1, (push - 0.3) * 1.1);
          const s2 = 10 + b.th * 3; g.drawImage(gold, tx - s2 / 2, ty - s2 / 2, s2, s2);
          g.globalCompositeOperation = 'source-over';
        }
      }
    }
    // 点一下：水面一圈圈荡开
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.t += dt;
      if (r.t > 1.6) { rings.splice(i, 1); continue; }
      for (const lag of [0, 0.35]) {
        const k = (r.t - lag) / 1.2; if (k <= 0 || k > 1) continue;
        g.globalAlpha = (1 - k) * 0.7;
        g.strokeStyle = '#ffe3b8'; g.lineWidth = 1.4;
        g.beginPath(); g.ellipse(r.x, r.y, 12 + k * 90, (12 + k * 90) * 0.28, 0, 0, Math.PI * 2); g.stroke();
      }
    }
    // 划过和点一下撒出的光点、叶子
    for (const p of motes) {
      p.life -= dt; if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.985;
      g.globalAlpha = Math.min(0.95, p.life * 1.8);
      if (p.leaf) {
        p.a! += dt * 4;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a!); g.scale(1, 0.5 + 0.4 * Math.sin(p.a! * 2));
        g.fillStyle = p.leaf; g.beginPath(); g.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      } else { const s = p.r * 4; g.drawImage(p.img, p.x - s / 2, p.y - s / 2, s, s); }
    }
    motes = motes.filter((p) => p.life > 0);
    g.globalAlpha = 1;
  };
  const emit = (x: number, y: number, n: number, burst: boolean, kind: Fx) => {
    for (let i = 0; i < n; i++) {
      const a = burst ? Math.random() * Math.PI * 2 : -Math.random() * 2.8;
      const sp = burst ? 45 + Math.random() * 165 : 18 + Math.random() * 67;
      const m: M = { x, y, vx: Math.cos(a) * sp + (burst ? 0 : 16), vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.6, r: 0.8 + Math.random() * 2.2, img: gold, g: 28 };
      if (kind === 'noon' && burst && i % 3 === 0) { m.leaf = i % 2 ? '#b9cf62' : '#e2c45c'; m.r = rnd(5, 8); m.a = rnd(0, 6); m.g = 60; m.life += 0.6; }
      if (kind === 'dusk') m.img = warm;
      if (kind === 'night') { m.img = i % 2 ? warm : cool; m.g = -6; m.life += 0.5; m.r += 0.6; }
      motes.push(m);
    }
    motes = motes.slice(-180);
  };
  const busy = (e: Event) => !!(e.target as Element | null)?.closest?.('.paper, .btn, button, a, .card, .tcard, .mcard, .seal, .topbar, input, .tu');
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const dx = ptr.px < -900 ? 0 : e.clientX - ptr.px, dy = ptr.py < -900 ? 0 : e.clientY - ptr.py;
    ptr.px = ptr.x = e.clientX; ptr.py = ptr.y = e.clientY;
    ptr.dx += (Math.max(-13, Math.min(13, dx)) - ptr.dx) * 0.23;
    ptr.on = ptr.y > H * 0.37 && !busy(e) && !document.querySelector('.tu');
    if (ptr.on && w.meadow > 0.3) {
      const l = wake[wake.length - 1];
      if (!l || Math.hypot(l.x - ptr.x, l.y - ptr.y) > 14) { wake.push({ x: ptr.x, y: ptr.y, s: 1 }); if (wake.length > 26) wake.shift(); }
      else { l.s = 1; }
    }
    const now = performance.now(), k = top();
    if (now - ptr.cut > 36 && Math.hypot(dx, dy) > 4 && !busy(e) && w[k] > 0.3 && !document.querySelector('.tu')) {
      if (k === 'meadow' ? ptr.on : true) emit(ptr.x, ptr.y, k === 'meadow' ? 3 : 1, false, k);
      ptr.cut = now;
    }
  };
  const onLeave = () => { ptr.on = false; ptr.px = ptr.py = -999; };
  const onDown = (e: PointerEvent) => {
    if (document.querySelector('.tu')) return;
    const k = top(); if (w[k] < 0.3) return;
    emit(e.clientX, e.clientY, k === 'night' ? 16 : 26, true, k);
    if (k === 'dusk' && e.clientY > H * 0.5) { rings.push({ x: e.clientX, y: e.clientY, t: 0 }); audio.ripple(); }
    else if (!busy(e)) audio.sparkle(k === 'night');
  };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  size();
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', vis);
  vis();
  return () => {
    cancelAnimationFrame(raf); removeEventListener('resize', size); document.removeEventListener('visibilitychange', vis);
    removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onDown); document.removeEventListener('pointerleave', onLeave);
  };
}

/**
 * 投信：一道光从 from 飞进 box（画里的信箱），信箱一亮；有 back 时再飞出一封回信落到 back。
 * reply=true 只放后半段：信箱一亮，回信飞出来。路上撒一串金色的光点。动画放在最上层，不挡点击。
 */
type Pt = { x: number; y: number };
export function deliver(from: Pt, box: Pt, back: Pt | null, reply = false): Promise<void> {
  if (reduced()) return Promise.resolve();
  const W = innerWidth, H = innerHeight;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'post-trail'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const out = document.createElementNS(NS, 'path'); out.setAttribute('class', 'out');
  const ret = document.createElementNS(NS, 'path'); ret.setAttribute('class', 'ret');
  const midX = (from.x + box.x) / 2;
  const lift = Math.min(from.y, box.y) - Math.max(90, H * 0.18);
  out.setAttribute('d', `M${from.x} ${from.y} C${from.x + (midX - from.x) * 0.2} ${lift} ${box.x - (box.x - midX) * 0.6} ${lift} ${box.x} ${box.y}`);
  const bk = back || box;
  ret.setAttribute('d', `M${box.x} ${box.y} C${box.x - 20} ${box.y + H * 0.12} ${bk.x + (box.x - bk.x) * 0.35} ${bk.y - H * 0.1} ${bk.x} ${bk.y}`);
  svg.append(out, ret);
  // 飞的是一团光：亮的芯、拖着一条朝后的光尾，跟着路的方向转
  const courier = h('div', { class: 'post-comet' }, h('i', { class: 'tail' }), h('i', { class: 'core' }));
  const flare = h('div', { class: 'post-flare' });
  flare.style.left = `${box.x}px`; flare.style.top = `${box.y}px`;
  const layer = h('div', { class: 'post-layer', 'aria-hidden': 'true' }, svg, flare, courier);
  document.body.append(layer);
  const lo = out.getTotalLength(), lr = ret.getTotalLength();
  out.setAttribute('pathLength', '1'); ret.setAttribute('pathLength', '1');
  out.style.strokeDasharray = '0 1'; ret.style.strokeDasharray = '0 1';
  const spark = (x: number, y: number, n: number, big = false) => {
    for (let i = 0; i < n; i++) {
      const s = h('i', { class: 'post-spark' });
      const a = Math.random() * Math.PI * 2, r = (big ? 30 : 10) + Math.random() * (big ? 50 : 18);
      s.style.left = `${x}px`; s.style.top = `${y}px`;
      s.style.setProperty('--dx', `${Math.cos(a) * r}px`); s.style.setProperty('--dy', `${Math.sin(a) * r + (big ? 0 : 14)}px`);
      s.style.animationDuration = `${0.5 + Math.random() * 0.6}s`;
      layer.append(s);
      setTimeout(() => s.remove(), 1200);
    }
  };
  const T1 = 1100, T2 = 380, T3 = 800;
  const END = back ? T1 + T2 + T3 : T1 + T2;
  if (reply) courier.style.opacity = '0';
  audio.comet(reply ? 'in' : 'out');
  return new Promise((done) => {
    const t0 = performance.now() - (reply ? T1 : 0);
    let lastSpark = 0, flared = false, retPlayed = reply;
    const step = (now: number) => {
      const t = now - t0;
      let x: number, y: number, rot: number, sc: number;
      const head = (path: SVGPathElement, len: number, k: number) => {
        const a = path.getPointAtLength(len * Math.max(0, k - 0.01)), b = path.getPointAtLength(len * Math.min(1, k + 0.01));
        return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      };
      if (t < T1) {
        const k = easeIO(t / T1);
        const p = out.getPointAtLength(lo * k);
        x = p.x; y = p.y; rot = head(out, lo, k); sc = 1.05 - k * 0.45;
        out.style.strokeDasharray = `${k} 1`; // 走过的路亮起来
      } else if (t < T1 + T2) {
        x = box.x; y = box.y; rot = 0; sc = 0.4;
        courier.style.opacity = '0';
        if (!flared) { flared = true; flare.classList.add('on'); spark(box.x, box.y, 26, true); audio.mailbox(); }
        out.style.opacity = String(1 - (t - T1) / T2);
      } else {
        if (!retPlayed) { retPlayed = true; audio.comet('in'); }
        const k = easeIO((t - T1 - T2) / T3);
        const p = ret.getPointAtLength(lr * k);
        x = p.x; y = p.y; rot = head(ret, lr, k); sc = 0.6 + k * 0.5;
        courier.style.opacity = '1';
        ret.style.strokeDasharray = `${k} 1`;
        ret.style.opacity = String(0.9 - k * 0.6);
      }
      courier.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${sc})`;
      if (t - lastSpark > 45 && (t < T1 || t > T1 + T2)) { spark(x, y, 2); lastSpark = t; }
      if (t < END) requestAnimationFrame(step);
      else {
        if (back) spark(back.x, back.y, 22, true);
        courier.classList.add('land');
        setTimeout(() => { layer.classList.add('fade'); setTimeout(() => layer.remove(), 500); }, 260);
        done();
      }
    };
    requestAnimationFrame(step);
  });
}

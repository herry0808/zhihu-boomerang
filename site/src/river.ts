import { h, wait, reduced, stamp, asset } from './ui';
import { SPOTS, topicById, copy, SUGGESTED, type Topic } from './data';
import { store } from './store';
import quoteData from '../../data/map-quotes.json';
import geo from './river-geo.json';
import { clauses } from './title';
import { animateWeather } from './river-weather';
import { audio } from './audio';

/** 首页：河岸街区一整幅画。房子和物件是入口，路边几样小东西夹着知乎金句纸条；刘看山跟着鼠标沿路走 */
export const W = 1536, H = 1024;
const WIDE = 2400, PAD = (WIDE - W) / 2; // 接宽后的画宽（原画居中，左右各接 432）
type P = [number, number];
type Pt = { x: number; y: number };

type Quote = { text: string; q?: string; src: string; url: string; year: number };
const QUOTES = (quoteData as { quotes: Quote[] }).quotes;

interface Place { id: string; kind: 'topic' | 'echo' | 'egg'; name: string; shape: P[][]; pin?: P; node?: string; note?: string; quotes?: number[] }

// 轮廓都按 1536×1024 原画的坐标量：房子是沿屋顶、墙脚和门廊描的整栋（最左、最右两栋伸进了接宽的部分，坐标会小于 0 或大于 1536），小物件用抠图轮廓
const PLACES: Place[] = [
  { id: 'ebook-paper', kind: 'topic', name: '桥头书摊', pin: [452, 378], node: 'ebook-paper',
    shape: [[[220, 462], [260, 452], [300, 444], [312, 439], [395, 432], [408, 382], [440, 384], [505, 414], [522, 446], [522, 470], [495, 480], [495, 560], [470, 575], [330, 578], [281, 572], [228, 566]]] },
  { id: 'guoman-dasheng', kind: 'topic', name: '露天影院', pin: [268, 66], node: 'guoman-dasheng',
    shape: [[[174, 71], [197, 70], [198, 92], [339, 95], [339, 74], [360, 74], [360, 184], [389, 200], [384, 220], [183, 220], [180, 200], [170, 191], [170, 92]]] },
  { id: 'ai-programmer', kind: 'topic', name: '桥边电脑铺', pin: [978, 316], node: 'ai-programmer',
    shape: [[[788, 396], [925, 313], [1034, 316], [1172, 392], [1164, 400], [1164, 538], [884, 542], [803, 538], [803, 410]]] },
  { id: 'self-driving', kind: 'topic', name: '汽车修理厂', pin: [1352, 300], node: 'self-driving',
    shape: [[[1180, 353], [1223, 303], [1563, 292], [1573, 295], [1646, 362], [1630, 366], [1630, 476], [1538, 500], [1193, 500], [1193, 362]]] },
  { id: 'ev-replace', kind: 'topic', name: '河岸充电站', pin: [1346, 574], node: 'ev-replace',
    shape: [[[1192, 580], [1500, 574], [1500, 600], [1428, 628], [1418, 628], [1418, 744], [1395, 744], [1376, 730], [1316, 730], [1240, 714], [1222, 714], [1222, 600], [1205, 598]]] },
  { id: 'luckin-fraud', kind: 'topic', name: '街角咖啡馆', pin: [128, 596], node: 'luckin-fraud',
    shape: [[[-180, 611], [-125, 544], [68, 516], [258, 657], [313, 722], [303, 735], [320, 790], [318, 812], [290, 830], [290, 930], [58, 968], [-22, 968], [-22, 895], [-150, 782], [-150, 620]]] },
  { id: 'online-edu', kind: 'topic', name: '老邮局', pin: [566, 590], node: 'echo',
    shape: [[[300, 624], [420, 572], [558, 581], [598, 620], [634, 640], [700, 650], [745, 662], [750, 680], [815, 716], [803, 725], [803, 873], [745, 880], [712, 905], [553, 922], [500, 905], [430, 850], [357, 732], [304, 705]]] },
  { id: 'liuliang-film', kind: 'topic', name: '影院边的胶片盘', pin: [404, 170],
    shape: [[[385, 177], [404, 171], [421, 180], [431, 198], [424, 214], [391, 217], [380, 202]]] },
  { id: 'takeout-cooking', kind: 'topic', name: '咖啡馆外的小桌', pin: [285, 866],
    shape: [[[243, 883], [278, 878], [278, 870], [298, 870], [302, 880], [324, 889], [326, 899], [300, 909], [295, 955], [304, 965], [277, 965], [280, 958], [282, 910], [249, 906]]] },
  { id: 'echo', kind: 'echo', name: '邮局门口的邮筒', pin: [572, 806], node: 'echo',
    shape: [[[556, 820], [566, 812], [580, 812], [590, 820], [588, 830], [586, 880], [590, 890], [589, 904], [555, 904], [554, 890], [558, 880], [558, 830]]] },
  { id: 'five-g', kind: 'topic', name: '修理厂门口的立牌', pin: [1200, 457],
    shape: [[[1185, 460], [1223, 459], [1224, 468], [1211, 525], [1203, 525], [1204, 516], [1183, 516], [1178, 525], [1173, 521]]] },
  // 彩蛋：不挂牌子，只有一点微光；鼠标放上去冒出“…”，点开是一张夹在那里的纸条
  { id: 'bicycle', kind: 'egg', name: '书摊门口的自行车', note: '车筐里夹着一张纸条', quotes: [15, 9, 5],
    shape: [[[471, 517], [480, 509], [492, 507], [491, 492], [501, 490], [518, 504], [528, 494], [543, 492], [545, 498], [531, 499], [534, 507], [546, 509], [552, 523], [550, 538], [540, 546], [526, 545], [514, 534], [500, 539], [493, 550], [478, 553], [468, 542]]] },
  { id: 'flowers', kind: 'egg', name: '窗台上的花', note: '花盆底下压着一张纸条', quotes: [11, 10, 14],
    shape: [[[822, 483], [832, 473], [851, 471], [870, 481], [877, 496], [868, 507], [864, 530], [839, 535], [831, 510], [819, 502]]] },
  { id: 'boat', kind: 'egg', name: '岸边的小船', note: '船舱里漂着一张纸条', quotes: [12, 13, 0],
    shape: [[[1237, 797], [1270, 797], [1324, 803], [1408, 821], [1422, 813], [1440, 795], [1444, 797], [1425, 828], [1407, 854], [1380, 863], [1343, 857], [1294, 850], [1255, 830]]] },
  { id: 'news', kind: 'egg', name: '邮局门口的报筐', note: '报纸里夹着一张纸条', quotes: [4, 6, 16],
    shape: [[[684, 838], [690, 831], [695, 831], [695, 821], [711, 820], [716, 835], [729, 835], [730, 851], [743, 852], [741, 880], [739, 896], [732, 898], [731, 886], [698, 891], [698, 902], [692, 899], [691, 882], [684, 878]]] },
  { id: 'poster', kind: 'egg', name: '台阶边的画架', note: '画框背后贴着一张纸条', quotes: [1, 2, 3, 8, 7],
    shape: [[[120, 425], [167, 421], [184, 511], [173, 516], [168, 505], [133, 505], [132, 517], [111, 515]]] },
];

// ---------- 路：队友量好的道路连线和可走的铺地 ----------
type Node = Pt & { id: string; links: Node[] };
const nodes = new Map<string, Node>();
for (const lane of geo.lanes as [string, number, number][][]) {
  let prev: Node | null = null;
  for (const [id, x, y] of lane) {
    if (!nodes.has(id)) nodes.set(id, { id, x, y, links: [] });
    const n = nodes.get(id)!;
    if (prev) { prev.links.push(n); n.links.push(prev); }
    prev = n;
  }
}
const segs: [Node, Node][] = (geo.lanes as [string, number, number][][]).flatMap((lane) => lane.slice(1).map((e, i) => [nodes.get(lane[i][0])!, nodes.get(e[0])!] as [Node, Node]));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function onPath(p: Pt) {
  let best = { a: segs[0][0], b: segs[0][1], foot: { x: 0, y: 0 }, gap: Infinity };
  for (const [a, b] of segs) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    const foot = { x: a.x + f * dx, y: a.y + f * dy };
    const gap = dist(p, foot);
    if (gap < best.gap) best = { a, b, foot, gap };
  }
  return best;
}
function inPoly(poly: number[][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
const onPaving = (p: Pt) => (geo.paving as number[][][]).some((poly) => inPoly(poly, p.x, p.y)) || onPath(p).gap < 9;

function hops(from: Node, to: Node) {
  const queue = [from], parent = new Map<Node, Node | null>([[from, null]]);
  for (const n of queue) {
    if (n === to) break;
    for (const m of n.links) if (!parent.has(m)) { parent.set(m, n); queue.push(m); }
  }
  const out: Node[] = [];
  for (let n: Node | null | undefined = to; n; n = parent.get(n)) out.unshift(n);
  return out;
}
/** 从 origin 到 target 的落脚点序列：近处同一片铺地直接走过去，远了沿路绕 */
function journey(origin: Pt, target: Pt): Pt[] {
  const span = dist(origin, target);
  if (span <= 160) {
    const steps = Math.max(1, Math.ceil(span / 8));
    let clear = true;
    for (let i = 0; i <= steps && clear; i++) clear = onPaving({ x: origin.x + ((target.x - origin.x) * i) / steps, y: origin.y + ((target.y - origin.y) * i) / steps });
    if (clear) return [target];
  }
  const from = onPath(origin), to = onPath(target);
  let best: Pt[] = [target], len = Infinity;
  const consider = (pts: Pt[]) => {
    const c = pts.reduce((s, p, i) => s + (i ? dist(pts[i - 1], p) : 0), dist(origin, pts[0]));
    if (c < len) { len = c; best = pts; }
  };
  if (from.a === to.a && from.b === to.b) consider([from.foot, to.foot]);
  for (const a of [from.a, from.b]) for (const b of [to.a, to.b]) consider([from.foot, ...hops(a, b), to.foot]);
  return [...best, target];
}
const footOf = (pl: Place): Pt => {
  if (pl.node) return nodes.get(pl.node)!;
  const xs = pl.shape.flat().map((p) => p[0]), ys = pl.shape.flat().map((p) => p[1]);
  return onPath({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.max(...ys) }).foot;
};

const bbox = (pl: Place) => {
  const xs = pl.shape.flat().map((p) => p[0]), ys = pl.shape.flat().map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};
// 鼠标落在哪一样上：小物件和彩蛋压在房子上面，先查小的（用算的，不放透明层，免得悬停时整屏重画）
const HIT_ORDER = [...PLACES].sort((a, b) => bbox(a).w * bbox(a).h - bbox(b).w * bbox(b).h);
const placeAt = (p: Pt) => HIT_ORDER.find((pl) => pl.shape.some((poly) => inPoly(poly, p.x, p.y))) || null;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const pathD = (shape: P[][]) => shape.map((poly) => 'M' + poly.map((p) => p.join(' ')).join('L') + 'Z').join('');

/** 一块“只亮这一样东西”的图层：原画按轮廓抠出来，提亮后浮在原处 */
function litLayer(pl: Place) {
  const b = bbox(pl);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" preserveAspectRatio="none"><path fill="#fff" d="${pathD(pl.shape)}"/></svg>`;
  const paint = h('i', { style: {
    // 亮起来的这块从底下那幅接宽的画上取，和周围一模一样，伸出原画的房子也能整栋亮
    backgroundSize: `${(WIDE / b.w) * 100}% ${(H / b.h) * 100}%`,
    backgroundPosition: `${((b.x + PAD) / (WIDE - b.w)) * 100}% ${(b.y / (H - b.h)) * 100}%`,
    maskImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    webkitMaskImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
  } });
  return h('div', { class: `rv-lit ${pl.kind}`, 'data-id': pl.id, style: { left: pct(b.x, W), top: pct(b.y, H), width: pct(b.w, W), height: pct(b.h, H) } }, paint);
}

// 刘看山站在哪：同一次打开里从话题页回来还在原地
const pose = { x: 624, y: 916, facing: 1 };
const SPEED = 340; // 原画像素/秒
const STRIDE = 104;
// 每个彩蛋的纸条轮着发
const eggTurn: Record<string, number> = {};

const shortQ = (t: Topic) => {
  const i = t.question.search(/[？?]/);
  return i > 0 ? t.question.slice(0, i + 1) : t.question;
};

export function riverView(root: HTMLElement, nav: (hash: string) => void) {
  const touch = matchMedia('(hover: none)').matches;
  const paintUrl = asset('assets/river/riverside.webp');
  const view = h('div', { class: 'rv' });
  const vp = h('div', { class: 'rv-vp' });
  const scene = h('div', { class: 'rv-scene' });
  // 变量里的相对地址会按样式表所在目录（assets/）去找，要换成完整地址
  scene.style.setProperty('--paint', `url("${new URL(paintUrl, location.href).href}")`);
  scene.style.setProperty('--paint-wide', `url("${new URL(asset('assets/river/riverside-wide.webp'), location.href).href}")`);
  // 铺在底下的是往两边接宽了的同一幅画（中间就是原画），宽屏也能铺满；房子、路、热区仍按原画坐标
  scene.append(h('img', { class: 'rv-paint', src: asset('assets/river/riverside-wide.webp'), alt: '河岸街区：书摊、影院、电脑铺、修理厂、充电站、咖啡馆和老邮局', draggable: 'false' }));
  const stopWeather = animateWeather(scene, paintUrl);

  const lits = new Map<string, HTMLElement>();
  PLACES.forEach((pl) => { const el = litLayer(pl); lits.set(pl.id, el); scene.append(el); });


  // 话题挂年份牌，邮局挂“任意话题”；彩蛋什么也不挂
  const pins = new Map<string, HTMLElement>();
  PLACES.filter((pl) => pl.pin).forEach((pl) => {
    const t = pl.kind === 'topic' ? topicById(pl.id)! : null;
    const done = t ? store.done(t.id) : undefined;
    const pin = h('button', { class: `rv-pin ${pl.kind}${done ? ' done' : ''}`, 'data-id': pl.id, 'aria-label': t ? `${pl.name}：${shortQ(t)}${done ? '（走过了）' : ''}` : '老邮局：任意话题', style: { left: pct(pl.pin![0], W), top: pct(pl.pin![1], H) } },
      h('span', {}, t ? h('b', {}, String(t.eraYear)) : h('b', {}, '任意话题'), done ? h('em', { title: '走过了' }, '✓') : null));
    pins.set(pl.id, pin);
    scene.append(pin);
  });

  // 彩蛋上一点忽明忽暗的微光，悬停时冒出“…”（有话要说）
  const glints = new Map<string, HTMLElement>();
  PLACES.filter((pl) => pl.kind === 'egg').forEach((pl) => {
    const b = bbox(pl);
    const g = h('i', { class: 'rv-glint', 'aria-hidden': 'true', style: { left: pct(b.x + b.w / 2, W), top: pct(b.y + Math.min(14, b.h * 0.3), H) } }, h('b', {}, h('s'), h('s'), h('s')));
    glints.set(pl.id, g);
    scene.append(g);
  });

  // 刘看山：上身和两条腿分开，走路时腿从胯部摆
  const torso = h('img', { class: 'kt', src: asset('assets/river/kanshan-torso.webp'), alt: '', draggable: 'false' });
  const nearLeg = h('img', { class: 'kl near', src: asset('assets/river/kanshan-near-leg.webp'), alt: '', draggable: 'false' });
  const farLeg = h('img', { class: 'kl far', src: asset('assets/river/kanshan-far-leg.webp'), alt: '', draggable: 'false' });
  const body = h('div', { class: 'rv-kbody' }, farLeg, nearLeg, torso);
  const actor = h('div', { class: 'rv-kan', role: 'img', 'aria-label': '刘看山' }, body);
  scene.append(actor);

  vp.append(scene);
  view.append(vp);

  const head = h('header', { class: 'rv-head' },
    h('div', { class: 'rv-brand' }, h('img', { src: asset('assets/boomerang.svg'), alt: '' }), copy.siteTitle),
    h('h1', {}, '十年前知乎吵过的问题，', h('br'), '今天谁说中了？'),
    h('p', {}, '挂着年份牌的地方，各有一道十年前吵翻天的问题。', h('br'), '路边还夹着几张小纸条，碰到算缘分。'),
  );
  const cards = store.cards();
  const album = h('div', { class: 'rv-album', 'aria-label': `看准卡 ${cards.length} 张` },
    h('span', {}, '看准卡'),
    h('div', { class: 'slots' }, ...SPOTS.filter((c) => c.kind === 'topic').map((_, i) => h('i', { class: cards[i]?.kind || '' }, cards[i] ? '' : '?'))),
  );
  const swipe = h('div', { class: 'rv-swipe', 'aria-hidden': 'true' }, '← 左右滑，看整条街 →');
  view.append(swipe);
  root.append(view);
  vp.addEventListener('pointerdown', () => swipe.remove(), { once: true });

  // ---------- 摆放 ----------
  let k = 1; // 屏幕像素 / 原画像素
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    const portrait = vh > vw;
    const top = portrait ? Math.min(56, vh * 0.07) : 0;
    // 横屏按高度铺满：画两边接宽过（原画 3:2，接宽后约 2.34:1），常见宽屏左右都还有画，不留边；
    // 比接宽后还宽的屏幕改按宽度铺，上下各裁一点；比 3:2 还窄的横屏和竖屏一样左右滑
    k = (vh - top) / H;
    if (!portrait && WIDE * k < vw) k = vw / WIDE;
    const sw = W * k, sh = H * k;
    const tight = portrait || sw > vw + 1;
    view.classList.toggle('portrait', portrait);
    view.classList.toggle('tight', tight);
    scene.style.width = sw + 'px';
    scene.style.height = sh + 'px';
    // 超宽屏要裁上下时，上面少裁一点（影院的年份牌在顶上）
    scene.style.marginTop = (portrait ? top : (vh - sh) * 0.3) + 'px';
    scene.style.marginLeft = (tight ? 0 : (vw - sw) / 2) + 'px';
    if (head.parentElement !== view) view.append(head, album);
    paint(null);
    follow(true);
    placeCard();
    placeNote();
  }

  // ---------- 刘看山走路 ----------
  let path: Pt[] = [];
  let raf = 0, last = 0, gait = 0;
  let arrive: (() => void) | null = null;
  let locked = false; // 点了入口正走过去，到了就进

  function paint(cycles: number | null) {
    const size = 64 * k;
    const s = (25 + pose.y * 0.041) / 64;
    actor.style.width = actor.style.height = size + 'px';
    actor.style.transform = `translate3d(${pose.x * k - size / 2}px, ${pose.y * k - size * 0.98}px, 0) scale(${s})`;
    const ph = (cycles ?? 0) * 2 * Math.PI;
    const swing = cycles === null ? 0 : 42 * Math.sin(ph);
    const lift = cycles === null ? 0 : Math.cos(ph);
    nearLeg.style.transform = `translateY(${-13 * Math.max(0, lift)}%) rotate(${cycles === null ? -13 : -swing - 4}deg)`;
    farLeg.style.transform = `translateY(${-13 * Math.max(0, -lift)}%) rotate(${cycles === null ? 13 : swing + 5}deg)`;
    const rise = cycles === null ? 0 : -1.15 * Math.sin(ph) ** 2;
    body.style.transform = `translateY(${rise}px) scaleX(${pose.facing})`;
  }
  // 竖屏横着滚：刘看山走到边上时画面跟过去
  function follow(center = false) {
    const w = vp.clientWidth;
    if (scene.offsetWidth <= w) return;
    const x = pose.x * k;
    vp.scrollLeft = center ? x - w / 2 : Math.max(x - 0.72 * w, Math.min(vp.scrollLeft, x - 0.28 * w));
  }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const prevStep = Math.floor(gait / (STRIDE * 0.52));
    let step = SPEED * dt;
    while (step > 0 && path.length) {
      const n = path[0];
      const dx = n.x - pose.x, dy = n.y - pose.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1.5) pose.facing = dx > 0 ? 1 : -1;
      if (d <= step) { pose.x = n.x; pose.y = n.y; path.shift(); step -= d; gait += d; }
      else { pose.x += (dx / d) * step; pose.y += (dy / d) * step; gait += step; step = 0; }
    }
    if (Math.floor(gait / (STRIDE * 0.52)) > prevStep) audio.step();
    if (path.length) { paint(gait / STRIDE); follow(); raf = requestAnimationFrame(tick); return; }
    raf = 0;
    actor.classList.remove('walking');
    paint(null);
    follow();
    const cb = arrive; arrive = null;
    cb?.();
  }
  function walkTo(target: Pt, cb?: () => void) {
    path = journey(pose, target);
    arrive = cb ?? null;
    if (reduced()) { Object.assign(pose, path[path.length - 1]); path = []; }
    if (!path.length) { cancelAnimationFrame(raf); raf = 0; paint(null); follow(); const c = arrive; arrive = null; c?.(); return; }
    actor.classList.add('walking');
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  const toImg = (e: { clientX: number; clientY: number }): Pt => {
    const r = scene.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  // 点在路上就走到那一点（桥上、台阶上都行），点在水上、房上就走到离它最近的路上
  const roadPoint = (p: Pt): Pt => (onPaving(p) ? p : onPath(p).foot);

  function onMove(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || locked) return;
    hoverOn(placeOf(e));
  }

  // ---------- 悬停：只让这一栋微微亮起来 ----------
  let hot: string | null = null;
  function light(id: string | null) {
    if (hot === id) return;
    if (hot) { lits.get(hot)?.classList.remove('on'); pins.get(hot)?.classList.remove('on'); }
    hot = id;
    const pl = id ? PLACES.find((p) => p.id === id)! : null;
    if (pl) { lits.get(pl.id)!.classList.add('on'); pins.get(pl.id)?.classList.add('on'); }
    glints.forEach((g, gid) => g.classList.toggle('on', gid === id));
  }

  // ---------- 话题卡 ----------
  let card: HTMLElement | null = null, cardFor: string | null = null, pinned = false, hideT = 0;
  function closeCard() {
    clearTimeout(hideT);
    card?.remove();
    card = null; cardFor = null; pinned = false;
  }
  function placeCard() {
    if (!card || !cardFor) return;
    if (view.classList.contains('portrait') || innerWidth < 720) { card.classList.add('sheet'); return; }
    card.classList.remove('sheet');
    const pin = pins.get(cardFor)!.getBoundingClientRect();
    const w = card.offsetWidth, ht = card.offsetHeight;
    const x = Math.max(w / 2 + 14, Math.min(innerWidth - w / 2 - 14, pin.left + pin.width / 2));
    const below = pin.top - ht - 14 < 12;
    card.classList.toggle('below', below);
    card.style.left = x + 'px';
    card.style.top = (below ? pin.bottom + 14 + bbox(PLACES.find((p) => p.id === cardFor)!).h * k * 0.6 : pin.top - 10) + 'px';
  }
  function openCard(pl: Place, pin: boolean) {
    clearTimeout(hideT);
    if (cardFor === pl.id && card) { if (pin) { pinned = true; addClose(); } return; }
    closeCard();
    if (pin) closeNote();
    card = pl.kind === 'echo' ? echoCard() : topicCard(pl, topicById(pl.id)!);
    // 鼠标进了卡片：不收、不换；任意话题的卡要打字，进去就钉住
    card.addEventListener('pointerenter', () => {
      clearTimeout(hideT); clearTimeout(switchT); over = null;
      if (pl.kind === 'echo' && !pinned) { pinned = true; addClose(); }
    });
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pinned) laterClose(); });
    view.append(card);
    cardFor = pl.id; pinned = pin;
    if (pin) addClose();
    placeCard();
  }
  function addClose() {
    if (!card || card.querySelector('.x')) return;
    card.append(h('button', { class: 'x', 'aria-label': '关闭', onclick: () => { closeCard(); light(null); } }, '×'));
  }
  function laterClose() {
    clearTimeout(hideT);
    hideT = window.setTimeout(() => { if (!pinned) { closeCard(); light(null); } }, 240);
  }
  function topicCard(pl: Place, t: Topic) {
    const done = store.done(t.id);
    return h('div', { class: 'rv-card' },
      h('div', { class: 'k' }, h('span', { class: 'yr' }, String(t.eraYear)), h('span', {}, `${pl.name} · ${t.category}`)),
      h('h3', {}, shortQ(t)),
      h('p', { class: 'hk' }, t.hook),
      h('div', { class: 'row' },
        done ? stamp(done.ok ? '押中过' : '走过了', done.ok ? 'ok' : 'neutral') : h('span', { class: 'meta' }, `当年 ${t.options.length} 种说法`),
        h('button', { class: 'go', onclick: (e: Event) => { e.stopPropagation(); go(pl); } }, done ? '再看一次 →' : `回到 ${t.eraYear} →`),
      ),
    );
  }
  function echoCard() {
    const input = h('input', { name: 'q', maxlength: 30, placeholder: '比如：AI 会取代翻译吗', autocomplete: 'off' }) as HTMLInputElement;
    const err = h('div', { class: 'err' });
    const submit = (q: string) => {
      q = q.trim();
      if (q.length < 2 || q.length > 30) { err.textContent = copy.errors.BAD_REQUEST; return; }
      closeCard();
      nav(`#/echo?q=${encodeURIComponent(q)}`);
    };
    return h('div', { class: 'rv-card echo' },
      h('div', { class: 'k' }, h('span', { class: 'yr' }, '任意话题'), h('span', {}, '老邮局 · 实时查知乎')),
      h('h3', {}, '寄一个话题回十年前，看知乎的看法怎么变'),
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); submit(input.value); } }, input, h('button', { class: 'go', type: 'submit' }, '查')),
      err,
      h('div', { class: 'sugs' }, ...SUGGESTED.map((s) => h('button', { type: 'button', onclick: () => submit(s) }, s))),
    );
  }

  // ---------- 彩蛋纸条 ----------
  // 纸条一直留着，等点别处或按 Esc 才收，鼠标挪过去点出处链接不会消失
  let note: HTMLElement | null = null, noteFor: Place | null = null;
  function closeNote() {
    const el = note;
    note = null; noteFor = null;
    if (!el) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), 240);
  }
  function placeNote() {
    if (!note || !noteFor) return;
    const r = scene.getBoundingClientRect(), b = bbox(noteFor);
    const cx = r.left + (b.x + b.w / 2) * k, topY = r.top + b.y * k;
    const w = note.offsetWidth, ht = note.offsetHeight;
    const x = Math.max(12, Math.min(innerWidth - w - 12, cx - w / 2));
    const below = topY - ht - 16 < 10;
    note.style.left = x + 'px';
    note.style.top = (below ? r.top + (b.y + b.h) * k + 16 : topY - ht - 16) + 'px';
  }
  function openNote(pl: Place) {
    audio.paper('note');
    closeCard();
    closeNote();
    const list = pl.quotes!;
    const n = eggTurn[pl.id] ?? 0;
    eggTurn[pl.id] = n + 1;
    const qt = QUOTES[list[n % list.length]];
    const left = list.length - 1 - (n % list.length);
    const el = h('div', { class: 'rv-note', role: 'status' },
      h('div', { class: 'nk' }, pl.note!),
      qt.q ? h('div', { class: 'qq' }, `问：${qt.q}`) : null,
      h('div', { class: 'qt' }, ...clauses(qt.text).map((c) => h('span', {}, c))),
      h('a', { class: 'qs', href: qt.url, target: '_blank', rel: 'noopener' }, `去知乎看原帖：《${qt.src}》· ${qt.year} ↗`),
      list.length > 1 ? h('div', { class: 'more' }, left > 0 ? `再点一下，还有 ${left} 张` : '这是最后一张，再点从头看') : null,
    );
    view.append(el);
    note = el; noteFor = pl;
    placeNote();
  }

  // ---------- 点 ----------
  async function go(pl: Place) {
    audio.click('primary');
    closeCard();
    closeNote();
    locked = true;
    light(pl.id);
    walkTo(footOf(pl), async () => {
      await wait(160);
      if (pl.kind === 'echo') { locked = false; openCard(pl, true); (card?.querySelector('input') as HTMLInputElement | null)?.focus(); return; }
      nav(`#/t/${pl.id}`);
    });
  }
  function activate(pl: Place) {
    if (pl.kind === 'egg') { walkTo(footOf(pl)); openNote(pl); return; }
    if (touch && !(pinned && cardFor === pl.id)) { light(pl.id); walkTo(footOf(pl)); openCard(pl, true); return; }
    go(pl);
  }
  // 年份牌是按钮，直接认；其余按鼠标在画上的位置算
  function placeOf(e: { target: EventTarget | null; clientX: number; clientY: number }) {
    const id = (e.target as Element | null)?.closest?.('.rv-pin')?.getAttribute('data-id');
    return id ? PLACES.find((p) => p.id === id)! : placeAt(toImg(e));
  }
  let over: Place | null = null, switchT = 0;
  function hoverOn(pl: Place | null) {
    if (pl === over) return;
    over = pl;
    clearTimeout(switchT);
    vp.style.cursor = pl ? 'pointer' : '';
    if (!pl) { if (!pinned) { if (card) laterClose(); else light(null); } return; }
    if (pinned && cardFor !== pl.id) return; // 钉住的卡不让路过的房子换掉
    const show = () => {
      clearTimeout(hideT);
      audio.hover(pl.kind === 'egg' ? 'egg' : 'house');
      light(pl.id);
      if (pl.kind === 'egg') { if (!pinned) closeCard(); return; }
      if (cardFor !== pl.id) openCard(pl, false);
    };
    // 已有卡片开着、鼠标正往卡片上挪时会路过别的房子：停一会儿才换，免得半路被换掉
    if (card && cardFor !== pl.id) { switchT = window.setTimeout(show, 300); return; }
    show();
  }

  vp.addEventListener('pointermove', onMove);
  vp.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !locked) hoverOn(null); });
  vp.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.rv-head, .rv-album')) return;
    const pl = placeOf(e);
    if (pl) { activate(pl); return; }
    locked = false;
    closeCard(); closeNote(); light(null);
    walkTo(roadPoint(toImg(e)));
  });
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { closeCard(); closeNote(); light(null); locked = false; arrive = null; path = []; } };
  addEventListener('keydown', onKey);
  addEventListener('resize', layout);
  layout();
  follow(true);

  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(hideT);
    clearTimeout(switchT);
    stopWeather();
    removeEventListener('resize', layout);
    removeEventListener('keydown', onKey);
  };
}

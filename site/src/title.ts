/** 称号解锁：攒下的看准卡飞到一起、合成一张会反光的称号卡，可以存成图、复制一段话发出去 */
import { h, wait, reduced, todayCN, asset } from './ui';
import { audio } from './audio';

export type TitleId = 'shiguan' | 'fanche' | 'guaiwan' | 'buke' | 'peilian';
export type CardRec = { kind: 'gold' | 'silver'; conf?: string };
export type TitleInfo = {
  id: TitleId;
  title: string;
  text: string;
  cards: CardRec[];
  slots: number;
  fresh: 'new' | 'changed' | 'up' | 'again';
  from?: HTMLElement[];
  bg?: string;
};

/**
 * 称号卡分三档，走的话题越多卡越好：3 个一星银边，6 个二星金边，全部走完三星全息、标“全收集”。
 * 称号本身按押中的比例算，走得越多越准，也可能变。
 */
export const tierSteps = (slots: number) => [3, Math.min(6, slots - 1), slots];
export const tierOf = (n: number, slots: number) => tierSteps(slots).filter((k) => n >= k).length;
export const TIER_NAME = ['', '一星', '二星', '三星'];
export const tierChip = (t: number) => (t >= 3 ? '全收集' : `${TIER_NAME[t]}称号`);
export const stars = (t: number) => '★'.repeat(t) + '☆'.repeat(3 - t);
/** 下一档还差几个话题；已是最高档返回 null */
export function nextTier(n: number, slots: number) {
  const t = tierOf(n, slots);
  if (t >= 3) return null;
  return { left: tierSteps(slots)[t] - n, tier: t + 1 };
}

/**
 * 称号（队友定的五个，各有一张刘看山插画）：从上往下判，命中即停。
 * 猜中率 = 金卡 / 已拿到的卡；“十成失手”= 押了十成却拿银卡。比较都用整数，免得 2/3 这类边界被小数误差判错。
 */
export function pickTitle(cards: CardRec[]): TitleId {
  const n = cards.length, g = cards.filter((c) => c.kind === 'gold').length;
  const ten = cards.filter((c) => c.kind === 'silver' && c.conf === '十成').length;
  if (5 * g >= 4 * n) return 'shiguan';            // ≥ 80%
  if (ten >= 2 && 3 * g < 2 * n) return 'fanche';   // 十成失手两次以上，且低于 2/3
  if (5 * g >= 3 * n) return 'guaiwan';            // ≥ 60%
  if (3 * g <= n) return 'buke';                    // ≤ 1/3
  return 'peilian';
}
export const titleArt = (id: TitleId) => asset(`assets/titles/${id}.webp`);
const tenFails = (c: CardRec[]) => c.filter((x) => x.kind === 'silver' && x.conf === '十成').length;

const SITE = 'verygoodperson.top';
const golds = (c: TitleInfo['cards']) => c.filter((x) => x.kind === 'gold').length;
const shareText = (o: TitleInfo) =>
  `我在「知乎回旋镖」回到十年前，押了 ${o.cards.length} 个当年吵翻天的问题，猜中 ${golds(o.cards)} 个，称号是「${o.title}」。${o.text}
十年前知乎吵过的问题，今天谁说中了？你也来押一次：https://${SITE}`;

export async function unlockTitle(o: TitleInfo) {
  const g = golds(o.cards), n = o.cards.length, tier = tierOf(n, o.slots), nx = nextTier(n, o.slots);
  const slots = h('div', { class: 'tu-slots' }, ...Array.from({ length: o.slots }, (_, i) => h('i', { class: o.cards[i]?.kind || '' })));
  // 上半张是这个称号的刘看山插画，下半张是称号、一句话和战绩
  const card = h('div', { class: `tu-card t${tier}` },
    h('div', { class: 'tu-face' },
      h('div', { class: 'tu-art' },
        h('img', { src: titleArt(o.id), alt: '' }),
        h('div', { class: 'tu-top' }, h('img', { src: asset('assets/boomerang.svg'), alt: '' }), '知乎回旋镖 · 十年回件'),
        h('div', { class: 'tu-stars', 'aria-label': `${TIER_NAME[tier]}称号卡` }, stars(tier), h('span', {}, tierChip(tier))),
      ),
      h('div', { class: 'tu-body' },
        h('div', { class: 'tu-title', style: `--n:${[...o.title].length}` }, o.title),
        h('p', { class: 'tu-text' }, ...clauses(o.text).map((c) => h('span', {}, c))),
        h('div', { class: 'tu-stats' },
          h('div', {}, h('b', {}, `${g}`, h('small', {}, ` / ${n}`)), '猜中'),
          h('div', {}, h('b', {}, String(tenFails(o.cards)), h('small', {}, ' 次')), '十成把握却失手'),
        ),
        slots,
      ),
    ),
    h('div', { class: 'tu-holo' }, h('i'), h('i')),
    h('div', { class: 'tu-glare' }),
  );
  const tilt = h('div', { class: 'tu-tilt' }, card);
  const goal = nx ? [`再走 ${nx.left} 个话题，称号卡升到${TIER_NAME[nx.tier]}`, '押得越多，称号也越准'] : [`${o.slots} 个话题全走完了`, '这是最高的一档'];
  const tip = h('div', { class: 'tu-tip' });
  const close = () => { root.classList.add('out'); removeEventListener('keydown', onKey); setTimeout(() => root.remove(), 450); };
  const saveBtn = h('button', { class: 'btn sun', type: 'button' }, '保存称号卡');
  const copyBtn = h('button', { class: 'btn ghost', type: 'button' }, '复制分享的话');
  saveBtn.addEventListener('click', async () => {
    saveBtn.textContent = '正在画…';
    const done = await saveCard(o).catch(() => '');
    saveBtn.textContent = '保存称号卡';
    if (done) audio.success();
    tip.textContent = done || '没存成，可以直接截图这张卡';
  });
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(shareText(o));
    if (ok) audio.success();
    tip.textContent = ok ? '已复制，去粘贴给朋友吧' : '没复制成，长按上面的卡片截图也行';
  });
  const actions = h('div', { class: 'tu-actions' }, saveBtn, copyBtn, h('button', { class: 'btn ghost', type: 'button', onclick: close }, '收下'));
  const head = h('div', { class: 'tu-head' },
    h('small', {}, o.fresh === 'changed' ? `称号变了 · ${TIER_NAME[tier]}称号卡` : o.fresh === 'new' ? `攒够 ${n} 张看准卡` : o.fresh === 'up' ? `走过 ${n} 个话题` : `${TIER_NAME[tier]}称号卡`),
    h('div', {}, o.fresh === 'changed' ? '新称号解锁' : o.fresh === 'new' ? '称号解锁' : o.fresh === 'up' ? (tier >= 3 ? '全收集 · 三星全息卡' : `称号卡升到${TIER_NAME[tier]}`) : '称号卡'),
  );
  const rays = h('div', { class: 'tu-rays' }), flash = h('div', { class: 'tu-flash' });
  const stack = h('div', { class: 'tu-stack' }, head, tilt, h('div', { class: 'tu-goal' }, ...goal.map((l) => h('span', {}, l))), actions, tip);
  const root = h('div', { class: 'tu', role: 'dialog', 'aria-modal': 'true', 'aria-label': `称号：${o.title}` },
    h('div', { class: 'tu-bg', onclick: close }), rays, flash, stack);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  document.body.append(root);

  // 卡片跟着指针（或手机倾斜）转一点，反光跟着走
  // 只直接改转角、透明度和位置，不改变量：改变量会让整张卡跟着每次重画
  const [holoA, holoB] = card.querySelectorAll<HTMLElement>('.tu-holo i');
  const glare = card.querySelector<HTMLElement>('.tu-glare')!;
  const aim = (x: number, y: number) => {
    card.style.transform = `rotateX(${(0.5 - y) * 16}deg) rotateY(${(x - 0.5) * 20}deg)`;
    const m = Math.max(0, Math.min(1, (x + y) / 2));
    holoA.style.opacity = String(1 - m);
    holoB.style.opacity = String(m);
    glare.style.transform = `translate(${(x - 0.5) * 100}%, ${(y - 0.5) * 100}%)`;
    card.classList.add('aimed');
  };
  tilt.addEventListener('pointermove', (e) => { const r = tilt.getBoundingClientRect(); aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  tilt.addEventListener('pointerleave', () => { card.style.transform = ''; card.classList.remove('aimed'); });

  if (reduced()) { root.classList.add('lit', 'show'); audio.titleBurst(tier); return; }
  // 1 攒下的卡从相册里飞出来，在中间排开
  const c = { x: innerWidth / 2, y: innerHeight * 0.46 };
  const minis = (o.from || []).map((el, i, all) => {
    const r = el.getBoundingClientRect();
    const m = h('i', { class: `tu-mini ${o.cards[i]?.kind || 'gold'}` });
    m.style.left = `${r.left}px`; m.style.top = `${r.top}px`; m.style.width = `${r.width}px`; m.style.height = `${r.height}px`;
    root.append(m);
    const off = i - (all.length - 1) / 2;
    return { m, r, off };
  });
  await wait(60);
  if (minis.length) audio.titleGather();
  minis.forEach(({ m, r, off }, i) => {
    m.animate([
      { transform: 'translate(0,0) rotate(0) scale(1)' },
      { transform: `translate(${c.x - r.left - r.width / 2 + off * 64}px, ${c.y - r.top - r.height / 2}px) rotate(${off * 9}deg) scale(1.7)`, offset: 0.62 },
      { transform: `translate(${c.x - r.left - r.width / 2}px, ${c.y - r.top - r.height / 2}px) rotate(${off * 40}deg) scale(.5)`, opacity: 0.2 },
    ], { duration: 1500, delay: i * 70, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
  });
  await wait(minis.length ? 1450 + minis.length * 70 : 200);
  // 2 合到一起的一瞬间：一道闪光、四散的金屑，称号卡翻出来
  minis.forEach(({ m }) => m.remove());
  root.classList.add('lit');
  burst(root, c.x, c.y);
  audio.titleBurst(tier);
  await wait(120);
  root.classList.add('show');
}

function burst(root: HTMLElement, x: number, y: number) {
  const colors = ['#ffe08a', '#fff6dc', '#ffc23a', '#f5a3b5', '#9fd4ff', '#ffffff'];
  for (let i = 0; i < 70; i++) {
    const b = h('i', { class: 'tu-bit' });
    b.style.left = `${x}px`; b.style.top = `${y}px`;
    b.style.background = colors[i % colors.length];
    if (i % 3 === 0) b.style.borderRadius = '50%';
    root.append(b);
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * Math.min(innerWidth, 700) * 0.5;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.8 - 60;
    b.animate([
      { transform: 'translate(0,0) rotate(0) scale(.6)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 540}deg) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx * 1.08}px, ${dy + 220}px) rotate(${Math.random() * 900}deg) scale(.8)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }).finished.then(() => b.remove());
  }
}

async function copyText(s: string) {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* 下面换个法子 */ }
  const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }, s) as HTMLTextAreaElement;
  document.body.append(ta); ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

/* ---------- 存成一张竖图：画 + 称号卡 + 一句话 ---------- */
const SANS = '"HarmonyOS Sans SC","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
const SERIF = '"Source Han Serif SC","Noto Serif SC","Songti SC","STSong","SimSun",serif';
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function wrapText(g: CanvasRenderingContext2D, s: string, maxW: number) {
  const lines: string[] = []; let cur = '';
  for (const ch of s) { if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
  if (cur) lines.push(cur);
  return lines;
}
// 一句话按逗号分成小句，换行只落在小句之间，不把半句话甩到下一行
export const clauses = (s: string) => (s.match(/[^，；：]+[，；：]?/g) || [s]).map((c) => c.trim()).filter(Boolean);
function wrapClauses(g: CanvasRenderingContext2D, s: string, maxW: number) {
  const lines: string[] = []; let cur = '';
  for (const c of clauses(s)) {
    if (g.measureText(cur + c).width <= maxW) { cur += c; continue; }
    if (cur) lines.push(cur);
    if (g.measureText(c).width <= maxW) cur = c;
    else { const w = wrapText(g, c, maxW); cur = w.pop() || ''; lines.push(...w); }
  }
  if (cur) lines.push(cur);
  return lines;
}
const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });

// 站点二维码（https://verygoodperson.top），按格子直接画，不用外部图片：本地打开的页面也能存图
const QR = ['1111111011010110001111111', '1000001010011100001000001', '1011101010010111101011101', '1011101001000100001011101', '1011101011111000101011101', '1000001000010100101000001', '1111111010101010101111111', '0000000001110110100000000', '1001111111011011110010111', '1111010101101001000111110', '0111001110001111101001001', '0010110011101011001101111', '0100001111001000101000001', '1001000000001011110010010', '1111111110001011001011111', '1011100010101001000101101', '1011111000110100111110110', '0000000010000100100010110', '1111111011010000101010001', '1000001011110111100010000', '1011101010011001111110000', '1011101011010111011000011', '1011101000111100000011111', '1000001001010000010110111', '1111111010010000101001001'];
// 和页面左上角同一个回旋镖标（64×64 画布里的形状）
const LOGO = 'M58 27 Q40 3 11 11 Q3 40 27 58 Q34 61 35 54 Q21 40 25 25 Q40 21 54 35 Q61 34 58 27 Z';
function logo(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.save(); g.translate(x, y); g.scale(size / 64, size / 64);
  rr(g, 0, 0, 64, 64, 15); g.fillStyle = '#0b5ce6'; g.fill();
  g.translate(9, 9); g.scale(0.72, 0.72); g.fillStyle = '#fff'; g.fill(new Path2D(LOGO));
  g.restore();
  g.save(); g.translate(x, y); g.scale(size / 64, size / 64);
  g.strokeStyle = '#ffc23a'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(52, 40); g.bezierCurveTo(51, 47, 47, 51, 41, 52); g.stroke();
  g.restore();
}

/**
 * 存下来的竖图（1080×1440）：上面是这个称号的刘看山插画，往下化进深蓝；
 * 中间大字称号和一句话，下面一行战绩，最底下一句邀请和二维码，扫了直接来玩。
 */
function draw(o: TitleInfo, art: HTMLImageElement | null) {
  const W = 1080, H = 1440, X = 72, NAVY = '#121729';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const tier = tierOf(o.cards.length, o.slots);
  const n = o.cards.length, gd = golds(o.cards), ten = tenFails(o.cards);
  g.fillStyle = NAVY; g.fillRect(0, 0, W, H);
  // 插画：铺满上面 640 高，下沿化进底色
  const AH = 640;
  if (art) {
    const k = Math.max(W / art.width, AH / art.height);
    g.save(); g.beginPath(); g.rect(0, 0, W, AH); g.clip();
    g.drawImage(art, (W - art.width * k) / 2, (AH - art.height * k) * 0.4, art.width * k, art.height * k);
    g.restore();
  }
  const fade = g.createLinearGradient(0, AH - 300, 0, AH); fade.addColorStop(0, 'rgba(18,23,41,0)'); fade.addColorStop(1, NAVY);
  g.fillStyle = fade; g.fillRect(0, AH - 300, W, 300);
  const top = g.createLinearGradient(0, 0, 0, 200); top.addColorStop(0, 'rgba(10,12,24,.6)'); top.addColorStop(1, 'rgba(10,12,24,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 200);
  // 顶栏：标、站名、日期
  logo(g, X, 54, 56);
  g.textAlign = 'left'; g.fillStyle = '#fff8e6'; g.font = `900 34px ${SANS}`; g.fillText('知乎回旋镖', X + 74, 94);
  g.textAlign = 'right'; g.fillStyle = 'rgba(255,246,224,.85)'; g.font = `700 26px ${SANS}`; g.fillText(todayCN(), W - X, 92);
  // 小标：十年回件 · 星级
  g.textAlign = 'left';
  const gold = tier === 1 ? '#e6ecf7' : '#ffd36b';
  g.fillStyle = gold; g.font = `800 26px ${SANS}`;
  const kick = `十年回件　${stars(tier)}　${tierChip(tier)}`;
  spaced(g, kick, X, AH + 60, 4);
  // 称号：大号宋体，金色渐变，按字数缩到一行
  let fs = 132; g.font = `900 ${fs}px ${SERIF}`;
  while (g.measureText(o.title).width > W - X * 2 && fs > 64) { fs -= 4; g.font = `900 ${fs}px ${SERIF}`; }
  const ty = AH + 76 + fs;
  const tg = g.createLinearGradient(0, ty - fs, 0, ty);
  (tier === 1 ? ['#ffffff', '#dfe6f2', '#9eabc2'] : ['#fff8dc', '#ffd36b', '#d9962b']).forEach((c, i) => tg.addColorStop([0, 0.55, 1][i], c));
  g.save(); g.shadowColor = tier === 1 ? 'rgba(210,222,245,.4)' : 'rgba(255,200,90,.5)'; g.shadowBlur = 40; g.fillStyle = tg; g.fillText(o.title, X - 4, ty); g.restore();
  // 一句话
  g.fillStyle = '#ece6d8'; g.font = `500 40px ${SERIF}`;
  const lines = wrapClauses(g, o.text, W - X * 2).slice(0, 2);
  lines.forEach((l, i) => g.fillText(l, X, ty + 68 + i * 52));
  const ry = ty + 68 + (lines.length - 1) * 52 + 42;
  g.fillStyle = 'rgba(255,214,120,.35)'; g.fillRect(X, ry, W - X * 2, 2);
  // 战绩：猜中几个、十成失手几次、看准卡一排
  const sy = ry + 92;
  const stat = (x: number, big: string, small: string, label: string) => {
    g.textAlign = 'left'; g.fillStyle = '#ffe08a'; g.font = `900 76px ${SERIF}`; g.fillText(big, x, sy);
    const bw = g.measureText(big).width;
    g.fillStyle = 'rgba(255,224,138,.7)'; g.font = `700 36px ${SERIF}`; g.fillText(small, x + bw + 6, sy);
    g.fillStyle = '#b9b6cc'; g.font = `700 24px ${SANS}`; g.fillText(label, x, sy + 42);
  };
  stat(X, String(gd), `/ ${n}`, '猜中');
  stat(X + 300, String(ten), '次', '十成把握却失手');
  const sw = 22, sh = 30, gap = 8, cols = Math.min(o.slots, 10), sx0 = W - X - cols * sw - (cols - 1) * gap;
  for (let i = 0; i < o.slots; i++) {
    const sx = sx0 + (i % cols) * (sw + gap), yy = sy - 56 + Math.floor(i / cols) * (sh + gap);
    const k = o.cards[i]?.kind;
    rr(g, sx, yy, sw, sh, 5);
    if (k) { const cg = g.createLinearGradient(sx, yy, sx + sw, yy + sh); cg.addColorStop(0, k === 'gold' ? '#ffe48c' : '#f3f5fa'); cg.addColorStop(1, k === 'gold' ? '#ffc23a' : '#b9c4d6'); g.fillStyle = cg; g.fill(); }
    else { g.lineWidth = 2; g.strokeStyle = 'rgba(255,236,190,.4)'; g.stroke(); }
  }
  g.textAlign = 'right'; g.fillStyle = '#b9b6cc'; g.font = `700 24px ${SANS}`; g.fillText(`看准卡 ${n} / ${o.slots}`, W - X, sy + 42);
  // 最底下：一句邀请 + 二维码
  const qs = 170, qx = W - X - qs, qy = H - 64 - qs;
  g.textAlign = 'left';
  g.fillStyle = '#fff6e0'; g.font = `900 46px ${SANS}`; g.fillText('你能接住几枚回旋镖？', X, qy + 74);
  g.fillStyle = 'rgba(255,246,224,.66)'; g.font = `700 26px ${SANS}`; g.fillText('扫码回到十年前，押一次当年吵翻天的问题', X, qy + 124);
  g.fillStyle = 'rgba(255,214,120,.75)'; g.font = `700 24px ${SANS}`; g.fillText(SITE, X, qy + 166);
  const m = 6, off = (qs - QR.length * m) / 2; // 25 格 × 6 = 150，四周留白
  rr(g, qx, qy, qs, qs, 16); g.fillStyle = '#fbf3e1'; g.fill();
  g.fillStyle = '#121729';
  QR.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '1') g.fillRect(qx + off + c * m, qy + off + r * m, m, m); });
  return cv;
}
/** 字距拉开写一行（canvas 自带的 letterSpacing 不是每个浏览器都有） */
function spaced(g: CanvasRenderingContext2D, s: string, x: number, y: number, sp: number) {
  for (const ch of s) { g.fillText(ch, x, y); x += g.measureText(ch).width + sp; }
}
const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, no) => { try { cv.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/png'); } catch (e) { no(e); } });

async function saveCard(o: TitleInfo): Promise<string> {
  await document.fonts?.ready;
  let blob: Blob;
  try {
    const art = await loadImg(titleArt(o.id));
    blob = await toBlob(draw(o, art));
  } catch {
    // 本地直接打开的页面，浏览器不让把画导出成图：只画底色
    blob = await toBlob(draw(o, null));
  }
  const name = `知乎回旋镖-称号-${o.title}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: shareText(o) }); return '发出去了'; } catch { /* 用户取消，改成下载 */ }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return '称号卡已存好';
}

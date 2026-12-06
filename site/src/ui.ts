/** 小工具：建元素、纹理、撕纸边、等待、年份格式 */

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid != null && kid !== false) el.append(kid as any);
  return el;
}

/** 图片等素材的地址：打成单个分享文件时，素材已内嵌在页面里，按原路径取 */
export const asset = (p: string): string => (globalThis as { __ASSETS?: Record<string, string> }).__ASSETS?.[p] ?? p;

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/** 厚涂颜料的起伏纹理（灰度），叠在每一段底色上 */
function impastoUrl(seed: number, freq: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feDiffuseLighting surfaceScale="2.6" lighting-color="#fff"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting></filter><rect width="520" height="520" filter="url(#f)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** 撕纸边：一条毛糙的上边缘，用作遮罩 */
function edgeUrl(seed: number) {
  let x = 0;
  let d = 'M0 30 ';
  let r = seed;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  while (x < 1200) {
    x += 6 + rand() * 18;
    const y = 6 + rand() * 14 + (rand() < 0.12 ? -5 : 0);
    d += `L${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  d += 'L1200 30 Z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="30" preserveAspectRatio="none"><path d="${d}" fill="#000"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function installTextures() {
  const root = document.documentElement.style;
  root.setProperty('--impasto', impastoUrl(7, '0.011 0.034'));
  root.setProperty('--impasto-fine', impastoUrl(3, '0.03 0.06'));
  root.setProperty('--edge-a', edgeUrl(11));
  root.setProperty('--edge-b', edgeUrl(29));
}

export function yearOf(ts: number) {
  return new Date(ts * 1000).getFullYear();
}

export function fmtNum(n: number) {
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n);
}

export function todayCN() {
  const d = new Date();
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/** 盖章动画 */
export function stamp(text: string, kind: 'ok' | 'off' | 'neutral' = 'ok') {
  return h('span', { class: `stamp stamp-${kind}` }, text);
}

/** 小标签：一颗像素小方块 + 一行小字 */
export function kicker(text: string, color = 'var(--green)') {
  return h('div', { class: 'kicker' }, h('i', { style: { background: color } }), text);
}

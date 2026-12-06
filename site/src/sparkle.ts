/** 全站的指针小动效：点一下溅开一圈小光点；地图这类没有油画的页面，鼠标划过还会落下一串像素小星 */
import { h, reduced } from './ui';
import { audio } from './audio';

const PIXEL = ['#ffc22e', '#a8452b', '#2c5a3c', '#3b3f7d', '#f2a7b8'];
const WARM = ['#fff6dc', '#ffe08a', '#ffc23a', '#ffd9a0'];

export function installSparkle() {
  if (reduced()) return;
  const layer = h('div', { class: 'spk-layer', 'aria-hidden': 'true' });
  document.body.append(layer);
  let live = 0, last = 0;
  const painted = () => document.body.classList.contains('shot');
  const bit = (x: number, y: number, dx: number, dy: number, color: string, size: number, ms: number, square: boolean) => {
    if (live > 90) return;
    const b = h('i', { class: square ? 'spk px' : 'spk' });
    b.style.left = `${x}px`; b.style.top = `${y}px`; b.style.width = b.style.height = `${size}px`; b.style.background = color;
    if (!square) b.style.boxShadow = `0 0 ${size * 2}px ${color}`;
    layer.append(b); live++;
    b.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.2)`, opacity: 0 },
    ], { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).finished.then(() => { b.remove(); live--; });
  };
  addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest?.('.tu')) return;
    const warm = painted();
    if (!warm && !(e.target as Element).closest?.('.sfx-btn, button, a, input, .rv-pin, .rv-card, .rv-note')) audio.sparkle(false);
    const ring = h('i', { class: warm ? 'spk-ring warm' : 'spk-ring' });
    ring.style.left = `${e.clientX}px`; ring.style.top = `${e.clientY}px`;
    layer.append(ring);
    ring.addEventListener('animationend', () => ring.remove());
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4, d = 34 + Math.random() * 38;
      bit(e.clientX, e.clientY, Math.cos(a) * d, Math.sin(a) * d, (warm ? WARM : PIXEL)[i % 5 % (warm ? 4 : 5)], warm ? 5 : 7, 560 + Math.random() * 280, !warm);
    }
  }, { passive: true });
  // 鼠标划过：像素小星往下落（油画页面由画里的草、花粉、萤火虫接管，这里不重复）
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || painted() || document.querySelector('.tu')) return;
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    bit(e.clientX + (Math.random() - 0.5) * 8, e.clientY + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 14, 18 + Math.random() * 16, PIXEL[Math.floor(Math.random() * PIXEL.length)], 6, 750, true);
  }, { passive: true });
}

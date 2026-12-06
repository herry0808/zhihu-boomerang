import { h } from './ui';

// 里程表式年份：每一位是一条 0–9 的竖条，只上下挪（transform），个位一直滚，进位时高一位才跟着滚一格
export function odometer(start: number) {
  const n = String(start).length;
  const strips: HTMLElement[] = [];
  const el = h('b', { class: 'odo', 'aria-label': String(start) });
  for (let i = 0; i < n; i++) {
    const strip = h('span', { class: 'odo-strip' }, ...'01234567890'.split('').map((d) => h('span', { class: 'odo-d' }, d)));
    strips.push(strip);
    el.append(h('span', { class: 'odo-col' }, strip));
  }
  let shown = NaN;
  const set = (v: number) => {
    const whole = Math.floor(v), frac = v - whole;
    el.setAttribute('aria-label', String(Math.round(v)));
    for (let p = 0; p < n; p++) {
      const unit = 10 ** p;
      const digit = Math.floor(whole / unit) % 10;
      // 低几位全是 9 时，这一位跟着个位一起滚向下一个数字
      const rolling = p === 0 || whole % unit === unit - 1;
      const pos = digit + (rolling ? frac : 0);
      const key = Math.round(pos * 1000);
      const s = strips[n - 1 - p];
      if (s.dataset.k === String(key)) continue;
      s.dataset.k = String(key);
      s.style.transform = `translate3d(0, ${-pos}em, 0)`;
    }
    shown = v;
  };
  set(start);
  return { el, set, get value() { return shown; } };
}

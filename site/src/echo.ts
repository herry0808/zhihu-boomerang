import { h, reduced, kicker, todayCN, fmtNum, asset } from './ui';
import { odometer } from './odometer';
import { copy, echoCache, SUGGESTED, SPOTS, topicById, type EchoResult } from './data';
import { store } from './store';
import type { ApiError } from '../../contract/types';
import { audio } from './audio';

const NOW_YEAR = 2026;
const firstYear = (label: string) => Number(label.match(/\d{4}/)?.[0] || NOW_YEAR - 10);
const fill = (s: string, m: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => m[k] ?? '');
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

async function fetchEcho(q: string): Promise<EchoResult | ApiError> {
  if (echoCache[q]) return echoCache[q];
  try {
    const r = await fetch(`/api/echo?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(60_000) });
    return await r.json();
  } catch {
    return { error: { code: 'UPSTREAM', message: copy.errors.UPSTREAM } };
  }
}

/** 任意话题：一整页往下滑。先选一次 → 从最早那几年一路滑到今天。
 *  背后始终是同一幅天空，往下滑镜头从日出那头慢慢升到晴空；每一段内容滑进来时浮现，滑走时淡出。 */
export function echoView(root: HTMLElement, q: string, nav: (h: string) => void) {
  const bar = h('div', { class: 'topbar' },
    h('a', { class: 'chip', href: '#/' }, '← 回到地图'),
    h('span', { class: 'chip' }, h('img', { src: asset('assets/boomerang.svg'), alt: '' }), '任意话题'),
  );
  // 背景：同一幅画，镜头随滚动从下往上移；几层很淡的色调按位置换着透出来（只动 transform / opacity）
  const sky = h('div', { class: 'ev-sky', style: { backgroundImage: `url("${asset('paint/c2-clouds.webp')}")` } });
  const tints = ['dawn', 'day', 'late'].map((k) => h('i', { class: `ev-tint ${k}` }));
  const bg = h('div', { class: 'ev-bg', 'aria-hidden': 'true' }, h('div', { class: 'ev-drift' }, sky), ...tints);
  const odo = odometer(NOW_YEAR);
  const yearBox = h('div', { class: 'ev-year', 'aria-hidden': 'true' }, odo.el, h('i', {}, '年'));
  const rail = h('div', { class: 'ev-rail', 'aria-hidden': 'true' });
  const flow = h('main', { class: 'ev' });
  root.append(bg, bar, rail, yearBox, flow);
  let alive = true;

  // 每一段是一个整屏高的“站”，里面的内容按它在屏幕里的位置浮现、淡出
  const stops: { sec: HTMLElement; inner: HTMLElement; year: number | null; o: number; heard?: boolean }[] = [];
  const stop = (year: number | null, cls: string, ...kids: (Node | string | null | false)[]) => {
    const inner = h('div', { class: 'ev-in' }, ...kids);
    const sec = h('section', { class: `ev-stop ${cls}` }, inner);
    stops.push({ sec, inner, year, o: -1 });
    flow.append(sec);
    return sec;
  };

  const input = h('input', { value: q, maxlength: 30, placeholder: '比如：AI 会取代翻译吗', 'aria-label': '话题' }) as HTMLInputElement;
  const status = h('div');
  const form = h('form', { class: 'searchbar', onsubmit: (e: Event) => { e.preventDefault(); const v = input.value.trim(); if (v.length < 2 || v.length > 30) { status.replaceChildren(h('p', { class: 'lead' }, copy.errors.BAD_REQUEST)); return; } nav(`#/echo?q=${encodeURIComponent(v)}`); } },
    input, h('button', { class: 'btn', type: 'submit' }, '查'));
  stop(null, 'head',
    kicker('任意话题 · 十年里的知乎', 'var(--rust)'),
    h('div', { class: 'big' }, q ? `「${q}」` : '说一个话题'),
    h('p', { class: 'lead' }, '我们去翻这几年知乎上的回答，看看大家的看法是怎么变的。'),
    form,
    status,
  );

  // ---------- 滚动：镜头、色调、年份、每段浮现 ----------
  let tick = 0;
  let raf = 0, lastYear = NaN, railDot: HTMLElement | null = null, railTop = 0, railH = 0;
  const anchors: { at: number; year: number }[] = [];
  function measure() {
    anchors.length = 0;
    const vh = innerHeight;
    for (const s of stops) if (s.year != null) anchors.push({ at: s.sec.offsetTop + s.sec.offsetHeight / 2 - vh / 2, year: s.year });
    const rr = rail.getBoundingClientRect();
    railTop = rr.top; railH = rr.height;
  }
  function yearAt(y: number) {
    if (!anchors.length) return NaN;
    if (y <= anchors[0].at) return anchors[0].year;
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1], b = anchors[i];
      if (y <= b.at) return a.year + (b.year - a.year) * ((y - a.at) / Math.max(1, b.at - a.at));
    }
    return anchors[anchors.length - 1].year;
  }
  function frame() {
    raf = 0;
    const vh = innerHeight, y = scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const p = clamp01(y / max);
    // 镜头：从画的底部（日出）升到顶部（晴空），顺带极轻地拉近
    const over = sky.offsetHeight - vh;
    sky.style.transform = `translate3d(0, ${-(1 - p) * over}px, 0) scale(${1.06 - 0.06 * p})`;
    tints[0].style.opacity = String(1 - clamp01(p / 0.4));
    tints[1].style.opacity = String(clamp01(p / 0.4) * (1 - clamp01((p - 0.7) / 0.3)));
    tints[2].style.opacity = String(clamp01((p - 0.7) / 0.3));
    for (const s of stops) {
      const r = s.sec.getBoundingClientRect();
      const cin = clamp01((vh * 0.94 - r.top) / (vh * 0.42));
      const cout = clamp01((r.bottom - vh * 0.06) / (vh * 0.42));
      const o = Math.round(Math.min(cin, cout) * 100) / 100;
      if (o === s.o) continue;
      // 每一段第一次浮现出来时，翻纸的一声
      if (o > 0.6 && !s.heard && s.year != null) { s.heard = true; audio.paper('flip'); }
      s.o = o;
      s.inner.style.opacity = String(o);
      s.inner.style.transform = `translate3d(0, ${((1 - cin) * 46 - (1 - cout) * 46).toFixed(1)}px, 0)`;
    }
    const v = yearAt(y);
    const shown = !Number.isNaN(v) && anchors.length > 0 && y > anchors[0].at - vh * 0.75;
    yearBox.classList.toggle('on', shown);
    rail.classList.toggle('on', shown);
    if (!Number.isNaN(v)) {
      odo.set(v);
      const yr = Math.floor(v + 0.001);
      if (yr !== lastYear) { if (!Number.isNaN(lastYear) && shown) audio.yearTick(p); lastYear = yr; }
      if (railDot && anchors.length > 1) {
        const f = clamp01((v - anchors[0].year) / Math.max(1, anchors[anchors.length - 1].year - anchors[0].year));
        railDot.style.transform = `translate3d(0, ${(f * railH).toFixed(1)}px, 0)`;
      }
    }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const onResize = () => { measure(); kick(); };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', onResize);
  scrollTo(0, 0);
  kick();

  if (!q) { input.focus(); return cleanup; }

  // 等待：刘看山在走，几句话轮着换
  const line = h('span', {}, copy.loading[0]);
  const img = h('img', { src: asset('assets/kanshan-walk-1.png'), alt: '' }) as HTMLImageElement;
  status.replaceChildren(h('div', { class: 'loading' }, img, line, h('span', { class: 'dots' }, '…')));
  let k = 0;
  tick = window.setInterval(() => { k++; img.src = asset(`assets/kanshan-walk-${(k % 2) + 1}.png`); if (k % 12 === 0) line.textContent = copy.loading[(k / 12) % copy.loading.length]; }, 160);

  fetchEcho(q).then((res) => {
    clearInterval(tick);
    if (!alive) return;
    if ('error' in res) return fail(res.error.code);
    guess(res);
  });

  function fail(code: ApiError['error']['code']) {
    const sugs = SUGGESTED.filter((s) => s !== q).sort((a, b) => Number(!!echoCache[b]) - Number(!!echoCache[a])).slice(0, 3);
    status.replaceChildren(
      h('p', { class: 'verdictline' }, copy.errors[code] || copy.errors.UPSTREAM),
      h('div', { class: 'prompt' }, '换一个试试'),
      h('div', { class: 'next-row', style: { marginTop: '0' } }, ...sugs.map((s) => h('button', { class: 'btn ghost', onclick: () => nav(`#/echo?q=${encodeURIComponent(s)}`) }, s))),
      h('div', { class: 'next-row' }, h('button', { class: 'btn', onclick: () => nav('#/') }, '回到地图，玩精选话题')),
    );
  }

  /* ---------- 先选一次，再往下滑 ---------- */
  function guess(r: EchoResult) {
    const g = r.guess;
    const papers = h('div', { class: 'guess' });
    const after = h('div');
    let picked = '';
    g.options.forEach((o) => {
      const p = h('button', { class: 'paper', type: 'button' }, o.text);
      p.addEventListener('click', () => {
        if (picked) return;
        picked = o.id;
        papers.querySelectorAll('.paper').forEach((x) => { x.classList.toggle('dim', x !== p); x.classList.toggle('chosen', x === p); });
        const same = o.id === g.majorityId;
        audio.paper('pick');
        audio.reveal(same ? 'win' : 'evolving');
        const maj = g.options.find((x) => x.id === g.majorityId)!;
        const first = firstYear(r.eras[0].label);
        after.replaceChildren(
          h('div', { class: 'verdictline' },
            fill(same ? copy.guess.same : copy.guess.different, { era: g.eraLabel }),
            same ? null : h('span', { style: { display: 'block', fontSize: '.6em', marginTop: '6px' } }, `那几年多数人觉得：${maj.text}`),
            h('small', {}, g.majorityNote),
          ),
          h('button', { class: 'ev-down', type: 'button', onclick: () => { audio.click('nav'); stops[1]?.sec.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); } },
            `往下滑，回到 ${first}`, h('span', {}, '↓')),
        );
        build(r, o.text);
      });
      papers.append(p);
    });
    status.replaceChildren(h('div', { class: 'prompt' }, g.question), papers, after);
  }

  /* ---------- 从最早那几年一路到今天 ---------- */
  function build(r: EchoResult, mine: string) {
    // 左边一条时间轴：每段一个刻度，今天在最下面
    const years = [...r.eras.map((e) => firstYear(e.label)), NOW_YEAR];
    railDot = h('b', { class: 'ev-dot' });
    rail.replaceChildren(h('i', { class: 'ev-line' }), ...years.map((y, i) => h('span', { style: { top: `${(i / (years.length - 1)) * 100}%` } }, String(y))), railDot);

    r.eras.forEach((e, i) => {
      stop(firstYear(e.label), 'era',
        kicker(`第 ${i + 1} 段 · 共 ${r.eras.length} 段`, 'var(--ink)'),
        h('div', { class: 'era-label' }, e.label.replace('—', '—​')),
        h('div', { class: 'mainstream' }, '这段时间，高赞的回答多半这么看', h('b', {}, e.mainstream)),
        e.minority ? h('div', { class: 'minority' }, h('small', {}, '也有少数人说'), e.minority) : null,
        // 原话卡片本身不跳转，只有“看原文”几个字是链接
        h('div', { class: 'ev-samples' }, ...e.samples.map((sm) => h('div', { class: 'ev-sample' },
          h('div', { class: 'qt' }, `“${sm.quote}”`),
          h('div', { class: 'meta' },
            h('span', {}, `${new Date(sm.createTime * 1000).getFullYear()} 年`),
            h('span', {}, `${fmtNum(sm.voteUpCount)} 赞`),
            h('span', {}, sm.editTime - sm.createTime > 86400 * 30 ? copy.editLabels.edited : copy.editLabels.original),
            h('a', { class: 'src', href: sm.url, target: '_blank', rel: 'noopener' }, '看原文 ↗'))))),
      );
    });

    const watchBox = h('div');
    const watchBtn = h('button', { class: 'btn sun', onclick: () => {
      audio.success();
      watchBtn.remove();
      store.addWatch({ query: q, text: mine, at: Date.now() });
      watchBox.replaceChildren(h('div', { class: 'watch' },
        h('div', { class: 'k' }, '保持关注 · 等结果出来'),
        h('div', { class: 't' }, `「${q}」`),
        h('div', { class: 'p' }, `我现在觉得：${mine}`),
        h('div', { class: 'f' }, fill(copy.watch.footer, { date: todayCN(), topic: q })),
      ));
      requestAnimationFrame(() => { measure(); kick(); });
    } }, copy.watch.button);
    const next = SPOTS.filter((c) => c.kind === 'topic').map((c) => topicById(c.id)!).find((t) => !store.done(t.id)) || topicById(SPOTS[0].id)!;
    stop(NOW_YEAR, 'today',
      kicker(`今天 · ${NOW_YEAR}`, 'var(--rust)'),
      h('div', { class: 'big' }, r.reality.summary),
      h('div', { class: 'ev-pair' },
        h('div', { class: 'ev-card' }, h('h5', {}, '看法是怎么变的'), h('p', {}, r.shift)),
        h('div', { class: 'ev-card' }, h('h5', {}, '今天的事实'), h('ul', { class: 'facts' }, ...r.reality.facts.map((f) => h('li', {}, f.text, h('a', { href: f.sourceUrl, target: '_blank', rel: 'noopener' }, `${f.sourceTitle}${f.publishTime ? ' · ' + f.publishTime : ''} ↗`))))),
      ),
      h('div', { class: 'next-row' }, watchBtn,
        h('button', { class: 'btn ghost', onclick: () => nav(`#/t/${next.id}`) }, `玩精选话题：回到 ${next.eraYear}`),
        h('button', { class: 'btn ghost', onclick: () => nav('#/') }, '回到地图')),
      watchBox,
      h('p', { class: 'disclaimer' }, r.disclaimer),
    );
    requestAnimationFrame(() => { measure(); kick(); });
  }

  function cleanup() {
    alive = false;
    clearInterval(tick);
    cancelAnimationFrame(raf);
    removeEventListener('scroll', kick);
    removeEventListener('resize', onResize);
    bar.remove(); bg.remove(); rail.remove(); yearBox.remove();
  }
  return cleanup;
}

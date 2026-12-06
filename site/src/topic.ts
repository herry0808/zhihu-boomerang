import { h, wait, reduced, stamp, kicker, todayCN, asset } from './ui';
import { paint, settle, sunset, timeTravel, countNum, shotStage, glide, deliver, type Shot, type Time } from './motion';
import { topicById, reveals, copy, SPOTS, type Topic, type RevealExtra } from './data';
import { store } from './store';
import { unlockTitle, tierOf, nextTier, stars, TIER_NAME, clauses, pickTitle, titleArt, type TitleInfo } from './title';
import type { TopicOption, Verdict } from '../../contract/types';
import { audio, type Mood } from './audio';

/** 隔了几年，用汉字写：6 → 六年，11 → 十一年 */
const yearsWord = (n: number) => {
  const d = '零一二三四五六七八九';
  return (n < 10 ? d[n] : n < 20 ? '十' + (n % 10 ? d[n % 10] : '') : String(n)) + '年';
};

const L = 'ABC';
const NOW_YEAR = 2026;
// 七章是一段连着的镜头。当年的草地和信箱 → 同一片草地，远处已起了城 → 山坡 → 黄昏的桥 → 夜里的街
const P = (n: string) => asset(`paint/${n}.webp`);
const MEADOW = P('meadow');
const MEADOW26 = P('meadow-2026');
// 草地这幅画里信箱的位置、远山（十年后长成城）的范围，都按原图像素
const MAILBOX = { x: 1487, y: 300 };
const SKYLINE = { x: 880, y: 0, w: 590, h: 228 };
const SHOTS: Shot[] = [
  { img: MEADOW, from: { x: -2, y: 2, s: 1.1 }, to: { x: -1, y: 0, s: 1.08 }, mx: 92, bx: 100, dark: true, fx: 'meadow' },
  { img: MEADOW26, from: { x: -1, y: 0, s: 1.08 }, to: { x: 1, y: -2, s: 1.12 }, mx: 92, bx: 100, dark: true, fx: 'meadow' },
  { img: P('c3-noon'), from: { x: 3, y: 3, s: 1.22 }, to: { x: -4, y: -3, s: 1.24 }, fx: 'noon' },
  { img: P('c4-dusk'), from: { x: 4, y: 2, s: 1.22 }, to: { x: 0, y: 0, s: 1.12 }, fx: 'dusk' },
  { img: P('c4-dusk'), from: { x: 0, y: 0, s: 1.12 }, to: { x: -4, y: 3, s: 1.24 }, fx: 'dusk' },
  { img: P('c5-night'), from: { x: 4, y: -3, s: 1.24 }, to: { x: 0, y: 0, s: 1.12 }, fx: 'night' },
  { img: P('c5-night'), from: { x: 0, y: 0, s: 1.12 }, to: { x: -3, y: 2, s: 1.2 }, fx: 'night' },
];
const verdictKind = (v: Verdict) => (v === 'confirmed' ? 'ok' : v === 'premise_changed' ? 'off' : 'neutral');

/** 一个话题：当年 → 快进 → 揭晓 → 当年的赞 → 想岔在哪 → 证据 → 看准卡 → 照回今天 */
/**
 * 一章放上来后就定住它的高度和内容起点：之后这章里多一行、少一行（把握按钮、揭晓内容、收拢的卡片），
 * 上面的字都不动，只往下长
 */
// 每章一屏装下：内容比屏幕高时，把这一章的内容按比例缩小（CSS zoom，上下留白不缩），不用再往下滚找按钮。
// 手机竖屏和窄屏照常上下滑，字不缩。
const fitsScreen = () => innerWidth >= 720 && innerWidth >= innerHeight;
function fit(s: HTMLElement) {
  s.style.removeProperty('--z');
  if (!fitsScreen()) return;
  const cs = getComputedStyle(s);
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const vh = innerHeight;
  // 缩小后换行会变，量三次逐步逼近
  let z = 1;
  for (let i = 0; i < 3; i++) {
    const need = s.scrollHeight;
    if (need <= vh + 1) return;
    z = Math.max(0.6, z * ((vh - pad) / (need - pad)) * 0.99);
    s.style.setProperty('--z', z.toFixed(3));
  }
}
function pin(s: HTMLElement) {
  if (!s.style.minHeight) fit(s);
  const first = [...s.children].find((c) => getComputedStyle(c).position !== 'absolute') as HTMLElement | undefined;
  if (!first) return;
  // offsetTop 不受进场动画的位移影响（.sec 是 position: relative）
  // 内容缩放过（--z）时 offsetTop 按缩放前算，要乘回去
  const z = parseFloat(s.style.getPropertyValue('--z')) || 1;
  const top = (first.offsetTop - parseFloat(getComputedStyle(first).marginTop || '0')) * z;
  s.style.minHeight = s.offsetHeight + 'px';
  s.style.justifyContent = 'flex-start';
  s.style.paddingTop = Math.max(0, top) + 'px';
}

let demoSeeded = false;

export function topicView(root: HTMLElement, id: string, nav: (h: string) => void) {
  const t = topicById(id);
  if (!t) { nav('#/'); return; }
  const x: RevealExtra | undefined = reveals[id];
  const O = t.options;
  const idx = (o: TopicOption) => L[O.indexOf(o)];
  const total = O.reduce((s, o) => s + o.voteUpCount, 0);
  const pct = (o: TopicOption) => Math.round((o.voteUpCount / total) * 100);
  const top = O.reduce((a, b) => (a.voteUpCount >= b.voteUpCount ? a : b));
  const win = O.find((o) => o.verdict === 'confirmed') || top;
  const ok = (o: TopicOption) => o.verdict === 'confirmed';

  let pick: TopicOption;
  let conf = '';

  const flow = h('main', { class: 'flow' });
  // 顶栏：七个章节一字排开，走到哪亮到哪，走过的可以点回去看
  const STEPS = ['当年', '揭晓', '当年的赞', '差在哪', '证据', '看准卡', '照回今天'];
  const steps = h('nav', { class: 'steps' }, ...STEPS.map((label, i) => h('button', { type: 'button', disabled: true, onclick: () => document.getElementById(`ch-${i}`)?.scrollIntoView({ behavior: 'smooth' }) }, h('i'), label)));
  const bar = h('div', { class: 'topbar' },
    h('a', { class: 'chip', href: '#/' }, '← 回到地图'),
    steps,
    h('span', { class: 'chip' }, h('img', { src: asset('assets/boomerang.svg'), alt: '' }), `${t.eraYear} → ${NOW_YEAR}`),
  );
  root.append(bar, flow);
  const CH_MOODS: Mood[] = ['dawn', 'dawn', 'noon', 'dusk', 'dusk', 'night', 'night'];
  const sfxTimers: number[] = [];
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const i = Number((e.target as HTMLElement).dataset.ch);
    steps.querySelectorAll('button').forEach((b, k) => b.classList.toggle('cur', k === i));
    audio.setMood(CH_MOODS[i] || 'night');
  }), { threshold: 0.45 });

  // 演示用：?demo=title 先替你走过 2 个别的话题，走完这一个就解锁一星称号卡；
  // ?demo=up 先走 5 个（走完升二星），?demo=all 只剩这一个（走完三星全收集）。打开链接时从头算，之后在这一页里接着玩不再重置
  const demo = { title: 2, up: 5, all: 99 }[new URLSearchParams(location.search).get('demo') || ''];
  if (demo && !demoSeeded) {
    demoSeeded = true;
    store.reset();
    SPOTS.filter((c) => c.kind === 'topic' && c.id !== id).slice(0, demo).forEach((c, k) => {
      if (!store.done(c.id)) store.setDone(c.id, { pick: 'demo', ok: k % 3 !== 2, conf: '八成', at: Date.now() });
    });
  }
  let chapter = 0;
  const stage: ReturnType<typeof shotStage> | null = shotStage(flow);
  stage?.preload(SHOTS.map((x) => x.img));
  // 七章按一天排：当年是清晨，揭晓是正午，照回今天已是深夜
  const sec = (time: Time, ...kids: (Node | string | null | false)[]) => {
    const i = chapter++;
    const s = h('section', { class: 'sec screen enter', id: `ch-${i}`, 'data-ch': i }, ...kids);
    paint(s, time);
    if (stage) stage.add(s, SHOTS[i]);
    const b = steps.children[i] as HTMLButtonElement | undefined;
    if (b) { b.disabled = false; b.classList.add('on'); }
    seen.observe(s);
    return s;
  };
  const push = async (s: HTMLElement, ms?: number) => {
    flow.append(s);
    // 这一章用到的字体还在下载时量出来的高度不准，等字体到了再量
    void s.offsetHeight;
    await document.fonts.ready;
    pin(s);
    await wait(30);
    if (stage) await glide(s, ms);
    else s.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  };
  // 按钮点过就淡掉、位置留着：这一章不会因为少了一行而整体挪动
  const nextBtn = (label: string, fn: () => void, cls = 'btn') => {
    const row = h('div', { class: 'next-row' });
    const b = h('button', { class: cls, onclick: () => { row.classList.add('used'); b.disabled = true; fn(); } }, label, h('span', { class: 'arr' }, '→'));
    row.append(b);
    return row;
  };

  /* ---------- 1 当年 ---------- */
  function era() {
    const papers = h('div', { class: 'papers live' });
    O.forEach((o, i) => {
      const p = h('button', { class: 'paper', type: 'button' },
        h('div', { class: 'tag' }, L[i]),
        h('div', { class: 'st' }, o.stance),
        h('div', { class: 'qt' }, o.quote + '”'),
        h('div', { class: 'up' }, `当年 ${o.voteUpCount} 赞`),
      );
      p.addEventListener('click', () => choose(o, p));
      papers.append(p);
    });
    const confBox = h('div', { class: 'conf-slot' });
    function choose(o: TopicOption, p: HTMLElement) {
      if (!papers.classList.contains('live')) return;
      audio.paper('pick');
      pick = o;
      pin(s0);
      papers.querySelectorAll('.paper').forEach((x) => x.classList.toggle('dim', x !== p));
      papers.querySelectorAll('.paper').forEach((x) => x.classList.toggle('chosen', x === p));
      confBox.replaceChildren(h('div', { class: 'conf' },
        h('span', {}, `押 ${idx(o)}。你有几成把握？`),
        ...['五成', '八成', '十成'].map((c) => h('button', { type: 'button', onclick: () => { audio.conf(c); conf = c; papers.classList.remove('live'); confBox.replaceChildren(); go(); } }, c)),
      ));
      confBox.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    async function go() {
      store.setDone(t!.id, { pick: pick.id, ok: ok(pick), conf, at: Date.now() });
      if (!stage) { if (await timeTravel(t!.eraYear, NOW_YEAR)) reveal(); return; }
      // 押的那张纸收成一道光，飞进草地尽头的信箱；信箱不动，远处平地起高楼，日夜轮转到今天
      const chosen = papers.querySelector<HTMLElement>('.paper.chosen')!;
      const r = chosen.getBoundingClientRect();
      const box = stage.point(MEADOW, MAILBOX.x, MAILBOX.y) || { x: innerWidth * 0.86, y: innerHeight * 0.3 };
      chosen.classList.add('fold');
      await deliver({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, box, null);
      if (!s0.isConnected) return;
      s0.classList.add('tl-hide');
      document.documentElement.classList.add('tl-lock');
      await stage.timelapse({ img: MEADOW, next: MEADOW26, region: SKYLINE, box: MAILBOX, from: t!.eraYear, to: NOW_YEAR });
      document.documentElement.classList.remove('tl-lock');
      if (!s0.isConnected) return;
      await reveal();
      s0.classList.remove('tl-hide');
      chosen.classList.remove('fold');
    }
    const s0 = sec('dawn',
      kicker(`知乎 · ${t!.category}`, 'var(--rust)'),
      h('div', { class: 'era-year' }, String(t!.eraYear)),
      h('p', { class: 'hook' }, t!.hook),
      h('a', { class: 'question', href: t!.questionUrl, target: '_blank', rel: 'noopener', style: { display: 'block', textDecoration: 'none' } }, t!.question),
      h('div', { class: 'prompt' }, '用今天的眼光猜一猜：哪条说中了？'),
      papers,
      confBox,
    );
    flow.append(s0);
    fit(s0);
    void document.fonts.ready.then(() => { if (!s0.style.minHeight) fit(s0); });
  }

  /* ---------- 2 揭晓：三张纸一起盖章 ---------- */
  async function reveal() {
    let head: string, say: string;
    if (ok(pick)) {
      head = conf === '五成' ? '<em>猜中了，</em><br>还说只有五成把握。' : '<em>猜中了。</em>';
      say = `眼光不错。当年只有 <b>${pct(pick)}%</b> 的赞投给了它。`;
    } else if (pick.verdict === 'evolving') {
      head = '<em>还没有定论。</em>';
      say = `你押的这条，说的事还在发生，${yearsWord(NOW_YEAR - t!.eraYear)}还不够看清。已经被现实印证的，是 <b>${idx(win)}</b>。`;
    } else {
      head = conf === '十成' ? '<em>十成把握，</em><br>还是看走眼了。' : '<em>没猜中。</em>';
      say = pick === top ? `当年 <b>${pick.voteUpCount}</b> 个赞投给了这条，今天算你一个。` : `这条当年也只有 <b>${pick.voteUpCount}</b> 赞。说中的是 <b>${idx(win)}</b>。`;
    }
    const papers = h('div', { class: 'papers stamped' });
    const outcome = ok(pick) ? 'win' : pick.verdict === 'evolving' ? 'evolving' : 'miss';
    const queueStamps = () => {
      audio.reveal(outcome);
      O.forEach((o, i) => {
        sfxTimers.push(window.setTimeout(() => { if (flow.isConnected) audio.stamp(verdictKind(o.verdict)); }, 500 + i * 350));
      });
    };
    O.forEach((o, i) => {
      const st = stamp(copy.verdictLabels[o.verdict], verdictKind(o.verdict));
      st.style.animationDelay = `${0.5 + i * 0.35}s`;
      // 整张纸不是链接，只有“看原文”几个字跳知乎，免得一点就跑出去
      papers.append(h('div', { class: `paper${o === pick ? ' chosen' : ''}` },
        st,
        h('div', { class: 'tag' }, L[i] + (o === pick ? ' · 你押的' : '')),
        h('div', { class: 'st' }, o.stance),
        h('div', { class: 'qt' }, o.quote + '”'),
        h('div', { class: 'up' }, `${o.showName ? o.authorName + ' · ' : ''}当年 ${o.voteUpCount} 赞 · `, h('a', { class: 'src', href: o.answerUrl, target: '_blank', rel: 'noopener' }, '看原文 ↗')),
      ));
    });
    const content = [
      h('div', { class: 'huge', html: head }),
      h('p', { class: 'lead', html: say }),
      h('div', { style: { marginTop: '40px' } }, papers),
      nextBtn('当年大家都押了哪条？', votes),
    ];
    if (!stage || reduced()) { queueStamps(); push(sec('noon', kicker(`${NOW_YEAR} · 揭晓`), ...content)); return; }
    // 镜头还在同一片草地上滑下来；信箱一亮，回信飞出来落到这里，揭晓。
    // 揭晓的内容先占好位置（看不见），回信落下后原地浮现，标题不会被挤得跳一下
    const body = h('div', { class: 'reveal-in wait' }, ...content);
    const s = sec('noon', kicker(`${NOW_YEAR} · 回信到了`), body);
    // 镜头还没停稳就让信箱亮起来，回信正好落在停稳后的标题下面，中间不空等
    const sliding = push(s, 1100);
    await wait(700);
    if (!s.isConnected) return;
    const y1 = Math.min(s.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight);
    const k = s.querySelector('.kicker')!.getBoundingClientRect();
    const land = { x: k.left + 70, y: k.bottom + 70 - (y1 - scrollY) };
    const box = stage.point(MEADOW26, MAILBOX.x, MAILBOX.y);
    if (box) await deliver(box, box, land, true);
    await sliding;
    body.classList.remove('wait');
    if (s.isConnected) queueStamps();
  }

  /* ---------- 3 当年的赞投给了谁 ---------- */
  function votes() {
    const bars = h('div', { class: 'bars' }, ...O.map((o) => h('div', { class: `bar${ok(o) ? ' win' : ''}${o === pick ? ' mine' : ''}` },
      h('div', { class: 'lab' }, h('span', {}, `${idx(o)}. ${o.stance}`), h('b', {}, countNum(o.voteUpCount), ' 赞')),
      h('div', { class: 'trk' }, h('div', { class: 'fil', 'data-w': pct(o) })),
    )));
    const title = ok(top)
      ? `当年赞最多的那条，<em>说中了</em>。`
      : `当年 <em>${pct(top)}%</em> 的赞，<br>投给了没说中的那条。`;
    const s = sec('after',
      kicker('当年的赞，投给了谁', 'var(--rust)'),
      h('div', { class: 'big', html: title }),
      h('div', { class: 'bento' },
        h('div', { class: 'card c8' }, h('h5', {}, `${t!.eraYear} 年 · 三种说法的赞数`), bars),
        h('div', { class: 'card c4' },
          h('h5', {}, '说中的那条'),
          h('div', { class: 'num' }, countNum(pct(win)), h('small', {}, '%')),
          h('div', { class: 'cap' }, `当年只拿到这么多赞`),
          h('div', { class: 'sub' }, `${idx(win)}. ${win.stance}`),
        ),
      ),
      nextBtn(ok(pick) ? '我是怎么想对的？' : '差在哪一步？', thread),
    );
    settle(s);
    push(s);
  }

  /* ---------- 4 想岔在哪：一条思路线，到“多问一句”那里拐弯 ---------- */
  function thread() {
    const wrong = O.filter((o) => !ok(o)).sort((a, b) => b.voteUpCount - a.voteUpCount);
    const from = ok(pick) ? wrong[0] : pick;
    const fromLabel = ok(pick) ? `当年赞最多的 ${idx(from)}，这样想` : `你押的 ${idx(from)}，当年这样想`;
    const beats: { c: string; lb: string; tx: string }[] = [
      { c: '', lb: fromLabel, tx: x?.options[from.id]?.how || `${from.reasoning}：${from.stance}。` },
      { c: 'bad', lb: from.verdict === 'evolving' ? '可它还没被证明' : '可它漏看了', tx: x?.options[from.id]?.miss || from.verdictNote },
    ];
    if (x?.ask) beats.push({ c: 'good ask', lb: ok(pick) ? `你和 ${idx(win)} 一样，多问了一句` : `${idx(win)} 多问了一句`, tx: x.ask });
    beats.push({ c: 'good', lb: x?.ask ? '于是答案变成' : `说中的 ${idx(win)}，${win.reasoning}`, tx: x?.options[win.id]?.how || win.stance + '。' });
    beats.push({ c: 'good end', lb: `${yearsWord(NOW_YEAR - t!.eraYear)}后`, tx: x?.after || win.verdictNote });
    const th = h('div', { class: 'thread h' }, ...beats.map((b, k) => h('div', { class: `beat ${b.c}`, style: { animationDelay: `${0.2 + k * 0.32}s` } },
      h('div', { class: 'lb' }, b.lb), h('div', { class: 'tx' }, b.tx))));
    th.style.setProperty('--n', String(beats.length));
    const head = ok(pick) ? '你没跟着<br>赞最多的那条走。' : x?.ask ? '差的，<br>就是<em>多问一句</em>。' : '两种想法，<br>差在<em>这一步</em>。';
    push(sec('dusk',
      kicker('同一个问题，两种想法', 'var(--ink)'),
      h('div', { class: 'big', html: head }),
      th,
      nextBtn('拿什么证明？', proof),
    ));
    requestAnimationFrame(() => {
      const turn = th.querySelector<HTMLElement>('.good');
      if (turn) th.style.setProperty('--cut', turn.offsetLeft - 14 + 'px');
    });
  }

  /* ---------- 5 证据 ---------- */
  function proof() {
    const src = t!.reality.facts[0];
    const nums = x?.proof?.numbers || [];
    const bento = h('div', { class: 'bento' },
      ...nums.map((n) => h('div', { class: 'card c4' }, h('div', { class: 'num' }, countNum(n.value), h('small', {}, n.unit)), h('div', { class: 'cap' }, n.label))),
      h('div', { class: `card c${nums.length ? 7 : 12}` }, h('h5', {}, '今天的事实'),
        h('ul', { class: 'facts' }, ...t!.reality.facts.map((f) => h('li', {}, f.text, h('a', { href: f.sourceUrl, target: '_blank', rel: 'noopener' }, `${f.sourceTitle}${f.publishTime ? ' · ' + f.publishTime : ''} ↗`))))),
      h('div', { class: `card c${nums.length ? 5 : 12}` }, h('h5', {}, '三条说法各自怎么判的'),
        h('ul', { class: 'facts' }, ...O.map((o) => h('li', { style: { borderColor: ok(o) ? 'var(--green)' : o.verdict === 'evolving' ? '#8a8577' : 'var(--rust)' } }, h('b', {}, `${idx(o)} · ${copy.verdictLabels[o.verdict]}　`), o.verdictNote)))),
    );
    const s = sec('plum',
      kicker(src.sourceTitle.replace(/（.*?）/, ''), 'var(--sun)'),
      h('div', { class: 'big' }, x?.proof?.title || t!.reality.summary),
      bento,
      x?.hook ? h('a', { class: 'linkcard', href: x.hook.url, target: '_blank', rel: 'noopener' }, h('div', {}, h('b', {}, x.hook.text), h('small', {}, x.hook.sub)), h('span', { class: 'go' }, '↗')) : null,
      nextBtn('收下这张看准卡', card),
    );
    settle(s);
    push(s);
  }

  /* ---------- 6 看准卡 ---------- */
  function methodText() {
    if (x?.method) return x.method;
    const s = t!.lesson.split(/(?<=。)/).find((p) => /不如|别问|与其/.test(p));
    return (s || t!.lesson.split(/(?<=。)/).pop() || '').replace(/^.*?与其/, '与其');
  }
  function card() {
    const kind = ok(pick) ? 'gold' : 'silver';
    const cards = store.cards();
    const topicCount = SPOTS.filter((c) => c.kind === 'topic').length;
    const mine = cards.findIndex((c) => c.id === t!.id);
    const m = h('div', { class: `mcard ${kind}` }, h('div', { class: 'in' },
      h('div', { class: 'face front' }, h('b', {}, '点一下，翻开看准卡'), '当年说中的人，是怎么想的'),
      h('div', { class: 'face back' },
        h('div', { class: 'k' }, ok(pick) ? '金卡 · 押中所得' : '银卡 · 偷师所得'),
        h('div', { class: 't' }, ...methodText().split('\n').flatMap((line, i) => [i ? h('br') : null, ...clauses(line).map((c) => h('span', {}, c))])),
        h('div', { class: 'f' }, `${t!.eraYear} 年说中的那位，就是这么想的`),
      )));
    let flipped = false;
    const flipOnce = () => {
      if (flipped) return;
      flipped = true;
      m.classList.add('flip');
      if (flow.isConnected) audio.methodCard(kind);
    };
    m.addEventListener('click', flipOnce);
    sfxTimers.push(window.setTimeout(flipOnce, 1100));
    const golds = cards.filter((c) => c.kind === 'gold').length;
    const tid = pickTitle(cards);
    const prof = copy.profiles.find((p) => p.id === tid)!;
    const unlocked = cards.length >= 3;
    // 卡位只分有卡、没卡：哪一格升星由称号面板上的“再走几个话题升到几星”来说
    const tier = tierOf(cards.length, topicCount), nx = nextTier(cards.length, topicCount);
    const slotsEl = h('div', { class: 'slots' }, ...Array.from({ length: topicCount }, (_, i) =>
      h('i', { class: `${cards[i]?.kind || ''}${i === mine ? ' new' : ''}` }, cards[i] ? '' : '?')));
    const info = (fresh: TitleInfo['fresh']): TitleInfo => ({ id: tid, title: prof.title, text: prof.text, cards, slots: topicCount, fresh, bg: titleArt(tid),
      from: fresh === 'again' ? [] : Array.from(slotsEl.children).slice(0, cards.length) as HTMLElement[] });
    const before = store.title();
    const fresh: TitleInfo['fresh'] | null = !unlocked ? null : !before.title ? 'new' : before.title !== prof.title ? 'changed' : tier > before.tier ? 'up' : null;
    if (unlocked) store.setTitle(prof.title, tier);
    const s6 = sec('night',
      h('div', { class: 'split' },
      h('div', {},
      kicker(`看准卡 · 第 ${mine + 1} 张`, 'var(--sun)'),
      h('div', { class: 'big', html: ok(pick) ? `${NOW_YEAR - t!.eraYear} 年前的回旋镖，<br><em>这次没能打中你</em>。` : '挨了一记回旋镖，<br><em>顺手捡走一句思路</em>。' }),
      m),
      h('div', {},
      h('div', { class: 'album' },
        slotsEl,
        unlocked ? null : h('div', {}, h('div', { class: 'at' }, `再走 ${3 - cards.length} 个话题，翻开你的称号`), h('div', { class: 'titles' }, ...copy.profiles.map((p) => h('span', {}, p.title)))),
      ),
      unlocked ? h('div', { class: `profile t${tier}` }, h('div', { class: 'kicker' }, `走过 ${cards.length} 个话题 · 金卡 ${golds} 张`),
        h('div', { class: 'pt' }, prof.title, h('span', { class: 'pstar', title: `${TIER_NAME[tier]}称号卡` }, stars(tier))), h('p', {}, ...clauses(prof.text).map((c) => h('span', {}, c))),
        h('p', { class: 'goal' }, nx ? `再走 ${nx.left} 个话题，称号卡升到${TIER_NAME[nx.tier]}；押得越多，称号越准。` : `${topicCount} 个话题全走完，三星称号卡到手。`),
        h('button', { class: 'btn sun see', type: 'button', onclick: () => unlockTitle(info('again')) }, '看我的称号卡', h('span', { class: 'arr' }, '→'))) : null,
      )),
      nextBtn(`${yearsWord(NOW_YEAR - t!.eraYear)}前他们站在这里，今天轮到你`, today, 'btn sun'),
    );
    push(s6).then(async () => {
      if (!fresh) return;
      await wait(1700);
      if (s6.isConnected) unlockTitle(info(fresh));
    });
  }

  /* ---------- 7 照回今天：三张收成一张，可以再展开 ---------- */
  function today() {
    const camps = x?.todayCamps || [];
    const after = h('div', { class: 'after' });
    const nextTopic = SPOTS.filter((c) => c.kind === 'topic' && c.id !== t!.id).map((c) => topicById(c.id)!).find((tp) => !store.done(tp.id));
    const exits = h('div', { class: 'next-row' },
      nextTopic ? h('button', { class: 'btn sun', onclick: () => nav(`#/t/${nextTopic.id}`) }, `下一站：回到 ${nextTopic.eraYear}`, h('span', { class: 'arr' }, '→')) : null,
      h('button', { class: 'btn ghost', onclick: () => nav('#/') }, '回到地图'),
    );
    const zhihu = h('a', { class: 'linkcard', href: t!.today.hotUrl, target: '_blank', rel: 'noopener' },
      h('div', {}, h('b', {}, '去知乎看今天的人怎么吵'), h('small', {}, '你也可以写一条，十年后被照回的就是你')), h('span', { class: 'go' }, '↗'));
    const s = sec('midnight',
      kicker(`照回今天 · ${NOW_YEAR}`, 'var(--sun)'),
      h('div', { class: 'big' }, t!.today.hotQuestion),
      h('p', { class: 'lead' }, camps.length ? '这一次，你就是“当年的人”。谁说中了，要等时间来答。你押哪条？' : t!.today.text),
    );
    sunset(s);
    if (!camps.length) {
      s.append(zhihu, exits);
      push(s);
      return;
    }
    const deck = h('div', { class: 'deck row' });
    const cards = camps.map((c, i) => {
      const el = h('button', { class: 'tcard', type: 'button' },
        h('div', { class: 'st' }, c.stance),
        h('div', { class: 'qt' }, `“${c.quote}”`),
        h('div', { class: 'meta' }, h('span', {}, `${c.date} · ${c.voteUpCount} 赞`), h('a', { href: c.url, target: '_blank', rel: 'noopener', onclick: (e: Event) => e.stopPropagation() }, '看原文 ↗')),
      );
      el.addEventListener('click', () => collapse(i));
      deck.append(el);
      return el;
    });
    const seal = h('div', { class: 'seal' });
    deck.append(seal);
    const reopen = h('button', { class: 'reopen', type: 'button', onclick: () => expand() }, '↺ 再看看这 3 条');
    after.append(reopen, zhihu, exits);
    s.append(deck, after);
    settle(s, { land: '.deck.row > .tcard' });
    push(s);

    let busy = false;
    // 收拢、展开时这一屏只许变高不许变矮：变矮会让页面到底后整屏往下跳
    const hold = () => { s.style.minHeight = Math.max(parseFloat(s.style.minHeight) || 0, s.offsetHeight) + 'px'; };
    const ease = 'cubic-bezier(.4,0,.2,1)';
    const fanOf = (c: HTMLElement, k: number, i: number) => {
      // 三张并排时往中间那张收；手机上竖着排，往最上面那张收（封存卡就出现在那里）
      const to = cards[0].offsetTop !== cards[cards.length - 1].offsetTop ? cards[0] : cards[1] || cards[0];
      return `translate(${to.offsetLeft - c.offsetLeft}px, ${to.offsetTop - c.offsetTop}px) rotate(${k === i ? 0 : k < i ? -4 : 4}deg) scale(${k === i ? 1 : 0.94})`;
    };
    async function collapse(i: number) {
      if (busy) return; busy = true;
      audio.paper('stack');
      hold();
      cards.forEach((c) => c.classList.toggle('on', c === cards[i]));
      const camp = camps[i];
      store.addWatch({ query: t!.id, text: camp.stance, at: Date.now() });
      seal.replaceChildren(
        h('div', { class: 'k' }, '封存你的判断 · 十年后揭晓'),
        // 按意群断行：日期和“押了”、引号里的分句都不从中间拆开
        h('div', { class: 't' }, h('span', {}, `我在 ${todayCN()}`), h('span', {}, '押了：'), h('br'), ...clauses(`“${camp.stance}”`).map((c) => h('span', {}, c))),
        h('div', { class: 'q' }, ...clauses(`“${camp.quote}”`).map((c) => h('span', {}, c))),
        h('div', { class: 'f' }, `${NOW_YEAR + 10} 年，回旋镖会回来找你。`),
      );
      seal.style.display = 'block'; seal.style.visibility = 'hidden';
      const sh = seal.offsetHeight;
      // 卡片自己的高度先定住，外面那一层变矮时卡里的字不会跟着挤
      cards.forEach((c) => { c.style.height = c.offsetHeight + 'px'; c.style.alignSelf = 'start'; });
      deck.style.height = deck.offsetHeight + 'px';
      deck.classList.add('moving');
      // 一口气做完：三张往中间收拢、叠起，叠好的那一沓翻过去，背面就是封存卡
      const anims = cards.map((c, k) => c.animate([
        { transform: 'none', opacity: 1, easing: ease },
        { transform: fanOf(c, k, i), opacity: 1, offset: 0.64, easing: 'cubic-bezier(.5,0,.9,.4)' },
        { transform: `${fanOf(c, k, i)} rotateY(90deg)`, opacity: k === i ? 1 : 0 },
      ], { duration: 900, delay: k === i ? 0 : 50, fill: 'forwards' }));
      setTimeout(() => { deck.style.transition = `height .55s ${ease}`; deck.style.height = Math.max(sh, 10) + 'px'; }, 560);
      await anims[i].finished;
      cards.forEach((c) => (c.style.visibility = 'hidden'));
      seal.style.visibility = 'visible';
      await seal.animate([
        { transform: 'translateX(-50%) rotateY(-90deg)' },
        { transform: 'translateX(-50%) rotateY(0deg)' },
      ], { duration: 380, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }).finished;
      audio.success();
      deck.classList.remove('moving');
      after.style.display = 'block'; void after.offsetHeight; after.classList.add('show');
      // 封存卡下面长出的出口按钮如果在屏幕外，镜头自己往下带一点，不用手动去滚
      if (after.getBoundingClientRect().bottom > innerHeight - 16) after.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'end' });
      busy = false;
    }
    async function expand() {
      if (busy) return; busy = true;
      audio.paper('fan');
      hold();
      after.classList.remove('show');
      deck.classList.add('moving');
      await seal.animate([
        { transform: 'translateX(-50%) rotateY(0deg)' },
        { transform: 'translateX(-50%) rotateY(90deg)' },
      ], { duration: 220, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' }).finished;
      seal.style.display = 'none'; after.style.display = 'none';
      seal.getAnimations().forEach((a) => a.cancel());
      deck.style.transition = ''; deck.style.height = '';
      cards.forEach((c) => (c.style.visibility = 'visible'));
      const sel = cards.findIndex((c) => c.classList.contains('on'));
      const anims = cards.map((c, k) => c.animate([
        { transform: `${fanOf(c, k, sel)} rotateY(90deg)`, opacity: k === sel ? 1 : 0, easing: 'cubic-bezier(.1,.6,.5,1)' },
        { transform: fanOf(c, k, sel), opacity: 1, offset: 0.3, easing: ease },
        { transform: 'none', opacity: 1 },
      ], { duration: 820, fill: 'forwards' }));
      await Promise.all(anims.map((a) => a.finished));
      anims.forEach((a) => a.cancel());
      cards.forEach((c) => { c.style.height = ''; c.style.alignSelf = ''; });
      deck.classList.remove('moving');
      busy = false;
    }
  }

  // 窗口大小变了（手机转屏）就按新尺寸重新定一次
  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = window.setTimeout(() => flow.querySelectorAll<HTMLElement>(':scope > .sec').forEach((x) => { if (!x.style.minHeight) { fit(x); return; } x.style.minHeight = x.style.justifyContent = x.style.paddingTop = ''; x.style.removeProperty('--z'); pin(x); }), 200); };
  addEventListener('resize', onResize);
  era();
  return () => { seen.disconnect(); bar.remove(); stage?.destroy(); clearTimeout(rt); sfxTimers.forEach(clearTimeout); removeEventListener('resize', onResize); };
}

import { asset } from './ui';
/** 全站音频引擎：Web Audio API 零外部资源合成柔和背景音乐 + 交互音效 + 静音开关 */
export type Mood = 'splash' | 'river' | 'dawn' | 'noon' | 'dusk' | 'night';

const MUTE_KEY = 'boomerang.mute';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* 无痕模式忽略 */
  }
}

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

let muted = readMuted();
let installed = false;
let unlocked = false;
let mood: Mood = 'river';
let btnEl: HTMLButtonElement | null = null;
let lastSfxAt = 0;
const cooldowns: Record<string, number> = {};

function getAudioCtor(): (new () => AudioContext) | null {
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return g.AudioContext || g.webkitAudioContext || null;
}

function ensureCtx(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = getAudioCtor();
  if (!Ctor) return null;
  try {
    const c = new Ctor();
    const master = c.createGain();
    master.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.18;

    const sfx = c.createGain();
    sfx.gain.value = 0.55;
    sfx.connect(master);

    master.connect(comp);
    comp.connect(c.destination);

    // 2 秒柔和粉红+白混合噪声，供纸声、风声、印章复用
    const len = Math.floor(c.sampleRate * 2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 0.45));
    }

    ctx = c;
    masterGain = master;
    sfxGain = sfx;
    noiseBuf = buf;
    return c;
  } catch {
    return null;
  }
}

// ---------- 背景音乐：开场曲完整放一遍（开屏和刚进街区），之后换主曲；换曲先淡出旧的再淡入新的，不叠在一起 ----------
type Track = 'intro' | 'main';
const TRACKS: Record<Track, { src: string; vol: number }> = {
  intro: { src: 'assets/audio/opening.mp3', vol: 0.5 },
  main: { src: 'assets/audio/main-bgm.mp3', vol: 0.32 },
};
const players: Partial<Record<Track, HTMLAudioElement>> = {};
let fadeTimer = 0;
let introDone = false;
const trackFor = (m: Mood): Track => (!introDone && (m === 'splash' || m === 'river') ? 'intro' : 'main');
function player(t: Track) {
  let el = players[t];
  if (!el) {
    el = new Audio(asset(TRACKS[t].src));
    el.loop = t === 'main';
    el.preload = 'auto';
    el.volume = 0;
    if (t === 'intro') el.addEventListener('ended', () => { introDone = true; syncBgm(); });
    players[t] = el;
  }
  return el;
}
function syncBgm() {
  if (mood !== 'splash' && mood !== 'river') introDone = true;
  const on = unlocked && !muted && !document.hidden;
  if (document.hidden) { Object.values(players).forEach((el) => { el!.pause(); el!.volume = 0; }); return; }
  if (on) player(trackFor(mood));
  if (fadeTimer) return;
  const stepMs = 50;
  const run = () => {
    let busy = false;
    const live = unlocked && !muted && !document.hidden;
    const want = trackFor(mood);
    const all = Object.keys(players) as Track[];
    // 别的曲子还没退干净，先只淡出，不淡入新的
    const clearing = all.some((t) => t !== want && players[t]!.volume > 0.001);
    all.forEach((t) => {
      const el = players[t]!;
      const target = live && t === want && !clearing ? TRACKS[t].vol : 0;
      if (target > 0 && el.paused && !(t === 'intro' && introDone)) el.play().catch(() => {});
      const d = target - el.volume, max = (TRACKS[t].vol * stepMs) / (target > el.volume ? 1500 : 700);
      if (Math.abs(d) > 0.001) { el.volume = Math.max(0, Math.min(1, el.volume + Math.sign(d) * Math.min(Math.abs(d), max))); busy = true; }
      if (target === 0 && el.volume <= 0.001 && !el.paused) { el.pause(); if (t === 'intro' && introDone) el.currentTime = 0; }
    });
    fadeTimer = busy || clearing ? window.setTimeout(run, stepMs) : 0;
  };
  run();
}

let unlockedAt = 0;
function unlock() {
  unlocked = true;
  unlockedAt = performance.now();
  updateBtnUi();
  const c = ensureCtx();
  if (!c || !masterGain) return;
  if (c.state === 'suspended') {
    c.resume().catch(() => {});
  }
  const now = c.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(masterGain.gain.value, now);
  masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.25);
  syncBgm();
}

function canPlay(tag?: string, cdMs = 0): boolean {
  if (muted || !unlocked || document.hidden) return false;
  const c = ensureCtx();
  if (!c || !sfxGain) return false;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const nowMs = performance.now();
  if (tag && cdMs > 0) {
    const prev = cooldowns[tag] || 0;
    if (nowMs - prev < cdMs) return false;
    cooldowns[tag] = nowMs;
  }
  lastSfxAt = nowMs;
  return true;
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; endFreq?: number; amp?: number; attack?: number; delay?: number; cutoff?: number } = {},
) {
  if (!ctx || !sfxGain) return;
  const c = ctx;
  const t = c.currentTime + (opts.delay || 0);
  const atk = opts.attack ?? 0.008;
  const amp = opts.amp ?? 0.18;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (opts.cutoff) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.cutoff, t);
    osc.connect(f);
    f.connect(g);
  } else {
    osc.connect(g);
  }
  g.connect(sfxGain);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noiseBurst(
  dur: number,
  opts: { freq?: number; endFreq?: number; q?: number; type?: BiquadFilterType; amp?: number; attack?: number; delay?: number; offset?: number } = {},
) {
  if (!ctx || !sfxGain || !noiseBuf) return;
  const c = ctx;
  const t = c.currentTime + (opts.delay || 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const flt = c.createBiquadFilter();
  flt.type = opts.type ?? 'bandpass';
  flt.frequency.setValueAtTime(opts.freq ?? 1200, t);
  if (opts.endFreq) {
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), t + dur);
  }
  flt.Q.value = opts.q ?? 1.2;
  const g = c.createGain();
  const atk = opts.attack ?? 0.008;
  const amp = opts.amp ?? 0.18;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt);
  flt.connect(g);
  g.connect(sfxGain);
  const startOff = opts.offset ?? Math.random() * 0.8;
  src.start(t, startOff, dur + 0.03);
}

function updateBtnUi() {
  if (!btnEl) return;
  const off = muted || !unlocked;
  btnEl.classList.toggle('muted', off);
  btnEl.classList.toggle('locked', !muted && !unlocked);
  btnEl.setAttribute('aria-pressed', String(off));
  btnEl.setAttribute('aria-label', off ? '开启音效与背景音乐' : '关闭音效与背景音乐');
  btnEl.title = off ? '点一下开启声音' : '声音已开 · 点击静音';
  btnEl.innerHTML = off
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
}

function setMuted(next: boolean) {
  muted = next;
  writeMuted(muted);
  updateBtnUi();
  const c = ctx;
  if (c && masterGain) {
    if (!muted && c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.18);
  }
  syncBgm();
  if (!muted && unlocked) audio.click('soft');
}

export const audio = {
  setMood(next: Mood) {
    if (mood === next) return;
    mood = next;
    syncBgm();
  },

  click(kind: 'primary' | 'soft' | 'nav' = 'soft') {
    if (!canPlay('click', 35)) return;
    if (kind === 'primary') {
      tone(520, 0.075, { type: 'triangle', endFreq: 380, amp: 0.16, attack: 0.004 });
      tone(780, 0.06, { type: 'sine', amp: 0.08, delay: 0.015 });
    } else if (kind === 'nav') {
      tone(620, 0.06, { type: 'sine', endFreq: 480, amp: 0.11, attack: 0.004 });
    } else {
      tone(560, 0.055, { type: 'triangle', endFreq: 420, amp: 0.11, attack: 0.004, cutoff: 1800 });
    }
  },

  hover(kind: 'house' | 'egg' = 'house') {
    if (!canPlay('hover', 85)) return;
    if (kind === 'egg') {
      tone(1046.5, 0.14, { type: 'sine', amp: 0.09, attack: 0.005 });
      tone(1318.5, 0.18, { type: 'sine', amp: 0.09, attack: 0.005, delay: 0.055 });
    } else {
      tone(880, 0.09, { type: 'sine', amp: 0.065, attack: 0.006 });
    }
  },

  step() {
    if (!canPlay('step', 140)) return;
    const pitch = 210 + Math.random() * 50;
    noiseBurst(0.05, { freq: 650 + Math.random() * 180, q: 1.6, amp: 0.06, attack: 0.004 });
    tone(pitch, 0.045, { type: 'sine', endFreq: 110, amp: 0.04, attack: 0.003 });
  },

  paper(kind: 'pick' | 'flip' | 'note' | 'stack' | 'fan' = 'pick') {
    if (!canPlay(`paper:${kind}`, 50)) return;
    if (kind === 'pick') {
      noiseBurst(0.085, { freq: 1700, endFreq: 950, q: 1.1, amp: 0.19, attack: 0.005 });
      tone(440, 0.07, { type: 'triangle', endFreq: 310, amp: 0.09, attack: 0.004 });
    } else if (kind === 'flip') {
      noiseBurst(0.11, { freq: 1400, endFreq: 2400, q: 1.0, amp: 0.18 });
    } else if (kind === 'note') {
      noiseBurst(0.12, { freq: 1900, endFreq: 2600, q: 1.3, amp: 0.17 });
      tone(987.77, 0.16, { type: 'sine', amp: 0.08, delay: 0.03 });
      tone(1174.66, 0.2, { type: 'sine', amp: 0.07, delay: 0.085 });
    } else if (kind === 'stack') {
      noiseBurst(0.16, { freq: 1600, endFreq: 700, q: 1.0, amp: 0.22 });
      tone(349.23, 0.12, { type: 'triangle', endFreq: 261.63, amp: 0.11, delay: 0.04 });
      noiseBurst(0.09, { freq: 1200, endFreq: 600, q: 1.2, amp: 0.15, delay: 0.16 });
    } else {
      noiseBurst(0.17, { freq: 900, endFreq: 2200, q: 0.9, amp: 0.19 });
      tone(440, 0.14, { type: 'sine', endFreq: 587.33, amp: 0.08, delay: 0.03 });
    }
  },

  conf(level: string) {
    if (!canPlay('conf', 60)) return;
    const f = level.includes('十') ? 880 : level.includes('八') ? 698.46 : 587.33;
    tone(f, 0.18, { type: 'triangle', amp: 0.14, attack: 0.006, cutoff: 2600 });
    tone(f * 1.5, 0.24, { type: 'sine', amp: 0.1, attack: 0.008, delay: 0.04 });
  },

  rift(intensity = 0.5) {
    if (!canPlay('rift', 160)) return;
    const k = Math.max(0.2, Math.min(1, intensity));
    noiseBurst(0.16, { freq: 700 + k * 900, endFreq: 1400 + k * 600, q: 1.4, amp: 0.04 + k * 0.035, attack: 0.03 });
  },

  warp() {
    if (!canPlay('warp', 300)) return;
    noiseBurst(0.75, { freq: 320, endFreq: 2100, q: 0.85, amp: 0.22, attack: 0.08 });
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      tone(f, 0.48, { type: 'sine', endFreq: f * 1.25, amp: 0.09, attack: 0.025, delay: i * 0.07 });
    });
  },

  comet(dir: 'out' | 'in') {
    if (!canPlay(`comet:${dir}`, 150)) return;
    if (dir === 'out') {
      tone(392, 0.55, { type: 'sine', endFreq: 880, amp: 0.12, attack: 0.03 });
      noiseBurst(0.45, { freq: 900, endFreq: 2300, q: 1.5, amp: 0.09, attack: 0.04 });
    } else {
      tone(987.77, 0.5, { type: 'sine', endFreq: 523.25, amp: 0.12, attack: 0.02 });
      noiseBurst(0.4, { freq: 2000, endFreq: 900, q: 1.4, amp: 0.08, attack: 0.03 });
    }
  },

  mailbox() {
    if (!canPlay('mailbox', 150)) return;
    tone(1046.5, 0.45, { type: 'sine', amp: 0.15, attack: 0.006 });
    tone(1567.98, 0.55, { type: 'sine', amp: 0.11, attack: 0.01, delay: 0.04 });
  },

  yearTick(progress01 = 0.5) {
    if (!canPlay('yearTick', 70)) return;
    const p = Math.max(0, Math.min(1, progress01));
    const freq = 660 + p * 360;
    tone(freq, 0.036, { type: 'triangle', endFreq: freq * 0.85, amp: 0.09, attack: 0.002, cutoff: 2600 });
  },

  arrive() {
    if (!canPlay('arrive', 200)) return;
    [349.23, 440.0, 523.25, 659.25].forEach((f, i) => {
      tone(f, 0.65, { type: 'sine', amp: 0.1, attack: 0.02, delay: i * 0.045 });
    });
  },

  reveal(outcome: 'win' | 'miss' | 'evolving') {
    if (!canPlay('reveal', 150)) return;
    if (outcome === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, 0.42, { type: 'triangle', amp: 0.11, attack: 0.008, delay: i * 0.065, cutoff: 3200 });
      });
    } else if (outcome === 'miss') {
      tone(392.0, 0.24, { type: 'sine', amp: 0.12, attack: 0.01 });
      tone(329.63, 0.38, { type: 'sine', amp: 0.12, attack: 0.012, delay: 0.12 });
    } else {
      tone(349.23, 0.28, { type: 'sine', amp: 0.11, attack: 0.01 });
      tone(440.0, 0.34, { type: 'sine', amp: 0.1, attack: 0.012, delay: 0.09 });
      tone(523.25, 0.42, { type: 'sine', amp: 0.09, attack: 0.015, delay: 0.18 });
    }
  },

  stamp(kind: 'ok' | 'off' | 'neutral') {
    if (!canPlay(undefined, 0)) return;
    tone(155, 0.09, { type: 'sine', endFreq: 68, amp: 0.26, attack: 0.003 });
    noiseBurst(0.065, { freq: 950, q: 1.1, amp: 0.2, attack: 0.003 });
    if (kind === 'ok') {
      tone(880, 0.2, { type: 'sine', amp: 0.09, attack: 0.006, delay: 0.03 });
    }
  },

  cardLand() {
    if (!canPlay('cardLand', 90)) return;
    noiseBurst(0.055, { freq: 900, endFreq: 480, q: 1.2, amp: 0.12, attack: 0.004 });
    tone(240, 0.05, { type: 'sine', endFreq: 140, amp: 0.08, attack: 0.003 });
  },

  methodCard(kind: 'gold' | 'silver') {
    if (!canPlay('methodCard', 120)) return;
    noiseBurst(0.1, { freq: 1500, endFreq: 2300, q: 1.1, amp: 0.16 });
    if (kind === 'gold') {
      tone(783.99, 0.3, { type: 'sine', amp: 0.12, delay: 0.04 });
      tone(1046.5, 0.42, { type: 'sine', amp: 0.12, delay: 0.1 });
    } else {
      tone(659.25, 0.28, { type: 'sine', amp: 0.11, delay: 0.04 });
      tone(880.0, 0.38, { type: 'sine', amp: 0.1, delay: 0.1 });
    }
  },

  titleGather() {
    if (!canPlay('titleGather', 250)) return;
    [349.23, 440.0, 523.25, 659.25, 783.99].forEach((f, i) => {
      tone(f, 0.45, { type: 'sine', endFreq: f * 1.06, amp: 0.08, attack: 0.03, delay: i * 0.16 });
    });
  },

  titleBurst(tier: number) {
    if (!canPlay('titleBurst', 250)) return;
    noiseBurst(0.22, { freq: 1800, endFreq: 3200, q: 0.9, amp: 0.14, attack: 0.01 });
    const notes = tier >= 3
      ? [349.23, 440.0, 523.25, 698.46, 880.0, 1046.5, 1396.91]
      : tier === 2
        ? [349.23, 440.0, 523.25, 698.46, 1046.5]
        : [349.23, 440.0, 523.25, 698.46];
    notes.forEach((f, i) => {
      tone(f, 0.72, { type: i < 2 ? 'triangle' : 'sine', amp: 0.11, attack: 0.01, delay: i * 0.055, cutoff: 3600 });
    });
  },

  success() {
    if (!canPlay('success', 120)) return;
    tone(783.99, 0.18, { type: 'sine', amp: 0.13, attack: 0.005 });
    tone(1046.5, 0.34, { type: 'sine', amp: 0.14, attack: 0.006, delay: 0.075 });
  },

  ripple() {
    if (!canPlay('ripple', 160)) return;
    tone(640, 0.16, { type: 'sine', endFreq: 1180, amp: 0.11, attack: 0.006 });
    tone(960, 0.24, { type: 'sine', endFreq: 1420, amp: 0.07, attack: 0.01, delay: 0.065 });
  },

  sparkle(night = false) {
    if (!canPlay('sparkle', 160)) return;
    const base = night ? 1318.5 : 1046.5;
    const f = base + Math.random() * 260;
    tone(f, 0.14, { type: 'sine', amp: 0.05, attack: 0.004 });
    tone(f * 1.25, 0.18, { type: 'sine', amp: 0.032, attack: 0.004, delay: 0.045 });
  },
};

export function installAudio() {
  if (installed) return;
  installed = true;

  const btn = document.createElement('button');
  btn.className = 'sfx-btn';
  btn.type = 'button';
  btn.setAttribute('data-sfx', 'off');
  btnEl = btn;
  updateBtnUi();
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    // 这一下正好是第一次点（按下时刚解锁出声）：只开声音，不顺手静音
    if (!unlocked) { unlock(); return; }
    if (!muted && performance.now() - unlockedAt < 1200) return;
    setMuted(!muted);
  });
  document.body.append(btn);

  const onFirst = () => {
    if (!unlocked) unlock();
  };
  window.addEventListener('pointerdown', onFirst, { capture: true, passive: true });
  window.addEventListener('keydown', onFirst, { capture: true, passive: true });

  // 标准按钮轻触代理：未触发更具体音效的常规按钮自动补一声轻击
  document.addEventListener('click', (e) => {
    const t = e.target as Element | null;
    if (!t) return;
    const target = t.closest('.btn, .chip, .steps button, .reopen, .rv-card .sugs button, .rv-card .x, .rv-card .go, .ev-down, a[target="_blank"]');
    if (!target || target.getAttribute('data-sfx') === 'off') return;
    if (performance.now() - lastSfxAt < 65) return;
    audio.click(target.classList.contains('chip') || target.closest('.steps') || target.matches('a[target="_blank"]') ? 'nav' : 'soft');
  });

  document.addEventListener('visibilitychange', () => {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    syncBgm();
    if (document.hidden) {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0, now, 0.06);
      setTimeout(() => {
        if (document.hidden && ctx?.state === 'running') ctx.suspend().catch(() => {});
      }, 220);
    } else if (unlocked && !muted) {
      ctx.resume().then(() => {
        if (!ctx || !masterGain || document.hidden || muted) return;
        const t = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(t);
        masterGain.gain.setValueAtTime(masterGain.gain.value, t);
        masterGain.gain.linearRampToValueAtTime(1, t + 0.25);
      }).catch(() => {});
    }
  });
}

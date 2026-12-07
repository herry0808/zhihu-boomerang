/** 知乎账号 OAuth 登录门控与左下角用户状态展示 */
import { h } from './ui';

interface AuthUser {
  uid: string;
  name: string;
  avatar?: string;
}

interface MeResponse {
  enabled?: boolean;
  authenticated?: boolean;
  user?: AuthUser | null;
}

let splashPending = false;
let needsLoginGate = false;
let lastAuthParam = '';
let backdropEl: HTMLElement | null = null;
let pillEl: HTMLElement | null = null;

function clearAuthQueryFromUrl(): string {
  const url = new URL(location.href);
  const authParam = url.searchParams.get('auth') || '';
  if (authParam || url.searchParams.has('reason')) {
    url.searchParams.delete('auth');
    url.searchParams.delete('reason');
    const clean = `${url.pathname}${url.search}${url.hash}`;
    history.replaceState(null, '', clean || '/');
  }
  return authParam;
}

function showGateModal() {
  if (backdropEl) return;
  const errNode = lastAuthParam === 'err'
    ? h('p', { class: 'zh-auth-err' }, '刚刚的授权未完成，请再试一次。')
    : null;

  const loginBtn = h('button', {
    class: 'zh-auth-btn',
    type: 'button',
    onclick: () => {
      const next = location.hash && location.hash.startsWith('#/') ? location.hash : '#/';
      location.href = `/api/auth/login?next=${encodeURIComponent(next)}`;
    },
  }, '使用知乎账号登录');

  const modal = h('div', { class: 'zh-auth-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '知乎账号登录' },
    h('span', { class: 'zh-auth-tag' }, '知乎黑客松 S3'),
    h('h2', {}, '用知乎账号登录，走进回旋镖街区'),
    h('p', { class: 'zh-auth-desc' }, '登录后即可开启 10 个十年话题押注、收集看准卡与三星称号海报。'),
    errNode,
    loginBtn,
    h('p', { class: 'zh-auth-foot' }, '仅用于知乎账号授权识别，不保存你的知乎密码。'),
  );

  backdropEl = h('div', { class: 'zh-auth-backdrop' }, modal);
  document.body.append(backdropEl);
}

function hideGateModal() {
  backdropEl?.remove();
  backdropEl = null;
}

function mountUserPill(user: AuthUser) {
  pillEl?.remove();
  const initial = (user.name || '知').slice(0, 1);
  const fallback = h('span', { class: 'zh-auth-av-fb' }, initial);
  let avatarNode: HTMLElement = fallback;
  if (user.avatar) {
    const img = h('img', {
      class: 'zh-auth-av',
      src: user.avatar,
      alt: user.name || '知乎用户',
      referrerpolicy: 'no-referrer',
    }) as HTMLImageElement;
    img.onerror = () => img.replaceWith(fallback);
    avatarNode = img;
  }

  const logoutBtn = h('button', {
    class: 'zh-auth-out',
    type: 'button',
    onclick: async () => {
      logoutBtn.setAttribute('disabled', 'true');
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } catch {
        // 即使网络异常也切回登录门控
      }
      pillEl?.remove();
      pillEl = null;
      needsLoginGate = true;
      lastAuthParam = '';
      showGateModal();
    },
  }, '退出');

  pillEl = h('div', { class: 'zh-auth-pill' },
    avatarNode,
    h('span', { class: 'zh-auth-name' }, user.name || '知乎用户'),
    logoutBtn,
  );
  document.body.append(pillEl);
}

export function notifySplashEntered() {
  splashPending = false;
  if (needsLoginGate) showGateModal();
}

export async function initAuth(options: { waitForSplash: boolean }) {
  splashPending = options.waitForSplash;
  lastAuthParam = clearAuthQueryFromUrl();

  const qs = new URLSearchParams(location.search);
  if (qs.has('demo')) return;

  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as MeResponse;
    if (!data.enabled) return;
    if (data.authenticated && data.user) {
      needsLoginGate = false;
      hideGateModal();
      mountUserPill(data.user);
      return;
    }
    needsLoginGate = true;
    if (!splashPending) showGateModal();
  } catch {
    // 本地纯静态开发无 Worker 时不阻断体验
  }
}

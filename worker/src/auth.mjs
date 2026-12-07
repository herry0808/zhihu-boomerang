/** 知乎黑客松 OAuth 登录服务端模块（无状态签名 Cookie，App Key 仅在 Worker Secret 中使用） */
const SESSION_COOKIE = 'zh_session';
const NEXT_COOKIE = 'zh_auth_next';
const SESSION_MAX_AGE = 7 * 86400;
const NEXT_MAX_AGE = 600;
const OAUTH_AUTHORIZE_URL = 'https://openapi.zhihu.com/authorize';
const OAUTH_TOKEN_URL = 'https://openapi.zhihu.com/access_token';
const OAUTH_USER_URL = 'https://openapi.zhihu.com/user';

const enc = new TextEncoder();
const dec = new TextDecoder();

const json = (status, body, extraHeaders = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  },
});

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function safeHttpUrl(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  return /^https?:\/\//i.test(s) ? s.slice(0, 400) : '';
}

export function safeNextHash(raw) {
  if (typeof raw !== 'string') return '#/';
  const s = raw.trim();
  if (!s.startsWith('#/') || s.length > 120 || /[\r\n\0<>]/.test(s)) return '#/';
  return s;
}

export function extractCode(params) {
  return (params.get('authorization_code') || params.get('code') || '').trim();
}

export function extractToken(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return '';
  try {
    const parsed = JSON.parse(rawText);
    const tok = parsed?.access_token ?? parsed?.data?.access_token ?? '';
    return typeof tok === 'string' ? tok.trim() : '';
  } catch {
    return '';
  }
}

export function parseLosslessUserJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  try {
    const safe = rawText.replace(/"uid"\s*:\s*(\d{15,})/g, '"uid":"$1"');
    const parsed = JSON.parse(safe);
    const u = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!u || typeof u !== 'object') return null;
    if (!u.uid && !u.hash_id && !u.fullname && !u.name) return null;
    return {
      uid: String(u.uid || u.hash_id || '').slice(0, 64),
      name: String(u.fullname || u.name || '知乎用户').slice(0, 40),
      avatar: safeHttpUrl(u.avatar_path || u.avatar_url || ''),
    };
  } catch {
    return null;
  }
}

async function deriveHmacKey(secret, usage) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`zhihu-boomerang-session-v1:${secret}`));
  return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function signSession(payload, secret) {
  const data = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await deriveHmacKey(secret, 'sign');
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySession(token, secret, nowMs = Date.now()) {
  if (typeof token !== 'string' || !secret) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const data = token.slice(0, dot);
  const sigStr = token.slice(dot + 1);
  if (!data || !sigStr) return null;
  try {
    const key = await deriveHmacKey(secret, 'verify');
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sigStr), enc.encode(data));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(fromBase64Url(data)));
    if (!payload || typeof payload !== 'object' || Number(payload.exp) <= nowMs) return null;
    if (!payload.uid && !payload.name) return null;
    return {
      uid: String(payload.uid || '').slice(0, 64),
      name: String(payload.name || '知乎用户').slice(0, 40),
      avatar: safeHttpUrl(payload.avatar || ''),
    };
  } catch {
    return null;
  }
}

function parseCookies(header) {
  const map = new Map();
  if (!header) return map;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (!k) continue;
    try { map.set(k, decodeURIComponent(v)); } catch { map.set(k, v); }
  }
  return map;
}

function cookieString(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function hasOAuthConfig(env) {
  return Boolean(env.ZHIHU_OAUTH_APP_ID && env.ZHIHU_OAUTH_APP_KEY && env.ZHIHU_OAUTH_REDIRECT_URI);
}

function redirect(location, cookies = []) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
  });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

export async function handleAuthRequest(request, env, url) {
  const path = url.pathname;

  if (path === '/api/auth/me') {
    if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' }, { Allow: 'GET' });
    const enabled = hasOAuthConfig(env);
    if (!enabled) return json(200, { enabled: false, authenticated: false, user: null });
    const cookies = parseCookies(request.headers.get('Cookie') || '');
    const user = await verifySession(cookies.get(SESSION_COOKIE), env.ZHIHU_OAUTH_APP_KEY);
    return json(200, { enabled: true, authenticated: Boolean(user), user });
  }

  if (path === '/api/auth/logout') {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
    return json(200, { ok: true }, { 'Set-Cookie': cookieString(SESSION_COOKIE, '', 0) });
  }

  if (path === '/api/auth/login') {
    if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' }, { Allow: 'GET' });
    const nextHash = safeNextHash(url.searchParams.get('next') || '#/');
    if (!hasOAuthConfig(env)) return redirect(`/?auth=unavailable${nextHash}`);
    const authorize = `${OAUTH_AUTHORIZE_URL}?redirect_uri=${encodeURIComponent(env.ZHIHU_OAUTH_REDIRECT_URI)}&app_id=${encodeURIComponent(env.ZHIHU_OAUTH_APP_ID)}&response_type=code`;
    return redirect(authorize, [cookieString(NEXT_COOKIE, nextHash, NEXT_MAX_AGE)]);
  }

  if (path === '/api/auth/callback') {
    if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' }, { Allow: 'GET' });
    const cookies = parseCookies(request.headers.get('Cookie') || '');
    const nextHash = safeNextHash(cookies.get(NEXT_COOKIE) || '#/');
    const clearNext = cookieString(NEXT_COOKIE, '', 0);

    if (!hasOAuthConfig(env)) return redirect(`/?auth=unavailable${nextHash}`, [clearNext]);
    const code = extractCode(url.searchParams);
    if (!code) return redirect(`/?auth=err&reason=missing_code${nextHash}`, [clearNext]);

    try {
      const tokenBody = new URLSearchParams({
        app_id: String(env.ZHIHU_OAUTH_APP_ID),
        app_key: String(env.ZHIHU_OAUTH_APP_KEY),
        grant_type: 'authorization_code',
        redirect_uri: String(env.ZHIHU_OAUTH_REDIRECT_URI),
        code,
      });
      const tokenRes = await fetch(OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(15000),
      });
      const tokenText = await tokenRes.text();
      const accessToken = extractToken(tokenText);
      if (!tokenRes.ok || !accessToken) {
        console.error(`oauth token exchange failed: status=${tokenRes.status}`);
        return redirect(`/?auth=err&reason=token${nextHash}`, [clearNext]);
      }

      const userRes = await fetch(OAUTH_USER_URL, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15000),
      });
      const userText = await userRes.text();
      const user = parseLosslessUserJson(userText);
      if (!userRes.ok || !user) {
        console.error(`oauth user fetch failed: status=${userRes.status}`);
        return redirect(`/?auth=err&reason=user${nextHash}`, [clearNext]);
      }

      const sessionToken = await signSession(
        { uid: user.uid, name: user.name, avatar: user.avatar, exp: Date.now() + SESSION_MAX_AGE * 1000 },
        env.ZHIHU_OAUTH_APP_KEY,
      );
      return redirect(`/?auth=ok${nextHash}`, [
        cookieString(SESSION_COOKIE, sessionToken, SESSION_MAX_AGE),
        clearNext,
      ]);
    } catch (error) {
      console.error(`oauth callback error: ${error?.name || 'Error'} ${error?.message || ''}`);
      return redirect(`/?auth=err&reason=network${nextHash}`, [clearNext]);
    }
  }

  return json(404, { error: 'not_found' });
}

/** 知乎回旋镖 · Cloudflare Worker：静态页面 + GET /api/echo（任意话题对照） */
import { isBlockedTopic } from './blocklist.mjs';
import { beijingDate } from './dates.mjs';
import { collectEchoEvidence } from './echo-evidence.mjs';
import { buildEchoMessages, buildEchoResult, EchoOutputError } from './echo-result.mjs';
import { createZhihuClient } from './zhihu.mjs';
import { handleAuthRequest } from './auth.mjs';
import copy from '../../data/copy.json' with { type: 'json' };

const STATUS = { BAD_REQUEST: 400, SENSITIVE: 400, NO_OLD_CONTENT: 422, QUOTA: 429, UPSTREAM: 502 };
const DAY = 86400;
const HOUR_MS = 3600_000;
const PER_IP_HOUR = 10;
const DEADLINE_MS = 45_000;
const MIN_FALLBACK_MS = 8000;

const fail = (code) => Object.assign(new Error(code), { code });
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...extra },
});
const errorBody = (code) => ({ error: { code, message: copy.errors[code] } });

export function parseQuery(params) {
  const values = params.getAll('q');
  const q = values.length === 1 ? values[0].trim() : '';
  const len = Array.from(q).length;
  if (len < 2 || len > 30 || /\p{Cc}|\uFFFD/u.test(q)) throw fail('BAD_REQUEST');
  if (isBlockedTopic(q)) throw fail('SENSITIVE');
  return q;
}

// 限流：同一实例内按 IP 每小时 10 次、每天总数上限（实例重启会清零，够比赛期间用）
const byIp = new Map();
let dayKey = '';
let dayCount = 0;
function consume(ip, dailyLimit) {
  const now = Date.now();
  const today = beijingDate(now / 1000);
  if (today !== dayKey) { dayKey = today; dayCount = 0; byIp.clear(); }
  const times = (byIp.get(ip) || []).filter((t) => now - t < HOUR_MS);
  if (times.length >= PER_IP_HOUR || dayCount >= dailyLimit) throw fail('QUOTA');
  times.push(now);
  byIp.set(ip, times);
  dayCount++;
}

async function generate(query, env, signal, deadline) {
  const zhihu = createZhihuClient({ accessSecret: env.ZHIHU_ACCESS_SECRET });
  const evidence = await collectEchoEvidence({ query, zhihu, signal });
  if (evidence.eras[0].answers.length < 2) throw fail('NO_OLD_CONTENT');
  if (evidence.sources.length < 2) throw fail('UPSTREAM');
  const messages = buildEchoMessages(evidence);
  // 快速模型常答非所问（回一句自我介绍），先用思考模型，一次就成的多
  const models = [env.LLM_MODEL || 'zhida-thinking-1p5', env.LLM_FALLBACK_MODEL || 'zhida-fast-1p5'];
  let last;
  for (const [i, model] of models.entries()) {
    if (i > 0 && (model === models[0] || deadline - Date.now() < MIN_FALLBACK_MS)) break;
    const content = await zhihu.complete({ model, messages, signal });
    try {
      return buildEchoResult(content, evidence);
    } catch (error) {
      if (!(error instanceof EchoOutputError)) throw error;
      console.warn(`echo output invalid (${model}): ${error.message}`);
      last = error;
    }
  }
  throw last;
}

async function echo(request, env, ctx, url) {
  let query;
  try { query = parseQuery(url.searchParams); } catch (e) { return json(STATUS[e.code], errorBody(e.code)); }
  const key = query.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(`https://cache.boomerang/echo/${encodeURIComponent(key)}`);
  const hit = await cache?.match(cacheKey);
  if (hit) return json(200, { ...(await hit.json()), query, cached: true });

  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  try {
    consume(ip, Number(env.DAILY_ECHO_LIMIT || 300));
    const deadline = Date.now() + DEADLINE_MS;
    const result = await generate(query, env, AbortSignal.timeout(DEADLINE_MS), deadline);
    if (cache) ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(result), { headers: { 'Cache-Control': `max-age=${DAY}` } })));
    return json(200, result);
  } catch (error) {
    // 知乎接口按分钟限流（429）时只是“稍后再试”，不说成今天次数用完；真正用完额度才是 QUOTA
    const quota = ['30002', 'insufficient_quota'].includes(String(error.upstreamCode));
    const code = quota ? 'QUOTA' : STATUS[error.code] ? error.code : 'UPSTREAM';
    if (code === 'UPSTREAM') console.error(`echo failed: ${error.upstreamStatus ?? ''} ${error.upstreamCode ?? ''} ${error.name} ${error.message}`);
    return json(STATUS[code], errorBody(code));
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/auth/')) {
      return handleAuthRequest(request, env, url);
    }
    if (url.pathname === '/api/echo') {
      if (request.method !== 'GET') return json(405, errorBody('BAD_REQUEST'), { Allow: 'GET' });
      return echo(request, env, ctx, url);
    }
    if (url.pathname.startsWith('/api/')) return json(404, errorBody('BAD_REQUEST'));
    return env.ASSETS.fetch(request);
  },
};

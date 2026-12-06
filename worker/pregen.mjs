// 预先查好推荐话题的对照结果，存进 data/echo/，页面直接用（不耗实时额度）
import { writeFileSync } from 'node:fs';
import worker from './src/index.mjs';

const env = { ZHIHU_ACCESS_SECRET: process.env.ZHIHU_ACCESS_SECRET, DAILY_ECHO_LIMIT: '1000' };
for (const [slug, q] of process.argv.slice(2).map((a) => a.split('='))) {
  const t = Date.now();
  const r = await worker.fetch(new Request(`http://x/api/echo?q=${encodeURIComponent(q)}`), env, { waitUntil() {} });
  const body = await r.json();
  const s = ((Date.now() - t) / 1000).toFixed(0);
  if (r.ok) { writeFileSync(new URL(`../data/echo/${slug}.json`, import.meta.url), JSON.stringify({ ...body, cached: true }, null, 2) + '\n'); console.log(`${q}: ok ${s}s`); }
  else console.log(`${q}: ${body.error.code} ${s}s`);
}

#!/usr/bin/env node
// 按年份区间扫描知乎高关注问题：搜索后从回答链接提取问题 ID，汇总去重。
// 密钥只从环境变量 ZHIHU_ACCESS_SECRET 读取，不打印、不写文件。
// 用法：
//   node tools/scan-questions.mjs --q "关键词 关键词" --from 2016 --to 2019 --out data/scan/xxxx.jsonl
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://developer.zhihu.com';
const secret = process.env.ZHIHU_ACCESS_SECRET;
if (!secret) { console.error('没有找到 ZHIHU_ACCESS_SECRET 环境变量。'); process.exit(2); }

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];

async function call(p, params) {
  const url = new URL(BASE + p);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${secret}`,
      'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
      'Content-Type': 'application/json',
    },
  });
  const body = await res.json().catch(() => ({}));
  if (body.Code === 30001) throw new Error('限流，隔几秒再跑');
  if (body.Code !== 0) throw new Error(`失败：HTTP ${res.status} Code ${body.Code} ${body.Message || ''}`);
  return body.Data;
}

const yearStart = (y) => Math.floor(Date.UTC(y, 0, 1, -8) / 1000);
const yearEnd = (y) => Math.floor(Date.UTC(y + 1, 0, 1, -8) / 1000) - 1;
const day = (ts) => new Date((ts + 8 * 3600) * 1000).toISOString().slice(0, 10);

// 从回答/文章链接里取问题 ID
function parseQid(u) {
  if (!u) return null;
  const m = String(u).match(/zhihu\.com\/question\/(\d+)/);
  return m ? m[1] : null;
}

if (!opt.q || !opt.from || !opt.to) {
  console.error('需要 --q 关键词 --from 起始年 --to 结束年 [--out 输出文件]');
  process.exit(2);
}

const from = Number(opt.from), to = Number(opt.to);
const data = await call('/api/v1/content/zhihu_search', {
  Query: opt.q, Count: 10, SortBy: `CreateTime:none:(${yearStart(from)},${yearEnd(to)})`,
});

const byQid = new Map();
for (const it of data.Items || []) {
  const qid = parseQid(it.Url);
  if (!qid) continue;
  const ct = it.CreateTime || 0;
  const title = String(it.Title || '').replace(/<\/?em>/g, '').replace(/\s*-\s*知乎\s*$/, '').trim();
  const cur = byQid.get(qid);
  if (!cur) {
    byQid.set(qid, { qid, title, url: `https://www.zhihu.com/question/${qid}`, maxVote: it.VoteUpCount || 0, date: ct ? day(ct) : '', kw: opt.q });
  } else if ((it.VoteUpCount || 0) > cur.maxVote) {
    cur.maxVote = it.VoteUpCount || 0;
    cur.date = ct ? day(ct) : cur.date;
    if (title) cur.title = title;
  }
}

const rows = [...byQid.values()].sort((a, b) => b.maxVote - a.maxVote);
const text = rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');

if (opt.out) {
  fs.mkdirSync(path.dirname(opt.out), { recursive: true });
  fs.appendFileSync(opt.out, text, 'utf8');
  console.log(`${opt.q} (${from}-${to}) → ${rows.length} 个问题，已追加到 ${opt.out}`);
} else {
  process.stdout.write(text);
}

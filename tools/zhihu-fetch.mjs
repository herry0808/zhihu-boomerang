#!/usr/bin/env node
// 选题取数工具：按年份找当年回答、找今天的资料、查额度。只读，不发布任何内容。
// 密钥只从环境变量 ZHIHU_ACCESS_SECRET 读取，不写进任何文件、不打印。
// 用法：
//   node tools/zhihu-fetch.mjs answers --q "电子书 纸质书 消失" --from 2013 --to 2015 --out data/candidates/ebook.md
//   node tools/zhihu-fetch.mjs facts   --q "纸质书 销量 2025" --out data/candidates/ebook-facts.md
//   node tools/zhihu-fetch.mjs quota
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://developer.zhihu.com';
const secret = process.env.ZHIHU_ACCESS_SECRET;
if (!secret) { console.error('没有找到 ZHIHU_ACCESS_SECRET 环境变量。'); process.exit(2); }

const [cmd, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];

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
  if (body.Code === 30001) throw new Error(`${p} 调用太快被限流（每秒次数有限），隔几秒再跑；连续跑多条命令时中间停 4 秒`);
  if (body.Code !== 0) throw new Error(`${p} 失败：HTTP ${res.status} Code ${body.Code} ${body.Message || ''}`);
  return body.Data;
}

// 北京时间某年 1 月 1 日 0 点、12 月 31 日 23:59:59 的秒级时间戳
const yearStart = (y) => Math.floor(Date.UTC(y, 0, 1, -8) / 1000);
const yearEnd = (y) => Math.floor(Date.UTC(y + 1, 0, 1, -8) / 1000) - 1;
const day = (ts) => new Date((ts + 8 * 3600) * 1000).toISOString().slice(0, 10);
const clean = (s, n) => String(s || '').replace(/<\/?em>/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const cell = (s) => String(s).replace(/\|/g, '｜');

function write(out, text) {
  if (!out) { console.log(text); return; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, text, 'utf8');
  console.log(`已写入 ${out}`);
}

if (cmd === 'answers') {
  const from = Number(opt.from), to = Number(opt.to);
  if (!opt.q || !from || !to || from > to) { console.error('需要 --q 关键词 --from 起始年 --to 结束年'); process.exit(2); }
  const seen = new Set();
  let md = `# 候选回答：${opt.q}（${from}—${to}）\n\n取数时间：${new Date().toISOString()}。摘要不等于原文，引用前必须点开原文逐字核对。\n`;
  let total = 0, outOfRange = 0;
  // 默认整段时间只查 1 次（省额度）；加 --per-year 1 则逐年各查 1 次
  const spans = opt['per-year'] ? Array.from({ length: to - from + 1 }, (_, i) => [from + i, from + i]) : [[from, to]];
  for (const [i, [y, y2]] of spans.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 4000));
    const data = await call('/api/v1/content/zhihu_search', {
      Query: opt.q, Count: 10, SortBy: `CreateTime:none:(${yearStart(y)},${yearEnd(y2)})`,
    });
    const items = (data.Items || []).filter((it) => !seen.has(it.Url) && seen.add(it.Url))
      .sort((a, b) => b.VoteUpCount - a.VoteUpCount);
    md += `\n## ${y === y2 ? y : `${y}—${y2}`} 年（${items.length} 条）\n\n| 创建 | 编辑 | 改过? | 赞 | 作者 | 标题 | 摘要 | 链接 | createTime | editTime |\n|---|---|---|---:|---|---|---|---|---|---|\n`;
    for (const it of items) {
      total++;
      const ct = it.CreateTime || 0, et = it.EditTime || 0;
      if (ct && (ct < yearStart(y) || ct > yearEnd(y2))) outOfRange++;
      const edited = ct && et && et - ct > 30 * 86400 ? '改过' : '未改';
      md += `| ${ct ? day(ct) : '无'} | ${et ? day(et) : '无'} | ${edited} | ${it.VoteUpCount} | ${cell(it.AuthorName)} | ${cell(clean(it.Title, 40))} | ${cell(clean(it.ContentText, 120))} | ${it.Url} | ${ct} | ${et} |\n`;
    }
  }
  md += `\n共 ${total} 条；创建时间落在所查年份之外的 ${outOfRange} 条（用来检验按年份筛选是否可靠）。\n`;
  write(opt.out, md);
} else if (cmd === 'facts') {
  if (!opt.q) { console.error('需要 --q 关键词'); process.exit(2); }
  const since = Math.floor(Date.now() / 1000) - 365 * 86400;
  const data = await call('/api/v1/content/global_search', { Query: opt.q, Count: 15, Filter: `publish_time>=${since}` });
  let md = `# 今天的资料：${opt.q}\n\n| 日期 | 权威等级 | 标题 | 摘要 | 链接 |\n|---|---|---|---|---|\n`;
  for (const it of data.Items || []) {
    md += `| ${it.EditTime ? day(it.EditTime) : '无'} | ${it.AuthorityLevel || ''} | ${cell(clean(it.Title, 50))} | ${cell(clean(it.ContentText, 150))} | ${it.Url} |\n`;
  }
  write(opt.out, md);
} else if (cmd === 'quota') {
  const data = await call('/api/v1/quota', {});
  for (const q of data || []) console.log(`${q.APIName}：剩 ${q.RemainingQuota} / ${q.TotalQuota}`);
} else {
  console.error('命令只有 answers、facts、quota 三种');
  process.exit(2);
}

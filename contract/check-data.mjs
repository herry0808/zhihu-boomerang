#!/usr/bin/env node
// 精选题与文案检查。用法：
//   node contract/check-data.mjs <题目文件或目录> [--copy <copy.json>] [--prod]
// --prod：上线前用，额外要求全部 reviewed、不含“【示例”“【待”字样、至少 6 题。
// 出错时逐条写明哪个题、哪个字段、该怎么改，退出码 1。
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const prod = args.includes('--prod');
const copyIdx = args.indexOf('--copy');
const copyPath = copyIdx >= 0 ? args[copyIdx + 1] : null;
const target = args.find((a, i) => !a.startsWith('--') && !(copyIdx >= 0 && i === copyIdx + 1));
if (!target) {
  console.error('用法：node contract/check-data.mjs <题目文件或目录> [--copy <copy.json>] [--prod]');
  process.exit(2);
}

const errors = [];
const err = (where, msg) => errors.push(`${where}：${msg}`);
const VERDICTS = ['confirmed', 'premise_changed', 'evolving', 'insufficient'];
const CATS = ['科技', '职场', '教育', '消费', '生活'];
const isUrl = (s) => typeof s === 'string' && /^https?:\/\/\S+$/.test(s);
const isStr = (s) => typeof s === 'string' && s.trim().length > 0;
const len = (s) => [...(s || '')].length;
const maxLen = (where, field, s, n) => {
  if (!isStr(s)) err(where, `${field} 不能为空`);
  else if (len(s) > n) err(where, `${field} 有 ${len(s)} 字，最多 ${n} 字，请删短`);
};
const yearOf = (ts) => new Date(ts * 1000).getUTCFullYear();

function loadTopics(p) {
  const st = fs.statSync(p);
  const files = st.isDirectory()
    ? fs.readdirSync(p).filter((f) => f.endsWith('.json')).map((f) => path.join(p, f))
    : [p];
  const out = [];
  for (const f of files) {
    let v;
    try { v = JSON.parse(fs.readFileSync(f, 'utf8')); }
    catch (e) { err(path.basename(f), `不是合法的 JSON（${e.message}），常见原因是少了逗号或引号`); continue; }
    for (const t of Array.isArray(v) ? v : [v]) out.push({ file: path.basename(f), t });
  }
  return out;
}

const topics = loadTopics(target);
const ids = new Set();
for (const { file, t } of topics) {
  const w = `${file} / ${t.id || '(无id)'}`;
  if (!/^[a-z0-9-]+$/.test(t.id || '')) err(w, 'id 只能用小写字母、数字和短横线，如 ai-programmer');
  if (ids.has(t.id)) err(w, 'id 和别的题重复了，换一个');
  ids.add(t.id);
  if (!['draft', 'reviewed'].includes(t.status)) err(w, 'status 只能是 draft 或 reviewed');
  if (prod && t.status !== 'reviewed') err(w, '上线前所有题都要复核完，status 改成 reviewed');
  maxLen(w, 'question', t.question, 60);
  if (!isUrl(t.questionUrl)) err(w, 'questionUrl 要填完整链接（http 开头）');
  if (!Number.isInteger(t.eraYear) || t.eraYear < 2012 || t.eraYear > 2023) err(w, 'eraYear 要是 2012—2023 之间的整数年份');
  if (!CATS.includes(t.category)) err(w, `category 只能是：${CATS.join('、')}`);
  maxLen(w, 'hook', t.hook, 40);
  maxLen(w, 'lesson', t.lesson, 120);
  maxLen(w, 'kanshan', t.kanshan, 30);

  const opts = Array.isArray(t.options) ? t.options : [];
  if (opts.length < 2 || opts.length > 3) err(w, `options 要有 2—3 个阵营，现在是 ${opts.length} 个`);
  if (!opts.some((o) => o.verdict === 'confirmed' || o.verdict === 'premise_changed'))
    err(w, '至少要有一个阵营是“已被现实印证”或“前提已变”，否则揭晓没有反差，建议换题');
  const optIds = new Set();
  for (const o of opts) {
    const wo = `${w} / 阵营 ${o.id}`;
    if (!['a', 'b', 'c'].includes(o.id) || optIds.has(o.id)) err(wo, '阵营 id 依次用 a、b、c，不能重复');
    optIds.add(o.id);
    maxLen(wo, 'stance', o.stance, 30);
    maxLen(wo, 'quote', o.quote, 80);
    if (!isUrl(o.answerUrl)) err(wo, 'answerUrl 要填原回答完整链接');
    if (!isStr(o.authorName)) err(wo, 'authorName 不能为空（不显示也要填，方便核对）');
    if (typeof o.showName !== 'boolean') err(wo, 'showName 要写 true 或 false');
    if (o.showName === true && o.verdict !== 'confirmed') err(wo, '对观点不对人：只有 verdict 为 confirmed 的阵营才能 showName=true，请改成 false');
    if (!Number.isInteger(o.voteUpCount) || o.voteUpCount < 0) err(wo, 'voteUpCount 要是非负整数');
    for (const k of ['createTime', 'editTime']) {
      if (!Number.isInteger(o[k]) || o[k] < 1262304000 || o[k] > 1900000000) err(wo, `${k} 要是秒级时间戳（10 位数字），直接抄知乎搜索返回的值`);
    }
    if (Number.isInteger(o.createTime) && Number.isInteger(t.eraYear) && Math.abs(yearOf(o.createTime) - t.eraYear) > 1)
      err(wo, `回答写于 ${yearOf(o.createTime)} 年，和 eraYear ${t.eraYear} 相差超过 1 年，换回答或改 eraYear`);
    if (Number.isInteger(o.editTime) && Number.isInteger(o.createTime) && o.editTime < o.createTime)
      err(wo, 'editTime 早于 createTime，检查是否抄反了');
    if (!VERDICTS.includes(o.verdict)) err(wo, `verdict 只能是：${VERDICTS.join('、')}`);
    maxLen(wo, 'verdictNote', o.verdictNote, 60);
    maxLen(wo, 'reasoning', o.reasoning, 20);
  }

  const r = t.reality || {};
  maxLen(w, 'reality.summary', r.summary, 60);
  const facts = Array.isArray(r.facts) ? r.facts : [];
  if (facts.length < 2) err(w, 'reality.facts 至少 2 条，每条都要有来源');
  facts.forEach((f, i) => {
    maxLen(`${w} / 事实${i + 1}`, 'text', f.text, 60);
    if (!isStr(f.sourceTitle)) err(`${w} / 事实${i + 1}`, 'sourceTitle 不能为空');
    if (!isUrl(f.sourceUrl)) err(`${w} / 事实${i + 1}`, 'sourceUrl 要填完整链接');
  });
  const td = t.today || {};
  maxLen(w, 'today.text', td.text, 80);
  if (!isStr(td.hotQuestion)) err(w, 'today.hotQuestion 不能为空');
  if (!isUrl(td.hotUrl)) err(w, 'today.hotUrl 要填完整链接');

  if (prod && /【示例|【待/.test(JSON.stringify(t))) err(w, '还有“【示例”或“【待”字样，上线前要换成真实内容');
}
if (prod && topics.length < 6) err('全部题目', `上线至少要 6 道复核过的题，现在只有 ${topics.length} 道`);

if (copyPath) {
  let c;
  try { c = JSON.parse(fs.readFileSync(copyPath, 'utf8')); }
  catch (e) { err('copy.json', `不是合法的 JSON（${e.message}）`); }
  if (c) {
    for (const k of ['siteTitle', 'siteSubtitle', 'startButton']) if (!isStr(c[k])) err('copy.json', `${k} 不能为空`);
    for (const v of VERDICTS) if (!isStr(c.verdictLabels?.[v])) err('copy.json', `verdictLabels.${v} 不能为空`);
    for (const k of ['NO_OLD_CONTENT', 'QUOTA', 'SENSITIVE', 'UPSTREAM', 'BAD_REQUEST'])
      if (!isStr(c.errors?.[k])) err('copy.json', `errors.${k} 不能为空`);
    // 称号按固定顺序判定（见 site/src/title.ts 的 pickTitle），五个 id 缺一个就会有人拿不到称号
    for (const id of ['shiguan', 'fanche', 'guaiwan', 'buke', 'peilian'])
      if (!c.profiles?.some((p) => p.id === id && isStr(p.title) && isStr(p.text))) err('copy.json', `profiles 缺称号 ${id}（要有 title 和 text）`);
    if (!Array.isArray(c.demoSet) || c.demoSet.length !== 3) err('copy.json', 'demoSet 要正好 3 个题目 id');
    else for (const id of c.demoSet) if (!ids.has(id)) err('copy.json', `demoSet 里的 ${id} 在题目里找不到，检查拼写`);
    for (const k of ['same', 'different']) if (!isStr(c.guess?.[k])) err('copy.json', `guess.${k} 不能为空（V2 新增：自由对照“先选一次”的揭晓句）`);
    for (const k of ['button', 'footer']) if (!isStr(c.watch?.[k])) err('copy.json', `watch.${k} 不能为空（V2 新增：“保持关注”按钮和卡片文字）`);
    if (!isUrl(c.squareUrl)) err('copy.json', 'squareUrl 要填完整链接（作品发布后换成作品页）');
    if (prod && /【示例|【待/.test(JSON.stringify(c))) err('copy.json', '还有“【示例”或“【待”字样，上线前要定稿');
  }
}

if (errors.length) {
  console.error(`发现 ${errors.length} 处要改：`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`检查通过：${topics.length} 道题${copyPath ? '，文案也通过' : ''}${prod ? '（上线标准）' : ''}。`);

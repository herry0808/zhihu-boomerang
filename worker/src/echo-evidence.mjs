import { beijingYearRange, oneYearAgoInBeijing } from './dates.mjs';

const periods = [
  [2013, 2016],
  [2017, 2019],
  [2020, 2022],
  [2023, 2025],
];

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value > 0 && value < 10_000_000_000;
}

function sourceKey(value) {
  if (!isText(value)) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const answerId = url.pathname.match(/\/answer\/(\d+)(?:\/|$)/u)?.[1];
    if (answerId && (url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com'))) {
      return `zhihu:answer:${answerId}`;
    }
    url.hash = '';
    for (const name of [...url.searchParams.keys()]) {
      if (name.toLowerCase().startsWith('utm_')) url.searchParams.delete(name);
    }
    return url.href;
  } catch {
    return null;
  }
}

function uniqueBySource(items) {
  const seen = new Set();
  return items.filter(({ key }) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasTopicOverlap(query, eras) {
  const normalized = query.normalize('NFKC').toLowerCase();
  const latinTerms = normalized.match(/[a-z0-9]{2,}/gu) ?? [];
  const hanPairs = [...normalized.matchAll(/(?=(\p{Script=Han}{2}))/gu)].map((match) => match[1]);
  const terms = [...latinTerms, ...hanPairs];
  if (!terms.length) return true;
  return eras.some(({ answers }) => answers.some(({ title, contentText }) => {
    const text = `${title}\n${contentText}`.normalize('NFKC').toLowerCase();
    return terms.some((term) => text.includes(term));
  }));
}

function selectAnswers(items, { startTime, endTime }) {
  const answers = [];
  for (const item of items) {
    if (typeof item?.ContentType !== 'string' || item.ContentType.toLowerCase() !== 'answer') continue;
    const key = sourceKey(item.Url);
    if (!key || !isText(item.Title) || !isText(item.ContentText) || !isText(item.AuthorName)) continue;
    if (!Number.isSafeInteger(item.VoteUpCount) || item.VoteUpCount < 0) continue;
    if (!isTimestamp(item.CreateTime) || item.CreateTime < startTime || item.CreateTime > endTime) continue;
    if (!isTimestamp(item.EditTime) || item.EditTime < item.CreateTime) continue;
    answers.push({
      key,
      title: item.Title,
      contentText: item.ContentText,
      url: item.Url,
      voteUpCount: item.VoteUpCount,
      authorName: item.AuthorName,
      createTime: item.CreateTime,
      editTime: item.EditTime,
    });
  }

  return uniqueBySource(answers.sort((left, right) => right.voteUpCount - left.voteUpCount)).slice(0, 5);
}

function selectSources(items) {
  const sources = [];
  for (const item of items) {
    const key = sourceKey(item?.Url);
    if (!key || !isText(item.Title) || !isText(item.ContentText)) continue;
    sources.push({
      key,
      title: item.Title,
      contentText: item.ContentText,
      url: item.Url,
      publishTime: isTimestamp(item.PublishTime) ? item.PublishTime : null,
      editTime: isTimestamp(item.EditTime) ? item.EditTime : null,
    });
  }

  return uniqueBySource(sources).map(({ key, ...source }, index) => ({ id: `G${index + 1}`, ...source }));
}

export async function collectEchoEvidence({ query, zhihu, now = Date.now, signal }) {
  const history = [];
  for (const [firstYear, lastYear] of periods) {
    const range = beijingYearRange(firstYear, lastYear);
    const items = await zhihu.searchZhihu({ query, ...range, signal });
    history.push({ label: `${firstYear}—${lastYear}`, answers: selectAnswers(items, range) });
  }

  const early = history.slice(0, 3);
  if (early.filter(({ answers }) => answers.length > 0).length < 2 || !hasTopicOverlap(query, early)) {
    throw Object.assign(new Error('没有足够的相关历史材料'), { code: 'NO_OLD_CONTENT' });
  }

  const eras = history.filter(({ answers }) => answers.length > 0).map(({ label, answers }, eraIndex) => ({
    label,
    answers: answers.map(({ key, ...answer }, answerIndex) => ({ id: `E${eraIndex + 1}-${answerIndex + 1}`, ...answer })),
  }));
  const current = await zhihu.searchGlobal({ query: `${query} 现状`, publishedAfter: oneYearAgoInBeijing(now()), signal });
  return { query, eras, sources: selectSources(current) };
}

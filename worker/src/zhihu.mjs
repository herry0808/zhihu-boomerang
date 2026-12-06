// Workers 和 Node 都能跑：不用 node: 内置模块
const delay = (ms, _v, { signal } = {}) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); }, { once: true });
});

const contentBase = 'https://developer.zhihu.com/api/v1/content/';
const completionUrl = 'https://developer.zhihu.com/v1/chat/completions';
const searchIntervalMs = 1100;

export function createZhihuClient({ accessSecret, fetchImpl = fetch, now = Date.now } = {}) {
  let searchQueue = Promise.resolve();
  let previousSearchStart = -Infinity;

  async function requestJson(url, { method = 'GET', body, signal } = {}) {
    if (!accessSecret?.trim()) {
      throw Object.assign(new Error('服务端未配置 ZHIHU_ACCESS_SECRET'), { code: 'ZHIHU_NOT_CONFIGURED' });
    }

    signal?.throwIfAborted();
    const response = await fetchImpl(url, {
      method,
      body,
      headers: {
        Authorization: `Bearer ${accessSecret.trim()}`,
        'X-Request-Timestamp': String(Math.floor(now() / 1000)),
        'Content-Type': 'application/json',
      },
      redirect: 'manual',
      signal,
    });
    if (!response.ok) {
      throw Object.assign(new Error(`知乎返回 HTTP ${response.status}`), { upstreamStatus: response.status });
    }
    return response.json();
  }

  async function requestItems(endpoint, params, signal) {
    const timeout = AbortSignal.timeout(8000);
    const url = `${contentBase}${endpoint}?${new URLSearchParams(params)}`;
    const result = await requestJson(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (result?.Code !== 0 || !Array.isArray(result?.Data?.Items)) {
      const code = Number.isSafeInteger(result?.Code) ? `（业务码 ${result.Code}）` : '';
      throw Object.assign(new Error(`知乎 ${endpoint} 未返回有效结果${code}`), { upstreamCode: result?.Code });
    }
    return result.Data.Items;
  }

  return {
    hotList: () => requestItems('hot_list', { Limit: 30 }),
    searchZhihu({ query, startTime, endTime, signal }) {
      const search = searchQueue.then(async () => {
        signal?.throwIfAborted();
        const waiting = searchIntervalMs - (Date.now() - previousSearchStart);
        if (waiting > 0) await delay(Math.ceil(waiting), undefined, { signal });
        signal?.throwIfAborted();
        previousSearchStart = Date.now();
        return requestItems('zhihu_search', { Query: query, Count: 10, SortBy: `CreateTime:none:(${startTime},${endTime})` }, signal);
      });
      searchQueue = search.catch(() => {});
      return search;
    },
    searchGlobal({ query, publishedAfter, signal }) {
      return requestItems('global_search', { Query: query, Count: 10, Filter: `publish_time>=${publishedAfter}` }, signal);
    },
    async complete({ model, messages, signal }) {
      const result = await requestJson(completionUrl, {
        method: 'POST',
        body: JSON.stringify({ model, stream: false, messages }),
        signal,
      });
      if (result?.error || (result?.Code != null && result.Code !== 0)) {
        throw Object.assign(new Error('知乎直答返回错误'), { upstreamCode: result.Code ?? result.error?.code });
      }
      return result?.choices?.[0]?.message?.content;
    },
  };
}

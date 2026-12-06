// 本机联调：用 Node 跑 Worker 的 /api/echo，密钥只从环境变量读
import { createServer } from 'node:http';
import worker from './src/index.mjs';

const env = { ZHIHU_ACCESS_SECRET: process.env.ZHIHU_ACCESS_SECRET, DAILY_ECHO_LIMIT: '1000' };
const ctx = { waitUntil() {} };
createServer(async (req, res) => {
  const r = await worker.fetch(new Request(`http://127.0.0.1:8787${req.url}`), { ...env, ASSETS: { fetch: () => new Response('dev', { status: 404 }) } }, ctx);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, '127.0.0.1', () => console.log('echo dev on http://127.0.0.1:8787'));

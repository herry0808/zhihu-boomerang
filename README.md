# 知乎回旋镖

> 十年前知乎吵过的问题，今天谁说中了？

知乎黑客松 S3 · AI × 知识与探索 赛道作品。

- 体验：https://verygoodperson.top （支持知乎账号一键登录，电脑和手机都能打开）
- 演示视频（3 分钟）：https://www.zhihu.com/pin/2113098616302838614
- 产品说明计划书：[docs/产品说明计划书.md](docs/产品说明计划书.md)
- 演示视频脚本：[docs/演示视频脚本.md](docs/演示视频脚本.md)

## 它做什么
把知乎十年前真实吵过的问题放回当年：先看三条当年的原话，用今天的眼光押一次；时间快进到 2026 年揭晓谁说中了、当年的赞投给了谁、说中的人多问了哪一句；最后把同类问题照回今天，看知乎上的人现在又在怎么吵。邮局门口的邮筒还能投任意话题，按年份翻知乎的回答，看十年里看法怎么变。

## 目录
```
site/       前端（Vite + TypeScript，原生 DOM）
  src/        页面：开屏 splash、河边街区 river、话题七章 topic、任意话题 echo、称号卡 title、音效 audio
  public/     油画、刘看山、音乐等素材
worker/     Cloudflare Worker：托管静态页面 + /api/auth/* 知乎 OAuth 登录 + GET /api/echo（任意话题）
  src/        知乎 OAuth 登录、知乎搜索与直答调用、取证、结果整理、禁区词、限流
  dev.mjs     本机联调接口
  pregen.mjs  预先生成推荐话题的结果
data/
  topics/     10 个精选话题（当年原话、赞数、判定、事实来源）
  reveal/     各话题揭晓页内容（思路线、证据数字、照回今天的三条回答）
  echo/       预先生成的推荐话题结果
  copy.json   界面文案
  map-quotes.json  街区彩蛋里的知乎金句
contract/   数据格式（types.ts）和数据检查脚本
tools/      选题取数工具、界面检查脚本
docs/       产品说明计划书、演示视频脚本
```

## 本地运行
需要 Node 20 以上。

```
cd site
npm install
npm run dev          # http://127.0.0.1:5180
```

任意话题要实时查知乎时，另开一个终端（密钥只从环境变量读，不写进任何文件）：

```
# 先把知乎开放平台的 Access Secret 放进环境变量 ZHIHU_ACCESS_SECRET
cd worker
node dev.mjs         # http://127.0.0.1:8787，前端开发服务器会把 /api 转过来
```

检查精选话题数据：

```
node contract/check-data.mjs data/topics --copy data/copy.json
```

## 部署
```
cd site && npm run build
cd ../worker
npx wrangler secret put ZHIHU_ACCESS_SECRET   # 只需一次
npx wrangler deploy
```

## 用到的知乎开放能力
- 知乎搜索：按发布时间区间筛选，按年份分段取回当年的回答。
- 全网搜索：补今天的事实和资料。
- 知乎直答模型：把每个年份段的回答归纳成“多数人怎么看、少数人怎么说”；原话只引用搜索结果里的真实回答。

## 素材与来源
- 话题原话、赞数来自知乎公开回答，均附原文链接；事实数据来自公开统计和媒体报道，均附来源。
- 街区和章节油画由 AI 图像模型生成，经人工挑选、扩画和拼接。
- 刘看山形象为知乎官方 IP，按赛事开放的素材使用。
- 背景音乐由队伍成员提供。

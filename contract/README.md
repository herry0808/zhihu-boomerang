# contract：数据格式约定

| 文件 | 是什么 |
|---|---|
| `types.ts` | 精选话题、揭晓内容、任意话题返回、错误和界面文案的数据格式，前端和 Worker 都按它读写 |
| `check-data.mjs` | 精选话题与文案的检查脚本（只需要 Node，不用装依赖） |

用法：
```
node contract/check-data.mjs data/topics --copy data/copy.json          # 平时
node contract/check-data.mjs data/topics --copy data/copy.json --prod   # 上线前（要求话题都已复核）
```

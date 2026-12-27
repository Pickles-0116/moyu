# Cloudflare 部署

把权威游戏服务器跑在 Cloudflare Workers + Durable Objects 上，静态客户端和 `/api/*` 都在同一个 Worker 里，`https://moyu.840236968.workers.dev/pvp/` 直接可玩，无需再跑本地 Node 服务。

## 部署

```powershell
npm install -g wrangler
cd pvp/worker
wrangler login
wrangler deploy
```

部署完成后访问 `https://moyu.840236968.workers.dev/pvp/`。第一次 `wrangler deploy` 会创建名为 `Room` 的 Durable Object。

## 结构

| 文件 | 作用 |
| --- | --- |
| `worker.mjs` | Worker 入口和 Durable Object，处理 `/api/create`、`/api/join`、`/api/state`、`/api/action` |
| `engine.mjs` | 从 `tools/pvp-balance.cjs` 抽出的权威引擎，平衡数值用 `balanced` 配置 |
| `wrangler.toml` | Worker 名称、静态资源和 Durable Object 绑定 |
| `public/pvp/` | 客户端静态文件，和 `pvp/` 下的同名文件保持一致 |

## 说明

- `public/pvp/client.js`、`index.html`、`style.css` 是 `pvp/` 下同名文件的副本，改客户端时两边要同步。
- 房间状态存在 Durable Object 内存里，对局进行中不会丢；两个玩家都断线后 Worker 可能回收实例，对局会重置。这是原型限制，正式版需要把快照写入 `state.storage`。
- 客户端走短轮询，Worker 在每次请求时按墙上时钟把对局补推进，没有后台定时器。

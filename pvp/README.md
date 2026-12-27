# 零度哨线 · 双人攻防

一人进攻、一人守城。守满 12 波算守方胜，生命归零或前线崩溃算攻方胜。数值使用平衡方案 v0.3。

## 本地运行

零依赖，Node 18 以上即可。

```powershell
node pvp/server.js
```

浏览器打开 `http://localhost:8787/pvp/index.html`。两台设备在同一局域网时，用运行服务器那台机器的局域网 IP 替换 `localhost`，一台创建房间、另一台输入房间码加入。

## 单人试玩

创建房间时在“机器人对手”里选一个攻方或守方策略，另一侧由服务器上的机器人接管。角色会自动匹配：你选攻方策略，机器人守城；你选守方策略，机器人进攻。

## 接口

短轮询协议，服务器 20 Hz 权威结算，客户端每 120 毫秒拉一次状态。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/create` | 建房间，可带 `opponentBot` 补位 |
| POST | `/api/join` | 用房间码加入，自动进入另一阵营 |
| GET | `/api/state` | 拉取 `code`、`role`、`token` 对应的快照 |
| POST | `/api/action` | 提交出兵、升级、购买、使用道具或点名 |

动作类型见 `pvp/client.js` 的 `onPanelClick`。服务器只信任它校验过的状态，客户端按钮按本地快照禁用。

## 部署

静态文件 `pvp/index.html`、`pvp/style.css`、`pvp/client.js` 可放到 GitHub Pages。服务器需要能跑 Node 的主机，客户端用 `?server=https://你的服务地址` 指向它。当前房间存在内存里，重启即清空；多房间并发的权威结算还需要把配置从全局改成按房间隔离。

也可以整包部署到 Cloudflare Workers + Durable Objects，静态页面和 `/api/*` 都在同一个 Worker 里，不需要再跑 Node。步骤见 `pvp/worker/README.md`。

## 验证

```powershell
node pvp/test.js
```

会启动服务器，验证建房、加入、双端同步、机器人补位、出兵和升级动作，以及终局结算。

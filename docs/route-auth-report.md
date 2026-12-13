# 收录评审意见与处理建议：HTTP 路由准入

> 状态：**未处理**。本文只记录 awesome-dsh-plugin 维护者的评审原话和处理建议，没有改动任何代码。
>
> 来源：收录 PR [#22510](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/22510)，已于 2026-12-12 16:22 UTC 合入。
> 维护者 fkysly 于 16:30 UTC 留下评论：[原文](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/22510#issuecomment-7655591203)。
>
> 名称说明：本仓库在 GitHub 上叫 `dsh-workspace-radar`（原名 `dsh-session-radar`），包名仍是 `@you-renjun/dsh-session-radar`。

## 一、评审原话

> 已合入！复核代码发现插件通过 `webServer.register` 注册了 HTTP 路由且未接入 DSH 宿主准入层（`connection.requestRejection` / `connection.admit` 或 `connection.fetch.register`），同时 `engines.dsh` 未限定为 `>=0.2.3`，因此合入后已在描述末尾补充了中英文 HTTP 路由风险披露。
>
> 后续如需移除该提示，可任选以下两条路径之一调整并在新 PR 中同步更新描述：
> 1. **路径 A**：在路由入口接入 `connection.requestRejection(req)` / `connection.admit(req)` 或迁移至 `connection.fetch.register`。
> 2. **路径 B**：若改用 DSH 0.2.3+ 原生路由鉴权，请在 `package.json` 中将 `engines.dsh` 限定为 `>=0.2.3` 并声明路由 `auth: "required"`。

条目描述的末尾因此被追加了一句，中英文各一条：

> 其 HTTP 路由未做 DSH 权限校验，浏览器中打开的任意网页都可能直接调用。
>
> Its HTTP routes have no DSH access check, so a web page open in your browser could call them.

## 二、建议

### 本仓库的实际情况

- `index.js:155` 用 `webServer.register` 注册了三个路由：`GET /api/dsh-session-radar/state`、`POST /api/dsh-session-radar/read`、`POST /api/dsh-session-radar/order`。插件只注入了 `webServer`。
- 每个处理函数的第一行是自己写的栅栏 `fenced()`（`host/routes.js:125`）。它要求连接地址和 `Host` 头都是回环；带 `cf-connecting-ip` 或 `x-forwarded-for` 的请求拒绝；`Sec-Fetch-Site: cross-site` 拒绝；`Origin` 必须与 `Host` 一致。不满足返回 403。
- 所以「浏览器中打开的任意网页都可能直接调用」对这个插件并不成立：跨站网页发出的请求会被挡住。维护者指出的事实本身没错，它确实没有接入 DSH 的准入层，用的是自己写的一道。
- `engines.dsh` 目前是 `>=0.2.2-rc.1`。

### 建议怎么处理

1. **先开新 PR 说明现有栅栏，请维护者去掉这句披露。** 这一步不用改代码，把上面「实际情况」里的几条写进说明即可。只改 `data/plugins/r56661828-cloud__dsh-workspace-radar.yml`。仓库里有先例，#22483 的标题就是「remove route auth disclosure for morphz-ai/morphize#dsh-plugin」。
2. **如果维护者坚持要接入宿主准入层，再走路径 A。** 这三个路由只给已登录的界面用，加登录校验不影响功能。做法是给 `inject` 加上 `connection`，在三个处理函数开头调用 `requestRejection(req)`。动手前先确认它的 Host/Origin 栅栏覆盖了现有 `fenced()` 挡住的几种情况：非回环连接、带转发头、跨站。
3. **路径 B 目前走不了。** 本机安装的 DSH（`@deepseek-ai/dsh` 0.2.0-rc.2）里 `WebRoute` 没有 `auth` 字段，要先升级到 0.2.3+ 并把 `engines.dsh` 提到 `>=0.2.3`。

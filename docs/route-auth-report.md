# 收录评审意见与处理建议：HTTP 路由准入

> 状态：**第四节的做法已在 DSH 0.3.0-rc.1 上作废并重做**，现行实现见第五节；2026-12-15 已在 DSH 0.3.0-rc.2 上复核通过，见第六节；尚待用新 PR 请求移除披露。第一、二节的评审原话逐字保留，未做改动。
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

- `index.js:155-157` 用 `webServer.register` 注册了三个路由：`GET /api/dsh-session-radar/state`、`POST /api/dsh-session-radar/read`、`POST /api/dsh-session-radar/order`。插件只注入了 `webServer`。
- 每个处理函数的第一行是自己写的栅栏 `fenced()`（`host/routes.js:125`）。它要求连接地址和 `Host` 头都是回环；带 `cf-connecting-ip` 或 `x-forwarded-for` 的请求拒绝；`Sec-Fetch-Site: cross-site` 拒绝；`Origin` 必须与 `Host` 一致。不满足返回 403。
- 所以「浏览器中打开的任意网页都可能直接调用」对这个插件并不成立：跨站网页发出的请求会被挡住。维护者指出的事实本身没错，它确实没有接入 DSH 的准入层，用的是自己写的一道。
- `engines.dsh` 已在本轮（2026-12-14）从 `>=0.2.2-rc.1` 提到 **`>=0.2.2-rc.5`**，对齐 npm 上发布的最新版本（`npm view @deepseek-ai/dsh version` = `0.2.2-rc.5`）。

### 建议怎么处理

1. **先接入准入层，再用同一个 PR 请求去掉披露。** 不采用「只发 PR 解释现有栅栏」的做法：维护者的诉求是结构性接入，靠解释换删除每发一版都可能被重新贴上，成本更高；而且现有栅栏本身在 `trustedHosts` 下就有缺陷（见第三节第 1 条）。PR 里同时改上游的 `data/plugins/r56661828-cloud__dsh-workspace-radar.yml` 与英文描述。仓库里有先例，#22483 的标题就是「remove route auth disclosure for morphz-ai/morphize#dsh-plugin」。
2. **主改法：路径 A。** 这三个路由只给已登录的界面用，加准入校验不影响功能。做法是给 `inject` 加上 `connection`，在三个处理函数开头调用 `requestRejection(req)`；返回拒绝状态时照它给的状态码回 403/401，不再走自写的 `fenced()`。`requestRejection` 的官方语义正是「把 Connection 的 Host/Origin 校验与浏览器鉴权应用到另一条 Web 路由上」，覆盖了现有 `fenced()` 挡住的几种情况：非回环连接、带转发头、跨站。
3. **路径 B 目前走不了。** 本机安装的 DSH（`@deepseek-ai/dsh` **0.2.2-rc.5**）里 `WebRoute` 接口只有 `kind` / `path` / `handler`，没有 `auth` 字段（实测 `dsh-host-webserver` 的 `index.d.ts`），所以「声明路由 `auth: "required"`」这条路在当前发布版上不存在。

   > 2026-12-14 补：这条结论**已被 0.3.0-rc.1 推翻**。该版本给 `WebRoute` 加上了 `auth`（默认 `'required'`），路径 B 成为官方做法，本插件已据此重写，见第五节。

## 三、尚未记录的风险

复核代码时发现的、上文没有覆盖的风险。按严重程度排列。

### 1. 现有栅栏在 `trustedHosts` 配置下会误伤（功能缺陷，不只是安全问题）

`fenced()` 要求「必须回环」。而宿主支持 `trustedHosts`（局域网、隧道、反向代理）：用户明确配置放行后，
宿主愿意接受这个连接，**我们却一律 403**。也就是说插件在受支持的配置下是坏的。

这同时说明：现有栅栏不是宿主准入层的等价物，它只是把「本机」这一个特例实现了出来。
接入 `connection.requestRejection` 之后，放行与否交给宿主策略，这个缺陷顺带消失。

### 2. 接入准入层是 breaking change

`inject` 增加 `connection`、并把 `engines.dsh` 提到 `>=0.2.2-rc.5`，结果是**低于该版本的宿主直接不加载插件**
（DSH 的 engines 不满足时拒绝激活）。对已经装了的用户，这是一次必须写进更新说明的硬切换。
如果不希望破坏老用户，唯一办法是改成可选探测（`ctx.get('connection')` 拿不到时退回 `fenced()`），
但那样「未接入准入层」这件事在旧宿主上依然成立。

### 3. `Origin` 缺席即放行，是本机信任边界而非浏览器边界

`isLoopbackRequest()` 的顺序是：校验 socket 与 `Host` 都是回环 → 拒绝转发头 → 拒绝
`Sec-Fetch-Site: cross-site` → **`origin === undefined` 时直接返回 true**，否则要求 `Origin` 与 `Host` 一致。

也就是说：本机上任意进程（`curl`、脚本、其他应用）不带 `Origin` 也能读写 ledger。
这是合理取舍——ledger 是本地数据，本机进程本来就读得到磁盘——但它是一个**显式接受的风险**，
上文「跨站网页挡得住」的表述容易被读成「什么都挡住了」。

### 4. 四种防护有主次，不能并列看待

现有栅栏里的四道检查并不等权：

| 检查 | 覆盖 | 是否可依赖 |
|---|---|---|
| socket + `Host` 回环 | 非本机来源、DNS rebinding | 主，可靠 |
| 拒绝 `cf-connecting-ip` / `x-forwarded-for` | 反向代理背后 | 主，可靠 |
| `Origin` 与 `Host` 一致 | 浏览器跨站发起 | **真正兜底的浏览器防线** |
| `Sec-Fetch-Site: cross-site` | 仅 Chromium 系浏览器会发这个头 | 只能算纵深，Firefox/Safari 不发 |

写操作还额外受「必须是 JSON 体」保护：`application/json` 的跨站 POST 会触发 CORS 预检，预检不带凭证。
所以真正的组合是 **`Origin` 校验 + JSON 体要求**；`Sec-Fetch-Site` 是加分项。
将来若要精简这套逻辑，删掉哪一条后果不同，不能当成四条等价冗余。

### 5. 维护者给的第三条路没有评估

维护者列了三个选项：`connection.requestRejection` / `connection.admit` / **`connection.fetch.register`**。
上文只评估了前两个的「路径 A」，以及 `WebRoute.auth` 的「路径 B」，第三条没写。

实测：`HostConnectionFetch` 在 0.2.2-rc.5 中存在（`dsh-client-connection` 的 `rpc.d.ts` 里有 `readonly fetch: HostConnectionFetch`）。
把三条路由迁成 fetch 路由是有可能的，且比在 handler 里逐条调用 `requestRejection` 更「原生」。
选择不迁的理由需要写清楚（例如：`webServer.register` 是同步 `WebRoute`，迁到 fetch 要改响应形态与测试），
否则容易在 PR 里被追问。

## 四、处理结果（2026-12-14）

代码已按路径 A 接入宿主准入层。

### 改了什么

- `index.js`：`inject` 由 `['webServer']` 改为 `['webServer', 'connection']`；三个路由共用一次
  `makeRouteGuard(ctx.connection)`。
- `host/routes.js`：删除自写的 `fenced()`，改为 `makeRouteGuard(connection)`，分两层：
  1. `connection.requestRejection({ headers })` 先判；拒绝时把它的状态码原样透传
     （401 = 无凭证，403 = 不受信来源），不再统一压成 403。
  2. 仍**保留回环 socket 检查**，但只在 `allowsRemoteAuthorities === false` 时生效。
     `requestRejection` 只拿得到 `headers`，`Host` 可以伪造，socket 不行；
     而一旦运营者显式开了 `trustedHosts`，宿主本来就愿意放行远端，此时再套回环规则
     就会把受支持的部署打成 403——这正是第三节第 1 条那个缺陷。
  3. `requestRejection` 抛错时返回 403，**不让异常变成放行**。
- `test/host.test.mjs`：新增 4 条——宿主 401/403 透传（含写路由）、回环仍生效、
  `trustedHosts` 下不被误伤、准入层抛错时拒绝。全量 79 pass。

### 线上验证

重启 `dsh web` 之后实测：

| 请求 | 结果 |
|---|---|
| 浏览器内 `fetch('/api/dsh-session-radar/state')` | **200**，通知卡 2 张、侧栏行正常，控制台无插件报错 |
| `curl` 无 cookie | **401** `{"ok":false,"error":"unauthorized"}` |
| `curl` 带 `Origin: https://evil.example` | **403** |

即：面板照常工作，而**本机任意进程不经认证已不能再读写 ledger**（第三节第 3 条的风险随之关闭）。

### 仍未完成

- 上游 `awesome-dsh-plugin` 的描述披露还在，需要发新 PR 引用本文与上述证据请求移除。

## 五、DSH 0.3.0-rc.1 后重做（2026-12-14）

0.3.0 删掉了 `requestRejection`，同时把「路由级鉴权」补进了 `WebRoute`。第四节的实现因此整体作废。

### 上游变化（实测）

| 项 | 0.2.2-rc.5 | 0.3.0-rc.1 |
|---|---|---|
| `connection.requestRejection` | 有 | **已删除**（整个安装目录 0 命中） |
| `connection.admit(request)` | 有 | 有，返回 `{ peer }` 或 `{ rejection: 401 \| 403 \| 503 }` |
| `WebRoute.auth` | **不存在** | 存在，缺省即 `'required'` |
| 准入由谁执行 | 插件在自己的 handler 里调 | `WebServer.authorize()` → `webserver/authorize` waterfall，监听由 Connection 注册 |

### 决定性证据

第四节的 `makeRouteGuard` 在 0.3.0 上**永远不会执行**。用 `curl` 打插件路由，拿到的是 WebServer 自己的纯文本
`unauthorized` / `forbidden`（`dsh-host-webserver/src/index.ts`：`res.end(admission.status === 401 ? 'unauthorized' : …)`），
而不是插件写的 JSON `{"ok":false,…}` —— 请求在 handler 之前就被宿主拒绝了。

### 现行实现

- `index.js`：`inject = ['webServer']`。不再注入 `connection`，也不再调用任何准入 API。
- `host/routes.js`：删除 `makeRouteGuard` 与四个回环判定函数；三条路由显式声明 `auth: 'required'`；
  handler 只保留宿主留给插件的一条校验 —— `peer.principal.kind === 'owner'`，写法照抄 `dsh-host-open-in-app`。
  token 认证建立的 peer 同样是 owner，远程访问不受影响。
- `package.json`：`engines.dsh >= 0.3.0-rc.1`，版本 2.0.0（丢掉 0.2.x 宿主，属 breaking）。
- `test/host.test.mjs`：删掉全部回环/透传断言，改为断言三条路由都声明 `auth: 'required'`、非 owner peer 得到 403
  且不触碰账本、owner peer 走原路径。

### 对披露的影响

维护者给的**路径 B**（声明 `auth: "required"` + 限定 `engines.dsh`）现在既是官方做法，也是本插件实际采用的实现。
第四节「路径 A」里对 `requestRejection` 的依赖、以及 `engines` 上 `>=0.2.3` 的争执（npm 从未发布过 0.2.3）一并消失：
现在限定的是真实存在的 `0.3.0-rc.1`。

本插件已不含任何自实现准入代码，条目描述里「其 HTTP 路由未做 DSH 权限校验」这句已经不成立。

## 六、DSH 0.3.0-rc.2 复核（2026-12-15）

0.3.0-rc.2 对插件没有新增改动要求，结论逐项如下：

- **升级指南**：安装版 `docs/upgrade-guide/` 中从 rc.1 升到 rc.2 只有 `v0.3.0-rc.1/cua-bundle-retired`
  （电脑操作从可选组合包改为内置插件配置），与雷达无关。
- **上游源码差异**：逐包对比 rc.1 与 rc.2，`dsh-host-webserver`、`dsh-client-connection`、`dsh-session`、
  `dsh-api-session-controller`、`dsh-session-query`、`dsh-client-ui-primitives`、`dsh-client-ui-sidebar`、
  `dsh-client-ui-layout`、`dsh-client-ui-workspace`、`dsh-client-ui-context-menu`、`dsh-client-locale`、
  `dsh-api-workspace-controller`、`dsh-client-ui-slots`、`dsh-package-manifest`、`dsh-plugin-manager`、
  `dsh-host-authentication-token` 的插件相关源码无变化（差异只有版本号、注释和 README 链接变化）。
  `WebRoute.auth`、`handler(req, res, peer)`、`peer.principal.kind === 'owner'` 契约不变。
- **硬契约核对**：`OUTCOME_KINDS` 与上游 `TurnEndReasonMap` 仍是同一组 7 个 kind；chunk 导出审计
  `OK: all 78 chunk references resolve`；单测 76 pass / 0 fail。
- **线上复核**（本机已重启到 0.3.0-rc.2）：浏览器内 `fetch('/api/dsh-session-radar/state')` 返回 **200**
  （15909 字节），面板渲染 10 组 / 3 个过滤器 / 1 个 runner，无 `slotError` 与 `undefined`/`NaN`/`Invalid`；
  `curl` 无 cookie 得 **401** `unauthorized`，带 `Origin: https://evil.example` 得 **403** `forbidden`。
- **版本声明**：按 dsh-doc《DSH version and `engines.dsh`》以运行版本为下界，`engines.dsh` 改为
  `>=0.3.0-rc.2`；包版本仍为 `2.0.0`（第五节的破坏性改动尚未发布，同属 2.0.0）。

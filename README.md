# dsh-session-radar

> 把「会话」变成一块能扫一眼的面板：正在跑什么、哪些失败了还没看、哪些在等我确认。

DSH Web 的左侧栏会列出会话，但看不出状态。会话雷达在侧栏加一行入口，点开是一块主区面板：顶部三张状态卡是筛选快捷键，下面是按工作区分组的会话列表。未读标记存在 Host 上，换一个浏览器打开，看到的是同一份状态。

![会话雷达面板](docs/screenshots/panel.png)

## 功能

- **三种状态，一眼分辨**：`进行中`（含正在跑的子代理）、`未读`（已完成或失败但还没看）、`待确认`（`approval`、`plan-review`、`question` 三种真正会等你的交互）。
- **顶部卡片即筛选**：点一次只看该状态，再点一次或点「清除」恢复全量。
- **按工作区分组**：每组显示会话数与进行中数量；没有归属工作区的会话进「未分组」。分组卡是**手写**的，不是套壳官方 `DisclosureRow`——后者的子节点是条件渲染的，展开过程无法动画。手写换来的三件事：左侧状态色轨（四态一色）、竖线分隔的计数条（数字右对齐成列），以及用 `grid-template-rows: 0fr → 1fr` 实现的高度过渡（由浏览器自己算真实高度，不测量 DOM），配合行级 `--sr-row-i` 做错峰淡入。状态点仍用官方 `StateDot`（进行中是真转圈），时间用官方 `relativeTime`，全部动效在 `prefers-reduced-motion: reduce` 下关闭。
- **未读标记由 Host 保存**：落在 `<dshHome>/dsh-session-radar/state.json`，不再是 localStorage，所以两个浏览器不会各记各的。
- **失败/中断会被记下来**：Host 监听 `session/event` 的回合结束原因（`completed`、`aborted`、`blocked`、`error`、`max-tokens`、`interrupted`、`forked`），不是靠前端猜。
- **启动回填**：首次启动会读最近 7 天、最多 80 个会话的日志尾部，让面板立刻有内容；并发 3，找不到 session 服务就安静跳过。
- **只读视图**：浏览器侧不写 localStorage，所有状态写入都走 Host 路由。
- **第二入口（通知卡）**：右上角一叠通知卡，**每个会话一条**，只靠状态驱动——没有关闭按钮，也没有自动消失。
  每条卡左边是一个火柴人小场景（同一张桌子、同一本翻开的书，只有动作随状态变）：
  写作业（进行中）／举手（待确认）／手托着头（未读＝已完成，等你来看）。
  这三个动作是用正视骨架算出来的，不是手调坐标，规则见[火柴人骨架笔记](docs/stickman-rig.md)。
  - 出现：该会话未读（或进行中 / 待确认）
  - 消失：你把它读掉了，或者主区正显示着它。点通知卡直接进入那个会话，于是它自己消失
  - 回来：离开但状态还在（例如它仍在跑），它就重新出现
  - 主区是会话雷达面板时，整叠通知不显示——那个面板本来就是完整的浏览器
  - 超过 5 条折叠成「还有 N 个」，点开是同一批会话的紧凑列表
  - 标题重复时自动补区分后缀（工作区 / 时间 / 4 位 id），且后缀排在状态标签后面、不会被截断
- **两处口径一致**：通知卡和面板**共用同一套目录规则**——只算顶层会话
  （`origin !== 'subagent'` 且非 `blank`），并排除已归档。子代理的子会话属于
  父会话的工作，不是一条可以单独去答复的会话。

  这条不是洁癖。1.2.0 曾漏掉它：面板显示「未读 0」，通知卡却列出 57 条，
  因为 `notifyDeck` 直接遍历了 `list.ids`。用户看到的第一句话就是
  「你这些未读哪来的？」。**任何新增的「列出会话」界面都必须复用
  `isTopLevelEntry` + 归档过滤**，否则两处数字一定对不上。
  细节见[插槽组件的坑](docs/slot-pitfalls.md)第 7 条。

## 安装

从 Gitee 安装（需要 DSH ≥ 0.3.0-rc.2）：

```sh
dsh plugin --profile web add git+https://gitee.com/you-renjun/dsh-session-radar.git
```

装完重启 `dsh web`。侧栏会出现「会话雷达」入口。

> 本包不含构建脚本，前端产物 `client.js` 已预构建并入库，不需要 `allowBuilds` 授权。

## 数据与路由

| 项 | 说明 |
|---|---|
| 状态文件 | `<dshHome>/dsh-session-radar/state.json`（原子写：临时文件 + rename，250ms 防抖，失败重试一次且不抛进插件 apply） |
| `GET /api/dsh-session-radar/state` | 读整份账本 |
| `POST /api/dsh-session-radar/read` | 标记已读 |
| `POST /api/dsh-session-radar/order` | 保存分组顺序 |
| 刷新节奏 | 页面可见时每 15 秒重读；写已读有 120ms 合并窗口 |

正文上限 64 KiB，超限直接拒绝；写失败只会让这一轮标记丢失，不会让 Host 崩。

## 兼容性

- `engines.dsh >= 0.3.0-rc.2`。
- 只在 DSH Web 下有效；headless profile 里没有 `dsh.client` 入口。
- 三条 HTTP 路由都声明 `auth: 'required'`，准入交给宿主：`WebServer` 在调用 handler 之前先走 `webserver/authorize`（由 Connection 注册），完成 Host/Origin 信任校验与浏览器凭证校验，拒绝时直接回 401 / 403 / 503。插件自己不实现任何准入，`curl` 直连得不到插件的响应体。
- handler 只额外校验 peer 的 `principal.kind === 'owner'`（token 认证的 peer 同样是 owner）。
- `dsh.client.inject` 依赖 7 个官方客户端包（`dsh-client-ui-sidebar`、`dsh-api-session-controller` 等），版本随宿主走，不单独安装。

## 开发

```sh
node --test test/*.test.mjs   # host 与 client 核心逻辑的单测
```

- `index.js` — Host 半边：账本、事件订阅、回填。
- `client.js` — 浏览器半边：侧栏行 + 主区面板 + 三张状态卡。
- `host/` — `state.js`（账本）、`routes.js`（三个路由）、`outcome.js`（回合结果归一化）、`http.js`（有上限的 JSON 读写）。

## 许可证

[MIT](./LICENSE)

## 发版

上架 dsh-market 的剩余步骤（GitHub 镜像、topic、awesome-dsh-plugin PR、npm 可选）见 [PUBLISHING.md](./PUBLISHING.md)。

## 开发笔记

- [火柴人骨架笔记](docs/stickman-rig.md)：正视投影为什么不能当侧视画、桌高为什么要由骨架反推、IK 两个肘解怎么选、以及描边为什么是世界单位。
- [插槽组件的坑](docs/slot-pitfalls.md)：静默失败的插槽渲染、`shell.overlay` 的时序陷阱、hook 数量与 React #321、以及为什么纯函数测试抓不到这些。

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
- **第二入口（悬浮框）**：会话页头右端——宿主的【更多操作】与【打开侧边栏】之间——挂一枚雷达图标 + 实时计数。**只在进行中 / 未读 / 待确认有内容时出现**，全部为空时整枚入口不渲染，页头恢复原样。点开是一个向下展开的右对齐卡片：每个活跃状态一行，标题 + 该状态的火柴人动作（进行中=奔跑、未读=吹气成环、待确认=躬身伸手等待）+ 会话数，底部「打开会话雷达」直达面板。这个入口是给「侧边栏收起、人在会话里」这一种情况准备的：那正是承载这些信息的侧栏行不在屏幕上的时候。

**默认展开**：入口一出现卡片就是开的，收起完全交给用户——Esc、点外部、右上角 `✕` 三条路。收起之后不会自己弹回来，直到这批状态全部清空、下一批新状态出现为止（否则那个关闭按钮就是假的）。点「打开会话雷达」或点某一行会话属于「离开」而不是「关闭」，不算用户放弃了这个卡片。

**多个会话同时进行中**：每个状态下面直接列出**这几个会话的名字**，点任意一行直接跳进去（同时标为已读）。只有总数的时候你只知道「有 3 个在跑」，而这个卡片要回答的是「哪 3 个」——毕竟你就站在其中一个里面。

## 安装

从 Gitee 安装（需要 DSH ≥ 0.2.2-rc.1）：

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

- `engines.dsh >= 0.2.2-rc.1`。
- 只在 DSH Web 下有效；headless profile 里没有 `dsh.client` 入口。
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

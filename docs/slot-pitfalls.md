# 插槽组件的坑（1.2.0 踩过的）

这份笔记记录开发 1.2.0 通知卡时真实撞到的失败，以及每条的确诊手段。
它们都不在文档里，只能靠撞。

## 1. 插槽渲染失败是静默的

shell 的 `SlotErrorBoundary` 捕获异常后只渲染：

```html
<div data-slot-error="conversation.session.header.utilities"></div>
```

空的，没有 message，控制台也没有一行。表现就是「组件不渲染」，可以盲猜几小时。

**确诊手段**：在入口 `client.js` 顶部临时挂钩子，再刷新页面读回来：

```js
window.__ERRS__ = []
const orig = console.error
console.error = (...a) => {
  window.__ERRS__.push(a.map(x => (x && x.stack) || String(x)).join(' '))
  return orig.apply(this, a)
}
```

`componentDidCatch` 会走 `console.error`，所以这样能拿到完整堆栈。查完记得删。

## 2. `shell.overlay` 不能挂数据驱动的 UI

`shell.overlay` 是 `{ kind: 'list', scope: 'root' }`，在应用启动早期、会话目录就绪
**之前**渲染。它拿到的 `sessions.list` 快照是空的，而且之后不再更新——实测
`ids.length === 0` 且 6 秒不变。

会话页头的 `conversation.session.header.utilities` 是 session 作用域，渲染时目录
已就绪。需要常驻浮动的 UI 挂在它上面，再用 `position: fixed` 自己定位，页头
不会因此多占布局。

## 3. hook 数量必须恒定（React #321）

错误原文：`Rendered more hooks than during the previous render`。

两个来源：

- **`useRadarData` 有条件 hook**：它内部 `hook === null ? EMPTY : hook(...)`，
  而 `props.useSessionStatus` 只在 session 作用域插槽里有。换插槽就换 hook 数。
  通知卡不需要实时状态流，直接读 `ctx.sessions.list` 和 ledger store。
- **`useStore(ctx.layout.panelInfo)`**：`layout` 可能解析不到。改成
  `useEffect` 里 `subscribe` + `useState` 镜像，hook 数恒定。

**确诊手段**：在组件里写 `window.__STEP__ = 'enter' / 'data' / ...` 序列标记，
看它停在哪一步；再对可疑调用套 `try/catch` 把 message 存到 window。

## 4. `formatRelative(ts, now, t)` 三个参数

少传第三个会直接 `TypeError: t is not a function`，而它发生在 deck 构建阶段，
表现同样是「插槽静默不渲染」。纯函数测试没抓到，因为测试也没传。

## 5. 纯函数测试抓不到插槽组件

`notifyDeck` 的测试全绿，组件却根本渲染不出来。补了真实渲染测试
（`test/client-core.test.mjs` 里的 `renderWithHooks`）：mini hook 运行器跑
effect、应用 setState 后重渲染，并校验**每次渲染的 hook 数量与上次一致**，
不等就抛错模拟 #321。上面第 3 条就是它抓到的。

## 6. 截断会吃掉区分信息

标题重复时补的区分后缀如果拼进标题字符串，会被 `text-overflow: ellipsis`
截掉——等于没补。后缀必须是**独立的、不可收缩的**元素，排在不截断的位置。
当前实现：后缀排在状态标签之后，标题独占一行。

## 7. 面向目录的列表必须复用面板的目录规则

通知卡一度列出 57 条，而面板显示未读 0。原因：`notifyDeck` 直接遍历
`list.ids`，而面板走 `isTopLevelEntry`（排除 `origin === 'subagent'` 与
`blank`）和归档过滤。于是每个子代理的子会话都被当成独立会话弹了出来。

实测：账本里 88 条有结论的会话，其中约 57 条是子代理子会话/空白会话；
真正的顶层会话只有 20 多条，且全部已读。

**规则**：任何"列出会话"的新界面，都要和面板共用同一套筛选（顶层、未归档），
否则两处数字一对不上，用户第一句话就是「你这些是哪来的」。

## 8. 口径分歧靠结构解决，不靠自觉

同一类问题在这一个功能里出现了三次：子会话被当成独立会话（57 vs 0）、
状态标签（待确认 vs 进行中）、以及面板与通知卡各写一遍过滤规则。

现在的约束是两条共享函数，**新增任何「列出会话」的界面都必须走它们**：

| 函数 | 位置 | 约束 |
|---|---|---|
| `catalogRows(list, workspaces)` | `client.state.js` | 哪些会话可被列出：顶层、非空、未归档、去重。面板的 `buildViewModel` 与通知卡都调用它 |
| `notifyKind(status, unread)` | `client.state.js` | 状态如何投影成通知种类。`subagent → running` 是唯一允许的差异，写在这里而不是散在组件里 |

配套的 `panel and deck agree on every session` 测试用一份刁钻语料（子会话、
空白、归档、pending、running、未读成功/失败、已读）同时渲染两个界面，断言：

1. deck 出现的会话必须在面板里
2. 两边状态一致（除 `subagent → running` 这条明示映射）
3. 不合格的会话两边都没有

注意：**测试只覆盖它枚举到的形状**，真正拦住写错的是共享函数——
没有第二处可以自己过滤的地方。

## 9. 页头高度只能实测，`--dsh-frame-*` 在 Web 下是空的

想在会话页头下方定位浮动 UI 时，`--dsh-frame-overlay-top`、`--dsh-frame-top-clearance`、
`--dsh-frame-chrome-top` 三个变量在 Web 构建里**都是空字符串**，不能当基准。

页头本身也没有稳定的 data 属性（只有 `class="wSkVaW_header"`，前缀是构建哈希）。
**插槽锚点本身没有盒子**：`[data-slot="conversation.session.header.utilities"]`
是 `display: contents`，`getBoundingClientRect()` 恒为 0×0 —— 从插槽读不到高度。

能走的路径有两条，都指向同一个元素（`class` 前缀是哈希，只能靠 `[data-window-drag]`）：

- 从自己的节点往上：`node.closest('[data-window-drag]')`（组件就挂在这条 bar 里）
- 从页头右下角座位往上：`document.querySelector('[data-conversation-header-corner]').closest('[data-window-drag]')`

实测两条返回同一个元素。

实测（1920×846，非全屏 Web）：`top: 0`、`bottom: 76`、`height: 76`
（`titleRow` 30 + `tabs` 25 + 上内边距 10 + 下边距）。

**量 bottom 而不是 height**：全屏/带平台 chrome 时这条 bar 不一定从 y=0 开始。

如果只是要把浮动 UI 对齐到标签行（而不是整条 bar 下方），更精确的目标是
内层 tablist：`[data-conversation-tabs]` 带稳定属性，实测 `top 50 / height 25`。
注意同一行里单个标签按钮 `.wSkVaW_tab` 是 `top 40 / height 35`——它靠
`margin-top: -10px` + `padding-top: 10px` 向上顶进标题行，取它会把起点
量早 10px。

## 10. `git checkout <file>` 会清空未提交改动

调试到一半执行它「回滚一小处」，整个文件的当天改动全部退回上次提交。
`git checkout .` / `git restore` 同理。调试期只用精确 `edit`，需要备份就
`cp` 或 `git stash`。
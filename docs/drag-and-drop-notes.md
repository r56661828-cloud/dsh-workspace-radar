# 会话雷达 · 拖拽排序开发笔记

记录 dsh-session-radar 分组卡片拖拽排序从零到可用的全过程，重点是**踩过的坑**和**为什么最后这么做**。面向未来的自己：这些结论绝大多数不是设计出来的，是被真机打回来之后改出来的。

---

## 一、总体设计

拖拽只做一件事：调整工作区分组卡片的顺序。一共有四个关键决策：

| 决策 | 结论 | 理由 |
| --- | --- | --- |
| 拖拽中卡片是否移动 | **不动**，只高亮落点 | 手还没松开列表就自己重排，读起来像插件抢跑了 |
| 松手后如何排序 | **FLIP**（先记位置 → 立即提交 → 反向位移 → 释放） | 只有一套坐标系，杜绝双重动画抖动 |
| 落点判定 | **只看落在哪张卡**，不看上下半区 | 分辨上下半区靠几像素光标高度，人眼根本看不见 |
| 展开状态 | 全程保留 | 拖拽不该顺带改别的状态 |

---

## 二、踩过的坑

### 坑 1：`--dsw-alias-brand-primary` 在这套主题里是近白色，不是蓝色

**现象**：落点指示线在本地预览里是蓝色，真机上是 `rgb(249, 250, 251)` 近白色，等于没有指示。

**原因**：`--dsw-alias-brand-primary` 在当前主题下解析为 `#f9fafb`。而我的本地预览页自己定义了蓝色 `--dsw-alias-brand-primary: #5b9cff`，**整个本地验证的前提是假的**。

**结论**：

- 落点用 `--dsw-alias-state-business-primary`，实测 `color(srgb 0.620392 0.751961 1)`，是真正的蓝，且不与四种状态色（绿/琥珀/红）冲突。
- **不要在本地 mock 里重新定义 DSH 主题变量**。mock 里定义的变量若与真实主题不一致，验证结论就是错的。要验颜色，只能进真机读 `getComputedStyle`。

### 坑 2：全局状态类泄漏到所有卡片

**现象**：拖拽期间列表里**每一张卡**都带 `is-drop-below`。

**原因**：`dropEdge` 是组件级状态，渲染时写的是

```js
if (dropEdge === 'below') cardClass.push('is-drop-below')
```

漏了 `dropTarget === group.id` 判断。

**结论**：凡是「当前拖拽目标」相关的类，**必须同时判断目标 id 和自身 id**。这个 bug 只有在 10 张卡的列表里真拖一次才会显形，两张卡的静态预览永远碰不到。

### 坑 3：卡片高度不是常数，“一个身位”不能乘固定步距

**现象**：跨过一张展开的卡片时，位移量严重错位。

**原因**：列表里展开的卡片是 **433px**，折叠的只有 **62px**。用「身位数 × 固定 stride」计算位移，遇到展开卡必然错。

**结论**：

- 展开卡 433px、折叠卡 62px（60 头部 + 2 边框），列表 gap **10px**。
- 需要位移时，**按真实高度累加**，不要假设等高。
- 更彻底的做法是 FLIP：根本不需要预先算位移量，浏览器布局自己会算。

### 坑 4：1px 误差会累积

**现象**：拖动跨过几张卡后，间距从 10px 变成 10.7 / 9.3 交替。

**原因**：采样时机不对，拿到的是动画中间值（63px 而非 62px）。一张差 1px，跨三张就差 3px。

**结论**：测量必须等到布局**稳定**——判据是「所有卡片高度差 < 0.5px」，而不是「都小于某个阈值」。后者在动画中途也能满足。

### 坑 5：预计算位移 + 定时提交 = 双重动画抖动

**现象**：松手后卡片「跳 → 回弹 → 再滑」三段式抖动。采样可见 `t:240` 瞬间跳 72px，`t:300` 又跳回去。

**原因**：位移用 180ms 过渡，提交在 220ms，加上 React 渲染延迟，**位移还没走完顺序就已提交**，两套坐标系重叠。

**结论**：改用 FLIP。时序是

1. drop 时记录每张卡当前 `top`
2. **立即** `markOrder()` 提交新顺序
3. `useLayoutEffect` 里测量新 `top`，算出 `topBefore - topAfter`，写入 `--sr-flip`
4. 下一帧（双 `requestAnimationFrame`）加 `is-releasing` 并清空 `--sr-flip`

全程只有一套坐标系，物理上不可能抖。

### 坑 6：parking 阶段必须禁用过渡

**现象**：FLIP 加完，卡片完全不动。

**原因**：基础规则 `.sr-group` 上有 `transition: transform 200ms`。`--sr-flip` 规则只设了 `transform` 没覆盖 `transition`，于是卡片**缓慢滑进偏移位置，再滑回来**，绕了一圈。25ms 采样时它还在起点附近，看起来像没动。

**结论**：

```css
.sr-group[style*='--sr-flip'] {
  transform: translateY(var(--sr-flip, 0px));
  transition: none !important;   /* parking 必须瞬时 */
}
.sr-group.is-releasing {
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1) !important;
}
```

**通用教训**：给元素加 `transform` 动画时，先查基础规则上有没有已有的 `transition` 覆盖它。

### 坑 7：`dragstart` 的 `clientX/clientY` 不是指针位置

**现象**：刚拖动时虚拟项从浏览器顶部（或左上角）冒出来，鼠标动一下才跳到指针附近。

**原因**：真实 HTML5 拖拽中，`dragstart` 的 `clientX/clientY` **不保证携带指针坐标**，Chromium 给的是元素原点。而 `dragover` 带的是真实指针坐标，所以鼠标一动就好了。

**为什么之前没发现**：合成事件测试时坐标是自己传进去的，永远正确。**这类问题只有真拖一次才暴露。**

**结论**：首帧位置不要依赖 `dragstart` 的坐标，改用**必然可靠的几何信息**——此时指针必然按在 grip 上，用 grip 的 `getBoundingClientRect()` 定位：

```js
const gripRect = source.getBoundingClientRect()
const pointerX = gripRect.left + gripRect.width / 2
const pointerY = gripRect.top + gripRect.height / 2
const offsetY = pointerY - cardTop   // 指针相对卡片顶部的距离
setGhost({ x: pointerX, y: pointerY - offsetY, offsetY, ... })
```

后续 `dragover` 沿用同一公式 `y = clientY - offsetY`，首帧与后续帧天然连续。

### 坑 8：`is-drop-below` 之类的位置类在语义变化后要一并铲掉

落点改成「只看哪张卡」之后，那条 3px 缝线失去了意义（它画在某一侧暗示落点方向）。**必须整块删掉**，否则会留下指向错误的装饰。同时清理了：`dropEdge` 状态、`setDropEdge` 调用、相关 CSS、keyframes、reduced-motion 里的引用。

---

## 三、最终实现要点

### 落点判定

```js
onDragOver: event => {
  if (dragging === null || dragging === group.id) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  setDropTarget(current => (current === group.id ? current : group.id))
}
```

只看落在哪张卡。落点高亮是**整卡**（蓝边 + `scale(1.008)`），不画缝线。

### 插入语义

拖拽项**占据目标卡的槽位**，中间的卡片朝拖拽项来的方向整体顺移一格。

- A 在 C 上方，拖到 C → `[A, B, C]` 变 `[B, C, A]`
- A 在 C 下方，拖到 C → 中间的卡片下移，A 落在 C 的槽位

数学上就是 `moveGroupId(ids, from, target, below = null)` 的方向推断分支：`after = from < to`。

### FLIP 释放

```js
React.useLayoutEffect(() => {
  const from = flipFrom.current
  if (from === null) return
  const deltas = {}
  let any = false
  for (const card of listRef.current.querySelectorAll('.sr-group')) {
    const id = card.getAttribute('data-sr-group')
    const before = from.get(id)
    if (before === undefined) continue
    const d = before - card.getBoundingClientRect().top
    if (Math.abs(d) < 0.5) continue
    deltas[id] = d
    any = true
  }
  flipFrom.current = null
  if (!any) return
  setFlip(deltas)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    setReleasing(true)
    setFlip(null)
    setTimeout(() => setReleasing(false), 300)
  }))
}, [model.groups])
```

**必须两个 `requestAnimationFrame`**：一个不够，浏览器会把「设偏移」和「清偏移」合并成一次样式重算，什么都不会动。

---

## 四、验证方法

### 必须真机验证

所有拖拽时序问题（坑 1、2、7）都只在真实浏览器里出现。验证脚本要覆盖：

1. **同源同目标、只改光标高度**，两次结果的 `after` 数组必须完全一致（验证不区分上下半区）
2. 拖拽全程 `midMove ≈ 0`（验证松手前不动）
3. 松手后采样 12 次，相邻帧位移 > 60px 视为跳动，`jumps` 必须为空
4. 落地后所有卡片 `gap` 唯一（验证无累积误差）
5. 落地后 `openStates` 与拖拽前一致（验证展开状态保留）

### 采样得到的关键数据

```
FLIP 释放曲线（正常）：
t:30   top:668  flip:72px   ← 停在旧位置
t:60   top:668              ← 释放
t:90   top:632.5            ← 开始滑
t:150  top:600.1
t:240  top:596              ← 精确到位
```

```
首帧 ghost（修复后）：
卡片头 top: 668      ghost top: 664      (4px 差来自 rotate(-1.4deg) 包围盒)
atOrigin: false
```

---

## 五、恒定约束

- **性能前提**：只动 `transform` / `opacity` / 颜色。不每帧测量 DOM。FLIP 每次拖拽只测量一次。
- **`prefers-reduced-motion`**：所有位移关掉，靠颜色保持语义。
- **`.sr-group` 有 `overflow: hidden`**：任何装饰都必须在卡片盒子内，画到外面会被裁掉。
- **CSS 注释里禁止出现反引号**：会提前关闭模板字符串。检查方式：

  ```bash
  awk '/const CSS = `/,/^`$/' client.js | grep -c '`'   # 必须恰好为 2
  ```

- **改 `client.js` 后必须真机刷新验证**，本地静态预览无法覆盖时序问题。

---

## 六、事件隔离（顺带记录）

`+`（新建会话）和 `⋯`（更多）按钮曾同时触发卡片展开折叠，根因不是冒泡——`createSessionIn` 里有一行

```js
setExpanded(previous => ({ ...previous, [group.id]: true }))
```

让「新建会话」这个按钮顺带改了展开状态。一个按钮只该做一件事。

修正后真机验证：

- `toggleReceivedClick: false` —— 点 `+` 时折叠处理器完全收不到事件
- `openBeforeWas: true` / `openAfter: true` —— 展开状态零改变

**通用教训**：用户说「事件冒泡」时，先查 handler 里是否**主动改了两个状态**。`stopPropagation()` 早就写着了，问题从来不在冒泡。

---

## 七、canvas 动画的三个坑（2026-12-03）

这一轮把卡片背景的「奔跑火柴人」重写了三遍，踩到的坑都不是「画得不好看」，而是**画得根本不对却没发现**。

### 7.1 `canvas` 的 `strokeStyle` 不解析 `var()`

最隐蔽的一个。代码写的是：

```js
const ART_SUCCESS = 'var(--dsw-alias-state-success-primary)'
ctx.strokeStyle = ART_SUCCESS
```

SVG 走 CSS 级联，能解析 `var()`；**canvas 不能**。它不是 CSS 的一部分，`strokeStyle` 只接受颜色字面量。赋值失败时浏览器**不报错**，而是保留上一个值——也就是默认黑色。

结果：我以为在画 10% 透明度的绿色，实际画的是 10% 的黑色。在深色卡片上，两者肉眼几乎无法区分，所以连续几轮都没人发现。

发现方式是像素求和：

```js
// 绿色 sumRGB 的 G 分量应显著大于 R 和 B
sumRGB: [22710, 45322, 22710]   // 修复后：G = 2R = 2B ✓
sumRGB: [0, 0, 0]               // 修复前：全黑
```

修法是经 `getComputedStyle` 解析一次再交给 canvas。

**教训**：canvas 里出现「颜色好像不太对」，先怀疑 `var()`，并且用**像素数值**验证，不要靠眼睛——低透明度下黑和绿在深色背景上长得几乎一样。

### 7.2 绘图循环里做 DOM 读写 = 每帧强制重排

修 7.1 时加的 `canvasColor()` 长这样：

```js
const probe = document.createElement('span')
probe.style.color = value
document.body.appendChild(probe)
const resolved = getComputedStyle(probe).color   // ← 强制同步样式重算
probe.remove()
```

它每帧被调用 **2 次**。`getComputedStyle` 会让浏览器立刻完成样式计算与布局，配合每帧的 DOM 插入/移除，就是标准的 layout thrashing。

实测代价：

| 指标 | 每帧解析 | 缓存后 |
|---|---|---|
| rAF | 13.6 /s | 60.8 /s |
| 画布变化 | 7.8 /s | 60 /s |
| 长帧（>24ms） | 有 | 0 |

帧率掉到 22%，但**画面看上去只是「有点卡」**，很容易被当成错觉。

**测量方法**：数一秒钟内 `requestAnimationFrame` 实际回调了多少次，不要凭观感判断。

**教训**：任何在 `requestAnimationFrame` 回调路径上的 DOM 读取都必须缓存。主题色在一次页面生命周期内不变，一次足够。

### 7.3 正弦驱动关节 = 划船感

第一版小人用 `Math.sin` 同时驱动所有关节。看起来「在动」，但怎么调都别扭。原因是**跑步不是正弦运动**，它是四个离散姿态的循环：

```
触地（一腿前、一腿后、手臂反向） → 腾空（双腿收拢、身体抬高、手臂垂直）
→ 触地（镜像） → 腾空（镜像） → 循环
```

正弦把四个姿态抹成一条连续曲线，丢失了「触地时突然减速、腾空时飘起来」的节奏差异。

改为**关键帧 + smoothstep 插值**后立刻对了。Smoothstep（`u*u*(3-2u)`）让每个关键姿态都有缓入缓出，触地帧变化快、腾空帧过渡柔，这个差别就是重量感。

### 7.4 骨架要按真实结构搭

同一轮里三个结构性问题，都是「比例对了但连接点错了」：

1. **手臂不该从颈部出发**。真实肩膀在脊柱靠上处，不是脖子顶端。从颈画手臂 = 稻草人。取「颈 → 髋」连线的 20% 处作肩点。
2. **角度要解方程，不要手填**。「手撑膝」这个姿势，手臂角度用 `atan2(膝 - 肩)` 算出来，手必然落在膝上；手填一个角度只是碰巧接近，换一帧就偏。
3. **两条腿要有角度差**。前后腿角度如果一样，两个膝盖落在同一水平线上，怎么画都是扁的。`legF: [45,-30]` / `legB: [18,-48]` 制造深度错落。

### 7.5 长距离匀速平移必须给参照物

即使跑满 60 帧，小人在 1609px 宽的纯色卡片上匀速滑过，看起来仍然像卡顿。

原因不是帧率，是**缺少参照系**——眼睛无法判断一段没有任何对比物的匀速位移。参考做法是在脚底画一条地面线加滚动刻度，视觉上小人「相对地面几乎不动」，是地面在后退。

**教训**：区分「帧率不够」和「缺少运动参照」。前者靠性能剖析，后者靠加地面/阴影/滚动背景。

---

## 八、预览 harness 的坑

用一个独立的 HTML 页面从 `client.js` 抽取绘制代码做静态预览，本意是快速迭代，结果反复失效，浪费了大量轮次。失效方式全都是同一个症状：**页面空白**。

三个原因：

1. **多段切片重叠** —— 分别提取 `consts` / `resolver` / `drawFn`，边界算错导致同一段代码被包含两次，报 `Identifier already declared`。
2. **漏掉依赖** —— 抽了 `drawRunnerFigure` 但没抽它引用的 `canvasColorCache` / `RUNNER_CROSS_SECONDS`，报 `is not defined`。
3. **脚本早于 DOM** —— `<script>` 在 `<div id="out">` 之前执行，`appendChild` 抛错，页面全空。

**正确做法**：

- 用**单块连续切片**（从第一个依赖的常量到最后一个函数的结尾），不要拼多个范围。
- 切片后**断言关键标识符都在里面**，缺一个就抛错，不要生成页面。
- **先抓控制台**，不要看截图：

  ```bash
  chrome-headless-shell --headless --enable-logging=stderr --v=0 --dump-dom file://... 2>&1 | grep -i CONSOLE
  ```

  空白页面和渲染失败在截图里长得一模一样，在控制台里一秒就分清。
- 交付判断以**真机像素测量**为准，预览图只用于人眼看形态。

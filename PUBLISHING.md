# 发版与上架清单

> 这份文件记录 `dsh-session-radar` 从「代码在 Gitee」到「出现在 dsh-market 插件市场」之间还没做完的事。
> 同步适用于同批发布的另外三个仓库（见文末对照表）。
>
> 当前状态：**代码已发布到 Gitee，市场尚未收录。** 卡点只有一个——市场目录只接受 `https://github.com/...` 的条目 URL。

- 当前版本：`0.7.1`
- 包名：`@you-renjun/dsh-session-radar`
- Gitee：<https://gitee.com/you-renjun/dsh-session-radar>
- 本机安装命令：`dsh plugin --profile web add git+https://gitee.com/you-renjun/dsh-session-radar.git`

---

## 一、为什么还不能直接上架

dsh-market 的插件列表来自仓库 [`awesome-dsh-plugin`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 里的 `data/plugins/*.yml`。它的校验脚本 `scripts/lib/entries.mjs` 对这一行是硬校验：

```js
if (typeof e.url !== 'string' || !/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(e.url)) {
  problems.push(`${at}: "url" must be a https://github.com/owner/repo link`)
}
```

同一份脚本还要求 `icon` 和 `tarball` 必须托管在 GitHub 域名下。所以 **Gitee 仓库无法作为条目 URL**，必须先有 GitHub 镜像。

---

## 二、待办

### 1. 镜像到 GitHub（在能访问 GitHub 的机器上做）

公司设备连不上 GitHub，这一步只能在家里的机器上执行。

```sh
cd ~/dsh-explore/dsh-session-radar

# 先在 GitHub 网页端建一个空仓库：you-renjun/dsh-session-radar（不要勾 README）
git remote add github https://github.com/<你的GitHub用户名>/dsh-session-radar.git
git push github main
git remote set-url --push github git@github.com:<你的GitHub用户名>/dsh-session-radar.git  # 可选，改用 SSH
```

推完确认三件事：

- [ ] 仓库是 **public**
- [ ] 仓库设置里加了 **`dsh-plugin`** topic（没有这个 topic 会被评审要求补）
- [ ] 仓库创建时间满 **1 天**（不足 1 天时 CI 会失败，但会自己重跑转绿，**不要重开 PR**）

### 2. 在 GitHub 仓库里补截图声明（可选，已做了一半）

`screenshots.json` 和 `docs/screenshots/panel.png` 已经在仓库里，推上去就生效——市场详情页会按这个顺序展示。换图只需要推自己的仓库，不用来提 PR。

### 3. 提 PR 到 awesome-dsh-plugin

```sh
gh repo fork awesome-dsh-plugin/awesome-dsh-plugin --clone
cd awesome-dsh-plugin
git checkout -b add-dsh-session-radar

mkdir -p data/plugins
cat > data/plugins/you-renjun__dsh-session-radar.yml <<'YAML'
url: https://github.com/<你的GitHub用户名>/dsh-session-radar
name: <你的GitHub用户名>/dsh-session-radar
category: session
description:
  en: Adds a session radar panel to the DSH Web sidebar, grouping sessions by workspace with running, completed and failed states, and keeping unread marks on the host so they agree across browsers.
  zh: 在 DSH Web 侧栏加一块会话雷达面板，按工作区分组显示进行中、已完成与失败的会话，未读标记存在 Host 上，跨浏览器一致。
YAML

git add data/plugins/you-renjun__dsh-session-radar.yml
git commit -m "Add you-renjun/dsh-session-radar"
git push origin add-dsh-session-radar
gh pr create --repo awesome-dsh-plugin/awesome-dsh-plugin \
  --title "Add you-renjun/dsh-session-radar" \
  --body "会话雷达：按工作区分组的会话面板，未读标记由 Host 保存。仓库含 dsh.bundle、engines.dsh 与截图声明。"
```

条目格式要点（照抄即可，别加字段）：

- 文件路径必须是 `data/plugins/<owner>__<repo>.yml`，**层级只有一层**，扩展名必须是 `.yml`，放错会被静默忽略。
- 字段白名单只有 `url` `name` `category` `description` `icon` `tarball` `file`。**不要手写 `npm:`**，npm 包靠已发布包的 `repository` 字段自动关联。
- 描述必须单行、以句号结尾、不带营销词；**含 `": "`（半角冒号+空格）必须加引号**，否则 YAML 解析失败。
- 一个 PR 最多 3 条；改别人的条目会被点名。

### 4. 等 CI 与评审

- CI 依次检查：每条 PR ≤3 条 → 从仓库 `package.json` 读 `dsh.bundle` → 仓库满 1 天 → `awesome-lint` 与站点构建。
- 通过后由维护者读源码，核对描述里的每一句（含数字与 API 名）是否属实。**夸大是主要打回原因。**
- 打上 `held: author` 时按评论改，推到同一分支并留一条说明即可，标签不会自动摘。
- 合并后 README 自动重生成、站点自动部署，市场下次打开就能搜到（中国大陆区另有一份 npm 目录，每天 02:23 UTC 刷新，最慢一天）。

### 5. 发 npm（可选，不阻塞上架）

- `dsh-session-radar` 这个裸名在 npm 上已被占用，要发只能用 **`@you-renjun/dsh-session-radar`**，前提是先在 npm 注册 `@you-renjun` 这个 scope。
- 发 npm 的收益：市场显示下载量、用户安装免 `allowBuilds` 构建授权。
- 发布包的 `repository` 字段必须指回 GitHub 仓库，否则两者不会关联。

### 6. 验收

- [ ] `https://awesome-dsh-plugin.com/plugins.json` 里能搜到 `you-renjun/dsh-session-radar`
- [ ] dsh-market 里搜索到，详情页截图正常
- [ ] 用条目生成的命令装得上：`dsh plugin --profile web add github:<用户>/dsh-session-radar`
- [ ] 装完重启，侧栏出现「会话雷达」入口

---

## 三、同批仓库对照

| 仓库 | 建议 category | 备注 |
|---|---|---|
| `dsh-session-radar` | `session` | 本文件主角 |
| `dsh-updater` | `dev` | 裸名 `dsh-updater` 在 npm 已被占用 |
| `dsh-auth-refresh` | `security` | |
| `dsh-agentmemory-hooks-bundle` | 不提交 | 只有一条依赖 + 一行配置的纯载体 bundle，按评审规则「List the plugins, not the bundle」不单独收录；镜像留作自用即可 |

四个仓库不能塞进一个 PR（上限 3 条），且评审是逐条读源码，建议一条一条提。

---

## 四、发版记录

| 日期 | 版本 | 动作 |
|---|---|---|
| 2026-11-20 | 0.7.1 | 首次发布到 Gitee：包名改为 `@you-renjun/dsh-session-radar`，补 `engines.dsh`、`repository`、`license: MIT`、README 与截图声明；本机 profile 的依赖 key 与软链同步迁到新包名 |
# T3 Code

T3 Code is a minimal GUI for coding agents. A Node WebSocket server connects web, desktop, and mobile clients to provider CLIs and SDKs.

You can think of T3 Code as an open source "bring-your-own-subscription" alternative to apps like Claude Desktop, Codex App, Cursor Glass and Conductor.

## What makes T3 Code special?

We have over 500,000 users who love T3 Code. It's important we maintain the things they love as we continue to iterate on the product. Here's a brief list of the things we can never compromise on.

### 1. Open at the core

T3 Code is truly open. We share our roadmap, we share how we think about things, and of course we share all our code. A large number of our users run forks (our MIT license covers source code only, not T3 Code's trademarks or branding; see [TRADEMARK.md](TRADEMARK.md)). We work in the open, and should strive to stay that way.

### 2. Performance without compromise

Lots of apps have gotten bogged down with bad tech decisions and "slop". We have not, and we're proud of the performance of T3 Code. We regularly audit for performance regressions, often caused by sending too much data over websockets, css animations causing gpu spikes, lists being hard to render, and more. Make sure all changes are considerate of performance impact.

### 3. Remote ready

The architecture of T3 Code's websocket layer (`t3`) enables a lot of awesome remote features. These have become core to the product. Whether users are connecting directly over their local network, using Tailscale, or leaning in fully with T3 Connect (our tunnel solution, also in this repo), we need to make sure new features are properly supported.

### 4. Multi-surface

T3 Code has 3 key app surfaces: **web**, **desktop**, and **mobile**.

**Web** is kind of two surfaces, as we have the public facing "app.t3.codes" as well as locally hosting the web app through the `t3` command. Both need to be supported by all new features where reasonable.

**Desktop** is the main surface most users install first. It's a full Electron app that bundles the server runner as well. The desktop app can also be used as the host server, allowing remote connections from app.t3.codes or the mobile app.

**Mobile** is a React Native app for both iOS and Android, available on the App Store and Google Play. The mobile app allows for connecting to any T3 Code server to control work remotely.

## A note from Theo

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

Of note: Most T3 Code contributions will come from T3 Code itself, often controlled remotely. This means you should be careful about accessing data, killing dev servers, and other things that may damage the T3 Code instance that the contributor is using.

## Before you propose or ship

- **Fix the cause before adding UI.** Try a better default, automatic detection, or removing the confusing state. Don't propose new steps, settings, warnings or badges unless asked. Honest errors and a warning before deleting data are fine. Never make the everyday view worse for a rare case.
- **Protect the core paths:** startup, opening a thread, sending a message, starting a turn, streaming. If the normal case now waits on anything new, time it before and after in a repo the size of this one and put both numbers in the PR. A rare bug does not justify a delay on every message.
- **Protect mobile updates and GitHub quota.** Before you call a PR ready, check whether it changes the `apps/mobile` native fingerprint or makes more GitHub requests. If it does, say so first.
- **Don't kill the user's work.** Restarting a provider session can kill dev servers, databases and jobs. Before a restart the user didn't ask for (compaction, suggestions, updates, cleanup), check for them and skip it if any are running.
- **Don't bury the cost.** Right after the problem and fix, say what gets slower, restarts, disappears, changes by default, or went untested on a main path. Use plain words. If there is nothing, add nothing.
- **Trust the model.** Give agents the goal, context and tools, and try the simplest instruction first. Add prompt rules, output repair or restrictions only for a failure you have seen in a current model.
- **Keep the diff the size of the ask.** If it doubles, stop, look for a simpler design, and tell the developer. Fix review findings a real user would hit, plus data loss and your own regressions. Decline the rest with a reason. Never edit review rules to pass review.
- **Don't rewrite Theo's words.** If `git blame` shows Theo last touched any copy (docs, FAQ, descriptions), warn the contributor and get Theo's approval before changing it. Removals are usually fine, but be careful.
- **Finish the job.** "Revert it" includes opening the PR, with no screenshots. If it isn't clear what to revert, ask first. Say "fixed" only after you saw it fail and then pass. If a change touches saved data or sign-in, test it on a copy of an existing install.

## Protect the running app

Use your judgment on defaults. If the developer's request conflicts with a rule here, follow the request and say which rule you broke. Still ask before losing data, opening a security hole, touching the live install, publishing a release, or changing other people's PRs.

- Keep `~/.t3/userdata` read-only. Never serve from it, clean it up or symlink it into dev. Copy settings or secrets only when needed. Linked worktrees seed automatically from small databases.
- For fresh history, stop the target dev server and check disk space first. Migration replaces the destination database with a filtered snapshot of `statev2.sqlite`. In a linked worktree, run `vp run migrate-dev-db`. In a plain clone or main checkout, run `vp run migrate-dev-db --base-dir .t3` then `vp run dev --home-dir .t3` from the repo root.
- Keep servers, Metro and builds attached to your shell unless asked otherwise. Use the harness stop command (`vp` may leave children running). Never kill by name, path or pattern. Only kill a PID captured at launch or, on Linux, the owner of your port from `ss -H -ltnp` after verifying `/proc/<pid>/cwd` is your worktree.
- Bound ad hoc build, bundle and replay loops. On Linux use `systemd-run --user --scope --quiet --collect --slice-inherit -p MemoryMax=4G -p MemorySwapMax=0 -- timeout -k 10 300 <command>`. Where unavailable, cap item count and runtime. After exit 137, shrink the job before retrying.

## Working locally

- Wait while `.t3/setup-running` names a live PID. Never race installs. Check `.t3/setup-failed` for errors. If no `.t3/setup-*` marker exists, run `vp i`. Put extra worktrees next to this one and remove them when done.
- [Dev setup, ports and auth](docs/operations/00_development.md). Keep browser dev single-origin for remote users. Leave `VITE_HTTP_URL` and `VITE_WS_URL` unset.
- To share, run `vp run dev --share --home-dir .t3` from the repo root and give the user the full `pairingUrl:` unopened. Never consume their link or configure `tailscale serve` manually. Mint a replacement with `node apps/server/src/bin.ts pair --base-dir .t3` from the same root.

## Hit every surface

The most common defect here is fixing only the path you tested.

- Ship user-visible changes together on web, desktop (Electron wraps web), `apps/mobile` and `apps/mobile-nitro`. Follow [client parity](docs/internals/18_client-parity.md). Only platform-specific work or a missing existing feature excuses an omission. Never defer a client on a new feature. Core shortcuts include iPad hardware keyboards on both mobile clients.
- Check chat, Settings, command palette and keybindings. Every way in needs a way out and a way to see it (snooze, find snoozed threads, unsnooze). Check local, remote, relay and tunnel use across devices and environments.
- Decide support for each [provider adapter](docs/internals/03_providers.md). Gate behavior on capabilities and keep accounts separate by provider instance.
- Put non-rendering client logic in `packages/client-runtime` even for one client. Search the runtime and every app for copies and fix them together.
- Add each command field to both the wire schema in `packages/contracts` and the matching MCP input. Expose user commands through a shared service reachable by MCP and scheduled tasks.
- [Translate UI changes](docs/internals/14_i18n.md). Run `vp run i18n:generate` in each affected app (`apps/web`, `apps/desktop`, or `apps/mobile` for both mobile clients). Translate the catalogs and run `vp run i18n:check` at the root. Marketing uses `apps/marketing/src/i18n`.

## Taste

Consult the [internal docs](docs/README.md#internals) for unfamiliar constraints or when crossing a trust boundary.

- Complexity belongs at the adapter boundary. Orchestration stays pure, UI stays dumb. Prefer inferred types. Avoid `any`.
- Keep contracts to schemas and small derived helpers. Use `packages/shared` subpath exports for server/client utilities. No barrel exports in `packages/shared`.
- In `apps/server`, keep transport handlers thin. Use [Effect services](docs/internals/02_effect-services.md) with `Effect.fn("Service.operation")`. For Effect API questions see `.repos/effect/LLMS.md`. Never edit or import vendored `.repos/` references. For sparse checkouts use `git show origin/main:.repos/<path>`.
- Client mutations use `createEnvironmentRpcCommand`. Declare protected methods in `CLIENT_GUARDED_RPC_SCOPES`, gate UI with `permissionAtom` and enforce access on the server. Keep raw RPC clients inside `rpc/`.
- [Web UI primitives](docs/internals/10_web-ui.md) own their styling. Derive state during render and act in handlers. Reserve effects for external synchronization and explain each with `// oxlint-disable-next-line t3code/no-unreasoned-state-sync -- <why>`. Avoid continuously repainting animations. They peg the GPU on high-refresh displays.
- Read [SECURITY.md](SECURITY.md) before audits or report triage. For auth, MCP, guest links and assets, check the [trust boundaries](docs/internals/04_environment-auth.md).

## Verifying

- Run `vp test run <files>` and `vp run check <paths>`. Omitting paths checks the entire workspace (~12 GB RAM). Plain `vp lint` and `vp check` fail on the `effecttsgo` plugin. Run Effect snippets from the owning package. Before pushing run `vp run check:changed`. Leave repo-wide checks to CI unless asked.
- Prove every fix. Keep tests only for [realistic, consequential regressions](docs/internals/15_testing.md#what-to-test) missed by existing checks. Extend existing coverage at one layer. Avoid standalone test files for single fixes. Cosmetic polish needs captures only. Keep focused coverage for orchestration, persistence, auth, git safety and provider protocols. Drain async work without sleeps or polling. Use [browser tests](docs/internals/15_testing.md#web-browser-tests) only for behavior that needs a browser. For real-app proof see [Scenarios](docs/internals/15_testing.md#scenarios).
- For visible changes the primary agent walks the integrated flow in a real client, inspects layout and interactions, and fixes rough edges. Use `test-t3-app` or `test-t3-mobile`. Subagents never launch dev servers. Run `vp run mobile:install <ios|android> [device-id]` before Metro. Use free Replay (dev) unless the behavior requires a real provider, then choose its cheapest suitable model.
- Before changing model-facing instructions, MCP descriptions or schemas, or generated titles, read [evals/README.md](evals/README.md) and run the relevant evals. For behavior bugs add a case that fails before the fix and passes afterward.

## Pull requests

- Only open a PR when asked. "Revert it", "ship it" and "get this in" count as asking. One request, one PR unless asked to split. Check `git remote get-url origin` before forge commands and use the matching tools. See [contribution policy](CONTRIBUTING.md#one-problem).
- Use a plain conventional title and the [PR template](.github/pull_request_template.md), including **Surfaces**, verification and model/harness credit. Capture before/after images for UI changes, except reverts, and a short video for motion or timing. Upload PR evidence to GitHub. Never commit PR-only assets.
- End commit messages with all `Co-authored-by` lines together: no blank line between them, nothing after them. GitHub drops the credit of any line outside the last paragraph.
- When babysitting, call `watch_pull_request` and end the turn. Never poll. Verify findings against source, fix real ones and explain dismissals. Stay quiet until something changes. Stop when bots are green on the latest commit.

## Documentation

Correct outdated guidance in place. Most changes need no new docs.

- Keep `docs/internals/` for durable decisions, cross-component constraints and traps the code can't explain. Link to source. Skip field lists, control flow, file catalogs and PR summaries. Comment only on a constraint the code cannot show (1–4 lines).
- `docs/user/` helps users accomplish tasks. Maintainer runbooks belong in `docs/operations/`. Track work in issues or project items. Keep plans, research and scratch files outside the worktree.

---

## TPlus Code 增补区（Plus additions, 2026-12-26, v0.1.18-plus.2）

> 本节为 TPlus Code fork 的增补规范，与上文上游内容冲突时以本节为准；
> 上游原文不改写，同步上游时保留本节。详细规范见 `docs/plus/`：
> [PRODUCT.md](docs/plus/PRODUCT.md)（产品）·
> [DESIGN.md](docs/plus/DESIGN.md)（设计）·
> [DEVELOPMENT.md](docs/plus/DEVELOPMENT.md)（开发）·
> [ARCHITECTURE.md](docs/plus/ARCHITECTURE.md)（架构与开关）·
> [SYNC.md](docs/plus/SYNC.md)（分支与同步）。

### 项目定位

TPlus Code 是基于 T3 Code 源码的非官方 fork（unofficial fork based on
the T3 Code source code, not affiliated with or endorsed by T3 Tools,
Inc.），基线锁上游 stable（当前 v0.1.18，不跟 nightly），吸收
t3code-enhancer（E1–E11）、Plus 自有增强及 imetn/t4code 首批确认项（T1 中文输入、T2 智能表格、
T13 设置栏目记忆、T6 同步保护）、第二批（T3 纯文本草稿同步、T4 机器筛选、
T5 选区引用、T9 旁聊分组）、第三批（T7 停滞提醒、T8 移动问答、T10 iOS 低电量、T11 移动会话组织、T12 CLI 版本、T14 近两分钟主机负载）、第四批（T15 右栏上下文与连接器、T16 用量账号管理与模型拆分、T17 移动统一机器与中文字体、T18 移动多图堆叠与长按块引用、T19 策略误拦恢复与安全轮询、T20 安全删除预检与待决策筛选）、第五批（T21 独立行引用与行内评论预览、T22 用量筛选与环境总览、T23 Antigravity 全局 MCP 复用与辅助隔离、T24 跨端提供方顺序自定义、T25 多 Remote 仓库匹配与隐藏官网提示词外链）、第六批（T26 助手图片引用闭环、T27 移动端按环境用量拆分与桌面毛玻璃右键菜单/快捷独立窗口、T28 跨提供方收藏模型顺序同步）、T29（跨端工作中会话置顶提取）以及移动端三项增强（T30 iOS 原生快捷选图半屏面板、T31 移动端思考深度手势滑块、T32 移动端 `@` 提及分类偏好），以及 T33 环境卡片与硬件遥测、T34 交互式连接地图（均依赖 T17）、T35 iOS 原生终端增强和 T36 iOS 用量小组件（真机需要 App Groups 签名）。T37 提供紧凑双列额度与本地消耗节奏曲线，T38 支持显式添加 Magpie 额度源。自动刷新只读 Magpie 缓存。
macOS 桌面端可选 `plus.workspace.chromeTab`（Beta，默认关闭）。仅共享用户在 Chrome 中明确授权的单个标签页，禁止复制登录凭据或自动重连。Agent 与预览查看者需用户另行授权共享，关闭面板或开关须断开。DOM 读取限配对来源，Agent 仅接收可见控件摘要与画面，禁止开放任意脚本或调试命令。元素标注截图须用户主动勾选。
iOS 会话输入框轻点 `+` 弹出原生菜单，长按才打开 T30 快捷选图。菜单内「内置浏览器」由 `plus.mobile.composerBrowser` 独立控制，开启后从当前环境打开空白地址栏。
移动端按项目分组可选 `plus.mobile.folderMultilineRows`（默认开），在移动端实验功能提供「双行文件夹列表」本地偏好，按 Appearance 卡片配置在标题下行展示元数据并省略重复项目图标与项目名。项目文件夹背景着色由 `plus.workspace.projectFolderTint`（默认开）控制，复用实验功能「分组颜色背景（`sidebarThreadGroupTint`）」，在 Web/桌面与双移动端将项目文件夹标题、子会话行及「显示更多 / 收起」行合并为整块无描边纯柔和底色（0px 无行缝，优先项目图标色，否则按归一化项目名 FNV-1a 自动分配 17 色，排除 `gray`），悬停着色行时使用同色系加深高光替代中性灰，关则还原上游仅线程分组着色。
T39 简化单一模型分组，仅在唯一分组可用、非空且包含全部模型时省略分组。保留 E4 双视图。
T40（`plus.mobile.modelSelectorSheet`，默认开）在 `apps/mobile` 提供半屏 Liquid Glass 模型选择面板（记忆页签存于 `plusModelPickerLastTab`，关闭或 Vanilla 退回上游 `ThreadSettingsSheet`）；iOS 滚动收折 Liquid Glass 标签栏（`plus.mobile.collapsibleTabBar`，默认开）在支持 Liquid Glass 的紧凑 iPhone 上启用原生 `UITabBarController` 滚动收折（`tabBarMinimizeBehavior: "onScrollDown"`）与右侧突出新建按钮（iOS 27 `prominentScreenKey: "compose"` / iOS 26.1+ `role: "search"` + `preventNativeSelection`），关或 Vanilla 完整退回上游 `WorkspaceTabDock`；iOS 原生 `T3TabBarVisibilityGuardView` 防止系统 `UITabBar` 切 tab/详情返回后逃逸；T29 扩展为跨端统一顶部 `Completed` + `Working` 优先级分区（共用 `packages/client-runtime/src/plus/topShelves.ts`，不拆散手动分组）；T5 区分「追加侧聊」与「新建同级侧聊」；T36 Antigravity 小组件跟随用量页单账号勾选。
E8 刷新后优先恢复用户阅读位置。iOS 本地与 CI 打包共用 Expo 原生模块校验。
Plus 自有增强含工作中图标呼吸动效（`plus.workspace.workingBreath`，仅缩放与透明度，保留原读秒）、对话任务列表自动展开、Antigravity 下一条提示词建议，以及工具活动防闪烁（`plus.chat.activitySmoothing`）、流式平滑揭示与时间线微动效（`plus.chat.smoothStreaming`，基于 `CSS.highlights` 仅在流式期间运行且严格遵守减少动态效果）、图片查看体验增强（`plus.chat.imageExperience`，工具/折叠行读图缩略图与大图 FLIP 飞入）、代理终端工作树自动关联（`plus.workspace.agentWorktreeSync`）、跨端技能排队等待下一轮（`plus.composer.skillQueueGuard`）和 macOS 右 Command 语音听写（`plus.composer.rightCommandDictation`）；本地打包支持 `pnpm build:local:mac --local-sign` 复用 `~/.tplus/local-codesign.keychain-db` 稳定自签。Antigravity 下一条提示词建议默认关闭，须与「建议下一条提示词」同时启用，仅允许同实例、无工具的独立预测，不写入主会话。优先 Hydrogen Low，回退到 Flash 或当前模型，过滤纯客套回复。
T7 默认关闭，仅提醒，禁止自动终止、自动重试或操作用户终端。T20 仅在用户主动删除会话时执行安全预检与弹窗确认，禁止后台自动强杀会话（附带子项 `plus.agent.hideSenderNote` 默认关闭）。T3 为默认关闭的 Beta，复用当前主机，禁止静默同步附件或跨环境转发。用户功能全部开关化，T6 仅用于开发与 CI；
明确不再复刻或纳入 stardust（S 组）及 A 组其他衍生仓库。
仓库 wyyzcjw/tplus-code（公开）；Vanilla 预设必须等同上游原版。

### 品牌合规红线（商标）

- 上游 MIT 只覆盖源码，不含商标：T3 Code / T3 Connect / T3 Tools 名称、
  字标、Logo、应用图标均为 T3 Tools, Inc. 商标（见 `TRADEMARK.md`）。
- 发布/分发必须自有品牌（TPlus Code 名称/字标/T+ 图标）+ 显著非官方
  声明；引用上游仅限纯文本事实署名；不得以 "T3 Code" 为项目名或域名，
  不得暗示官方版。`LICENSE` 与 `NOTICE`（MIT 版权行）不得删除。
- 同步上游后逐项复核用户可见面品牌；i18n 译文勿被 generate 刷回
  "T3 Code"；`apps/marketing` 未审查，禁止部署为官网。
- iOS 主屏幕图标（`apps/mobile`）各渠道统一使用纯黑底、无外沿高光的 T+ 专用 PNG。同步上游或更新品牌资源时，按 `docs/plus/SYNC.md` 复核真机启动及上滑收起动画。
- E1 主题显示名 Plus App（id `chatgpt-app` 仅兼容保留）；
  移动端 bundle id `com.wyyzcjw.tpluscode`、scheme `tpluscode`；
  桌面端未设 `T3CODE_HOME` 时默认数据根目录为 `~/.tplus`（`DesktopStatePaths.ts`），
  Electron `userData` 为 `tplus-code-v2` / `tplus-code-dev`（`DesktopUserData.ts`），
  与上游 `T3 Code` / `T4 Code` 的 `~/.t3` 与单实例锁隔离。

### 开关纪律与还原标准

- 新特性必须注册 `plus.*` 开关（`apps/web/src/plus/registry.ts` 唯一
  事实源），代码放 `apps/<app>/src/plus/<feature>/` 独立模块，
  上游文件只留最小接线；接线与模块 commit 分离，可整体 revert。
- 关 = 零行为差异（不渲染/不请求/不写数据/无残留）；新数据独立存储，
  不改上游 schema；PR 标注上游冲突面与回退验证。
- Plus 组件读开关走 environment `settings.plus` + `isPlusEnabled`，
  不用 `useScopedSettings()`（Provider 外抛错）；`apps/web/src/localApi.ts` 保持模块顶层零运行时依赖（读取 Plus 开关走异步 `await import(...)` 懒加载）。
- 自动化接手技能（项目级 Skill，后续 Agent 按任务自动读取执行）：
  - 上游同步与双仓巡检：[`.agents/skills/sync-upstream/SKILL.md`](.agents/skills/sync-upstream/SKILL.md)
  - 外部/自有特性引入与验证：[`.agents/skills/tplus-feature-port/SKILL.md`](.agents/skills/tplus-feature-port/SKILL.md)
  - 门禁验收与原子发版：[`.agents/skills/tplus-release/SKILL.md`](.agents/skills/tplus-release/SKILL.md)
- **外部引入特性 1:1 还原（以 E4 + E5 为标杆）**：
  后续新版本推进中，凡引入或升级外部项目（`t3code-enhancer` 等；已完全去除
  `stardust` S 组复刻）的 UI 特性，须对照原项目源码与实际运行效果 **1:1 对齐
  容器形态、落位顺序、控件质感、语义配色与交互闭环**（不得降级成简陋替代或与
  上游控件重复堆叠）；同时遵守独立模块 + 最小接线 + 开关零残留回退 + 令牌明暗双套
  - 禁持续重绘动画 + 流式统计隔离订阅（不拖累 `quietThreadAtom`）。已落盘标杆：
    E4（Web/桌面模型选择与强度滑块以锁定版本 t3code-enhancer 的 lib/runtime/usage-rings-ui.mjs 源码为准，按双视图还原，触发器显示强度文字，禁止替换为竖条或 T4 单面板，
    复用 `plus.composer.thinkingSlider` + 左下 `PlusResidentPermissions`
    胶囊/288px 审批卡 + 30px 圆形 `+`）与 E5（左下 5h/7d 同心双环
    `PlusComposerQuotaRing` + 右下上下文占比/隔离订阅 `tok/s`
    `PlusComposerContextRing` + 顶栏去重）。E6–E10（含侧栏搜索）已于 2026-12-22 确认，
    后续按 `docs/plus/DESIGN.md` 和 `docs/plus/SYNC.md` 复核展开、联动和开关回退。
    交付必附原项目效果核对及本机实时运行态
    明/暗双模截图（含局部特写与窄窗收折）。
- **enhancer v0.2.8 长期约定**：E4 仅在模型原生提供普通档和 Persistent 时拆出 ∞，保留 Ultracode 独立开关，禁止常驻重绘。E5 仅用上报输出量与模型活跃时间显示近似速度，禁止正文估算。E11 按账号推荐与 T37 紧凑布局独立，推荐只读，禁止自动切换账号。
- **enhancer 补齐项（2026-12-24）**：E3 托盘保留简中、繁中和英文。E4 重置仅在同环境、账号与模型内延续，最多等待 2 秒。E5 详情环与 T14 历史曲线、T15 上下文分析共存。E7 工具补丁缺失时仅回退至本轮同路径文件，再尝试有读取权限的工作区文件，必须标明来源，禁止按文件名猜测。
- **E4 附加面板（已确认）**：圆形 `+` 与展开后的 `PlusComposerAttachMenu` 一起验收。
  以用户实机截图和 enhancer 的 `T3ComposerPlusMenu` 为准，保留面板内搜索、分组结果、
  直接附加和连续选择。禁止退回固定分类菜单或仅插入 `@`、`#`、`$` 让用户二次搜索。
  视觉与交互详见 [DESIGN.md](docs/plus/DESIGN.md) 和 [PRODUCT.md](docs/plus/PRODUCT.md)。
- **E10 新建会话与侧栏入口（已确认）**：新建页布局（`plus.workspace.newChatLayout`）
  与侧栏底部入口（`plus.workspace.newChatBottom`）独立开关。新建页在剩余空间居中显示
  云朵和标题，输入框吸底，机器和项目选择紧贴输入框上沿。Web 与桌面端 Git 项目名后保留
  enhancer 的「…」入口，向上展开「新建工作树」开关和分支选择，禁止在选择条重复平铺这两项。
  关闭新建页布局后恢复原工具条。侧栏入口保留原有高亮底色、
  边框和阴影，只有快捷键在悬停或键盘聚焦时淡入，禁止恢复常显键帽。详见 `docs/plus/DESIGN.md`。
- **T14 主机负载（已确认）**：Web 与桌面端会话详情保留「近 2 分钟」窗口，
  CPU 和内存各最多 24 个点，磁盘显示当前容量。复用主机压力订阅和资源查询，
  不增加客户端轮询。关闭 `plus.workspace.machineLoad` 后清空历史并恢复上游显示。
- **发送按钮保持默认样式（已落盘，后续版本与同步上游沿用）**：
  `apps/web/src/components/chat/ComposerPrimaryActions.tsx` 发送按钮始终使用
  默认实心圆样式（`bg-message-action` / `text-message-action-foreground`，
  E1 主题下走 `--cx-send-bg` / `--cx-send-fg`），移除 `StageBackdropButtonArt`
  （不渲染 Nightly 星空 / Dev 蓝图底图、不复刻星尘发送按钮、禁用 `!bg-transparent`
  穿透主题）；仅保留侧栏顶部 `SidebarStageBackdrop`。

### 规范沉淀纪律

- **确认即落盘长期规范**：后续所有改动，一经用户确认（验收或拍板采用），
  必须立即主动将相关长期约定写入项目规范文档，无需用户再次提醒：
  - 跨会话/强约束规则 → `AGENTS.md`（本增补区）；
  - 产品范围、特性开关与联动 → `docs/plus/PRODUCT.md`；
  - 视觉、布局与组件约定 → `docs/plus/DESIGN.md`；
  - 架构边界与开关注册 → `docs/plus/ARCHITECTURE.md`；
  - 开发流程与避坑要点 → `docs/plus/DEVELOPMENT.md`；
  - 上游同步防回归复核项 → `docs/plus/SYNC.md`。
- 未经用户确认的临时试探不提前固化；仅限局部 bug 修复且无长期约定时可免写，
  其余改动确认后按对应文档精准同步，防止后续迭代或同步上游时回退。

### 构建与发布

- 本地 macOS DMG 与 iOS IPA 以 `docs/plus/baselines.json` 的 `upstream.stableTag`
  为准。同步分支合入前更新基线、锚点和日期，运行 `vp run plus:check-branding`。
  只取同基线的 `releaseVersion` 和可达 Plus 标签中的最大序号，无匹配用
  `X.Y.Z-plus.0.local.<毫秒时间戳>`。禁止继承其他基线的版本或依赖上游包清单。
  `releaseVersion` 仍在发版准备阶段更新。

- Node 26.14 / pnpm 12.26；门禁 `plus-ci.yml`（上游 `ci.yml` 仅手动
  触发，同步时保留触发块）。定向 check/test 先行，全量归 CI。
- 发布：确认 `Plus CI` 11 个 job 绿灯 → 更新 `CHANGELOG.md` 与 `docs/plus/baselines.json` →
  tag `v<stable>-plus.<n>` → `plus-release.yml` 并行构建全部客户端产物（macOS arm64 dmg/zip/`latest-mac.yml` +
  iOS 未签名 IPA），齐备后一次性生成 `SHA256SUMS` 并原子发布 Release，验证通过后自动清理所有更旧的
  `v*-plus.*` Release 与对应 Git tag（仅保留最新 1 版）；构建注入官方公开配置（`.env.example`）连官方云。
- 全部未签名：Gatekeeper 右键打开、IPA 自签侧载、应用内更新装不上
  需手动下 dmg；notes 必须写明。commit 身份统一
  `wyyzcjw <wyyzcjw@users.noreply.github.com>`。

### 同步上游

只跟 stable：新版发布后建 `upstream-vX.Y.Z` 锚点与
`sync/upstream-vX.Y.Z` 分支合入，冲突逐个记录，`plus/` 模块优先保留、
上游核心重新贴接线；商标/NOTICE/CI 触发块复核，开关冒烟全过才合
`main`。完整 checklist 见 `docs/plus/SYNC.md`。

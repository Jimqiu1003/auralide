# Auralide — P0 Independent Engineering Audit

> Audit Only。本文只记录证据与整改建议，不修改产品代码、工程配置、依赖、远端规则或其他工作树。
>
> | 元信息                 | 值                                                                                     |
> | ---------------------- | -------------------------------------------------------------------------------------- |
> | 审计时间               | 2026-10-15 17:52 +08:00（快照；远端状态以末次查询为准）                                |
> | 审计基线               | `c2247cbebe803144e558cfa7f1ce45848ebccf25`，P1 transition 合并后的 main                |
> | 最新 main              | `049cc2dd6d1aa540620177b60d9a48c68331a32b`，审计期间合入 PR #13                        |
> | 最新 main 相对基线差异 | 仅新增 `docs/architecture/command-protocol.md`；P0 工程配置和实现未改变                |
> | 报告分支               | `docs/p0-independent-audit`，基于审计基线；本报告尚未提交、推送或创建 PR               |
> | 仓库                   | [Jimqiu1003/auralide](https://github.com/Jimqiu1003/auralide)，当前 Public、Apache-2.0 |

## 1. Executive Summary

P0 的主要工程底座可复现：9 个 workspace 包名唯一、依赖图无环、TypeScript strict 实际生效；冻结锁文件安装、格式检查、Lint、Typecheck、单元测试和构建均在独立审计工作树中通过。GitHub `main` 当前受活动 ruleset 保护，要求 PR 和严格的 `verify` 检查；末次查询到的 main CI run #16 为成功。

审计没有发现 P0 级阻塞项。P1 可 **CONDITIONAL PASS**：Core/CLI 工作可以继续；桌面运行时的验收应等到两个高风险项进入任务并有行为证据后再签收：`shell.openExternal` 目前没有 URL 允许规则，开发 CSP 与 Vite React Refresh 的冲突仍被项目文档列为未解决。P1 规划本身也要求 Electron 启动、开发/生产路径和 Playwright 冒烟，不应把依赖已安装或 TypeScript 构建成功当作桌面运行通过。

**Multi-Agent Workflow: Defined but Not Yet Validated**。协作、分区、冲突和交付规则写得较完整，但本次没有执行并发 Agent 端到端演练。审计过程中观察到 4 个 P1 工作树有未提交改动；为保护工作，没有读取这些改动的文件内容。

### 检查计数

按报告 A–I 各域的独立验收控制点计数；同一行为由多条命令验证仍只计一个控制点。`FAIL` 表示发现不符合项，不等于 shell 命令非零退出；`UNVERIFIED` 表示本次没有足够的直接证据。

| 域               | 控制点 |   PASS |  FAIL | UNVERIFIED |
| ---------------- | -----: | -----: | ----: | ---------: |
| A 环境           |      9 |      6 |     1 |          2 |
| B Git/GitHub     |      9 |      7 |     1 |          1 |
| C Monorepo       |      9 |      7 |     0 |          2 |
| D Worktree       |      8 |      4 |     2 |          2 |
| E 多 Agent       |      5 |      4 |     0 |          1 |
| F CI/CD          |      6 |      5 |     0 |          1 |
| G 安全与许可证   |      8 |      5 |     2 |          1 |
| H 文件与版本管理 |      6 |      5 |     0 |          1 |
| I 架构           |      7 |      4 |     2 |          1 |
| **总计**         | **68** | **48** | **8** |     **12** |

问题数：**P0 0 / P1 2 / P2 8 / P3 3**。控制点统计不是问题数量；某一问题可以影响多个控制点。

## 2. Environment Report

| 项目                  | 本次观察                                                                                                                                                                                                                                                                                                                  | 结论                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Windows / PowerShell  | 当前 Codex shell 为 PowerShell 7.6.5。注册表读数为 `ProductName=Windows 10 Pro`、build 26300、DisplayVersion 26H2；项目 P0 报告记为 Windows 11 Pro/build 26300。CIM 查询受限；另一个 PowerShell 7.6.6 可执行文件路径存在，但本次进程无权直接启动。                                                                        | **UNVERIFIED**：产品名注册表字段与报告不一致，但不足以单独判定 OS 家族；7.6.6 未能独立执行验证。 |
| Git                   | 2.55.0.windows.5，来自 `D:\05_Software\Git\cmd\git.exe`；本地用户名已配置，邮箱存在但不在报告中复述；`core.hooksPath=.githooks`、`core.longpaths=true`。                                                                                                                                                                  | PASS                                                                                             |
| GitHub CLI            | `gh` 2.102.0 可启动；`gh auth status` 报告当前凭据无效。未输出或记录 token。GitHub 连接器仍可只读查询远端。                                                                                                                                                                                                               | **FAIL**：README/工作树指南中的 `gh pr`、`gh api` 本地流程不可依赖当前认证状态。                 |
| Node / 包管理器       | Node 24.21.0、npm 11.19.0、Corepack 0.36.0、pnpm 12.11.2。Node 24 在审计日仍为 Active LTS，计划于 2026-10-20 进入 Maintenance；24.22.0 已于 10-14 发布，因此本机落后一补丁版本。[Node 发布计划](https://github.com/nodejs/Release/blob/main/README.md) · [Node 24.22.0 发布](https://nodejs.org/en/blog/release/v24.22.0) | PASS（补丁更新为低优先级维护项）                                                                 |
| 项目工具链            | TypeScript 6.0.3、Turborepo 2.11.8、ESLint 10.12.0、Prettier 3.9.10、Vitest 5.0.4、Vite 8.3.4；均由 workspace 安装提供。未发现依赖全局安装 Vite/Turbo/TypeScript。                                                                                                                                                        | PASS                                                                                             |
| Electron / Playwright | Electron 44.7.2 与 `playwright-core` 1.64.0 已列入 desktop 的开发依赖；Electron 可执行二进制不在安装目录中，仓库没有 Playwright E2E 配置或桌面冒烟测试。                                                                                                                                                                  | **UNVERIFIED**：只能证明依赖声明/安装，不能证明窗口可启动或自动化条件成立。                      |
| 其他工具 / PATH       | Python 3.12.10、Codex CLI 0.159.3 可用。Node、Git、gh 各解析到一个命令；Codex 和 PowerShell 有多个相关 PATH 项，但未观察到本次工程命令因此选错版本。                                                                                                                                                                      | PASS                                                                                             |
| 空格路径              | Git 工作树实际路径含空格并可使用；脚本 `new` 也能解析含空格的 `-WorktreeRoot` 干跑参数。                                                                                                                                                                                                                                  | PASS；完整脚本创建/清理生命周期未在本次重放。                                                    |
| 新设备重建            | README 提供 Node 24、pnpm 12.11.2 和安装/构建步骤。                                                                                                                                                                                                                                                                       | **UNVERIFIED**：未在干净设备或干净 Windows 用户环境验证一次完整重建。                            |

## 3. Git & GitHub Audit

### 本地与远端状态

- 审计工作树位于 `D:\01_Projects\01_MyProjects\Auralide Worktrees\docs-p0-independent-audit`，分支 `docs/p0-independent-audit`，审计开始时基于 `c2247cb`；在写入本报告前工作树干净。没有在 `main` 写入审计文件。
- 主仓库 `D:\01_Projects\01_MyProjects\Auralide Dev` 当前为 `main`、干净，且与 `origin/main` 同步，HEAD 为 `049cc2d`。审计基线到最新 main 只增加一份架构文档；P0 的 CI、工作区、桌面安全及 worktree 脚本未变。
- `origin` 指向用户提供的 GitHub 仓库；远端 owner 与仓库名一致。仓库当前为 Public，默认分支为 `main`，GitHub 元数据识别许可证为 Apache-2.0。可见性变化已在 P0 报告 §14 和 ADR 中记录为所有者决定。
- 当前 `main` 的 GitHub `protected=true`。活动 ruleset `main-protection`（ID `25150123`）针对默认分支，禁止删除和 non-fast-forward，要求 PR、严格的 `verify` 状态检查；bypass actor 为空。PR 审批数为 **0**，因此它不是双人审查门禁。没有为了本审计向 `main` 推送探测提交。
- PR 模板、bug/feature Issue Forms 与 Issue 配置文件在仓库中存在。存在和可读已确认；本次没有创建测试 Issue/PR 来验证 GitHub 表单提交行为。
- `gh` 认证失败见第 2 节；远端事实使用 GitHub 只读连接器核对，不能据此推断本机 `gh` 已恢复。

### 历史与协作状态

`git fsck --full --no-reflogs --unreachable` 找到 **5 个不可达 commit**，包括索引/未跟踪文件快照、一个被正式合并版本取代的 P1 transition commit，以及保护规则探测提交。它们目前没有分支引用，可能在未来 Git 垃圾回收后消失。审计未清理、未恢复这些对象。

P0 报告 §1–§13 的 GitHub 状态有清晰的 16:49 快照时间；§14 记载之后仓库转为公开并启用平台控制。当前重新读取的 main/ruleset 与 §14 一致，因此早期“Private/无保护”是历史状态，不应当作为当前配置报告。

## 4. Monorepo Audit

### 结构、包和依赖

- `apps/desktop`、`apps/cli`、`packages/{core,renderer,canvas,editor-ui,html-bridge,agent,exporters}`、`docs/`、`scripts/`、`tests/` 均存在；当前有 9 个 workspace 包（另有 root importer）。
- 只读扫描 9 个包的 package manifests：9 个唯一包名，没有重复名；所有 workspace 内部依赖都指向 `@auralide/core`，没有包间环。Core 是唯一公共基础依赖，依赖图简单。
- `tsconfig.base.json` 实际启用 `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes` 等严格选项；Typecheck 通过。Core 的包出口指向构建后的 `dist` 类型/运行入口，跨包类型检查前置 `^build` 与 Turbo 任务图一致。
- ESLint 边界和构建检查保护 Core 不依赖 UI/Electron；本次实际 lint/build 通过。未实现的 renderer/canvas/editor-ui/html-bridge/agent/exporter 内容仍是架构层占位，符合 P0“只搭基础设施”的范围，不按虚假产品功能计算。
- `pnpm-workspace.yaml` 明确写出 1440 分钟 minimum release age 与两个 React 版本例外；它同时明确 `minimumReleaseAgeStrict=false`，因此窗口内版本会警告而非强制失败。此次 frozen install 报告锁文件符合供应链策略。

### 本地可复现验证

审计在独立工作树执行 `pnpm install --frozen-lockfile`：10 个项目解析成功、锁文件校验通过、无依赖安装脚本需要批准。首次 `pnpm verify` 返回成功，但 Turbo 从共享缓存重放了旧工作树日志；这次结果不作为冷构建证据。随后强制当前工作树重新执行，不读取共享缓存：

- `pnpm format:check`：通过。
- `pnpm exec turbo run lint typecheck test build --force --cache-dir .turbo/p0-audit-cache`：29/29 任务通过、0 个缓存任务；Lint 9 项、Typecheck 10 项、Build 9 项，单元测试 10 项（Core 5、CLI 5）。
- CLI 构建产物：`--version`、`--version --json`、`--help` 均按预期返回；未知参数 `--bogus` 以 exit code 2 拒绝。

这些检查证明 workspace 工具链可用，不证明 Electron GUI、用户 HTML 安全、无障碍或实际桌面行为。Playwright 目前只是依赖，没有 E2E 配置/测试；测试总数 10，不应被描述为产品覆盖充分。

## 5. Worktree & Multi-Agent Audit

### Worktree

审计末次观察到 `git worktree list --porcelain` 注册 9 个工作树（含 main），外部 worktree 根目录有 8 个目录；**未发现未注册且没有 `.git` 的遗留目录**。分支与工作树一一对应，没有同一分支在多个树中被重复检出。主树干净，与远端同步。

同一快照的只读脚本列表显示 4 个 P1 工作树有未提交改动：`feat/exporters` 5 项、`feat/html-bridge-sanitize` 2 项、`feat/p1-core-commands` 1 项、`feat/p1-desktop-runtime` 12 项。这些工作树没有上游跟踪分支。**没有读取改动文件名或内容，也未对其执行命令。**协作协议要求未完成工作保留可恢复的提交记录；应在继续切换/清理环境前由各自作者确保恢复点。

脚本 `scripts/dev/worktree.ps1` 的安全表现：

- `list` 能显示分支、dirty 数和同步状态；`new -DryRun` 不改动磁盘；`remove -Name main -DryRun` 按预期拒绝删除主树。源码还检查移除目标必须位于配置根目录、禁止删除主树、阻止 dirty/未合并删除，且没有 force 选项。
- **缺口：**`new` 没有验证自定义 `-WorktreeRoot` 与主仓库路径不相交。本次只读 dry-run 传入主仓库内部路径，脚本仍计划在其中创建嵌套 worktree。默认值是正确的外部 worktree 根目录；问题只在自定义环境变量/参数时触发，未实际创建该嵌套目录。
- `WORKTREE-GUIDE.md` 第 104 行写“Remove before you merge”，其后第 111 行的操作顺序却是先 merge，再快进 main，最后 remove。应统一顺序；当前脚本默认会拒绝未合并分支，文字矛盾可能诱导错误操作。
- 完整的脚本 `Create → Work → Commit → PR → Merge → Cleanup` 生命周期和长路径删除没有在本次独立测试仓库中重放；P0 实施报告记录过 264 字符路径实测，但本报告没有把历史证据算成本次重测。
- `sync` 会执行 `git fetch --prune` 和 `git worktree prune`，它会改动 Git 管理状态；本次未运行。

### 多 Agent

`AGENTS.md`、[COLLABORATION.md](../agents/COLLABORATION.md)、[WORKTREE-GUIDE.md](../agents/WORKTREE-GUIDE.md)、[TASK-PROTOCOL.md](../agents/TASK-PROTOCOL.md) 对任务 owner、分支/工作树、文件区、共享配置、冲突、WIP 证据、验证摘要和跨机器 PR 交接都有规定。`CODEOWNERS` 与所有权分区一致，但 GitHub ruleset 当前要求 0 个审查批准，因此不会自动强制 owner review。文档还说明第二名 QA 工程师的 GitHub 身份“to be added”。

**Multi-Agent Workflow: Defined but Not Yet Validated**。本次没有实际让多个 Agent 并行领取任务、编辑不同文件、制造冲突并完成集成复验；活跃工作树数量和文档质量都不能替代这个验证。不同机器的协作路径（Issue/PR）有明确设计，但跨机器交接同样未在本次验收。

## 6. CI/CD Report

`.github/workflows/ci.yml` 在 `main` push 和面向 `main` 的 PR 触发；使用 `ubuntu-latest`、Node 24、pnpm action 与 pnpm 缓存，冻结锁文件安装后执行 format、lint、typecheck、test、build。Workflow 明确设置 `permissions: contents: read`，未见不必要的写权限或明文 Secret 引用。规则集要求的状态名 `verify` 与 job 名一致并处于 strict 模式。

最新远端 main `049cc2d` 对应 CI run **#16**，状态 completed/conclusion success：[run #16](https://github.com/Jimqiu1003/auralide/actions/runs/38716095701)。审计基线 `c2247cb` 的 run #14 也成功。当前远端检查能证明 Linux CI 执行了工作流；**本次未验证 Windows/macOS CI**。CI 没有 Electron 启动或 Playwright E2E，也没有 `pnpm audit`/许可证门禁。

Action 使用 `@v7`/`@v6` 主要版本 tag，而不是完整 commit SHA；这是供应链加固建议，不影响本次 run 成功结论。GitHub 文档说明可要求 Action 固定到完整 SHA：[Actions repository settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)。

## 7. Security & License Audit

- `LICENSE` 与 `NOTICE` 指明 Apache-2.0。当前安装依赖扫描覆盖 150 个实例、147 个不同包：MIT 114、Apache-2.0 17、BSD-2-Clause 7、BSD-3-Clause 2、ISC 7、MPL-2.0 2、BlueOak-1.0.0 1；未发现 GPL/AGPL/LGPL/SSPL、UNLICENSED 或缺少 license 字段。MPL-2.0 和 BlueOak 的使用决策已在 `security.md` 记录。
- 已跟踪 `.env.example` 只含空/注释占位；`.gitignore` 忽略 `.env`、私钥/证书、依赖、构建输出、Turbo/Test 缓存和日志。`git check-ignore` 对 `node_modules`、`dist`、`.turbo` 样本均命中。
- 对本地 refs 可达提交与 `git fsck` 找到的不可达提交做了高置信度格式扫描：23 个提交快照、1,759 个文件快照，0 命中。**该扫描不是 GitHub Secret Scanning，也不检查未提交工作树内容或所有未知秘密格式**；四个 dirty P1 工作树未被读取，因此不对其内容作无密钥断言。
- 当前 `security.md` 的 dependency inventory 仍写 146 个包名/149 个实例；P1 新增 `playwright-core` 后，本次安装树是 147/150。此前文档中的 `pnpm audit` 无漏洞结论是有时间戳的历史结果；此次未重新联网运行漏洞审计，CI 也未配置持续漏洞扫描。
- P0 报告 §14 记载 17:17 +08 时 secret scanning/push protection 和 Dependabot alerts 已启用。当前 GitHub connector 对这些安全设置/告警端点无权读取；该历史证据存在，但本审计未独立刷新当前开关。传统 `branches/main/protection` 端点返回 403；活动 ruleset 端点可读并已独立确认。
- 仓库为 Public。P0 报告 §14 已明确记录提交元数据中的个人邮箱和历史文档中的本机绝对路径；这不是密钥，且由旧报告披露为已知公开内容，但属于持续公开的个人/设备信息。没有改写历史或删除内容。

### Electron 高风险边界

当前 BrowserWindow 已设置 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`、`webSecurity: true`；静态 CSP 有 `script-src 'self'` 等限制。Preload/IPC 尚未实现属于 P0 的明确延期，不是虚假完成。

但 `main.ts` 的 `setWindowOpenHandler` 将 renderer 提供的 `url` 直接传给 `shell.openExternal`，没有 URL 解析、协议允许列表或来源验证。Electron 官方明确警告不要把不可信内容交给 `shell.openExternal`，错误使用可能使主机执行任意命令：[Electron Security](https://www.electronjs.org/docs/latest/tutorial/security/)。目前没有导入内容或复杂编辑器功能，风险尚未由本次观察证明可从用户文档触发；应在打开外部链接、加载生成内容或引入不可信 HTML 前收紧并测试此边界。

## 8. Architecture Review

- **边界合理：**9 个包的内部图目前只有 Core 作为共同依赖；Core 的职责描述、TypeScript 出口和 ESLint 禁止导入规则保持平台/UI 无关。CLI 有独立入口。当前没有跨层循环。
- **P0 范围适当：**空的 renderer/canvas/editor-ui/html-bridge/agent/exporters 层是清楚的占位，P0 没有伪装为可用产品功能；P1 计划把具体模型、命令和 Electron shell 划为后续工作。
- **Renderer 与桌面集成：**Vite/React 构建成功，但 Electron 窗口没有启动验证，Electron 二进制缺失。`apps/desktop` 的 `dev` 脚本运行 Vite；P1 plan 要求 dev 和 production 两个真实窗口冒烟，尚无证据表明已达到该验收。
- **CSP 开发模式：**项目 [security.md](../architecture/security.md) 已记录 Vite 注入的 React Refresh inline preamble 与 renderer `script-src 'self'` 冲突，dev 需要独立策略或改由主进程下发响应头；本次未运行 Electron/Vite dev，因此这是“文档确认的未解缺口”，不是本次运行时复现。
- **HTML 扩展：**结构化文档作为真相来源、HTML 作为渲染/导出目标，适合未来 HTML 高级组件和 web/macOS 方向；导入、沙箱策略、资源访问及权限边界仍需在 P1+/P2 逐项落地，不能从架构文档推断功能已经实现。
- **ADR 一致性：**ADR-0001 和 ADR-0002 对 Core 隔离、P1 preload/IPC、安全设置、开发/生产 CSP 和结构化命令接口有明确决定。当前桌面 external URL 与开发 CSP 是执行缺口；没有发现需要重做 monorepo 或改写核心边界的证据。

## 9. Issue Register

P0: 无。

### P1 — High

#### AUR-P1-01 — 外部 URL 未校验后交给系统 Shell

- **描述/证据：**[main.ts:33–34](../../apps/desktop/src/main/main.ts#L33) 在收到 `window.open` 事件时直接调用 `shell.openExternal(url)`；没有 scheme allow-list 或验证。
- **影响：**一旦 renderer 处理用户可控 HTML、链接或不可信内容，可能把危险协议交给本机应用/命令处理器。
- **建议：**解析 URL，对协议/目标实施窄允许列表，拒绝其余输入；加入恶意协议和正常链接的行为测试。
- **模块：**`apps/desktop/src/main`、桌面安全测试。
- **阻塞 P1：**阻塞桌面外链与不可信 HTML 接入/签收；不阻塞 Core/CLI 的纯模型任务。

#### AUR-P1-02 — Vite 开发 CSP 冲突未解决，桌面启动未验收

- **描述/证据：**[renderer/index.html:8–13](../../apps/desktop/src/renderer/index.html#L8) 使用仅允许 `'self'` 的 `script-src`；[security.md:117–122](../architecture/security.md#L117) 明确记录 React Refresh inline preamble 冲突和未实现的 dev CSP 方案。Electron 二进制缺失，本次没启动窗口。
- **影响：**开发模式不能被当作可用；P1 desktop shell 的 dev/prod 两条路径缺少必要行为证据。
- **建议：**按 ADR-0002 为 dev 单独制定 CSP（或由 main 响应头管理），保留 production policy；用真实 Electron + Playwright 冒烟同时断言两种路径及 CSP。
- **模块：**`apps/desktop`、P1 runtime smoke/E2E。
- **阻塞 P1：**阻塞桌面 runtime 验收；不阻塞 Core/CLI。

### P2 — Medium

#### AUR-P2-01 — Worktree 自定义根路径可落入主仓库内部

- **描述/证据：**[worktree.ps1:265–272](../../scripts/dev/worktree.ps1#L265) 根据 `WorktreeRoot` 直接拼出目标路径，没有与 main 路径做互斥/包含检查；本次传入主仓库内路径的 `new -DryRun` 仍接受。
- **影响：**配置错误或环境变量被改后，可在主仓库内创建嵌套工作树，污染布局并破坏登记边界。
- **建议：**在创建前计算规范化路径，拒绝根目录等于或位于 main 内；加入仅覆盖边界的安全回归用例。
- **模块：**`scripts/dev/worktree.ps1`、Worktree 测试。
- **阻塞 P1：**否；但应在并行工作树广泛分配前处理。

#### AUR-P2-02 — 活跃 P1 工作树存在未提交改动且无 upstream

- **描述/证据：**末次 `worktree list` 显示四棵树分别 dirty 5/2/1/12 项，均显示 no upstream。按协作协议，未完成任务应留可恢复的 WIP commit。
- **影响：**本机故障或意外清理时，尚未提交的改动更难恢复；跨开发者也不可见。
- **建议：**各工作树 owner 按任务协议记录状态并建立可恢复提交/远端分支；在完成前不要清理。审计没有查看或更改这些文件。
- **模块：**P1 worktrees、协作交接。
- **阻塞 P1：**不阻塞其他分支；对这四棵树的清理/迁移操作应暂停到恢复点确立。

#### AUR-P2-03 — 本机 GitHub CLI 凭据无效

- **描述/证据：**`gh 2.102.0` 可执行，但 `gh auth status` 显示认证无效。
- **影响：**文档所列 `gh pr`/`gh api` 本机操作无法依赖；当前 GitHub connector 的只读能力不等价于 CLI 写入/工作流能力。
- **建议：**由仓库 owner 在本机重新认证后复验 `gh auth status`；审计未触碰凭据。
- **模块：**开发环境、GitHub CLI。
- **阻塞 P1：**否（本审计远端读取可经连接器进行）；阻塞本地 `gh` PR 流程。

#### AUR-P2-04 — Worktree 生命周期说明存在相反顺序

- **描述/证据：**[WORKTREE-GUIDE.md:104](../agents/WORKTREE-GUIDE.md#L104) 写“Remove before you merge”；下方 [111–117 行](../agents/WORKTREE-GUIDE.md#L111) 却要求先 merge、pull，再 remove。
- **影响：**执行者会不确定先删还是先合并；脚本本身默认拒绝未合并分支。
- **建议：**统一成单一顺序，并与脚本的未合并拒绝条件一致。
- **模块：**`docs/agents/WORKTREE-GUIDE.md`。
- **阻塞 P1：**否。

#### AUR-P2-05 — Windows 工作树工具没有 Windows CI 回归门

- **描述/证据：**[CI workflow](../../.github/workflows/ci.yml#L19) 仅 `ubuntu-latest`；worktree 管理是 PowerShell Windows 脚本。
- **影响：**Linux CI 通过不能证明脚本在 PowerShell/Windows 长路径、删除与空格路径下持续正确；P0 报告的历史手动测试也不能替代未来回归。
- **建议：**添加 Windows job 对安全 dry-run、main/dirty/unmerged 拒绝和独立临时仓库生命周期做回归；考虑 macOS job 验证桌面跨平台基础。
- **模块：**`.github/workflows`、`scripts/dev`、脚本测试。
- **阻塞 P1：**否；应在依赖自动化 worktree 的多人并行工作扩大前实施。

#### AUR-P2-06 — 依赖安全库存已过时，缺少持续漏洞门禁

- **描述/证据：**[security.md:53–71](../architecture/security.md#L53) 仍列 146 名/149 实例；当前装树是 147/150（新增 `playwright-core`）。[CI workflow](../../.github/workflows/ci.yml) 无 `pnpm audit` 步骤；本次也未联网执行漏洞扫描。
- **影响：**维护者阅读安全库存时看到过期包数；当前依赖漏洞状态无法由本次审计证明，CI 不会持续发现新告警。
- **建议：**更新 inventory，并决定加 Dependabot/SCA 或稳定的漏洞扫描门禁；明确告警策略和误报处理。
- **模块：**`docs/architecture/security.md`、pnpm/CI。
- **阻塞 P1：**否；依赖继续增长前建议完成。

#### AUR-P2-07 — CODEOWNERS 尚未成为合并审查门槛

- **描述/证据：**ruleset 当前 `required_approving_review_count=0`；[COLLABORATION.md:46–48](../agents/COLLABORATION.md#L46) 与 [CODEOWNERS](../../.github/CODEOWNERS) 明确说明其目前只是责任映射。QA 工程师 GitHub 身份也仍待添加。
- **影响：**在第二位开发者参与后，PR 仍可无审查合并；所有权文档不会自动防止遗漏 review。
- **建议：**第二位开发者开始跨区贡献前，确认其 GitHub 身份、CODEOWNERS 路径和至少一项 required review/owner review 规则。
- **模块：**GitHub ruleset、`.github/CODEOWNERS`、协作文档。
- **阻塞 P1：**单维护者阶段不阻塞；双人协作启用时必须明确处理。

#### AUR-P2-08 — Public 历史包含已知个人/设备信息

- **描述/证据：**P0 报告 §14 记录公开提交元数据含个人邮箱，且 15 处本机绝对路径进入公开文档历史；当前仓库仍为 Public。
- **影响：**可识别用户身份与工作站目录结构；这不是密钥，且 P0 报告已披露为已知暴露。
- **建议：**未来提交可使用 GitHub noreply 地址，公开文档避免无必要的本机绝对路径。历史改写会改变公开 Git 历史，需 owner 单独决定；本审计未改写。
- **模块：**Git 作者配置、公开文档、历史治理。
- **阻塞 P1：**否。

### P3 — Low

#### AUR-P3-01 — Git 对象库保留 5 个不可达提交

- **描述/证据：**`git fsck` 观察到 5 个不可达 commit；主题含索引快照、P1 transition 旧版本、stash 快照和保护探测提交。
- **影响：**暂时可恢复但没有 refs，未来 GC 可能清除；也增加审计历史噪音。
- **建议：**由 owner 判断是否仍需恢复；确认不需后再按常规维护清理。本审计不删除对象。
- **模块：**本地 Git 对象库。
- **阻塞 P1：**否。

#### AUR-P3-02 — Node LTS 补丁版本落后一版

- **描述/证据：**本机 Node 24.21.0；24.22.0 于 2026-10-14 发布，24.x 计划 10-20 进入 Maintenance。[Node 发布记录](https://nodejs.org/en/blog/release/v24.22.0)。
- **影响：**近期可维护性/安全补丁更新滞后一个版本。
- **建议：**按项目工具链节奏更新到当前批准的 24.x patch 并复验 lockfile/CI。
- **模块：**开发环境、CI Node setup。
- **阻塞 P1：**否。

#### AUR-P3-03 — GitHub Actions 使用可变版本标签

- **描述/证据：**CI 引用 checkout@v7、pnpm/action-setup@v6、setup-node@v7，没有固定完整 SHA。
- **影响：**标签引用不能提供与完整 SHA 相同的不可变来源保证。
- **建议：**评估固定到经验证的完整 commit SHA，或启用 GitHub 的 full-SHA 要求策略。[GitHub Actions 设置](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)。
- **模块：**`.github/workflows/ci.yml`、仓库 Actions 策略。
- **阻塞 P1：**否。

## 10. Remediation Plan

按依赖关系排序；本审计不执行整改。

1. **保全正在进行的工作：**由四个 dirty 工作树的 owner 确认任务记录、文件归属和可恢复提交/远端备份，再继续切换或清理相关树。
2. **桌面安全门：**先为外部链接制定并测试协议/目标 allow-list；随后分别定义开发和生产 CSP，再用真实 Electron 窗口跑开发/production Playwright 冒烟与负向检查。完成前，Core/CLI 继续迭代，桌面 shell 不签收。
3. **工作树防护：**给自定义根路径增加规范化边界校验；修正指南顺序；在隔离临时仓库验证 create/check/dirty refusal/unmerged refusal/cleanup，并将关键条件加入 Windows CI。
4. **供应链与协作门：**更新安全 inventory，确定漏洞扫描/Dependabot 的持续策略；在 QA 工程师加入前配置 GitHub 身份、CODEOWNERS reviewer 和所需审查门槛。
5. **环境维护：**恢复本机 `gh` 认证；更新 Node 24.x patch；选定是否固定 GitHub Actions SHA。对 public 历史隐私信息只做未来提交约束；历史改写需 owner 决定。
6. **并行能力验收：**安排一个有互不重叠写区的两任务演练，再安排一次刻意冲突/失败恢复演练，产出 task records、worktree 状态、PR 与 Lead 集成验证证据。

## 11. P1 Readiness Decision

# CONDITIONAL PASS

P0 的 workspace、CI、GitHub main 保护和本地 build gate 有实际证据，**没有 P0 blocker**。可继续 Core/CLI 与不触碰用户 HTML/桌面外链的 P1 工作。

桌面 P1 的验收条件：

1. 修复并测试 `shell.openExternal` 的 URL 信任边界。
2. 明确并验证 dev CSP，同时保持生产 CSP 严格；真实 Electron dev/prod 冒烟成功。
3. 将 4 个 dirty worktrees 留下可恢复记录后，再对它们做清理或迁移。

**多 Agent 并行开发能力：有文档与隔离机制，但当前结论是 `Multi-Agent Workflow: Defined but Not Yet Validated`。**

## 12. Evidence Appendix

### 审计基线与状态

- 审计工作树基线：`c2247cbebe803144e558cfa7f1ce45848ebccf25`。
- 最新 `main`：`049cc2dd6d1aa540620177b60d9a48c68331a32b`；与审计基线 diff 只有 `docs/architecture/command-protocol.md` 新增 540 行，P0 目标文件未变。
- 最新 GitHub main CI run #16：<https://github.com/Jimqiu1003/auralide/actions/runs/38716095701>，completed/success。
- 当前 ruleset：`main-protection` ID `25150123`，`enforcement=active`、目标 `~DEFAULT_BRANCH`、required status `verify` strict、PR required、0 required approvals、no bypass actors、delete/non-fast-forward restricted。
- GitHub API 的 repo metadata 确认 `Jimqiu1003/auralide`、Public、default branch `main`、license Apache-2.0。敏感设置/告警 API 当前连接器无权读取；P0 报告 §14 是 17:17 +08 的历史记录。

### 主要实际命令

```text
git status --short --branch
git rev-parse HEAD
git remote -v
git branch -vv
git worktree list --porcelain
pwsh -NoProfile -File scripts/dev/worktree.ps1 list
pwsh -NoProfile -File scripts/dev/worktree.ps1 new -Name fix/p0-audit-boundary -WorktreeRoot "<main-repo>\_audit_nested_probe" -DryRun
pwsh -NoProfile -File scripts/dev/worktree.ps1 remove -Name main -DryRun
git fsck --full --no-reflogs --unreachable
pnpm install --frozen-lockfile
pnpm format:check
pnpm exec turbo run lint typecheck test build --force --cache-dir .turbo/p0-audit-cache
node apps/cli/dist/index.js --version
node apps/cli/dist/index.js --version --json
node apps/cli/dist/index.js --help
node apps/cli/dist/index.js --bogus
```

`new -DryRun` 的目标特意落在主仓库内部，用来检查安全边界；脚本打印了嵌套目标而未实际创建。`remove main -DryRun` 返回预期拒绝。未运行 `sync`，没有 push、merge、rebase、reset、PR 创建、规则改动或 worktree 清理。

### 关键文件

- [AGENTS.md](../../AGENTS.md)、[README.md](../../README.md)、[P0 bootstrap report](P0-bootstrap-report.md)
- [ADR-0001](../decisions/ADR-0001-foundation.md)、[ADR-0002](../decisions/ADR-0002-p1-runtime-and-core.md)、[P1 plan](../architecture/p1-plan.md)、[security.md](../architecture/security.md)
- [COLLABORATION.md](../agents/COLLABORATION.md)、[WORKTREE-GUIDE.md](../agents/WORKTREE-GUIDE.md)、[TASK-PROTOCOL.md](../agents/TASK-PROTOCOL.md)
- [CI workflow](../../.github/workflows/ci.yml)、[CODEOWNERS](../../.github/CODEOWNERS)、[worktree script](../../scripts/dev/worktree.ps1)
- [Desktop main process](../../apps/desktop/src/main/main.ts)、[renderer CSP](../../apps/desktop/src/renderer/index.html)、[workspace manifest](../../pnpm-workspace.yaml)、[Turbo config](../../turbo.json)、[TypeScript config](../../tsconfig.base.json)

### 限制

- 本机 OS/系统 PowerShell 的独立版本核验受运行权限限制；不对注册表产品名作超出证据的结论。
- 没有启动 Electron GUI、运行 Playwright E2E、执行联网漏洞扫描、复验 Windows/macOS CI，或用独立测试仓库重放 worktree 完整生命周期。
- 高置信度本地密钥格式扫描只覆盖提交对象；它不覆盖未提交 P1 文件，且不等同 GitHub Secret Scanning。
- 对安全设置的 GitHub API 权限不足；本报告区分本次直接读取与 P0 报告中的历史证据。
- 检查使用的包许可证结果来自审计工作树安装树；本地有 4 个未提交工作树未被读取。

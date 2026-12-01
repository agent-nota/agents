# @agent-nota/agents

[English](./README.md) | 简体中文

面向 AI Agent 的厂商中立、机器可读元数据注册表，用于记录存在哪些 Agent、官方文档入口在哪，以及各 Agent 在不同 Scope（作用域）和 Platform（操作系统）下的 Location（配置位置）。

在 **<https://agent-nota.github.io/agents/>** 浏览目录与图标（提供 12 种界面语言）。

本注册表只记录 Configuration facts（配置事实）：Location、Scope、类型、格式、路径、Surface（交互界面）、Precedence（覆盖顺序）、Link（公开链接）、Last verified（最近核对日期）与 Icon（图标）资产。本注册表不记录文件内部结构、根键、Model Context Protocol（MCP，模型上下文协议）条目格式、Skill 发现机制与 Permission semantics（权限语义）。

## 安装

`@agent-nota/agents` 为纯 ESM 包，要求 Node.js `>=24`。

```bash
pnpm add @agent-nota/agents
```

```bash
npm install @agent-nota/agents
```

> **发布状态**：0.1.0 计划在扩展数据集复核后发布。本包尚未发布到 npm，上述安装命令暂时不可用。

## 导入方式

npm 包只发布 `dist/` 下的构建产物，提供以下导出路径：

| 导入路径                                | 内容                                                                                                 |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| `@agent-nota/agents`                    | Merged dataset（合并数据集）的默认 ESM 导出，以及生成的 TypeScript 类型                              |
| `@agent-nota/agents/agents.json`        | 直接以 Agent identifier（Agent 标识）为键的合并数据集 JSON                                           |
| `@agent-nota/agents/by-vendor.json`     | 将 Vendor（发布组织）标识映射到有序 Agent 标识列表的 By-vendor index（按厂商分组索引）JSON           |
| `@agent-nota/agents/agents/<id>.json`   | 单个 Agent 记录 JSON                                                                                 |
| `@agent-nota/agents/schema`             | `agent.schema.json` 的快捷入口                                                                       |
| `@agent-nota/agents/schema/<name>.json` | JSON Schema draft 2020-12 文件（`agent.schema.json`、`agents.schema.json`、`by-vendor.schema.json`） |
| `@agent-nota/agents/icons/<path>`       | Agent 记录引用的彩色、浅色或深色 SVG 图标                                                            |

### 根入口导入与 TypeScript 类型

从根入口导入合并数据集；由 JSON Schema 生成的 TypeScript 类型（`Agent`、`MergedDataset`、`ByVendorIndex`、`Icon`、`Section`、`Location`、`Scope`、`Kind`、`Format`、`Surface`、`Platform`、`Paths`、`SectionLinks`、`OtherLink`、`Identifier`、`IsoDate`、`Url`）也从同一入口导出。

```ts
import agents, { type Agent, type MergedDataset } from '@agent-nota/agents';

const dataset: MergedDataset = agents;
const entry = dataset['claude-code'];

if (entry !== undefined && typeof entry !== 'string') {
  const claudeCode: Agent = entry;
  console.log(claudeCode.identity.display_name);
}
```

`agents` 的首个顶层键是 `$schema`（`"./schema/agents.schema.json"`）。遍历顶层键时需要跳过 `"$schema"`：

```ts
import agents, { type Agent } from '@agent-nota/agents';

const agentEntries = Object.entries(agents).filter(
  (pair): pair is [string, Agent] => pair[0] !== '$schema' && typeof pair[1] !== 'string'
);
```

### 合并数据集与按厂商分组索引导入

使用 JSON 导入属性直接读取原始 JSON 产物：

```js
import mergedDataset from '@agent-nota/agents/agents.json' with { type: 'json' };
import byVendor from '@agent-nota/agents/by-vendor.json' with { type: 'json' };

console.log(mergedDataset['claude-code'].identity.vendor.name); // "Anthropic"
console.log(byVendor.anthropic); // ["claude-code"]
console.log(byVendor.openai); // ["codex"]
console.log(byVendor.google); // ["gemini-cli"]
```

与 `agents.json` 相同，`by-vendor.json` 的首个顶层键也是 `$schema`（`"./schema/by-vendor.schema.json"`），遍历 Vendor 键时需要跳过 `"$schema"`。

### 单个 Agent 导入

仅需部分产品的数据时，可按 Agent 标识单独导入。与 `agents.json` 中的条目不同，单 Agent 文件保留了 `"$schema": "../schema/agent.schema.json"`。

```js
import claudeCode from '@agent-nota/agents/agents/claude-code.json' with { type: 'json' };
import codex from '@agent-nota/agents/agents/codex.json' with { type: 'json' };
import geminiCli from '@agent-nota/agents/agents/gemini-cli.json' with { type: 'json' };

console.log(claudeCode.id); // "claude-code"
console.log(codex.identity.aliases); // ["codex-cli"]
console.log(geminiCli.identity.surfaces); // ["cli", "ide"]
```

### Schema 导入

需要校验数据快照或扩展结构时，可直接导入随包分发的 JSON Schema draft 2020-12 文件：

```js
import agentSchema from '@agent-nota/agents/schema/agent.schema.json' with { type: 'json' };
import agentsSchema from '@agent-nota/agents/schema/agents.schema.json' with { type: 'json' };
import byVendorSchema from '@agent-nota/agents/schema/by-vendor.schema.json' with { type: 'json' };

console.log(agentSchema.title); // "Agent"
console.log(agentsSchema.title); // "Merged Dataset"
console.log(byVendorSchema.title); // "By-Vendor Index"
```

`@agent-nota/agents/schema` 是 `agent.schema.json` 的快捷入口。

### 图标资产

每条记录可以包含 `icon` 对象，路径相对于包根目录：

```json
"icon": {
  "color": "icons/claude-code/color.svg",
  "light": "icons/claude-code/light.svg",
  "dark": "icons/claude-code/dark.svg"
}
```

`light` 用于浅色背景，`dark` 用于深色背景；缺失的变体回退到 `color`。可通过 `import.meta.resolve` 解析资产地址：

```js
const iconUrl = import.meta.resolve('@agent-nota/agents/icons/claude-code/color.svg');
```

每个 Agent 都提供 `color`、`light`、`dark` 三种 SVG 变体，位于 `icons/<Agent 标识>/` 下。产品名称与标识归各自所有者所有，仅用于识别对应产品；MIT 许可证覆盖元数据与代码，不覆盖第三方商标。

## 数据模型概览

每条记录对应一个 AI Agent 产品，不按 Surface 拆分。同一产品若同时提供 CLI、IDE、桌面与 Web 界面，仍保存在同一条记录中，以稳定的小写 kebab-case `id` 作为键。

| Section（元数据分区） | 是否必填 | 用途                                                                                                                              |
| :-------------------- | :------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `identity`            | 是       | 产品 `vendor`、`display_name`、`status`、`surfaces`、`platforms`、`links`、`last_verified`，以及可选的 `aliases` 与 `description` |
| `icon`                | 否       | 相对于包根目录、位于 `icons/` 下的 `color`、`light`、`dark` 图标路径                                                              |
| `context`             | 否       | 持久化指令文件与规则目录（如 `CLAUDE.md`、`AGENTS.md`、`GEMINI.md`）                                                              |
| `mcp`                 | 否       | MCP 服务 Location                                                                                                                 |
| `skills`              | 否       | Skill 目录 Location                                                                                                               |
| `configuration`       | 否       | 通用设置、策略、钩子与规则 Location                                                                                               |

当某个配置 Section 不存在官方文档支持的 Location 时，省略该 Section。每个已填写的配置 Section 都包含 `locations`、`links`（必填 `docs`）、`last_verified`（`YYYY-MM-DD`），以及可选的 `precedence`（按覆盖顺序从高到低排列，且必须覆盖 `locations` 中出现的所有 Scope）和 `description`。

### 受控词表

| 属性        | 允许取值                                                     | 说明                                               |
| :---------- | :----------------------------------------------------------- | :------------------------------------------------- |
| `scope`     | `managed`、`user`、`project`、`project_local`                | 跨所有 Agent 统一的 Scope 词表                     |
| `kind`      | `file`、`directory`                                          | 区分单文件与目录                                   |
| `format`    | `json`、`jsonc`、`toml`、`yaml`、`markdown`、`text`、`other` | `kind` 为 `file` 时必填；为 `directory` 时禁止填写 |
| `surfaces`  | `cli`、`ide`、`desktop`、`web`                               | Agent 或 Location 适用的 Surface                   |
| `platforms` | `darwin`、`linux`、`win32`                                   | Agent 支持的 Platform                              |
| `status`    | `active`、`deprecated`、`discontinued`                       | 产品状态                                           |

### 刻意省略的属性

所有 Schema 均启用了 `additionalProperties: false`。以下属性不在数据模型中：

- **`notes`**：不存在。面向人阅读的一句话说明统一写在 `identity`、Section 或 Location 的可选 `description` 中，不承担机器语义。
- **`scope_label`**：不存在。所有 Location 统一使用受控 `scope` 词表（`managed`、`user`、`project`、`project_local`），避免下游程序解析“Global”、“Workspace”这类各 Vendor 自定义的标签；需要补充背景时写入 `description`。
- **`schema_version`**：不存在。单条 Agent 记录与合并数据集均不包含 `schema_version`，`agents.json` 也不套外层 `agents` 信封。Schema 指向通过 `$schema` 声明，破坏性变更通过 npm 包的语义化版本表达。

## 路径展开规则

每条 Location 都带有 `paths` 对象，包含必填的 `default` 模板以及可选的 Platform 覆盖项（`darwin`、`linux`、`win32`）。消费方按以下顺序解析路径：

1. **选择对应 Platform 的路径模板**：优先读取 `location.paths[platform]`（`darwin`、`linux` 或 `win32`），缺失时回退到 `location.paths.default`。
2. **展开 POSIX 路径中的 `~`**：将开头的 `~` 或 `~/`（例如 `~/.claude/settings.json`、`~/.codex/config.toml`）替换为当前主目录（例如 `os.homedir()` 或 `$HOME`）。
3. **展开 `%USERPROFILE%` 及其他 Windows 环境变量**：在 `win32` 上，将 `%USERPROFILE%`（例如 `%USERPROFILE%\.claude\settings.json`、`%USERPROFILE%\.gemini\GEMINI.md`）替换为 Windows 主目录（`process.env.USERPROFILE` 或 `os.homedir()`）；同时展开 `%ProgramData%` 等其他 Windows 环境变量（例如 `%ProgramData%\OpenAI\Codex\requirements.toml`）。
4. **区分相对路径与绝对路径**：不以 `/`、`~`、盘符（如 `C:\`）或环境变量开头的路径（例如 `CLAUDE.md`、`.mcp.json`、`.agents/skills`）相对于项目或工作区根目录解析；以 `/`、盘符或 `%ProgramData%` 这类变量开头的路径按绝对路径处理。

`paths` 记录的是来自官方文档的静态模板，注册表不会探测本机文件是否存在。

## Agent 覆盖

| Agent identifier   | Display name       | Vendor                                      | Aliases                                                   | Surfaces               | Source                                                         |
| :----------------- | :----------------- | :------------------------------------------ | :-------------------------------------------------------- | :--------------------- | :------------------------------------------------------------- |
| `aider`            | Aider              | `aider-ai` (Aider AI)                       | aider-chat                                                | cli, ide               | [agents/aider.json](./agents/aider.json)                       |
| `amp`              | Amp                | `amp-labs` (Amp Labs)                       | ampcode                                                   | cli, ide, desktop, web | [agents/amp.json](./agents/amp.json)                           |
| `antigravity`      | Google Antigravity | `google` (Google)                           | agy, antigravity-cli, antigravity-ide, google-antigravity | cli, ide, desktop      | [agents/antigravity.json](./agents/antigravity.json)           |
| `claude-code`      | Claude Code        | `anthropic` (Anthropic)                     | None                                                      | cli, ide, desktop, web | [agents/claude-code.json](./agents/claude-code.json)           |
| `cline`            | Cline              | `cline` (Cline Bot)                         | cline-cli, cline-vscode, cline-ide                        | cli, ide, desktop      | [agents/cline.json](./agents/cline.json)                       |
| `codebuddy`        | CodeBuddy          | `tencent` (Tencent)                         | codebuddy-code, cbc                                       | cli, ide               | [agents/codebuddy.json](./agents/codebuddy.json)               |
| `codebuff`         | Codebuff           | `codebuff` (CodebuffAI)                     | None                                                      | cli                    | [agents/codebuff.json](./agents/codebuff.json)                 |
| `codewhale`        | Codewhale          | `codewhale-hq` (Codewhale)                  | deepseek-tui                                              | cli, ide, web          | [agents/codewhale.json](./agents/codewhale.json)               |
| `codex`            | ChatGPT            | `openai` (OpenAI)                           | codex-cli, chatgpt-codex                                  | cli, ide, desktop, web | [agents/codex.json](./agents/codex.json)                       |
| `command-code`     | Command Code       | `command-code` (Command Code)               | commandcode, cmd, cmdc                                    | cli, ide, desktop      | [agents/command-code.json](./agents/command-code.json)         |
| `continue`         | Continue           | `continue` (Continue)                       | cn                                                        | cli, ide               | [agents/continue.json](./agents/continue.json)                 |
| `crush`            | Crush              | `charm` (Charm)                             | charm-crush                                               | cli                    | [agents/crush.json](./agents/crush.json)                       |
| `cursor`           | Grok Build         | `spacexsi` (SpaceXSI)                       | cursor-agent, cursor-cli, grok-build                      | cli, ide, desktop      | [agents/cursor.json](./agents/cursor.json)                     |
| `deepagents-code`  | Deep Agents Code   | `langchain` (LangChain)                     | dcode                                                     | cli                    | [agents/deepagents-code.json](./agents/deepagents-code.json)   |
| `deepseek-harness` | DeepSeek Harness   | `deepseek` (DeepSeek)                       | dsh                                                       | cli, desktop, web      | [agents/deepseek-harness.json](./agents/deepseek-harness.json) |
| `devin`            | Devin              | `cognition` (Cognition AI)                  | devin-cli, devin-desktop                                  | cli, ide, desktop, web | [agents/devin.json](./agents/devin.json)                       |
| `droid`            | Droid              | `factory-ai` (Factory AI)                   | factory, factory-droid, droid-cli                         | cli, ide, desktop, web | [agents/droid.json](./agents/droid.json)                       |
| `freebuff`         | Freebuff           | `codebuff` (CodebuffAI)                     | None                                                      | cli, desktop, web      | [agents/freebuff.json](./agents/freebuff.json)                 |
| `gemini-cli`       | Gemini CLI         | `google` (Google)                           | None                                                      | cli, ide               | [agents/gemini-cli.json](./agents/gemini-cli.json)             |
| `github-copilot`   | GitHub Copilot     | `github` (GitHub)                           | copilot, copilot-cli, gh-copilot                          | cli, ide, desktop, web | [agents/github-copilot.json](./agents/github-copilot.json)     |
| `goose`            | Goose              | `aaif` (Agentic AI Foundation)              | block-goose, goose-cli                                    | cli, desktop           | [agents/goose.json](./agents/goose.json)                       |
| `hermes-agent`     | Hermes Agent       | `nous-research` (Nous Research)             | hermes                                                    | cli, desktop, web      | [agents/hermes-agent.json](./agents/hermes-agent.json)         |
| `jcode`            | jcode              | `jcode` (jcode)                             | None                                                      | cli, desktop           | [agents/jcode.json](./agents/jcode.json)                       |
| `junie`            | Junie              | `jetbrains` (JetBrains)                     | jetbrains-junie                                           | cli, ide               | [agents/junie.json](./agents/junie.json)                       |
| `kilo-code`        | Kilo Code          | `kilo` (Kilo Code, Inc.)                    | kilocode                                                  | cli, ide, desktop, web | [agents/kilo-code.json](./agents/kilo-code.json)               |
| `kimi-code`        | Kimi Code          | `moonshot` (Moonshot AI)                    | kimi, kimi-code-cli, kimi-cli                             | cli, ide, desktop, web | [agents/kimi-code.json](./agents/kimi-code.json)               |
| `kiro`             | Kiro               | `aws` (Amazon Web Services)                 | kiro-cli, kiro-ide                                        | cli, ide, web          | [agents/kiro.json](./agents/kiro.json)                         |
| `mimo-code`        | MiMo Code          | `xiaomi` (Xiaomi)                           | mimo                                                      | cli                    | [agents/mimo-code.json](./agents/mimo-code.json)               |
| `mistral-vibe`     | Mistral Vibe       | `mistral` (Mistral AI)                      | vibe                                                      | cli, ide, desktop, web | [agents/mistral-vibe.json](./agents/mistral-vibe.json)         |
| `oh-my-pi`         | Oh My Pi           | `stencil-labs` (Stencil Labs)               | omp                                                       | cli, ide               | [agents/oh-my-pi.json](./agents/oh-my-pi.json)                 |
| `open-interpreter` | Open Interpreter   | `open-interpreter` (Open Interpreter)       | interpreter                                               | cli, ide, desktop      | [agents/open-interpreter.json](./agents/open-interpreter.json) |
| `openclaw`         | OpenClaw           | `openclaw-foundation` (OpenClaw Foundation) | open-claw                                                 | cli, desktop, web      | [agents/openclaw.json](./agents/openclaw.json)                 |
| `opencode`         | OpenCode           | `anomaly` (Anomaly)                         | opencode-ai, oc                                           | cli, desktop, web      | [agents/opencode.json](./agents/opencode.json)                 |
| `openhands`        | OpenHands          | `all-hands-ai` (All Hands AI)               | opendevin                                                 | desktop, web           | [agents/openhands.json](./agents/openhands.json)               |
| `pi`               | Pi                 | `earendil` (Earendil Inc.)                  | pi-coding-agent                                           | cli                    | [agents/pi.json](./agents/pi.json)                             |
| `prime-agent`      | Prime Agent        | `prime-intellect` (Prime Intellect)         | None                                                      | cli, ide               | [agents/prime-agent.json](./agents/prime-agent.json)           |
| `qoder`            | Qoder              | `qoder` (Qoder)                             | qoder-cli, qodercli, qoder-cn, qodercn                    | cli, ide, desktop, web | [agents/qoder.json](./agents/qoder.json)                       |
| `qwen-code`        | Qwen Code          | `alibaba` (Alibaba)                         | qwen, qwen-cli                                            | cli, ide, desktop, web | [agents/qwen-code.json](./agents/qwen-code.json)               |
| `reasonix`         | Reasonix           | `esengine` (esengine)                       | deepseek-reasonix                                         | cli, ide, desktop, web | [agents/reasonix.json](./agents/reasonix.json)                 |
| `trae`             | Trae               | `bytedance` (ByteDance)                     | trae-cn, trae-ai, trae-ide                                | cli, ide               | [agents/trae.json](./agents/trae.json)                         |
| `workbuddy`        | WorkBuddy          | `tencent` (Tencent)                         | workbuddy-ai, workbuddy-cn                                | cli, ide, desktop, web | [agents/workbuddy.json](./agents/workbuddy.json)               |
| `zcode`            | ZCode              | `zai` (Z.ai)                                | None                                                      | cli, desktop, web      | [agents/zcode.json](./agents/zcode.json)                       |
| `zed`              | Zed                | `zed-industries` (Zed Industries)           | zed-editor                                                | cli, desktop           | [agents/zed.json](./agents/zed.json)                           |

需要兼容历史或界面粒度的标识（如 `codex` 的 `codex-cli`、`cursor` 的 `grok-build`、`devin` 的 `devin-desktop`）时，通过 `aliases` 查找即可，无需拆分产品记录。

## 仓库布局

| 路径          | 用途                                                      |
| :------------ | :-------------------------------------------------------- |
| `agents/`     | 活跃 Agent 记录，一个产品一个 JSON 文件                   |
| `deprecated/` | 归档标识；不参与构建，标识永不复用                        |
| `icons/`      | `icons/<Agent 标识>/{color,light,dark}.svg` 图标变体      |
| `schema/`     | Agent 记录、合并数据集与按厂商分组索引的 JSON Schema 契约 |
| `scripts/`    | 构建管线（`build.ts`）与链接检查（`check-links.ts`）      |
| `site/`       | GitHub Pages 使用的私有 `@agent-nota/agents-site` 工作区  |
| `tests/`      | 覆盖管线、打包与工作流的 `node:test` 测试                 |
| `dist/`       | 生成的构建产物，不提交 Git                                |

## 开发

```bash
pnpm install
pnpm check            # 只校验记录，不写 dist
pnpm test             # node --test
pnpm build            # 写入 dist 产物
pnpm exec tsc --noEmit
pnpm run lint
pnpm run format:check
pnpm site:dev         # 构建静态镜像并启动 Pages 站点
pnpm site:build       # 生产构建 Pages 站点
```

## 许可证

[MIT](./LICENSE)

产品名称与标识归各自所有者所有，仅用于识别对应产品；MIT 许可证覆盖元数据与代码，不覆盖第三方商标。

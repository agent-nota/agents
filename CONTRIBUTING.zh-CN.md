# 为 @agent-nota/agents 贡献

本指南说明如何新增或更新 AI Agent 记录，并在提交 Pull Request 前完成本地验证。

## 前置条件

- **Node.js 24** 与 **pnpm**（由 [mise.toml](./mise.toml) 和 `package.json` 的 `packageManager` 字段固定）。如果使用 `mise`，运行 `mise install` 即可同时启用两者。

安装依赖并运行校验，确认环境就绪：

```bash
pnpm install
pnpm check
```

## 一个 Agent 一个文件的流程

每个 Agent 都放在 `agents/<id>.json` 中，例如 [agents/claude-code.json](./agents/claude-code.json)、[agents/codex.json](./agents/codex.json) 和 [agents/gemini-cli.json](./agents/gemini-cli.json)。

- **一个产品一个文件**：同一产品的所有 Surface（`cli`、`ide`、`desktop`、`web`）放在同一条记录中，不按界面拆分（见 [ADR-0004](./docs/adr/0004-product-level-agent-identity.md)）。历史或界面级标识（例如 `codex-cli`）写入 `identity.aliases`。
- **文件名等于 `id`**：使用小写 kebab-case，匹配 `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`；文件名主干必须与顶层 `id` 一致。
- **只提交源数据**：提交 `agents/` 下的记录与 `schema/` 下的 Schema。不要提交 `dist/` 下的构建产物（见 [ADR-0005](./docs/adr/0005-build-artifacts-not-committed.md)）。

## 新增或更新 Agent

1. 阅读 [GLOSSARY.md](./GLOSSARY.md) 与 `docs/adr/` 下的架构决策记录，确保术语与边界一致。
2. 对照当前官方文档核实每个路径、Scope、格式与 Precedence。只记录 Configuration facts；不记录 Permission semantics（[ADR-0002](./docs/adr/0002-permission-semantics-out-of-scope.md)）与配置文件内部结构（[ADR-0003](./docs/adr/0003-location-only-config-metadata.md)）。
3. 创建 `agents/<id>.json`（或编辑已有文件），在顶部写 `"$schema": "../schema/agent.schema.json"`，让编辑器按 [schema/agent.schema.json](./schema/agent.schema.json) 校验。可参考 [agents/claude-code.json](./agents/claude-code.json)、[agents/codex.json](./agents/codex.json) 或 [agents/gemini-cli.json](./agents/gemini-cli.json)。
4. 在 `icons/<id>/{color,light,dark}.svg` 添加图标变体，并在记录的 `icon` 字段中引用（见 [图标](#图标)）。当前样板先使用厂商标识；有产品专属标识时应替换。
5. 在 `identity` 与新增或修改的每个 Section 上设置 `last_verified`（`YYYY-MM-DD`）。没有官方文档支持 Location 的可选 Section（`context`、`mcp`、`skills`、`configuration`）应省略。
6. 格式化改动，并在提交 Pull Request 前运行下面的本地验证命令。

### Agent 记录示例

顶层只有 `id` 与 `identity` 是必填的。下面的示例还展示了可选的 `description`、`aliases`、`icon`，以及带 `precedence` 的 `configuration` Section：

```json
{
  "$schema": "../schema/agent.schema.json",
  "id": "example-agent",
  "identity": {
    "vendor": {
      "id": "example-vendor",
      "name": "Example Vendor"
    },
    "display_name": "Example Agent",
    "description": "Short human-readable description.",
    "status": "active",
    "aliases": [],
    "surfaces": ["cli"],
    "platforms": ["darwin", "linux", "win32"],
    "links": {
      "official": "https://example.com/agent",
      "docs": "https://example.com/docs"
    },
    "last_verified": "2026-11-25"
  },
  "icon": {
    "color": "icons/example-agent/color.svg",
    "light": "icons/example-agent/light.svg",
    "dark": "icons/example-agent/dark.svg"
  },
  "configuration": {
    "precedence": ["project", "user"],
    "links": {
      "docs": "https://example.com/docs/configuration"
    },
    "last_verified": "2026-11-25",
    "locations": [
      {
        "scope": "project",
        "kind": "file",
        "format": "json",
        "paths": {
          "default": ".example/settings.json"
        },
        "surfaces": ["cli"]
      },
      {
        "scope": "user",
        "kind": "file",
        "format": "json",
        "paths": {
          "default": "~/.example/settings.json",
          "win32": "%USERPROFILE%\\.example\\settings.json"
        },
        "surfaces": ["cli"]
      }
    ]
  }
}
```

## 必填与可选字段

[schema/agent.schema.json](./schema/agent.schema.json)（JSON Schema draft 2020-12）是 Agent 记录的单一事实来源，并拒绝未知属性（`additionalProperties: false`）。所有数据值使用英文。

### 顶层 Agent 记录

| 字段                                        | 是否必填             | 规则                                                                      |
| :------------------------------------------ | :------------------- | :------------------------------------------------------------------------ |
| `$schema`                                   | 否（源文件建议填写） | 在 `agents/*.json` 中使用 `"../schema/agent.schema.json"`                 |
| `id`                                        | 是                   | 小写 kebab-case（`^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`），与文件名主干一致    |
| `identity`                                  | 是                   | 产品身份对象                                                              |
| `icon`                                      | 否                   | `{ color?, light?, dark? }`，路径位于 `icons/` 下；完整性测试要求 `color` |
| `context`、`mcp`、`skills`、`configuration` | 否                   | 配置 Section；没有文档支持的 Location 时省略                              |

### `identity` 对象

| 字段            | 是否必填 | 规则                                                                                                                          |
| :-------------- | :------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `vendor`        | 是       | `{ id, name }`；`vendor.id` 为小写 kebab-case，`vendor.name` 为非空字符串                                                     |
| `display_name`  | 是       | 非空产品显示名                                                                                                                |
| `description`   | 否       | 简短的人类可读说明                                                                                                            |
| `status`        | 是       | `active`、`deprecated`、`discontinued` 之一                                                                                   |
| `aliases`       | 否       | 唯一的小写 kebab-case 标识数组；不得与其他 Alias 重复，也不得与任何 Agent `id` 冲突                                           |
| `surfaces`      | 是       | 非空且唯一，取值来自 `cli`、`ide`、`desktop`、`web`                                                                           |
| `platforms`     | 是       | 非空且唯一，取值来自 `darwin`、`linux`、`win32`                                                                               |
| `links`         | 是       | 必填 `official` 与 `docs`；可选 `github`、`changelog`、`other`（`[{ title, url }]`）；URL 必须以 `http://` 或 `https://` 开头 |
| `last_verified` | 是       | ISO 日期 `YYYY-MM-DD`                                                                                                         |

### 配置 Section（`context`、`mcp`、`skills`、`configuration`）

| 字段            | 是否必填 | 规则                                                                                                                                                        |
| :-------------- | :------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locations`     | 是       | 非空的 Location 数组                                                                                                                                        |
| `links`         | 是       | 必填 `docs`；可选 `official`、`github`、`changelog`、`other`                                                                                                |
| `last_verified` | 是       | ISO 日期 `YYYY-MM-DD`                                                                                                                                       |
| `precedence`    | 否       | 从高到低排列的唯一 Scope 数组；存在时必须覆盖 `locations` 中使用的所有 `scope`。产品没有单一线性优先级时省略（例如 Codex 的 `skills` 或 `configuration`）。 |
| `description`   | 否       | 简短的人类可读说明                                                                                                                                          |

`precedence` 记录官方文档声明的从高到低顺序。它是数据，不是展示细节：构建过程不会排序或归一化它，校验只检查条目唯一、属于受控 Scope，并覆盖 `locations` 中出现的每个 `scope`。

### Location 对象

| 字段          | 是否必填 | 规则                                                                                                                          |
| :------------ | :------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `scope`       | 是       | `managed`、`user`、`project`、`project_local` 之一                                                                            |
| `kind`        | 是       | `file`、`directory` 之一                                                                                                      |
| `format`      | 条件必填 | `kind` 为 `file` 时**必填**（`json`、`jsonc`、`toml`、`yaml`、`markdown`、`text`、`other`）；`kind` 为 `directory` 时**省略** |
| `paths`       | 是       | 必填 `default`（非空字符串）；可选 `darwin`、`linux`、`win32` 覆盖项                                                          |
| `surfaces`    | 是       | 非空且唯一，取值来自 `cli`、`ide`、`desktop`、`web`                                                                           |
| `description` | 否       | 简短的人类可读说明                                                                                                            |

### 图标

- 图标放在 `icons/<Agent id>/` 下，使用 `color.svg`、`light.svg`、`dark.svg`；目录名必须与 Agent 标识一致。
- `color` 使用官方图形与官方配色。官方标识是单色时保持单色，不要伪造彩色版本。
- `light` 用于浅色背景，整体偏深；`dark` 用于深色背景，整体偏浅。缺失变体回退到 `color`。
- SVG 使用 1024×1024 画布与 `viewBox="0 0 1024 1024"`，图形居中。
- 记录中的图标路径必须位于 `icons/` 下；构建会拒绝绝对路径、`../` 逃逸、缺失文件与目录。
- 不要在 `icons/` 下保留未被引用的图标文件；数据集完整性测试会失败。
- 产品名称与标识归各自所有者所有，仅用于识别对应产品；MIT 许可证覆盖元数据与代码，不覆盖第三方商标。

### 归档

产品退出活跃数据集时，把记录移动到 `deprecated/<id>.json`。归档记录不进入 `agents.json`、`by-vendor.json` 与 npm 包入口，构建也不会解析它们。标识会被保留：新增同名活跃记录会以 `ARCHIVED_ID_REUSED` 失败。

`identity.status: "deprecated"` 或 `"discontinued"` 只用于仍在活跃数据集中、生命周期状态发生变化的产品。移动到 `deprecated/` 是更强、不可逆的信号。

### 刻意省略的属性

不要添加以下字段；Schema 校验会拒绝：

- **`notes`**：使用 `description` 写简短的人类可读说明。
- **`scope_label`**：使用受控 `scope` 词表（`managed`、`user`、`project`、`project_local`），不要使用 “Global”、“Workspace” 这类厂商自定义标签；厂商特有背景写入 `description`。
- **`schema_version`**：不要在任何 Agent 文件或数据集 Schema 中包含 `schema_version`。Schema 引用使用 `$schema`，破坏性变更通过 npm 包语义化版本表达（见 [ADR-0001](./docs/adr/0001-merged-dataset-keyed-by-agent-id.md)）。

## 路径约定与展开规则

编写 `location.paths` 时遵循以下约定：

- 始终设置 `paths.default`。只有 Platform 与 `default` 不同（或需要显式标出 Platform 专属的 managed Location）时才添加 `darwin`、`linux`、`win32`。
- **主目录**：POSIX 路径使用 `~/`（`default`、`darwin`、`linux`），例如 `"~/.claude/settings.json"`。`win32` 使用 `%USERPROFILE%\...`（JSON 中写作 `"%USERPROFILE%\\.claude\\settings.json"`）。消费方会把开头的 `~` 展开为 POSIX 主目录，把 `%USERPROFILE%` 展开为 Windows 用户目录。
- **其他 Windows 环境变量**：官方 Windows 文档引用 `%ProgramData%` 等系统变量时（JSON 中写作 `"%ProgramData%\\OpenAI\\Codex\\requirements.toml"`），原样记录；消费方在 Windows 上展开 `%VAR%` 占位符。
- **项目相对路径**：不要写开头的 `/` 或 `./`（例如 `CLAUDE.md`、`.mcp.json`、`.agents/skills`）。消费方相对于项目或工作区根目录解析。
- **绝对系统路径**：机器级 `managed` Location 使用 POSIX 的 `/` 开头路径，或 Windows 的盘符 / `%ProgramData%`。
- **厂商定义的 managed 路径**：官方文档在用户目录下定义了历史 managed 位置时（例如 Windows 上的 Codex `managed_config.toml`），原样记录文档路径并保持 `scope: "managed"`；不要改写为 `%ProgramData%`。
- 校验不会探测文档路径在本机是否存在。

## 校验、测试与构建命令

| 命令                     | 用途                                                                                                                                          |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`             | 按 Schema 与管线不变量（文件名、跨文件唯一性、Precedence 覆盖、图标与归档标识）校验所有 `agents/*.json`，不写 `dist/`                         |
| `pnpm test`              | 运行 `node:test` 套件（管线、图标与归档、npm 包契约与消费者 TypeScript 检查、链接检查、CI 工作流守卫）                                        |
| `pnpm build`             | 校验并写出确定性产物到 `dist/`（`agents.json`、`by-vendor.json`、`agents/*.json`、`schema/*.json`、`index.js` 与 schema 生成的 `index.d.ts`） |
| `pnpm exec tsc --noEmit` | 运行 TypeScript 类型检查                                                                                                                      |
| `pnpm format`            | 使用 `oxfmt` 格式化源码、JSON 与 Markdown                                                                                                     |
| `pnpm format:check`      | 检查格式但不修改文件                                                                                                                          |
| `pnpm lint`              | 使用 `oxlint` 检查 TypeScript                                                                                                                 |
| `pnpm check-links`       | 验证 `agents/*.json` 中的 Link 可通过 HTTP 访问（CI 中为非阻塞定时检查）                                                                      |
| `pnpm site:test`         | 运行 Pages 站点工作区的 Vitest 套件                                                                                                           |
| `pnpm site:build`        | 构建静态镜像与生产版 Pages 站点                                                                                                               |
| `pnpm site:dev`          | 构建静态镜像并在本地启动 Pages 站点                                                                                                           |

运行与 Pull Request CI 相同的阻塞检查（见 [.github/workflows/ci.yml](./.github/workflows/ci.yml)）：

```bash
pnpm run lint && pnpm run format:check && pnpm exec tsc --noEmit && pnpm run check && pnpm test && pnpm run build
```

### `pnpm check` 检查的不变量

除 JSON 解析（`INVALID_JSON`）与严格 JSON Schema 校验（`SCHEMA_VALIDATION_ERROR`）外，`pnpm check` 还检查单文件与跨文件不变量：

- `INVALID_FILENAME`（单文件）：`agents/` 中的文件名必须是小写 kebab-case。
- `FILENAME_ID_MISMATCH`（单文件）：文件名主干必须等于顶层 `id`。
- `MISSING_PRECEDENCE_COVERAGE`（单文件）：Section 声明 `precedence` 时，必须覆盖该 Section `locations` 中使用的每个 `scope`。
- `DUPLICATE_ID`（跨文件）：所有 Agent `id` 在 `agents/` 中必须唯一。
- `DUPLICATE_ALIAS`（跨文件）：`identity.aliases` 中的每个条目在 `agents/` 中必须唯一。
- `ALIAS_ID_COLLISION`（跨文件）：任何 Alias 都不得与任何 Agent `id` 冲突。
- `ARCHIVED_ID_REUSED`（跨文件）：活跃记录不得复用 `deprecated/` 中归档的文件名主干。
- `ICON_PATH_INVALID`（单文件）：图标路径必须位于 `icons/` 下，且不得是绝对路径。
- `ICON_NOT_FOUND` / `ICON_NOT_FILE`（单文件）：图标路径必须指向可读文件。
- `ARCHIVE_DIR_ERROR`：`deprecated/` 存在时必须可读；目录缺失是允许的。

## 站点

私有 `site/` 工作区构建 GitHub Pages 目录站点。它通过工作区依赖消费根包，把 `agents.json`、`by-vendor.json`、`agents/*.json`、`schema/*.json` 与记录引用的 `icons/**` 镜像到 `site/public`，不改变已发布的数据契约。默认 base 为 `/agents/`；部署在域名根路径时设置 `SITE_BASE=/`。

改动 `site/` 的 Pull Request 合并前运行：

```bash
pnpm --filter @agent-nota/agents-site run lint
pnpm --filter @agent-nota/agents-site run format:check
pnpm --filter @agent-nota/agents-site run typecheck
pnpm --filter @agent-nota/agents-site run test
pnpm site:build
```

## 发布

版本与变更日志由 Changesets 管理。用户可见改动需要运行 `pnpm changeset`，选择 semver 级别，并提交生成的 `.changeset/*.md` 文件。不要手工修改 `package.json` 的 `version` 或 `CHANGELOG.md`。

[release 工作流](./.github/workflows/release.yml) 采用 `changesets/action` v2 流程：

1. 推送到 `main` 后运行 `select-mode`。存在待发布 changeset 时，`changesets/action/version` 使用 `CHANGESETS_TOKEN` secret 打开 release PR。
2. 合并 release PR 会升级版本、更新 `CHANGELOG.md`，并清空待发布 changeset。
3. 下一次推送到 `main` 会依次运行 `pack`、`publish` 与 `deploy-pages`。发布使用 npm Trusted Publishing（OIDC），工作流需要 `id-token: write`，不需要 `NPM_TOKEN`。
4. `pack` 会跳过 `0.0.0` 版本，因此早期推送到 `main` 不会发布占位版本。

第一个版本 0.1.0 计划在 M2 之后发布。在此之前不要合并 release PR。首次发布还需要 npm 包或 Trusted Publisher 已存在；发布前先完成 npm Trusted Publishing 配置。

## 术语表与 ADR

- [GLOSSARY.md](./GLOSSARY.md)：领域术语表。
- [CONTRIBUTING.md](./CONTRIBUTING.md)：本指南的英文版本。
- [ADR-0001：合并数据集以 Agent 标识为键](./docs/adr/0001-merged-dataset-keyed-by-agent-id.md)
- [ADR-0002：权限语义不进入本仓库](./docs/adr/0002-permission-semantics-out-of-scope.md)
- [ADR-0003：只记录配置位置，不记录配置内部结构](./docs/adr/0003-location-only-config-metadata.md)
- [ADR-0004：一个 Agent 文件描述一个产品，不按界面拆分](./docs/adr/0004-product-level-agent-identity.md)
- [ADR-0005：合并数据集不提交 Git，npm 包只发构建产物](./docs/adr/0005-build-artifacts-not-committed.md)
- [ADR-0006：Agent 图标](./docs/adr/0006-agent-icons.md)
- [ADR-0007：站点工作区与 Pages 发布](./docs/adr/0007-site-workspace-and-pages-release.md)
- [ADR-0008：发布自动化](./docs/adr/0008-release-automation.md)
- [ADR-0009：原生 TypeScript 工具链](./docs/adr/0009-native-typescript-toolchain.md)

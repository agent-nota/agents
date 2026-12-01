# @agent-nota/agents

English | [简体中文](./README.zh-CN.md)

A vendor-neutral, machine-readable metadata registry for AI Agents. It answers which Agents exist, where their official documentation lives, and where each Agent stores configuration across Scopes and Platforms.

Browse the catalog and icons at **<https://agent-nota.github.io/agents/>** (12 interface languages available).

The registry records only Configuration facts: Location, Scope, kind, format, paths, Surfaces, Precedence, Links, Last verified dates, and Icon assets. It intentionally excludes configuration file internals (root keys, Model Context Protocol (MCP) entry structure, skill discovery rules) and Permission semantics.

## Installation

`@agent-nota/agents` is an ESM-only package targeting Node.js `>=24`.

```bash
pnpm add @agent-nota/agents
```

```bash
npm install @agent-nota/agents
```

> **Release status:** Version 0.1.0 is planned after the expanded dataset is reviewed. Until it is published, these install commands will not install the package from npm.

## Imports

The package ships build artifacts under `dist/` and exposes the following entry points:

| Import path                             | Content                                                                                              |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| `@agent-nota/agents`                    | Default ESM export of the Merged dataset, plus generated TypeScript types                            |
| `@agent-nota/agents/agents.json`        | Merged dataset JSON keyed directly by Agent identifier                                               |
| `@agent-nota/agents/by-vendor.json`     | By-vendor index JSON mapping Vendor identifiers to sorted Agent identifier lists                     |
| `@agent-nota/agents/agents/<id>.json`   | Single Agent record JSON                                                                             |
| `@agent-nota/agents/schema`             | Shortcut for `agent.schema.json`                                                                     |
| `@agent-nota/agents/schema/<name>.json` | JSON Schema draft 2020-12 files (`agent.schema.json`, `agents.schema.json`, `by-vendor.schema.json`) |
| `@agent-nota/agents/icons/<path>`       | Color, light, or dark SVG icons referenced by Agent records                                          |

### Root import and TypeScript types

Import the Merged dataset from the root entry point. The same entry point exports generated TypeScript types (`Agent`, `MergedDataset`, `ByVendorIndex`, `Icon`, `Section`, `Location`, `Scope`, `Kind`, `Format`, `Surface`, `Platform`, `Paths`, `SectionLinks`, `OtherLink`, `Identifier`, `IsoDate`, `Url`).

```ts
import agents, { type Agent, type MergedDataset } from '@agent-nota/agents';

const dataset: MergedDataset = agents;
const entry = dataset['claude-code'];

if (entry !== undefined && typeof entry !== 'string') {
  const claudeCode: Agent = entry;
  console.log(claudeCode.identity.display_name);
}
```

The first top-level property of `agents` is `$schema` (`"./schema/agents.schema.json"`). Skip `"$schema"` when you iterate over top-level keys:

```ts
import agents, { type Agent } from '@agent-nota/agents';

const agentEntries = Object.entries(agents).filter(
  (pair): pair is [string, Agent] => pair[0] !== '$schema' && typeof pair[1] !== 'string'
);
```

### Dataset and By-vendor index imports

Import the raw JSON artifacts directly with JSON import attributes:

```js
import mergedDataset from '@agent-nota/agents/agents.json' with { type: 'json' };
import byVendor from '@agent-nota/agents/by-vendor.json' with { type: 'json' };

console.log(mergedDataset['claude-code'].identity.vendor.name); // "Anthropic"
console.log(byVendor.anthropic); // ["claude-code"]
console.log(byVendor.openai); // ["codex"]
console.log(byVendor.google); // ["gemini-cli"]
```

Like `agents.json`, `by-vendor.json` starts with `$schema` (`"./schema/by-vendor.schema.json"`). Skip `"$schema"` when you iterate over Vendor keys.

### Single-Agent import

Import an individual Agent record when you only need data for specific products. Unlike entries inside `agents.json`, per-Agent files retain `"$schema": "../schema/agent.schema.json"`.

```js
import claudeCode from '@agent-nota/agents/agents/claude-code.json' with { type: 'json' };
import codex from '@agent-nota/agents/agents/codex.json' with { type: 'json' };
import geminiCli from '@agent-nota/agents/agents/gemini-cli.json' with { type: 'json' };

console.log(claudeCode.id); // "claude-code"
console.log(codex.identity.aliases); // ["codex-cli"]
console.log(geminiCli.identity.surfaces); // ["cli", "ide"]
```

### Schema import

Import the bundled JSON Schema draft 2020-12 files to validate snapshots or downstream extensions:

```js
import agentSchema from '@agent-nota/agents/schema/agent.schema.json' with { type: 'json' };
import agentsSchema from '@agent-nota/agents/schema/agents.schema.json' with { type: 'json' };
import byVendorSchema from '@agent-nota/agents/schema/by-vendor.schema.json' with { type: 'json' };

console.log(agentSchema.title); // "Agent"
console.log(agentsSchema.title); // "Merged Dataset"
console.log(byVendorSchema.title); // "By-Vendor Index"
```

`@agent-nota/agents/schema` is a shortcut for `agent.schema.json`.

### Icon assets

Each record may include an `icon` object whose paths are relative to the package root:

```json
"icon": {
  "color": "icons/claude-code/color.svg",
  "light": "icons/claude-code/light.svg",
  "dark": "icons/claude-code/dark.svg"
}
```

`light` is for light backgrounds and `dark` is for dark backgrounds; a missing variant falls back to `color`. Resolve an asset with `import.meta.resolve`:

```js
const iconUrl = import.meta.resolve('@agent-nota/agents/icons/claude-code/color.svg');
```

Every Agent ships `color`, `light`, and `dark` SVG variants under `icons/<Agent id>/`. Product names and logos are trademarks of their owners and are used only for identification. The MIT license covers the metadata and code, not third-party marks.

## Data model at a glance

Each record describes one AI Agent product rather than splitting by interface. A product that ships across CLI, IDE, desktop, and web surfaces stays in one record keyed by its stable lowercase kebab-case `id`.

| Section         | Required | Purpose                                                                                                                                  |
| :-------------- | :------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `identity`      | Yes      | Product `vendor`, `display_name`, `status`, `surfaces`, `platforms`, `links`, `last_verified`, plus optional `aliases` and `description` |
| `icon`          | No       | Icon paths (`color`, `light`, `dark`) relative to the package root, under `icons/`                                                       |
| `context`       | No       | Persistent instruction files and rule directories (such as `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`)                                        |
| `mcp`           | No       | Model Context Protocol (MCP) server configuration Locations                                                                              |
| `skills`        | No       | Skill directory Locations                                                                                                                |
| `configuration` | No       | General settings, policy, hook, and rule Locations                                                                                       |

An Agent record omits a configuration Section when no documented Location exists for it. Each present configuration Section contains `locations`, `links` (requiring `docs`), `last_verified` (`YYYY-MM-DD`), optional `precedence` (ordered from highest to lowest Scope and covering every Scope present in `locations`), and optional `description`.

### Controlled vocabularies

| Field       | Allowed values                                               | Details                                                              |
| :---------- | :----------------------------------------------------------- | :------------------------------------------------------------------- |
| `scope`     | `managed`, `user`, `project`, `project_local`                | Controlled configuration scope across all Agents                     |
| `kind`      | `file`, `directory`                                          | Distinguishes single files from directories                          |
| `format`    | `json`, `jsonc`, `toml`, `yaml`, `markdown`, `text`, `other` | Required when `kind` is `file`; forbidden when `kind` is `directory` |
| `surfaces`  | `cli`, `ide`, `desktop`, `web`                               | Interactive interfaces supported by an Agent or Location             |
| `platforms` | `darwin`, `linux`, `win32`                                   | Operating systems supported by an Agent                              |
| `status`    | `active`, `deprecated`, `discontinued`                       | Current product status                                               |

### Fields intentionally absent

All schemas set `additionalProperties: false`. The following fields do not exist in the data model:

- **`notes`**: Use optional `description` on `identity`, a Section, or a Location for a short human-readable explanation with no machine semantics.
- **`scope_label`**: Every Location uses the controlled `scope` vocabulary so consumers never need to interpret vendor-specific labels such as "Global" or "Workspace". Put vendor-specific context in `description`.
- **`schema_version`**: Neither individual Agent records nor the Merged dataset carry `schema_version`, and `agents.json` has no outer `agents` envelope. Files reference their schema through `$schema`, and the npm package semantic version expresses breaking schema changes.

## Path expansion rules

Each Location provides a `paths` object with a required `default` template and optional Platform overrides (`darwin`, `linux`, `win32`). Resolve paths in this order:

1. **Select the Platform template**: Check `location.paths[platform]` for the target operating system (`darwin`, `linux`, or `win32`). If absent, fall back to `location.paths.default`.
2. **Expand `~` on POSIX paths**: Replace a leading `~` or `~/` (such as `~/.claude/settings.json` or `~/.codex/config.toml`) with the home directory (for example `os.homedir()` or `$HOME`).
3. **Expand `%USERPROFILE%` and Windows environment variables**: On `win32`, replace `%USERPROFILE%` (such as `%USERPROFILE%\.claude\settings.json` or `%USERPROFILE%\.gemini\GEMINI.md`) with the Windows home directory (`process.env.USERPROFILE` or `os.homedir()`). Also expand other Windows environment variables such as `%ProgramData%` (for example `%ProgramData%\OpenAI\Codex\requirements.toml`).
4. **Resolve relative and absolute paths**: Resolve paths without a leading `/`, `~`, drive letter (such as `C:\`), or environment variable (for example `CLAUDE.md`, `.mcp.json`, `.agents/skills`) relative to the project or workspace root. Treat paths starting with `/`, a drive letter, or a system variable like `%ProgramData%` as absolute paths.

Paths are documented templates rather than machine-verified paths; the registry never checks whether a path exists on the local filesystem.

## Agent coverage

| Agent 标识         | 显示名称           | Vendor                                       | Alias                                                     | Surface                | 源文件                                                         |
| :----------------- | :----------------- | :------------------------------------------- | :-------------------------------------------------------- | :--------------------- | :------------------------------------------------------------- |
| `aider`            | Aider              | `aider-ai`（Aider AI）                       | aider-chat                                                | cli、ide               | [agents/aider.json](./agents/aider.json)                       |
| `amp`              | Amp                | `amp-labs`（Amp Labs）                       | ampcode                                                   | cli、ide、desktop、web | [agents/amp.json](./agents/amp.json)                           |
| `antigravity`      | Google Antigravity | `google`（Google）                           | agy、antigravity-cli、antigravity-ide、google-antigravity | cli、ide、desktop      | [agents/antigravity.json](./agents/antigravity.json)           |
| `claude-code`      | Claude Code        | `anthropic`（Anthropic）                     | 无                                                        | cli、ide、desktop、web | [agents/claude-code.json](./agents/claude-code.json)           |
| `cline`            | Cline              | `cline`（Cline Bot）                         | cline-cli、cline-vscode、cline-ide                        | cli、ide、desktop      | [agents/cline.json](./agents/cline.json)                       |
| `codebuddy`        | CodeBuddy          | `tencent`（Tencent）                         | codebuddy-code、cbc                                       | cli、ide               | [agents/codebuddy.json](./agents/codebuddy.json)               |
| `codebuff`         | Codebuff           | `codebuff`（CodebuffAI）                     | 无                                                        | cli                    | [agents/codebuff.json](./agents/codebuff.json)                 |
| `codewhale`        | Codewhale          | `codewhale-hq`（Codewhale）                  | deepseek-tui                                              | cli、ide、web          | [agents/codewhale.json](./agents/codewhale.json)               |
| `codex`            | ChatGPT            | `openai`（OpenAI）                           | codex-cli、chatgpt-codex                                  | cli、ide、desktop、web | [agents/codex.json](./agents/codex.json)                       |
| `command-code`     | Command Code       | `command-code`（Command Code）               | commandcode、cmd、cmdc                                    | cli、ide、desktop      | [agents/command-code.json](./agents/command-code.json)         |
| `continue`         | Continue           | `continue`（Continue）                       | cn                                                        | cli、ide               | [agents/continue.json](./agents/continue.json)                 |
| `crush`            | Crush              | `charm`（Charm）                             | charm-crush                                               | cli                    | [agents/crush.json](./agents/crush.json)                       |
| `cursor`           | Grok Build         | `spacexsi`（SpaceXSI）                       | cursor-agent、cursor-cli、grok-build                      | cli、ide、desktop      | [agents/cursor.json](./agents/cursor.json)                     |
| `deepagents-code`  | Deep Agents Code   | `langchain`（LangChain）                     | dcode                                                     | cli                    | [agents/deepagents-code.json](./agents/deepagents-code.json)   |
| `deepseek-harness` | DeepSeek Harness   | `deepseek`（DeepSeek）                       | dsh                                                       | cli、desktop、web      | [agents/deepseek-harness.json](./agents/deepseek-harness.json) |
| `devin`            | Devin              | `cognition`（Cognition AI）                  | devin-cli、devin-desktop                                  | cli、ide、desktop、web | [agents/devin.json](./agents/devin.json)                       |
| `droid`            | Droid              | `factory-ai`（Factory AI）                   | factory、factory-droid、droid-cli                         | cli、ide、desktop、web | [agents/droid.json](./agents/droid.json)                       |
| `freebuff`         | Freebuff           | `codebuff`（CodebuffAI）                     | 无                                                        | cli、desktop、web      | [agents/freebuff.json](./agents/freebuff.json)                 |
| `gemini-cli`       | Gemini CLI         | `google`（Google）                           | 无                                                        | cli、ide               | [agents/gemini-cli.json](./agents/gemini-cli.json)             |
| `github-copilot`   | GitHub Copilot     | `github`（GitHub）                           | copilot、copilot-cli、gh-copilot                          | cli、ide、desktop、web | [agents/github-copilot.json](./agents/github-copilot.json)     |
| `goose`            | Goose              | `aaif`（Agentic AI Foundation）              | block-goose、goose-cli                                    | cli、desktop           | [agents/goose.json](./agents/goose.json)                       |
| `hermes-agent`     | Hermes Agent       | `nous-research`（Nous Research）             | hermes                                                    | cli、desktop、web      | [agents/hermes-agent.json](./agents/hermes-agent.json)         |
| `jcode`            | jcode              | `jcode`（jcode）                             | 无                                                        | cli、desktop           | [agents/jcode.json](./agents/jcode.json)                       |
| `junie`            | Junie              | `jetbrains`（JetBrains）                     | jetbrains-junie                                           | cli、ide               | [agents/junie.json](./agents/junie.json)                       |
| `kilo-code`        | Kilo Code          | `kilo`（Kilo Code, Inc.）                    | kilocode                                                  | cli、ide、desktop、web | [agents/kilo-code.json](./agents/kilo-code.json)               |
| `kimi-code`        | Kimi Code          | `moonshot`（Moonshot AI）                    | kimi、kimi-code-cli、kimi-cli                             | cli、ide、desktop、web | [agents/kimi-code.json](./agents/kimi-code.json)               |
| `kiro`             | Kiro               | `aws`（Amazon Web Services）                 | kiro-cli、kiro-ide                                        | cli、ide、web          | [agents/kiro.json](./agents/kiro.json)                         |
| `mimo-code`        | MiMo Code          | `xiaomi`（Xiaomi）                           | mimo                                                      | cli                    | [agents/mimo-code.json](./agents/mimo-code.json)               |
| `mistral-vibe`     | Mistral Vibe       | `mistral`（Mistral AI）                      | vibe                                                      | cli、ide、desktop、web | [agents/mistral-vibe.json](./agents/mistral-vibe.json)         |
| `oh-my-pi`         | Oh My Pi           | `stencil-labs`（Stencil Labs）               | omp                                                       | cli、ide               | [agents/oh-my-pi.json](./agents/oh-my-pi.json)                 |
| `open-interpreter` | Open Interpreter   | `open-interpreter`（Open Interpreter）       | interpreter                                               | cli、ide、desktop      | [agents/open-interpreter.json](./agents/open-interpreter.json) |
| `openclaw`         | OpenClaw           | `openclaw-foundation`（OpenClaw Foundation） | open-claw                                                 | cli、desktop、web      | [agents/openclaw.json](./agents/openclaw.json)                 |
| `opencode`         | OpenCode           | `anomaly`（Anomaly）                         | opencode-ai、oc                                           | cli、desktop、web      | [agents/opencode.json](./agents/opencode.json)                 |
| `openhands`        | OpenHands          | `all-hands-ai`（All Hands AI）               | opendevin                                                 | desktop、web           | [agents/openhands.json](./agents/openhands.json)               |
| `pi`               | Pi                 | `earendil`（Earendil Inc.）                  | pi-coding-agent                                           | cli                    | [agents/pi.json](./agents/pi.json)                             |
| `prime-agent`      | Prime Agent        | `prime-intellect`（Prime Intellect）         | 无                                                        | cli、ide               | [agents/prime-agent.json](./agents/prime-agent.json)           |
| `qoder`            | Qoder              | `qoder`（Qoder）                             | qoder-cli、qodercli、qoder-cn、qodercn                    | cli、ide、desktop、web | [agents/qoder.json](./agents/qoder.json)                       |
| `qwen-code`        | Qwen Code          | `alibaba`（Alibaba）                         | qwen、qwen-cli                                            | cli、ide、desktop、web | [agents/qwen-code.json](./agents/qwen-code.json)               |
| `reasonix`         | Reasonix           | `esengine`（esengine）                       | deepseek-reasonix                                         | cli、ide、desktop、web | [agents/reasonix.json](./agents/reasonix.json)                 |
| `trae`             | Trae               | `bytedance`（ByteDance）                     | trae-cn、trae-ai、trae-ide                                | cli、ide               | [agents/trae.json](./agents/trae.json)                         |
| `workbuddy`        | WorkBuddy          | `tencent`（Tencent）                         | workbuddy-ai、workbuddy-cn                                | cli、ide、desktop、web | [agents/workbuddy.json](./agents/workbuddy.json)               |
| `zcode`            | ZCode              | `zai`（Z.ai）                                | 无                                                        | cli、desktop、web      | [agents/zcode.json](./agents/zcode.json)                       |
| `zed`              | Zed                | `zed-industries`（Zed Industries）           | zed-editor                                                | cli、desktop           | [agents/zed.json](./agents/zed.json)                           |

Use `aliases` (such as `codex-cli` for `codex`, `grok-build` for `cursor`, or `devin-desktop` for `devin`) when migrating consumers from legacy or surface-specific identifiers.

## Repository layout

| Path          | Purpose                                                               |
| :------------ | :-------------------------------------------------------------------- |
| `agents/`     | Active Agent records, one JSON file per product                       |
| `deprecated/` | Archived identifiers; excluded from builds, identifiers stay reserved |
| `icons/`      | Icon variants under `icons/<Agent id>/{color,light,dark}.svg`         |
| `schema/`     | JSON Schema contracts for records, the Merged dataset, and By-vendor  |
| `scripts/`    | Build pipeline (`build.ts`) and Link checker (`check-links.ts`)       |
| `site/`       | Private `@agent-nota/agents-site` workspace used by GitHub Pages      |
| `tests/`      | `node:test` suite covering the pipeline, packaging, and workflows     |
| `dist/`       | Generated build output; never committed                               |

## Development

```bash
pnpm install
pnpm check            # validate records without writing dist
pnpm test             # node --test
pnpm build            # write dist artifacts
pnpm exec tsc --noEmit
pnpm run lint
pnpm run format:check
pnpm site:dev         # build the mirror and start the Pages site locally
pnpm site:build       # production build of the Pages site
```

## License

[MIT](./LICENSE)

Product names and logos are trademarks of their respective owners and are used only to identify the corresponding products. The MIT license covers the metadata and code, not third-party marks.

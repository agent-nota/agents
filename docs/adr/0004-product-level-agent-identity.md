# 一个 Agent 文件描述一个产品，不按界面拆分

Cursor 有 IDE 与 CLI，Antigravity 有 IDE 与 CLI，Codex 有 CLI 与 IDE 扩展；如果按界面拆文件，同一个产品的配置会被拆成多条记录，标识也会变成 `cursor-cli` 这类过窄的名字。本仓库因此以产品为单位：一个产品一个文件，CLI、IDE、桌面等界面用 `surfaces` 字段标记，配置位置也各自带 `surfaces`。只有配置体系完全独立、维护者认为必须分开时才拆成两个 Agent。

## Considered Options

- **按界面拆分（放弃）**：标识稳定，但同一产品的配置分散，`cursor-cli` 无法覆盖 IDE，消费者要做二次归并。
- **产品级 + `surfaces`（采用）**：一个产品一个标识，界面是记录内的维度。

## Consequences

- Agent 标识是产品标识（`cursor`、`codex`），不是界面标识；旧的 `cursor-cli`、`codex-cli` 放进 `aliases`。
- 某个配置只适用于 CLI 时，用 location 的 `surfaces` 表达，而不是拆文件。

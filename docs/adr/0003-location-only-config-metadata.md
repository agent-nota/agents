# 只记录配置位置，不记录配置内部结构

本仓库回答“哪些 Agent、官方文档在哪、配置文件在哪、作用域和优先级是什么”，不记录配置文件内部的字段、根键、MCP 条目结构、传输方式、环境变量插值、技能发现机制或 frontmatter 要求。这些细节随 Agent 版本变化快，且各自有官方文档；收录进来会让 schema 变成另一个需要持续维护的规范库。配置位置和优先级变化慢，才是这个数据集的价值。

## Considered Options

- **记录配置内部结构（放弃）**：`key_path`、`entry_style`、`transports`、`env_interpolation`、`discovery`、`imports`、`spec`、`frontmatter_required` 等，表达力强，但把项目拖进每个 Agent 的配置语义，维护成本高且容易过时。
- **只记录位置与作用域（采用）**：每个 section 只列 `locations`（scope、kind、format、paths、surfaces、description）、`precedence`、`links`、`last_verified`、`description`。

## Consequences

- 想知道 MCP 根键是 `mcpServers` 还是 `servers`，要读官方文档或 agent-weave；本仓库不回答。
- schema 更小、更稳定，新增 Agent 只需要核对路径与作用域。
- 将来若要补充某个内部结构字段，应该作为新的可选字段增量加入，而不是把 section 改造成规范库。

# 权限语义不进入本仓库

本仓库记录 Agent 的配置位置与格式，不记录权限规则（allow/ask/deny）的决策语义和匹配写法。参考项目 agent-weave 已经为此维护了一套经过调研的规则与格式数据；在本仓库重复一份会产生两个会漂移的真相源。权限配置文件仍然作为 `configuration` 下的一个位置出现，但不展开它的决策键和匹配规则。

## Considered Options

- **完整权限 section（放弃）**：与 agent-weave 重复，且不同 Agent 的权限结构差异大，会把 schema 拖进另一个领域。
- **只放权限文档链接（放弃）**：没有机器可读价值，链接本来就在 documentation 里。
- **只记位置与格式（采用）**：保留“配置在哪”的发现价值，语义留给专门的工具。

## Consequences

- 想知道某个 Agent 的权限怎么写，需要跳到 agent-weave 或官方文档。
- 将来若要把权限语义纳入，需要新的 section 和新的来源，而不是扩展现有 `configuration`。

# 合并数据集以 Agent 标识为键

需求初稿提出以模型厂商标识作为顶层键，但一个厂商可以有多个 Agent（Google 有 Gemini CLI 与 Antigravity），厂商作键会迫使数据变成数组或二级嵌套，与“一个 Agent 一个文件、合并后不是数组”的约束冲突。合并数据集因此是以 Agent 标识（即文件名）为键的扁平对象，厂商作为记录内的字段。顶层第一个属性是 `$schema`，指向数据集 schema；除此之外顶层只有 Agent 标识键，不套 `agents` 信封，也不写 `schema_version`。版本由 npm 包的 semver 表达。

## Considered Options

- **厂商作键的扁平对象（放弃）**：一个厂商只能对应一个 Agent；否则要加数组字段。
- **厂商 → Agent 的二级对象（放弃）**：多一层嵌套，键不再等于文件名，部分消费更麻烦。
- **Agent 标识作键 + `{ schema_version, agents }` 信封（放弃）**：数据集自描述，但多一层，且版本字段要占用顶层键；参考 VS Code 的 settings/keybindings 文件，数据文件本身不需要版本信封。
- **Agent 标识作键 + `$schema`（采用）**：一个 Agent 一个键，文件名即键；`$schema` 是 JSON Schema 保留键，不与 kebab-case 的 Agent 标识冲突；版本交给 npm 包。

## Consequences

- Agent 标识一旦发布就要保持稳定；改名只能新增标识并把旧标识放进 `aliases`。
- 需要按厂商浏览的消费者要么自行分组，要么读按厂商分组的索引。
- 遍历顶层键的消费者要跳过 `$schema`；schema 的破坏性变更靠 npm 主版本号表达，不再引入 `schema_version` 字段。

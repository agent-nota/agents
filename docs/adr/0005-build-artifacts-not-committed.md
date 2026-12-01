# 合并数据集不提交 Git，npm 包只发构建产物

合并后的 `agents.json` 和 `by-vendor.json` 每次构建都从 `agents/*.json` 生成，不提交进仓库；需要 raw URL 的消费者读 npm 包（`./agents.json`、`./agents/*`、`./by-vendor.json`）或 release 产物。这样可以避免生成物与源文件漂移，也避免两个真相源；用 jsDelivr 等 CDN 可以直接从 npm 包取文件。包内只发 `dist/`，根入口是 `agents.json` 的 ESM 再导出，`./agents/*` 是单个 Agent 的 JSON，`./schema/*` 是 JSON Schema。

## Considered Options

- **提交合并产物（放弃）**：GitHub raw URL 方便，但生成物会与源文件不同步，review 噪音大。
- **只发构建产物（采用）**：源文件是唯一真相源，npm 包是分发渠道。

## Consequences

- 仓库里看不到合并后的全量数据；要看得跑构建或读 npm 包。
- 发布流程必须先构建并通过校验；CI 负责阻止未构建的发布。

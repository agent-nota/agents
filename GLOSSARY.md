# Agent Nota — Agents

本仓库维护 AI Agent 的厂商中立元数据：一个 Agent 一个 JSON 文件，构建时合并为以 Agent 标识为键的数据集，通过 npm 分发。模型服务商（Provider）属于兄弟仓库，不在本上下文内。

## 身份

**Agent**：
一个有公开文档、可在本机配置的 AI Agent 产品，如 Claude Code、Codex、Cursor。以产品为单位，不按 CLI、IDE、桌面等界面拆分。
_Avoid_: 客户端、工具、Agent 框架、聊天产品

**Vendor**：
发布 Agent 的组织，如 Anthropic、OpenAI、Google。它是 Agent 记录中的字段，不是合并数据集的键。
_Avoid_: 厂商（单独使用时）、提供商、Provider

**Provider**：
模型服务商，属于兄弟仓库 `providers`，不在本上下文内。
_Avoid_: 厂商、Vendor

**Agent identifier**：
Agent 的稳定标识，小写 kebab-case，与文件名一致，如 `claude-code`；合并数据集以它为键。
_Avoid_: slug、名称、display name

**Alias**：
Agent 曾用或外部系统使用的标识，如 `codex-cli`；只用于查找，不参与合并键。
_Avoid_: 旧名

**Surface**：
Agent 的交互界面类型，如 `cli`、`ide`、`desktop`；与操作系统平台区分。
_Avoid_: 平台、端

**Platform**：
Agent 或配置位置支持的操作系统，如 `darwin`、`linux`、`win32`。
_Avoid_: 系统、OS

**Status**：
Agent 的生命周期状态：`active`、`deprecated`、`discontinued`。
_Avoid_: 生命周期

**Icon**：
Agent 的产品图形标识，写在顶层 `icon` 字段；路径相对仓库根、位于 `icons/` 下。当前样板先用厂商 mark 占位，后续替换为产品专属 mark。
_Avoid_: logo、图片

**Icon variant**：
图标的三套主题变体：`color`、`light`、`dark`。`light` 用于浅色背景（整体偏深），`dark` 用于深色背景（整体偏浅）；缺失时回退 `color`。
_Avoid_: 主题图标、黑白图标

## 配置

**Section**：
Agent 记录中的一个元数据分区：identity、context、mcp、skills、configuration。每个 section 独立记录链接与验证日期。
_Avoid_: 字段、模块

**Location**：
一条配置位置，由作用域、类型、格式、路径和适用界面组成；context、mcp、skills、configuration 都用它回答“配置在哪”。
_Avoid_: 配置文件、路径

**Scope**：
配置位置所属的层级：`managed`、`user`、`project`、`project_local`。
_Avoid_: 层级、级别、优先级

**Precedence**：
同一 section 内各作用域的覆盖顺序，按高到低排列；它不表示合并策略。
_Avoid_: 优先级（单独使用时）、顺序

**Configuration facts**：
本仓库只记录发现配置所需的最小事实：位置、作用域、格式与优先级。文件内部结构、字段语义与发现机制以官方文档为准。
_Avoid_: 配置 schema、完整字段说明

**Description**：
某个 Agent、section 或 Location 的一句话说明，给人读，不承担机器语义。
_Avoid_: notes、备注

**Permission semantics**：
权限规则的决策与匹配写法。本仓库只记录权限配置的位置与格式，不记录语义。
_Avoid_: 权限元数据

## 溯源与分发

**Link**：
某个 section 的公开入口或依据，按 `official`、`docs`、`github`、`changelog` 等类型记录；多来源放 `other`。
_Avoid_: source、参考链接

**Last verified**：
某条元数据最近一次按官方资料核对通过的日期，格式 `YYYY-MM-DD`；不记录产品版本。
_Avoid_: 更新时间、版本

**Merged dataset**：
构建时把每个 Agent 文件按标识合并成的顶层对象，直接以 Agent 标识为键；除 `$schema` 外不套信封，也不写 `schema_version`；版本用 npm 包版本。
_Avoid_: 全量数据、索引

**By-vendor index**：
合并数据集之外的按厂商分组索引，把厂商标识映射到 Agent 标识列表。
_Avoid_: 厂商表、分组索引

**Deprecated archive**：
`deprecated/` 下已退出活跃数据集的记录；不参与构建、合并与发布，其标识永不复用。与 `status: "deprecated"` 不同：后者仍在活跃数据集中，只表示产品生命周期状态。
_Avoid_: 删除、下线

**Site**：
`site/` 私有工作空间子包构建的静态浏览站点，镜像 npm 包导出的数据、Schema 与图标；站点不是数据源。
_Avoid_: 文档站、前端

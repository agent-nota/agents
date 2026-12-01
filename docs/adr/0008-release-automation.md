---
status: accepted
---

# 使用 changesets/action v2 与 Trusted Publishing 发布

仓库需要可审计的版本与发布链路，并与兄弟仓库 `providers` 保持一致。发布采用 `changesets/action` v2 的 `select-mode`、`version`、`pack`、`publish` 四段式流程：推送到 `main` 后，存在待发布 changeset 时由 `version` 使用 `CHANGESETS_TOKEN` 打开 release PR；合并 release PR 后，下一次推送依次运行打包、发布与 Pages 部署。

发布使用 npm Trusted Publishing（OIDC），`publish` 作业只申请 `contents: write` 与 `id-token: write`，不依赖长期 `NPM_TOKEN`。`pack` 作业的条件显式跳过 `package-version == '0.0.0'`，因此 M1 阶段的推送到 `main` 不会发布占位版本。由于仓库是 pnpm 工作空间，Changesets 原生标签格式为 `@agent-nota/agents@<version>`；`pages.yml` 同时响应这一标签。

包版本与会话内 changeset 一起进入版本 PR：`CHANGELOG.md` 由 Changesets 生成，不允许手工维护。`@agent-nota/agents-site` 是私有工作区包，在 Changesets 配置中忽略，界面修复不会提升数据包版本。

首次发布 0.1.0 计划在 M2 完成后进行。在此之前合并 release PR 会提前发布；发布前还需完成 npm Trusted Publisher 配置，因为 Trusted Publishing 要求包或发布者已存在。

## 备选方案

- 手工打 `v*` 标签并运行 `npm publish --provenance`：需要在 Changesets 之外维护打标签、版本校验与发布脚本，且无法自动生成 release PR 与 changelog。
- 继续使用 `NPM_TOKEN`：长期 token 权限过大，轮换成本高，也失去 OIDC 的可审计性。
- 每次推送 `main` 即发布：无法表达待发布变更的语义版本，文档与界面改动也会触发数据包发布。
- 不跳过 `0.0.0`：M1 阶段的推送会发布占位版本，之后无法干净地定义首个正式版本。
- 只保留本地 `changeset publish`：与兄弟仓库的发布链路面不一致，Pages 联动也无处挂载。

## 影响

- `main` 上的待发布 changeset 会触发 release PR；M2 之前不合并该 PR 是发布纪律的一部分。
- 仓库需要配置 `CHANGESETS_TOKEN`（`contents: write` 与 `pull-requests: write`）以及 npm Trusted Publisher。
- `pages.yml` 需要在 `github-pages` 环境放行默认分支与 `@agent-nota/agents@*` 标签。
- 发布日志由 Changesets 维护，任何手工修改 `version` 或 `CHANGELOG.md` 的行为都应在评审中拒绝。

---
status: accepted
---

# 站点工作区、静态镜像与 Pages 发布

站点需要在不污染 `@agent-nota/agents` npm 包的前提下提供在线浏览与免安装的静态数据镜像。为此把站点实现为私有 pnpm 工作空间子包 `@agent-nota/agents-site`，在 `pnpm-workspace.yaml` 中同时声明根包 `.` 与 `site`，让站点通过工作空间依赖消费根包的合并数据、By-vendor 索引、单条记录、Schema 与图标。站点不维护第二份 Agent 数据，并在 `.changeset/config.json` 中忽略发包。

站点构建把包导出镜像到 `site/public`：`agents.json`、`by-vendor.json`、`agents/<id>.json`、`schema/{agent,agents,by-vendor}.schema.json` 与记录引用的 `icons/**`。单条记录与镜像保持相同的相对 `$schema` 指针，因此 HTTP 访问下无需改写即可自洽。生成路径写入 `.gitignore`，`site/public` 根目录只保留提交到仓库的品牌资产。

路由使用 React Router 的 `HashRouter`。GitHub Pages 是纯静态托管，无法为任意路径回退到入口文件；哈希路由让刷新与直链始终返回同一入口，并避免回退页与根目录镜像路径冲突。默认 base 为 `/agents/`，通过 `SITE_BASE` 覆盖；绑定自定义域名时使用 `SITE_BASE=/`。

国际化覆盖与兄弟仓库一致的 12 种语言（`en`、`zh-CN`、`zh-Hant`、`ja`、`ko`、`de`、`fr`、`it`、`es`、`pt`、`ru`、`ar`），阿拉伯语按 RTL 渲染，复用与兄弟仓库相同的 i18n 资源、偏好存储与首屏主题脚本架构。记录中的 `display_name`、`description` 与路径保持英文原值，只有界面文案与受控枚举标签翻译，维持单一事实来源。

发布侧使用官方 GitHub Actions Pages 机制，不维护 `gh-pages` 分支。`pages.yml` 支持三种触发：`release.yml` 在 npm 发布成功后通过 `workflow_call` 调用、`@agent-nota/agents@*` 标签推送、以及手动 `workflow_dispatch`。根 CI 与站点 CI 相互独立，站点 CI 按路径过滤，根 CI 不承担前端构建。

## 备选方案

- 站点与根包同包：前端依赖会进入根包依赖与发布物，违背包只含数据、Schema 与图标的契约。
- 使用 `BrowserRouter` 并在托管侧配置 404 回退：需要额外回退文件或路径规则，且回退页会与根目录静态镜像路径产生歧义。
- 维护 `gh-pages` 分支：需要长期保留构建产物分支并处理历史膨胀；官方 Pages artifact 部署无需持久分支。
- 每次推送默认分支即部署：无法表达镜像对应的数据包版本，界面修复也会覆盖已发布数据。

## 影响

- 根包不引入前端依赖，`files` 与发布物保持数据、Schema、图标与文档。
- `site/public` 的镜像布局成为面向外部消费者的公开契约，调整布局属于破坏性变更。
- Pages 发布要求仓库把 Pages 来源设为 GitHub Actions；首次部署前需完成该设置。
- 哈希路由的 URL 不利于搜索引擎收录；站点定位为浏览与接入辅助工具，接受该限制。
- 站点新增语言需要同步 `SUPPORTED_LANGUAGES`、`LANGUAGE_LABELS`、locale JSON 与 `site/index.html` 的首屏语言映射。

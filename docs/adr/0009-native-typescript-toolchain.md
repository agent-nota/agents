---
status: accepted
---

# 根仓库使用 Node 原生 TypeScript 与 node:test

根仓库的构建、链接检查与测试直接由 Node 24 的类型剥离运行，不引入 `tsx`、`ts-node` 或根级 Vitest。`scripts/build.ts` 通过 `node:util` 的 `parseArgs` 接受 `--check` 与 `--root`；`scripts/check-links.ts` 同样以 Node 运行；根测试使用 `node --test`，fixture 通过 `mkdtemp` 创建独立仓库根。

为了让类型剥离正确解析模块，所有相对导入显式带 `.ts` 后缀。`tsconfig.json` 启用 `allowImportingTsExtensions`、`erasableSyntaxOnly` 与 `noEmit`：前者允许 `.ts` 说明符，后者拒绝 Node 无法剥离的 enum、namespace 与参数属性，`noEmit` 让类型检查只做检查。Ajv 8 仍以 CommonJS 发布，因此通过 `createRequire` 加载，避免 ESM 默认导入的互操作差异。

站点是唯一保留 Vite 与 Vitest 的包：React 组件需要 Vite 的模块解析、JSX 与 CSS 处理，纯逻辑单测继续使用 Vitest。根 CI 运行 `pnpm exec tsc --noEmit`、`pnpm test` 与 `pnpm run build`；站点 CI 独立运行站点自己的 lint、format、typecheck、test 与 build。

## 备选方案

- 继续使用 `tsx`：多一个运行时依赖与 loader，且与 Node 原生能力重复。
- 根级继续使用 Vitest：需要 `vitest.config.ts`、esbuild 构建与额外依赖，测试运行时不再等于生产运行时。
- 用 `tsc` 先编译再运行：引入中间产物目录，构建脚本与测试都需要额外的编译步骤，开发反馈更慢。
- 使用 `ts-node`：与 Node 原生类型剥离重复，配置与 ESM 互操作更复杂。
- 在根导入中省略 `.ts` 后缀：Node 原生类型剥离不会做扩展名补全，运行时会直接失败。

## 影响

- 新增根脚本或测试时，相对导入必须写 `.ts`，且不能使用 enum、namespace 或参数属性。
- 根依赖减少为 Ajv、Changesets、oxlint/oxfmt、TypeScript 与 `yaml`；站点依赖独立安装。
- 类型检查与运行时使用同一份源码，避免编译产物与源文件漂移。
- 未来 Node 版本若改变类型剥离行为，需要重新评估该决策。

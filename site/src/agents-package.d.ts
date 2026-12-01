// 包入口指向构建产物 dist/index.js，默认导出 Merged dataset。
// 直接导入 JSON 会把枚举字段扩宽为 string，无法表达站点依赖的契约；
// 这里声明稳定形状，并与 catalog 中的领域类型保持单一来源。
declare module '@agent-nota/agents' {
  const agents: import('./lib/catalog').AgentDataset;
  export default agents;
}

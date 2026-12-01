import agents from '@agent-nota/agents';
import { normalizeAgents, type AgentDataset, type AgentDictionary } from '@/lib/catalog';

const dataset = agents as AgentDataset;

// 包入口的键就是规范 id；$schema 不是 Agent，字典与列表都必须显式跳过。
export const agentDictionary: AgentDictionary = Object.fromEntries(
  Object.entries(dataset).filter(([id, value]) => id !== '$schema' && typeof value === 'object' && value !== null)
) as AgentDictionary;

export const agentEntries = normalizeAgents(dataset);

import { describe, expect, it } from 'vitest';
import { AGENT_SCHEMA_PATH, buildEsmImportSnippet, buildStaticFetchSnippet, serializeAgentRecord } from './agent-code';
import type { AgentRecord } from './catalog';

const record: AgentRecord = {
  $schema: '../schema/agent.schema.json',
  id: 'claude-code',
  identity: {
    vendor: { id: 'anthropic', name: 'Anthropic' },
    display_name: 'Claude Code',
    status: 'active',
    surfaces: ['cli'],
    platforms: ['linux'],
    links: {
      official: 'https://claude.com/product/claude-code',
      docs: 'https://code.claude.com/docs/en/overview',
    },
    last_verified: '2026-12-01',
  },
  icon: { color: 'icons/claude-code/color.svg' },
};

describe('serializeAgentRecord', () => {
  it('puts the schema pointer first and keeps two-space indentation with a trailing newline', () => {
    const json = serializeAgentRecord(record);

    expect(json).toBe(`${JSON.stringify({ $schema: AGENT_SCHEMA_PATH, ...record }, null, 2)}\n`);
    expect(json.startsWith(`{\n  "$schema": "${AGENT_SCHEMA_PATH}"`)).toBe(true);
    expect(json.endsWith('}\n')).toBe(true);
  });

  it('does not mutate the input record', () => {
    const before = JSON.stringify(record);

    serializeAgentRecord(record);

    expect(JSON.stringify(record)).toBe(before);
  });
});

describe('integration snippets', () => {
  it('builds an ESM import for the per-agent JSON subpath', () => {
    expect(buildEsmImportSnippet('claude-code')).toBe(
      "import agent from '@agent-nota/agents/agents/claude-code.json' with { type: 'json' };"
    );
  });

  it('builds a static fetch snippet with the given URL', () => {
    expect(buildStaticFetchSnippet('https://example.com/agents/agents/claude-code.json')).toBe(
      [
        "const response = await fetch('https://example.com/agents/agents/claude-code.json');",
        'const agent = await response.json();',
      ].join('\n')
    );
  });
});

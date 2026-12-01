import { describe, expect, it } from 'vitest';
import {
  findAgent,
  listAgentPlatforms,
  listAgentSections,
  listAgentSurfaces,
  normalizeAgents,
  resolveAbsoluteMirrorUrl,
  resolveStaticMirrorUrl,
  type AgentRecord,
} from './catalog';

function makeAgent(id: string, overrides: Partial<AgentRecord> = {}): AgentRecord {
  return {
    id,
    identity: {
      vendor: { id: 'acme', name: 'Acme' },
      display_name: `Agent ${id}`,
      status: 'active',
      surfaces: ['cli', 'ide'],
      platforms: ['darwin', 'linux'],
      links: {
        official: `https://${id}.example.com`,
        docs: `https://${id}.example.com/docs`,
      },
      last_verified: '2026-12-01',
    },
    ...overrides,
  };
}

describe('normalizeAgents', () => {
  it('orders agents by id and skips the $schema key', () => {
    const entries = normalizeAgents({
      $schema: './schema/agents.schema.json',
      zeta: makeAgent('zeta'),
      alpha: makeAgent('alpha'),
      beta: makeAgent('beta'),
    });

    expect(entries.map((entry) => entry.id)).toEqual(['alpha', 'beta', 'zeta']);
    expect(entries.map((entry) => entry.record.identity.display_name)).toEqual([
      'Agent alpha',
      'Agent beta',
      'Agent zeta',
    ]);
  });

  it('returns an empty list for an empty dataset', () => {
    expect(normalizeAgents({})).toEqual([]);
  });

  it('does not mutate the input dataset', () => {
    const agents = {
      zeta: makeAgent('zeta'),
      alpha: makeAgent('alpha'),
    };

    normalizeAgents(agents);

    expect(Object.keys(agents)).toEqual(['zeta', 'alpha']);
  });
});

describe('findAgent', () => {
  const dataset = { $schema: './schema/agents.schema.json', 'claude-code': makeAgent('claude-code') };

  it('resolves a known id', () => {
    expect(findAgent(dataset, 'claude-code')?.id).toBe('claude-code');
  });

  it('rejects $schema, unknown ids, and inherited object keys', () => {
    expect(findAgent(dataset, '$schema')).toBeUndefined();
    expect(findAgent(dataset, 'missing')).toBeUndefined();
    expect(findAgent(dataset, 'constructor')).toBeUndefined();
    expect(findAgent(dataset, undefined)).toBeUndefined();
  });
});

describe('resolveStaticMirrorUrl', () => {
  it('resolves mirror paths under the default project base path', () => {
    expect(resolveStaticMirrorUrl('/agents/', 'agents.json')).toBe('/agents/agents.json');
    expect(resolveStaticMirrorUrl('/agents/', 'agents/claude-code.json')).toBe('/agents/agents/claude-code.json');
    expect(resolveStaticMirrorUrl('/agents/', 'schema/agent.schema.json')).toBe('/agents/schema/agent.schema.json');
    expect(resolveStaticMirrorUrl('/agents/', 'icons/claude-code/color.svg')).toBe(
      '/agents/icons/claude-code/color.svg'
    );
  });

  it('resolves mirror paths at the root base path', () => {
    expect(resolveStaticMirrorUrl('/', 'agents.json')).toBe('/agents.json');
    expect(resolveStaticMirrorUrl('/', 'schema/agent.schema.json')).toBe('/schema/agent.schema.json');
  });

  it('normalizes bases without a trailing slash and paths with a leading slash', () => {
    expect(resolveStaticMirrorUrl('/agents', '/agents.json')).toBe('/agents/agents.json');
    expect(resolveStaticMirrorUrl('agents/', 'agents.json')).toBe('/agents/agents.json');
  });
});

describe('resolveAbsoluteMirrorUrl', () => {
  it('joins the site origin with the mirror path under the project base', () => {
    expect(resolveAbsoluteMirrorUrl('https://example.com', '/agents/', 'icons/claude-code/color.svg')).toBe(
      'https://example.com/agents/icons/claude-code/color.svg'
    );
    expect(resolveAbsoluteMirrorUrl('http://localhost:5173', '/agents/', 'agents/claude-code.json')).toBe(
      'http://localhost:5173/agents/agents/claude-code.json'
    );
  });

  it('handles root bases and origins with a trailing slash', () => {
    expect(resolveAbsoluteMirrorUrl('https://example.com/', '/', 'agents.json')).toBe(
      'https://example.com/agents.json'
    );
  });

  it('keeps an absolute base URL instead of rebasing it onto the origin', () => {
    expect(
      resolveAbsoluteMirrorUrl('https://example.com', 'https://cdn.example.com/assets/', 'icons/demo/color.svg')
    ).toBe('https://cdn.example.com/assets/icons/demo/color.svg');
  });
});

describe('agent helper ordering', () => {
  const record = makeAgent('demo', {
    identity: {
      vendor: { id: 'acme', name: 'Acme' },
      display_name: 'Demo',
      status: 'active',
      surfaces: ['web', 'cli', 'desktop'],
      platforms: ['win32', 'darwin'],
      links: { official: 'https://example.com', docs: 'https://example.com/docs' },
      last_verified: '2026-12-01',
    },
    context: {
      links: { docs: 'https://example.com/context' },
      last_verified: '2026-12-01',
      locations: [
        {
          scope: 'user',
          kind: 'file',
          format: 'markdown',
          paths: { default: '~/.demo/AGENTS.md' },
          surfaces: ['cli'],
        },
      ],
    },
    skills: {
      links: { docs: 'https://example.com/skills' },
      last_verified: '2026-12-01',
      locations: [
        {
          scope: 'project',
          kind: 'directory',
          paths: { default: '.demo/skills' },
          surfaces: ['cli'],
        },
      ],
    },
  });

  it('lists surfaces and platforms in schema order', () => {
    expect(listAgentSurfaces(record.identity)).toEqual(['cli', 'desktop', 'web']);
    expect(listAgentPlatforms(record.identity)).toEqual(['darwin', 'win32']);
  });

  it('lists present sections in schema order', () => {
    expect(listAgentSections(record).map(({ name }) => name)).toEqual(['context', 'skills']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  agentPathEntries,
  countAgentLocations,
  listAgentLinks,
  listAgentPlatforms,
  listAgentSections,
  listAgentSurfaces,
  type AgentRecord,
  type AgentSection,
} from './catalog';

function makeSection(overrides: Partial<AgentSection> = {}): AgentSection {
  return {
    links: { docs: 'https://example.com/docs' },
    last_verified: '2026-12-01',
    locations: [
      {
        scope: 'project',
        kind: 'file',
        format: 'markdown',
        paths: { default: 'AGENTS.md' },
        surfaces: ['cli'],
      },
    ],
    ...overrides,
  };
}

function makeRecord(overrides: Partial<AgentRecord> = {}): AgentRecord {
  return {
    id: 'claude-code',
    identity: {
      vendor: { id: 'anthropic', name: 'Anthropic' },
      display_name: 'Claude Code',
      status: 'active',
      aliases: ['cc'],
      surfaces: ['web', 'cli', 'desktop'],
      platforms: ['win32', 'darwin', 'linux'],
      links: {
        official: 'https://claude.com/product/claude-code',
        docs: 'https://code.claude.com/docs/en/overview',
        github: 'https://github.com/anthropics/claude-code',
        changelog: 'https://code.claude.com/docs/en/changelog',
        other: [{ title: 'Pricing', url: 'https://claude.com/pricing' }],
      },
      last_verified: '2026-12-01',
    },
    ...overrides,
  };
}

describe('listAgentSections', () => {
  it('returns only present sections in schema order', () => {
    const record = makeRecord({
      configuration: makeSection(),
      context: makeSection(),
      skills: makeSection(),
    });

    expect(listAgentSections(record).map(({ name }) => name)).toEqual(['context', 'skills', 'configuration']);
  });

  it('returns an empty list when no optional section is present', () => {
    expect(listAgentSections(makeRecord())).toEqual([]);
  });
});

describe('countAgentLocations', () => {
  it('sums locations across every present section', () => {
    const record = makeRecord({
      context: makeSection({ locations: [makeSection().locations[0]!, makeSection().locations[0]!] }),
      mcp: makeSection({
        locations: [
          {
            scope: 'user',
            kind: 'file',
            format: 'json',
            paths: { default: '~/.mcp.json' },
            surfaces: ['cli'],
          },
        ],
      }),
    });

    expect(countAgentLocations(record)).toBe(3);
  });

  it('returns zero when no sections exist', () => {
    expect(countAgentLocations(makeRecord())).toBe(0);
  });
});

describe('listAgentLinks', () => {
  it('orders known link keys, then unknown keys, then other links', () => {
    const links = listAgentLinks({
      other: [{ title: 'Pricing', url: 'https://example.com/pricing' }],
      zeta: 'https://example.com/zeta',
      changelog: 'https://example.com/changelog',
      docs: 'https://example.com/docs',
      official: 'https://example.com',
      alpha: 'https://example.com/alpha',
    } as unknown as AgentSection['links']);

    expect(links.map((link) => link.key)).toEqual(['official', 'docs', 'changelog', 'alpha', 'zeta', 'other']);
    expect(links.at(-1)).toEqual({
      key: 'other',
      title: 'Pricing',
      url: 'https://example.com/pricing',
    });
  });

  it('skips blank direct and other links', () => {
    const links = listAgentLinks({
      official: '  https://example.com  ',
      docs: '   ',
      other: [{ title: 'Blank', url: '   ' }],
    });

    expect(links).toEqual([{ key: 'official', url: 'https://example.com' }]);
  });
});

describe('agentPathEntries', () => {
  it('returns default and every platform override, using undefined for missing overrides', () => {
    expect(
      agentPathEntries({
        scope: 'user',
        kind: 'file',
        format: 'markdown',
        paths: { default: '~/.claude/CLAUDE.md', win32: '%USERPROFILE%\\.claude\\CLAUDE.md' },
        surfaces: ['cli'],
      })
    ).toEqual([
      { key: 'default', value: '~/.claude/CLAUDE.md' },
      { key: 'darwin', value: undefined },
      { key: 'linux', value: undefined },
      { key: 'win32', value: '%USERPROFILE%\\.claude\\CLAUDE.md' },
    ]);
  });
});

describe('identity helper ordering', () => {
  it('lists surfaces and platforms in schema order', () => {
    const { identity } = makeRecord();

    expect(listAgentSurfaces(identity)).toEqual(['cli', 'desktop', 'web']);
    expect(listAgentPlatforms(identity)).toEqual(['darwin', 'linux', 'win32']);
  });
});

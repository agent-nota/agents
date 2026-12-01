import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  EMPTY_CATALOG_FILTERS,
  hasActiveCatalogFilters,
  parseCatalogFilters,
  prioritizePinnedAgents,
  selectQuickLinks,
  serializeCatalogFilters,
  type AgentDictionary,
  type AgentIdentity,
  type AgentRecord,
  type AgentSection,
  type CatalogFilters,
} from './catalog';

function makeAgent(id: string, identity: Partial<AgentIdentity> = {}, extra: Partial<AgentRecord> = {}): AgentRecord {
  return {
    id,
    identity: {
      vendor: { id: 'acme', name: 'Acme' },
      display_name: `Agent ${id}`,
      status: 'active',
      surfaces: ['cli'],
      platforms: ['linux'],
      links: {
        official: `https://${id}.example.com`,
        docs: `https://${id}.example.com/docs`,
      },
      last_verified: '2026-12-01',
      ...identity,
    },
    ...extra,
  };
}

function makeSection(docs = 'https://example.com/docs'): AgentSection {
  return {
    links: { docs },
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
  };
}

function makeDictionary(...records: AgentRecord[]): AgentDictionary {
  return Object.fromEntries(records.map((record) => [record.id, record]));
}

function filters(overrides: Partial<CatalogFilters> = {}): CatalogFilters {
  return { ...EMPTY_CATALOG_FILTERS, ...overrides };
}

function catalogIds(agents: AgentDictionary, query: CatalogFilters): string[] {
  return buildCatalog(agents, query).entries.map((entry) => entry.id);
}

describe('buildCatalog keyword search', () => {
  const agents = makeDictionary(
    makeAgent('claude-code', {
      display_name: 'Claude Code',
      description: 'Anthropic coding agent.',
      aliases: ['cc'],
      vendor: { id: 'anthropic', name: 'Anthropic' },
    }),
    makeAgent('codex', {
      display_name: 'Codex',
      aliases: ['codex-cli'],
      vendor: { id: 'openai', name: 'OpenAI' },
    })
  );

  it('matches display name, id, vendor, and alias case-insensitively', () => {
    expect(catalogIds(agents, filters({ search: 'CLAUDE' }))).toEqual(['claude-code']);
    expect(catalogIds(agents, filters({ search: 'openai' }))).toEqual(['codex']);
    expect(catalogIds(agents, filters({ search: 'codex-cli' }))).toEqual(['codex']);
    expect(catalogIds(agents, filters({ search: 'cc' }))).toEqual(['claude-code']);
  });

  it('ignores description and configuration paths', () => {
    expect(catalogIds(agents, filters({ search: 'Anthropic coding' }))).toEqual([]);
    expect(catalogIds(agents, filters({ search: 'AGENTS.md' }))).toEqual([]);
  });

  it('returns every agent for a blank search, sorted by id', () => {
    const unsorted = makeDictionary(makeAgent('zeta'), makeAgent('alpha'), makeAgent('beta'));

    expect(catalogIds(unsorted, filters({ search: '   ' }))).toEqual(['alpha', 'beta', 'zeta']);
  });
});

describe('buildCatalog active-only catalog', () => {
  const agents = makeDictionary(
    makeAgent('alpha', { display_name: 'Alpha Search' }),
    makeAgent('beta'),
    makeAgent('gamma', { status: 'deprecated' }),
    makeAgent('delta', { status: 'discontinued' })
  );

  it('excludes deprecated and discontinued records from entries, counts, and facets', () => {
    const result = buildCatalog(agents, filters());

    expect(result.entries.map((entry) => entry.id)).toEqual(['alpha', 'beta']);
    expect(result.totalCount).toBe(2);
    expect(result.facets.vendors).toEqual([{ id: 'acme', name: 'Acme' }]);
  });
});

describe('buildCatalog multi-select filters', () => {
  const agents = makeDictionary(
    makeAgent('cli-only', { surfaces: ['cli'], platforms: ['linux'] }),
    makeAgent('ide-web', { surfaces: ['ide', 'web'], platforms: ['darwin', 'win32'] }),
    makeAgent('with-skills', { surfaces: ['cli'], platforms: ['linux'] }, { skills: makeSection() }),
    makeAgent('with-mcp', { surfaces: ['cli'], platforms: ['linux'] }, { mcp: makeSection() })
  );

  it('matches any selected surface or platform with OR semantics', () => {
    expect(catalogIds(agents, filters({ surfaces: ['ide', 'web'] }))).toEqual(['ide-web']);
    expect(catalogIds(agents, filters({ platforms: ['darwin', 'win32'] }))).toEqual(['ide-web']);
    expect(catalogIds(agents, filters({ surfaces: ['cli'], platforms: ['darwin'] }))).toEqual([]);
  });

  it('matches agents that contain any selected section', () => {
    expect(catalogIds(agents, filters({ sections: ['skills'] }))).toEqual(['with-skills']);
    expect(catalogIds(agents, filters({ sections: ['mcp', 'skills'] }))).toEqual(['with-mcp', 'with-skills']);
  });

  it('narrows entries with the multi-select filters applied', () => {
    const result = buildCatalog(agents, filters({ surfaces: ['cli'], sections: ['mcp'] }));

    expect(result.entries.map((entry) => entry.id)).toEqual(['with-mcp']);
  });
});

describe('buildCatalog vendor filter', () => {
  const agents = makeDictionary(
    makeAgent('alpha', { vendor: { id: 'anthropic', name: 'Anthropic' } }),
    makeAgent('beta', { vendor: { id: 'openai', name: 'OpenAI' } }),
    makeAgent('gamma', { vendor: { id: 'google', name: 'Google' } })
  );

  it('filters by vendor id case-insensitively', () => {
    expect(catalogIds(agents, filters({ vendor: 'OPENAI' }))).toEqual(['beta']);
  });

  it('exposes vendors sorted by name with unique ids', () => {
    expect(buildCatalog(agents, EMPTY_CATALOG_FILTERS).facets.vendors).toEqual([
      { id: 'anthropic', name: 'Anthropic' },
      { id: 'google', name: 'Google' },
      { id: 'openai', name: 'OpenAI' },
    ]);
  });

  it('falls a vendor missing from the dataset back to unselected', () => {
    const result = buildCatalog(agents, filters({ vendor: 'missing' }));

    expect(result.filters.vendor).toBe('');
    expect(result.entries.map((entry) => entry.id)).toEqual(['alpha', 'beta', 'gamma']);
  });
});

describe('buildCatalog pinned ordering', () => {
  const agents = makeDictionary(
    makeAgent('alpha', { vendor: { id: 'anthropic', name: 'Anthropic' }, surfaces: ['cli'] }),
    makeAgent('beta', { vendor: { id: 'openai', name: 'OpenAI' }, surfaces: ['ide'] }),
    makeAgent('gamma', { vendor: { id: 'anthropic', name: 'Anthropic' }, surfaces: ['cli', 'ide'] }),
    makeAgent('delta', { status: 'deprecated', vendor: { id: 'anthropic', name: 'Anthropic' } }),
    makeAgent('epsilon', { vendor: { id: 'google', name: 'Google' }, surfaces: ['cli'] })
  );

  it('orders pinned agents first in FIFO pin order and keeps unpinned agents sorted by id', () => {
    const result = buildCatalog(agents, EMPTY_CATALOG_FILTERS, ['gamma', 'beta']);

    expect(result.entries.map((entry) => entry.id)).toEqual(['gamma', 'beta', 'alpha', 'epsilon']);
  });

  it('ignores inactive, archived, duplicate, blank, and prototype-named pinned ids', () => {
    const result = buildCatalog(agents, EMPTY_CATALOG_FILTERS, [
      'delta',
      'archived_agent',
      '',
      'constructor',
      '__proto__',
      'epsilon',
      'alpha',
      'epsilon',
    ]);

    expect(result.entries.map((entry) => entry.id)).toEqual(['epsilon', 'alpha', 'beta', 'gamma']);
  });

  it('keeps active filters authoritative so excluded pinned agents do not bypass filtering or alter counts', () => {
    const result = buildCatalog(agents, filters({ vendor: 'anthropic', surfaces: ['cli'] }), [
      'beta',
      'gamma',
      'alpha',
    ]);

    expect(result.entries.map((entry) => entry.id)).toEqual(['gamma', 'alpha']);
    expect(result.totalCount).toBe(4);
  });

  it('returns a fresh array without mutating the input entries in prioritizePinnedAgents', () => {
    const original = buildCatalog(agents, EMPTY_CATALOG_FILTERS).entries;
    const reordered = prioritizePinnedAgents(original, ['epsilon']);

    expect(reordered.map((entry) => entry.id)).toEqual(['epsilon', 'alpha', 'beta', 'gamma']);
    expect(original.map((entry) => entry.id)).toEqual(['alpha', 'beta', 'epsilon', 'gamma']);
  });
});

describe('catalog facets', () => {
  const agents = makeDictionary(
    makeAgent(
      'demo',
      { surfaces: ['web', 'cli'], platforms: ['win32', 'darwin'] },
      { context: makeSection(), configuration: makeSection() }
    )
  );

  it('collects facets from all entries so options stay visible while filtering', () => {
    const result = buildCatalog(agents, filters({ search: 'no-match' }));

    expect(result.entries).toEqual([]);
    expect(result.facets.surfaces).toEqual(['cli', 'web']);
    expect(result.facets.platforms).toEqual(['darwin', 'win32']);
    expect(result.facets.sections).toEqual(['context', 'configuration']);
  });

  it('orders facets by the controlled schema order', () => {
    const result = buildCatalog(agents, EMPTY_CATALOG_FILTERS);

    expect(result.facets.surfaces).toEqual(['cli', 'web']);
    expect(result.facets.platforms).toEqual(['darwin', 'win32']);
    expect(result.facets.sections).toEqual(['context', 'configuration']);
  });
});

describe('catalog filter URL encoding', () => {
  it('round-trips a non-default filter state through the query string', () => {
    const state = filters({
      search: 'claude code',
      surfaces: ['cli', 'ide'],
      platforms: ['win32'],
      sections: ['context', 'mcp'],
      vendor: 'anthropic',
    });

    expect(parseCatalogFilters(serializeCatalogFilters(state))).toEqual(state);
  });

  it('omits default and whitespace-only values so the bare catalog URL stays clean', () => {
    expect(serializeCatalogFilters(EMPTY_CATALOG_FILTERS).toString()).toBe('');
    expect(serializeCatalogFilters(filters({ search: '   ' })).toString()).toBe('');
  });

  it('normalizes multi-select values when encoding', () => {
    const params = serializeCatalogFilters(
      filters({ surfaces: [' WEB ', 'cli', 'web'], platforms: ['WIN32'], sections: ['MCP'], vendor: 'Anthropic' })
    );

    expect(params.getAll('surface')).toEqual(['cli', 'web']);
    expect(params.getAll('platform')).toEqual(['win32']);
    expect(params.getAll('section')).toEqual(['mcp']);
    expect(params.get('vendor')).toBe('anthropic');
  });

  it('falls back to defaults for missing or invalid parameters', () => {
    expect(parseCatalogFilters(new URLSearchParams())).toEqual(EMPTY_CATALOG_FILTERS);
    expect(
      parseCatalogFilters(
        new URLSearchParams('status=bogus&surface=terminal&platform=freebsd&section=identity&vendor=&q=')
      )
    ).toEqual(EMPTY_CATALOG_FILTERS);
  });

  it('drops blank and duplicate selections while preserving controlled order', () => {
    const parsed = parseCatalogFilters(
      new URLSearchParams('surface=web&surface=&surface=cli&surface=web&platform=win32&platform=win32')
    );

    expect(parsed.surfaces).toEqual(['cli', 'web']);
    expect(parsed.platforms).toEqual(['win32']);
  });

  it('reports whether any filter deviates from the default', () => {
    expect(hasActiveCatalogFilters(EMPTY_CATALOG_FILTERS)).toBe(false);
    expect(hasActiveCatalogFilters(filters({ search: '   ' }))).toBe(false);
    expect(hasActiveCatalogFilters(filters({ search: 'x' }))).toBe(true);
    expect(hasActiveCatalogFilters(filters({ surfaces: ['cli'] }))).toBe(true);
    expect(hasActiveCatalogFilters(filters({ platforms: ['linux'] }))).toBe(true);
    expect(hasActiveCatalogFilters(filters({ sections: ['mcp'] }))).toBe(true);
    expect(hasActiveCatalogFilters(filters({ vendor: 'anthropic' }))).toBe(true);
  });
});

describe('selectQuickLinks', () => {
  it('keeps the documented priority and truncates to four links', () => {
    const links = {
      official: 'https://example.com',
      docs: 'https://example.com/docs',
      github: 'https://github.com/example',
      changelog: 'https://example.com/changelog',
      other: [],
    };

    expect(selectQuickLinks(links).map((link) => link.key)).toEqual(['official', 'docs', 'github', 'changelog']);
  });

  it('skips blank values and returns fewer links when records lack them', () => {
    expect(
      selectQuickLinks({
        official: '  https://example.com  ',
        docs: '   ',
      })
    ).toEqual([{ key: 'official', url: 'https://example.com' }]);
  });

  it('returns an empty list when no named link is usable', () => {
    expect(selectQuickLinks({})).toEqual([]);
  });
});

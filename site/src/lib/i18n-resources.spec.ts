import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KNOWN_FORMATS,
  KNOWN_KINDS,
  KNOWN_LINK_KEYS,
  KNOWN_PLATFORMS,
  KNOWN_SCOPES,
  KNOWN_SECTIONS,
  KNOWN_SURFACES,
} from './catalog';
import i18n from './i18n';
import { domainLabel, resources, type DomainLabelNamespace } from './i18n-resources';
import { SUPPORTED_LANGUAGES } from './preferences';

interface AgentSchemaShape {
  properties: {
    identity: {
      properties: {
        links: { properties: Record<string, unknown> };
      };
    };
    context: unknown;
    mcp: unknown;
    skills: unknown;
    configuration: unknown;
  };
  $defs: {
    surface: { enum: string[] };
    platform: { enum: string[] };
    scope: { enum: string[] };
    kind: { enum: string[] };
    format: { enum: string[] };
  };
}

// 已知枚举直接对照仓库 schema 校验，避免 catalog 中的副本与 schema 静默分叉。
const schema = JSON.parse(
  readFileSync(new URL('../../../schema/agent.schema.json', import.meta.url), 'utf8')
) as AgentSchemaShape;

const coverage: Array<{ namespace: DomainLabelNamespace; keys: readonly string[] }> = [
  { namespace: 'surface', keys: KNOWN_SURFACES },
  { namespace: 'platform', keys: KNOWN_PLATFORMS },
  { namespace: 'scope', keys: KNOWN_SCOPES },
  { namespace: 'kind', keys: KNOWN_KINDS },
  { namespace: 'format', keys: KNOWN_FORMATS },
  { namespace: 'link', keys: KNOWN_LINK_KEYS },
  { namespace: 'section', keys: KNOWN_SECTIONS },
];

describe('controlled domain labels', () => {
  it.each(coverage)('covers every known $namespace key in every supported language', ({ namespace, keys }) => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const key of keys) {
        const label = domainLabel(language, namespace, key);
        expect(label, `${language} ${namespace}.${key}`).not.toBe(key);
        expect(label.length).toBeGreaterThan(0);
      }
    }
  });

  it('localizes surface, scope, kind, section, and link labels per language', () => {
    expect(domainLabel('zh-CN', 'surface', 'desktop')).toBe('桌面');
    expect(domainLabel('en', 'surface', 'cli')).toBe('CLI');
    expect(domainLabel('zh-CN', 'scope', 'managed')).toBe('托管');
    expect(domainLabel('en', 'scope', 'project_local')).toBe('Project local');
    expect(domainLabel('zh-CN', 'kind', 'directory')).toBe('目录');
    expect(domainLabel('en', 'kind', 'file')).toBe('File');
    expect(domainLabel('zh-CN', 'section', 'mcp')).toBe('MCP');
    expect(domainLabel('en', 'section', 'configuration')).toBe('Configuration');
    expect(domainLabel('zh-CN', 'link', 'official')).toBe('官网');
    expect(domainLabel('en', 'link', 'official')).toBe('Official');
  });

  it('keeps format names identical across every supported language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const format of KNOWN_FORMATS) {
        expect(domainLabel(language, 'format', format), `${language} format.${format}`).toBe(
          domainLabel('en', 'format', format)
        );
      }
    }
  });

  it('shows unknown keys as-is so future schema additions degrade gracefully', () => {
    expect(domainLabel('zh-CN', 'kind', 'socket')).toBe('socket');
    expect(domainLabel('en', 'section', 'plugins')).toBe('plugins');
  });

  it('falls back for keys that collide with Object prototype members', () => {
    expect(domainLabel('en', 'kind', 'constructor')).toBe('constructor');
    expect(domainLabel('zh-CN', 'section', 'toString')).toBe('toString');
  });
});

describe('schema alignment', () => {
  it('keeps the known controlled keys in sync with the agent schema', () => {
    const { identity } = schema.properties;
    const identityProperties = identity.properties;
    const sectionKeys = ['context', 'mcp', 'skills', 'configuration'].filter((key) => key in schema.properties);

    expect([...KNOWN_SURFACES].sort()).toEqual([...schema.$defs.surface.enum].sort());
    expect([...KNOWN_PLATFORMS].sort()).toEqual([...schema.$defs.platform.enum].sort());
    expect([...KNOWN_SCOPES].sort()).toEqual([...schema.$defs.scope.enum].sort());
    expect([...KNOWN_KINDS].sort()).toEqual([...schema.$defs.kind.enum].sort());
    expect([...KNOWN_FORMATS].sort()).toEqual([...schema.$defs.format.enum].sort());
    expect([...KNOWN_LINK_KEYS].sort()).toEqual(
      Object.keys(identityProperties.links.properties)
        .filter((key) => key !== 'other')
        .sort()
    );
    expect([...KNOWN_SECTIONS].sort()).toEqual(sectionKeys.sort());
  });
});

describe('ui resources', () => {
  const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
  const PLURAL_BASE_KEYS = ['home.activeAgents', 'card.locations'] as const;

  const flatten = (value: object, prefix = ''): Array<[string, string]> =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'string' ? [[`${prefix}${key}`, child]] : flatten(child as object, `${prefix}${key}.`)
    );

  const baseKey = (key: string): string => key.replace(PLURAL_SUFFIX, '');
  const placeholders = (text: string): string[] => [...text.matchAll(/\{\{[^}]+\}\}/g)].map(([token]) => token).sort();

  it('defines the same logical UI keys, required CLDR plural forms, and placeholders in every supported language', () => {
    const englishEntries = flatten(resources.en.translation);
    const englishBaseKeys = [...new Set(englishEntries.map(([key]) => baseKey(key)))].sort();
    const englishPlaceholders = new Map(englishEntries.map(([key, value]) => [baseKey(key), placeholders(value)]));

    for (const language of SUPPORTED_LANGUAGES) {
      const entries = flatten(resources[language].translation);
      const entryMap = new Map(entries);
      const languageBaseKeys = [...new Set(entries.map(([key]) => baseKey(key)))].sort();

      expect(languageBaseKeys, language).toEqual(englishBaseKeys);

      const requiredCategories = new Set([
        ...new Intl.PluralRules(language).resolvedOptions().pluralCategories,
        'other',
      ]);
      for (const prefix of PLURAL_BASE_KEYS) {
        for (const category of requiredCategories) {
          expect(entryMap.has(`${prefix}_${category}`), `${language} ${prefix}_${category}`).toBe(true);
        }
      }

      for (const [key, value] of entries) {
        expect(value.trim().length, `${language} ${key}`).toBeGreaterThan(0);
        expect(placeholders(value), `${language} ${key}`).toEqual(englishPlaceholders.get(baseKey(key)));
      }
    }
  });

  it('resolves translations and CLDR plural forms via i18next for every supported language', async () => {
    const sampleCounts = [0, 1, 2, 3, 5, 11, 21, 100];

    for (const language of SUPPORTED_LANGUAGES) {
      await i18n.changeLanguage(language);
      expect(i18n.t('home.title'), language).toBe(resources[language].translation.home.title);

      for (const count of sampleCounts) {
        expect(i18n.t('card.locations', { count }), `${language} count=${count}`).toContain(String(count));
      }
    }

    await i18n.changeLanguage('ru');
    expect(i18n.t('card.locations', { count: 1 })).toBe('1 расположение');
    expect(i18n.t('card.locations', { count: 2 })).toBe('2 расположения');
    expect(i18n.t('card.locations', { count: 5 })).toBe('5 расположений');
    expect(i18n.t('card.locations', { count: 21 })).toBe('21 расположение');

    await i18n.changeLanguage('ar');
    expect(i18n.t('card.locations', { count: 0 })).toBe('0 موقع');
    expect(i18n.t('card.locations', { count: 1 })).toBe('1 موقع');
    expect(i18n.t('card.locations', { count: 2 })).toBe('موقعان (2)');
    expect(i18n.t('card.locations', { count: 3 })).toBe('3 مواقع');
    expect(i18n.t('card.locations', { count: 11 })).toBe('11 موقعًا');
    expect(i18n.t('card.locations', { count: 100 })).toBe('100 موقع');
  });

  it('keeps the inline language map, storage keys, and RTL rule in site/index.html aligned with preferences', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

    for (const language of SUPPORTED_LANGUAGES) {
      expect(html, language).toContain(`'${language}'`);
    }
    expect(html).toContain("'rtl'");
    expect(html).toContain('agent-nota-agents:theme');
    expect(html).toContain('agent-nota-agents:language');
  });
});

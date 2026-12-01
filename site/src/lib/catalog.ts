export const AGENT_STATUSES = ['active', 'deprecated', 'discontinued'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const KNOWN_SURFACES = ['cli', 'ide', 'desktop', 'web'] as const;
export type Surface = (typeof KNOWN_SURFACES)[number];

export const KNOWN_PLATFORMS = ['darwin', 'linux', 'win32'] as const;
export type Platform = (typeof KNOWN_PLATFORMS)[number];

export const KNOWN_SCOPES = ['managed', 'user', 'project', 'project_local'] as const;
export type Scope = (typeof KNOWN_SCOPES)[number];

export const KNOWN_KINDS = ['file', 'directory'] as const;
export type LocationKind = (typeof KNOWN_KINDS)[number];

export const KNOWN_FORMATS = ['json', 'jsonc', 'toml', 'yaml', 'markdown', 'text', 'other'] as const;
export type LocationFormat = (typeof KNOWN_FORMATS)[number];

export const KNOWN_SECTIONS = ['context', 'mcp', 'skills', 'configuration'] as const;
export type SectionName = (typeof KNOWN_SECTIONS)[number];

export const KNOWN_LINK_KEYS = ['official', 'docs', 'github', 'changelog'] as const;
export type AgentLinkKey = (typeof KNOWN_LINK_KEYS)[number];

export interface AgentIcon {
  color?: string;
  light?: string;
  dark?: string;
}

export interface OtherLink {
  title: string;
  url: string;
}

export interface SectionLinks {
  official?: string;
  docs: string;
  github?: string;
  changelog?: string;
  other?: OtherLink[];
}

export interface IdentityLinks extends SectionLinks {
  official: string;
}

export interface LocationPaths {
  default: string;
  darwin?: string;
  linux?: string;
  win32?: string;
}

export interface AgentLocation {
  scope: Scope;
  kind: LocationKind;
  format?: LocationFormat;
  paths: LocationPaths;
  surfaces: Surface[];
  description?: string;
}

export interface AgentSection {
  precedence?: Scope[];
  links: SectionLinks;
  last_verified: string;
  description?: string;
  locations: AgentLocation[];
}

export interface AgentIdentity {
  vendor: {
    id: string;
    name: string;
  };
  display_name: string;
  description?: string;
  status: AgentStatus;
  aliases?: string[];
  surfaces: Surface[];
  platforms: Platform[];
  links: IdentityLinks;
  last_verified: string;
}

// 记录类型只描述站点实际访问的字段；Schema 扩展时未知字段可以平滑透传。
export interface AgentRecord {
  $schema?: string;
  id: string;
  identity: AgentIdentity;
  icon?: AgentIcon;
  context?: AgentSection;
  mcp?: AgentSection;
  skills?: AgentSection;
  configuration?: AgentSection;
}

export interface AgentDataset {
  $schema?: string;
  [id: string]: AgentRecord | string | undefined;
}

export type AgentDictionary = Record<string, AgentRecord>;

export interface AgentEntry {
  id: string;
  record: AgentRecord;
}

// 包入口的键就是规范 id；$schema 不是 Agent，必须显式跳过。
export function normalizeAgents(dataset: AgentDataset): AgentEntry[] {
  return Object.entries(dataset)
    .filter((entry): entry is [string, AgentRecord] => {
      const [id, value] = entry;
      return id !== '$schema' && typeof value === 'object' && value !== null;
    })
    .map(([id, record]) => ({ id, record }))
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

export function findAgent(dataset: AgentDataset, id: string | undefined): AgentEntry | undefined {
  if (id === undefined || id === '$schema' || !Object.hasOwn(dataset, id)) {
    return undefined;
  }

  const record = dataset[id];
  if (typeof record !== 'object' || record === null) {
    return undefined;
  }

  // 站点只展示活跃产品；归档状态仍保留在数据与 npm 包里，供下游消费。
  if (record.identity.status !== 'active') {
    return undefined;
  }

  return { id, record };
}

export interface CatalogFilters {
  search: string;
  surfaces: string[];
  platforms: string[];
  sections: string[];
  vendor: string;
}

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  search: '',
  surfaces: [],
  platforms: [],
  sections: [],
  vendor: '',
};

export interface VendorFacet {
  id: string;
  name: string;
}

export interface CatalogFacets {
  vendors: VendorFacet[];
  surfaces: string[];
  platforms: string[];
  sections: string[];
}

export interface CatalogResult {
  // 数据校验后的有效条件；URL 中不存在于数据集的取值会被回退，供界面直接使用。
  filters: CatalogFilters;
  entries: AgentEntry[];
  totalCount: number;
  facets: CatalogFacets;
}

function normalizeKnownSelections(values: readonly string[], knownKeys: readonly string[]): string[] {
  const selected = new Set<string>();
  for (const raw of values) {
    const value = raw.trim().toLowerCase();
    if (knownKeys.includes(value)) {
      selected.add(value);
    }
  }

  return knownKeys.filter((key) => selected.has(key));
}

function normalizeVendor(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? '';
}

function matchesSearch(entry: AgentEntry, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (needle === '') {
    return true;
  }

  const { identity } = entry.record;
  return [identity.display_name, entry.id, identity.vendor.name, ...(identity.aliases ?? [])].some((value) =>
    value.toLowerCase().includes(needle)
  );
}

// 多选条件都是 OR：命中任一选中值即保留；未选择时不过滤。
function matchesSelections(selected: readonly string[], present: readonly string[]): boolean {
  return selected.length === 0 || selected.some((value) => present.includes(value));
}

function matchesVendor(entry: AgentEntry, vendor: string): boolean {
  return vendor === '' || entry.record.identity.vendor.id === vendor;
}

function matchesSections(entry: AgentEntry, sections: readonly string[]): boolean {
  return sections.length === 0 || sections.some((section) => entry.record[section as SectionName] !== undefined);
}

// 筛选面覆盖全部活跃记录，不随当前条件收窄，避免输入过程中选项消失。
function collectFacets(entries: readonly AgentEntry[]): CatalogFacets {
  const vendors = new Map<string, string>();
  const surfaces = new Set<string>();
  const platforms = new Set<string>();
  const sections = new Set<string>();

  for (const entry of entries) {
    const { identity } = entry.record;
    vendors.set(identity.vendor.id, identity.vendor.name);
    for (const surface of identity.surfaces) {
      surfaces.add(surface);
    }
    for (const platform of identity.platforms) {
      platforms.add(platform);
    }
    for (const section of KNOWN_SECTIONS) {
      if (entry.record[section] !== undefined) {
        sections.add(section);
      }
    }
  }

  return {
    vendors: [...vendors.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)),
    surfaces: KNOWN_SURFACES.filter((surface) => surfaces.has(surface)),
    platforms: KNOWN_PLATFORMS.filter((platform) => platforms.has(platform)),
    sections: KNOWN_SECTIONS.filter((section) => sections.has(section)),
  };
}

// 已置顶项排在前面并保持置顶的先后顺序；未置顶项维持原有顺序。
// 不在当前结果集中的置顶标识（含非活跃记录或被筛选排除的记录）会被自然忽略。
export function prioritizePinnedAgents(entries: readonly AgentEntry[], pinnedIds: readonly string[]): AgentEntry[] {
  if (entries.length <= 1 || pinnedIds.length === 0) {
    return [...entries];
  }

  const pinRank = new Map<string, number>();
  for (const rawId of pinnedIds) {
    const id = rawId.trim();
    if (id !== '' && !pinRank.has(id)) {
      pinRank.set(id, pinRank.size);
    }
  }

  if (pinRank.size === 0) {
    return [...entries];
  }

  const pinned: AgentEntry[] = [];
  const rest: AgentEntry[] = [];

  for (const entry of entries) {
    if (pinRank.has(entry.id)) {
      pinned.push(entry);
    } else {
      rest.push(entry);
    }
  }

  if (pinned.length === 0) {
    return rest;
  }

  pinned.sort((left, right) => (pinRank.get(left.id) ?? 0) - (pinRank.get(right.id) ?? 0));
  return [...pinned, ...rest];
}

// 置顶仅作用于筛选后的最终结果顺序，不绕过任何筛选条件，也不改变总数与筛选面。
export function buildCatalog(
  agents: AgentDictionary,
  filters: CatalogFilters,
  pinnedIds: readonly string[] = []
): CatalogResult {
  // 站点只展示活跃产品；非活跃记录仍存在于数据与 npm 包中。
  const allEntries = normalizeAgents(agents).filter((entry) => entry.record.identity.status === 'active');
  const facets = collectFacets(allEntries);

  // 形状合法但数据集里不存在的厂商（如过期分享链接）回退为全部厂商。
  const requestedVendor = normalizeVendor(filters.vendor);
  const selectedVendor = facets.vendors.some((vendor) => vendor.id === requestedVendor) ? requestedVendor : '';

  const effectiveFilters: CatalogFilters = {
    search: filters.search,
    surfaces: normalizeKnownSelections(filters.surfaces, KNOWN_SURFACES),
    platforms: normalizeKnownSelections(filters.platforms, KNOWN_PLATFORMS),
    sections: normalizeKnownSelections(filters.sections, KNOWN_SECTIONS),
    vendor: selectedVendor,
  };

  const filteredEntries = allEntries.filter(
    (entry) =>
      matchesSearch(entry, effectiveFilters.search) &&
      matchesSelections(effectiveFilters.surfaces, entry.record.identity.surfaces) &&
      matchesSelections(effectiveFilters.platforms, entry.record.identity.platforms) &&
      matchesSections(entry, effectiveFilters.sections) &&
      matchesVendor(entry, effectiveFilters.vendor)
  );

  const entries = prioritizePinnedAgents(filteredEntries, pinnedIds);

  return { filters: effectiveFilters, entries, totalCount: allEntries.length, facets };
}

export const CATALOG_QUERY_PARAMS = {
  search: 'q',
  surface: 'surface',
  platform: 'platform',
  section: 'section',
  vendor: 'vendor',
} as const;

// 搜索词保持原样：受控输入直接回写 URL，若在解析时 trim，用户将无法输入词间空格。
export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  return {
    search: params.get(CATALOG_QUERY_PARAMS.search) ?? '',
    surfaces: normalizeKnownSelections(params.getAll(CATALOG_QUERY_PARAMS.surface), KNOWN_SURFACES),
    platforms: normalizeKnownSelections(params.getAll(CATALOG_QUERY_PARAMS.platform), KNOWN_PLATFORMS),
    sections: normalizeKnownSelections(params.getAll(CATALOG_QUERY_PARAMS.section), KNOWN_SECTIONS),
    vendor: normalizeVendor(params.get(CATALOG_QUERY_PARAMS.vendor)),
  };
}

function normalizeCatalogFilters(filters: CatalogFilters): CatalogFilters {
  return {
    search: filters.search.trim() === '' ? '' : filters.search,
    surfaces: normalizeKnownSelections(filters.surfaces, KNOWN_SURFACES),
    platforms: normalizeKnownSelections(filters.platforms, KNOWN_PLATFORMS),
    sections: normalizeKnownSelections(filters.sections, KNOWN_SECTIONS),
    vendor: normalizeVendor(filters.vendor),
  };
}

// 默认值不写入 URL，分享链接只保留真正生效的条件；多选条件用重复参数承载。
export function serializeCatalogFilters(filters: CatalogFilters): URLSearchParams {
  const normalized = normalizeCatalogFilters(filters);
  const params = new URLSearchParams();

  if (normalized.search !== '') {
    params.set(CATALOG_QUERY_PARAMS.search, normalized.search);
  }

  for (const surface of normalized.surfaces) {
    params.append(CATALOG_QUERY_PARAMS.surface, surface);
  }

  for (const platform of normalized.platforms) {
    params.append(CATALOG_QUERY_PARAMS.platform, platform);
  }

  for (const section of normalized.sections) {
    params.append(CATALOG_QUERY_PARAMS.section, section);
  }

  if (normalized.vendor !== '') {
    params.set(CATALOG_QUERY_PARAMS.vendor, normalized.vendor);
  }

  return params;
}

export function hasActiveCatalogFilters(filters: CatalogFilters): boolean {
  return serializeCatalogFilters(filters).toString() !== '';
}

export function countAgentLocations(record: AgentRecord): number {
  return listAgentSections(record).reduce((sum, { section }) => sum + section.locations.length, 0);
}

export interface AgentSectionEntry {
  name: SectionName;
  section: AgentSection;
}

// 详情页按 Schema 顺序展示已存在的 Section。
export function listAgentSections(record: AgentRecord): AgentSectionEntry[] {
  const entries: AgentSectionEntry[] = [];
  for (const name of KNOWN_SECTIONS) {
    const section = record[name];
    if (section !== undefined) {
      entries.push({ name, section });
    }
  }
  return entries;
}

export function listAgentSurfaces(identity: AgentIdentity): string[] {
  const present = new Set<string>(identity.surfaces);
  return KNOWN_SURFACES.filter((surface) => present.has(surface));
}

export function listAgentPlatforms(identity: AgentIdentity): string[] {
  const present = new Set<string>(identity.platforms);
  return KNOWN_PLATFORMS.filter((platform) => present.has(platform));
}

export const PATH_KEYS = ['default', 'darwin', 'linux', 'win32'] as const;
export type PathKey = (typeof PATH_KEYS)[number];

export interface PathEntry {
  key: PathKey;
  value: string | undefined;
}

export function agentPathEntries(location: AgentLocation): PathEntry[] {
  return PATH_KEYS.map((key) => ({ key, value: location.paths[key] }));
}

export interface AgentLink {
  key: string;
  title?: string;
  url: string;
}

// 外链顺序先按受控键，再按未知键字典序；空白地址不展示。
export function listAgentLinks(links: SectionLinks): AgentLink[] {
  const result: AgentLink[] = [];
  const source = links as unknown as Record<string, unknown>;

  for (const key of KNOWN_LINK_KEYS) {
    const url = source[key];
    if (typeof url === 'string' && url.trim() !== '') {
      result.push({ key, url: url.trim() });
    }
  }

  const knownSet = new Set<string>(KNOWN_LINK_KEYS);
  const unknownKeys = Object.keys(source)
    .filter((key) => key !== 'other' && !knownSet.has(key))
    .sort();
  for (const key of unknownKeys) {
    const url = source[key];
    if (typeof url === 'string' && url.trim() !== '') {
      result.push({ key, url: url.trim() });
    }
  }

  for (const entry of links.other ?? []) {
    if (typeof entry.url === 'string' && entry.url.trim() !== '') {
      result.push({ key: 'other', title: entry.title, url: entry.url.trim() });
    }
  }

  return result;
}

const QUICK_LINK_PRIORITY = ['official', 'docs', 'github', 'changelog'] as const;
export const MAX_CARD_QUICK_LINKS = 4;

function usableLink(links: Partial<SectionLinks>, key: AgentLinkKey): string | undefined {
  const url = links[key]?.trim();
  return url === undefined || url === '' ? undefined : url;
}

export function selectQuickLinks(links: Partial<SectionLinks>): AgentLink[] {
  const selected: AgentLink[] = [];

  for (const key of QUICK_LINK_PRIORITY) {
    const url = usableLink(links, key);
    if (url !== undefined) {
      selected.push({ key, url });
    }

    if (selected.length === MAX_CARD_QUICK_LINKS) {
      break;
    }
  }

  return selected;
}

// Vite 的 BASE_URL 与记录里的图标相对路径格式不同，统一补全两侧斜杠后再拼接。
export function normalizeBasePath(base: string): string {
  const trimmed = base.trim();
  if (trimmed === '') {
    return '/';
  }

  const isAbsoluteUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const withLeadingSlash = trimmed.startsWith('/') || isAbsoluteUrl ? trimmed : `/${trimmed}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

export function resolveStaticMirrorUrl(base: string, relativePath: string): string {
  const normalizedBase = normalizeBasePath(base);
  const normalizedPath = relativePath.replace(/^\/+/, '').replace(/\/+$/, '');

  return normalizedPath === '' ? normalizedBase : `${normalizedBase}${normalizedPath}`;
}

// 复制给外部工具的地址需要在任何页面直接可用；用站点 origin 补全镜像路径。
export function resolveAbsoluteMirrorUrl(origin: string, base: string, relativePath: string): string {
  return new URL(resolveStaticMirrorUrl(base, relativePath), origin).href;
}

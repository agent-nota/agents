import {
  type AgentRecord,
  compareAscii,
  CONFIG_SECTION_NAMES,
  type PipelineError,
  runPipeline,
  type SectionLinks,
  type SectionName,
} from './pipeline.ts';

export type { SectionName };

export interface LinkReference {
  agentId: string;
  section: SectionName;
  field: string;
  title?: string;
}

export interface LinkCheckResponse {
  ok: boolean;
  status: number;
  body?: { cancel?: () => Promise<unknown> | unknown } | null;
}

export type LinkCheckFetch = (input: string, init?: RequestInit) => Promise<LinkCheckResponse>;

export interface LinkCheckEntry {
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
  references: LinkReference[];
}

export interface LinkCheckOptions {
  rootDir?: string;
  sourceDir?: string;
  fetch?: LinkCheckFetch;
  timeoutMs?: number;
  concurrency?: number;
}

export interface LinkCheckResult {
  ok: boolean;
  pipelineErrors: PipelineError[];
  results: LinkCheckEntry[];
  checkedCount: number;
  failedCount: number;
}

const DIRECT_LINK_FIELDS = ['official', 'docs', 'github', 'changelog'] as const;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_CONCURRENCY = 5;
const USER_AGENT = 'agent-nota-agents-link-check';

function collectSectionLinks(
  urlMap: Map<string, LinkReference[]>,
  agentId: string,
  section: SectionName,
  links: SectionLinks
): void {
  const add = (url: string, reference: LinkReference) => {
    const refs = urlMap.get(url) ?? [];
    refs.push(reference);
    urlMap.set(url, refs);
  };

  for (const field of DIRECT_LINK_FIELDS) {
    const url = links[field];
    if (url !== undefined) {
      add(url, { agentId, section, field });
    }
  }

  for (const [index, entry] of (links.other ?? []).entries()) {
    add(entry.url, {
      agentId,
      section,
      field: `other[${index}]`,
      title: entry.title,
    });
  }
}

function collectAgentLinks(records: AgentRecord[]): Array<{
  url: string;
  references: LinkReference[];
}> {
  const urlMap = new Map<string, LinkReference[]>();

  for (const record of records.toSorted((a, b) => compareAscii(a.id, b.id))) {
    collectSectionLinks(urlMap, record.id, 'identity', record.identity.links);
    for (const sectionName of CONFIG_SECTION_NAMES) {
      const section = record[sectionName];
      if (section) {
        collectSectionLinks(urlMap, record.id, sectionName, section.links);
      }
    }
  }

  return [...urlMap.entries()]
    .toSorted(([urlA], [urlB]) => compareAscii(urlA, urlB))
    .map(([url, references]) => ({ url, references }));
}

async function cancelBody(response: LinkCheckResponse): Promise<void> {
  try {
    await response.body?.cancel?.();
  } catch {
    // Ignore body cancellation errors after status inspection.
  }
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

function formatProbeError(error: unknown, timeoutMs: number): string {
  if (isTimeoutError(error)) {
    return `Request timed out after ${timeoutMs}ms`;
  }
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
    return `${error.message}${cause}`;
  }
  return String(error);
}

async function sendProbe(
  url: string,
  method: 'HEAD' | 'GET',
  fetchFn: LinkCheckFetch,
  timeoutMs: number
): Promise<{ ok: boolean; status: number }> {
  const response = await fetchFn(url, {
    method,
    redirect: 'follow',
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  await cancelBody(response);
  return { ok: response.ok, status: response.status };
}

async function probeUrl(
  url: string,
  references: LinkReference[],
  fetchFn: LinkCheckFetch,
  timeoutMs: number
): Promise<LinkCheckEntry> {
  try {
    const head = await sendProbe(url, 'HEAD', fetchFn, timeoutMs);
    if (head.ok) {
      return {
        url,
        ok: true,
        status: head.status,
        references,
      };
    }
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        url,
        ok: false,
        error: formatProbeError(error, timeoutMs),
        references,
      };
    }
  }

  try {
    const get = await sendProbe(url, 'GET', fetchFn, timeoutMs);
    return {
      url,
      ok: get.ok,
      status: get.status,
      references,
    };
  } catch (error) {
    return {
      url,
      ok: false,
      error: formatProbeError(error, timeoutMs),
      references,
    };
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }

  const results = Array.from<R>({ length: items.length });
  const limit = Math.max(1, Math.min(Math.floor(concurrency), items.length));
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const item = items[currentIndex];
      if (item !== undefined) {
        results[currentIndex] = await worker(item);
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

export async function checkLinks(options: LinkCheckOptions): Promise<LinkCheckResult> {
  const pipelineResult = await runPipeline({
    rootDir: options.rootDir,
    sourceDir: options.sourceDir,
    write: false,
  });
  if (!pipelineResult.ok || !pipelineResult.artifacts) {
    return {
      ok: false,
      pipelineErrors: pipelineResult.errors,
      results: [],
      checkedCount: 0,
      failedCount: 0,
    };
  }

  const fetchFn: LinkCheckFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const targets = collectAgentLinks(Object.values(pipelineResult.artifacts.perAgent));

  const results = await mapWithConcurrency(targets, concurrency, ({ url, references }) =>
    probeUrl(url, references, fetchFn, timeoutMs)
  );
  const failedCount = results.filter((entry) => !entry.ok).length;

  return {
    ok: failedCount === 0,
    pipelineErrors: [],
    results,
    checkedCount: results.length,
    failedCount,
  };
}

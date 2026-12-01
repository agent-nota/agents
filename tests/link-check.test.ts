import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { checkLinks, type LinkCheckFetch } from '../scripts/lib/link-check.ts';
import {
  REPO_ROOT,
  assertHasError,
  cleanupTempDirs,
  makeFixtureRoot,
  writeAgent,
  type FixtureRoot,
} from './helpers.ts';

afterEach(cleanupTempDirs);

function makeAgent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    $schema: '../schema/agent.schema.json',
    id: 'claude-code',
    identity: {
      vendor: {
        id: 'anthropic',
        name: 'Anthropic',
      },
      display_name: 'Claude Code',
      status: 'active',
      aliases: [],
      surfaces: ['cli'],
      platforms: ['darwin', 'linux'],
      links: {
        official: 'https://claude.com/product/claude-code',
        docs: 'https://code.claude.com/docs/en/overview',
        github: 'https://github.com/anthropics/claude-code',
        changelog: 'https://code.claude.com/docs/en/changelog',
        other: [
          {
            title: 'Pricing',
            url: 'https://claude.com/pricing',
          },
        ],
      },
      last_verified: '2026-11-25',
    },
    ...overrides,
  };
}

async function writeAgentWithLinks(links: Record<string, unknown>): Promise<FixtureRoot> {
  const fixture = await makeFixtureRoot();
  const baseAgent = makeAgent();
  const agent = makeAgent({
    identity: {
      ...(baseAgent.identity as Record<string, unknown>),
      links,
    },
  });
  await writeAgent(fixture, agent);
  return fixture;
}

describe('checkLinks', () => {
  it('extracts and deduplicates Links across identity and configuration Sections', async () => {
    const fixture = await makeFixtureRoot();
    const agent = makeAgent({
      context: {
        links: {
          docs: 'https://code.claude.com/docs/en/memory',
          other: [
            {
              title: 'Shared overview',
              url: 'https://code.claude.com/docs/en/overview',
            },
          ],
        },
        last_verified: '2026-11-25',
        locations: [
          {
            scope: 'project',
            kind: 'file',
            format: 'markdown',
            paths: { default: 'CLAUDE.md' },
            surfaces: ['cli'],
          },
        ],
      },
      mcp: {
        links: {
          official: 'https://modelcontextprotocol.io',
          docs: 'https://code.claude.com/docs/en/mcp',
        },
        last_verified: '2026-11-25',
        locations: [
          {
            scope: 'project',
            kind: 'file',
            format: 'json',
            paths: { default: '.mcp.json' },
            surfaces: ['cli'],
          },
        ],
      },
    });

    await writeAgent(fixture, agent);

    const requestedUrls: Array<{ url: string; method: string | undefined }> = [];
    const fakeFetch: LinkCheckFetch = async (url, init) => {
      requestedUrls.push({ url, method: init?.method });
      return { ok: true, status: 200 };
    };

    const result = await checkLinks({ rootDir: fixture.rootDir, fetch: fakeFetch });

    assert.equal(result.ok, true);
    assert.deepEqual(result.pipelineErrors, []);
    assert.equal(result.checkedCount, 8);
    assert.equal(result.failedCount, 0);
    assert.equal(requestedUrls.length, 8);
    assert.equal(
      requestedUrls.every((req) => req.method === 'HEAD'),
      true
    );

    const overviewEntry = result.results.find((entry) => entry.url === 'https://code.claude.com/docs/en/overview');
    assert.deepEqual(overviewEntry, {
      url: 'https://code.claude.com/docs/en/overview',
      ok: true,
      status: 200,
      references: [
        { agentId: 'claude-code', section: 'identity', field: 'docs' },
        {
          agentId: 'claude-code',
          section: 'context',
          field: 'other[0]',
          title: 'Shared overview',
        },
      ],
    });
  });

  it('falls back from HEAD to GET when HEAD returns a non-ok status and reports HTTP failures when both fail', async () => {
    const fixture = await writeAgentWithLinks({
      official: 'https://example.com/head-rejected',
      docs: 'https://example.com/missing',
    });

    let canceledBodies = 0;
    const methodsByUrl = new Map<string, string[]>();
    const fakeFetch: LinkCheckFetch = async (url, init) => {
      const method = init?.method ?? 'GET';
      const history = methodsByUrl.get(url) ?? [];
      history.push(method);
      methodsByUrl.set(url, history);
      const body = {
        cancel: () => {
          canceledBodies += 1;
        },
      };

      if (url === 'https://example.com/head-rejected') {
        return method === 'HEAD' ? { ok: false, status: 405, body } : { ok: true, status: 200, body };
      }
      return { ok: false, status: 404, body };
    };

    const result = await checkLinks({ rootDir: fixture.rootDir, fetch: fakeFetch });

    assert.equal(result.ok, false);
    assert.equal(result.checkedCount, 2);
    assert.equal(result.failedCount, 1);
    assert.deepEqual(methodsByUrl.get('https://example.com/head-rejected'), ['HEAD', 'GET']);
    assert.deepEqual(methodsByUrl.get('https://example.com/missing'), ['HEAD', 'GET']);
    assert.equal(canceledBodies, 4);
    assert.deepEqual(result.results, [
      {
        url: 'https://example.com/head-rejected',
        ok: true,
        status: 200,
        references: [{ agentId: 'claude-code', section: 'identity', field: 'official' }],
      },
      {
        url: 'https://example.com/missing',
        ok: false,
        status: 404,
        references: [{ agentId: 'claude-code', section: 'identity', field: 'docs' }],
      },
    ]);
  });

  it('records network errors and timeouts without crashing or retrying timed-out requests', async () => {
    const fixture = await writeAgentWithLinks({
      official: 'https://example.com/dns-failure',
      docs: 'https://example.com/slow',
      github: 'https://example.com/head-reset-get-ok',
    });

    const attempts = new Map<string, number>();
    const fakeFetch: LinkCheckFetch = async (url, init) => {
      attempts.set(url, (attempts.get(url) ?? 0) + 1);

      if (url === 'https://example.com/dns-failure') {
        throw new TypeError('fetch failed: ENOTFOUND');
      }

      if (url === 'https://example.com/slow') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'));
          });
        });
      }

      if (url === 'https://example.com/head-reset-get-ok') {
        if (init?.method === 'HEAD') {
          throw new Error('socket hang up');
        }
        return { ok: true, status: 200 };
      }

      return { ok: true, status: 200 };
    };

    const result = await checkLinks({ rootDir: fixture.rootDir, fetch: fakeFetch, timeoutMs: 25 });

    assert.equal(result.ok, false);
    assert.equal(result.checkedCount, 3);
    assert.equal(result.failedCount, 2);
    assert.equal(attempts.get('https://example.com/slow'), 1);

    const byUrl = new Map(result.results.map((entry) => [entry.url, entry]));
    assert.equal(byUrl.get('https://example.com/dns-failure')?.ok, false);
    assert.match(byUrl.get('https://example.com/dns-failure')?.error ?? '', /ENOTFOUND/);
    assert.equal(byUrl.get('https://example.com/head-reset-get-ok')?.ok, true);
    assert.equal(byUrl.get('https://example.com/slow')?.ok, false);
    assert.match(byUrl.get('https://example.com/slow')?.error ?? '', /timed? ?out/i);
  });

  it('limits concurrent in-flight requests to the configured concurrency', async () => {
    const fixture = await writeAgentWithLinks({
      official: 'https://example.com/1',
      docs: 'https://example.com/2',
      github: 'https://example.com/3',
      changelog: 'https://example.com/4',
      other: [
        { title: 'Five', url: 'https://example.com/5' },
        { title: 'Six', url: 'https://example.com/6' },
      ],
    });

    let inFlight = 0;
    let maxInFlight = 0;
    const fakeFetch: LinkCheckFetch = async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlight -= 1;
      return { ok: true, status: 200 };
    };

    const result = await checkLinks({ rootDir: fixture.rootDir, fetch: fakeFetch, concurrency: 2 });

    assert.equal(result.ok, true);
    assert.equal(result.checkedCount, 6);
    assert.ok(maxInFlight <= 2);
    assert.deepEqual(
      result.results.map((entry) => entry.url),
      [
        'https://example.com/1',
        'https://example.com/2',
        'https://example.com/3',
        'https://example.com/4',
        'https://example.com/5',
        'https://example.com/6',
      ]
    );
  });

  it('returns pipeline errors without invoking fetch when Agent records are invalid', async () => {
    const fixture = await makeFixtureRoot();
    await writeFile(path.join(fixture.sourceDir, 'broken.json'), '{ invalid json', 'utf8');

    let called = false;
    const fakeFetch: LinkCheckFetch = async () => {
      called = true;
      return { ok: true, status: 200 };
    };

    const result = await checkLinks({ rootDir: fixture.rootDir, fetch: fakeFetch });

    assert.equal(result.ok, false);
    assert.equal(result.pipelineErrors.length, 1);
    assertHasError(result.pipelineErrors, {
      code: 'INVALID_JSON',
      file: 'broken.json',
    });
    assert.deepEqual(result.results, []);
    assert.equal(called, false);
  });

  it('extracts Links from the real agents/ directory across all M1 exemplars', async () => {
    const fakeFetch: LinkCheckFetch = async () => ({ ok: true, status: 200 });

    const result = await checkLinks({ rootDir: REPO_ROOT, fetch: fakeFetch });

    assert.equal(result.ok, true);
    assert.deepEqual(result.pipelineErrors, []);
    assert.ok(result.checkedCount > 0);

    const agentIds = new Set(result.results.flatMap((entry) => entry.references.map((ref) => ref.agentId)));
    for (const id of ['claude-code', 'codex', 'gemini-cli']) {
      assert.ok(agentIds.has(id), `Expected links from ${id}`);
    }
    const urls = result.results.map((entry) => entry.url);
    assert.ok(urls.includes('https://claude.com/product/claude-code'));
    assert.ok(urls.includes('https://chatgpt.com/codex'));
    assert.ok(urls.includes('https://geminicli.com'));
  });
});

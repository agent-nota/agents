import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, it } from 'node:test';
import { type AgentSection, type MergedDataset, runPipeline, type Scope } from '../scripts/lib/pipeline.ts';
import {
  REPO_ROOT,
  assertHasError,
  cleanupTempDirs,
  makeClaudeCodeAgent,
  makeDirectoryLocation,
  makeFileLocation,
  makeFixtureRoot,
  makeSection,
  makeTempDir,
  writeAgent,
  writeIcon,
} from './helpers.ts';

afterEach(cleanupTempDirs);

async function validateSingleAgent(agent: Record<string, unknown>, fileName = 'claude-code.json') {
  const fixture = await makeFixtureRoot();
  await writeAgent(fixture, agent, fileName);
  return runPipeline({ rootDir: fixture.rootDir, write: false });
}

describe('runPipeline', () => {
  it('builds a valid minimal Agent into the Merged dataset, By-vendor index, per-Agent copy, and schema copies', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = await makeTempDir('agents-dist-');
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: true });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.ok(result.artifacts);

    const mergedRaw = await readFile(path.join(outputDir, 'agents.json'), 'utf8');
    const merged = JSON.parse(mergedRaw) as Record<string, unknown>;
    assert.deepEqual(Object.keys(merged), ['$schema', 'claude-code']);
    assert.equal(merged.$schema, './schema/agents.schema.json');
    assert.equal('agents' in merged, false);
    assert.equal('schema_version' in merged, false);

    const mergedClaude = merged['claude-code'] as Record<string, unknown>;
    assert.equal(mergedClaude.id, 'claude-code');
    assert.equal('$schema' in mergedClaude, false);

    const byVendorRaw = await readFile(path.join(outputDir, 'by-vendor.json'), 'utf8');
    const byVendor = JSON.parse(byVendorRaw) as Record<string, unknown>;
    assert.deepEqual(Object.keys(byVendor), ['$schema', 'anthropic']);
    assert.equal(byVendor.$schema, './schema/by-vendor.schema.json');
    assert.deepEqual(byVendor.anthropic, ['claude-code']);

    const perAgentRaw = await readFile(path.join(outputDir, 'agents', 'claude-code.json'), 'utf8');
    const perAgent = JSON.parse(perAgentRaw) as Record<string, unknown>;
    assert.equal(Object.keys(perAgent)[0], '$schema');
    assert.equal(perAgent.$schema, '../schema/agent.schema.json');
    assert.equal(perAgent.id, 'claude-code');

    const mergedSchemaPath = path.resolve(outputDir, merged.$schema as string);
    const byVendorSchemaPath = path.resolve(outputDir, byVendor.$schema as string);
    const perAgentSchemaPath = path.resolve(path.join(outputDir, 'agents'), perAgent.$schema as string);

    const mergedSchema = JSON.parse(await readFile(mergedSchemaPath, 'utf8')) as Record<string, unknown>;
    const byVendorSchema = JSON.parse(await readFile(byVendorSchemaPath, 'utf8')) as Record<string, unknown>;
    const perAgentSchema = JSON.parse(await readFile(perAgentSchemaPath, 'utf8')) as Record<string, unknown>;

    assert.equal(mergedSchema.title, 'Merged Dataset');
    assert.equal(byVendorSchema.title, 'By-Vendor Index');
    assert.equal(perAgentSchema.title, 'Agent');
  });

  it('emits a working root ESM entry and schema-generated TypeScript declarations', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = await makeTempDir('agents-dist-');
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: true });

    assert.equal(result.ok, true);
    assert.ok(result.artifacts);

    const entryJsPath = path.join(outputDir, 'index.js');
    const entryDtsPath = path.join(outputDir, 'index.d.ts');
    const entryJs = await readFile(entryJsPath, 'utf8');
    const entryDts = await readFile(entryDtsPath, 'utf8');

    assert.equal(result.artifacts.entryJs, entryJs);
    assert.equal(result.artifacts.entryDts, entryDts);

    const imported = (await import(pathToFileURL(entryJsPath).href)) as {
      default: Record<string, unknown>;
    };
    assert.deepEqual(Object.keys(imported.default), ['$schema', 'claude-code']);
    assert.equal(imported.default.$schema, './schema/agents.schema.json');
    assert.equal((imported.default['claude-code'] as Record<string, unknown>).id, 'claude-code');

    assert.match(entryDts, /export interface Agent /);
    assert.match(entryDts, /export interface Icon /);
    assert.match(entryDts, /export interface MergedDataset /);
    assert.match(entryDts, /export interface ByVendorIndex /);
    assert.match(entryDts, /export type Scope =/);
    assert.match(entryDts, /export type Location =/);
    assert.match(entryDts, /export default agents;/);
  });

  it('builds an Agent with context, mcp, skills, and configuration Sections and Locations', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = await makeTempDir('agents-dist-');
    const fullAgent = makeClaudeCodeAgent({
      context: {
        links: { docs: 'https://code.claude.com/docs/en/memory' },
        last_verified: '2026-11-24',
        description: 'Instruction files.',
        locations: [
          {
            scope: 'user',
            kind: 'file',
            format: 'markdown',
            paths: {
              default: '~/.claude/CLAUDE.md',
              win32: '%USERPROFILE%\\.claude\\CLAUDE.md',
            },
            surfaces: ['cli', 'ide'],
            description: 'User instructions.',
          },
        ],
      },
      mcp: {
        precedence: ['managed', 'project_local', 'project', 'user'],
        links: {
          docs: 'https://code.claude.com/docs/en/mcp',
          other: [
            {
              title: 'Managed MCP',
              url: 'https://code.claude.com/docs/en/managed-mcp',
            },
          ],
        },
        last_verified: '2026-11-24',
        locations: [
          {
            scope: 'managed',
            kind: 'file',
            format: 'json',
            paths: {
              default: '/etc/claude-code/managed-mcp.json',
              darwin: '/Library/Application Support/ClaudeCode/managed-mcp.json',
              linux: '/etc/claude-code/managed-mcp.json',
              win32: 'C:\\Program Files\\ClaudeCode\\managed-mcp.json',
            },
            surfaces: ['cli', 'ide', 'desktop'],
          },
          {
            scope: 'project_local',
            kind: 'file',
            format: 'json',
            paths: { default: '~/.claude.json' },
            surfaces: ['cli', 'ide', 'desktop'],
          },
          {
            scope: 'project',
            kind: 'file',
            format: 'json',
            paths: { default: '.mcp.json' },
            surfaces: ['cli', 'ide', 'desktop', 'web'],
          },
          {
            scope: 'user',
            kind: 'file',
            format: 'json',
            paths: { default: '~/.claude.json' },
            surfaces: ['cli', 'ide', 'desktop'],
          },
        ],
      },
      skills: {
        precedence: ['user', 'project'],
        links: { docs: 'https://code.claude.com/docs/en/skills' },
        last_verified: '2026-11-24',
        locations: [
          {
            scope: 'user',
            kind: 'directory',
            paths: {
              default: '~/.claude/skills',
              win32: '%USERPROFILE%\\.claude\\skills',
            },
            surfaces: ['cli', 'ide', 'desktop'],
          },
          {
            scope: 'project',
            kind: 'directory',
            paths: { default: '.claude/skills' },
            surfaces: ['cli', 'ide', 'desktop', 'web'],
          },
        ],
      },
      configuration: {
        precedence: ['project', 'user'],
        links: { docs: 'https://code.claude.com/docs/en/settings' },
        last_verified: '2026-11-24',
        locations: [
          {
            scope: 'project',
            kind: 'file',
            format: 'json',
            paths: { default: '.claude/settings.json' },
            surfaces: ['cli', 'ide', 'desktop', 'web'],
          },
          {
            scope: 'user',
            kind: 'file',
            format: 'json',
            paths: { default: '~/.claude/settings.json' },
            surfaces: ['cli', 'ide', 'desktop'],
          },
        ],
      },
    });

    await writeAgent(fixture, fullAgent);

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: true });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);

    const merged = JSON.parse(await readFile(path.join(outputDir, 'agents.json'), 'utf8')) as Record<
      string,
      Record<string, unknown>
    >;
    const claude = merged['claude-code'];
    assert.ok(claude);
    assert.partialDeepStrictEqual(claude, {
      id: 'claude-code',
      context: {
        links: { docs: 'https://code.claude.com/docs/en/memory' },
        last_verified: '2026-11-24',
        locations: [
          {
            scope: 'user',
            kind: 'file',
            format: 'markdown',
            paths: {
              default: '~/.claude/CLAUDE.md',
              win32: '%USERPROFILE%\\.claude\\CLAUDE.md',
            },
          },
        ],
      },
      mcp: {
        precedence: ['managed', 'project_local', 'project', 'user'],
        links: { docs: 'https://code.claude.com/docs/en/mcp' },
      },
      skills: {
        precedence: ['user', 'project'],
        locations: [
          { scope: 'user', kind: 'directory' },
          { scope: 'project', kind: 'directory' },
        ],
      },
      configuration: {
        precedence: ['project', 'user'],
        links: { docs: 'https://code.claude.com/docs/en/settings' },
      },
    });
    assert.equal('$schema' in (claude ?? {}), false);

    const perAgent = JSON.parse(await readFile(path.join(outputDir, 'agents', 'claude-code.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    assert.equal(perAgent.$schema, '../schema/agent.schema.json');
    assert.deepEqual(perAgent.skills, claude.skills);
  });

  it('fails with a structured error and writes nothing when filename and id differ', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = path.join(await makeTempDir('agents-dist-'), 'out');
    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'claude-code' }), 'wrong-name.json');

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: true });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assertHasError(result.errors, {
      code: 'FILENAME_ID_MISMATCH',
      agentId: 'claude-code',
      file: 'wrong-name.json',
      jsonPath: '/id',
    });
    assert.match(result.errors[0]?.message ?? '', /wrong-name/);
    await assert.rejects(readFile(path.join(outputDir, 'agents.json'), 'utf8'));
  });

  it('fails with DUPLICATE_ID when two source files declare the same Agent id', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = path.join(await makeTempDir('agents-dist-'), 'out');
    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'claude-code' }));
    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'claude-code' }), 'claude-code-copy.json');

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: true });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assertHasError(result.errors, {
      code: 'DUPLICATE_ID',
      agentId: 'claude-code',
      file: 'claude-code-copy.json',
      jsonPath: '/id',
    });
    assert.match(result.errors.find((error) => error.code === 'DUPLICATE_ID')?.message ?? '', /claude-code/);
    await assert.rejects(readFile(path.join(outputDir, 'agents.json'), 'utf8'));
  });

  it('fails with DUPLICATE_ALIAS when two Agents declare the same alias', async () => {
    const fixture = await makeFixtureRoot();
    const alphaIdentity = makeClaudeCodeAgent().identity as Record<string, unknown>;
    const betaIdentity = makeClaudeCodeAgent().identity as Record<string, unknown>;
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({ id: 'alpha', identity: { ...alphaIdentity, aliases: ['shared-cli'] } })
    );
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({ id: 'beta', identity: { ...betaIdentity, aliases: ['shared-cli'] } })
    );

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'DUPLICATE_ALIAS',
      agentId: 'beta',
      file: 'beta.json',
      jsonPath: '/identity/aliases/0',
    });
    assert.match(result.errors[0]?.message ?? '', /shared-cli/);
  });

  it('fails with ALIAS_ID_COLLISION when an alias collides with another Agent id or its own id', async () => {
    const fixture = await makeFixtureRoot();
    const alphaIdentity = makeClaudeCodeAgent().identity as Record<string, unknown>;
    const betaIdentity = makeClaudeCodeAgent().identity as Record<string, unknown>;
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({
        id: 'alpha',
        identity: { ...alphaIdentity, aliases: ['beta', 'alpha'] },
      })
    );
    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'beta', identity: { ...betaIdentity, aliases: [] } }));

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assert.equal(result.errors.length, 2);
    assertHasError(result.errors, {
      code: 'ALIAS_ID_COLLISION',
      agentId: 'alpha',
      file: 'alpha.json',
      jsonPath: '/identity/aliases/0',
    });
    assertHasError(result.errors, {
      code: 'ALIAS_ID_COLLISION',
      agentId: 'alpha',
      file: 'alpha.json',
      jsonPath: '/identity/aliases/1',
    });
    assert.match(result.errors[0]?.message ?? '', /beta/);
    assert.match(result.errors[1]?.message ?? '', /alpha/);
  });

  it('validates without writing when write is false', async () => {
    const fixture = await makeFixtureRoot();
    const outputDir = path.join(await makeTempDir('agents-dist-'), 'out');
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runPipeline({ rootDir: fixture.rootDir, outputDir, write: false });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.ok(result.artifacts);
    const entry = result.artifacts.agents['claude-code'];
    assert.ok(entry && typeof entry !== 'string');
    await assert.rejects(readFile(path.join(outputDir, 'agents.json'), 'utf8'));
  });

  it('fails with structured schema validation errors when an Agent violates the schema', async () => {
    const invalidAgent = makeClaudeCodeAgent({ unexpected_field: true });
    const identity = invalidAgent.identity as Record<string, unknown>;
    identity.last_verified = '2026-02-30';

    const result = await validateSingleAgent(invalidAgent);

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/identity/last_verified',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/unexpected_field',
    });
  });

  it('fails with a structured error when a Location omits paths.default', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        context: makeSection({
          locations: [
            makeFileLocation({
              paths: { darwin: '/Library/Application Support/ClaudeCode/CLAUDE.md' },
            }),
          ],
        }),
      })
    );

    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/paths/default',
    });
  });

  it('fails with a structured error when a Location uses an unknown platform key in paths', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        context: makeSection({
          locations: [
            makeFileLocation({
              paths: { default: 'CLAUDE.md', freebsd: '/etc/claude-code/CLAUDE.md' },
            }),
          ],
        }),
      })
    );

    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/paths/freebsd',
    });
  });

  it('fails with a single clean error when a directory Location specifies format', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        skills: makeSection({ locations: [makeDirectoryLocation({ format: 'markdown' })] }),
      })
    );

    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/skills/locations/0/format',
    });
    assert.match(result.errors[0]?.message ?? '', /format/);
  });

  it('fails with a single clean error when a file Location omits format', async () => {
    const fileWithoutFormat = makeFileLocation();
    delete fileWithoutFormat.format;
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({ context: makeSection({ locations: [fileWithoutFormat] }) })
    );

    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/format',
    });
    assert.match(result.errors[0]?.message ?? '', /format/);
  });

  it('fails with a structured error when Section precedence contains duplicate entries', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        configuration: makeSection({
          precedence: ['project', 'user', 'project'],
          locations: [
            makeFileLocation({
              scope: 'project',
              format: 'json',
              paths: { default: '.claude/settings.json' },
            }),
            makeFileLocation({
              scope: 'user',
              format: 'json',
              paths: { default: '~/.claude/settings.json' },
            }),
          ],
        }),
      })
    );

    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/configuration/precedence',
    });
  });

  it('fails with MISSING_PRECEDENCE_COVERAGE when Section precedence omits a Location Scope', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        configuration: makeSection({
          precedence: ['project', 'user'],
          locations: [
            makeFileLocation({
              scope: 'managed',
              format: 'json',
              paths: { default: '/etc/claude-code/managed-settings.json' },
            }),
            makeFileLocation({
              scope: 'project',
              format: 'json',
              paths: { default: '.claude/settings.json' },
            }),
            makeFileLocation({
              scope: 'user',
              format: 'json',
              paths: { default: '~/.claude/settings.json' },
            }),
          ],
        }),
      })
    );

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'MISSING_PRECEDENCE_COVERAGE',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/configuration/precedence',
    });
    assert.match(result.errors[0]?.message ?? '', /managed/);
  });

  it('fails with structured errors for unknown enum values in Location fields', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        context: makeSection({
          locations: [
            makeFileLocation({
              scope: 'workspace',
              format: 'ini',
              surfaces: ['terminal'],
            }),
          ],
        }),
      })
    );

    assert.equal(result.ok, false);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/scope',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/format',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/surfaces/0',
    });
  });

  it('fails with structured errors when required Links are missing or last_verified is invalid', async () => {
    const identity = makeClaudeCodeAgent().identity as Record<string, unknown>;
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        identity: {
          ...identity,
          links: { docs: 'https://code.claude.com/docs/en/overview' },
        },
        mcp: makeSection({
          links: { official: 'https://claude.com/product/claude-code' },
          last_verified: '2026-13-01',
        }),
      })
    );

    assert.equal(result.ok, false);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/identity/links/official',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/mcp/links/docs',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/mcp/last_verified',
    });
  });

  it('fails with structured errors when unknown fields appear inside a Section or Location', async () => {
    const result = await validateSingleAgent(
      makeClaudeCodeAgent({
        context: makeSection({
          discovery: 'recursive',
          locations: [makeFileLocation({ key_path: 'mcpServers' })],
        }),
      })
    );

    assert.equal(result.ok, false);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/discovery',
    });
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      agentId: 'claude-code',
      file: 'claude-code.json',
      jsonPath: '/context/locations/0/key_path',
    });
  });

  it('fails with INVALID_JSON when a source file contains malformed JSON', async () => {
    const fixture = await makeFixtureRoot();
    await writeFile(path.join(fixture.sourceDir, 'broken.json'), '{ invalid json', 'utf8');

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, {
      code: 'INVALID_JSON',
      file: 'broken.json',
    });
  });

  it('sorts Agent keys, Vendor keys, and Vendor agent lists deterministically and produces byte-identical consecutive builds', async () => {
    const fixture = await makeFixtureRoot();
    const firstOut = await makeTempDir('agents-dist-a-');
    const secondOut = await makeTempDir('agents-dist-b-');

    const fixtures = [
      makeClaudeCodeAgent({
        id: 'alpha-agent',
        identity: {
          ...(makeClaudeCodeAgent().identity as Record<string, unknown>),
          vendor: { id: 'zeta-vendor', name: 'Zeta Vendor' },
          display_name: 'Alpha Agent',
        },
      }),
      makeClaudeCodeAgent({
        id: 'zeta-agent',
        identity: {
          ...(makeClaudeCodeAgent().identity as Record<string, unknown>),
          vendor: { id: 'alpha-vendor', name: 'Alpha Vendor' },
          display_name: 'Zeta Agent',
        },
      }),
      makeClaudeCodeAgent({
        id: 'beta-agent',
        identity: {
          ...(makeClaudeCodeAgent().identity as Record<string, unknown>),
          vendor: { id: 'alpha-vendor', name: 'Alpha Vendor' },
          display_name: 'Beta Agent',
        },
      }),
    ];

    for (const agent of fixtures) {
      await writeAgent(fixture, agent);
    }

    const first = await runPipeline({ rootDir: fixture.rootDir, outputDir: firstOut, write: true });
    const second = await runPipeline({
      rootDir: fixture.rootDir,
      outputDir: secondOut,
      write: true,
    });

    assert.equal(first.ok, true);
    assert.equal(second.ok, true);

    const merged = JSON.parse(await readFile(path.join(firstOut, 'agents.json'), 'utf8')) as Record<string, unknown>;
    assert.deepEqual(Object.keys(merged), ['$schema', 'alpha-agent', 'beta-agent', 'zeta-agent']);

    const byVendor = JSON.parse(await readFile(path.join(firstOut, 'by-vendor.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    assert.deepEqual(Object.keys(byVendor), ['$schema', 'alpha-vendor', 'zeta-vendor']);
    assert.deepEqual(byVendor['alpha-vendor'], ['beta-agent', 'zeta-agent']);
    assert.deepEqual(byVendor['zeta-vendor'], ['alpha-agent']);

    const filesToCompare = [
      'index.js',
      'index.d.ts',
      'agents.json',
      'by-vendor.json',
      'agents/alpha-agent.json',
      'agents/beta-agent.json',
      'agents/zeta-agent.json',
      'schema/agent.schema.json',
      'schema/agents.schema.json',
      'schema/by-vendor.schema.json',
    ];

    for (const relativeFile of filesToCompare) {
      const firstBytes = await readFile(path.join(firstOut, relativeFile));
      const secondBytes = await readFile(path.join(secondOut, relativeFile));
      assert.equal(firstBytes.equals(secondBytes), true);
    }
  });

  it('fails with SOURCE_DIR_ERROR when the source directory does not exist', async () => {
    const missingRoot = path.join(await makeTempDir('agents-missing-'), 'does-not-exist');

    const result = await runPipeline({ rootDir: missingRoot, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assert.equal(result.errors.length, 1);
    assertHasError(result.errors, { code: 'SOURCE_DIR_ERROR' });
  });

  it('fails with INVALID_FILENAME when a source filename is not kebab-case', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(fixture, makeClaudeCodeAgent(), 'ClaudeCode.json');

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assertHasError(result.errors, {
      code: 'INVALID_FILENAME',
      agentId: 'claude-code',
      file: 'ClaudeCode.json',
    });
  });

  it('leaves agentId undefined when id is an empty string', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(fixture, makeClaudeCodeAgent({ id: '' }), 'claude-code.json');

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, false);
    assert.equal(result.artifacts, null);
    assertHasError(result.errors, {
      code: 'SCHEMA_VALIDATION_ERROR',
      file: 'claude-code.json',
      jsonPath: '/id',
    });
    assert.equal(
      result.errors.every((error) => error.agentId === undefined),
      true
    );
  });

  it('validates icon variants and keeps icon data in Merged and per-Agent output', async () => {
    const fixture = await makeFixtureRoot();
    await writeIcon(fixture, 'claude-code', 'color');
    await writeIcon(fixture, 'claude-code', 'light');
    await writeIcon(fixture, 'claude-code', 'dark');
    const icon = {
      color: 'icons/claude-code/color.svg',
      light: 'icons/claude-code/light.svg',
      dark: 'icons/claude-code/dark.svg',
    };
    await writeAgent(fixture, makeClaudeCodeAgent({ icon }));

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, true);
    assert.ok(result.artifacts);
    const mergedEntry = result.artifacts.agents['claude-code'];
    assert.ok(mergedEntry && typeof mergedEntry !== 'string');
    assert.deepEqual(mergedEntry.icon, icon);
    assert.deepEqual(result.artifacts.perAgent['claude-code']?.icon, icon);
  });

  it('excludes archived records and rejects reusing an archived id', async () => {
    const fixture = await makeFixtureRoot();
    await writeFile(path.join(fixture.deprecatedDir, 'old-agent.json'), 'not valid json', 'utf8');
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(result.ok, true);
    assert.ok(result.artifacts);
    assert.deepEqual(Object.keys(result.artifacts.agents), ['$schema', 'claude-code']);

    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'old-agent' }), 'old-agent.json');
    const reuse = await runPipeline({ rootDir: fixture.rootDir, write: false });

    assert.equal(reuse.ok, false);
    assertHasError(reuse.errors, {
      code: 'ARCHIVED_ID_REUSED',
      agentId: 'old-agent',
      file: 'old-agent.json',
      jsonPath: '/id',
    });
  });

  it('validates and builds the real repository agents directory', async () => {
    const outputDir = await makeTempDir('agents-real-dist-');

    const result = await runPipeline({ rootDir: REPO_ROOT, outputDir, write: true });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);

    const merged = JSON.parse(await readFile(path.join(outputDir, 'agents.json'), 'utf8')) as MergedDataset;
    assert.equal(merged.$schema, './schema/agents.schema.json');
    for (const id of ['claude-code', 'codex', 'gemini-cli']) {
      assert.ok(merged[id], `Expected ${id} in Merged dataset`);
    }
    assert.ok(Object.keys(merged).length > 4, 'Expected additional Agent records');

    const expectedExemplars: ReadonlyArray<{
      id: string;
      vendor: { id: string; name: string };
      displayName: string;
      aliases?: string[];
      precedence: Partial<Record<'context' | 'mcp' | 'skills' | 'configuration', Scope[]>>;
    }> = [
      {
        id: 'claude-code',
        vendor: { id: 'anthropic', name: 'Anthropic' },
        displayName: 'Claude Code',
        precedence: {
          mcp: ['managed', 'project_local', 'project', 'user'],
          skills: ['managed', 'user', 'project'],
          configuration: ['managed', 'project_local', 'project', 'user'],
        },
      },
      {
        id: 'codex',
        vendor: { id: 'openai', name: 'OpenAI' },
        displayName: 'ChatGPT',
        aliases: ['codex-cli'],
        precedence: {
          context: ['project', 'user'],
          mcp: ['managed', 'project', 'user'],
        },
      },
      {
        id: 'gemini-cli',
        vendor: { id: 'google', name: 'Google' },
        displayName: 'Gemini CLI',
        precedence: {
          mcp: ['managed', 'project', 'user'],
          skills: ['project', 'user'],
        },
      },
    ];

    for (const exemplar of expectedExemplars) {
      const entry = merged[exemplar.id];
      if (!entry || typeof entry === 'string') {
        throw new Error(`Expected ${exemplar.id} in Merged dataset`);
      }

      assert.equal(entry.id, exemplar.id);
      assert.partialDeepStrictEqual(entry.identity, {
        vendor: exemplar.vendor,
        display_name: exemplar.displayName,
        ...(exemplar.aliases ? { aliases: exemplar.aliases } : {}),
      });

      for (const sectionName of ['context', 'mcp', 'skills', 'configuration'] as const) {
        const section: AgentSection | undefined = entry[sectionName];
        assert.ok(section, `Expected ${exemplar.id}.${sectionName} section`);
        assert.ok(section.locations.length > 0);
        assert.match(section.links.docs, /^https:\/\//);
        assert.match(section.last_verified, /^\d{4}-\d{2}-\d{2}$/);
        assert.deepEqual(section.precedence, exemplar.precedence[sectionName]);
      }
    }

    const byVendor = JSON.parse(await readFile(path.join(outputDir, 'by-vendor.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    assert.equal(byVendor.$schema, './schema/by-vendor.schema.json');
    assert.ok(Array.isArray(byVendor.anthropic) && byVendor.anthropic.includes('claude-code'));
    assert.ok(Array.isArray(byVendor.google) && byVendor.google.includes('gemini-cli'));
    assert.ok(Array.isArray(byVendor.openai) && byVendor.openai.includes('codex'));
  });
});

import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PipelineError } from '../scripts/lib/pipeline.ts';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..');

const tempDirs: string[] = [];

export async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

export async function cleanupTempDirs(): Promise<void> {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
}

export interface FixtureRoot {
  rootDir: string;
  sourceDir: string;
  iconsDir: string;
  deprecatedDir: string;
}

// 每个 fixture 都是完整的仓库根：schema/ 从真实仓库复制，agents/、icons/、deprecated/ 独立创建。
export async function makeFixtureRoot(): Promise<FixtureRoot> {
  const rootDir = await makeTempDir('agents-fixture-');
  const sourceDir = path.join(rootDir, 'agents');
  const iconsDir = path.join(rootDir, 'icons');
  const deprecatedDir = path.join(rootDir, 'deprecated');

  await Promise.all([
    mkdir(sourceDir, { recursive: true }),
    mkdir(iconsDir, { recursive: true }),
    mkdir(deprecatedDir, { recursive: true }),
    cp(path.join(REPO_ROOT, 'schema'), path.join(rootDir, 'schema'), { recursive: true }),
  ]);

  return { rootDir, sourceDir, iconsDir, deprecatedDir };
}

export async function writeAgent(
  fixture: FixtureRoot,
  agent: Record<string, unknown>,
  fileName = `${agent.id as string}.json`
): Promise<void> {
  await writeFile(path.join(fixture.sourceDir, fileName), `${JSON.stringify(agent, null, 2)}\n`, 'utf8');
}

export async function writeIcon(
  fixture: FixtureRoot,
  agentId: string,
  variant: string,
  content = '<svg xmlns="http://www.w3.org/2000/svg"/>\n'
): Promise<void> {
  const iconDir = path.join(fixture.iconsDir, agentId);
  await mkdir(iconDir, { recursive: true });
  await writeFile(path.join(iconDir, `${variant}.svg`), content, 'utf8');
}

export function makeClaudeCodeAgent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    $schema: '../schema/agent.schema.json',
    id: 'claude-code',
    identity: {
      vendor: {
        id: 'anthropic',
        name: 'Anthropic',
      },
      display_name: 'Claude Code',
      description: "Anthropic's AI coding Agent.",
      status: 'active',
      aliases: [],
      surfaces: ['cli', 'ide', 'desktop', 'web'],
      platforms: ['darwin', 'linux', 'win32'],
      links: {
        official: 'https://claude.com/product/claude-code',
        docs: 'https://code.claude.com/docs/en/overview',
      },
      last_verified: '2026-11-24',
    },
    ...overrides,
  };
}

export function makeFileLocation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    scope: 'project',
    kind: 'file',
    format: 'markdown',
    paths: {
      default: 'CLAUDE.md',
    },
    surfaces: ['cli', 'ide', 'desktop'],
    ...overrides,
  };
}

export function makeDirectoryLocation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    scope: 'project',
    kind: 'directory',
    paths: {
      default: '.claude/skills',
    },
    surfaces: ['cli', 'ide', 'desktop'],
    ...overrides,
  };
}

export function makeSection(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    links: {
      docs: 'https://code.claude.com/docs/en/memory',
    },
    last_verified: '2026-11-24',
    locations: [makeFileLocation()],
    ...overrides,
  };
}

export function assertHasError(errors: readonly PipelineError[], expected: Partial<PipelineError>): void {
  assert.ok(
    errors.some((error) =>
      Object.entries(expected).every(([key, value]) => (error as unknown as Record<string, unknown>)[key] === value)
    ),
    `expected an error matching ${JSON.stringify(expected)} in ${JSON.stringify(errors)}`
  );
}

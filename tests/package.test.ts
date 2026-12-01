import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { after, before, describe, it } from 'node:test';

const execFileAsync = promisify(execFile);

async function runCommand(command: string, args: string[], cwd: string): Promise<{ stdout: string; stderr: string }> {
  try {
    return await execFileAsync(command, args, { cwd });
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; message?: string };
    const details = [err.stdout, err.stderr].filter((part) => part && part.trim().length > 0);
    throw new Error(
      `Command failed: ${command} ${args.join(' ')}\n${details.join('\n') || err.message || String(error)}`
    );
  }
}

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const TSC_BIN = path.join(REPO_ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');

async function listTarballEntries(tarballPath: string): Promise<string[]> {
  const { stdout } = await execFileAsync('tar', ['-tzf', tarballPath]);
  return stdout
    .split('\n')
    .map((entry) => entry.trim().replace(/^package\//, ''))
    .filter((entry) => entry.length > 0 && !entry.endsWith('/'));
}

describe('@agent-nota/agents npm package contract', () => {
  let workDir = '';
  let consumerDir = '';
  let packedPaths: string[] = [];

  before(
    async () => {
      await rm(path.join(REPO_ROOT, 'dist'), { recursive: true, force: true });

      workDir = await mkdtemp(path.join(tmpdir(), 'agent-nota-pack-'));
      const packDir = path.join(workDir, 'pack');
      consumerDir = path.join(workDir, 'consumer');
      const installedPkgDir = path.join(consumerDir, 'node_modules', '@agent-nota', 'agents');

      await mkdir(packDir, { recursive: true });
      await mkdir(installedPkgDir, { recursive: true });

      await runCommand('pnpm', ['pack', '--pack-destination', packDir], REPO_ROOT);

      const tarballs = (await readdir(packDir)).filter((entry) => entry.endsWith('.tgz'));
      assert.equal(tarballs.length, 1, `expected 1 packed tarball, found ${tarballs.length}`);
      const tarballPath = path.join(packDir, tarballs[0] as string);

      packedPaths = await listTarballEntries(tarballPath);
      await execFileAsync('tar', ['-xzf', tarballPath, '--strip-components=1', '-C', installedPkgDir]);

      await writeFile(
        path.join(consumerDir, 'package.json'),
        `${JSON.stringify({ name: 'consumer-smoke', private: true, type: 'module' }, null, 2)}\n`,
        'utf8'
      );
    },
    { timeout: 30_000 }
  );

  after(async () => {
    if (workDir) {
      await rm(workDir, { recursive: true, force: true });
    }
  });

  it('packs only the build output, source data, icons, schemas, and package manifest', async () => {
    const allowedRootFiles = new Set([
      'package.json',
      'LICENSE',
      'README.md',
      'README.zh-CN.md',
      'CHANGELOG.md',
      'GLOSSARY.md',
    ]);
    const allowedSourcePrefixes = ['dist/', 'agents/', 'icons/', 'schema/'];

    assert.ok(packedPaths.includes('package.json'));

    for (const filePath of packedPaths) {
      const isAllowedSource = allowedSourcePrefixes.some((prefix) => filePath.startsWith(prefix));
      assert.ok(isAllowedSource || allowedRootFiles.has(filePath), `unexpected packed file: ${filePath}`);
    }

    for (const requiredPath of [
      'dist/index.js',
      'dist/index.d.ts',
      'dist/agents.json',
      'dist/by-vendor.json',
      'dist/agents/claude-code.json',
      'dist/agents/codex.json',
      'dist/agents/gemini-cli.json',
      'dist/schema/agent.schema.json',
      'dist/schema/agents.schema.json',
      'dist/schema/by-vendor.schema.json',
      'agents/claude-code.json',
      'icons/claude-code/color.svg',
      'schema/agent.schema.json',
      'CHANGELOG.md',
      'GLOSSARY.md',
    ]) {
      assert.ok(packedPaths.includes(requiredPath), `missing packed file: ${requiredPath}`);
    }

    const manifestRaw = await readFile(
      path.join(consumerDir, 'node_modules', '@agent-nota', 'agents', 'package.json'),
      'utf8'
    );
    const manifest = JSON.parse(manifestRaw) as Record<string, unknown>;
    assert.equal(manifest.name, '@agent-nota/agents');
    assert.equal(manifest.license, 'MIT');
    assert.equal(manifest.private, undefined);
    assert.deepEqual(manifest.publishConfig, { access: 'public' });
    assert.deepEqual(manifest.repository, {
      type: 'git',
      url: 'git+https://github.com/agent-nota/agents.git',
    });
  });

  it('allows an ESM consumer to import the root entry, Merged dataset, By-vendor index, single Agent, and schemas', async () => {
    const smokeScriptPath = path.join(consumerDir, 'smoke.mjs');
    await writeFile(
      smokeScriptPath,
      [
        'import assert from "node:assert/strict";',
        'import { readFile } from "node:fs/promises";',
        'import { fileURLToPath } from "node:url";',
        'import agents from "@agent-nota/agents";',
        'import schema from "@agent-nota/agents/schema" with { type: "json" };',
        'import mergedDataset from "@agent-nota/agents/agents.json" with { type: "json" };',
        'import byVendor from "@agent-nota/agents/by-vendor.json" with { type: "json" };',
        'import claudeCode from "@agent-nota/agents/agents/claude-code.json" with { type: "json" };',
        'import codex from "@agent-nota/agents/agents/codex.json" with { type: "json" };',
        'import geminiCli from "@agent-nota/agents/agents/gemini-cli.json" with { type: "json" };',
        'import agentSchema from "@agent-nota/agents/schema/agent.schema.json" with { type: "json" };',
        'import agentsSchema from "@agent-nota/agents/schema/agents.schema.json" with { type: "json" };',
        'import byVendorSchema from "@agent-nota/agents/schema/by-vendor.schema.json" with { type: "json" };',
        '',
        'assert.deepEqual(agents, mergedDataset);',
        'assert.equal(agents.$schema, "./schema/agents.schema.json");',
        'assert.equal(byVendor.$schema, "./schema/by-vendor.schema.json");',
        'for (const [id, vendor, record] of [',
        '  ["claude-code", "anthropic", claudeCode],',
        '  ["codex", "openai", codex],',
        '  ["gemini-cli", "google", geminiCli],',
        ']) {',
        '  assert.equal(agents[id].id, id);',
        '  assert.ok(byVendor[vendor].includes(id));',
        '  assert.equal(record.$schema, "../schema/agent.schema.json");',
        '  assert.equal(record.id, id);',
        '}',
        'assert.equal(agentSchema.title, "Agent");',
        'assert.equal(schema.title, "Agent");',
        'assert.equal(agentsSchema.title, "Merged Dataset");',
        'assert.equal(byVendorSchema.title, "By-Vendor Index");',
        'assert.equal(agents["claude-code"].icon.color, "icons/claude-code/color.svg");',
        'const iconUrl = import.meta.resolve("@agent-nota/agents/icons/claude-code/color.svg");',
        'const iconContent = await readFile(fileURLToPath(iconUrl), "utf8");',
        'assert.match(iconContent, /<svg[\\s>]/i);',
        '',
      ].join('\n'),
      'utf8'
    );

    await runCommand(process.execPath, [smokeScriptPath], consumerDir);
  });

  it('compiles generated TypeScript declarations cleanly under tsc --noEmit', async () => {
    const tsconfigPath = path.join(consumerDir, 'tsconfig.json');
    const consumerTsPath = path.join(consumerDir, 'consumer.ts');

    await writeFile(
      tsconfigPath,
      `${JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2024',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            noUncheckedIndexedAccess: true,
            resolveJsonModule: true,
            skipLibCheck: false,
            noEmit: true,
          },
          include: ['consumer.ts'],
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    await writeFile(
      consumerTsPath,
      [
        'import agents, { type Agent, type ByVendorIndex, type Format, type Icon, type Location, type MergedDataset, type Scope } from "@agent-nota/agents";',
        'import mergedDataset from "@agent-nota/agents/agents.json" with { type: "json" };',
        'import byVendor from "@agent-nota/agents/by-vendor.json" with { type: "json" };',
        'import claudeCode from "@agent-nota/agents/agents/claude-code.json" with { type: "json" };',
        'import agentSchema from "@agent-nota/agents/schema/agent.schema.json" with { type: "json" };',
        '',
        'const dataset: MergedDataset = agents;',
        'const schemaPointer: string = dataset.$schema;',
        'const vendorIndex: ByVendorIndex = byVendor;',
        'const mergedSchemaPointer: string = mergedDataset.$schema;',
        'const singleAgentId: string = claudeCode.id;',
        'const schemaTitle: string = agentSchema.title;',
        '',
        'const entry = dataset["claude-code"];',
        'if (entry !== undefined && typeof entry !== "string") {',
        '  const agent: Agent = entry;',
        '  const vendorId: string = agent.identity.vendor.id;',
        '  const icon: Icon | undefined = agent.icon;',
        '  const firstLocation: Location | undefined = agent.skills?.locations[0];',
        '  if (firstLocation?.kind === "file") {',
        '    const format: Format = firstLocation.format;',
        '    void format;',
        '  } else if (firstLocation?.kind === "directory") {',
        '    const absentFormat: undefined = firstLocation.format;',
        '    void absentFormat;',
        '  }',
        '  void vendorId;',
        '  void icon;',
        '}',
        '',
        '// @ts-expect-error unknown Scope must be rejected',
        'const invalidScope: Scope = "workspace";',
        '',
        'const invalidDirectoryLocation: Location = {',
        '  scope: "user",',
        '  kind: "directory",',
        '  // @ts-expect-error directory Location must not allow format',
        '  format: "json",',
        '  paths: { default: "~/.claude/skills" },',
        '  surfaces: ["cli"],',
        '};',
        '',
        '// @ts-expect-error file Location must require format',
        'const invalidFileLocation: Location = {',
        '  scope: "user",',
        '  kind: "file",',
        '  paths: { default: "~/.claude.json" },',
        '  surfaces: ["cli"],',
        '};',
        '',
        'void [',
        '  schemaPointer,',
        '  vendorIndex,',
        '  mergedSchemaPointer,',
        '  singleAgentId,',
        '  schemaTitle,',
        '  invalidScope,',
        '  invalidDirectoryLocation,',
        '  invalidFileLocation,',
        '];',
        '',
      ].join('\n'),
      'utf8'
    );

    await runCommand(TSC_BIN, ['--project', tsconfigPath, '--noEmit'], consumerDir);
  });
});

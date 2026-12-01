import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, it } from 'node:test';
import { REPO_ROOT, cleanupTempDirs, makeClaudeCodeAgent, makeFixtureRoot, writeAgent, writeIcon } from './helpers.ts';

const execFileAsync = promisify(execFile);
const BUILD_SCRIPT = path.join(REPO_ROOT, 'scripts', 'build.ts');

interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

async function runBuildCli(args: string[]): Promise<CliResult> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [BUILD_SCRIPT, ...args], {
      cwd: REPO_ROOT,
    });
    return { exitCode: 0, stdout, stderr };
  } catch (error) {
    const execError = error as NodeJS.ErrnoException & {
      code?: number | string;
      stdout?: string;
      stderr?: string;
    };
    return {
      exitCode: typeof execError.code === 'number' ? execError.code : 1,
      stdout: execError.stdout ?? '',
      stderr: execError.stderr ?? '',
    };
  }
}

afterEach(cleanupTempDirs);

describe('build CLI', () => {
  it('checks a fixture root without creating dist', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /checked 1 agent file\(s\)/);
    assert.equal(result.stderr, '');
    await assert.rejects(access(path.join(fixture.rootDir, 'dist')));
  });

  it('writes artifacts only under the fixture root dist', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(fixture, makeClaudeCodeAgent());

    const result = await runBuildCli(['--root', fixture.rootDir]);

    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /built 1 agent\(s\) -> dist/);
    await access(path.join(fixture.rootDir, 'dist', 'agents.json'));
    await access(path.join(fixture.rootDir, 'dist', 'by-vendor.json'));
    await access(path.join(fixture.rootDir, 'dist', 'agents', 'claude-code.json'));
  });

  it('rejects a missing icon file', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({
        icon: { color: 'icons/claude-code/color.svg' },
      })
    );

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /\[ICON_NOT_FOUND\].*agent=claude-code.*path=\/icon\/color/);
  });

  it('rejects an icon path that escapes icons/', async () => {
    const fixture = await makeFixtureRoot();
    await writeFile(path.join(fixture.rootDir, 'outside.svg'), '<svg/>\n', 'utf8');
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({
        icon: { color: '../outside.svg' },
      })
    );

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /\[ICON_PATH_INVALID\].*agent=claude-code/);
  });

  it('rejects an icon path that points to a directory', async () => {
    const fixture = await makeFixtureRoot();
    await mkdir(path.join(fixture.iconsDir, 'claude-code', 'color.svg'), { recursive: true });
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({
        icon: { color: 'icons/claude-code/color.svg' },
      })
    );

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /\[ICON_NOT_FILE\].*agent=claude-code/);
  });

  it('rejects reusing an archived id and ignores malformed archive files', async () => {
    const fixture = await makeFixtureRoot();
    await writeFile(path.join(fixture.deprecatedDir, 'old-agent.json'), 'not json', 'utf8');
    await writeAgent(fixture, makeClaudeCodeAgent({ id: 'old-agent' }), 'old-agent.json');

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /\[ARCHIVED_ID_REUSED\].*agent=old-agent/);
  });

  it('tolerates a missing deprecated directory', async () => {
    const fixture = await makeFixtureRoot();
    await writeAgent(fixture, makeClaudeCodeAgent());
    await rm(fixture.deprecatedDir, { recursive: true, force: true });

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 0);
  });

  it('rejects unknown arguments, positionals, and empty --root', async () => {
    for (const args of [['--unknown'], ['validate'], ['--root', '']]) {
      const result = await runBuildCli(args);
      assert.equal(result.exitCode, 1, `expected failure for ${args.join(' ')}`);
      assert.match(result.stderr, /invalid arguments/);
    }
  });

  it('checks the real repository successfully', async () => {
    const result = await runBuildCli(['--check']);

    const agentCount = (await readdir(path.join(REPO_ROOT, 'agents'))).filter((file) => file.endsWith('.json')).length;

    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, new RegExp(`checked ${agentCount} agent file\\(s\\)`));
    assert.equal(result.stderr, '');
  });

  it('validates all three icon variants for the real exemplars', async () => {
    const fixture = await makeFixtureRoot();
    for (const variant of ['color', 'light', 'dark']) {
      await writeIcon(fixture, 'claude-code', variant);
    }
    await writeAgent(
      fixture,
      makeClaudeCodeAgent({
        icon: {
          color: 'icons/claude-code/color.svg',
          light: 'icons/claude-code/light.svg',
          dark: 'icons/claude-code/dark.svg',
        },
      })
    );

    const result = await runBuildCli(['--check', '--root', fixture.rootDir]);

    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /checked 1 agent file\(s\)/);
  });
});

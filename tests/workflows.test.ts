import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { parse } from 'yaml';

const WORKFLOWS_DIR = path.resolve(import.meta.dirname, '../.github/workflows');

interface WorkflowStep {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
  'continue-on-error'?: boolean;
}

interface WorkflowJob {
  if?: string;
  uses?: string;
  'runs-on'?: string;
  'continue-on-error'?: boolean;
  permissions?: Record<string, string>;
  outputs?: Record<string, string>;
  steps?: WorkflowStep[];
}

interface WorkflowDocument {
  name?: string;
  on?: string | string[] | Record<string, unknown>;
  permissions?: Record<string, string>;
  jobs?: Record<string, WorkflowJob>;
}

async function loadWorkflow(fileName: string): Promise<{ raw: string; doc: WorkflowDocument }> {
  const raw = await readFile(path.join(WORKFLOWS_DIR, fileName), 'utf8');
  const doc = parse(raw) as WorkflowDocument;
  return { raw, doc };
}

function getTriggers(onField: WorkflowDocument['on']): Record<string, unknown> {
  if (typeof onField === 'string') {
    return { [onField]: null };
  }
  if (Array.isArray(onField)) {
    return Object.fromEntries(onField.map((trigger) => [trigger, null]));
  }
  return onField ?? {};
}

function getAllSteps(doc: WorkflowDocument): Array<{ jobId: string; job: WorkflowJob; step: WorkflowStep }> {
  const result: Array<{ jobId: string; job: WorkflowJob; step: WorkflowStep }> = [];
  for (const [jobId, job] of Object.entries(doc.jobs ?? {})) {
    for (const step of job.steps ?? []) {
      result.push({ jobId, job, step });
    }
  }
  return result;
}

function assertNodePnpmSetup(steps: WorkflowStep[]): void {
  assert.equal(
    steps.some((step) => step.uses?.startsWith('actions/setup-node@')),
    true,
    'expected actions/setup-node'
  );
  assert.equal(
    steps.some((step) => step.uses?.startsWith('pnpm/action-setup@')),
    true,
    'expected pnpm/action-setup'
  );
  assert.equal(
    steps.some((step) => /\bpnpm\s+install\b.*--frozen-lockfile/.test(step.run ?? '')),
    true,
    'expected a frozen-lockfile install'
  );
}

function assertBlockingChecks(steps: WorkflowStep[], commands: string[]): void {
  for (const command of commands) {
    const matchingStep = steps.find((step) => (step.run ?? '').includes(command));
    assert.ok(matchingStep, `expected a step running "${command}"`);
    assert.notEqual(matchingStep['continue-on-error'], true);
    assert.doesNotMatch(matchingStep.run ?? '', /\|\|\s*true\b/);
  }
}

describe('GitHub Actions contribution guardrails', () => {
  it('runs format, lint, typecheck, data check, tests, and build as blocking CI checks', async () => {
    const { raw, doc } = await loadWorkflow('ci.yml');
    const triggers = getTriggers(doc.on);

    assert.equal('pull_request' in triggers, true);
    assert.equal('pull_request_target' in triggers, false);
    assert.equal('push' in triggers, true);
    assert.deepEqual(doc.permissions, { contents: 'read' });
    assert.doesNotMatch(raw, /pull_request_target/);

    const allSteps = getAllSteps(doc).map(({ step }) => step);
    assert.ok(allSteps.length > 0);
    for (const { job, step } of getAllSteps(doc)) {
      assert.notEqual(job['continue-on-error'], true);
      assert.notEqual(step['continue-on-error'], true);
      assert.doesNotMatch(step.run ?? '', /\b(npm|pnpm|changeset)\s+publish\b/);
    }

    assertNodePnpmSetup(allSteps);
    assertBlockingChecks(allSteps, [
      'pnpm run lint',
      'pnpm run format:check',
      'pnpm exec tsc --noEmit',
      'pnpm run check',
      'pnpm test',
      'pnpm run build',
    ]);
  });

  it('checks Links on a schedule as a non-blocking workflow without publishing', async () => {
    const { raw, doc } = await loadWorkflow('link-check.yml');
    const triggers = getTriggers(doc.on);

    assert.equal('schedule' in triggers, true);
    assert.equal('pull_request' in triggers, false);
    assert.equal('pull_request_target' in triggers, false);
    assert.deepEqual(doc.permissions, { contents: 'read' });
    assert.doesNotMatch(raw, /secrets\./);

    const schedules = triggers.schedule;
    assert.ok(Array.isArray(schedules) && schedules.length > 0);
    for (const entry of schedules as Array<{ cron?: string }>) {
      assert.equal((entry.cron ?? '').trim().split(/\s+/).length, 5);
    }

    const allSteps = getAllSteps(doc).map(({ step }) => step);
    assertNodePnpmSetup(allSteps);
    const linkCheckStep = allSteps.find((step) => (step.run ?? '').includes('pnpm check-links'));
    assert.ok(linkCheckStep, 'expected a step running "pnpm check-links"');
    assert.equal(linkCheckStep['continue-on-error'], true);
  });

  it('runs changesets action v2 on main, skips placeholder 0.0.0, and deploys Pages after publishing', async () => {
    const { doc } = await loadWorkflow('release.yml');
    const triggers = getTriggers(doc.on);
    const push = triggers.push as { branches?: string[] } | undefined;

    assert.deepEqual(push?.branches, ['main']);
    assert.deepEqual(doc.permissions, {});

    const jobs = doc.jobs ?? {};
    for (const jobId of ['select-mode', 'version', 'pack', 'publish', 'deploy-pages']) {
      assert.ok(jobs[jobId], `expected release job "${jobId}"`);
    }

    assert.equal(jobs['version']?.permissions?.contents, 'write');
    assert.equal(jobs['version']?.permissions?.['pull-requests'], 'write');
    assert.equal(jobs['publish']?.permissions?.['id-token'], 'write');
    assert.equal(jobs['deploy-pages']?.uses, './.github/workflows/pages.yml');

    const allSteps = getAllSteps(doc);
    const stepUses = (prefix: string) => allSteps.find(({ step }) => step.uses?.startsWith(prefix))?.step;

    assert.ok(stepUses('changesets/action/select-mode@v2'));
    assert.ok(stepUses('changesets/action/version@v2'));
    assert.ok(stepUses('changesets/action/pack@v2'));
    assert.ok(stepUses('changesets/action/publish@v2'));

    const versionStep = stepUses('changesets/action/version@v2');
    assert.equal(versionStep?.with?.['github-token'], '${{ secrets.CHANGESETS_TOKEN }}');

    assert.match(
      jobs['pack']?.if ?? '',
      /needs\.select-mode\.outputs\.mode == 'publish'.*package-version != '0\.0\.0'/
    );
    assert.doesNotMatch(JSON.stringify(doc), /NPM_TOKEN/);
  });

  it('deploys the site to Pages on tags, workflow_call, and manual dispatch', async () => {
    const { doc } = await loadWorkflow('pages.yml');
    const triggers = getTriggers(doc.on);
    const push = triggers.push as { tags?: string[] } | undefined;

    assert.deepEqual(push?.tags, ['@agent-nota/agents@*']);
    assert.equal('workflow_call' in triggers, true);
    assert.equal('workflow_dispatch' in triggers, true);
    assert.deepEqual(doc.permissions, {
      contents: 'read',
      pages: 'write',
      'id-token': 'write',
    });

    const allSteps = getAllSteps(doc).map(({ step }) => step);
    assertNodePnpmSetup(allSteps);
    assert.ok(allSteps.some((step) => step.uses?.startsWith('actions/configure-pages@')));
    assert.ok(allSteps.some((step) => step.uses?.startsWith('actions/upload-pages-artifact@')));
    assert.ok(allSteps.some((step) => step.uses?.startsWith('actions/deploy-pages@')));
    assert.ok(
      allSteps.some(
        (step) =>
          (step.run ?? '').includes('@agent-nota/agents-site') &&
          step.env?.SITE_BASE === '${{ steps.pages.outputs.base_path }}'
      )
    );
    assert.ok(
      allSteps.some(
        (step) => step.with?.path === 'site/dist' && step.uses?.startsWith('actions/upload-pages-artifact@')
      )
    );
  });

  it('checks the site workspace on path-filtered pushes and pull requests', async () => {
    const { doc } = await loadWorkflow('site-ci.yml');
    const triggers = getTriggers(doc.on);
    const push = triggers.push as { paths?: string[] } | undefined;
    const pullRequest = triggers.pull_request as { paths?: string[] } | undefined;

    for (const paths of [push?.paths, pullRequest?.paths]) {
      assert.ok(paths);
      for (const requiredPath of ['agents/**', 'icons/**', 'schema/**', 'scripts/**', 'site/**']) {
        assert.ok(paths.includes(requiredPath), `expected path filter ${requiredPath}`);
      }
    }

    assert.deepEqual(doc.permissions, { contents: 'read' });

    const allSteps = getAllSteps(doc).map(({ step }) => step);
    assertBlockingChecks(allSteps, [
      'pnpm --filter @agent-nota/agents-site run lint',
      'pnpm --filter @agent-nota/agents-site run format:check',
      'pnpm --filter @agent-nota/agents-site run typecheck',
      'pnpm --filter @agent-nota/agents-site run test',
      'pnpm --filter @agent-nota/agents-site run build',
    ]);
  });
});

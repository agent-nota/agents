import path from 'node:path';
import { checkLinks, type LinkCheckEntry, type LinkReference } from './lib/link-check.ts';
import { formatPipelineError } from './lib/pipeline.ts';

function formatReference(reference: LinkReference): string {
  return `${reference.agentId}.${reference.section}.links.${reference.field}`;
}

function formatFailure(entry: LinkCheckEntry): string {
  const reason = entry.status !== undefined ? `HTTP ${entry.status}` : (entry.error ?? 'unknown');
  const refs = entry.references.map(formatReference).join(', ');
  return `[LINK_CHECK_FAILED] ${entry.url} (${reason}) — ${refs}`;
}

async function main(): Promise<void> {
  if (process.argv.length > 2) {
    console.error('Usage: node scripts/check-links.ts');
    process.exitCode = 1;
    return;
  }

  const repoRoot = path.resolve(import.meta.dirname, '..');
  const result = await checkLinks({ rootDir: repoRoot });

  if (result.pipelineErrors.length > 0) {
    for (const error of result.pipelineErrors) {
      console.error(formatPipelineError(error));
    }
    process.exitCode = 1;
    return;
  }

  const passedCount = result.checkedCount - result.failedCount;
  console.log(`Checked ${result.checkedCount} unique Link(s): ${passedCount} ok, ${result.failedCount} failed.`);

  for (const entry of result.results) {
    if (!entry.ok) {
      console.error(formatFailure(entry));
    }
  }

  if (!result.ok) {
    process.exitCode = 1;
  }
}

await main();

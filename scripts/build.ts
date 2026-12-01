import path from 'node:path';
import { parseArgs } from 'node:util';
import { formatPipelineError, runPipeline } from './lib/pipeline.ts';

function parseCliArgs(argv: string[]): { checkOnly: boolean; root: string } {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        check: { type: 'boolean', default: false },
        root: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    });

    if (values.root !== undefined && values.root.trim() === '') {
      throw new Error('--root requires a non-empty directory path');
    }

    return {
      checkOnly: values.check,
      root: values.root ? path.resolve(values.root) : path.resolve(import.meta.dirname, '..'),
    };
  } catch (error) {
    console.error(`invalid arguments: ${(error as Error).message}`);
    process.exit(1);
  }
}

const { checkOnly, root } = parseCliArgs(process.argv.slice(2));

const result = await runPipeline({ rootDir: root, write: !checkOnly });

if (!result.ok || !result.artifacts) {
  for (const error of result.errors) {
    console.error(formatPipelineError(error));
  }
  process.exit(1);
}

const agentCount = Object.keys(result.artifacts.perAgent).length;
if (checkOnly) {
  console.log(`checked ${agentCount} agent file(s)`);
} else {
  console.log(`built ${agentCount} agent(s) -> ${path.relative(root, path.join(root, 'dist'))}`);
}

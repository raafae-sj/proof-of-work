#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { runChecks } from '../src/run.js';
import { formatTable } from '../src/format.js';

const USAGE = 'Usage: pow-check --config <file.json> [--json]';

function parseArgs(argv) {
  const args = { json: false, config: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--json') args.json = true;
    else if (argv[i] === '--config') args.config = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return args;
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.config) {
    console.log(USAGE);
    process.exit(args.help ? 0 : 2);
  }
  const config = JSON.parse(await readFile(args.config, 'utf8'));
  const results = await runChecks(config);
  console.log(args.json ? JSON.stringify(results, null, 2) : formatTable(results));
  process.exit(results.every((r) => r.ok) ? 0 : 1); // non-zero exit makes it usable in cron/CI/n8n
} catch (e) {
  console.error(`Error: ${e.message}\n${USAGE}`);
  process.exit(2);
}

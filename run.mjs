#!/usr/bin/env node
/**
 * research/run.mjs — Phase 6 entrypoint.
 *
 *   node research/run.mjs list                       — show all experiment ids
 *   node research/run.mjs run <id> [--<flag> ...]    — run one experiment
 *   node research/run.mjs all                        — run E1, E2, E3, E5, E6, E7 in sequence
 *                                                       (skips E4 + E8 unless their args are passed)
 *
 * Output: writes research/output/<id>.{csv,tex,json}. The CLI prints the
 * CSV to stdout too so you can pipe / redirect ad-hoc.
 *
 * Per-experiment flags (forwarded as `args`):
 *   E2 / E6  --window <hours> --api <baseUrl>
 *   E5       --deviceGB <GB>  --headroomGB <GB>
 *   E8       --sessionOn <id> --sessionOff <id>
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPERIMENTS, BY_ID } from './experiments/index.mjs';
import { toCsv, toLatex, toJson } from './emit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const OUT_DIR = resolve(HERE, 'output');
const PATHS = {
  summary: resolve(ROOT, 'benchmark/summary.json'),
  results: resolve(ROOT, 'benchmark/results.json'),
};

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      flags[a.slice(2)] = (argv[i + 1] && !argv[i + 1].startsWith('--')) ? argv[++i] : true;
    } else positional.push(a);
  }
  return { flags, positional };
}

function bold(s) { return process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s; }
function dim(s)  { return process.stdout.isTTY ? `\x1b[2m${s}\x1b[0m` : s; }

function ensureOutDir() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
}

async function runOne(id, args) {
  const exp = BY_ID[id];
  if (!exp) throw new Error(`Unknown experiment id: ${id}.  Known: ${EXPERIMENTS.map((e) => e.id).join(', ')}`);
  console.log(bold(`\n▶ ${exp.id} — ${exp.title}`));
  console.log(dim('  inputs: ' + exp.inputs.join(', ')));
  const ctx = { paths: PATHS, args };
  let result;
  try { result = await exp.build(ctx); }
  catch (err) { console.error(`  ✗ failed: ${err.message}`); return false; }
  ensureOutDir();
  const base = resolve(OUT_DIR, exp.id);
  const csv = toCsv(result.headers, result.rows);
  writeFileSync(`${base}.csv`, csv);
  writeFileSync(`${base}.tex`, toLatex(result.headers, result.rows, {
    caption: result.latexCaption,
    label: result.latexLabel,
    raw: result.rawColumns,
  }));
  writeFileSync(`${base}.json`, toJson(result.headers, result.rows, { id: exp.id, title: exp.title, ...(result.meta || {}) }));
  console.log(dim(`  → ${base}.csv  /  .tex  /  .json`));
  if (process.stdout.isTTY) process.stdout.write('\n' + csv + '\n');
  return true;
}

const { flags, positional } = parseArgs(process.argv.slice(2));
const [cmd, ...rest] = positional;

switch (cmd) {
  case 'list': {
    console.log(bold('Available experiments:'));
    for (const e of EXPERIMENTS) {
      console.log(`  ${bold(e.id)}  ${e.title}`);
      console.log(`        ${dim('inputs: ' + e.inputs.join(', '))}`);
    }
    break;
  }
  case 'run': {
    const id = rest[0];
    if (!id) { console.error('Usage: research/run.mjs run <id> [--flag ...]'); process.exit(1); }
    const ok = await runOne(id, flags);
    process.exit(ok ? 0 : 1);
  }
  case 'all': {
    const batch = ['E1', 'E2', 'E3', 'E5', 'E6', 'E7'];
    if (flags.sessionOn && flags.sessionOff) batch.push('E8');
    let allOk = true;
    for (const id of batch) {
      const ok = await runOne(id, flags);
      if (!ok) allOk = false;
    }
    console.log(`\n${allOk ? '✅' : '⚠'} batch complete — see research/output/`);
    process.exit(allOk ? 0 : 1);
  }
  default:
    console.log(`Usage:
  node research/run.mjs list
  node research/run.mjs run <id> [--<flag> ...]
  node research/run.mjs all [--window <h>] [--sessionOn <id> --sessionOff <id>]

  Experiments: ${EXPERIMENTS.map((e) => e.id).join(', ')}`);
}

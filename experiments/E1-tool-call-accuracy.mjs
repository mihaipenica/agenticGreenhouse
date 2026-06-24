/**
 * E1 — Tool-call accuracy per model
 *
 * For each model in benchmark/summary.json, report mean ± SD of the four
 * benchmark flags (Correct function / Args valid / Correct behaviour / No
 * oscillation/halluc) plus the overall row score. The table that anchors
 * the offline accuracy section of the paper.
 */
import { readFileSync, existsSync } from 'node:fs';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E1',
  title: 'Tool-call accuracy per model (offline)',
  inputs: ['benchmark/summary.json'],
  flags: [],
  async build({ paths }) {
    if (!existsSync(paths.summary)) throw new Error(`Missing ${paths.summary} — run \`npm run bench\``);
    const summary = JSON.parse(readFileSync(paths.summary, 'utf8'));
    const headers = ['Model', 'Func', 'Args', 'Behaviour', 'NoOsc', 'Row score', 'Runs'];
    const raw = new Set(['Func', 'Args', 'Behaviour', 'NoOsc', 'Row score']);
    const fmt = (cell) => `${pct(cell?.mean)} \\(\\pm\\) ${num(cell?.sd * 100, 1)}`;
    const rows = (summary.models || []).map((m) => ({
      Model:        m.id,
      Func:         fmt(m.totals?.func),
      Args:         fmt(m.totals?.args),
      Behaviour:    fmt(m.totals?.behaviour),
      NoOsc:        fmt(m.totals?.noosc),
      'Row score':  fmt(m.totals?.rowScore),
      Runs:         m.runs,
    }));
    return {
      headers, rows,
      rawColumns: raw,
      latexCaption: 'Offline tool-call accuracy per model — mean ± SD across all benchmark repeats (\\(n=runs\\)).',
      latexLabel: 'e1-tool-accuracy',
      meta: { source: paths.summary, generatedAt: new Date().toISOString() },
    };
  },
};

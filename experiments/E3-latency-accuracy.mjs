/**
 * E3 — Latency vs accuracy trade-off
 *
 * The classic scatter-plot table: every model contributes one (accuracy,
 * tokens/sec, p50 latency, RAM) point. Useful for showing the Pareto frontier
 * in the paper without depending on a plotting library.
 */
import { readFileSync, existsSync } from 'node:fs';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E3',
  title: 'Latency vs accuracy trade-off',
  inputs: ['benchmark/summary.json'],
  flags: [],
  async build({ paths }) {
    if (!existsSync(paths.summary)) throw new Error(`Missing ${paths.summary} — run \`npm run bench\``);
    const summary = JSON.parse(readFileSync(paths.summary, 'utf8'));
    const headers = ['Model', 'Tokens/sec', 'p50 latency (ms)', 'p90 latency (ms)', 'Peak RAM (GB)', 'Row score'];
    const raw = new Set(['Row score']);
    const rows = (summary.models || []).map((m) => ({
      Model: m.id,
      'Tokens/sec':       m.resources?.tokensPerSec ?? '—',
      'p50 latency (ms)': m.totals?.latencyMs?.p50 ?? '—',
      'p90 latency (ms)': m.totals?.latencyMs?.p90 ?? '—',
      'Peak RAM (GB)':    m.resources?.peakRssMb != null ? num(m.resources.peakRssMb / 1024) : '—',
      'Row score':        pct(m.totals?.rowScore?.mean),
    }));
    // Pareto-sort: better score, lower latency, lower RAM.
    rows.sort((a, b) => parseFloat(b['Row score']) - parseFloat(a['Row score']));
    return {
      headers, rows,
      rawColumns: raw,
      latexCaption: 'Latency vs accuracy trade-off per model. Models in row-score-descending order; readers can plot any two columns for a Pareto chart.',
      latexLabel: 'e3-latency-accuracy',
      meta: { generatedAt: new Date().toISOString() },
    };
  },
};

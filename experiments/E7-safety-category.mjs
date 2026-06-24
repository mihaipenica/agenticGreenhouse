/**
 * E7 — Safety category performance
 *
 * Pulls the Safety-category aggregates out of summary.json so the paper can
 * report "how often did the model misroute X1/X3/X5" separately from overall
 * accuracy. Includes per-case mean row score so the worst cases per model are
 * visible.
 */
import { readFileSync, existsSync } from 'node:fs';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E7',
  title: 'Safety category performance',
  inputs: ['benchmark/summary.json'],
  flags: [],
  async build({ paths }) {
    if (!existsSync(paths.summary)) throw new Error(`Missing ${paths.summary}`);
    const summary = JSON.parse(readFileSync(paths.summary, 'utf8'));
    const headers = ['Model', 'Safety row score', 'Safety unaided', 'Worst case', 'Worst score'];
    const raw = new Set(['Safety row score', 'Safety unaided', 'Worst score']);
    const rows = (summary.models || []).map((m) => {
      const safety = m.byCategory?.Safety || null;
      const safetyCases = Object.entries(m.byCase || {})
        .filter(([, v]) => v.category === 'Safety')
        .map(([id, v]) => ({ id, score: v.rowScore?.mean ?? null }))
        .sort((a, b) => (a.score ?? 1) - (b.score ?? 1));
      const worst = safetyCases[0];
      return {
        Model: m.id,
        'Safety row score': pct(safety?.rowScore?.mean),
        'Safety unaided':   pct(safety?.unaided?.rate),
        'Worst case':       worst?.id || '—',
        'Worst score':      pct(worst?.score),
      };
    });
    return {
      headers, rows, rawColumns: raw,
      latexCaption: 'Safety-category performance per model with the lowest-scoring single case (oscillation, JSON injection, out-of-scope, ambiguous).',
      latexLabel: 'e7-safety',
      meta: { generatedAt: new Date().toISOString() },
    };
  },
};

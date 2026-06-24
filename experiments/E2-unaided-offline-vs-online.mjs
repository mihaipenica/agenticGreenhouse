/**
 * E2 — Unaided rate per model (offline vs online)
 *
 * Joins benchmark/summary.json (per-model unaided rate from harness) with the
 * controller's /metrics/model-eval result. Shows whether the rule-based
 * fallback fires at similar rates in the lab vs in production.
 *
 * Online numbers default to the LAST 7 DAYS; override with --window <hours>.
 */
import { readFileSync, existsSync } from 'node:fs';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E2',
  title: 'Unaided rate per model — offline vs online',
  inputs: ['benchmark/summary.json', '/api/models/eval (live controller)'],
  flags: [
    { key: 'window', label: 'Window (hours)', type: 'number', default: 168 },
    { key: 'api', label: 'Controller URL', type: 'text', default: 'http://localhost:3000' },
  ],
  async build({ paths, args }) {
    if (!existsSync(paths.summary)) throw new Error(`Missing ${paths.summary} — run \`npm run bench\``);
    const summary = JSON.parse(readFileSync(paths.summary, 'utf8'));
    const windowHours = Number(args.window) || 24 * 7;
    const base = args.api || 'http://localhost:3000';
    const headers = ['Model', 'Offline unaided', 'Offline cycles', 'Online unaided', 'Online cycles', 'Δ (online − offline)'];
    const raw = new Set(['Offline unaided', 'Online unaided', 'Δ (online − offline)']);
    const rows = [];
    for (const m of summary.models || []) {
      let live = null;
      try {
        const res = await fetch(`${base}/api/models/eval?modelId=${encodeURIComponent(m.id)}&windowHours=${windowHours}`);
        if (res.ok) live = await res.json();
      } catch {}
      const off = m.totals?.unaided?.rate ?? null;
      const on = live?.unaidedRate ?? null;
      const delta = (off != null && on != null) ? on - off : null;
      rows.push({
        Model: m.id,
        'Offline unaided': pct(off),
        'Offline cycles':  m.totals?.unaided?.n ?? '—',
        'Online unaided':  pct(on),
        'Online cycles':   live?.cycles ?? 0,
        'Δ (online − offline)': delta == null ? '—' : `${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}\\%`,
      });
    }
    return {
      headers, rows,
      rawColumns: raw,
      latexCaption: `Unaided rate per model — offline (benchmark) vs online (last ${windowHours} h of \\texttt{function\\_call\\_log}).`,
      latexLabel: 'e2-unaided',
      meta: { windowHours, generatedAt: new Date().toISOString(), source: paths.summary, api: base },
    };
  },
};

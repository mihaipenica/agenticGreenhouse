/**
 * E6 — Offline vs online parity for the active model
 *
 * For the currently-active model only: prints both the offline benchmark
 * aggregates (row score, unaided, p50 latency) and the controller's online
 * /metrics/model-eval over the same fields, then their absolute differences.
 * This tells the paper how well the harness predicts production behaviour.
 */
import { readFileSync, existsSync } from 'node:fs';
import { loadActive } from '../../src/registry/store.js';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E6',
  title: 'Offline vs online parity (active model)',
  inputs: ['benchmark/summary.json', '/api/models/eval'],
  flags: [
    { key: 'window', label: 'Window (hours)', type: 'number', default: 168 },
    { key: 'api', label: 'Controller URL', type: 'text', default: 'http://localhost:3000' },
  ],
  async build({ paths, args }) {
    if (!existsSync(paths.summary)) throw new Error(`Missing ${paths.summary}`);
    const active = loadActive();
    if (!active?.id) throw new Error('No active model — run `npm run model:select -- <id>`');
    const summary = JSON.parse(readFileSync(paths.summary, 'utf8'));
    const m = (summary.models || []).find((x) => x.id === active.id);
    if (!m) throw new Error(`Active model "${active.id}" not in summary.json — re-bench`);
    const windowHours = Number(args.window) || 24 * 7;
    const base = args.api || 'http://localhost:3000';
    let live = null;
    try {
      const res = await fetch(`${base}/api/models/eval?modelId=${encodeURIComponent(active.id)}&windowHours=${windowHours}`);
      if (res.ok) live = await res.json();
    } catch {}

    const headers = ['Metric', 'Offline', 'Online', 'Δ (online − offline)'];
    const raw = new Set(['Offline', 'Online', 'Δ (online − offline)']);
    const pair = (label, off, on, isPct = true) => ({
      Metric: label,
      Offline: isPct ? pct(off) : (off == null ? '—' : num(off)),
      Online:  isPct ? pct(on)  : (on  == null ? '—' : num(on)),
      'Δ (online − offline)': (off == null || on == null) ? '—'
        : isPct
          ? `${on - off >= 0 ? '+' : ''}${((on - off) * 100).toFixed(1)}\\%`
          : `${on - off >= 0 ? '+' : ''}${num(on - off)}`,
    });
    const rows = [
      pair('Row score / called-any rate', m.totals?.rowScore?.mean, live?.calledAnyRate),
      pair('Unaided rate',                m.totals?.unaided?.rate,  live?.unaidedRate),
      pair('Args-valid rate',             m.totals?.args?.mean,     live?.argsValidRate),
      pair('p50 latency (ms)',            m.totals?.latencyMs?.p50, live?.latencyMs?.p50, false),
      pair('Mean context tokens',         null,                     live?.contextTokens?.mean, false),
    ];
    return {
      headers, rows, rawColumns: raw,
      latexCaption: `Offline (benchmark) vs online (last ${windowHours} h) for active model \\texttt{${active.id}}.`,
      latexLabel: 'e6-offline-online',
      meta: { activeId: active.id, windowHours, generatedAt: new Date().toISOString() },
    };
  },
};

/**
 * E5 — RAM budget vs accuracy
 *
 * From the model registry: scores.ramGB vs scores.accuracy with
 * scores.tokensPerSec as a third dimension. Tags each row as "fits / doesn't
 * fit" for a target device RAM (default 8 GB — Rubik Pi 3).
 */
import { loadRegistry } from '../../src/registry/store.js';
import { pct, num } from '../stats.mjs';

export default {
  id: 'E5',
  title: 'RAM budget vs accuracy (Rubik Pi 3 fit check)',
  inputs: ['models/registry.json'],
  flags: [
    { key: 'deviceGB', label: 'Device RAM (GB)', type: 'number', default: 8 },
    { key: 'headroomGB', label: 'Headroom (GB)', type: 'number', default: 1 },
  ],
  async build({ args }) {
    const deviceGB = Number(args.deviceGB) || 8;
    const headroomGB = Number(args.headroomGB) || 1;
    const entries = loadRegistry();
    const headers = ['Model', 'Quant', 'Build', 'Peak RAM (GB)', 'Row score', 'Tok/s', `Fits ${deviceGB}GB?`];
    const raw = new Set(['Row score']);
    const rows = entries
      .filter((e) => e.scores)
      .map((e) => {
        const need = e.scores.ramGB;
        const fits = need == null ? null : need + headroomGB <= deviceGB;
        return {
          Model: e.id,
          Quant: e.quant || '—',
          Build: e.buildTarget || '—',
          'Peak RAM (GB)': need ?? '—',
          'Row score': pct(e.scores.accuracy),
          'Tok/s': e.scores.tokensPerSec ?? '—',
          [`Fits ${deviceGB}GB?`]: fits == null ? '—' : (fits ? 'yes' : `no (over by ${num(need + headroomGB - deviceGB)} GB)`),
        };
      })
      .sort((a, b) => parseFloat(b['Row score']) - parseFloat(a['Row score']));
    return {
      headers, rows,
      rawColumns: raw,
      latexCaption: `Per-model RAM budget vs accuracy. \`\`Fits'' assumes ${deviceGB} GB device with ${headroomGB} GB headroom.`,
      latexLabel: 'e5-ram-accuracy',
      meta: { deviceGB, headroomGB, generatedAt: new Date().toISOString() },
    };
  },
};

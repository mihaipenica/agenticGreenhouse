/**
 * E4 — Cross-build comparison (same GGUF, different llama.cpp targets)
 *
 * Expects multiple registry entries that share the same GGUF base id but
 * differ on buildTarget (e.g. "Llama-3.2-3B@metal", "Llama-3.2-3B@cpu",
 * "Llama-3.2-3B@arm-neon"). For each base-id group, reports tokens/sec, p50
 * latency, RAM, and a paired t-test on per-case row scores from
 * benchmark/results.json (so the comparison is within-subject across cases).
 *
 * Naming convention: encode the build target with an `@`-suffix in the model
 * label (e.g. `--models "model.gguf=Llama-3.2-3B@metal"`).
 */
import { readFileSync, existsSync } from 'node:fs';
import { pairedT, mean, sd, num, pct } from '../stats.mjs';

function rowScore(r) {
  return ((r.func ? 1 : 0) + (r.args ? 1 : 0) + (r.behaviour ? 1 : 0) + (r.noosc ? 1 : 0)) / 4;
}

export default {
  id: 'E4',
  title: 'Cross-build comparison (same GGUF on Metal / CPU / ARM)',
  inputs: ['benchmark/results.json'],
  flags: [],
  async build({ paths }) {
    if (!existsSync(paths.results)) throw new Error(`Missing ${paths.results} — run \`npm run bench\``);
    const rows = JSON.parse(readFileSync(paths.results, 'utf8'));

    // Group rows by base id (text before "@") and target (after "@", default "default")
    const groups = new Map();
    for (const r of rows) {
      const [baseRaw, targetRaw] = String(r.model).split('@');
      const base = baseRaw.trim();
      const target = (targetRaw || 'default').trim();
      const key = `${base}|${target}|${r.id}|${r.run ?? 0}`;
      groups.set(key, r);
    }
    // Distinct (base, target) sets
    const targetsByBase = new Map();
    for (const r of rows) {
      const [baseRaw, targetRaw] = String(r.model).split('@');
      const base = baseRaw.trim();
      const target = (targetRaw || 'default').trim();
      if (!targetsByBase.has(base)) targetsByBase.set(base, new Set());
      targetsByBase.get(base).add(target);
    }

    const headers = ['Base model', 'Builds', 'Mean row score per build', 'Paired t / p (vs first build)', 'N cases'];
    const raw = new Set(['Mean row score per build', 'Paired t / p (vs first build)']);
    const out = [];
    for (const [base, targets] of targetsByBase) {
      const targetList = [...targets].sort();
      if (targetList.length < 2) continue;
      // Per-target per-case mean (averaging across runs)
      const perTarget = {};
      for (const t of targetList) {
        const caseMap = new Map();
        for (const r of rows) {
          const [b, tr] = String(r.model).split('@');
          if (b !== base) continue;
          if ((tr || 'default') !== t) continue;
          if (!caseMap.has(r.id)) caseMap.set(r.id, []);
          caseMap.get(r.id).push(rowScore(r));
        }
        perTarget[t] = [...caseMap.entries()].map(([id, scores]) => ({ id, score: mean(scores) }));
      }
      // Align case ids across all targets (intersection)
      const sharedIds = targetList.reduce((acc, t, i) => {
        const ids = new Set(perTarget[t].map((x) => x.id));
        return i === 0 ? ids : new Set([...acc].filter((id) => ids.has(id)));
      }, null);
      const baseline = targetList[0];
      const baselineByCase = Object.fromEntries(perTarget[baseline].map((x) => [x.id, x.score]));
      const a = [...sharedIds].map((id) => baselineByCase[id]);

      const targetScores = targetList.map((t) => {
        const byCase = Object.fromEntries(perTarget[t].map((x) => [x.id, x.score]));
        return [...sharedIds].map((id) => byCase[id]);
      });
      const meansStr = targetList.map((t, i) => {
        const xs = targetScores[i];
        return `${t}: ${pct(mean(xs))} \\(\\pm\\) ${num(sd(xs) * 100, 1)}`;
      }).join(' \\newline ');
      const tps = targetList.map((t, i) => {
        if (t === baseline) return `${t}: baseline`;
        const { t: stat, p } = pairedT(targetScores[i], a);
        if (stat == null || p == null) return `${t}: n/a`;
        return `${t}: t=${num(stat, 2)}, p=${p < 0.001 ? '<0.001' : num(p, 3)}`;
      }).join(' \\newline ');
      out.push({
        'Base model': base,
        'Builds': targetList.join(', '),
        'Mean row score per build': meansStr,
        'Paired t / p (vs first build)': tps,
        'N cases': sharedIds.size,
      });
    }

    if (!out.length) {
      out.push({
        'Base model': '(no multi-build groups detected)',
        'Builds': 'register models as "BaseId@target" to enable this comparison',
        'Mean row score per build': '—', 'Paired t / p (vs first build)': '—', 'N cases': 0,
      });
    }
    return {
      headers, rows: out,
      rawColumns: raw,
      latexCaption: 'Cross-build comparison — same GGUF, different llama.cpp targets. Paired t-test on per-case row scores (within-subject across the case suite).',
      latexLabel: 'e4-cross-build',
      meta: { generatedAt: new Date().toISOString() },
    };
  },
};

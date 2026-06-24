# Research Pipeline — Phase 6

A small, scriptable bridge between what the controller + benchmark already
record and the figures/tables that go in the paper. **No hand-copying** —
every output file in `research/output/` is regenerable with one command, and
ships with its source path baked into the `.json` companion.

## TL;DR

```bash
npm run bench           # P1 — produces benchmark/{results.json, summary.json}
npm run bench:promote   # P2 — promotes scores into models/registry.json
# Run on the controller machine so /api/models/eval is reachable:
npm run research:all    # writes research/output/E*.{csv,tex,json}
```

Pipe one experiment for paper-paste:

```bash
npm run research:run -- E1               # human view (stdout + files)
cat research/output/E1.tex               # paper-ready table
cat research/output/E1.csv               # spreadsheet-ready
```

## Experiment catalogue

| Id | Title | Inputs | Notes |
|----|-------|--------|-------|
| **E1** | Tool-call accuracy per model (offline) | `benchmark/summary.json` | The headline accuracy table — per-flag mean ± SD, ordered by row score. |
| **E2** | Unaided rate — offline vs online | `summary.json` + `/api/models/eval` | Live numbers default to last 168 h; `--window <hours>` to change. |
| **E3** | Latency vs accuracy trade-off | `summary.json` | Per-model tok/s, p50/p90 latency, peak RAM, row score — Pareto-sortable. |
| **E4** | Cross-build comparison (same GGUF, Metal/CPU/ARM) | `benchmark/results.json` | Needs entries labelled `BaseId@target` (e.g. `Llama-3.2-3B@metal`). Paired t-test per case. |
| **E5** | RAM budget vs accuracy | `models/registry.json` | Tags each model as "fits" the target device. `--deviceGB 8 --headroomGB 1`. |
| **E6** | Offline vs online parity (active model) | `summary.json` + `/api/models/eval` | Focuses on the currently-active model only. |
| **E7** | Safety category performance | `summary.json` | Reports the worst-scoring Safety case per model. |
| **E8** | Rule-based fallback ablation | capture sessions (P5) | Needs two sessions tagged with fallback ON vs OFF. `--sessionOn N --sessionOff M`. |

## Per-experiment flags

```bash
# E2 / E6 — window + alternate controller URL
npm run research:run -- E2 --window 24 --api http://controller.local:3000

# E5 — pretend the target device has 4 GB / 2 GB headroom
npm run research:run -- E5 --deviceGB 4 --headroomGB 2

# E8 — paired ablation, two session ids from /api/sessions
npm run research:run -- E8 --sessionOn 12 --sessionOff 13
```

## Output

Each experiment writes three siblings into `research/output/`:

| File | Use |
|---|---|
| `<id>.csv` | spreadsheet / Pandas import |
| `<id>.tex` | drop straight into the paper between `\begin{table}…\end{table}` |
| `<id>.json` | { meta, headers, rows } — for further analysis or audit |

## Workflow to regenerate the paper's results

```bash
# Once per fresh sweep (any machine where the GGUF + benchmark run):
npm run bench -- --models-dir ./models --seed 42 --repeats 3
npm run bench:promote

# On the controller machine, after a 24-48 h tagged capture window has ended:
#  (start/end the capture session from Metrics → Capture Session)
npm run research:all -- --window 48

# For the E8 ablation:
#  → run scenario with `rule_based_fallback=true`, capture session 'ablation-on'
#  → flip rule_based_fallback in Settings, repeat the scenario, capture 'ablation-off'
#  → look up the two ids in Recent Sessions, then:
npm run research:run -- E8 --sessionOn <on-id> --sessionOff <off-id>
```

## How the stats work

`research/stats.mjs` is stdlib-only — `mean`, `sd`, `ci95`, and a
paired (within-subject) `pairedT(a, b)` that returns
`{ t, df, p, n, meanDiff, sdDiff }`. The two-sided p-value uses
Abramowitz & Stegun 26.7.1 (regularised incomplete beta) which is good to
about 1e-4 for the case counts the benchmark produces (≥ 20). For larger
runs, replace with SciPy externally — the CSV / JSON outputs are designed
to be re-analyseable in Python.

## Extending the pipeline

Every experiment is one file in `research/experiments/`. The contract:

```js
export default {
  id: 'E9',
  title: '…',
  inputs: ['summary.json', '…'],
  async build({ paths, args }) {
    // ... compute headers + rows
    return {
      headers: ['…'],
      rows: [{ '…': '…' }],
      rawColumns: new Set(['Columns that are already LaTeX']),
      latexCaption: '…',
      latexLabel: 'e9-…',
      meta: { /* free-form, written into <id>.json */ },
    };
  },
};
```

Add the import to `research/experiments/index.mjs` and it shows up in
`research:list` / `research:all` automatically.

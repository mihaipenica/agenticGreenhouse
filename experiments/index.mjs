/**
 * Registry of E1–E8 experiments. Each module exports:
 *   id          — short code (E1, E2, ...)
 *   title       — human label used in tables and the CLI help
 *   inputs      — which data sources it reads (for the README + the CLI dry-run)
 *   build(ctx)  — async function returning { headers, rows, meta, latexCaption, latexLabel, rawColumns? }
 *
 * `ctx` is { paths, args } — see research/run.mjs for what's in it.
 */
import e1 from './E1-tool-call-accuracy.mjs';
import e2 from './E2-unaided-offline-vs-online.mjs';
import e3 from './E3-latency-accuracy.mjs';
import e4 from './E4-cross-build.mjs';
import e5 from './E5-ram-vs-accuracy.mjs';
import e6 from './E6-offline-vs-online.mjs';
import e7 from './E7-safety-category.mjs';
import e8 from './E8-fallback-ablation.mjs';

export const EXPERIMENTS = [e1, e2, e3, e4, e5, e6, e7, e8];
export const BY_ID = Object.fromEntries(EXPERIMENTS.map((e) => [e.id, e]));

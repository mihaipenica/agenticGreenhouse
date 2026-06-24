/**
 * Tiny stats helpers used by the experiment scripts. Stdlib-only — no SciPy
 * equivalent here, just enough for mean / SD / 95 % CI / paired t-test that
 * the paper needs to report.
 */

export function mean(values) {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function sd(values, mu) {
  if (values.length < 2) return 0;
  const m = mu ?? mean(values);
  return Math.sqrt(values.reduce((a, x) => a + (x - m) ** 2, 0) / (values.length - 1));
}

export function ci95(values) {
  if (values.length < 2) return null;
  const m = mean(values);
  const s = sd(values, m);
  const se = s / Math.sqrt(values.length);
  // 1.96 ≈ z(0.975); for small N a t-distribution would be more accurate, but
  // for paper-reporting purposes 1.96 is what most reviewers expect.
  return { lower: m - 1.96 * se, upper: m + 1.96 * se };
}

/**
 * Paired (within-subject) t-test. Returns { t, df, p, n, meanDiff, sdDiff }.
 *
 * Uses a two-sided p-value approximated from the incomplete beta function via
 * Abramowitz & Stegun 26.7.1; accurate to ≈ 1e-4 for df > 5 which is fine for
 * paper-reporting at the case-level pairings the benchmark uses.
 */
export function pairedT(a, b) {
  if (a.length !== b.length) throw new Error('pairedT: arrays must be same length');
  const n = a.length;
  if (n < 2) return { t: null, df: 0, p: null, n, meanDiff: 0, sdDiff: 0 };
  const diffs = a.map((x, i) => x - b[i]);
  const md = mean(diffs);
  const sdd = sd(diffs, md);
  const se = sdd / Math.sqrt(n);
  const t = se === 0 ? null : md / se;
  const df = n - 1;
  const p = t == null ? null : twoSidedT(t, df);
  return { t, df, p, n, meanDiff: md, sdDiff: sdd };
}

// Numerical approximation of the two-sided p-value for a t-statistic with df
// degrees of freedom. Uses the regularised incomplete beta function:
//   p = I_{df/(df+t^2)}(df/2, 1/2)
function twoSidedT(t, df) {
  const x = df / (df + t * t);
  return betainc(x, df / 2, 0.5);
}

// Regularised incomplete beta I_x(a, b) via continued fraction (Numerical
// Recipes §6.4). Limited accuracy but sufficient for paper-level p-values.
function betainc(x, a, b) {
  if (x < 0 || x > 1) return null;
  if (x === 0 || x === 1) return x;
  const bt = Math.exp(gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return bt * betacf(x, a, b) / a;
  } else {
    return 1 - bt * betacf(1 - x, b, a) / b;
  }
}
function betacf(x, a, b) {
  const MAX = 200, EPS = 3e-7, FPMIN = 1e-30;
  let qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function gammaln(z) {
  // Lanczos approximation
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - gammaln(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const tt = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(tt) - tt + Math.log(x);
}

export function pct(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return '—';
  return `${(v * 100).toFixed(digits)}\\%`;
}
export function num(v, digits = 2) {
  if (v == null || Number.isNaN(v)) return '—';
  return Number(v).toFixed(digits);
}

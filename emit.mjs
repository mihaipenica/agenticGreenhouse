/**
 * Table emitters — CSV, LaTeX `tabular`, and a JSON dump.
 * Used by every experiment script so output format is consistent.
 */

function escapeCsv(v) {
  if (v == null) return '';
  const s = typeof v === 'string' ? v : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function escapeLatex(s) {
  if (s == null) return '';
  return String(s)
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/[&%$#_{}]/g, (m) => `\\${m}`)
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

/**
 * rows = [{ col1, col2, ... }, ...]; headers preserves column order.
 */
export function toCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsv(r[h])).join(','));
  }
  return lines.join('\n') + '\n';
}

/**
 * `tabular` body with a sane default column spec ("l" for first col, "r" for
 * rest). caption + label become a wrapping `\table`. Numbers passed through
 * `valueFormatters` keep their LaTeX escaping (so `\%` survives).
 */
export function toLatex(headers, rows, { caption, label, columnSpec, raw } = {}) {
  const spec = columnSpec || ('l' + 'r'.repeat(headers.length - 1));
  const head = headers.map((h) => `\\textbf{${escapeLatex(h)}}`).join(' & ') + ' \\\\';
  const body = rows.map((r) => headers.map((h) => {
    const v = r[h];
    if (raw && raw.has(h)) return v == null ? '—' : String(v); // already-LaTeX
    return escapeLatex(v);
  }).join(' & ') + ' \\\\').join('\n  ');
  const inner = [
    `\\begin{tabular}{${spec}}`,
    '  \\toprule',
    `  ${head}`,
    '  \\midrule',
    `  ${body}`,
    '  \\bottomrule',
    '\\end{tabular}',
  ].join('\n');
  if (!caption && !label) return inner + '\n';
  return [
    '\\begin{table}[t]',
    '  \\centering',
    inner.split('\n').map((l) => '  ' + l).join('\n'),
    // Captions often contain inline math (\(n=runs\), \texttt{...}); pass
    // through verbatim — the experiment author is responsible for LaTeX in
    // the caption string they hand us.
    caption ? `  \\caption{${caption}}` : null,
    label ? `  \\label{tab:${label}}` : null,
    '\\end{table}',
    '',
  ].filter(Boolean).join('\n');
}

export function toJson(headers, rows, meta = {}) {
  return JSON.stringify({ ...meta, headers, rows }, null, 2) + '\n';
}

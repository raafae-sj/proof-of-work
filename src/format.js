const pad = (s, n) => String(s).padEnd(n);

/** Render results as a plain-text table with a one-line summary. */
export function formatTable(results) {
  const nameW = Math.max(4, ...results.map((r) => r.name.length));
  const lines = [`${pad('', 2)}${pad('NAME', nameW)}  ${pad('TYPE', 4)}  ${pad('TIME', 7)}  DETAIL`];
  for (const r of results) {
    lines.push(`${r.ok ? '✓' : '✗'} ${pad(r.name, nameW)}  ${pad(r.type, 4)}  ${pad(r.ms + 'ms', 7)}  ${r.detail}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  lines.push('', failed ? `${failed} of ${results.length} checks failed` : `All ${results.length} checks passed`);
  return lines.join('\n');
}

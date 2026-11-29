// Formula board: group every formula the teacher used by its name, and link each use to the moment.
export const TYPE_LABEL = { definition: 'Introduced', rearranged: 'Rearranged', example: 'Worked example', unit: 'Units' };
export const pick = (m, lang) => (typeof m === 'string' ? m : m?.[lang] || m?.en || '');

/** Written formula in plain text (used when the AI is not available). */
export function detectFormula(text) {
  const m = String(text || '').match(/\b[A-Za-z](?:_\w+)?\s*=\s*[\w\s×*/+\-().²·]{1,40}/);
  if (!m) return null;
  const expr = m[0].replace(/\s+/g, ' ').trim();
  return { expr, name: expr, type: 'definition', vars: [], result: null };
}

export function formulaBoard(segments) {
  const fams = new Map();
  for (const s of segments) {
    const f = s.formula;
    if (!f || s.unclear) continue;
    const key = String(f.name || f.expr).toLowerCase();
    if (!fams.has(key)) fams.set(key, { key, name: f.name || f.expr, expr: null, vars: [], uses: [] });
    const fam = fams.get(key);
    if (!fam.expr && f.type === 'definition') fam.expr = f.expr;
    if (!fam.vars.length && f.vars?.length) fam.vars = f.vars;
    fam.uses.push({ segId: s.id, t: s.t, type: f.type, expr: f.expr, result: f.result });
  }
  return [...fams.values()].map((f) => ({ ...f, expr: f.expr || f.uses[0].expr }));
}

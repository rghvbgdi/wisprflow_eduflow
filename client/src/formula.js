// Formula board: group every formula the teacher used by its name, and link each use to the moment.
export const TYPE_LABEL = { definition: 'Introduced', repeat: 'Said again', rearranged: 'Rearranged', example: 'Worked example', unit: 'Units' };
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
    const again = f.type === 'definition' && fam.uses.some((u) => u.type === 'definition');
    fam.uses.push({ segId: s.id, t: s.t, type: again ? 'repeat' : f.type, expr: f.expr, result: f.result });
  }
  return [...fams.values()].map((f) => ({ ...f, expr: f.expr || f.uses[0].expr }));
}

/* Homework, tests, deadlines and "important for the exam": caught from what the teacher says. */
export const NOTICE_LABEL = { homework: 'Homework', test: 'Test', deadline: 'Deadline', important: 'Important for exam' };
const NOTICE_RE = /(home ?work|assignment|गृहकार्य|होमवर्क|\btest\b|exam|परीक्षा|टेस्ट|deadline|submit|important|ज़रूरी|जरूरी)/i;
/** Keyword fallback, used only when the AI is not available. */
export function detectNotice(text) {
  const m = String(text || '').match(NOTICE_RE);
  if (!m) return null;
  const w = m[1].toLowerCase();
  const type = /test|exam|परीक्षा|टेस्ट/.test(w) ? 'test' : /deadline|submit/.test(w) ? 'deadline' : /important|ज़रूरी|जरूरी/.test(w) ? 'important' : 'homework';
  return { type, text: String(text).slice(0, 160) };
}

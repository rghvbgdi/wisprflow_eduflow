// Term protection: pull out formulas, numbers+units, names and glossary terms that
// must stay in their original form, and verify they survived translation.

const FORMULA = /\b[A-Za-z](?:_\w+)?\s*=\s*[\w\s×*\/+\-()²]+/g;
const NUM_UNIT = /\b\d+(?:\.\d+)?\s?(?:kg|km|cm|mm|m\/s²|m\/s2|m\/s|N|J|W|V|A|Hz|g|m|s)(?![A-Za-z²])/g;
const NAME = /(?<=[\s,;(])[A-Z][a-z]+(?:'s)?(?:\s[A-Z][a-z]+)?/g;

export function extractProtected(text, glossary = []) {
  const found = new Map();
  const add = (s) => {
    s = s.trim().replace(/\s+/g, ' ');
    if (s.length >= 2) found.set(s.toLowerCase(), s);
  };
  const t = String(text || '');
  for (const g of glossary) {
    if (g && t.toLowerCase().includes(g.toLowerCase())) add(g);
  }
  for (const m of t.matchAll(FORMULA)) {
    const f = m[0].trim();
    if (/[=]/.test(f) && f.length <= 30) add(f);
  }
  for (const m of t.matchAll(NUM_UNIT)) add(m[0]);
  for (const m of t.matchAll(NAME)) {
    if (!/^(The|So|And|But|Now|This|That|Good|Hello)$/.test(m[0])) add(m[0]);
  }
  // drop entries fully contained in a longer entry
  const arr = [...found.values()];
  return arr.filter((a) => !arr.some((b) => b !== a && b.toLowerCase().includes(a.toLowerCase())));
}

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[×x*]/g, '*')
    .replace(/m\/s2/g, 'm/s²')
    .replace(/\s+/g, '');

/** Returns the protected items that are NOT present in the output text. */
export function missingProtected(output, protectedList) {
  const o = norm(output);
  return protectedList.filter((p) => !o.includes(norm(p)));
}

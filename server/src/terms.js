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

/** Only formulas and numbers-with-units: things a translation must never change. */
export function hardTerms(text) {
  const t = String(text || '');
  const out = new Set();
  for (const m of t.matchAll(FORMULA)) { const f = m[0].trim(); if (f.length <= 30) out.add(f.replace(/\s+/g, ' ')); }
  for (const m of t.matchAll(NUM_UNIT)) out.add(m[0].trim());
  return [...out];
}

// Digits in any Indian script -> ASCII, so "५" and "5" compare equal.
const DIGIT_BASES = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];
export function asciiDigits(s) {
  return String(s || '').replace(/[\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f]/g, (c) => {
    const code = c.charCodeAt(0);
    const base = DIGIT_BASES.find((b) => code >= b && code <= b + 9);
    return String(code - base);
  });
}

/** Numbers in the original that are missing from a translation (the one thing a translation must never change). */
export function lostNumbers(original, translation) {
  const nums = [...new Set(asciiDigits(original).match(/\d+(?:\.\d+)?/g) || [])];
  const t = asciiDigits(translation);
  return nums.filter((n) => !new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}($|[^\\d])`).test(t));
}

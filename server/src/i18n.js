// UI translation: the whole interface follows the student's language (everything except the teacher's own words).
// The browser sends the English interface strings it is showing; we translate them in batches and cache them.
import { chatJSON, hasKey } from './groq.js';
import { LANG_NAMES } from './ai.js';

const cache = new Map(); // `${lang}|${english}` -> translated
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const SYSTEM = (lang) => `You translate the user interface of an education app into ${LANG_NAMES[lang]}. You get a JSON array "strings" of short English UI texts. Return JSON {"out": [...]} with EXACTLY the same number of items, in the same order, each translated naturally and briefly for a school student.
Rules: keep placeholders like {n} or {page} exactly as they are; keep numbers, symbols, formulas, units, "EduFlow", "NCERT", "AI", "F = m × a" and page/chapter numbers unchanged; keep proper nouns, the words "Crew" and "Conductor", agent names such as "Class Agent", "Book Agent", "Verifier Agent", "Language Agent", "Notes Agent", and keyboard keys (like I) in Latin; keep scientific terms in English with the ${LANG_NAMES[lang].split(' ')[0]} word beside them only if the English text already has brackets; do not add explanations; if a text is already a number or symbol, return it unchanged.`;

export async function translateUi({ lang, strings }) {
  if (!LANG_NAMES[lang] || lang === 'en') return {};
  const list = [...new Set((Array.isArray(strings) ? strings : []).map(clean).filter((s) => s && s.length <= 220))].slice(0, 160);
  const out = {};
  const todo = [];
  for (const s of list) { const hit = cache.get(`${lang}|${s}`); if (hit) out[s] = hit; else todo.push(s); }
  if (!todo.length || !hasKey()) return out;
  for (let i = 0; i < todo.length; i += 50) {
    const chunk = todo.slice(i, i + 50);
    try {
      const r = await chatJSON(SYSTEM(lang), { strings: chunk }, { temperature: 0.1 });
      const arr = Array.isArray(r.out) ? r.out : [];
      if (arr.length !== chunk.length) continue; // never mis-align translations
      chunk.forEach((s, j) => { const t = clean(arr[j]); if (t) { cache.set(`${lang}|${s}`, t); out[s] = t; } });
    } catch (e) { console.warn('[i18n] batch failed:', e.status || e.message); }
  }
  return out;
}

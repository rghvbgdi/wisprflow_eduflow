// The crew. Each agent wraps an existing capability behind one contract: run(ctx) -> { status, summary, data }.
import { answer as classAnswer } from '../qa.js';
import { askGuarded } from '../rag/guarded.js';
import { adaptAnswer } from '../rag/agent2.js';
import { makeDiagram } from '../diagram.js';
import { hasKey } from '../groq.js';

export const AGENTS = {
  conductor: { id: 'conductor', name: 'Conductor', role: 'Plans the work and merges the results' },
  class: { id: 'class', name: 'Class Agent', role: 'Remembers what the teacher said' },
  book: { id: 'book', name: 'Book Agent', role: 'Finds it in your textbook' },
  visual: { id: 'visual', name: 'Visual Agent', role: 'Draws it' },
  language: { id: 'language', name: 'Language Agent', role: 'Explains it in your language' },
};
const LANG = { en: 'English', hi: 'Hindi', mr: 'Marathi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi' };

export async function runClass({ question, segments, nowT }) {
  const a = await classAnswer({ question, segments, lang: 'en', nowT, general: false });
  if (a.clarify) return { status: 'ok', summary: 'Needs one more detail from you', data: { ...a, clarify: a.clarify } };
  const byId = new Map(segments.map((s) => [String(s.id), s]));
  const lines = (a.citations || []).map((c) => byId.get(String(c.segId))).filter(Boolean);
  const first = a.citations?.[0];
  return {
    status: a.found ? 'ok' : 'warn',
    summary: a.found ? `Found it in class${first ? ` at ${first.time}` : ''}` : 'The teacher has not covered this',
    data: { ...a, lines, calls: a.via === 'rules' || !hasKey() ? 0 : 1 },
  };
}

export async function runBook({ question, scope }) {
  const r = await askGuarded({ question, lang: 'en', scope });
  if (r.error) return { status: 'error', summary: r.message || 'Could not search the book', data: r };
  const c = r.citations?.[0];
  if (r.inBook && r.text) return { status: 'ok', summary: `Found it: ${c ? `Ch ${c.chapterNumber}${c.sectionNumber ? ` · §${c.sectionNumber}` : ''} · p. ${c.printedPage || c.page}` : 'in the book'}${r.cached ? ' (cached)' : ''}`, data: { ...r, calls: r.cached ? 0 : 1 } };
  if (r.inBook) return { status: 'warn', summary: 'Passages only (no AI answer)', data: r };
  return { status: 'warn', summary: 'Not in the textbook', data: r };
}

export async function runVisual({ question, text, lang = 'en' }) {
  const d = await makeDiagram({ text, context: [question], lang });
  if (!d || d.type === 'none') return { status: 'warn', summary: d?.reason || 'Nothing to draw here', data: { diagram: null } };
  return { status: 'ok', summary: `Drew a ${String(d.type).replace('_', ' ')} diagram`, data: { diagram: d, calls: 1 } };
}

export async function runLanguage({ question, text, citations, lang }) {
  if (lang === 'en') return { status: 'skipped', summary: 'Already in English', data: { text, language: 'English' } };
  const r = await adaptAnswer({ question, answer: text, citations, language: LANG[lang] || 'English' });
  if (r.error) return { status: 'error', summary: r.message, data: r };
  return { status: 'ok', summary: `Explained in ${r.language}${r.cached ? ' (cached)' : ''}`, data: { ...r, calls: r.cached ? 0 : 1 } };
}

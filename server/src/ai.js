// AI features built on the Groq adapter: live translation, term meanings, "I'm lost", end-of-class recap.
// Every function has a no-AI fallback or a clear error, so the app never pretends.
import { chatJSON, hasKey } from './groq.js';
import { hardTerms, lostNumbers, extractProtected, asciiDigits } from './terms.js';
import { GLOSSARY } from './seed.js';
import { clip } from './util.js';

// the script is part of the name on purpose: "Hindi" alone tends to come back romanised ("mujhe chahiye"), which is not Hindi
export const LANG_NAMES = { en: 'English', hi: 'Hindi (Devanagari script)', mr: 'Marathi (Devanagari script)', bn: 'Bengali (Bengali script)', ta: 'Tamil (Tamil script)', te: 'Telugu (Telugu script)', gu: 'Gujarati (Gujarati script)', kn: 'Kannada (Kannada script)', ml: 'Malayalam (Malayalam script)', pa: 'Punjabi (Gurmukhi script)' };
const SPEAKER = { hinglish: 'a mix of Hindi and English (code-switching inside sentences)', en: 'English (Indian accent)', hi: 'Hindi' };
const okLangs = (to) => [...new Set((Array.isArray(to) ? to : [to]).filter((l) => LANG_NAMES[l]))].slice(0, 3);

const TRANSLATE_SYS = (from, langs) => `You turn live classroom speech into clear text for learners in India. The teacher speaks ${SPEAKER[from] || SPEAKER.hinglish}. The text comes from live speech recognition, which often writes English words in Devanagari and sometimes mishears words.
For EACH item return:
- "clean": EVERY word the teacher said, in the same order. Do not drop, summarise or replace words. Only (1) rewrite English words that were written in Devanagari into Latin script, (2) keep Hindi words in Devanagari, (3) fix a misheard technical word only when the context makes it certain, (4) write numbers as digits. Spoken words stay words: "force equals mass into acceleration" stays as words; write a formula with symbols only if the teacher literally read out the symbols (e.g. "F equals m into a" -> "F = m × a").
  Example: "फोर्स इक्वल्स मास इनटू एक्सीलरेशन यानी एफ इक्वल्स एम इनटू ए" -> "force equals mass into acceleration यानी F = m × a"
  Example: "अगर मास पांच केजी है" -> "अगर mass 5 kg है"
- "tr": an object with a translation for every code in ${JSON.stringify(langs)} (${langs.map((l) => `${l} = ${LANG_NAMES[l]}`).join('; ')}). Each must be FULLY in that language, natural and simple for a student: translate every English part too, never copy an English clause unchanged. For a technical term, write the word in that language and keep the English term in brackets, e.g. Hindi "बल (force) = द्रव्यमान (mass) × त्वरण (acceleration)". Copy formulas, numbers and units exactly as written in "clean" (e.g. "5 kg", "F = m × a"); do not spell them out in words.
- "terms": up to 4 key technical terms, formulas, numbers-with-units or names, copied exactly from "clean".
- "formula": null, unless the sentence states, rearranges or applies a formula or equation (spoken in words or symbols). Then an object:
  {"expr": the formula in symbols, e.g. "F = m × a", "a = F / m" or "F = 5 × 2 = 10 N",
   "name": short English name of the law/formula; use the SAME name every time the same formula is used (e.g. "Newton's second law", "Ohm's law"),
   "type": "definition" (formula stated) | "rearranged" (solved for another symbol) | "example" (numbers put in) | "unit" (unit relation),
   "vars": for definition/rearranged only: [{"sym": symbol, "meaning": short meaning in ${LANG_NAMES[langs[0]]}, "unit": SI unit or ""}], else [],
   "result": for examples, the final value with unit (e.g. "10 N"), else null}
- "notice": null, unless the teacher gives homework, announces a test/exam, a deadline, or says something is important for the exam (e.g. "ये exam के लिए important है", "this will come in the exam", "remember this"). Then {"type": "homework" | "test" | "deadline" | "important", "text": one short line in ${LANG_NAMES[langs[0]]} saying exactly what to do or remember (keep page numbers, question numbers and dates exact)}.
Use "context" (earlier sentences) to resolve meaning and to recognise which formula is being applied. Return JSON exactly in this shape: {"items":[{"id":string,"clean":string,"tr":{${langs.map((l) => `"${l}":string`).join(',')}},"terms":[string],"formula":object|null,"notice":object|null}]}`;

export async function translateBatch({ items, from = 'hinglish', to = ['hi'], context = [], subject = '' }) {
  const langs = okLangs(to);
  const input = items.slice(0, 8).map((i) => ({ id: String(i.id), text: clip(String(i.text || ''), 400) }));
  const out = await chatJSON(TRANSLATE_SYS(from, langs), { subject: subject || undefined, context: context.slice(-3).map((c) => clip(c, 200)), items: input }, { temperature: 0.1 });
  const byId = new Map((out.items || []).map((x) => [String(x.id), x]));
  return {
    model: out._model,
    items: input.map((i) => {
      const x = byId.get(i.id) || {};
      const clean = String(x.clean || i.text).trim();
      const tr = {};
      const raw = x.tr && typeof x.tr === 'object' ? x.tr : {};
      {
        for (const l of langs) {
          // accept the code, or the language's name as key (models occasionally use names)
          const name = LANG_NAMES[l].split(' ')[0].toLowerCase();
          const k = Object.keys(raw).find((key) => key.toLowerCase() === l || key.toLowerCase().startsWith(name));
          if (k && raw[k]) tr[l] = String(raw[k]).trim();
        }
      }
      // key terms: must appear in what was said; drop fragments like "s" or generic words
      const GENERIC = /^(class|students?|children|teacher|today|lesson|example|question|answer|object|thing)$/i;
      const terms = [...new Set([...(Array.isArray(x.terms) ? x.terms.map((t) => String(t).trim()) : []), ...hardTerms(clean)])]
        .filter((t) => t && (t.length >= 3 || /[=\d]/.test(t)) && !/^[\d.\s×x*+-]+$/.test(t) && !GENERIC.test(t) && clean.toLowerCase().includes(t.toLowerCase()))
        .filter((t, _, all) => !all.some((o) => o !== t && o.toLowerCase().includes(t.toLowerCase()))) // keep "F = 10 N", drop the inner "10 N"
        .slice(0, 5);
      // A translation must never change a formula or a number: flag it if it did.
      const verify = [...new Set(Object.values(tr).flatMap((v) => lostNumbers(clean, v)))];
      return { id: i.id, clean, tr, terms, verify, formula: cleanFormula(x.formula, clean), notice: cleanNotice(x.notice, clean), missing: langs.filter((l) => !tr[l]) };
    }),
  };
}

const NTYPES = ['homework', 'test', 'deadline', 'important'];
const NOTICE_RE = /(home ?work|assignment|गृहकार्य|होमवर्क|\btest\b|exam|परीक्षा|टेस्ट|deadline|submit|important|ज़रूरी|जरूरी)/i;
function cleanNotice(n, clean) {
  if (n && typeof n === 'object' && n.text && NTYPES.includes(n.type)) return { type: n.type, text: String(n.text).trim().slice(0, 160) };
  return null;
}
/** Without the AI: catch obvious homework / test lines by keyword. */
export function keywordNotice(text) {
  const m = String(text || '').match(NOTICE_RE);
  if (!m) return null;
  const w = m[1].toLowerCase();
  const type = /test|exam|परीक्षा|टेस्ट/.test(w) ? 'test' : /deadline|submit/.test(w) ? 'deadline' : /important|ज़रूरी|जरूरी/.test(w) ? 'important' : 'homework';
  return { type, text: clip(text, 160) };
}

const FTYPES = ['definition', 'rearranged', 'example', 'unit'];
function cleanFormula(f, clean) {
  if (f && typeof f === 'object' && f.expr && /=/.test(String(f.expr))) {
    return {
      expr: String(f.expr).trim().slice(0, 80),
      name: String(f.name || f.expr).trim().slice(0, 60),
      type: FTYPES.includes(f.type) ? f.type : 'definition',
      vars: Array.isArray(f.vars) ? f.vars.slice(0, 6).map((v) => ({ sym: String(v?.sym || '').slice(0, 12), meaning: String(v?.meaning || '').slice(0, 90), unit: String(v?.unit || '').slice(0, 16) })).filter((v) => v.sym) : [],
      result: f.result ? String(f.result).slice(0, 30) : null,
    };
  }
  // the model missed it but a written formula is plainly there
  const m = String(clean).match(/\b[A-Za-z](?:_\w+)?\s*=\s*[\w\s×*\/+\-().²·]{1,40}/);
  return m ? { expr: m[0].trim(), name: m[0].trim(), type: 'definition', vars: [], result: null } : null;
}

/** A doubt the class did not cover: a clearly-labelled general explanation (step by step for calculations). */
export async function tutor({ question, lang = 'en', context = [] }) {
  const out = await chatJSON(`You are a patient tutor for a student in India. The student's question was NOT covered in their class, so answer from general knowledge: correct, simple, in ${LANG_NAMES[lang] || 'English'}. If it is a calculation or a formula question, solve or explain it step by step, one step per line, keeping formulas, numbers and units in symbols (e.g. "F = m × a = 5 × 2 = 10 N") and say what each symbol means. Never claim what the teacher or the class said (you are not answering from the class; do not write "the teacher said" or "in class"): explain the topic in general terms only. Double-check every scientific fact and every proportionality before answering; if you are not sure, say so instead of guessing. At most 6 short lines. Return JSON {"answer": string, "speak": one short spoken sentence in the same language}.`, { question: clip(question, 400), class_context: context.slice(-6).map((c) => clip(c, 160)) }, { temperature: 0.1, reasoning: 'medium' });
  return { text: String(out.answer || '').slice(0, 900), speak: String(out.speak || '').slice(0, 250), model: out._model };
}

/** Practice questions for exam revision, only from the class transcript. Retries once if nothing usable comes back. */
export async function quiz({ segments, lang = 'en' }, attempt = 1) {
  const good = segments.filter((s) => s.text).slice(-80);
  const lines = good.map((s) => ({ id: s.id, text: clip(s.text, 220) }));
  const out = await chatJSON(`Create up to 4 multiple-choice practice questions for exam revision, ONLY from this class transcript (never from outside knowledge). If the class is short, make fewer questions (one per real idea, at least 1); never invent content to fill questions. Prefer questions on formulas, worked examples (with numbers), units and key ideas the teacher explained. Write in ${LANG_NAMES[lang] || 'English'}; keep formulas, numbers and units in symbols. Each question: "q", "options" (exactly 4 short options, one correct), "answer" (index 0-3), "explain" (one sentence), "segId" (id of the transcript line that teaches it). Return JSON {"questions":[...]}`, { transcript: lines }, { temperature: 0.3 });
  const ids = new Set(good.map((s) => s.id));
  const qs = (Array.isArray(out.questions) ? out.questions : [])
    .filter((q) => q && q.q && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4)
    .map((q) => ({ q: String(q.q).slice(0, 300), options: q.options.map((o) => String(o).slice(0, 120)), answer: q.answer, explain: String(q.explain || '').slice(0, 300), segId: ids.has(String(q.segId)) ? String(q.segId) : null }))
    // never keep a question built on numbers the teacher did not say
    .filter((q) => { const said = asciiDigits(good.map((s) => s.text).join(' ')); return (asciiDigits(q.q).match(/\d+(?:\.\d+)?/g) || []).every((n) => said.includes(n)); })
    .slice(0, 5);
  if (!qs.length && attempt < 2) return quiz({ segments, lang }, attempt + 1);
  return { questions: qs, model: out._model };
}

const defCache = new Map();
export async function defineTerm({ term, lang = 'en', context = '' }) {
  const key = `${term.toLowerCase()}|${lang}`;
  if (defCache.has(key)) return defCache.get(key);
  const g = GLOSSARY.find((x) => x.term.toLowerCase() === term.toLowerCase());
  if (g && (lang === 'en' || lang === 'hi')) return { term, meaning: g[lang], via: 'glossary' };
  if (!hasKey()) return { term, meaning: null, via: 'none' };
  const out = await chatJSON(`Give a one-sentence meaning of a classroom term for a school student, in ${LANG_NAMES[lang] || 'English'}. Keep formulas and symbols unchanged. If it is a formula, say what each symbol means. Return JSON {"meaning": string}.`, { term, heard_in: clip(context, 200) });
  const r = { term, meaning: String(out.meaning || '').slice(0, 300), via: 'ai' };
  if (defCache.size > 500) defCache.delete(defCache.keys().next().value);
  defCache.set(key, r);
  return r;
}

export async function simplify({ text, lang = 'en' }) {
  if (!hasKey()) return null;
  const out = await chatJSON(`Re-explain what the teacher said in very simple words for a school student, in ${LANG_NAMES[lang] || 'English'}. Use ONLY what the teacher said; you may add one short everyday example, introduced with the words for "for example" in that same language (never in English unless the language is English). Keep formulas, numbers, units and names unchanged. At most 3 short sentences. Return JSON {"text": string}.`, { teacher_said: clip(text, 500) });
  return String(out.text || '').slice(0, 500);
}

/** End-of-class recap. AI when available, otherwise built from the lesson's own lines. */
export async function recap({ segments, to = ['en'] }) {
  const langs = okLangs(to);
  const good = segments.filter((s) => s.text);
  const allTerms = [...new Set(segments.flatMap((s) => s.terms || []))];
  const extractive = () => ({
    title: clip(good[0]?.text || 'Class recap', 60),
    summary: Object.fromEntries(langs.map((l) => [l, good.slice(0, 6).map((s) => clip(s.notes?.[l] || s.text, 120)).join(' ')])),
    keyTerms: allTerms.slice(0, 10).map((t) => {
      const g = GLOSSARY.find((x) => x.term.toLowerCase() === t.toLowerCase());
      return { term: t, meaning: Object.fromEntries(langs.map((l) => [l, g?.[l] || ''])) };
    }),
    via: 'extractive',
  });
  if (!hasKey() || !good.length) return extractive();
  try {
    const lines = good.slice(-80).map((s) => `[${Math.floor(s.t / 60)}:${String(Math.round(s.t % 60)).padStart(2, '0')}] ${clip(s.text, 220)}`);
    const out = await chatJSON(`Write a revision recap of a class from its transcript ONLY. Do not add facts that are not in the transcript.
Return JSON {"title": short lesson title (max 8 words, English), "summary": {${langs.map((l) => `"${l}": 3-5 sentence recap in ${LANG_NAMES[l]}`).join(', ')}}, "keyTerms": [{"term": term/formula exactly as in transcript, "meaning": {${langs.map((l) => `"${l}": one sentence in ${LANG_NAMES[l]}`).join(', ')}}}] (max 8)}. Keep formulas, numbers and units unchanged.`, { transcript: lines });
    return {
      title: String(out.title || 'Class recap').slice(0, 80),
      summary: Object.fromEntries(langs.map((l) => [l, String(out.summary?.[l] || '')])),
      keyTerms: (Array.isArray(out.keyTerms) ? out.keyTerms : []).slice(0, 8).map((k) => ({ term: String(k.term || ''), meaning: Object.fromEntries(langs.map((l) => [l, String(k.meaning?.[l] || '')])) })).filter((k) => k.term),
      via: 'ai',
      model: out._model,
    };
  } catch (e) {
    console.warn('[ai] recap failed:', e.status || e.message);
    return extractive();
  }
}

export { extractProtected };

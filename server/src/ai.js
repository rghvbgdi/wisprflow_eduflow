// AI features built on the Groq adapter: live translation, term meanings, "I'm lost", end-of-class recap.
// Every function has a no-AI fallback or a clear error, so the app never pretends.
import { chatJSON, hasKey } from './groq.js';
import { hardTerms, lostNumbers, extractProtected } from './terms.js';
import { GLOSSARY } from './seed.js';
import { clip } from './util.js';

export const LANG_NAMES = { en: 'English', hi: 'Hindi (Devanagari script)', mr: 'Marathi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi (Gurmukhi)' };
const SPEAKER = { hinglish: 'a mix of Hindi and English (code-switching inside sentences)', en: 'English (Indian accent)', hi: 'Hindi' };
const okLangs = (to) => [...new Set((Array.isArray(to) ? to : [to]).filter((l) => LANG_NAMES[l]))].slice(0, 3);

const TRANSLATE_SYS = (from, langs) => `You turn live classroom speech into clear text for learners in India. The teacher speaks ${SPEAKER[from] || SPEAKER.hinglish}. The text comes from live speech recognition, which often writes English words in Devanagari and sometimes mishears words.
For EACH item return:
- "clean": EVERY word the teacher said, in the same order. Do not drop, summarise or replace words. Only (1) rewrite English words that were written in Devanagari into Latin script, (2) keep Hindi words in Devanagari, (3) fix a misheard technical word only when the context makes it certain, (4) write numbers as digits. Spoken words stay words: "force equals mass into acceleration" stays as words; write a formula with symbols only if the teacher literally read out the symbols (e.g. "F equals m into a" -> "F = m × a").
  Example: "फोर्स इक्वल्स मास इनटू एक्सीलरेशन यानी एफ इक्वल्स एम इनटू ए" -> "force equals mass into acceleration यानी F = m × a"
  Example: "अगर मास पांच केजी है" -> "अगर mass 5 kg है"
- "tr": an object with a translation for every code in ${JSON.stringify(langs)} (${langs.map((l) => `${l} = ${LANG_NAMES[l]}`).join('; ')}). Each must be FULLY in that language, natural and simple for a student: translate every English part too, never copy an English clause unchanged. For a technical term, write the word in that language and keep the English term in brackets, e.g. Hindi "बल (force) = द्रव्यमान (mass) × त्वरण (acceleration)". Copy formulas, numbers and units exactly as written in "clean" (e.g. "5 kg", "F = m × a"); do not spell them out in words.
- "terms": up to 4 key technical terms, formulas, numbers-with-units or names, copied exactly from "clean".
- "unclear": true only if the speech is garbled or meaningless; then "tr" must be {}.
Use "context" (earlier sentences) only to resolve meaning. Return JSON exactly in this shape: {"items":[{"id":string,"clean":string,"tr":{${langs.map((l) => `"${l}":string`).join(',')}},"terms":[string],"unclear":boolean}]}`;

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
      const unclear = !!x.unclear;
      const tr = {};
      const raw = x.tr && typeof x.tr === 'object' ? x.tr : {};
      if (!unclear) {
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
      return { id: i.id, clean, tr, terms, unclear, verify, missing: langs.filter((l) => !unclear && !tr[l]) };
    }),
  };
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
  const out = await chatJSON(`Re-explain what the teacher said in very simple words for a school student, in ${LANG_NAMES[lang] || 'English'}. Use ONLY what the teacher said; you may add one short everyday example, starting it with "For example". Keep formulas, numbers, units and names unchanged. At most 3 short sentences. Return JSON {"text": string}.`, { teacher_said: clip(text, 500) });
  return String(out.text || '').slice(0, 500);
}

/** End-of-class recap. AI when available, otherwise built from the lesson's own lines. */
export async function recap({ segments, to = ['en'] }) {
  const langs = okLangs(to);
  const good = segments.filter((s) => !s.unclear && s.text);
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

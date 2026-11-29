// Grounded question answering over a lesson transcript.
//  - With GROQ_API_KEY: an LLM answers ONLY from the transcript, citations are validated.
//  - Without a key (or on any failure): a rule-based engine (time windows, ordinals,
//    synonym-aware keyword retrieval) that still returns timestamped, source-linked answers.
// In both cases an answer must cite real segments, or say it could not find one.
import { fmt, tokens, ordinalOf, isOrdinalWord, rawTokens, clip } from './util.js';
import { hasKey, chatJSON } from './groq.js';
import { tutor } from './ai.js';

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5 };

const note = (seg, lang) => seg.notes?.[lang] || seg.notes?.en || seg.text;
const simple = (seg, lang) => seg.simple?.[lang] || note(seg, lang);
const cite = (seg) => ({ segId: seg.id, t: seg.t, time: fmt(seg.t), snippet: clip(seg.text, 90), unclear: !!seg.unclear });

function nowOf(segments, nowT) {
  if (typeof nowT === 'number') return nowT;
  return segments.length ? segments[segments.length - 1].t : 0;
}

/* ---------- intent detection ---------- */
function minutesFrom(q) {
  const m = q.match(/(\d+)\s*(?:min|minute|minutes|मिनट)/i);
  if (m) return Number(m[1]);
  for (const w of rawTokens(q)) if (NUM_WORDS[w]) return NUM_WORDS[w];
  return 2;
}

export function classify(q) {
  const s = q.toLowerCase();
  if (/(miss|missed|छूट|चूक|पीछे रह|समझ नहीं आया|what did i|what happened)/i.test(s) || /(last|past|previous|पिछले|पिछली)\s*(\w+\s*)?(min|minute|मिनट)/i.test(s))
    return { type: 'missed', minutes: minutesFrom(s) };
  if (/(recap|summar|सारांश|संक्षेप|short mein|in short)/i.test(s)) return { type: 'recap' };
  if (/(example|उदाहरण|उदाहरन)/i.test(s) && /(explain|simple|easy|समझा|आसान|सरल|hindi|हिंदी|हिन्दी|english|अंग्रेज)/i.test(s) && !/(where|कहाँ|कहां)/i.test(s))
    return { type: 'simplify_example', outLang: /hindi|हिंदी|हिन्दी/i.test(s) ? 'hi' : /english|अंग्रेज/i.test(s) ? 'en' : null };
  return { type: 'search' };
}

const VAGUE = /^(?:please\s*)?(?:explain|समझाओ|समझाइए|बताओ|बताइए|what(?:'s| is| was)?|क्या|repeat|फिर से बोलो)\s*(?:that|this|it|वो|ये|यह|वह|इसे|उसे)?\s*(?:again|दोबारा|फिर से)?\s*\??$/i;

/* ---------- retrieval ---------- */
export function scoreSegments(question, segments) {
  const ord = ordinalOf(question);
  const qRaw = rawTokens(question);
  const wantsStep = qRaw.some((w) => ['step', 'स्टेप', 'चरण'].includes(w));
  const wantsExample = qRaw.some((w) => ['example', 'उदाहरण', 'examples'].includes(w));
  const qTok = tokens(question).filter((w) => !(ord && isOrdinalWord(w)));
  const qSet = new Set(qTok);
  const df = new Map();
  const segTok = segments.map((s) => {
    const set = new Set(tokens([s.text, s.notes?.en, s.notes?.hi, (s.terms || []).join(' ')].join(' ')));
    for (const w of set) df.set(w, (df.get(w) || 0) + 1);
    return set;
  });
  return segments
    .map((s, i) => {
      let score = 0;
      for (const w of qSet) if (segTok[i].has(w)) score += 1 + 1 / (1 + (df.get(w) || 1));
      if (ord && wantsStep && s.stepNo === ord) score += 4;
      else if (ord && wantsExample && s.exampleNo === ord && s.kind === 'example') score += 3;
      if (s.unclear) score *= 0.3;
      return { seg: s, score };
    })
    .sort((a, b) => b.score - a.score);
}

/* ---------- rule-based answers ---------- */
const T = {
  en: {
    empty: 'Nothing has been said in this lesson yet, so there is nothing to look up.',
    missedHead: (a, b) => `Here is what happened between ${a} and ${b}:`,
    missedNone: (a, b) => `I found no teaching between ${a} and ${b}.`,
    unclearNote: (tm) => `One passage at ${tm} was unclear in the audio, so I did not guess what was said.`,
    speakMissed: (first, n, m) => `In the last ${m} minutes: ${first}${n > 1 ? ` And ${n - 1} more points. Tap a time to check.` : ' Tap the time to check.'}`,
    found: (tm, sn) => `The teacher covered this at ${tm}: "${sn}"`,
    speakFound: (tm) => `I've marked that section at ${tm}.`,
    notFound: (tm, sn) => `I could not find that in this lesson. The closest passage is at ${tm}: "${sn}"`,
    notFoundNone: 'I could not find anything about that in this lesson.',
    speakNotFound: (tm) => `I couldn't find that. The closest part is at ${tm}.`,
    speakNotFoundNone: "I couldn't find that in this lesson.",
    followUp: 'Which part do you mean?',
    recapHead: 'Short recap so far:',
    exampleNone: "I couldn't find an example in this lesson yet.",
    exampleHead: (tm, lang) => `Simple ${lang === 'hi' ? 'Hindi' : 'English'} version of the example from ${tm}:`,
    speakExample: (tm) => `Here is the example in simple words. It starts at ${tm}.`,
    unclearOnly: 'That passage was unclear in the audio, so I cannot explain it reliably.',
  },
  hi: {
    empty: 'इस lesson में अभी तक कुछ बोला नहीं गया है, इसलिए खोजने को कुछ नहीं है।',
    missedHead: (a, b) => `${a} से ${b} के बीच यह हुआ:`,
    missedNone: (a, b) => `${a} से ${b} के बीच मुझे कोई पढ़ाई नहीं मिली।`,
    unclearNote: (tm) => `${tm} पर एक हिस्सा आवाज़ में साफ़ नहीं था, इसलिए मैंने अंदाज़ा नहीं लगाया।`,
    speakMissed: (first, n, m) => `पिछले ${m} मिनट में: ${first}${n > 1 ? ` और ${n - 1} बिंदु। समय पर टैप करके जाँचें।` : ' समय पर टैप करके जाँचें।'}`,
    found: (tm, sn) => `शिक्षक ने यह ${tm} पर समझाया: "${sn}"`,
    speakFound: (tm) => `मैंने वह हिस्सा ${tm} पर चिह्नित कर दिया है।`,
    notFound: (tm, sn) => `मुझे यह इस lesson में नहीं मिला। सबसे नज़दीकी हिस्सा ${tm} पर है: "${sn}"`,
    notFoundNone: 'मुझे इस lesson में इसके बारे में कुछ नहीं मिला।',
    speakNotFound: (tm) => `यह मुझे नहीं मिला। सबसे नज़दीकी हिस्सा ${tm} पर है।`,
    speakNotFoundNone: 'यह मुझे इस lesson में नहीं मिला।',
    followUp: 'आप किस हिस्से की बात कर रहे हैं?',
    recapHead: 'अब तक का छोटा सारांश:',
    exampleNone: 'इस lesson में मुझे अभी कोई example नहीं मिला।',
    exampleHead: (tm, lang) => `${tm} वाले example का आसान ${lang === 'hi' ? 'हिंदी' : 'English'} रूप:`,
    speakExample: (tm) => `यह example आसान शब्दों में है। यह ${tm} से शुरू होता है।`,
    unclearOnly: 'वह हिस्सा आवाज़ में साफ़ नहीं था, इसलिए मैं उसे भरोसे से नहीं समझा सकता।',
  },
};

function ruleAnswer({ question, segments, lang, nowT }) {
  if (!T[lang]) lang = 'en'; // built-in templates exist for English and Hindi
  const t = T[lang];
  const now = nowOf(segments, nowT);
  if (!segments.length) return { found: false, text: t.empty, speak: t.empty, citations: [], via: 'rules' };
  const intent = classify(question);
  const visible = segments.filter((s) => s.t <= now + 1);

  if (intent.type === 'missed') {
    const from = Math.max(0, now - intent.minutes * 60);
    const win = visible.filter((s) => s.t >= from);
    if (!win.length) return { found: false, text: t.missedNone(fmt(from), fmt(now)), speak: t.missedNone(fmt(from), fmt(now)), citations: [], via: 'rules' };
    const good = win.filter((s) => !s.unclear);
    const unclear = win.filter((s) => s.unclear);
    const pts = good.map((s) => `• [${fmt(s.t)}] ${clip(note(s, lang), 110)}`);
    let text = `${t.missedHead(fmt(from), fmt(now))}\n${pts.join('\n')}`;
    if (unclear.length) text += `\n⚠ ${t.unclearNote(fmt(unclear[0].t))}`;
    const speak = t.speakMissed(clip(note(good[0] || win[0], lang), 80), good.length, intent.minutes);
    return { found: true, text, speak, citations: win.map(cite), via: 'rules' };
  }

  if (intent.type === 'recap') {
    const picks = visible.filter((s) => ['formula', 'example', 'step', 'concept'].includes(s.kind) && !s.unclear).slice(-4);
    const text = `${t.recapHead}\n` + picks.map((s) => `• [${fmt(s.t)}] ${clip(note(s, lang), 110)}`).join('\n');
    return { found: true, text, speak: t.recapHead + ' ' + clip(note(picks[picks.length - 1], lang), 90), citations: picks.map(cite), via: 'rules' };
  }

  if (intent.type === 'simplify_example') {
    const outLang = intent.outLang || lang;
    const exs = visible.filter((s) => s.exampleNo && !s.unclear);
    if (!exs.length) return { found: false, text: t.exampleNone, speak: t.exampleNone, citations: [], via: 'rules' };
    const last = exs[exs.length - 1].exampleNo;
    const cluster = exs.filter((s) => s.exampleNo === last);
    const text = `${t.exampleHead(fmt(cluster[0].t), outLang)}\n` + cluster.map((s) => `• [${fmt(s.t)}] ${simple(s, outLang)}`).join('\n');
    return { found: true, text, speak: t.speakExample(fmt(cluster[0].t)), citations: cluster.map(cite), via: 'rules', speakLang: outLang };
  }

  // search / "where did the teacher explain ..."
  if (VAGUE.test(question.trim())) {
    const opts = [];
    if (visible.some((s) => s.kind === 'formula')) opts.push({ label: lang === 'hi' ? 'Formula' : 'The formula', question: lang === 'hi' ? 'Formula कहाँ समझाया?' : 'Where did the teacher explain the formula?' });
    for (const n of [...new Set(visible.filter((s) => s.exampleNo).map((s) => s.exampleNo))]) opts.push({ label: `Example ${n}`, question: lang === 'hi' ? `Example ${n} समझाओ` : `Explain example ${n} in simple words` });
    opts.push({ label: lang === 'hi' ? 'पिछले 2 मिनट' : 'Last 2 minutes', question: lang === 'hi' ? 'पिछले 2 मिनट में क्या छूट गया?' : 'What did I miss in the last 2 minutes?' });
    return { found: false, clarify: t.followUp, text: t.followUp, speak: t.followUp, options: opts.slice(0, 4), citations: [], via: 'rules' };
  }
  const ranked = scoreSegments(question, visible);
  const top = ranked[0];
  if (top && top.score >= 2) {
    if (top.seg.unclear) return { found: false, text: t.unclearOnly, speak: t.unclearOnly, citations: [cite(top.seg)], via: 'rules' };
    const seg = top.seg;
    const text = `${t.found(fmt(seg.t), clip(note(seg, lang), 160))}`;
    return { found: true, text, speak: t.speakFound(fmt(seg.t)), citations: [cite(seg)], via: 'rules' };
  }
  const near = ranked.find((r) => r.score > 0 && !r.seg.unclear);
  if (near) {
    const text = t.notFound(fmt(near.seg.t), clip(note(near.seg, lang), 140));
    return { found: false, text, speak: t.speakNotFound(fmt(near.seg.t)), citations: [cite(near.seg)], closest: true, via: 'rules' };
  }
  return { found: false, text: t.notFoundNone, speak: t.speakNotFoundNone, citations: [], via: 'rules' };
}

/* ---------- LLM answer (grounded + validated) ---------- */
const SYSTEM = `You are a classroom companion for Indian learners. You answer questions about ONE lesson transcript.
STRICT RULES:
- Use ONLY the transcript provided. Never add lesson facts from your own knowledge. If the transcript does not contain the answer, set "found": false and do not guess.
- Segments with "unclear": true were not heard reliably. Never treat their text as fact; say the audio was unclear.
- Answer in the language given by "language" (a code: en = English, hi = simple Hindi in Devanagari, mr = Marathi, bn = Bengali, ta = Tamil, te = Telugu, gu = Gujarati, kn = Kannada, ml = Malayalam, pa = Punjabi). Keep technical terms, formulas, numbers, units and names exactly as in the transcript.
- "answer": at most 3 short sentences, or (when the task asks for a summary or steps) up to 5 short lines, each starting with the time in square brackets, e.g. "[03:06] ...". "speak": at most 2 short natural spoken sentences, in the SAME language as "answer", that mention the timestamp (mm:ss) of the key section.
- "citations": array of segment ids from the transcript that support the answer.
- If the transcript does not contain the answer (for example the teacher has not reached that part yet), set "found": false. Never ask the learner a question back.
Return JSON: {"found":boolean,"answer":string,"speak":string,"citations":[string]}`;

async function llmAnswer({ question, segments, lang, nowT, focus, instruction }) {
  const now = nowOf(segments, nowT);
  const visible = segments.filter((s) => s.t <= now + 1);
  // Lean prompt (free-tier token limits): original speech only, long lessons narrowed to the most relevant passages.
  let pool = visible;
  if (visible.length > 40) {
    const keep = new Set(scoreSegments(question, visible).slice(0, 14).map((r) => r.seg.id));
    visible.slice(-6).forEach((s) => keep.add(s.id));
    pool = visible.filter((s) => keep.has(s.id));
  }
  if (focus) pool = focus;
  const transcript = pool.map((s) => ({ id: s.id, time: fmt(s.t), unclear: !!s.unclear, text: clip(s.text, 240), ...(s.notes?.[lang] && !s.unclear ? { [lang + '_note']: clip(s.notes[lang], 200) } : {}) }));
  const out = await chatJSON(SYSTEM, { language: lang, current_lesson_time: fmt(now), question, ...(instruction ? { task: instruction } : {}), transcript });
  const byId = new Map(visible.map((s) => [s.id, s]));
  const cits = (Array.isArray(out.citations) ? out.citations : []).map((id) => byId.get(id)).filter(Boolean);
  if (!out.found || !cits.length) return null; // let the rule engine find the closest passage honestly
  return { found: true, text: String(out.answer || '').slice(0, 700), speak: String(out.speak || out.answer || '').slice(0, 300), citations: cits.map(cite), via: 'llm', model: out._model };
}

const cache = new Map();
const TTL = 5 * 60 * 1000;

export async function answer({ question, segments, lang = 'en', nowT, cacheKey, general = false }) {
  question = String(question || '').trim().slice(0, 400);
  if (!question) return { found: false, text: '…', speak: '', citations: [], via: 'rules' };
  const intent = classify(question);
  if (!hasKey() || VAGUE.test(question)) return ruleAnswer({ question, segments, lang, nowT });

  // With the AI available, every kind of doubt reads the class transcript itself.
  if (segments.length && intent.type !== 'search') {
    const now = nowOf(segments, nowT);
    const visible = segments.filter((s) => s.t <= now + 1);
    let focus = visible.slice(-60);
    let instruction = 'Summarise for the student what the teacher has taught so far.';
    if (intent.type === 'missed') {
      focus = visible.filter((s) => s.t >= now - intent.minutes * 60);
      instruction = `Summarise for the student what the teacher taught in this part (the last ${intent.minutes} minutes). Mention any unclear part without guessing it.`;
    } else if (intent.type === 'simplify_example') {
      const ex = visible.filter((s) => (s.exampleNo || s.formula?.type === 'example' || s.formula?.type === 'rearranged') && !s.unclear);
      const last = ex[ex.length - 1];
      focus = last ? visible.filter((s) => (last.exampleNo ? s.exampleNo === last.exampleNo : Math.abs(s.t - last.t) <= 60) && !s.unclear) : visible.slice(-6);
      instruction = `Explain this worked example step by step in very simple ${intent.outLang === 'hi' ? 'Hindi' : intent.outLang === 'en' ? 'English' : 'words'}, using only what the teacher said.`;
    }
    if (focus.length) {
      try {
        const r = await llmAnswer({ question, segments: visible, lang: intent.outLang || lang, nowT, focus, instruction });
        if (r) return { ...r, speakLang: intent.outLang || undefined };
      } catch (e) {
        console.warn('[ai] focused answer failed:', e.status || e.message);
      }
    }
    return ruleAnswer({ question, segments, lang, nowT });
  }

  const ck = cacheKey && `${cacheKey}|${segments.length}|${lang}|${general ? 'g' : ''}|${question.toLowerCase()}`;
  const hit = ck && cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return { ...hit.val, cached: true };
  let val;
  try {
    const r = segments.length ? await llmAnswer({ question, segments, lang, nowT }) : null;
    if (r) val = r;
    else if (general) {
      // Not taught in this class: give a clearly-labelled general explanation, plus the closest passage if any.
      const near = segments.length ? ruleAnswer({ question, segments, lang, nowT }) : { citations: [] };
      const t = await tutor({ question, lang, context: segments.filter((s) => !s.unclear).map((s) => s.text) });
      val = { found: false, general: true, text: t.text, speak: t.speak, citations: near.closest ? near.citations : [], via: 'tutor', model: t.model };
    } else {
      val = { ...ruleAnswer({ question, segments, lang, nowT }), via: 'llm+rules', note: 'The AI found nothing in the transcript; showing the closest passage.' };
    }
  } catch (e) {
    console.warn('[ai] answer failed:', e.status || e.cause?.code || e.message);
    return { ...ruleAnswer({ question, segments, lang, nowT }), via: 'rules', note: 'AI service busy or unavailable, answered with built-in search.' };
  }
  if (ck) {
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    cache.set(ck, { at: Date.now(), val });
  }
  return val;
}

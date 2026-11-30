// The Conductor: decides which agents a question needs, runs them (Class and Book in parallel), and merges the result.
// It emits progress events so the UI can show the crew working live.
import { classify } from '../qa.js';
import { validateQuestion } from '../rag/guard.js';
import { rlog } from '../rag/log.js';
import { runClass, runBook, runVisual, runLanguage } from './agents.js';

const wantsDrawing = (q) => /\b(draw|diagram|sketch|illustrate|picture|plot)\b|चित्र|आरेख|बनाओ|ड्रा/i.test(String(q));

/** Which agents are needed? Deterministic, so the plan is instant and costs no model call. */
export function planCrew({ question, hasTranscript }) {
  const intent = classify(question).type; // missed | recap | simplify_example | search
  const classOnly = intent !== 'search';
  const drawing = wantsDrawing(question) && hasTranscript; // "draw it": the latest teacher lines are the source, no search needed
  const steps = {
    class: drawing ? { run: false, reason: 'Using the latest lines' } : hasTranscript ? { run: true } : { run: false, reason: 'No class has been recorded yet' },
    book: drawing ? { run: false, reason: 'Not needed for a drawing' } : classOnly ? { run: false, reason: 'This is about your class, not the book' } : { run: true },
    visual: wantsDrawing(question) ? { run: true } : { run: false, reason: 'No drawing was asked for' },
    language: { run: true },
  };
  return { intent, steps };
}

const nowMs = () => Date.now();

export async function runCrew({ question, lang = 'en', segments = [], nowT, scope, emit = () => {} }) {
  const T0 = nowMs();
  const trace = [];
  const note = (agent, status, summary, ms, extra = {}) => { const row = { agent, status, summary, ms, ...extra }; trace.push(row); emit({ type: 'agent_done', ...row }); return row; };

  // Guard (part of the Conductor): reject empty, oversized or manipulative questions before any agent runs
  emit({ type: 'guard', status: 'working' });
  const g = await validateQuestion(question);
  if (!g.ok) { emit({ type: 'guard', status: 'blocked', message: g.message }); return { error: 'REJECTED', code: g.code, message: g.message, trace }; }
  emit({ type: 'guard', status: 'ok' });
  question = g.text;

  const { intent, steps } = planCrew({ question, hasTranscript: segments.length > 0 });
  emit({ type: 'plan', intent, steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.run ? { run: true } : { run: false, reason: v.reason }])) });
  for (const [k, v] of Object.entries(steps)) if (!v.run && k !== 'language') note(k, 'skipped', v.reason, 0);

  // 1) Class and Book work at the same time
  const timed = async (agent, fn) => {
    const t = nowMs();
    emit({ type: 'agent_start', agent });
    let r;
    try { r = await fn(); } catch (e) { rlog('crew', `${agent} failed`, { err: String(e.message).slice(0, 80) }); r = { status: 'error', summary: 'This agent hit a problem', data: {} }; }
    const ms = nowMs() - t;
    rlog('crew', `${agent} done`, { status: r.status, ms });
    note(agent, r.status, r.summary, ms);
    return r;
  };
  const [cls, book] = await Promise.all([
    steps.class.run ? timed('class', () => runClass({ question, segments, nowT })) : null,
    steps.book.run ? timed('book', () => runBook({ question, scope })) : null,
  ]);

  // a vague question ("explain that"): the Class Agent asks one follow-up and the crew stops
  if (cls?.data?.clarify) {
    const out = { question, intent, clarify: cls.data.clarify, options: cls.data.options || [], trace, stats: { ms: nowMs() - T0 } };
    emit({ type: 'final', ...out });
    return out;
  }

  // 2) Conductor merges the English source-of-truth answer
  const bookOk = !!(book?.data?.inBook && book.data.text);
  const classOk = !!cls?.data?.found;
  const c0 = cls?.data?.citations?.[0];
  let english = '';
  let citations = [];
  if (intent !== 'search' && classOk) english = cls.data.text;
  else if (bookOk) {
    english = book.data.text;
    citations = book.data.citations || [];
    const line = cls?.data?.lines?.[0];
    if (classOk && line) english += `\n\nIn class${c0 ? ` (${c0.time})` : ''} the teacher said: "${String(line.text).slice(0, 160)}"`;
  } else if (classOk) english = cls.data.text;
  if (!english && steps.visual.run && segments.length) english = segments.slice(-2).map((x) => x.text).join(' ').slice(0, 400);
  const found = !!english;
  // no AI key: the Book Agent can still return the best passages, so the crew shows them instead of "not covered"
  const passagesOnly = !found && !!book?.data?.inBook && !book.data.text && (book.data.citations || []).length > 0;

  // 3) Visual and Language agents work on the merged answer at the same time
  let lng = null;
  let vis = null;
  if (found) {
    [vis, lng] = await Promise.all([
      steps.visual.run ? timed('visual', () => runVisual({ question, text: english, lang })) : null,
      steps.language.run ? timed('language', () => runLanguage({ question, text: english, citations, lang })) : null,
    ]);
  } else { note('language', 'skipped', 'No answer to explain', 0); }

  const ms = nowMs() - T0;
  const calls = [cls, book, lng, vis].reduce((n, a) => n + (a?.data?.calls || 0), 0);
  const final = {
    question, intent, found, passagesOnly, note: passagesOnly ? book.data.note : undefined,
    answer: found ? { english, text: lng?.data?.text && lng.status === 'ok' ? lng.data.text : english, language: lng?.status === 'ok' ? lng.data.language : 'English', translated: lng?.status === 'ok' } : null,
    diagram: vis?.data?.diagram || null,
    class: cls ? { found: classOk, time: c0?.time || null, segId: c0?.segId || null, text: cls.data.text, lines: (cls.data.lines || []).map((s) => ({ id: s.id, text: s.text })) } : null,
    book: book ? { inBook: bookOk, via: book.data.via, cached: !!book.data.cached, outsideToday: !!book.data.outsideToday, citations: (book.data.citations || []).slice(0, 2), closest: book.data.closest || [] } : null,
    trace, stats: { ms, agentsUsed: trace.filter((t) => t.status !== 'skipped').length, llmCalls: calls },
  };
  rlog('crew', 'final', { intent, found, ms, calls });
  emit({ type: 'final', ...final });
  return final;
}

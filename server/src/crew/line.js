// The crew on ONE teacher line (runs automatically per message, or when the student taps "Ask crew").
//   Book Agent -> where is this in the book?
//   Notes Agent -> homework / exercise reference -> which page of the book it is on.
import { locateInBook, parseHomeworkRef, exerciseInfo, scopeWhere } from '../rag/book.js';
import { rlog } from '../rag/log.js';

const now = () => Date.now();

export async function runLineCrew({ text, formula, scope }) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  const T0 = now();
  const trace = [];
  const step = (agent, status, summary, t) => trace.push({ agent, status, summary, ms: now() - t });

  // Book Agent
  let t = now();
  const hint = formula?.name || '';
  const where = scope ? await scopeWhere(scope).catch(() => undefined) : undefined;
  let loc = where ? await locateInBook({ text, hint, where }) : await locateInBook({ text, hint });
  let outsideToday = false;
  if (where && !loc.match && !loc.error) { loc = await locateInBook({ text, hint }); outsideToday = !!loc.match; } // prefer today's topics, then the whole book
  if (loc.error) return { error: loc.error };
  const ref = parseHomeworkRef(text);
  // a homework line mentions the book by chapter/question, not by topic: only trust a strong topical match
  const book = loc.match && (!ref?.chapter || loc.score >= 0.6) ? loc : null;
  step('book', book ? 'ok' : 'warn', book ? `Ch ${book.chapterNumber}${book.sectionNumber ? ` · §${book.sectionNumber}` : ''} · p. ${book.printedPage || book.page}` : 'Not in the textbook', t);

  // Notes Agent: "chapter 3 exercise, question 10" -> page number in the book
  let homework = null;
  if (ref?.chapter) {
    t = now();
    try {
      const info = await exerciseInfo({ chapter: ref.chapter, question: ref.question });
      if (info) {
        homework = { ...info, question: ref.question || null, saidPage: ref.saidPage };
        step('notes', 'ok', `${ref.question ? `Question ${ref.question}` : 'Exercises'} of Chapter ${ref.chapter}: p. ${info.questionPage || info.exercisePage}`, t);
      } else step('notes', 'warn', `No exercises found for Chapter ${ref.chapter}`, t);
    } catch (e) { rlog('crew', 'notes agent failed', { err: String(e.message).slice(0, 60) }); }
  }
  rlog('crew', 'line', { book: !!book, homework: !!homework, ms: now() - T0 });
  return { book, also: loc.also || [], verdict: null, homework, trace, ms: now() - T0, outsideToday: outsideToday && !!book };
}

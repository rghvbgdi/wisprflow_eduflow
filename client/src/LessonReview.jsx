import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { post } from './api.js';
import { listenOnce, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf } from './langs.js';
import { Row, mmss } from './ui.jsx';
import { DoubtPanel, FormulaBoard, MarksPanel } from './panels.jsx';
import { formulaBoard, pick, TYPE_LABEL } from './formula.js';
import { searchLessons, saveLesson } from './lessons.js';
import Coach from './Coach.jsx';

const REVIEW_TOUR = [
  { id: 'sheet', target: '[data-tour=sheet]', title: 'Your formula sheet', body: 'Every formula from the class with what each symbol means, its units, and the worked examples. Tap a time to jump to that part of the class.', action: 'Next' },
  { id: 'quiz', target: '[data-tour=quiz]', title: 'Practice questions from this class', body: 'Exam-style questions made only from what the teacher said. Pick an answer to check yourself; each one links to the moment it was taught.', action: 'Next' },
  { id: 'notes', target: '[data-tour=notes]', title: 'Take your notes anywhere', body: 'Download the recap, formula sheet, key terms, marked moments and your doubts as a text file, or print them.', action: 'Next' },
  { id: 'done', center: true, title: 'That’s EduFlow. Now try it for real', body: 'Start an Offline class and speak: mix Hindi and English, say a formula like “F equals m into a”, hold the class and ask a doubt, then end the class.', action: 'Start a real class' },
];
export const REVIEW_TOUR_LEN = REVIEW_TOUR.length;

function notesText(lesson, lang, formulas) {
  const L = [];
  const segs = lesson.segments || [];
  L.push(`EduFlow notes: ${lesson.recap?.title || lesson.title}`, `${lesson.date} · spoken in ${speakerOf(lesson.from).label} · notes in ${targetOf(lang).name}`, '');
  if (lesson.recap?.summary?.[lang]) L.push('RECAP', lesson.recap.summary[lang], '');
  if (formulas.length) {
    L.push('FORMULA SHEET');
    for (const f of formulas) {
      L.push(`${f.expr}   (${f.name})`);
      for (const v of f.vars) L.push(`   ${v.sym} = ${pick(v.meaning, lang)}${v.unit ? ` [${v.unit}]` : ''}`);
      for (const u of f.uses) L.push(`   ${mmss(u.t)} ${TYPE_LABEL[u.type] || u.type}${u.type !== 'definition' ? `: ${u.expr}` : ''}`);
    }
    L.push('');
  }
  if (lesson.recap?.keyTerms?.length) { L.push('KEY TERMS'); for (const k of lesson.recap.keyTerms) L.push(`- ${k.term}: ${k.meaning?.[lang] || ''}`); L.push(''); }
  const marked = segs.filter((s) => s.marked);
  if (marked.length) { L.push('MARKED AS IMPORTANT'); for (const s of marked) L.push(`* [${mmss(s.t)}] ${s.notes?.[lang] || s.text}`); L.push(''); }
  if (lesson.doubts?.length) { L.push('MY DOUBTS'); for (const d of lesson.doubts) L.push(`Q: ${d.q}`, `A: ${d.answer.text}${d.answer.general ? ' (general explanation, not from the class)' : ''}`, ''); }
  L.push('TRANSCRIPT');
  for (const s of segs) L.push(`[${mmss(s.t)}] ${s.text}${s.unclear ? '  (audio unclear)' : ''}`, ...(s.notes?.[lang] ? [`        ${s.notes[lang]}`] : []));
  return L.join('\n');
}

function Quiz({ lesson, lang, onJump, onSave }) {
  const [quiz, setQuiz] = useState(lesson.quiz || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState({});
  async function gen() {
    setBusy(true); setErr('');
    try {
      const r = await post('/api/quiz', { segments: lesson.segments, lang });
      if (!r.questions?.length) throw new Error('empty');
      const qz = { lang, questions: r.questions };
      setQuiz(qz); setPicked({}); onSave(qz);
    } catch (e) { setErr(e.status === 503 ? 'Practice questions need the AI key (not set on this server).' : 'Could not create questions right now. Please try again.'); }
    setBusy(false);
  }
  if (!quiz) return (
    <div>
      <p className="panel-intro">Exam-style questions made only from this class: formulas, worked examples, units and key ideas.</p>
      <button className="btn primary" onClick={gen} disabled={busy}>{busy ? 'Creating questions…' : <><Icon name="sparkle" size={15} /> Create practice questions</>}</button>
      {err && <p className="warnline">{err}</p>}
    </div>
  );
  const answered = Object.keys(picked).length;
  const score = quiz.questions.filter((q, i) => picked[i] === q.answer).length;
  return (
    <div className="quiz">
      <p className="hint">{answered ? `Score: ${score} / ${answered} answered` : `${quiz.questions.length} questions · tap an answer`}</p>
      {quiz.questions.map((q, i) => {
        const p = picked[i];
        return (
          <div key={i} className="qcard">
            <p className="qq"><b>Q{i + 1}.</b> {q.q}</p>
            <div className="qopts">
              {q.options.map((o, j) => (
                <button key={j} disabled={p !== undefined} onClick={() => setPicked((x) => ({ ...x, [i]: j }))}
                  className={'qopt' + (p !== undefined && j === q.answer ? ' right' : '') + (p === j && j !== q.answer ? ' wrong' : '')}>{o}</button>
              ))}
            </div>
            {p !== undefined && (
              <p className={'qexp ' + (p === q.answer ? 'right' : 'wrong')}>
                {p === q.answer ? '✓ Correct. ' : '✗ Not quite. '}{q.explain}
                {q.segId && lesson.segments.some((s) => s.id === q.segId) && <> <button className="ts" onClick={() => onJump(q.segId)}>{mmss(lesson.segments.find((s) => s.id === q.segId).t)}</button></>}
              </p>
            )}
          </div>
        );
      })}
      <button className="mini" onClick={gen} disabled={busy}><Icon name="refresh" size={12} /> {busy ? 'Creating…' : 'New questions'}</button>
      {err && <p className="warnline">{err}</p>}
    </div>
  );
}

/** Revision view for a finished or saved lesson. */
export default function LessonReview({ lesson: lesson0, audio = {}, nav, justEnded, jumpTo, guided }) {
  const [lesson, setLesson] = useState(lesson0);
  const targets = lesson.to?.length ? lesson.to : ['en'];
  const [lang, setLang] = useState(targets[0]);
  const [doubts, setDoubts] = useState([]);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [hearing, setHearing] = useState(false);
  const [flash, setFlash] = useState(null);
  const [tour, setTour] = useState(guided ? 0 : null);
  const segs = lesson.segments || [];
  const dur = segs.length ? segs[segs.length - 1].t : 0;
  const recap = lesson.recap;
  const formulas = formulaBoard(segs);

  useEffect(() => () => { stopSpeaking(); abortListening(); }, []);
  useEffect(() => { if (jumpTo) setTimeout(() => jump(jumpTo), 300); }, [jumpTo]);

  const update = (patch) => setLesson((l) => { const n = { ...l, ...patch }; saveLesson(n); return n; });
  function jump(id) {
    const el = document.getElementById('seg-' + id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(id);
    setTimeout(() => setFlash(null), 2400);
  }
  async function ask(question) {
    const id = 'r' + Date.now().toString(36);
    setDoubts((d) => [...d, { id, q: question, phase: 'processing' }]);
    let a;
    try { a = await post('/api/ask', { question, lang, segments: segs, lessonId: lesson.id, general: true }); }
    catch { a = { found: false, text: 'Could not reach the server. Please try again.' }; }
    setDoubts((d) => d.map((x) => (x.id === id ? { ...x, phase: 'done', answer: a } : x)));
    update({ doubts: [...(lesson.doubts || []), { q: question, answer: { text: a.text, found: a.found, general: a.general, citations: a.citations || [] } }] });
    if (a.speak) speak(a.speak, a.speakLang || lang);
  }
  function search(text) {
    setQ(text);
    const r = searchLessons(text, [lesson]);
    setHits(r);
    if (r[0]) jump(r[0].seg.id);
  }
  async function voiceSearch() {
    if (hearing) return abortListening();
    setHearing(true);
    try { const r = await listenOnce({ rec: targetOf(lang).rec, onInterim: setQ }); search(r.text); } catch {}
    setHearing(false);
  }
  function download() {
    const blob = new Blob([notesText(lesson, lang, formulas)], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `EduFlow notes - ${(recap?.title || lesson.title || 'class').replace(/[^\p{L}\p{N} ]/gu, '')}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const marked = segs.filter((s) => s.marked);
  const toggleMark = (id) => update({ segments: segs.map((s) => (s.id === id ? { ...s, marked: !s.marked } : s)) });
  const go = (sel) => document.querySelector(sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="review page">
      <div className="row between no-print">
        <button className="icon-btn" onClick={() => nav(justEnded ? '/' : '/lessons')} aria-label="Back"><Icon name="back" size={18} /></button>
        <div className="row" data-tour="notes">
          <button className="btn sm" onClick={download}><Icon name="down" size={14} /> Download notes</button>
          <button className="btn sm" onClick={() => window.print()}><Icon name="book" size={14} /> Print</button>
          <button className="btn primary sm" onClick={() => nav('/')}><Icon name="mic" size={14} /> New class</button>
        </div>
      </div>

      {justEnded && <p className="saved-note"><Icon name="check" size={15} /> Class ended and saved in this browser under “{lesson.course}”. Here is your revision kit.</p>}
      <h1 className="rv-title">{recap?.title || lesson.title}</h1>
      <p className="hint">{lesson.date} · {mmss(dur)} · {lesson.mode === 'online' ? 'Online' : 'Offline'} class · spoken in {speakerOf(lesson.from).label}{lesson.simulated || lesson.sample ? ' · sample (simulated audio)' : ''}</p>

      <div className="jumpnav no-print">
        {[['Recap', '#rv-recap'], [`Formula sheet${formulas.length ? ` (${formulas.length})` : ''}`, '#rv-sheet'], ['Practice quiz', '#rv-quiz'], ['Ask a doubt', '#rv-ask'], [`Marked${marked.length ? ` (${marked.length})` : ''}`, '#rv-marked'], ['Find a topic', '#rv-find'], ['Transcript', '#rv-transcript']].map(([l, sel]) => <button key={sel} className="chip" onClick={() => go(sel)}>{l}</button>)}
      </div>

      {targets.length > 1 && (
        <div className="seg-ctl no-print" role="group" aria-label="Notes language">
          {targets.map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{targetOf(l).label}</button>)}
        </div>
      )}

      <div className="grid2" id="rv-recap">
        <section className="card">
          <div className="row between"><h2>Recap</h2>{recap?.summary?.[lang] && <button className="mini" onClick={() => speak(recap.summary[lang], lang)}><Icon name="volume" size={13} /> Listen</button>}</div>
          {recap?.summary?.[lang] ? <p className="recap" lang={lang}>{recap.summary[lang]}</p> : <p className="hint">No recap in this language yet.</p>}
          {recap?.via === 'extractive' && <p className="hint">Built from the class’s own sentences (the AI key is not set).</p>}
        </section>
        <section className="card">
          <h2>Key terms</h2>
          {recap?.keyTerms?.length ? (
            <dl className="glossary">{recap.keyTerms.map((k) => <div key={k.term}><dt><mark className="term">{k.term}</mark></dt>{k.meaning?.[lang] && <dd lang={lang}>{k.meaning[lang]}</dd>}</div>)}</dl>
          ) : <p className="hint">No key terms were found.</p>}
        </section>
      </div>

      <section className="card" id="rv-sheet" data-tour="sheet">
        <h2><Icon name="sparkle" size={17} /> Formula sheet</h2>
        <FormulaBoard formulas={formulas} lang={lang} onJump={jump} compact />
      </section>

      <section className="card no-print" id="rv-quiz" data-tour="quiz">
        <h2><Icon name="check" size={17} /> Practice quiz</h2>
        <Quiz lesson={lesson} lang={lang} onJump={jump} onSave={(quiz) => update({ quiz })} />
      </section>

      <section className="card no-print" id="rv-ask">
        <h2><Icon name="hand" size={17} /> Ask a doubt about this class</h2>
        <DoubtPanel doubts={doubts} onAsk={ask} rec={targetOf(lang).rec} whisperLang={['hi', 'en'].includes(lang) ? lang : ''} onJump={jump} lang={lang} canHold={false} />
        {lesson.doubts?.length > 0 && !doubts.length && <p className="hint">You asked {lesson.doubts.length} doubt{lesson.doubts.length > 1 ? 's' : ''} during the class. They are in the downloaded notes.</p>}
      </section>

      <section className="card" id="rv-marked">
        <h2>☆ Marked as important</h2>
        <MarksPanel marked={marked} lang={lang} onJump={jump} onUnmark={toggleMark} />
      </section>

      <section className="card no-print" id="rv-find">
        <h2><Icon name="search" size={17} /> Find a topic</h2>
        <form className="searchrow" onSubmit={(e) => { e.preventDefault(); search(q); }}>
          <button type="button" className={'icon-btn' + (hearing ? ' on' : '')} onClick={voiceSearch} aria-label="Search by voice"><Icon name="mic" size={18} /></button>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. acceleration, second example, homework" aria-label="Search this class" />
          <button className="btn primary" type="submit">Find</button>
        </form>
        {hits && (hits.length ? (
          <ul className="hits">{hits.map((h) => <li key={h.seg.id}><button onClick={() => jump(h.seg.id)}><span className="ts">{mmss(h.seg.t)}</span>{h.seg.notes?.[lang] || h.seg.text}</button></li>)}</ul>
        ) : <p className="warnline">Not found in this class. Try another word, or ask a doubt above.</p>)}
      </section>

      <section className="transcript" id="rv-transcript">
        <h2>Transcript</h2>
        <div className="cols-head" style={{ '--n': targets.length }}><span /><span>Teacher said</span>{targets.map((l) => <span key={l}>{targetOf(l).label}</span>)}</div>
        {segs.map((s) => <Row key={s.id} seg={{ ...s, status: s.unclear ? 'unclear' : Object.keys(s.notes || {}).length ? 'done' : 'nokey' }} targets={targets} audio={audio[s.id]} onMark={toggleMark} flash={flash === s.id} />)}
      </section>

      {tour !== null && <Coach step={REVIEW_TOUR[tour]} index={8 + tour} total={8 + REVIEW_TOUR.length} onNext={() => (tour === REVIEW_TOUR.length - 1 ? (setTour(null), nav('/?start=offline')) : setTour(tour + 1))} onSkip={() => setTour(null)} />}
    </div>
  );
}

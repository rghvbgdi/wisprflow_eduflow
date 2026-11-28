import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { allLessons, ensureSample, getLesson, searchLessons, removeLesson } from './lessons.js';
import { listenOnce, abortListening } from './engine.js';
import { mmss } from './ui.jsx';
import LessonReview from './LessonReview.jsx';

export function LessonPage({ id, query, nav }) {
  const [lesson, setLesson] = useState(() => getLesson(id));
  useEffect(() => { if (!lesson) ensureSample().then(() => setLesson(getLesson(id))); }, [id]);
  if (!lesson) return <div className="center-page"><h2>Opening lesson…</h2><button className="btn" onClick={() => nav('/lessons')}>All lessons</button></div>;
  return <LessonReview lesson={lesson} nav={nav} jumpTo={query.seg} />;
}

export default function Lessons({ nav }) {
  const [list, setList] = useState(allLessons());
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [hearing, setHearing] = useState(false);
  useEffect(() => { ensureSample().then(setList); return () => abortListening(); }, []);

  const groups = list.reduce((g, l) => ((g[l.course || 'My classes'] ||= []).push(l), g), {});
  const search = (text) => { setQ(text); setHits(text.trim() ? searchLessons(text, list) : null); };
  async function voice() {
    if (hearing) return abortListening();
    setHearing(true);
    try { const r = await listenOnce({ rec: 'hi-IN', onInterim: setQ }); search(r.text); } catch {}
    setHearing(false);
  }

  return (
    <div className="page lessons">
      <div className="row between">
        <button className="icon-btn" onClick={() => nav('/')} aria-label="Back"><Icon name="back" size={18} /></button>
        <button className="btn primary sm" onClick={() => nav('/')}><Icon name="mic" size={14} /> New class</button>
      </div>
      <h1 className="rv-title">Saved lessons</h1>
      <p className="hint">Saved in this browser. Search across every class by voice or text, then jump to the moment.</p>

      <form className="searchrow big" onSubmit={(e) => { e.preventDefault(); search(q); }}>
        <button type="button" className={'icon-btn' + (hearing ? ' on' : '')} onClick={voice} aria-label="Search by voice"><Icon name="mic" size={18} /></button>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all lessons, e.g. inertia, bus example, F = m × a" aria-label="Search all lessons" />
        <button className="btn primary" type="submit">Search</button>
      </form>
      {hits && (hits.length ? (
        <ul className="hits">{hits.map((h) => (
          <li key={h.lesson.id + h.seg.id}><button onClick={() => nav(`/lesson/${h.lesson.id}?seg=${h.seg.id}`)}><span className="ts">{mmss(h.seg.t)}</span><span><b>{h.lesson.recap?.title || h.lesson.title}</b><br />{h.seg.notes?.[h.lesson.to?.[0]] || h.seg.text}</span></button></li>
        ))}</ul>
      ) : <p className="warnline">Nothing found. Try another word.</p>)}

      {Object.entries(groups).map(([course, ls]) => (
        <section key={course} className="course">
          <h2>{course}</h2>
          {ls.map((l) => (
            <div key={l.id} className="lesson-card">
              <button className="lc-main" onClick={() => nav(`/lesson/${l.id}`)}>
                <b>{l.recap?.title || l.title}</b>
                <span className="hint">{l.date} · {mmss(l.segments?.length ? l.segments[l.segments.length - 1].t : 0)} · {(l.segments || []).length} sentences{l.sample || l.simulated ? ' · sample' : ''}</span>
              </button>
              <button className="icon-btn sm" aria-label="Delete lesson" onClick={() => { if (confirm('Delete this lesson from this browser?')) { removeLesson(l.id); if (l.sample) localStorage.setItem('eduflow.lessons.v2.sampleRemoved', '1'); setList(allLessons()); } }}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </section>
      ))}
      {!list.length && <p className="hint">No lessons yet. Start a class and it will be saved here.</p>}
    </div>
  );
}

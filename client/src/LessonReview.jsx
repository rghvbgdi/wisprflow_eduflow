import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { post } from './api.js';
import { listenOnce, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf } from './langs.js';
import { Row, AnswerCard, AskBar, mmss } from './ui.jsx';
import { searchLessons } from './lessons.js';

/** Revision view for a finished or saved lesson: recap, key terms, voice search, ask, transcript. */
export default function LessonReview({ lesson, audio = {}, nav, justEnded, jumpTo }) {
  const targets = lesson.to?.length ? lesson.to : ['en'];
  const [lang, setLang] = useState(targets[0]);
  const [muted, setMuted] = useState(false);
  const [ask, setAsk] = useState({ phase: 'idle' });
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [hearing, setHearing] = useState(false);
  const [flash, setFlash] = useState(null);
  const segs = lesson.segments || [];
  const dur = segs.length ? segs[segs.length - 1].t : 0;
  const recap = lesson.recap;

  useEffect(() => () => { stopSpeaking(); abortListening(); }, []);
  useEffect(() => { if (jumpTo) setTimeout(() => jump(jumpTo), 300); }, [jumpTo]);

  function jump(id) {
    const el = document.getElementById('seg-' + id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(id);
    setTimeout(() => setFlash(null), 2400);
  }
  async function submit(question) {
    setAsk({ phase: 'processing', question });
    try {
      const a = await post('/api/ask', { question, lang, segments: segs, lessonId: lesson.id });
      setAsk({ phase: 'answered', question, answer: a });
      if (!muted) speak(a.speak, a.speakLang || lang);
    } catch { setAsk({ phase: 'answered', question, answer: { found: false, text: 'Could not reach the server. Please try again.' } }); }
  }
  async function askVoice() {
    if (ask.phase === 'hearing') return abortListening();
    stopSpeaking();
    setAsk({ phase: 'hearing', interim: '' });
    try { const r = await listenOnce({ rec: targetOf(lang).rec, onInterim: (x) => setAsk((a) => ({ ...a, interim: x })) }); submit(r.text); }
    catch (e) { setAsk({ phase: 'idle', err: e.code }); }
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

  return (
    <div className="review page">
      <div className="row between">
        <button className="icon-btn" onClick={() => nav(justEnded ? '/' : '/lessons')} aria-label="Back"><Icon name="back" size={18} /></button>
        <div className="row">
          <button className="btn sm" onClick={() => nav('/lessons')}><Icon name="book" size={14} /> Saved lessons</button>
          {justEnded && <button className="btn primary sm" onClick={() => nav('/')}><Icon name="mic" size={14} /> New class</button>}
        </div>
      </div>

      {justEnded && <p className="saved-note"><Icon name="check" size={15} /> Class ended and saved in this browser under “{lesson.course}”.</p>}
      <h1 className="rv-title">{recap?.title || lesson.title}</h1>
      <p className="hint">{lesson.date} · {mmss(dur)} · {lesson.mode === 'online' ? 'Online' : 'Offline'} class · spoken in {speakerOf(lesson.from).label}{lesson.simulated || lesson.sample ? ' · sample (simulated audio)' : ''}</p>

      {targets.length > 1 && (
        <div className="seg-ctl" role="group" aria-label="Recap language">
          {targets.map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{targetOf(l).label}</button>)}
        </div>
      )}

      <div className="grid2">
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

      <section className="card">
        <h2><Icon name="mic" size={17} /> Ask about this class</h2>
        <AnswerCard ask={ask} lang={lang} onJump={jump} onAsk={submit} onClose={() => setAsk({ phase: 'idle' })} />
        <AskBar ask={ask} onVoice={askVoice} onText={submit} muted={muted} setMuted={setMuted} hint="Try: “Where did the teacher explain the example?”" />
      </section>

      <section className="card">
        <h2><Icon name="search" size={17} /> Find a topic</h2>
        <form className="searchrow" onSubmit={(e) => { e.preventDefault(); search(q); }}>
          <button type="button" className={'icon-btn' + (hearing ? ' on' : '')} onClick={voiceSearch} aria-label="Search by voice"><Icon name="mic" size={18} /></button>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. acceleration, second example, homework" aria-label="Search this class" />
          <button className="btn primary" type="submit">Find</button>
        </form>
        {hits && (hits.length ? (
          <ul className="hits">{hits.map((h) => <li key={h.seg.id}><button onClick={() => jump(h.seg.id)}><span className="ts">{mmss(h.seg.t)}</span>{h.seg.notes?.[lang] || h.seg.text}</button></li>)}</ul>
        ) : <p className="warnline">Not found in this class. Try another word, or ask above.</p>)}
      </section>

      <section className="transcript">
        <h2>Transcript</h2>
        <div className="cols-head" style={{ '--n': targets.length }}><span /><span>Spoken</span>{targets.map((l) => <span key={l}>{targetOf(l).label}</span>)}</div>
        {segs.map((s) => <Row key={s.id} seg={{ ...s, status: s.unclear ? 'unclear' : Object.keys(s.notes || {}).length ? 'done' : 'nokey' }} targets={targets} audio={audio[s.id]} flash={flash === s.id} />)}
      </section>
    </div>
  );
}

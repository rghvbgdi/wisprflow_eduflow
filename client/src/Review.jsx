import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { get, post } from './api.js';
import { tr, LANGS } from './i18n.js';
import { listenOnce, recognitionSupported, speak, stopSpeaking, abortListening } from './speech.js';
import { useAsk, useGlossary } from './hooks.js';
import { SegmentCard, AnswerCard, AskBar, mmss } from './Shared.jsx';
import Icon from './Icon.jsx';

export default function Review({ nav, lessonId, query }) {
  const [lang, setLang] = useState(query.lang === 'hi' ? 'hi' : 'en');
  const t = tr(lang);
  const glossary = useGlossary();
  const [lesson, setLesson] = useState(null);
  const [state, setState] = useState('opening'); // opening | ready | missing
  const [muted, setMuted] = useState(false);
  const [flash, setFlash] = useState(null);
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('lesson');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null);
  const [heard, setHeard] = useState('');
  const [hearing, setHearing] = useState(false);
  const [micMsg, setMicMsg] = useState('');
  const [courseLessons, setCourseLessons] = useState([]);

  useEffect(() => {
    setState('opening');
    get(`/api/lessons/${lessonId}`).then((l) => { setLesson(l); setState('ready'); }).catch(() => setState('missing'));
    return () => { stopSpeaking(); abortListening(); };
  }, [lessonId]);
  useEffect(() => { get('/api/courses').then((cs) => setCourseLessons(cs.flatMap((c) => c.lessons).filter((l) => l.segmentCount))).catch(() => {}); }, [lessonId]);

  const jump = useCallback((segId, otherLesson) => {
    if (otherLesson && otherLesson !== lessonId) return nav(`/review/${otherLesson}?seg=${segId}&lang=${lang}`);
    setTimeout(() => {
      document.getElementById('seg-' + segId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFlash(segId);
      setTimeout(() => setFlash(null), 2400);
    }, 80);
  }, [lessonId, lang, nav]);
  useEffect(() => { if (state === 'ready' && query.seg) jump(query.seg); }, [state, query.seg, jump]);

  const ask = useAsk({ lessonId, lang, muted });

  async function runSearch(text) {
    text = text.trim();
    if (!text) return;
    setQ(text); setSearching(true); setResults(null);
    try {
      const r = await get(`/api/search?q=${encodeURIComponent(text)}&lang=${lang}${scope === 'lesson' ? '' : '&courseId=physics-10'}`);
      const list = scope === 'lesson' ? r.results.filter((x) => x.lessonId === lessonId) : r.results;
      setResults(list);
      if (list[0] && list[0].lessonId === lessonId) jump(list[0].segId);
    } catch { setResults([]); }
    setSearching(false);
  }
  async function voiceSearch() {
    if (hearing) return abortListening();
    if (!recognitionSupported()) return setMicMsg(t('speechUnsupported'));
    setMicMsg(''); setHearing(true); setHeard('');
    try { const r = await listenOnce({ lang, onInterim: setHeard }); setHearing(false); runSearch(r.text); }
    catch (e) { setHearing(false); setMicMsg(e.code === 'no-speech' ? 'I did not hear anything. Try again.' : t('micBlocked')); }
  }

  if (state === 'opening') return <main className="page"><p className="hint">Opening lesson…</p></main>;
  if (state === 'missing' || !lesson) return <main className="page"><div className="banner error">This lesson could not be found.</div><button className="btn" onClick={() => nav('/')}>Home</button></main>;

  const segs = lesson.segments || [];
  const hasRecap = !!lesson.recap;
  return (
    <main className="page review">
      <div className="row between">
        <button className="icon-btn" onClick={() => nav('/')} aria-label={t('back')}><Icon name="back" size={18} /></button>
        <div className="langswitch" role="group" aria-label="Language">
          {LANGS.filter((l) => l.ok).map((l) => <button key={l.code} className={'seg-btn' + (lang === l.code ? ' on' : '')} onClick={() => setLang(l.code)}>{l.native}</button>)}
        </div>
      </div>
      <h1>{lesson.title}</h1>
      <p className="hint">{lesson.date} · {segs.length} passages · {mmss(segs.length ? segs[segs.length - 1].t + (segs[segs.length - 1].dur || 0) : 0)} · saved under <strong>{lesson.courseId === 'live' ? 'My live sessions' : 'Class 10 Physics'}</strong></p>

      {segs.length === 0 ? (
        <div className="empty"><p>This lesson has no recorded passages yet.</p>{lesson.source === 'demo' && <button className="btn primary" onClick={() => nav(`/join?lesson=${lesson.id}&src=demo`)}><Icon name="play" size={14} /> Play the demo lesson first</button>}</div>
      ) : (
        <>
          <section className="card ask-review">
            <h2><Icon name="mic" size={18} /> {t('askLesson')}</h2>
            <AnswerCard phase={ask.phase} answer={ask.answer} lang={lang} onJump={(id) => jump(id)} onAsk={ask.submit} onDismiss={ask.clear} />
            <AskBar lang={lang} ask={ask} muted={muted} setMuted={setMuted} disabledHint={lang === 'hi' ? 'जैसे: "bus वाला example कहाँ समझाया?"' : 'Try: "Where did the teacher explain the bus example?"'} />
          </section>

          <div className="grid2">
            <section className="card">
              <div className="row between"><h2>{t('recap')}</h2><button className="pill-btn" onClick={() => speak(lesson.recap?.[lang] || '', lang)} disabled={!hasRecap}><Icon name="volume" size={15} /> {t('replay')}</button></div>
              {hasRecap ? <p className="recap" lang={lang === 'hi' ? 'hi' : 'en'}>{lesson.recap[lang]}</p> : <p className="hint">Recap is created when the lesson ends.</p>}
              {lesson.recap?.extractive && <p className="hint">Built from the lesson’s own lines (no AI summary available).</p>}
            </section>
            <section className="card">
              <h2>{t('keyTerms')}</h2>
              <dl className="glossary">
                {(lesson.keyTerms || []).map((k) => <div key={k.term}><dt><mark className="term">{k.term}</mark></dt><dd>{k[lang]}</dd></div>)}
                {!(lesson.keyTerms || []).length && <p className="hint">No key terms yet.</p>}
              </dl>
            </section>
          </div>

          <section className="card search">
            <h2><Icon name="search" size={18} /> {scope === 'lesson' ? t('searchHere') : t('searchCourse')}</h2>
            <form className="searchrow" onSubmit={(e) => { e.preventDefault(); runSearch(q); }}>
              <button type="button" className={'icon-btn lg' + (hearing ? ' on' : '')} onClick={voiceSearch} aria-label="Search by voice"><Icon name="mic" size={20} /></button>
              <input value={hearing ? heard : q} onChange={(e) => setQ(e.target.value)} placeholder={lang === 'hi' ? 'जैसे: bus brake, दूसरा step…' : 'e.g. bus brake, second step, units…'} aria-label="Search the lesson" />
              <button className="btn primary" type="submit">Search</button>
            </form>
            <div className="chips">
              <button className={'chip' + (scope === 'lesson' ? ' on' : '')} onClick={() => setScope('lesson')}>This lesson</button>
              <button className={'chip' + (scope === 'course' ? ' on' : '')} onClick={() => setScope('course')}>{t('searchCourse')} ({courseLessons.length} lessons)</button>
            </div>
            {micMsg && <p className="warnline" role="alert">{micMsg}</p>}
            {searching && <p className="hint" role="status">{t('searching')}</p>}
            {results && !searching && (results.length === 0 ? <p className="warnline" role="status">{t('noResults')}</p> : (
              <ul className="results">
                {results.map((r) => (
                  <li key={r.lessonId + r.segId}>
                    <button className="result" onClick={() => jump(r.segId, r.lessonId)}>
                      <span className="time">{r.time}</span>
                      <span><strong>{scope === 'course' ? r.lessonTitle : ''}</strong>{scope === 'course' ? <br /> : null}{r.note || r.snippet}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </section>

          <section className="transcript">
            <h2>{t('transcript')}</h2>
            {segs.map((s) => <SegmentCard key={s.id} seg={s} lessonId={lessonId} lang={lang} glossary={glossary} flash={flash === s.id} colors muted={muted} sendLost={false} />)}
          </section>
        </>
      )}
    </main>
  );
}

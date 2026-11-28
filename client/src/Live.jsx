import { useEffect, useRef, useState, useCallback } from 'react';
import { tr, LANGS } from './i18n.js';
import { get, post } from './api.js';
import { Capture, stopSpeaking } from './speech.js';
import { useFeed, useAsk, useGlossary, classify } from './hooks.js';
import { SegmentCard, AnswerCard, AskBar } from './Shared.jsx';
import Icon from './Icon.jsx';

const ERR_TEXT = {
  MIC_DENIED: 'Microphone permission was denied. Allow it in the browser, or ask your questions by typing.',
  NO_MIC: 'No microphone found on this device.',
  CAPTURE_FAILED: 'Could not start audio capture on this device.',
  NO_TAB_AUDIO: 'No audio was shared. In the picker choose the meeting tab and tick “Share tab audio”.',
  TAB_ENDED: 'The shared tab stopped sharing audio.',
  KEY_NOT_SET: 'Live transcription needs the AI key, which is not set on this server. The demo lesson and built-in search still work.',
};

export default function Live({ lessonId, lang: lang0, mode = 'room', source = 'demo', embedded = false, autoStart = false, label, onBack, goReview }) {
  const [lang, setLang] = useState(lang0);
  const t = tr(lang);
  const glossary = useGlossary();
  const [listening, setListening] = useState(false);
  const [pausedAt, setPausedAt] = useState(null);
  const [muted, setMuted] = useState(false);
  const [colors, setColors] = useState(true);
  const [flash, setFlash] = useState(null);
  const [err, setErr] = useState(null);
  const [soft, setSoft] = useState(null);
  const [level, setLevel] = useState(0);
  const [engine, setEngine] = useState('whisper');
  const [teacherLang, setTeacherLang] = useState('hi');
  const [meta, setMeta] = useState(null);
  const [speed, setSpeed] = useState(1);
  const [atBottom, setAtBottom] = useState(true);
  const cap = useRef(null);
  const scroller = useRef(null);
  const atBottomRef = useRef(true);
  const quiet = useRef(0);

  const feed = useFeed({ lessonId, lang, active: listening });
  const segments = pausedAt == null ? feed.segments : feed.segments.slice(0, pausedAt);
  const missed = feed.segments.length - segments.length;
  const title = feed.meta?.title || meta?.title || '';
  const code = feed.meta?.code || meta?.code;

  useEffect(() => { get(`/api/lessons/${lessonId}`).then(setMeta).catch(() => {}); }, [lessonId]);
  useEffect(() => () => { cap.current?.stop(); stopSpeaking(); }, []);
  useEffect(() => { if (autoStart) setListening(true); }, [autoStart]);

  /* ---- start / pause / resume / stop ---- */
  async function start() {
    setErr(null); setSoft(null); setPausedAt(null);
    if (source === 'device') {
      cap.current = new Capture({
        lessonId, mode, teacherLang, offsetSec: feed.segments.length ? feed.segments[feed.segments.length - 1].t + 6 : 0,
        onLevel: (v) => {
          setLevel(v);
          quiet.current = v < 0.01 ? quiet.current + 1 : 0;
        },
        onEngine: setEngine,
        onError: (e) => (e.soft ? setSoft(e.message) : setErr(e.code)),
      });
      try {
        await cap.current.start();
        await post(`/api/lessons/${lessonId}/control`, { action: 'start' });
        setListening(true);
      } catch (e) {
        setErr(e.code || 'CAPTURE_FAILED');
      }
      return;
    }
    setListening(true);
    if (source === 'demo') {
      try {
        const l = await get(`/api/lessons/${lessonId}`);
        if (l.status === 'paused') await post(`/api/lessons/${lessonId}/demo`, { action: 'resume' });
        else if (l.status !== 'live') await post(`/api/lessons/${lessonId}/demo`, { action: 'start', speed });
      } catch {}
    }
  }
  const pause = useCallback(() => {
    setPausedAt((p) => (p == null ? feed.segments.length : p));
    cap.current?.pause();
    if (source === 'device') post(`/api/lessons/${lessonId}/control`, { action: 'pause' }).catch(() => {});
  }, [feed.segments.length, lessonId, source]);
  const resume = useCallback(() => {
    setPausedAt(null);
    cap.current?.resume();
    if (source === 'device') post(`/api/lessons/${lessonId}/control`, { action: 'resume' }).catch(() => {});
    atBottomRef.current = true;
  }, [lessonId, source]);
  async function stop() {
    cap.current?.stop(); cap.current = null;
    stopSpeaking();
    if (source === 'device') await post(`/api/lessons/${lessonId}/control`, { action: 'end' }).catch(() => {});
    setListening(false); setPausedAt(null);
  }
  async function restartDemo() {
    setPausedAt(null);
    await post(`/api/lessons/${lessonId}/demo`, { action: 'restart', speed }).catch(() => {});
    if (!listening) setListening(true);
  }

  /* ---- asking ---- */
  const onCommand = useCallback((q) => {
    const c = classify(q);
    if (!c) return null;
    if (c === 'pause') { pause(); return lang === 'hi' ? 'ठीक है, रोक दिया।' : 'Okay, paused.'; }
    if (c === 'resume') { resume(); return lang === 'hi' ? 'ठीक है, फिर शुरू।' : 'Okay, listening again.'; }
    if (c === 'mute') { setMuted(true); return lang === 'hi' ? 'आवाज़ बंद कर दी।' : 'Spoken replies muted.'; }
    setMuted(false);
    return lang === 'hi' ? 'आवाज़ चालू।' : 'Spoken replies on.';
  }, [pause, resume, lang]);
  const autoPaused = useRef(false);
  const onBeforeAsk = useCallback(() => {
    if (listening && pausedAt == null && feed.status !== 'ended') { autoPaused.current = true; setPausedAt(feed.segments.length); }
  }, [listening, pausedAt, feed.segments.length, feed.status]);
  const ask = useAsk({ lessonId, lang, muted, onCommand, onBeforeAsk });

  function jump(segId) {
    const idx = feed.segments.findIndex((s) => s.id === segId);
    if (pausedAt != null && idx >= pausedAt) setPausedAt(idx + 1);
    setTimeout(() => {
      document.getElementById('seg-' + segId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFlash(segId);
      setTimeout(() => setFlash(null), 2200);
    }, 60);
  }

  /* ---- scrolling ---- */
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    atBottomRef.current = near;
    setAtBottom(near);
  };
  useEffect(() => {
    const el = scroller.current;
    if (el && atBottomRef.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [segments.length]);
  const toLatest = () => { atBottomRef.current = true; scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); };

  /* ---- derived state ---- */
  const connBad = listening && (feed.conn === 'lost' || feed.conn === 'reconnecting');
  const ended = listening && feed.status === 'ended';
  let state = 'idle';
  if (listening) {
    if (err) state = 'error';
    else if (connBad) state = 'conn';
    else if (ended) state = 'ended';
    else if (pausedAt != null) state = 'paused';
    else if (feed.status === 'paused') state = 'teacherPaused';
    else if (feed.status === 'idle' && segments.length === 0) state = 'waiting';
    else state = 'listening';
  } else if (err) state = 'error';
  const stateLabel = { idle: t('notListening'), listening: t('listening'), paused: t('paused'), ended: t('ended'), waiting: t('waiting'), teacherPaused: t('teacherPaused'), conn: t('connLost'), error: t('micBlocked').split('.')[0] }[state];
  const termsSoFar = [...new Set(feed.segments.filter((s) => !s.unclear).flatMap((s) => s.terms || []))];
  const mix = feed.presence?.langs || {};
  const langName = (c) => LANGS.find((l) => l.code === c)?.native || c;
  const isHost = source === 'device';

  return (
    <div className={'live' + (embedded ? ' embedded' : '')}>
      <header className="live-head">
        {!embedded && <button className="icon-btn" onClick={onBack} aria-label={t('back')}><Icon name="back" size={18} /></button>}
        <div className="live-title">
          <h2>{label || title || '…'}</h2>
          <div className="meta">
            <span className="tag"><Icon name={mode === 'online' ? 'laptop' : 'school'} size={13} /> {mode === 'online' ? t('online') : t('classroom')}</span>
            {source === 'demo' && <span className="tag warn" title={t('simulated')}>Simulated</span>}
          </div>
        </div>
        <div className="langswitch" role="group" aria-label="Explanation language">
          {LANGS.filter((l) => l.ok).map((l) => (
            <button key={l.code} className={'seg-btn' + (lang === l.code ? ' on' : '')} onClick={() => setLang(l.code)} aria-pressed={lang === l.code}>{l.native}</button>
          ))}
        </div>
      </header>

      <div className={'statusbar st-' + state} role="status" aria-live="polite">
        <span className="dot" aria-hidden />
        <strong>{stateLabel}</strong>
        {source === 'demo' && listening && <span className="simnote">{t('simulated')}</span>}
        {isHost && listening && state !== 'error' && <span className="simnote">{t('micOn')} · {engine === 'browser' ? 'Browser speech recognition' : 'Whisper large-v3'}</span>}
        {feed.presence.total > 0 && (
          <span className="mix" title={t('classMix')}><Icon name="users" size={13} /> {Object.entries(mix).map(([c, n]) => `${langName(c)} ${n}`).join(' · ')}</span>
        )}
        <span className="grow" />
        {!listening && state !== 'error' && <button className="btn primary" onClick={start}><Icon name="play" size={14} /> <span className="bl">{t('start')}</span></button>}
        {listening && !ended && pausedAt == null && <button className="btn" onClick={pause}><Icon name="pause" size={14} /> <span className="bl">{t('pause')}</span></button>}
        {listening && !ended && pausedAt != null && <button className="btn primary" onClick={resume}><Icon name="play" size={14} /> <span className="bl">{t('resume')}</span>{missed > 0 ? ` (${missed})` : ''}</button>}
        {listening && <button className="btn ghost" onClick={stop}><Icon name="stop" size={13} /> <span className="bl">{isHost ? 'End lesson' : t('stop')}</span></button>}
        {source === 'demo' && !embedded && listening && <button className="icon-btn" onClick={restartDemo} aria-label={t('restart')} title={t('restart')}><Icon name="refresh" size={16} /></button>}
      </div>

      {err && (
        <div className="banner error" role="alert">
          <strong>{ERR_TEXT[err] || t('micBlocked')}</strong>
          <div className="row">
            {source === 'device' && err !== 'KEY_NOT_SET' && <button className="btn sm" onClick={start}>Try again</button>}
            <button className="btn ghost sm" onClick={() => setErr(null)}>Continue with typed questions</button>
          </div>
        </div>
      )}
      {soft && <div className="banner soft" role="status">{soft}</div>}
      {connBad && <div className="banner soft" role="status">{t('connLost')}</div>}
      {isHost && listening && !err && quiet.current > 40 && <div className="banner soft">Very quiet. Move this phone closer to the teacher.</div>}

      <div className="live-body">
        <div className="feedcol">
          <div className="feedscroll" ref={scroller} onScroll={onScroll}>
            {segments.length === 0 && (
              <div className="empty">
                {state === 'idle' ? (
                  <>
                    <span className="orb-mini" aria-hidden><Icon name={source === 'demo' ? 'film' : 'mic'} size={26} /></span>
                    <h3>{source === 'demo' ? 'A simulated Hinglish physics class is ready' : isHost ? 'Ready to listen' : 'Ready to join'}</h3>
                    <p>{source === 'demo' ? 'Press Start listening. A teacher mixing English and Hindi will “speak” (no microphone is used). You will see what was said, the explanation in your language, and key terms in their original form.' : isHost ? (mode === 'online' ? 'Press Start, then choose the meeting tab and tick “Share tab audio”.' : 'Place this phone near the teacher and press Start. It hears the room and shares it with classmates through a code.') : 'Press Start listening to follow the teacher’s lesson live.'}</p>
                    {isHost && (
                      <label className="inline">Teacher mostly speaks
                        <select value={teacherLang} onChange={(e) => setTeacherLang(e.target.value)}>
                          <option value="hi">Hindi / Hinglish</option><option value="en">English</option>
                        </select>
                      </label>
                    )}
                  </>
                ) : (
                  <p>{state === 'waiting' ? t('waiting') + '…' : t('listening') + '…'}</p>
                )}
              </div>
            )}
            {segments.map((s) => (
              <SegmentCard key={s.id} seg={s} lessonId={lessonId} lang={lang} glossary={glossary} lost={feed.confusion[s.id] || 0} flash={flash === s.id} colors={colors} muted={muted} />
            ))}
            {ended && (
              <div className="ended-card">
                <span className="orb-mini ok" aria-hidden><Icon name="check" size={24} /></span>
                <h3>{t('ended')}</h3>
                <p>{t('lessonSaved')}. Ask anything about it, search it, or open the recap and key terms.</p>
                <button className="btn primary" onClick={() => goReview?.(lessonId)}><Icon name="book" size={16} /> {t('review')}</button>
              </div>
            )}
          </div>
          {!atBottom && segments.length > 2 && <button className="tolatest" onClick={toLatest}><Icon name="down" size={15} /> {t('jump')}</button>}
          {pausedAt != null && missed > 0 && !ended && <div className="pausednote">{missed} new · {t('paused')}</div>}
        </div>

        {!embedded && (
          <aside className="side">
            {isHost && code && (
              <div className="panel room">
                <span className="lbl">Room code</span>
                <div className="code">{code}</div>
                <p className="hint">Classmates choose “Join with a room code”, so one phone near the teacher serves the whole bench.</p>
              </div>
            )}
            {isHost && listening && <div className="panel"><span className="lbl">Mic level</span><div className="meter"><i style={{ width: Math.min(100, level * 400) + '%' }} /></div><p className="hint">{mode === 'room' ? 'Noise suppression and echo cancellation are on.' : 'Capturing the shared tab’s audio.'}</p></div>}
            <div className="panel">
              <span className="lbl">{t('termsSoFar')} · {termsSoFar.length}</span>
              <div className="chips">{termsSoFar.length ? termsSoFar.map((x) => <span key={x} className="chip">{x}</span>) : <span className="hint">Terms appear here in their original form.</span>}</div>
            </div>
            <div className="panel">
              <label className="switch"><input type="checkbox" checked={colors} onChange={(e) => setColors(e.target.checked)} /><span className="track" /> Colour words by language</label>
              <div className="legend"><span className="tk-hi">हिन्दी words</span><span className="tk-en">English words</span><mark className="term">kept as-is</mark></div>
            </div>
            {source === 'demo' && (
              <div className="panel">
                <span className="lbl">Demo speed</span>
                <div className="chips">{[1, 2, 4].map((v) => <button key={v} className={'chip' + (speed === v ? ' on' : '')} onClick={() => { setSpeed(v); post(`/api/lessons/${lessonId}/demo`, { action: 'noop', speed: v }).catch(() => {}); }}>{v}×</button>)}</div>
              </div>
            )}
          </aside>
        )}
      </div>

      <div className="dock">
        <AnswerCard phase={ask.phase} answer={ask.answer} lang={lang} onJump={jump} onAsk={ask.submit} onDismiss={() => { ask.clear(); }}
          canResume={autoPaused.current && pausedAt != null && !ended} onResume={() => { autoPaused.current = false; resume(); }} />
        <AskBar lang={lang} ask={ask} muted={muted} setMuted={setMuted} />
      </div>
    </div>
  );
}

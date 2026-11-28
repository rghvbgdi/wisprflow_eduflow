import { useEffect, useRef, useState } from 'react';
import { get, post } from './api.js';
import { LANGS, tr } from './i18n.js';
import { listenOnce, recognitionSupported, abortListening } from './speech.js';
import Icon from './Icon.jsx';

export default function Join({ nav, query }) {
  const [uiLang, setUiLang] = useState(query.lang === 'hi' ? 'hi' : 'en');
  const t = tr(uiLang);
  const [cls, setCls] = useState(query.mode === 'online' ? 'online' : 'room');
  const [lang, setLang] = useState(query.lang || '');
  const [src, setSrc] = useState(query.src || 'demo');
  const [code, setCode] = useState(query.code || '');
  const [title, setTitle] = useState('');
  const [heard, setHeard] = useState('');
  const [hearing, setHearing] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const lessonId = query.lesson || 'physics-newton-2';
  const [lesson, setLesson] = useState(null);
  useEffect(() => { get(`/api/lessons/${lessonId}`).then(setLesson).catch(() => {}); }, [lessonId]);
  useEffect(() => () => abortListening(), []);

  function pickLang(code) { setLang(code); setUiLang(code); }

  async function sayLanguage() {
    if (hearing) return abortListening();
    if (!recognitionSupported()) return setMsg('Voice input is not supported in this browser. Please tap a language.');
    setMsg(''); setHearing(true); setHeard('');
    try {
      const r = await listenOnce({ lang: 'hi-IN', onInterim: setHeard });
      const s = r.text.toLowerCase();
      const found = /hindi|हिंदी|हिन्दी|हिंदि/.test(s) ? 'hi' : /english|अंग्रेज|इंग्लिश|इंगलिश/.test(s) ? 'en' : null;
      const other = LANGS.find((l) => !l.ok && (s.includes(l.name.toLowerCase()) || s.includes(l.native)));
      if (found) { pickLang(found); setMsg(`Heard “${r.text}”. Language set.`); }
      else if (other) setMsg(`${other.name} is not functional in this prototype yet. Please choose English or Hindi.`);
      else setMsg(`Heard “${r.text}”, but I couldn't match a language. Tap one below.`);
    } catch (e) {
      setMsg(e.code === 'no-speech' ? "Didn't hear anything. Try again or tap a language." : 'Microphone or speech recognition unavailable. Please tap a language.');
    }
    setHearing(false);
  }

  const sources = [
    { id: 'demo', icon: 'film', title: 'Try the demo lesson', sub: 'Simulated teacher audio. No microphone, no key needed.' },
    { id: 'device', icon: cls === 'online' ? 'laptop' : 'mic', title: cls === 'online' ? 'Capture this online class' : 'Use this device’s microphone', sub: cls === 'online' ? 'Share the meeting tab with audio (Chrome). Needs the AI key for transcription.' : 'Place the phone near the teacher. Share a room code with classmates.' },
    { id: 'feed', icon: 'key', title: 'Join with a room code', sub: 'A classmate or teacher is already capturing.' },
  ];

  async function go() {
    setBusy(true); setMsg('');
    try {
      if (src === 'demo') nav(`/live/${lessonId}?lang=${lang}&mode=${cls}&src=demo`);
      else if (src === 'device') {
        const l = await post('/api/lessons', { mode: cls, title });
        nav(`/live/${l.id}?lang=${lang}&mode=${cls}&src=device`);
      } else {
        const l = await get(`/api/lessons/by-code/${encodeURIComponent(code.trim())}`);
        nav(`/live/${l.id}?lang=${lang}&mode=${l.mode}&src=feed`);
      }
    } catch (e) {
      setMsg(e.status === 404 ? 'No session with that code. Check it and try again.' : 'Could not reach the server.');
      setBusy(false);
    }
  }
  const ready = lang && (src !== 'feed' || code.trim().length >= 4);

  return (
    <main className="page join">
      <button className="icon-btn" onClick={() => nav('/')} aria-label={t('back')}><Icon name="back" size={18} /></button>
      <h1>{t('join')}{lesson && src === 'demo' ? ` · ${lesson.title}` : ''}</h1>

      <section className="card step">
        <h2><span className="n">1</span> {t('whereLearn')}</h2>
        <div className="choices two">
          <button className={'choice' + (cls === 'room' ? ' on' : '')} onClick={() => setCls('room')} aria-pressed={cls === 'room'}><span className="ic"><Icon name="school" size={22} /></span><strong>{t('classroom')}</strong><span>Offline class. The teacher is in the room.</span></button>
          <button className={'choice' + (cls === 'online' ? ' on' : '')} onClick={() => setCls('online')} aria-pressed={cls === 'online'}><span className="ic"><Icon name="laptop" size={22} /></span><strong>{t('online')}</strong><span>Meet, Zoom, Teams or a recorded stream.</span></button>
        </div>
      </section>

      <section className="card step">
        <h2><span className="n">2</span> {t('chooseLang')}</h2>
        <div className="langs">
          {LANGS.map((l) => (
            <button key={l.code} className={'lang' + (lang === l.code ? ' on' : '') + (l.ok ? '' : ' off')} disabled={!l.ok} onClick={() => pickLang(l.code)} aria-pressed={lang === l.code}>
              <strong>{l.native}</strong><span>{l.ok ? l.name : t('notFunctional')}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button className={'btn' + (hearing ? ' primary' : '')} onClick={sayLanguage}><Icon name="mic" size={16} /> {hearing ? heard || 'Listening…' : t('sayLanguage')}</button>
          <span className="hint">Say “Hindi” or “English” · या बोलें “हिंदी”</span>
        </div>
        {msg && <p className="note" role="status">{msg}</p>}
      </section>

      <section className="card step">
        <h2><span className="n">3</span> {t('howHear')}</h2>
        <div className="choices">
          {sources.map((s) => (
            <button key={s.id} className={'choice' + (src === s.id ? ' on' : '')} onClick={() => setSrc(s.id)} aria-pressed={src === s.id}>
              <span className="ic"><Icon name={s.icon} size={22} /></span><strong>{s.title}</strong><span>{s.sub}</span>
            </button>
          ))}
        </div>
        {src === 'feed' && <label className="field">Room code<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. K7Q2M" maxLength={8} autoCapitalize="characters" /></label>}
        {src === 'device' && <label className="field">Lesson name (optional)<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={cls === 'online' ? 'e.g. Maths with Neha ma’am' : 'e.g. Class 10 Science'} maxLength={80} /></label>}
        {src === 'demo' && <p className="note">The demo is clearly labelled “simulated”. The listening state is shown honestly: no microphone is used.</p>}
      </section>

      <div className="sticky-cta">
        <button className="btn primary lg" disabled={!ready || busy} onClick={go}>{ready ? <><Icon name="play" size={15} /> {t('join')}</> : 'Choose a language to continue'}</button>
      </div>
    </main>
  );
}

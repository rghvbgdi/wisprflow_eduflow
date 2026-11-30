import { t } from './i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { url } from './api.js';
import { getSR, pickMime } from './engine.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Press and hold to speak a doubt; release to send. A quick tap switches to tap-to-start / tap-to-send.
 * Records the audio at the same time, so if the browser's recognition hears nothing the clip is sent
 * to Whisper instead. Nothing is lost because the speaker paused.
 */
export default function HoldMic({ rec = 'en-IN', whisperLang, beforeStart, onText, onError, label = 'Hold to speak your doubt', big, icon, onState }) {
  const [state, setState] = useState('idle'); // idle | listening | transcribing
  const [live, setLive] = useState('');
  const [toggle, setToggle] = useState(false);
  const st = useRef(null);
  const busy = useRef(false);
  useEffect(() => { onState?.(state, live); }, [state, live]);

  async function begin() {
    if (busy.current) return;
    busy.current = true;
    const s = (st.current = { final: '', interim: '', parts: [], downAt: Date.now(), toggle: false, stopping: false });
    setLive('');
    setToggle(false);
    setState('listening');
    await beforeStart?.();
    if (s.stopping) return;
    try {
      s.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      s.rec = new MediaRecorder(s.stream, mime ? { mimeType: mime } : undefined);
      s.rec.ondataavailable = (e) => e.data.size && s.parts.push(e.data);
      s.rec.start(250);
    } catch (e) {
      s.micError = e.name === 'NotAllowedError' ? 'mic-blocked' : 'no-mic';
    }
    const SR = getSR();
    if (SR && !s.micError) {
      const r = new SR();
      r.lang = rec;
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) s.final += ' ' + e.results[i][0].transcript;
          else interim += e.results[i][0].transcript;
        }
        s.interim = interim;
        setLive((s.final + ' ' + interim).trim());
      };
      r.onerror = (e) => { s.srError = e.error; };
      r.onend = () => { s.srEnded = true; };
      try { r.start(); s.sr = r; } catch {}
    }
    if (s.micError) { busy.current = false; setState('idle'); onError?.(s.micError); }
  }

  async function finish() {
    const s = st.current;
    if (!s || s.stopping) return;
    s.stopping = true;
    setState('transcribing');
    try { s.sr?.stop(); } catch {}
    const blob = await new Promise((res) => {
      if (!s.rec || s.rec.state === 'inactive') return res(null);
      s.rec.onstop = () => res(new Blob(s.parts, { type: s.rec.mimeType || 'audio/webm' }));
      s.rec.stop();
    });
    s.stream?.getTracks().forEach((t) => t.stop());
    for (let i = 0; i < 10 && s.sr && !s.srEnded; i++) await sleep(100); // let the last words arrive
    let text = (s.final + ' ' + s.interim).replace(/\s+/g, ' ').trim();
    if (!text && blob && blob.size > 1500) {
      try {
        const r = await fetch(url('/api/stt'), { method: 'POST', headers: { 'Content-Type': blob.type, 'x-lang': whisperLang || '' }, body: blob });
        if (r.ok) text = ((await r.json()).segments || []).map((x) => x.text).join(' ').trim();
      } catch {}
    }
    busy.current = false;
    setState('idle');
    setLive('');
    setToggle(false);
    if (text) onText(text);
    else onError?.(s.srError === 'not-allowed' ? 'mic-blocked' : 'empty');
  }

  const down = (e) => {
    e.preventDefault();
    if (state === 'listening' && st.current?.toggle) return finish();
    if (state === 'idle') begin();
  };
  const up = () => {
    const s = st.current;
    if (!s || state === 'transcribing' || s.stopping) return;
    if (Date.now() - s.downAt < 400) { s.toggle = true; setToggle(true); return; } // quick tap: keep listening until the next tap
    finish();
  };

  if (icon)
    return (
      <button
        type="button"
        className={'hm-icon ' + state}
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={() => state === 'listening' && !st.current?.toggle && finish()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); state === 'idle' ? (begin(), (st.current.toggle = true), setToggle(true)) : finish(); } }}
        aria-label={label}
        title={label}
      >
        {state === 'listening' ? <span className="bars"><i /><i /><i /><i /><i /></span> : state === 'transcribing' ? <span className="dots"><i /><i /><i /></span> : <Icon name="mic" size={18} />}
      </button>
    );
  return (
    <div className={'holdmic' + (big ? ' big' : '')}>
      <button
        type="button"
        className={'hm-btn ' + state}
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={() => state === 'listening' && !st.current?.toggle && finish()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); state === 'idle' ? (begin(), (st.current.toggle = true), setToggle(true)) : finish(); } }}
        aria-label={label}
      >
        <span className="hm-orb">{state === 'listening' ? <span className="bars"><i /><i /><i /><i /><i /></span> : state === 'transcribing' ? <span className="dots"><i /><i /><i /></span> : <Icon name="mic" size={22} />}</span>
        <span className="hm-text">
          <b>{state === 'listening' ? (toggle ? 'Listening… tap again to send' : 'Listening… release to send') : state === 'transcribing' ? 'Getting your question…' : label}</b>
          <small>{state === 'idle' ? 'Press and hold, speak, release. Or tap once to start and once to send.' : live || 'Speak now'}</small>
        </span>
      </button>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get } from './api.js';
import { SPEAKERS, TARGETS, speakerOf } from './langs.js';
import { getSR, srSupported } from './engine.js';

const TRY = { hinglish: '“तो बच्चों, force equals mass into acceleration”', en: '“Force equals mass into acceleration”', hi: '“बल बराबर द्रव्यमान गुणा त्वरण”' };

/** Four quick steps: where, teacher's language, your language, mic check. Then the class starts. */
export default function Setup({ nav }) {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState('offline');
  const [source, setSource] = useState('mic');
  const [from, setFrom] = useState('hinglish');
  const [to, setTo] = useState('hi');
  const [ai, setAi] = useState(null);
  useEffect(() => { get('/api/status').then((d) => setAi(d.ai.configured)).catch(() => setAi(false)); }, []);

  const usable = (t) => t.status === 'ready' || ai !== false;
  const start = (tour) => nav(`/room?mode=${mode}&src=${source}&from=${from}&to=${to}${tour ? '&tour=1' : ''}`);
  const steps = ['Your class', 'Teacher speaks', 'Your language', 'Mic check'];

  return (
    <main className="setup-page">
      <div className="wiz">
        <div className="wiz-top">
          <button className="icon-btn" onClick={() => (step ? setStep(step - 1) : nav('/'))} aria-label="Back"><Icon name="back" size={18} /></button>
          <div className="wiz-steps">{steps.map((s, i) => <span key={s} className={'ws' + (i === step ? ' on' : i < step ? ' done' : '')}><i>{i < step ? <Icon name="check" size={11} /> : i + 1}</i>{s}</span>)}</div>
        </div>

        {step === 0 && (
          <section className="wiz-body">
            <h1>Where is your class?</h1>
            <div className="big-opts">
              <button className={'bopt' + (mode === 'offline' ? ' on' : '')} onClick={() => { setMode('offline'); setSource('mic'); }}>
                <span className="b-ic"><Icon name="school" size={26} /></span><b>Offline class <em className="rec">Built for this</em></b>
                <span>You are in the classroom. Keep your phone or laptop near the teacher.</span>
              </button>
              <button className={'bopt' + (mode === 'online' ? ' on' : '')} onClick={() => { setMode('online'); setSource(ai === false ? 'mic' : 'tab'); }}>
                <span className="b-ic"><Icon name="laptop" size={26} /></span><b>Online class</b>
                <span>Meet, Zoom or YouTube in this browser. We listen to the tab.</span>
              </button>
            </div>
            {mode === 'online' && (
              <div className="sub-opts">
                <p className="lbl">How should we hear it?</p>
                <div className="seg-ctl">
                  <button className={source === 'tab' ? 'on' : ''} disabled={ai === false} onClick={() => setSource('tab')}><Icon name="laptop" size={14} /> Share the class tab{ai === false ? ' (needs AI key)' : ''}</button>
                  <button className={source === 'mic' ? 'on' : ''} onClick={() => setSource('mic')}><Icon name="mic" size={14} /> Microphone</button>
                </div>
              </div>
            )}
            <button className="btn primary xl" onClick={() => setStep(1)}>Continue <Icon name="arrow" size={16} /></button>
          </section>
        )}

        {step === 1 && (
          <section className="wiz-body">
            <h1>What will the teacher speak?</h1>
            <div className="big-opts three">
              {SPEAKERS.map((s) => (
                <button key={s.code} className={'bopt' + (from === s.code ? ' on' : '')} onClick={() => setFrom(s.code)}>
                  <b>{s.label}</b><span>{s.sub}</span>
                </button>
              ))}
            </div>
            <button className="btn primary xl" onClick={() => setStep(2)}>Continue <Icon name="arrow" size={16} /></button>
          </section>
        )}

        {step === 2 && (
          <section className="wiz-body">
            <h1>Which language do you understand best?</h1>
            <p className="wiz-sub">Everything the teacher says will appear in this language.</p>
            <div className="opts langs">
              {TARGETS.map((t) => (
                <button key={t.code} className={'opt lang' + (to === t.code ? ' on' : '')} disabled={!usable(t)} onClick={() => setTo(t.code)} aria-pressed={to === t.code}>
                  <b>{t.label}</b>
                  <span>{!usable(t) ? 'Needs AI key' : t.status === 'beta' ? `${t.name} · beta` : t.name}</span>
                </button>
              ))}
            </div>
            <p className="hint">Hindi and English are tested end to end. Languages marked “beta” use AI translation that has not been evaluated yet.</p>
            <button className="btn primary xl" onClick={() => setStep(3)}>Continue <Icon name="arrow" size={16} /></button>
          </section>
        )}

        {step === 3 && (source === 'tab'
          ? (
            <section className="wiz-body">
              <h1>You will share the class tab</h1>
              <ol className="howto left">
                <li><span className="n">1</span><div><b>Open your class</b><span>Meet, Zoom (in the browser) or YouTube, in another tab of this browser.</span></div></li>
                <li><span className="n">2</span><div><b>Press Start, pick that tab</b><span>Switch on <b>“Share tab audio”</b> in the picker.</span></div></li>
                <li><span className="n">3</span><div><b>Text appears every few seconds</b><span>Then translations, formulas and doubts work as usual.</span></div></li>
              </ol>
              <div className="wiz-go"><button className="btn primary xl" onClick={() => start(true)}><Icon name="sparkle" size={16} /> Start the guided class</button><button className="link" onClick={() => start(false)}>Skip the guide, go to my class</button></div>
            </section>
          )
          : <MicCheck speaker={speakerOf(from)} onStart={start} />)}
      </div>
    </main>
  );
}

function MicCheck({ speaker, onStart }) {
  const [state, setState] = useState('idle'); // idle | listening | ok | blocked | nomic | nosr | quiet
  const [heard, setHeard] = useState('');
  const [level, setLevel] = useState(0);
  const r = useRef({});
  useEffect(() => () => stop(), []);
  function stop() {
    const x = r.current;
    try { x.sr && ((x.sr.onend = null), x.sr.stop()); } catch {}
    clearInterval(x.timer);
    clearTimeout(x.quietTimer);
    x.stream?.getTracks().forEach((t) => t.stop());
    try { x.ctx?.close(); } catch {}
    r.current = {};
  }
  async function test() {
    stop();
    setHeard('');
    setState('listening');
    const x = (r.current = {});
    try { x.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { setState(e.name === 'NotAllowedError' ? 'blocked' : 'nomic'); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      ctx.createMediaStreamSource(x.stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      x.ctx = ctx;
      x.timer = setInterval(() => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2; setLevel(Math.sqrt(s / buf.length)); }, 100);
    } catch {}
    const SR = getSR();
    if (!SR) { setState('nosr'); return; }
    const sr = new SR();
    sr.lang = speaker.rec;
    sr.continuous = true;
    sr.interimResults = true;
    sr.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      setHeard(t.trim());
      if (t.trim().split(/\s+/).length >= 2) setState('ok');
    };
    sr.onerror = (e) => { if (e.error === 'not-allowed') setState('blocked'); };
    try { sr.start(); x.sr = sr; } catch {}
    x.quietTimer = setTimeout(() => setState((s) => (s === 'listening' ? 'quiet' : s)), 9000);
  }
  return (
    <section className="wiz-body">
      <h1>Quick mic check</h1>
      <p className="wiz-sub">Press the button and say something, for example {TRY[speaker.code]}.</p>
      <button className={'mic-test ' + state} onClick={test}>
        <span className="hm-orb">{state === 'listening' ? <span className="bars"><i /><i /><i /><i /><i /></span> : state === 'ok' ? <Icon name="check" size={24} /> : <Icon name="mic" size={24} />}</span>
        <span className="mt-text">
          <b>{state === 'idle' ? 'Test my microphone' : state === 'listening' ? 'Listening… say a sentence' : state === 'ok' || state === 'nosr' ? 'Your microphone works' : 'Try again'}</b>
          <small>{heard || (state === 'listening' ? 'Your words will appear here' : 'Uses your browser’s speech recognition')}</small>
        </span>
      </button>
      {state === 'listening' && <div className="meter"><i style={{ width: Math.min(100, level * 400) + '%' }} /></div>}
      {state === 'blocked' && <p className="warnline">The microphone is blocked. Click the icon at the left of the address bar, allow the microphone, then test again.</p>}
      {state === 'nomic' && <p className="warnline">No microphone was found on this device.</p>}
      {state === 'nosr' && <p className="warnline">Your microphone works, but this browser has no live speech recognition. Text will appear every few seconds via the AI instead. Chrome or Edge give instant text.</p>}
      {state === 'quiet' && <p className="warnline">I didn’t catch any words. Speak a little louder or closer, check the right microphone is selected, or use Chrome / Edge.</p>}
      <div className="wiz-go">
        <button className={'btn xl ' + (state === 'ok' || state === 'nosr' ? 'primary' : '')} onClick={() => { stop(); onStart(true); }}><Icon name="sparkle" size={16} /> Start the guided class</button>
        <button className="link" onClick={() => { stop(); onStart(false); }}>Skip the guide, go to my class</button>
      </div>
      <p className="hint">The guided class takes about 2 minutes: you play the teacher, then the student, and see every feature.</p>
    </section>
  );
}

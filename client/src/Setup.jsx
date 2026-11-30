import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get } from './api.js';
import { SPEAKERS, TARGETS, speakerOf } from './langs.js';
import { getSR } from './engine.js';
import { setLang } from './room/roomSync.js';

const TRY = { hinglish: '“तो बच्चों, force equals mass into acceleration”', en: '“Force equals mass into acceleration”', hi: '“बल बराबर द्रव्यमान गुणा त्वरण”' };

/** Three quick steps: teacher's language, your language, mic check. The recommended choices are preselected for the best demo. */
export default function Setup({ nav }) {
  const [step, setStep] = useState(0);
  const [more, setMore] = useState(false); // other options stay tucked away: the demo works best with the recommended choices
  const [from, setFrom] = useState('hinglish');
  const [to, setTo] = useState('en');
  const [ai, setAi] = useState(null);
  useEffect(() => { get('/api/status').then((d) => setAi(d.ai.configured)).catch(() => setAi(false)); }, []);

  const usable = (t) => t.status === 'ready' || ai !== false;
  const start = (tour) => { setLang(to); const room = `/room?src=mic&from=${from}&to=${to}${tour ? '&tour=1' : ''}`; nav(tour ? `/plan?guide=1&next=${encodeURIComponent(room)}` : room); }; // the guided demo starts with the teacher: textbook and today's topics
  const steps = ['Teacher speaks', 'Your language', 'Mic check'];

  return (
    <main className="setup-page">
      <div className="wiz">
        <div className="wiz-top">
          <button className="icon-btn" onClick={() => (step ? setStep(step - 1) : nav('/'))} aria-label="Back"><Icon name="back" size={18} /></button>
          <div className="wiz-steps">{steps.map((s, i) => <span key={s} className={'ws' + (i === step ? ' on' : i < step ? ' done' : '')}><i>{i < step ? <Icon name="check" size={11} /> : i + 1}</i>{s}</span>)}</div>
        </div>

        {step === 0 && (
          <section className="wiz-body">
            <h1>What will the teacher speak?</h1>
            <p className="wiz-sub">For the best demo, keep the first option: your teacher speaks Hindi and English together.</p>
            <button className={'hero-opt' + (from === 'hinglish' ? ' on' : '')} onClick={() => setFrom('hinglish')}>
              <span className="ho-badge"><Icon name="sparkle" size={12} /> Best use case</span>
              <b>Hindi + English</b><span>Mixed in one sentence, like most Indian classes. This is what EduFlow is built for.</span>
            </button>
            {!more ? <button className="link" onClick={() => setMore(true)}>Other options</button> : (
              <div className="big-opts three">
                {SPEAKERS.filter((x) => x.code !== 'hinglish').map((x) => (
                  <button key={x.code} className={'bopt' + (from === x.code ? ' on' : '')} onClick={() => setFrom(x.code)}><b>{x.label}</b><span>{x.sub}</span></button>
                ))}
              </div>
            )}
            <button className="btn primary xl" onClick={() => { setStep(1); setMore(false); }}>Continue <Icon name="arrow" size={16} /></button>
          </section>
        )}

        {step === 1 && (
          <section className="wiz-body">
            <h1>Which language do you want to read it in?</h1>
            <p className="wiz-sub">Choose English for best results. You will see the teacher’s Hindi + English side by side with a clear English version.</p>
            <button className={'hero-opt' + (to === 'en' ? ' on' : '')} onClick={() => setTo('en')} aria-pressed={to === 'en'}>
              <span className="ho-badge"><Icon name="check" size={12} /> Recommended · for English, for best results</span>
              <b>English</b><span>Tested end to end with Hindi + English teaching.</span>
            </button>
            {!more ? <button className="link" onClick={() => setMore(true)}>More languages</button> : (
              <div className="opts langs">
                {TARGETS.filter((x) => x.code !== 'en').map((x) => (
                  <button key={x.code} className={'opt lang' + (to === x.code ? ' on' : '')} disabled={!usable(x)} onClick={() => setTo(x.code)} aria-pressed={to === x.code}>
                    <b>{x.label}</b>
                    <span>{!usable(x) ? 'Needs AI key' : x.status === 'beta' ? `${x.name} · beta` : x.name}</span>
                  </button>
                ))}
              </div>
            )}
            <button className="btn primary xl" onClick={() => setStep(2)}>Continue <Icon name="arrow" size={16} /></button>
          </section>
        )}

        {step === 2 && <MicCheck speaker={speakerOf(from)} onStart={start} />}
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

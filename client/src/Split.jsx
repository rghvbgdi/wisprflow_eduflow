import { useEffect, useRef, useState } from 'react';
import { post } from './api.js';
import { useFeed } from './hooks.js';
import { speak, stopSpeaking } from './speech.js';
import Live from './Live.jsx';
import { mmss } from './Shared.jsx';
import Icon from './Icon.jsx';

const LESSON = 'physics-newton-2';

// One simulated teacher, two learners in different languages, same class.
export default function Split({ nav }) {
  const [speed, setSpeed] = useState(2);
  const [voice, setVoice] = useState(false);
  const voiceRef = useRef(false);
  voiceRef.current = voice;
  const feed = useFeed({ lessonId: LESSON, lang: 'obs', active: true, onSegment: (s) => voiceRef.current && !s.unclear && speak(s.text, 'hi', { rate: 1.05 }) });
  useEffect(() => () => stopSpeaking(), []);
  const ctl = (action) => post(`/api/lessons/${LESSON}/demo`, { action, speed }).catch(() => {});
  const last = feed.segments[feed.segments.length - 1];
  const hot = Object.entries(feed.confusion).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ n, seg: feed.segments.find((s) => s.id === id) })).filter((x) => x.seg);

  return (
    <main className="page split">
      <div className="row between">
        <button className="icon-btn" onClick={() => nav('/')} aria-label="Back"><Icon name="back" size={18} /></button>
        <span className="tag warn">Simulated teacher audio · no microphone in use</span>
      </div>
      <section className="card teacher">
        <div className="row between wrap">
          <div>
            <h1>One class, two languages</h1>
            <p className="hint">A single teacher speaks English + Hindi. Each learner below chose a different explanation language and follows the same lesson live.</p>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => ctl(feed.status === 'paused' ? 'resume' : feed.status === 'live' ? 'pause' : 'start')}>
              {feed.status === 'live' ? <><Icon name="pause" size={14} /> Pause teacher</> : feed.status === 'paused' ? <><Icon name="play" size={14} /> Resume teacher</> : feed.status === 'ended' ? <><Icon name="refresh" size={15} /> Replay lesson</> : <><Icon name="play" size={14} /> Start teacher</>}
            </button>
            <button className="btn" onClick={() => ctl('restart')}><Icon name="refresh" size={15} /> Restart</button>
            <div className="chips">{[1, 2, 4].map((v) => <button key={v} className={'chip' + (speed === v ? ' on' : '')} onClick={() => { setSpeed(v); post(`/api/lessons/${LESSON}/demo`, { action: 'noop', speed: v }).catch(() => {}); }}>{v}×</button>)}</div>
            <label className="switch"><input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); if (!e.target.checked) stopSpeaking(); }} /><span className="track" /> Speak teacher lines aloud</label>
          </div>
        </div>
        <div className="teacher-line">
          <span className="lbl">Teacher now ({feed.status})</span>
          <p lang="hi">{last ? <><span className="time">{mmss(last.t)}</span> {last.text}</> : 'Press “Start teacher”. Both learners connect automatically.'}</p>
        </div>
        <div className="row small">
          <span className="tag"><Icon name="users" size={13} /> {feed.presence.total} learners</span>
          {Object.entries(feed.presence.langs).map(([c, n]) => <span key={c} className="tag">{c === 'hi' ? 'हिन्दी' : 'English'}: {n}</span>)}
          {hot.length > 0 && <span className="tag warn"><Icon name="hand" size={13} /> Confusion signals: {hot.map((h) => `${mmss(h.seg.t)} ×${h.n}`).join(' · ')}</span>}
        </div>
      </section>

      <div className="panes">
        <Live embedded autoStart lessonId={LESSON} lang="hi" source="feed" mode="room" label="Learner A · हिन्दी" />
        <Live embedded autoStart lessonId={LESSON} lang="en" source="feed" mode="room" label="Learner B · English" />
      </div>
    </main>
  );
}

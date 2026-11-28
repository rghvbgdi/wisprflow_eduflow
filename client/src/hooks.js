import { useEffect, useRef, useState, useCallback } from 'react';
import { post, get, streamUrl } from './api.js';
import { listenOnce, abortListening, recognitionSupported, speak, stopSpeaking } from './speech.js';

let glossaryCache = null;
export function useGlossary() {
  const [g, setG] = useState(glossaryCache || []);
  useEffect(() => {
    if (glossaryCache) return;
    get('/api/glossary').then((d) => { glossaryCache = d; setG(d); }).catch(() => {});
  }, []);
  return g;
}

/** Subscribe to a lesson's live stream (SSE). `active` controls the connection. */
export function useFeed({ lessonId, lang, active, onSegment }) {
  const [st, setSt] = useState({ segments: [], status: 'idle', presence: { total: 0, langs: {} }, confusion: {}, conn: 'idle', meta: null });
  const cb = useRef(onSegment);
  cb.current = onSegment;
  useEffect(() => {
    if (!active || !lessonId) return undefined;
    setSt((s) => ({ ...s, conn: 'connecting' }));
    const es = new EventSource(streamUrl(lessonId, lang));
    const parse = (e) => JSON.parse(e.data);
    es.onopen = () => setSt((s) => ({ ...s, conn: 'ok' }));
    es.onerror = () => setSt((s) => ({ ...s, conn: es.readyState === 2 ? 'lost' : 'reconnecting' }));
    const snap = (e) => { const d = parse(e); setSt((s) => ({ ...s, segments: d.segments, status: d.status, presence: d.presence, confusion: d.confusion || {}, meta: d, conn: 'ok' })); };
    es.addEventListener('snapshot', snap);
    es.addEventListener('reset', snap);
    es.addEventListener('segment', (e) => {
      const seg = parse(e);
      setSt((s) => (s.segments.some((x) => x.id === seg.id) ? s : { ...s, segments: [...s.segments, seg] }));
      cb.current?.(seg);
    });
    es.addEventListener('status', (e) => setSt((s) => ({ ...s, status: parse(e).status })));
    es.addEventListener('presence', (e) => setSt((s) => ({ ...s, presence: parse(e) })));
    es.addEventListener('confusion', (e) => setSt((s) => ({ ...s, confusion: parse(e) })));
    return () => es.close();
  }, [lessonId, lang, active]);
  return st;
}

/** Voice-first question flow: hear -> process -> answer (+ optional TTS). */
export function useAsk({ lessonId, lang, muted, onCommand, onBeforeAsk }) {
  const [phase, setPhase] = useState('idle'); // idle | hearing | processing | answered
  const [interim, setInterim] = useState('');
  const [answer, setAnswer] = useState(null);
  const [err, setErr] = useState(null); // mic | unsupported | nospeech
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const gen = useRef(0);

  const submit = useCallback(async (q) => {
    q = q.trim();
    if (!q) return;
    const cmd = onCommand?.(q);
    if (cmd) { setAnswer({ command: true, text: cmd, question: q }); setPhase('answered'); return; }
    onBeforeAsk?.();
    const my = ++gen.current;
    setPhase('processing');
    setAnswer({ question: q });
    try {
      const a = await post(`/api/lessons/${lessonId}/ask`, { question: q, lang });
      if (my !== gen.current) return;
      setAnswer({ ...a, question: q });
      setPhase('answered');
      if (!mutedRef.current) speak(a.speak, a.speakLang || lang);
    } catch {
      if (my !== gen.current) return;
      setAnswer({ question: q, found: false, error: true, text: lang === 'hi' ? 'सर्वर से जुड़ नहीं पाए। फिर कोशिश करें।' : 'Could not reach the server. Please try again.' });
      setPhase('answered');
    }
  }, [lessonId, lang, onCommand, onBeforeAsk]);

  const askVoice = useCallback(async () => {
    stopSpeaking();
    if (phase === 'hearing') { abortListening(); return; }
    if (!recognitionSupported()) { setErr('unsupported'); return; }
    setErr(null);
    setPhase('hearing');
    setInterim('');
    try {
      const r = await listenOnce({ lang, onInterim: setInterim });
      setInterim('');
      submit(r.text);
    } catch (e) {
      setInterim('');
      setPhase('idle');
      setErr(e.code === 'no-speech' ? 'nospeech' : e.code === 'unsupported' ? 'unsupported' : 'mic');
    }
  }, [lang, phase, submit]);

  const clear = () => { gen.current++; setPhase('idle'); setAnswer(null); setErr(null); };
  return { phase, interim, answer, err, submit, askVoice, clear, setErr };
}

export const classify = (q) => {
  const s = q.toLowerCase().trim();
  if (/^(please\s*)?(pause|stop listening|hold on|रुको|रुकिए|रोको|ठहरो)/.test(s)) return 'pause';
  if (/^(please\s*)?(resume|continue|start listening|carry on|चालू करो|जारी|फिर से शुरू|शुरू करो)/.test(s)) return 'resume';
  if (/^(please\s*)?(mute|be quiet|चुप|आवाज़ बंद|आवाज बंद)/.test(s)) return 'mute';
  if (/^(please\s*)?(unmute|speak again|आवाज़ चालू|आवाज चालू)/.test(s)) return 'unmute';
  return null;
};

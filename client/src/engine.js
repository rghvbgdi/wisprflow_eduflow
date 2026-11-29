// Capture engine.
//  - "browser": the browser's live speech recognition. Words appear while the teacher is still speaking.
//  - "whisper": short audio windows sent to Whisper. Used for online-class tab audio, or browsers without live recognition.
// Each finished sentence also keeps a short audio clip (in memory only) so an unclear passage can be replayed.
import { url } from './api.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const srSupported = () => !!SR;
export const getSR = () => SR;
const err = (code, message) => Object.assign(new Error(message || code), { code });
export const pickMime = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported?.(m));
let uid = 0;
const nextId = () => `u${Date.now().toString(36)}${(uid++).toString(36)}`;

/** Lesson clock that stops while paused. */
export class Clock {
  constructor() { this.acc = 0; this.since = null; }
  start() { if (this.since == null) this.since = performance.now(); }
  pause() { if (this.since != null) { this.acc += performance.now() - this.since; this.since = null; } }
  reset() { this.acc = 0; this.since = null; }
  now() { return (this.acc + (this.since != null ? performance.now() - this.since : 0)) / 1000; }
}

export class LiveCapture {
  /** opts: source 'mic'|'tab', engine 'browser'|'whisper', canWhisper, speaker {rec, whisper}, clock, onInterim, onFinal, onAppend, onAudio, onLevel, onBusy, onEngine, onError */
  constructor(opts) {
    Object.assign(this, opts);
    this.active = false;
    this.paused = false;
    this.prompt = '';
    this.pending = 0;
    this.restarts = [];
  }

  async start() {
    try {
      if (this.source === 'tab') {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const at = s.getAudioTracks();
        s.getVideoTracks().forEach((t) => t.stop());
        if (!at.length) { s.getTracks().forEach((t) => t.stop()); throw err('NO_TAB_AUDIO'); }
        this.stream = new MediaStream(at);
        at[0].onended = () => this.active && this.onError?.({ code: 'TAB_ENDED' });
      } else {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      }
    } catch (e) {
      throw e.code ? e : err(e.name === 'NotAllowedError' ? 'MIC_DENIED' : e.name === 'NotFoundError' ? 'NO_MIC' : 'CAPTURE_FAILED');
    }
    this.active = true;
    this.paused = false;
    this.meter();
    if (this.engine === 'browser') { this.startSR(); this.newClipRecorder(); this.watchdog(); } else this.whisperLoop();
  }

  /* Some browsers (e.g. Brave, plain Chromium) expose live recognition but it never returns anything.
     If the mic clearly hears speech and recognition stays silent, switch to AI transcription. */
  watchdog() {
    this.lastResult = Date.now();
    this.voiceTicks = 0;
    this.dogTimer = setInterval(() => {
      if (this.engine !== 'browser' || this.paused || !this.active) return;
      if (Date.now() - this.lastResult > 7000 && this.voiceTicks > 15) this.fallbackToWhisper();
    }, 1500);
  }
  fallbackToWhisper() {
    clearInterval(this.dogTimer);
    try { this.sr && ((this.sr.onend = null), this.sr.abort()); } catch {}
    try { this.clip && ((this.clip.onstop = null), this.clip.state !== 'inactive' && this.clip.stop()); } catch {}
    if (this.canWhisper === false) { this.onError?.({ code: 'SR_SILENT' }); return; }
    this.engine = 'whisper';
    this.onEngine?.('whisper');
    this.onError?.({ code: 'SR_FALLBACK', soft: true });
    this.whisperLoop();
  }

  /* ---------- browser live recognition ---------- */
  startSR() {
    const r = new SR();
    r.lang = this.speaker.rec;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      this.lastResult = Date.now();
      this.voiceTicks = 0;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) this.final(res[0].transcript, res[0].confidence);
        else interim += res[0].transcript;
      }
      if (interim.trim() && this.uttStart == null) this.uttStart = this.clock.now();
      this.onInterim?.(interim.trim());
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.onError?.({ code: 'MIC_DENIED' }); this.stop(); }
      else if (e.error === 'audio-capture') this.onError?.({ code: 'NO_MIC' });
      else if (e.error === 'network') this.onError?.({ code: 'SR_NETWORK', soft: true });
      else if (e.error === 'language-not-supported') this.onError?.({ code: 'LANG_UNSUPPORTED' });
    };
    // The browser ends recognition after silences; keep it going for the whole class.
    r.onend = () => {
      if (!this.active || this.paused) return;
      const now = Date.now();
      this.restarts = this.restarts.filter((t) => now - t < 10000);
      this.restarts.push(now);
      setTimeout(() => this.active && !this.paused && this.srStart(), this.restarts.length > 6 ? 1500 : 100);
    };
    this.sr = r;
    this.srStart();
  }
  srStart() { try { this.sr.start(); } catch {} }

  final(text, conf) {
    text = String(text || '').trim();
    if (!text) return;
    const id = nextId();
    const t = this.uttStart ?? Math.max(0, this.clock.now() - 2);
    this.uttStart = null;
    this.onFinal?.({ id, text, conf: conf || 0, t });
    this.cutClip(id);
  }

  newClipRecorder() {
    if (!window.MediaRecorder || !this.stream) return;
    try {
      const mime = pickMime();
      const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
      const parts = [];
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onstop = () => rec._id && parts.length && this.onAudio?.(rec._id, new Blob(parts, { type: rec.mimeType }));
      rec.start();
      this.clip = rec;
    } catch {}
  }
  cutClip(id) {
    const old = this.clip;
    if (old && old.state !== 'inactive') { old._id = id; old.stop(); }
    if (this.active && !this.paused) this.newClipRecorder();
  }

  /* ---------- Whisper windows (tab audio / no live recognition) ---------- */
  whisperLoop() {
    if (!this.active || this.paused) return;
    const mime = pickMime();
    const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    const parts = [];
    const t0 = this.clock.now();
    this.peak = 0;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' });
      if (this.peak > 0.01 && blob.size > 2000) this.sendWindow(blob, t0); // skip silent windows: nothing to transcribe
      this.whisperLoop();
    };
    rec.start();
    this.win = rec;
    this.winTimer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), 5000);
  }
  async sendWindow(blob, t0) {
    this.onBusy?.(++this.pending);
    try {
      const r = await fetch(url('/api/stt'), { method: 'POST', headers: { 'Content-Type': blob.type, 'x-lang': this.speaker.whisper, 'x-prompt': encodeURIComponent(this.prompt.slice(-150)) }, body: blob });
      if (r.status === 503) { this.onError?.({ code: 'KEY_NOT_SET' }); this.stop(); return; }
      if (!r.ok) throw new Error();
      const d = await r.json();
      (d.segments || []).forEach((sg, i) => {
        this.prompt = (this.prompt + ' ' + sg.text).slice(-300);
        const words = sg.text.split(/\s+/).filter(Boolean).length;
        // Windows cut sentences: join a fragment onto the previous sentence instead of showing it alone.
        let text = sg.text;
        const continues = i === 0 && this.last && Date.now() - this.last.at < 12000 && this.last.text.split(/\s+/).length < 40 &&
          (/^[a-z\u0900-\u097F]/.test(text) || words <= 2 || !/[.?!।]$/.test(this.last.text));
        if (continues && !sg.unclear) {
          // join only up to the first sentence end; whatever follows starts a new sentence
          const m = text.match(/^(.+?[.?!।])\s+(\S.*)$/);
          const head = m ? m[1] : text;
          this.last.text += ' ' + head;
          this.last.at = Date.now();
          this.onAppend?.(this.last.id, head);
          if (!m) return;
          text = m[2];
        }
        const id = nextId();
        this.last = { id, text, at: Date.now() };
        this.onFinal?.({ id, text, conf: sg.conf, t: t0 + (sg.start || 0), unclear: sg.unclear });
        this.onAudio?.(id, blob);
      });
    } catch {
      this.onError?.({ code: 'STT_FAILED', soft: true });
    } finally {
      this.onBusy?.(--this.pending);
    }
  }

  /* ---------- level meter ---------- */
  meter() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(this.stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      this.ctx = ctx;
      this.meterTimer = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / buf.length);
        this.peak = Math.max(this.peak || 0, rms);
        if (rms > 0.02) this.voiceTicks = (this.voiceTicks || 0) + 1;
        this.onLevel?.(this.paused ? 0 : rms);
      }, 120);
    } catch {}
  }

  pause() {
    this.paused = true;
    this.voiceTicks = 0;
    clearTimeout(this.winTimer);
    try { this.win?.state === 'recording' && this.win.stop(); } catch {}
    try { this.sr?.stop(); } catch {}
    try { this.clip?.state === 'recording' && this.clip.stop(); } catch {}
    this.uttStart = null;
    this.onInterim?.('');
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.lastResult = Date.now();
    if (this.engine === 'browser') { this.srStart(); this.newClipRecorder(); } else this.whisperLoop();
  }
  stop() {
    this.active = false;
    clearInterval(this.dogTimer);
    clearTimeout(this.winTimer);
    clearInterval(this.meterTimer);
    try { this.sr && ((this.sr.onend = null), this.sr.stop()); } catch {}
    try { this.win && ((this.win.onstop = null), this.win.state !== 'inactive' && this.win.stop()); } catch {}
    try { this.clip && ((this.clip.onstop = null), this.clip.state !== 'inactive' && this.clip.stop()); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    try { this.ctx?.close(); } catch {}
    this.onInterim?.('');
  }
}

/* ---------- one-shot voice input (questions, search, choosing a language) ---------- */
let current = null;
export function listenOnce({ rec = 'en-IN', onInterim } = {}) {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(err('unsupported'));
    const r = new SR();
    r.lang = rec;
    r.interimResults = true;
    let final = '';
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; current = null; fn(v); } };
    r.onresult = (e) => {
      this.lastResult = Date.now();
      this.voiceTicks = 0;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      onInterim?.((final + ' ' + interim).trim());
    };
    r.onerror = (e) => finish(reject, err(e.error));
    r.onend = () => (final.trim() ? finish(resolve, { text: final.trim() }) : finish(reject, err('no-speech')));
    try { r.start(); current = r; } catch { finish(reject, err('start-failed')); }
  });
}
export const abortListening = () => { try { current?.abort(); } catch {} };

/* ---------- speech output ---------- */
const VOICE_LANG = { hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN', bn: 'bn-IN', ta: 'ta-IN', te: 'te-IN', gu: 'gu-IN', kn: 'kn-IN', ml: 'ml-IN', pa: 'pa-IN' };
export function speak(text, lang = 'en', { rate = 1, onEnd } = {}) {
  if (!('speechSynthesis' in window) || !text) { onEnd?.(); return false; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/[•\n]+/g, '. '));
  u.lang = VOICE_LANG[lang] || lang;
  const voices = window.speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang === u.lang) || voices.find((x) => x.lang?.startsWith(lang));
  if (v) u.voice = v;
  u.rate = rate;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
  return true;
}
export const stopSpeaking = () => { try { window.speechSynthesis.cancel(); } catch {} };

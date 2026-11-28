// Browser speech helpers + the capture engine used for real (non-demo) lessons.
import { url } from './api.js';
import { recLang } from './i18n.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const recognitionSupported = () => !!SR;

/** One-shot voice input. Resolves {text, confidence}; rejects Error(code). */
export function listenOnce({ lang = 'en', onInterim } = {}) {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(Object.assign(new Error('unsupported'), { code: 'unsupported' }));
    const r = new SR();
    r.lang = typeof lang === 'string' && lang.includes('-') ? lang : recLang(lang);
    r.interimResults = true;
    r.maxAlternatives = 1;
    let final = '', conf = 0, done = false;
    const finish = (fn, v) => { if (!done) { done = true; fn(v); } };
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) { final += res[0].transcript; conf = res[0].confidence || 0.8; } else interim += res[0].transcript;
      }
      onInterim?.((final + interim).trim());
    };
    r.onerror = (e) => finish(reject, Object.assign(new Error(e.error), { code: e.error }));
    r.onend = () => (final.trim() ? finish(resolve, { text: final.trim(), confidence: conf }) : finish(reject, Object.assign(new Error('no-speech'), { code: 'no-speech' })));
    try { r.start(); } catch (e) { finish(reject, Object.assign(new Error('start-failed'), { code: 'start-failed' })); }
    listenOnce.current = r;
  });
}
export const abortListening = () => { try { listenOnce.current?.abort(); } catch {} };

/* ---- text to speech (browser built-in) ---- */
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export function speak(text, lang = 'en', { rate = 1, onEnd } = {}) {
  if (!ttsSupported() || !text) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[•\n]+/g, '. '));
  u.lang = recLang(lang);
  const voices = window.speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang === u.lang) || voices.find((x) => x.lang.startsWith(lang));
  if (v) u.voice = v;
  u.rate = rate;
  u.onend = () => onEnd?.();
  window.speechSynthesis.speak(u);
  return true;
}
export const stopSpeaking = () => ttsSupported() && window.speechSynthesis.cancel();

/* ---- capture engine: classroom microphone OR online-class tab audio ---- */
const WINDOW_MS = 9000;
const pickMime = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';

export class Capture {
  /**
   * mode: 'room' (device mic, noise-suppressed) | 'online' (share a meeting tab with audio)
   * handlers: onLevel(0..1), onEngine('whisper'|'browser'), onError({code,message})
   */
  constructor({ lessonId, mode, teacherLang = 'hi', offsetSec = 0, onLevel, onEngine, onError }) {
    Object.assign(this, { lessonId, mode, teacherLang, onLevel, onEngine, onError });
    this.offsetSec = offsetSec;
    this.active = false;
    this.paused = false;
    this.engine = 'whisper';
  }

  async start() {
    this.t0 = Date.now() - this.offsetSec * 1000;
    try {
      if (this.mode === 'online') {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const at = s.getAudioTracks();
        s.getVideoTracks().forEach((t) => t.stop());
        if (!at.length) { s.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('No audio was shared'), { code: 'NO_TAB_AUDIO' }); }
        this.stream = new MediaStream(at);
        at[0].onended = () => this.active && this.onError?.({ code: 'TAB_ENDED', message: 'The shared tab stopped sharing audio.' });
      } else {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      }
    } catch (e) {
      const code = e.code || (e.name === 'NotAllowedError' ? 'MIC_DENIED' : e.name === 'NotFoundError' ? 'NO_MIC' : 'CAPTURE_FAILED');
      throw Object.assign(new Error(e.message || code), { code });
    }
    this.active = true;
    this.meter();
    this.loop();
  }

  meter() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(this.stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      this.peak = 0;
      this.ctx = ctx;
      this.meterTimer = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / buf.length);
        this.peak = Math.max(this.peak, rms);
        this.onLevel?.(rms);
      }, 150);
    } catch {}
  }

  loop() {
    if (!this.active || this.paused || this.engine !== 'whisper') return;
    const mime = pickMime();
    const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    const parts = [];
    const startedAt = (Date.now() - this.t0) / 1000;
    this.peak = 0;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(parts, { type: rec.mimeType || mime || 'audio/webm' });
      if (this.peak > 0.012 && blob.size > 3000) this.send(blob, startedAt);
      this.loop();
    };
    rec.start();
    this.rec = rec;
    this.winTimer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), WINDOW_MS);
  }

  async send(blob, startedAt) {
    try {
      const r = await fetch(url(`/api/lessons/${this.lessonId}/chunk`), { method: 'POST', headers: { 'Content-Type': blob.type, 'x-chunk-start': String(startedAt) }, body: blob });
      if (r.status === 503) return this.fallback();
      if (!r.ok) this.onError?.({ code: 'STT_FAILED', message: 'Speech service had a problem; still listening.', soft: true });
    } catch {
      this.onError?.({ code: 'NETWORK', message: 'Connection problem sending audio; still listening.', soft: true });
    }
  }

  // No API key on the server: browser recognition for room mode; online mode cannot proceed.
  fallback() {
    if (this.engine === 'browser' || !this.active) return;
    clearTimeout(this.winTimer);
    try { this.rec?.state !== 'inactive' && ((this.rec.onstop = null), this.rec.stop()); } catch {}
    if (this.mode === 'online' || !SR) {
      this.onError?.({ code: 'KEY_NOT_SET', message: this.mode === 'online' ? 'Tab-audio transcription needs the AI key (GROQ_API_KEY), which is not set.' : 'AI key not set and this browser has no speech recognition.' });
      this.engine = 'none';
      return;
    }
    this.engine = 'browser';
    this.onEngine?.('browser');
    this.startSR();
  }

  startSR() {
    const sr = new SR();
    sr.lang = this.teacherLang === 'en' ? 'en-IN' : 'hi-IN';
    sr.continuous = true;
    sr.interimResults = false;
    sr.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal || this.paused) continue;
        const alt = e.results[i][0];
        fetch(url(`/api/lessons/${this.lessonId}/text`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: alt.transcript, conf: alt.confidence || 0.75, t: (Date.now() - this.t0) / 1000 }) }).catch(() => {});
      }
    };
    sr.onerror = (e) => { if (e.error === 'not-allowed') this.onError?.({ code: 'MIC_DENIED', message: 'Microphone permission was denied.' }); };
    sr.onend = () => { if (this.active && !this.paused && this.engine === 'browser') try { sr.start(); } catch {} };
    try { sr.start(); this.sr = sr; } catch {}
  }

  pause() { this.paused = true; clearTimeout(this.winTimer); try { this.rec?.state === 'recording' && this.rec.stop(); } catch {} try { this.sr?.stop(); } catch {} }
  resume() { if (!this.paused) return; this.paused = false; if (this.engine === 'browser') try { this.sr?.start(); } catch {} else this.loop(); }
  stop() {
    this.active = false;
    clearTimeout(this.winTimer);
    clearInterval(this.meterTimer);
    try { this.rec && ((this.rec.onstop = null), this.rec.state !== 'inactive' && this.rec.stop()); } catch {}
    try { this.sr && ((this.sr.onend = null), this.sr.stop()); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    try { this.ctx?.close(); } catch {}
  }
}

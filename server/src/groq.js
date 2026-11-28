// Thin Groq adapter (OpenAI-compatible endpoints). Everything here is optional:
// without GROQ_API_KEY the rest of the app falls back to rules / demo content.

const BASE = 'https://api.groq.com/openai/v1';

export const keyValue = () => {
  const k = (process.env.GROQ_API_KEY || '').trim();
  return k && !/^(your_|placeholder|xxx|changeme)/i.test(k) ? k : '';
};
export const hasKey = () => !!keyValue();

export const models = () => ({
  stt: process.env.GROQ_STT_MODEL || 'whisper-large-v3',
  chat: process.env.GROQ_CHAT_MODEL || 'llama-3.3-70b-versatile',
});

async function call(path, init, timeout = 25000) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { Authorization: `Bearer ${keyValue()}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Groq ${res.status}: ${body.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/** Speech-to-text with Whisper. Returns the verbose_json payload (segments with confidence signals). */
export async function transcribe(buffer, mime, { prompt = '', language } = {}) {
  const form = new FormData();
  const ext = /mp4|m4a/.test(mime) ? 'mp4' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : 'webm';
  form.append('file', new Blob([buffer], { type: mime || 'audio/webm' }), `chunk.${ext}`);
  form.append('model', models().stt);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  form.append('temperature', '0');
  if (prompt) form.append('prompt', prompt.slice(0, 800));
  if (language) form.append('language', language);
  return call('/audio/transcriptions', { method: 'POST', body: form }, 40000);
}

/** Chat completion that must return a JSON object. */
export async function chatJSON(system, user, { temperature = 0.2 } = {}) {
  const data = await call('/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: models().chat,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
      ],
    }),
  });
  const txt = data.choices?.[0]?.message?.content || '{}';
  return JSON.parse(txt);
}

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
  chat: process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b',
  // tried in order when the primary model is rate-limited (free-tier tokens/minute) or unavailable
  fallbacks: (process.env.GROQ_CHAT_FALLBACK_MODELS || 'qwen/qwen3.8-27b,openai/gpt-oss-20b').split(',').map((x) => x.trim()).filter(Boolean),
});

const modelParams = (m) => (/gpt-oss/.test(m) ? { reasoning_effort: 'low' } : /qwen3/.test(m) ? { reasoning_effort: 'none' } : {});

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

/** Chat completion that must return a JSON object. Falls back to a second model on 429/404/5xx. */
export async function chatJSON(system, user, { temperature = 0.2, reasoning } = {}) {
  const m = models();
  const chain = [m.chat, ...m.fallbacks].filter((x, i, a) => x && a.indexOf(x) === i);
  let lastErr;
  for (const model of chain) {
    try {
      const data = await call('/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature,
          ...modelParams(model), // keep reasoning short so replies stay fast in class
          ...(reasoning && /gpt-oss/.test(model) ? { reasoning_effort: reasoning } : {}), // more thinking where accuracy matters more than speed
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
          ],
        }),
      });
      const out = JSON.parse(data.choices?.[0]?.message?.content || '{}');
      Object.defineProperty(out, '_model', { value: model, enumerable: false });
      return out;
    } catch (e) {
      lastErr = e;
      const retryable = !e.status || e.status === 429 || e.status === 404 || e.status >= 500;
      if (!retryable) break;
      console.warn(`[ai] ${model} failed (${e.status || e.cause?.code || e.message}); ${model === chain[chain.length - 1] ? 'no more models' : 'trying fallback'}`);
    }
  }
  throw lastErr;
}

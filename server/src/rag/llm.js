// LangChain chat models for the RAG chains: ChatGroq (open-weight models) with automatic fallbacks.
import { ChatGroq } from '@langchain/groq';
import { hasKey, keyValue } from '../groq.js';

export const llmAvailable = hasKey;

const make = (model) =>
  new ChatGroq({
    apiKey: keyValue(),
    model,
    temperature: 0.1,
    maxRetries: 0,
    ...(/gpt-oss/.test(model) ? { reasoningEffort: 'low' } : /qwen3/.test(model) ? { reasoningEffort: 'none' } : {}),
  }).withConfig({ response_format: { type: 'json_object' } });

/** Primary model, then fallbacks when rate-limited (free tier) or unavailable. */
export function jsonModel() {
  const primary = process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b';
  const fallbacks = (process.env.GROQ_CHAT_FALLBACK_MODELS || 'qwen/qwen3.8-27b,openai/gpt-oss-20b').split(',').map((x) => x.trim()).filter(Boolean);
  const [first, ...rest] = [primary, ...fallbacks].filter((x, i, a) => x && a.indexOf(x) === i);
  return make(first).withFallbacks({ fallbacks: rest.map(make) });
}

/** Same fallbacks, but free-form text output (used by the language adaptation agent). */
export function textModel() {
  const primary = process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b';
  const fallbacks = (process.env.GROQ_CHAT_FALLBACK_MODELS || 'qwen/qwen3.8-27b,openai/gpt-oss-20b').split(',').map((x) => x.trim()).filter(Boolean);
  const [first, ...rest] = [primary, ...fallbacks].filter((x, i, a) => x && a.indexOf(x) === i);
  const mk = (model) => new ChatGroq({ apiKey: keyValue(), model, temperature: 0.1, maxRetries: 0, ...(/gpt-oss/.test(model) ? { reasoningEffort: 'low' } : /qwen3/.test(model) ? { reasoningEffort: 'none' } : {}) });
  return mk(first).withFallbacks({ fallbacks: rest.map(mk) });
}

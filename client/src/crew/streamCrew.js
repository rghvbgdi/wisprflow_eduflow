import { url } from '../api.js';

/** POST /api/crew/ask and read the NDJSON stream: onEvent(e) per line; resolves with the final event. */
export async function streamCrew(payload, onEvent) {
  const res = await fetch(url('/api/crew/ask'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok || !res.body) throw new Error('CREW_HTTP_' + res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let final = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try { const e = JSON.parse(line); onEvent(e); if (e.type === 'final') final = e; } catch {}
    }
  }
  if (!final) throw new Error('CREW_NO_FINAL');
  return final;
}

/** Folds one stream event into the crew state held on a doubt: { guard, plan, agents }. */
export function reduceCrew(c, e) {
  const crew = c || { guard: null, plan: null, agents: {} };
  if (e.type === 'guard') return { ...crew, guard: e.status };
  if (e.type === 'plan') return { ...crew, plan: e.steps, intent: e.intent };
  if (e.type === 'agent_start') return { ...crew, agents: { ...crew.agents, [e.agent]: { status: 'working' } } };
  if (e.type === 'agent_done') return { ...crew, agents: { ...crew.agents, [e.agent]: { status: e.status, summary: e.summary, ms: e.ms, verdict: e.verdict } } };
  return crew;
}

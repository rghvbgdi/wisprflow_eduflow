// Keeps the live class when you leave it (e.g. to the Teacher view) and come back: messages, doubts, diagrams, the guided demo
// position and the clock. In memory (survives navigation, keeps audio clips) plus sessionStorage (survives a reload, without audio).
const mem = new Map();
const SK = 'eduflow.session.';
let active = null; // { hash } of the room with something in it, for "Back to class"

const clean = (state) => ({
  ...state,
  segments: (state.segments || []).map((s) => ({
    ...s,
    ...(s.crew === 'loading' ? { crew: undefined } : {}),
    ...(s.diagram === 'loading' ? { diagram: undefined } : {}),
    ...(s.classCtx === 'loading' ? { classCtx: undefined } : {}),
    ...(s.simpler === '…' ? { simpler: undefined } : {}),
  })),
  doubts: (state.doubts || []).filter((d) => d.phase !== 'processing'),
});

export function loadSession(key) {
  if (mem.has(key)) return mem.get(key);
  try { const raw = sessionStorage.getItem(SK + key); if (raw) { const s = JSON.parse(raw); mem.set(key, s); return s; } } catch {}
  return null;
}
export function saveSession(key, state) {
  const s = clean(state);
  mem.set(key, s);
  if (s.hash) rememberRoom(s.hash);
  try { sessionStorage.setItem(SK + key, JSON.stringify({ ...s, audio: {} })); } catch {}
}
export function touchClock(key, seconds) { const s = mem.get(key); if (s) s.clock = seconds; }
export function clearSession(key) { mem.delete(key); try { sessionStorage.removeItem(SK + key); } catch {} }
/** The class page to go back to: remembered as soon as a room is opened (even before anything is said) and across reloads. */
export function rememberRoom(hash) { if (!/^#\/room/.test(hash || '')) return; active = { hash }; try { sessionStorage.setItem('eduflow.lastRoom', hash); } catch {} }
export function activeClass() {
  if (active?.hash) return active;
  try { const h = sessionStorage.getItem('eduflow.lastRoom'); if (h) { active = { hash: h }; return active; } } catch {}
  return null;
}

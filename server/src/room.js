// Teacher view: students choose to send a saved doubt to their class code; the teacher sees what confused whom, live.
// In-memory only (stateless restarts are fine), anonymous ("Student 3"), no audio, nothing is sent unless the student presses send.
const rooms = new Map(); // code -> { doubts: Map<id, doubt>, aliases: Map<studentId, n>, clients: Set<res>, last }
const TTL = 6 * 3600 * 1000;
const MAX_DOUBTS = 600;
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const cleanCode = (c) => { const x = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return x.length >= 3 && x.length <= 8 ? x : null; };
const room = (code) => { let r = rooms.get(code); if (!r) { r = { doubts: new Map(), aliases: new Map(), clients: new Set(), plan: null, coverage: null, last: Date.now() }; rooms.set(code, r); } r.last = Date.now(); return r; };

const toks = (t) => new Set((String(t).toLowerCase().match(/[a-zऀ-ॿ0-9]{3,}/g) || []));
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };

const mostCommon = (xs) => { const c = {}; xs.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };

/** Doubts on (nearly) the same teacher sentence form one cluster, because every student's recognition words it slightly differently. */
export function cluster(doubts) {
  const groups = [];
  for (const d of doubts) {
    const tk = toks(d.text);
    const g = groups.find((x) => jaccard(x.tk, tk) >= 0.5 || (Math.abs(x.t - d.t) <= 2 && jaccard(x.tk, tk) >= 0.3));
    if (g) g.items.push(d); else groups.push({ tk, t: d.t, items: [d] });
  }
  return groups.map((g) => {
    const ids = g.items.map((d) => d.id);
    const students = [...new Set(g.items.map((d) => d.alias))];
    const pages = {};
    g.items.forEach((d) => { if (d.page) pages[d.page] = (pages[d.page] || 0) + 1; });
    return {
      id: ids[0], text: g.items[0].text, t: g.t, count: students.length, students,
      notes: g.items.filter((d) => d.note).map((d) => ({ alias: d.alias, lang: d.lang, note: d.note, simulated: !!d.simulated })),
      pages: Object.entries(pages).sort((a, b) => b[1] - a[1]).map(([p, n]) => ({ page: p, n })),
      section: mostCommon(g.items.map((d) => d.section).filter(Boolean)),
      status: g.items.every((d) => d.status === 'resolved') ? 'resolved' : 'open',
      ids, at: Math.max(...g.items.map((d) => d.at)), simulated: g.items.every((d) => d.simulated),
    };
  }).sort((a, b) => (a.status === 'resolved') - (b.status === 'resolved') || b.count - a.count || b.at - a.at);
}

export function snapshot(code) {
  const r = rooms.get(code);
  const doubts = r ? [...r.doubts.values()] : [];
  const live = new Set(doubts.filter((d) => Date.now() - d.at < 30 * 60 * 1000).map((d) => d.student));
  return { code, plan: r?.plan || null, coverage: r?.coverage || null, students: new Set(doubts.map((d) => d.student)).size, active: live.size, doubts: doubts.length, clusters: cluster(doubts), resolvedIds: doubts.filter((d) => d.status === 'resolved').map((d) => d.id) };
}
const push = (code) => { const r = rooms.get(code); if (!r) return; const data = `data: ${JSON.stringify(snapshot(code))}\n\n`; for (const c of r.clients) { try { c.write(data); } catch {} } };

export function upsertDoubt(code, input) {
  const r = room(code);
  const student = str(input.student, 24) || 'anon';
  const segKey = str(input.segKey, 60);
  const text = str(input.text, 400);
  if (!segKey || text.length < 3) return { error: 'BAD_DOUBT' };
  if (!r.aliases.has(student)) r.aliases.set(student, r.aliases.size + 1);
  const id = `${student}|${segKey}`;
  if (!r.doubts.has(id) && r.doubts.size >= MAX_DOUBTS) return { error: 'ROOM_FULL' };
  const prev = r.doubts.get(id);
  const d = {
    id, student, alias: `Student ${r.aliases.get(student)}`, text, t: Math.max(0, Number(input.t) || 0),
    note: str(input.note, 300), page: /^\d{1,3}$/.test(String(input.page || '')) ? String(input.page) : '', lang: str(input.lang, 8) || 'en',
    status: prev?.status === 'resolved' && prev.note === str(input.note, 300) ? 'resolved' : 'open', at: Date.now(), simulated: !!input.simulated, section: prev?.section || '',
  };
  r.doubts.set(id, d);
  push(code);
  return { ok: true, id, alias: d.alias };
}
export function retractDoubt(code, student, segKey) {
  const r = rooms.get(code);
  if (!r) return { ok: true };
  r.doubts.delete(`${str(student, 24)}|${str(segKey, 60)}`);
  push(code);
  return { ok: true };
}
export function resolveDoubts(code, ids, resolved = true) {
  const r = rooms.get(code);
  if (!r) return { ok: true };
  for (const id of Array.isArray(ids) ? ids.slice(0, 200) : []) { const d = r.doubts.get(String(id)); if (d) d.status = resolved ? 'resolved' : 'open'; }
  push(code);
  return { ok: true };
}
export function clearSimulated(code) {
  const r = rooms.get(code);
  if (r) for (const [id, d] of r.doubts) if (d.simulated) r.doubts.delete(id);
  push(code);
}
export function subscribe(code, res) {
  const r = room(code);
  r.clients.add(res);
  res.write(`data: ${JSON.stringify(snapshot(code))}\n\n`);
  const beat = setInterval(() => { try { res.write(': keep-alive\n\n'); } catch {} }, 20000);
  res.on('close', () => { clearInterval(beat); r.clients.delete(res); });
}
setInterval(() => { for (const [c, r] of rooms) if (!r.clients.size && Date.now() - r.last > TTL) rooms.delete(c); }, 600000).unref?.();

/** The teacher's plan for today: one chapter and the sections to cover. Shared with every student in the room. */
export function setPlan(code, plan) {
  const ch = Number(plan?.chapter);
  if (!Number.isInteger(ch) || ch < 1) return { error: 'BAD_PLAN' };
  const sections = (Array.isArray(plan.sections) ? plan.sections : []).slice(0, 12).map((s) => ({ num: /^\d{1,2}\.\d{1,2}$/.test(String(s?.num)) ? String(s.num) : null, title: str(s?.title, 80), page: Number(s?.page) || null })).filter((s) => s.num);
  const r = room(code);
  r.plan = { chapter: ch, chapterTitle: str(plan.chapterTitle, 80), sections, at: Date.now() };
  r.coverage = null;
  push(code);
  return { ok: true, plan: r.plan };
}
/** Coverage computed by the class (only section numbers, statuses and counts are shared, never the transcript). */
export function setCoverage(code, cov) {
  const sections = (Array.isArray(cov?.sections) ? cov.sections : []).slice(0, 60).map((s) => ({ chapter: Number(s.chapter) || 0, num: /^\d{1,2}\.\d{1,2}$/.test(String(s.num)) ? String(s.num) : '', status: ['covered', 'touched', 'missed'].includes(s.status) ? s.status : 'touched', lines: Math.max(0, Number(s.lines) || 0), firstT: Number(s.firstT) || 0, planned: !!s.planned }));
  room(code).coverage = { sections, summary: cov?.summary || null, at: Date.now() };
  push(code);
  return { ok: true };
}
export function setDoubtSection(code, id, section) {
  const d = rooms.get(code)?.doubts.get(id);
  if (d && /^\d{1,2}\.\d{1,2}$/.test(section || '')) { d.section = section; push(code); }
}

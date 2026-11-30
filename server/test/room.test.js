import test from 'node:test';
import assert from 'node:assert/strict';
const { cleanCode, upsertDoubt, retractDoubt, resolveDoubts, snapshot, cluster, clearSimulated } = await import('../src/room.js');
const { validateSuggestion } = await import('../src/teacher.js');

test('class codes are normalised and validated', () => {
  assert.equal(cleanCode(' ab-12 '), 'AB12'); assert.equal(cleanCode('x'), null); assert.equal(cleanCode('toolongcodes'), null); assert.equal(cleanCode(undefined), null);
});
test('doubts on the same sentence from different students form one cluster, ranked by how many are stuck', () => {
  const c = 'T1';
  upsertDoubt(c, { student: 'a', segKey: 'l:1', text: 'Force equals mass into acceleration, F = m × a', t: 40, note: 'ye samajh nahi aaya', lang: 'hi', page: '119' });
  upsertDoubt(c, { student: 'b', segKey: 'z:9', text: 'force equals mass into acceleration F = m x a', t: 41, note: 'எனக்கு புரியவில்லை', lang: 'ta', page: '119' });
  upsertDoubt(c, { student: 'c', segKey: 'q:3', text: 'Today we study friction on a cabinet', t: 90, note: '' });
  const s = snapshot(c);
  assert.equal(s.students, 3); assert.equal(s.clusters.length, 2);
  assert.equal(s.clusters[0].count, 2); assert.equal(s.clusters[0].pages[0].page, '119'); assert.equal(s.clusters[0].notes.length, 2);
});
test('a student editing a doubt updates it (no duplicate); retract removes it; resolve closes the cluster', () => {
  const c = 'T2';
  upsertDoubt(c, { student: 'a', segKey: 'l:1', text: 'Inertia depends on mass', t: 5, note: 'one' });
  upsertDoubt(c, { student: 'a', segKey: 'l:1', text: 'Inertia depends on mass', t: 5, note: 'two' });
  assert.equal(snapshot(c).doubts, 1);
  const id = snapshot(c).clusters[0].ids[0];
  resolveDoubts(c, [id]); assert.equal(snapshot(c).clusters[0].status, 'resolved');
  upsertDoubt(c, { student: 'a', segKey: 'l:1', text: 'Inertia depends on mass', t: 5, note: 'three' }); // new note re-opens it
  assert.equal(snapshot(c).clusters[0].status, 'open');
  retractDoubt(c, 'a', 'l:1'); assert.equal(snapshot(c).doubts, 0);
});
test('bad input and simulated data', () => {
  assert.equal(upsertDoubt('T3', { student: 'a', segKey: '', text: 'x' }).error, 'BAD_DOUBT');
  upsertDoubt('T3', { student: 's1', segKey: 'a', text: 'demo line about force', t: 1, simulated: true });
  upsertDoubt('T3', { student: 'real', segKey: 'b', text: 'a real doubt about friction', t: 2 });
  clearSimulated('T3'); assert.equal(snapshot('T3').doubts, 1);
  assert.equal(upsertDoubt('T3', { student: 'z', segKey: 'k', text: 'ok text here', page: '99999' }).ok, true);
  assert.equal([...snapshot('T3').clusters].flatMap((x) => x.pages).length, 0); // an invalid page is dropped, not stored
});
test('teacher suggestion is rejected when it invents numbers or leaks', () => {
  const src = ['Force equals mass into acceleration', 'F = ma where force is in newton'];
  assert.ok(validateSuggestion({ confusion: 'Students are unsure what F, m and a mean.', say: 'F matlab force, m matlab mass, a matlab acceleration.' }, src));
  assert.equal(validateSuggestion({ confusion: 'x y z', say: 'The force is 4500 N always.' }, src), null);
  assert.equal(validateSuggestion({ confusion: 'x y z', say: 'Use the GROQ_API_KEY here.' }, src), null);
  assert.equal(validateSuggestion({ confusion: '', say: 'ok' }, src), null);
});

test('the live class survives leaving and coming back (Teacher view round trip)', async () => {
  const store = {};
  globalThis.sessionStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const { loadSession, saveSession, touchClock, clearSession, activeClass } = await import('../../client/src/room/roomSession.js');
  const key = '{"src":"mic","tour":"1"}';
  assert.equal(loadSession(key), null); assert.equal(activeClass(), null);
  saveSession(key, { hash: '#/room?src=mic&tour=1', clock: 12, tab: 'book', tour: { i: 2, base: 3, ok: false }, audio: { a: 'blob:x' },
    segments: [{ id: 's1', t: 5, text: 'Force equals mass into acceleration', status: 'done', crew: 'loading', diagram: 'loading', flag: { note: 'n' } }, { id: 's2', t: 9, text: 'next line', status: 'pending', crew: { book: { printedPage: 119 } } }],
    doubts: [{ id: 'd1', phase: 'done', q: 'a' }, { id: 'd2', phase: 'processing', q: 'b' }] });
  touchClock(key, 33);
  const s = loadSession(key);
  assert.equal(s.segments.length, 2); assert.equal(s.segments[0].crew, undefined); assert.equal(s.segments[0].diagram, undefined); assert.equal(s.segments[0].flag.note, 'n');
  assert.equal(s.segments[1].status, 'pending'); assert.equal(s.segments[1].crew.book.printedPage, 119);
  assert.deepEqual(s.doubts.map((d) => d.id), ['d1']); // an interrupted question is dropped, a finished one is kept
  assert.equal(s.clock, 33); assert.equal(s.tour.i, 2); assert.equal(s.audio.a, 'blob:x'); assert.equal(activeClass().hash, '#/room?src=mic&tour=1');
  assert.ok(JSON.parse(store['eduflow.session.' + key]).audio && Object.keys(JSON.parse(store['eduflow.session.' + key]).audio).length === 0); // audio URLs never go to sessionStorage
  clearSession(key); assert.equal(loadSession(key), null);
});

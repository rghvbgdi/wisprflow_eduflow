import test from 'node:test';
import assert from 'node:assert/strict';
const { outlineFrom, topSection } = await import('../src/rag/outline.js');
const { aggregate } = await import('../src/rag/coverage.js');
const { setPlan, setCoverage, upsertDoubt, setDoubtSection, snapshot } = await import('../src/room.js');

const M = (ch, title, sn, st, p) => ({ chapterNumber: ch, chapter: title, sectionNumber: sn, section: st, printedPage: p, page: p + 10 });
test('outline: chapters and sections come from the book metadata; sub-sections fold into their section; order is numeric', () => {
  const o = outlineFrom([
    M(9, 'Force', '9.1', 'Balanced and Unbalanced', 115), M(9, 'Force', '9.1', 'Balanced and Unbalanced', 115),
    M(9, 'Force', '9.10', 'Tenth', 130), M(9, 'Force', '9.10', 'Tenth', 130),
    M(9, 'Force', '9.2', 'First Law of Motion', 116), M(9, 'Force', '9.2', 'First Law of Motion', 117), M(9, 'Force', '9.2.1', 'A sub heading', 117),
    M(9, 'Force', '', '', 118), M(13, 'Why Do We Fall Ill?', '', '', 150), M(13, 'Why Do We Fall Ill?', '', '', 151),
    M(9, 'Force', '9.99', 'Lonely heading seen once', 120),
  ]);
  const c9 = o.chapters.find((c) => c.number === 9);
  assert.deepEqual(c9.sections.map((s) => s.num), ['9.1', '9.2', '9.10']); // numeric order, one-off headings dropped
  assert.equal(c9.sections[1].title, 'First Law of Motion'); assert.deepEqual(c9.sections[1].subs, ['9.2', '9.2.1']); assert.equal(c9.sections[1].page, 116); assert.equal(c9.sections[1].pdf, 126);
  assert.equal(o.chapters.find((c) => c.number === 13).sections.length, 0); // a chapter without readable headings is offered whole, not invented
  assert.equal(topSection('9.4.1'), '9.4'); assert.equal(topSection(''), '');
});
test('coverage: planned vs covered vs missed vs extra, and what counts as covered', () => {
  const plan = { chapter: 9, sections: [{ num: '9.2' }, { num: '9.3' }, { num: '9.4' }] };
  const hits = [
    { id: 'a', t: 10, chapter: 9, section: '9.2', score: 0.55 }, { id: 'b', t: 30, chapter: 9, section: '9.2', score: 0.5 }, // two lines -> covered
    { id: 'c', t: 50, chapter: 9, section: '9.3', score: 0.5 }, // one weak line -> touched
    { id: 'd', t: 70, chapter: 9, section: '9.5', score: 0.7 }, // not planned, one very clear line -> covered (extra)
  ];
  const r = aggregate(hits, plan);
  const by = Object.fromEntries(r.sections.map((s) => [s.num, s]));
  assert.equal(by['9.2'].status, 'covered'); assert.equal(by['9.2'].lines, 2); assert.equal(by['9.2'].firstT, 10);
  assert.equal(by['9.3'].status, 'touched'); assert.equal(by['9.4'].status, 'missed');
  assert.equal(by['9.5'].planned, false); assert.equal(by['9.5'].status, 'covered');
  assert.deepEqual(r.summary, { planned: 3, covered: 1, touched: 1, missed: 1, extra: 1 });
  assert.equal(aggregate([], plan).summary.missed, 3);
  assert.equal(aggregate(hits, null).sections.every((s) => s.planned === false), true);
});
test('room: plan is validated and shared, coverage shares counts only, a doubt learns its section', () => {
  assert.equal(setPlan('P1', { chapter: 'x' }).error, 'BAD_PLAN');
  setPlan('P1', { chapter: 9, chapterTitle: 'Force and Laws of Motion', sections: [{ num: '9.2', title: 'First Law' }, { num: 'bad', title: 'x' }, { num: '9.3', title: 'Inertia', page: 119 }] });
  assert.deepEqual(snapshot('P1').plan.sections.map((s) => s.num), ['9.2', '9.3']);
  setCoverage('P1', { sections: [{ chapter: 9, num: '9.2', status: 'covered', lines: 2, firstT: 10, planned: true, text: 'SECRET TRANSCRIPT' }, { num: 'zz', status: 'weird' }], summary: { planned: 2 } });
  const cov = snapshot('P1').coverage;
  assert.equal(cov.sections[0].status, 'covered'); assert.equal('text' in cov.sections[0], false); assert.equal(cov.sections[1].num, '');
  const { id } = upsertDoubt('P1', { student: 's1', segKey: 'k', text: 'friction opposes the motion', t: 5 });
  setDoubtSection('P1', id, '9.6'); setDoubtSection('P1', id, 'not-a-section');
  assert.equal(snapshot('P1').clusters[0].section, '9.6');
  setPlan('P1', { chapter: 10, sections: [] }); assert.equal(snapshot('P1').coverage, null); // a new plan starts a fresh coverage
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { seedLessons } from '../src/seed.js';
import { answer, classify } from '../src/qa.js';
import { extractProtected, missingProtected } from '../src/terms.js';

const segs = seedLessons().find((l) => l.id === 'physics-newton-2').demoScript;

test('classifies the three brief questions', () => {
  assert.equal(classify('What did I miss in the last two minutes?').type, 'missed');
  assert.equal(classify('Can you explain that example in simple Hindi?').type, 'simplify_example');
  assert.equal(classify('Where did the teacher explain the second step?').type, 'search');
});

test('"second step" resolves to the step-2 passage with a timestamp', async () => {
  const a = await answer({ question: 'Where did the teacher explain the second step?', segments: segs, lang: 'en' });
  assert.equal(a.found, true);
  assert.equal(a.citations[0].segId, 's12');
  assert.match(a.speak, /04:58/);
});

test('unrelated question is not answered, closest passage offered at most', async () => {
  const a = await answer({ question: 'Who discovered penicillin?', segments: segs, lang: 'en' });
  assert.equal(a.found, false);
});

test('unclear passage is never presented as fact', async () => {
  const a = await answer({ question: 'What did I miss in the last 2 minutes?', segments: segs.slice(0, 9), lang: 'en' });
  assert.match(a.text, /unclear/i);
});

test('ambiguous question gets one follow-up with options', async () => {
  const a = await answer({ question: 'explain that', segments: segs, lang: 'en' });
  assert.ok(a.clarify);
  assert.ok(a.options.length > 0);
});

test('protected terms are extracted and a dropped number is detected', () => {
  const p = extractProtected('So F = m × a, यानी force 10 N', ['force']);
  assert.ok(p.some((x) => x.includes('F = m')));
  assert.ok(p.includes('10 N'));
  assert.deepEqual(missingProtected('Force is ten newtons', ['10 N']), ['10 N']);
  assert.deepEqual(missingProtected('force is 10N', ['10 N']), []);
});

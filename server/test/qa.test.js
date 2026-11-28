import test from 'node:test';
import assert from 'node:assert/strict';
import { seedLessons } from '../src/seed.js';
import { answer, classify } from '../src/qa.js';
import { extractProtected, missingProtected, hardTerms } from '../src/terms.js';
import { isJunk } from '../src/stt-filter.js';

const segs = seedLessons()[1].demoScript;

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

test('unrelated question is not answered', async () => {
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

test('unsupported answer language falls back to English templates without AI', async () => {
  const a = await answer({ question: 'What did I miss in the last 2 minutes?', segments: segs, lang: 'ta' });
  assert.equal(a.found, true);
  assert.match(a.text, /happened/);
});

test('protected terms: extraction and a dropped number is detected', () => {
  const p = extractProtected('So F = m × a, यानी force 10 N', ['force']);
  assert.ok(p.some((x) => x.includes('F = m')));
  assert.ok(p.includes('10 N'));
  assert.deepEqual(missingProtected('Force is ten newtons', ['10 N']), ['10 N']);
  assert.deepEqual(missingProtected('force is 10N', ['10 N']), []);
  assert.deepEqual(hardTerms('mass 5 kg, acceleration 2 m/s², F = m × a').sort(), ['2 m/s²', '5 kg', 'F = m × a'].sort());
});

test('Whisper hallucinations on silence are dropped, real speech kept', () => {
  assert.equal(isJunk('END', -0.94, 0.09), true);
  assert.equal(isJunk('Thank you.', -0.5, 0.3), true);
  assert.equal(isJunk('.', -0.7, 0.7), true);
  assert.equal(isJunk('So F = m a', -0.2, 0.05), false);
  assert.equal(isJunk('अब दूसरा example देखते हैं', -0.4, 0.1), false);
});

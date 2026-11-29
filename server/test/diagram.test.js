import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDiagram } from '../src/diagram.js';

const said = 'a 5 kg block is pushed with a force of 10 N to the right, weight acts down';
test('free body: valid, directions normalised', () => {
  const d = cleanDiagram({ type: 'Free Body', object: { label: '5 kg' }, forces: [{ dir: 'East', label: 'F = 10 N' }, { dir: 'downward', label: 'W' }, { dir: 'sideways', label: 'x' }] }, said);
  assert.equal(d.type, 'free_body'); assert.deepEqual(d.forces.map((f) => f.dir), ['right', 'down']);
});
test('rejects numbers the teacher never said', () => {
  const d = cleanDiagram({ type: 'free_body', object: { label: '5 kg' }, forces: [{ dir: 'right', label: 'F = 25 N' }] }, said);
  assert.equal(d.type, 'none');
});
test('none passes through; garbage throws', () => {
  assert.equal(cleanDiagram({ type: 'none', reason: 'chat' }).type, 'none');
  assert.throws(() => cleanDiagram(null)); assert.throws(() => cleanDiagram({ type: 'flow', steps: ['one'] }, ''));
  assert.throws(() => cleanDiagram({ type: 'hologram' }, ''));
});
test('graph needs 2+ numeric points; flow accepts strings', () => {
  assert.equal(cleanDiagram({ type: 'graph', points: [[0, 0], [2, 4], ['x', 1]] }, 'at 2 seconds 4 metres').points.length, 2);
  assert.equal(cleanDiagram({ type: 'flow', steps: ['evaporation', 'condensation', 'rain'] }, '').steps.length, 3);
});
test('spoken number words ground drawn numbers (English and Hindi)', () => {
  const g = (txt) => cleanDiagram({ type: 'graph', points: [[2, 4], [4, 8]] }, txt);
  assert.equal(g('two seconds four metres and four seconds eight metres').type, 'graph');
  assert.equal(g('दो सेकंड में चार मीटर, चार सेकंड में आठ मीटर').type, 'graph');
});

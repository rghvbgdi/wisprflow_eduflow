import test from 'node:test';
import assert from 'node:assert/strict';
const { parseCrewCommand: p, resolveCrewCommand: r } = await import('../../client/src/voice/crewCommand.js');

test('agent + message number, in English', () => {
  assert.deepEqual(p('Book Agent, run on message 3'), { agents: ['book'], refs: [3], ask: false });
  assert.deepEqual(p('class agent number two'), { agents: ['class'], refs: [2], ask: false });
  assert.deepEqual(p('Visual Agent on #4'), { agents: ['visual'], refs: [4], ask: false });
  assert.deepEqual(p('language agent do message five please'), { agents: ['language'], refs: [5], ask: false });
});
test('Hindi / Hinglish names and numerals', () => {
  assert.deepEqual(p('बुक एजेंट मैसेज 3 पर चलाओ'), { agents: ['book'], refs: [3], ask: false });
  assert.deepEqual(p('क्लास एजेंट मैसेज तीन'), { agents: ['class'], refs: [3], ask: false });
  assert.deepEqual(p('Visual agent message ek karo'), { agents: ['visual'], refs: [1], ask: false });
  assert.deepEqual(p('बुक एजेंट मैसेज ३'), { agents: ['book'], refs: [3], ask: false });
});
test('last / previous, several agents, and "this" (the app then asks which message)', () => {
  assert.deepEqual(p('book agent on the last one'), { agents: ['book'], refs: ['last'], ask: false });
  assert.deepEqual(p('class agent and visual agent on the previous message'), { agents: ['class', 'visual'], refs: ['prev'], ask: false });
  assert.deepEqual(p('Book agent on 2 and visual agent on 3'), { agents: ['book', 'visual'], refs: [2, 3], ask: false });
  assert.deepEqual(p('Language agent, do this'), { agents: ['language'], refs: [], ask: true });
  assert.deepEqual(p('visual agent'), { agents: ['visual'], refs: [], ask: true });
});
test('ordinary questions and chatter are NOT commands', () => {
  for (const q of ['What is Newton first law?', 'What does the book agent do?', 'क्या है बल?', 'Who wrote Julius Caesar?', 'Homework क्या है?', 'The book is on page 3', 'Explain the last formula simply', 'We will study the class of 9 today in the language of physics, which is a visual subject'])
    assert.equal(p(q), null, q);
});
test('resolving against the number of messages on screen', () => {
  assert.deepEqual(r(p('book agent on 3'), 5), { runs: [{ agent: 'book', index: 3 }] });
  assert.deepEqual(r(p('book agent on the last one'), 5), { runs: [{ agent: 'book', index: 5 }] });
  assert.deepEqual(r(p('class agent on previous'), 5), { runs: [{ agent: 'class', index: 4 }] });
  assert.deepEqual(r(p('class agent and visual agent on 2'), 5), { runs: [{ agent: 'class', index: 2 }, { agent: 'visual', index: 2 }] });
  assert.deepEqual(r(p('book agent on 2 and visual agent on 3'), 5), { runs: [{ agent: 'book', index: 2 }, { agent: 'visual', index: 3 }] });
  assert.deepEqual(r(p('language agent do this'), 5), { popup: ['language'] });
  assert.match(r(p('book agent on 9'), 5).error, /no message 9/);
  assert.match(r(p('book agent on 0'), 5).error, /no message 0/);
  assert.match(r(p('book agent on previous'), 1).error, /no message 0/);
  assert.match(r(p('book agent on 3'), 0).error, /no messages yet/);
  assert.match(r(p('book agent, class agent and visual agent on 1 and 2'), 5).error, /several agents/);
});

test('what the screenshot showed: Hindi-script mangling of English commands, and a message number must never trigger the pop-up', () => {
  assert.deepEqual(p("लैंग्वेज इन'टी रन ऑन मैसेज वन"), { agents: ['language'], refs: [1], ask: false });
  assert.deepEqual(p('बुक एजेंट रन ऑन मैसेज टू'), { agents: ['book'], refs: [2], ask: false });
  assert.deepEqual(p('Language agent run on message one'), { agents: ['language'], refs: [1], ask: false });
  assert.deepEqual(p('class agents run on message 4'), { agents: ['class'], refs: [4], ask: false });
  assert.deepEqual(p('visual run on message 2'), { agents: ['visual'], refs: [2], ask: false });
  assert.deepEqual(r(p('Language agent run on message one'), 3), { runs: [{ agent: 'language', index: 1 }] });
  for (const q of ['Who wrote Julius Caesar?', 'run the book on the table', 'the book on message boards']) assert.equal(p(q), null, q);
});

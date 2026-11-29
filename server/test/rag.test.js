import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPageText, parseToc, detectOffset, assignChapters } from '../src/rag/pages.js';
import { parseTavilyText, googleLink } from '../src/rag/web.js';

test('table of contents is parsed from the book text', () => {
  const toc = parseToc('CONTENTS\nFOREWORDiii\nChapter  1MATTER IN OUR SURROUNDINGS1\nChapter  2IS MATTER AROUND US PURE?14\nChapter  4STRUCTURE \nOF \nTHE ATOM46\nChapter  3ATOMS AND MOLECULES31');
  assert.deepEqual(toc.map((c) => [c.number, c.printedPage]), [[1, 1], [2, 14]]); // out-of-order entry ignored
  assert.equal(toc[1].title, 'Is Matter Around Us Pure?');
  const t2 = parseToc('Chapter  3ATOMS AND MOLECULES31 Chapter  4STRUCTURE \nOF \nTHE ATOM46 Chapter  5THE FUNDAMENTAL UNIT OF LIFE57');
  assert.equal(t2[1].title, 'Structure of the Atom');
});

test('page offset comes from running headers; chapters map by printed page; front matter is dropped', () => {
  const pages = [{ page: 5, raw: 'PREFACE' }, { page: 12, raw: 'SCIENCE2\ntext' }, { page: 14, raw: 'SCIENCE4\ntext' }, { page: 16, raw: 'SCIENCE6\ntext' }];
  assert.equal(detectOffset(pages), 10);
  const toc = [{ number: 1, title: 'Matter', printedPage: 1 }, { number: 2, title: 'Pure', printedPage: 14 }];
  const out = assignChapters([{ page: 5 }, { page: 11 }, { page: 23 }, { page: 24 }], toc, 10);
  assert.deepEqual(out.map((p) => [p.page, p.chapter.number]), [[11, 1], [23, 1], [24, 2]]);
});

test('running headers and hyphenation are cleaned, body text is kept', () => {
  const toc = [{ number: 1, title: 'Matter in Our Surroundings', printedPage: 1 }];
  const t = cleanPageText('SCIENCE12\nMATTER IN OUR SURROUNDINGS3\n2018-19\nParticles of matter are con-\ntinuously moving.\n14', toc);
  assert.equal(t, 'Particles of matter are continuously moving.');
});

test('Tavily MCP output with ID / Raw Content / Favicon / Images is parsed', () => {
  const sample = `Answer: Ohm's law relates V, I and R.
Detailed Results:

Title: Ohm's Law - Wikipedia
ID: abc123
URL: https://en.wikipedia.org/wiki/Ohm%27s_law
Content: Current is proportional to voltage.
Favicon: https://en.wikipedia.org/favicon.ico

Title: Khan Academy
URL: https://www.khanacademy.org/ohm
Content: V = I x R
second line
Raw Content: very long page text

Images:

[1] URL: https://img.example/x.png`;
  const r = parseTavilyText(sample);
  assert.equal(r.length, 2);
  assert.equal(r[0].url, 'https://en.wikipedia.org/wiki/Ohm%27s_law');
  assert.equal(r[0].content, 'Current is proportional to voltage.');
  assert.match(r[1].content, /V = I x R\nsecond line/);
  assert.ok(!r[1].content.includes('Raw Content'));
  assert.equal(parseTavilyText('nothing useful').length, 0);
  assert.match(googleLink('what is ohm law'), /google\.com\/search\?q=what%20is%20ohm%20law/);
});

import { bestSnippet } from '../src/rag/book.js';
test('the snippet shown as a source is the sentence that matches the question, not the chunk start', () => {
  const chunk = 'Look at the situations given in Fig. 8.2. If the bowling speed is 143 km per hour what does it mean? Speed has only magnitude. Velocity is speed with direction. It needs both magnitude and direction to describe motion. The signboard shows distance.';
  const s = bestSnippet(chunk, 'difference between speed and velocity direction');
  assert.match(s, /Velocity is speed with direction/);
  assert.ok(!s.startsWith('Look at'));
});

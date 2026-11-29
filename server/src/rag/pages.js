// PDF text cleaning + chapter mapping from the book's own table of contents (pure functions, unit-tested).

const titleCase = (s) =>
  s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Of|In|And|The|To|On|For|Us)\b/g, (w) => (w === 'Us' ? 'Us' : w.toLowerCase())).replace(/^./, (c) => c.toUpperCase());

/** "Chapter  4STRUCTURE \nOF \nTHE ATOM46" -> [{ number: 4, title: 'Structure of the Atom', printedPage: 46 }, ...] */
export function parseToc(text) {
  const flat = String(text || '').replace(/\s+/g, ' ');
  const out = [];
  const re = /Chapter\s+(\d{1,2})\s*([A-Z][A-Z ,'’?\-–:]*?)\s*(\d{1,3})(?=\s*(?:Chapter|[A-Z]{3}|$))/g;
  let m;
  while ((m = re.exec(flat))) out.push({ number: Number(m[1]), title: titleCase(m[2].trim()), printedPage: Number(m[3]) });
  // keep a clean increasing sequence
  return out.filter((c, i) => i === 0 || (c.number === out[i - 1].number + 1 && c.printedPage > out[i - 1].printedPage));
}

/** Running headers look like "SCIENCE12" (even pages) or "MATTER IN OUR SURROUNDINGS3" (odd pages). Offset = pdfPage - printedPage. */
export function detectOffset(pages) {
  const diffs = [];
  for (const p of pages) {
    const first = String(p.raw || '').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
    const m = first.match(/^SCIENCE\s*(\d{1,3})$/);
    if (m) diffs.push(p.page - Number(m[1]));
  }
  if (!diffs.length) return null;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)]; // median
}

/** Remove running headers/footers and join hyphenated line breaks. */
export function cleanPageText(text, toc = []) {
  const titles = toc.map((c) => c.title.toLowerCase());
  const noise = (l) => {
    const t = l.trim();
    if (!t) return true;
    if (/^(reprint\s*\d{4}(-\d{2})?|20\d\d-\d\d)$/i.test(t)) return true;
    if (/^(science\s*\d{0,3}|\d{1,3}\s*science|\d{1,3})$/i.test(t)) return true;
    const low = t.toLowerCase().replace(/\s*\d{1,3}$/, '');
    return titles.includes(low); // running chapter-title header with page number
  };
  return String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => !noise(l))
    .join('\n')
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Give every body page its chapter; front matter (before Chapter 1) is dropped. */
export function assignChapters(pages, toc, offset) {
  if (!toc.length || offset == null) return pages.map((p) => ({ ...p, chapter: { number: 0, title: 'Science' } }));
  const starts = toc.map((c) => ({ ...c, pdfStart: c.printedPage + offset }));
  const out = [];
  for (const p of pages) {
    let cur = null;
    for (const s of starts) if (p.page >= s.pdfStart) cur = s;
    if (!cur) continue; // preface, contents, constitution
    out.push({ ...p, chapter: { number: cur.number, title: cur.title } });
  }
  return out;
}

export const printedPage = (pdfPage, offset) => (offset == null ? null : pdfPage - offset);

/** Section headings inside one chapter's page text, e.g. "9.2First Law of Motion" or "1.3.1THE SOLID STATE". */
export function findSections(text, chapterNumber) {
  const out = [];
  const re = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{1,2}))?\s*([A-Za-z][^\n]{2,80})$/gm;
  let m;
  while ((m = re.exec(String(text || '')))) {
    if (Number(m[1]) !== chapterNumber) continue;
    const title = m[4].trim();
    if (/^[a-z]/.test(title) || /[.;:,]$/.test(title)) continue; // a sentence that happens to start with a number
    const letters = title.replace(/[^A-Za-z]/g, '');
    const nice = letters && letters === letters.toUpperCase() ? titleCase(title) : title;
    out.push({ off: m.index, num: `${m[1]}.${m[2]}${m[3] ? '.' + m[3] : ''}`, depth: m[3] ? 3 : 2, title: nice });
  }
  return out;
}

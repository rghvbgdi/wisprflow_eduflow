// The syllabus map: chapters and their sections, read from the metadata of the indexed textbook (nothing is invented:
// a chapter whose headings could not be read simply has no sections and is offered as a whole).
const numCmp = (a, b) => a.split('.').map(Number).reduce((r, x, i) => r || x - (b.split('.').map(Number)[i] ?? -1), 0);
export const topSection = (n) => String(n || '').split('.').slice(0, 2).join('.');

/** metas: [{ chapterNumber, chapter, sectionNumber, section, printedPage }]  ->  { chapters: [...] } (pure, unit-tested) */
export function outlineFrom(metas) {
  const chapters = new Map();
  for (const m of metas) {
    const n = Number(m.chapterNumber);
    if (!n) continue;
    const c = chapters.get(n) || { number: n, title: m.chapter, from: Infinity, to: 0, sections: new Map(), passages: 0 };
    const p = Number(m.printedPage) || 0;
    const pdf = Number(m.page) || 0;
    if (p) { c.from = Math.min(c.from, p); c.to = Math.max(c.to, p); }
    c.passages++;
    const sn = String(m.sectionNumber || '');
    if (/^\d{1,2}\.\d{1,2}(\.\d{1,2})?$/.test(sn)) {
      const top = topSection(sn);
      const s = c.sections.get(top) || { num: top, title: '', page: Infinity, subs: new Set(), passages: 0 };
      s.subs.add(sn); s.passages++;
      if (sn === top && m.section) s.title = m.section; // the heading of the section itself, not of a sub-section
      if (sn === top && p) { s.page = Math.min(s.page, p); if (pdf) s.pdf = Math.min(s.pdf ?? Infinity, pdf); }
      else if (!s.title && m.section) s.fallbackTitle = m.section;
      if (p) s.fallbackPage = Math.min(s.fallbackPage ?? Infinity, p);
      c.sections.set(top, s);
    }
    chapters.set(n, c);
  }
  return {
    chapters: [...chapters.values()].sort((a, b) => a.number - b.number).map((c) => ({
      number: c.number, title: c.title, pages: [c.from === Infinity ? null : c.from, c.to || null], passages: c.passages,
      sections: [...c.sections.values()].filter((s) => s.passages >= 2).sort((a, b) => numCmp(a.num, b.num)).map((s) => ({
        num: s.num, title: s.title || s.fallbackTitle || `Section ${s.num}`, page: Number.isFinite(s.page) ? s.page : s.fallbackPage ?? null, pdf: Number.isFinite(s.pdf) ? s.pdf : null, subs: [...s.subs].sort(numCmp),
      })),
    })),
  };
}

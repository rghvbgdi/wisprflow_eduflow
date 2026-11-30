// Optional retrieval filters over chunk metadata. Applied inside the vector query, so the semantic search and the
// keyword re-ranking that follows it only ever see chunks from the selected scope. Nothing is invented: unknown fields are ignored.
import { BOOK } from './config.js';

const int = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && v !== '' && v !== null ? Number(v) : null);

/** { docId, page | pages:[from,to] (printed page numbers), chapter, section ("9.2") }  ->  { where, canon } or { error } */
export function normalizeFilters(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { where: undefined, canon: null };
  const conds = [];
  const canon = {};
  if (raw.docId != null && raw.docId !== '') {
    if (raw.docId !== BOOK.id) return { error: 'UNKNOWN_DOCUMENT', message: `Unknown document "${String(raw.docId).slice(0, 40)}". Available: ${BOOK.id}` };
    conds.push({ docId: BOOK.id }); canon.docId = BOOK.id;
  }
  const one = int(raw.page);
  const [a, b] = Array.isArray(raw.pages) ? [int(raw.pages[0]), int(raw.pages[1])] : [null, null];
  if (one) { conds.push({ printedPage: one }); canon.page = one; }
  else if (a && b && a <= b) { conds.push({ printedPage: { $gte: a } }, { printedPage: { $lte: b } }); canon.pages = [a, b]; }
  const ch = int(raw.chapter);
  if (ch) { conds.push({ chapterNumber: ch }); canon.chapter = ch; }
  if (typeof raw.section === 'string' && /^\d{1,2}\.\d{1,2}(\.\d{1,2})?$/.test(raw.section.trim())) { conds.push({ sectionNumber: raw.section.trim() }); canon.section = raw.section.trim(); }
  if (!conds.length) return { where: undefined, canon: null };
  return { where: conds.length === 1 ? conds[0] : { $and: conds }, canon };
}

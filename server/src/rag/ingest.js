// One-time ingestion of the bundled science textbook into Chroma using LangChain.
//   PDF  --PDFLoader-->  pages  --clean + chapters-->  RecursiveCharacterTextSplitter  --HF embeddings-->  Chroma
import crypto from 'node:crypto';
import fs from 'node:fs';
import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Chroma } from '@langchain/community/vectorstores/chroma';
import { ChromaClient } from 'chromadb';
import { config, BOOK } from './config.js';
import { getEmbeddings } from './embeddings.js';
import { cleanPageText, assignChapters, parseToc, detectOffset, printedPage, findSections } from './pages.js';

export const fingerprint = (file) => {
  const h = crypto.createHash('sha1');
  h.update(fs.readFileSync(file));
  h.update(`|meta-v2|${config().chunkSize}|${config().chunkOverlap}|${config().embeddingModel}`);
  return h.digest('hex').slice(0, 16);
};

export const makeClient = () => new ChromaClient({ path: config().chromaUrl });
export const makeStore = (client) =>
  new Chroma(getEmbeddings(), { collectionName: config().collection, index: client, collectionMetadata: { 'hnsw:space': 'cosine' } });

export async function loadChunks() {
  const c = config();
  const docs = await new PDFLoader(c.pdfPath, { splitPages: true }).load();
  const raw = docs.map((d) => ({ page: d.metadata?.loc?.pageNumber ?? 0, raw: d.pageContent }));
  // chapter map comes from the book's own contents pages; printed page numbers from the running headers
  const toc = parseToc(raw.slice(5, 9).map((p) => p.raw).join('\n'));
  const offset = detectOffset(raw);
  const pages = raw.map((p) => ({ page: p.page, text: cleanPageText(p.raw, toc) })).filter((p) => p.text.length > 80);
  const body = assignChapters(pages, toc, offset);
  const splitter = new RecursiveCharacterTextSplitter({ chunkSize: c.chunkSize, chunkOverlap: c.chunkOverlap });
  const chunks = [];
  let carry = null; // the section a page continues from the previous page (reset at each new chapter)
  let carryChapter = -1;
  for (const p of body) {
    if (p.chapter.number !== carryChapter) { carry = null; carryChapter = p.chapter.number; }
    const heads = findSections(p.text, p.chapter.number);
    const parts = await splitter.splitText(p.text);
    let from = 0;
    parts.forEach((text, i) => {
      const at = p.text.indexOf(text.slice(0, 60), Math.max(0, from - 200));
      if (at >= 0) from = at;
      // the section in force where this passage starts (or begins within its first lines)
      const here = [...heads].filter((h) => h.off <= (at < 0 ? 0 : at) + 160).pop();
      const sec = here || carry;
      if (text.trim().length < 60) return;
      chunks.push({ id: `p${p.page}-${i}`, pageContent: text, metadata: { page: p.page, printedPage: printedPage(p.page, offset) ?? 0, chapterNumber: p.chapter.number, chapter: p.chapter.title, section: sec ? sec.title : '', sectionNumber: sec ? sec.num : '', book: 'class9-science',
        // identity + hierarchy: document > chapter > section > page (parent) > chunk
        docId: BOOK.id, docName: BOOK.title, chunkId: `p${p.page}-${i}`, parentId: `${BOOK.id}:p${p.page}`, chunkType: /^\s*(fig(ure)?\.?|table)\s*\d/i.test(text) ? 'caption' : 'text' } });
    });
    if (heads.length) carry = heads[heads.length - 1];
  }
  return { chunks, pages: body.length, toc, offset };
}

/** Returns { chunks, pages } after making sure the Chroma collection holds exactly this book. */
export async function ensureIndexed(client, onProgress = () => {}) {
  const c = config();
  const want = fingerprint(c.pdfPath);
  let existing = null;
  try { existing = await client.getCollection({ name: c.collection, embeddingFunction: null }); } catch {}
  if (existing?.metadata?.fingerprint === want) {
    const n = await existing.count();
    if (n > 0) return { chunks: n, pages: existing.metadata.pages || 0, reused: true };
  }
  if (existing) await client.deleteCollection({ name: c.collection });

  onProgress({ step: 'reading', pct: 5 });
  const { chunks, pages } = await loadChunks();
  onProgress({ step: 'embedding', pct: 15 });
  await client.createCollection({ name: c.collection, embeddingFunction: null, metadata: { 'hnsw:space': 'cosine', fingerprint: want, pages } });
  const store = makeStore(client);
  const BATCH = 64;
  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH);
    await store.addDocuments(batch.map((b) => ({ pageContent: b.pageContent, metadata: b.metadata })), { ids: batch.map((b) => b.id) });
    onProgress({ step: 'embedding', pct: 15 + Math.round(((i + batch.length) / chunks.length) * 85) });
  }
  return { chunks: chunks.length, pages, reused: false };
}

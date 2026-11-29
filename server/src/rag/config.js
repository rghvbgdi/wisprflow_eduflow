// RAG configuration. Only ONE book is ever ingested: the bundled NCERT Class IX Science textbook.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const BOOK = {
  id: 'ncert-class9-science',
  title: 'NCERT Science, Class IX',
  short: 'your Class 9 Science book',
};

function findPdf() {
  const candidates = [
    process.env.BOOK_PDF,
    path.resolve(here, '../../../class 9 science.pdf'), // repo root (local dev)
    path.resolve(here, '../../book/class 9 science.pdf'), // Docker image
    path.resolve(process.cwd(), 'class 9 science.pdf'),
    path.resolve(process.cwd(), '../class 9 science.pdf'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export const config = () => ({
  pdfPath: findPdf(),
  // The API starts its own Chroma on this port when nothing is listening (see chroma-local.js).
  chromaUrl: process.env.CHROMA_URL || 'http://localhost:8765',
  chromaPath: process.env.CHROMA_PATH || path.resolve(here, '../../chroma_data'),
  collection: process.env.CHROMA_COLLECTION || 'ncert_class9_science',
  embeddingModel: process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2',
  chunkSize: 900,
  chunkOverlap: 150,
  topK: 6,
  // Measured on this book: in-book questions score 0.50-0.67, unrelated ones 0.12-0.29, the grey zone is 0.30-0.55.
  // Below simLow the question is "not in the book" without asking the model; above it the model must confirm
  // that the retrieved text really answers the question.
  simLow: Number(process.env.RAG_SIM_LOW || 0.3),
});

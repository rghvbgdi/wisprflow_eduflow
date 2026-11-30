// Lightweight structured logging for the RAG pipeline. Never pass secrets; questions are logged as a short hash + length only.
import crypto from 'node:crypto';
export const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 8);
export const rlog = (tag, msg, extra) => console.log(`[${tag}] ${msg}${extra ? ' ' + JSON.stringify(extra) : ''}`);
export const qid = (q) => `q#${hash(q)}(${String(q).length}ch)`;

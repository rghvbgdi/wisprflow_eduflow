// Starts Chroma automatically so the student never has to run a separate database.
// If something is already answering at CHROMA_URL (Docker, another terminal, a previous run) it is reused.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let child = null;

export const isLocalUrl = (u) => { try { return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(u).hostname); } catch { return false; } };

export function startChromaIfNeeded(log = console) {
  const c = config();
  if (child || process.env.CHROMA_AUTOSTART === '0' || !isLocalUrl(c.chromaUrl)) return false;
  const port = new URL(c.chromaUrl).port || '8000';
  log.log(`[chroma] starting a local Chroma server on port ${port} (data: ${c.chromaPath})`);
  child = spawn(process.execPath, [path.join(here, 'chroma-server.mjs'), '--path', c.chromaPath, '--host', '127.0.0.1', '--port', port], { stdio: ['ignore', 'ignore', 'pipe'] });
  let tail = '';
  child.stderr.on('data', (d) => { tail = (tail + d).slice(-600); });
  child.on('exit', (code) => {
    if (code) log.warn(`[chroma] local server exited with code ${code}. ${tail.split('\n').filter(Boolean).slice(-2).join(' | ')}`);
    child = null;
  });
  const stop = () => { try { child?.kill(); } catch {} };
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });
  return true;
}

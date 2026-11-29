// Runs a local Chroma server from the native bindings that ship with the `chromadb` npm package.
// No Python, no Docker. Used by the API (it spawns this file) and runnable by hand: npm run chroma
//   node src/rag/chroma-server.mjs --path <data dir> --port 8765
import { createRequire } from 'node:module';
import os from 'node:os';

const require = createRequire(import.meta.url);
const arch = os.arch();
const names = {
  darwin: { arm64: 'darwin-arm64', x64: 'darwin-x64' },
  linux: { arm64: 'linux-arm64-gnu', x64: 'linux-x64-gnu' },
  win32: { arm64: 'win32-arm64-msvc', x64: 'win32-x64-msvc' },
}[os.platform()]?.[arch];

if (!names) { console.error(`[chroma] unsupported platform: ${os.platform()} ${arch}`); process.exit(2); }

let binding;
try { binding = require(`chromadb-js-bindings-${names}`); }
catch (e) {
  console.error(`[chroma] native Chroma binding "chromadb-js-bindings-${names}" is not installed (${e.code || e.message}). Run "npm install" in the server folder.`);
  process.exit(3);
}

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
binding.cli(['chroma', 'run', ...process.argv.slice(2)]);

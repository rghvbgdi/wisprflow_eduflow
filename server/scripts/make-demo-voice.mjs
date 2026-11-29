// One-off: generate natural narration audio for the automated demo with Groq's Orpheus TTS.
//   1. Accept the model terms once: https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english
//   2. cd server && GROQ_API_KEY=... node scripts/make-demo-voice.mjs        (optional: DEMO_VOICE=<voice>)
// Writes client/public/demo/<key>.(mp3|wav) and manifest.json. The demo plays them automatically;
// without these files it simply runs with captions (never the browser's robotic voice).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NARRATION } from '../../client/src/demoScript.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../client/public/demo');
const key = process.env.GROQ_API_KEY;
const voice = process.env.DEMO_VOICE || 'troy';
if (!key) { console.error('Set GROQ_API_KEY first.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }

const manifest = {};
for (const [k, text] of Object.entries(NARRATION)) {
  const r = await fetch('https://api.groq.com/openai/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'canopylabs/orpheus-v1-english', voice, input: text, response_format: 'wav' }),
  });
  if (!r.ok) { console.error(`${k}: ${r.status} ${await r.text()}`); process.exit(1); }
  const wav = path.join(out, `${k}.wav`);
  fs.writeFileSync(wav, Buffer.from(await r.arrayBuffer()));
  if (ffmpeg) {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', path.join(out, `${k}.mp3`)]);
    fs.unlinkSync(wav);
    manifest[k] = `${k}.mp3`;
  } else manifest[k] = `${k}.wav`;
  console.log('✓', k);
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Done: ${Object.keys(manifest).length} clips in ${out}`);

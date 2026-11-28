# EduFlow: a voice-first multilingual classroom companion

**Theme:** Inclusive education · **Hackathon:** Wispr Flow × Scaler, *Build for Bharat*, Round 2

> **One teacher. Every learner in their own language.**
> The teacher speaks naturally, in English, Hindi, or both in the same sentence. Each learner follows the lesson live in the language they understand best, asks *"What did I miss in the last two minutes?"* out loud, gets a short spoken answer with a timestamp they can check, and can search and revise the lesson later by voice.

## Run it (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:8080**. The main screen is the product home; click **Try the live demo lesson**.

The app starts and is fully usable **without a `.env` file and without any secret key**. Features that need a key show a clear "key not set" state instead (see [What needs a key](#what-needs-a-key)). `.env.example` lists every variable with placeholder values.

Without Docker (Node 20+): `cd server && npm i && npm start`, then `cd client && npm i && npm run dev` → http://localhost:5173.

## The core flow (all working end to end)

1. **Join lesson.** Choose where the class is: **🏫 In a classroom (offline)** or **💻 Online class**.
2. **Pick your explanation language**, by tapping or by **saying** "Hindi" / "English". Other Indian languages are listed but clearly marked *Not functional in this prototype*.
3. **Start listening** explicitly. Clear states: *Not listening · Listening · Paused · Lesson ended*, plus *waiting for teacher*, *connection lost*, *microphone unavailable*.
4. The lesson streams in as timestamped passages: **what the teacher said** (every word coloured by language, so code-switching is visible), **the explanation in your language**, and **key terms/formulas/numbers kept in their original form**.
5. **Ask by voice** (tap the mic): *"What did I miss in the last two minutes?"*, *"Can you explain that example in simple Hindi?"*, *"Where did the teacher explain the second step?"*
6. You get a **short spoken reply + full readable text**, with **tappable timestamps** that jump to the source passage. Replay any reply; mute replies; type instead.
7. Listening **pauses while you ask** and you can **resume** after the answer.
8. When the lesson ends it is saved under its course. **Review** it: recap, key terms, **voice/text search** (this lesson or the whole course), jump to the passage, and ask questions about a past lesson.

### Offline (classroom) vs online class

| | In a classroom | Online class |
|---|---|---|
| Audio source | The device microphone near the teacher (echo cancellation, noise suppression, auto gain) | The meeting tab's audio via the browser's "share tab audio" (Meet, Zoom web, Teams web, YouTube) |
| Why | Most Indian learners attend offline; there is no meeting to translate | Real-time translators exist for calls, but not tied to the lesson record, Q&A and revision |
| Sharing | One phone near the teacher publishes a **room code**; classmates choose *Join by code* and each follows in their own language | Same |

### Features beyond a transcript

- **Code-switch aware display.** Hindi and English words are coloured differently within a single sentence.
- **Protected terms.** Formulas, numbers+units, names and glossary terms are extracted before translation and **verified after**; if a number or formula did not survive, the card warns *"Check these against the original"*.
- **Honest uncertainty.** Low-confidence audio is flagged ⚠ *Audio unclear*, **not translated, not guessed**; listening continues; the original audio can be replayed (live capture).
- **Grounded answers only.** Every answer cites real passages. If nothing relevant exists: *"I couldn't find that… closest passage is at mm:ss"*. Ambiguous questions get **one short follow-up** with tap options.
- **"I'm lost" button.** One tap re-explains a passage in simpler words, and sends an anonymous signal; the teacher panel shows where the class is confused.
- **Class language mix.** Live count of learners per language in the same class.
- **Voice commands.** "Pause", "resume", "mute".
- **UI in English and Hindi**, large tap targets, readable on a phone.

## Split-screen demo: one class, two languages

**http://localhost:8080/#/split** shows one simulated teacher and two learners (हिन्दी and English) following the same lesson at once, with live presence and confusion signals. Optional: speak the teacher lines aloud with the browser voice.

## What is real, what is simulated

| Part | Status |
|---|---|
| Demo lesson ("Newton's Second Law", English + Hindi mix) | **Simulated teacher audio.** Hand-written script with timestamps, one deliberately unclear passage, and pre-written English / simple-Hindi notes. Labelled **SIM** on screen. **No microphone is used and the app never shows a fake listening state as if it were hearing you.** |
| Live capture (classroom mic / tab audio) | **Real.** Audio chunks → Whisper → translation. Needs `GROQ_API_KEY`. Without it, classroom mode falls back to the browser's speech recognition (lower accuracy on Hinglish, labelled so); online mode reports that it needs the key. |
| Questions by voice | **Real** (browser speech recognition, `hi-IN`/`en-IN`; Chrome/Edge recommended). Text input is always available. |
| Answers | Built-in retrieval engine works with no key. With a key, an LLM answers from the transcript only; citations are validated against real passages. |
| Spoken replies | Browser text-to-speech. If no voice is installed, text is shown. |
| Other Indian languages | Listed, **not functional**, and marked so. |

Recognition and translation are **not perfect**, and the product never claims they are.

## Architecture

```
React (Vite) ──SSE/HTTP──▶ Express API ──▶ MongoDB (optional persistence)
   │ mic / tab audio            │──▶ Groq Whisper large-v3   (speech to text, optional key)
   │ browser STT / TTS          └──▶ Groq gpt-oss-120b      (translate + grounded Q&A, optional key)
```

- `client/`: React + Vite SPA (screens: Home, Join, Live, Review, Split). Capture engine in `client/src/speech.js`.
- `server/`: Express API. `qa.js` (grounded Q&A, rules + LLM), `live.js` (SSE fan-out, demo replay, audio ingestion), `terms.js` (term protection), `seed.js` (demo course).
- Translation is done **once per segment** and shared by all learners of a language, so cost grows with class *content*, not class *size*.

## What needs a key

| Variable | Enables | If missing |
|---|---|---|
| `GROQ_API_KEY` (free at console.groq.com) | Whisper transcription of real audio; AI translation/explanations of live speech; AI-written answers | Banner says **key not set**. Demo lesson, built-in search/Q&A, past-lesson review, and browser-speech fallback all keep working |

Open-weight models used: **Whisper large-v3** (speech to text) and **gpt-oss-120b** (translation and grounded answers), served through Groq. If the primary model is rate-limited (the free tier has a tokens-per-minute cap) or unavailable, the API automatically retries on `gpt-oss-20b`, and if AI is unavailable altogether it falls back to the built-in engine and says so on screen. Repeated questions are cached. Time-window questions ("what did I miss in the last two minutes?") are always answered by the deterministic engine, so they cannot be skewed by a model. Both can be swapped for self-hosted equivalents (e.g. faster-whisper, AI4Bharat IndicConformer / IndicTrans2) by changing `server/src/groq.js`.

## Deploy (optional live link)

**Easiest: one Railway service (one HTTPS URL, nothing to wire up).** The root `Dockerfile` builds the React app and the API serves it.

1. Railway → New Project → **Deploy from GitHub repo** → pick this repo and the branch to deploy.
2. Railway detects the root `Dockerfile` automatically. Leave the root directory empty.
3. (Optional) Variables → add `GROQ_API_KEY` for live transcription and AI answers. Without it the app still works.
4. Settings → Networking → **Generate Domain**. Open the URL. Browsers allow the microphone on HTTPS.

Optional MongoDB persistence: add a Railway MongoDB plugin and set `MONGO_URL` on the service. Without it, lessons live in memory.

**Alternative: web on Vercel, API on Railway.** Deploy `server/` to Railway (its own Dockerfile), then deploy `client/` to Vercel with `VITE_API_URL=https://<your-railway-domain>` (no trailing slash).

## Tests

`cd server && npm test` (grounded Q&A behaviour, term protection).

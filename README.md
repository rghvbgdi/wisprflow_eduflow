# EduFlow: one teacher, every language

**Theme:** Inclusive education · Wispr Flow × Scaler, *Build for Bharat*, Round 2

A voice-first classroom companion. The teacher speaks Hindi, English or both in one sentence. You follow every sentence **live in your own language**, ask out loud what you missed, and revise the class later.

## Run it (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:8080**. No `.env` and no keys are required to start. With no key, live text (browser recognition) and the sample class work; translation, AI answers and tab audio show a clear "AI key not set" state. Add `GROQ_API_KEY` (free at console.groq.com) for the full experience. `.env.example` lists every variable.

Without Docker (Node 20+): `cd server && npm i && npm start`, then `cd client && npm i && npm run dev`, then open http://localhost:5173.

Use **Chrome or Edge** for instant live text. Other browsers fall back to AI transcription automatically.

## The flow

1. **Pick the class type:** *Offline class* (your phone listens in the room) or *Online class* (we listen to the Meet, Zoom or YouTube tab).
2. **Pick the languages:** what the class is spoken in (Hindi + English mix, English, Hindi) and what you want it in. Tap, or say it. Add up to 3 languages to see classmates who prefer other languages side by side.
3. **Start listening.** Words appear **as they are spoken**. About a second after each sentence ends, it appears cleaned up and translated:
   - English words heard as Devanagari are written back in English (`फोर्स` → *force*).
   - Formulas, numbers and units are kept exact, and checked after translation.
   - Key terms collect at the top. Tap one for its meaning in your language.
4. **Ask out loud.** For example: *"What did I miss in the last two minutes?"* or *"Where did the teacher explain the second step?"* The class pauses. You get a short spoken answer plus text, with timestamps that jump to the exact sentence. If it isn't in the class, it says so.
5. **I'm lost:** re-explains any sentence in simpler words in your language.
6. **End class:** a recap and key terms in each of your languages. The class is saved in this browser, and you can search it, or all classes, by voice or text and jump to the moment.

**No microphone?** In the room, choose *Play a sample class*: a simulated Hinglish physics class (clearly labelled), running through the same screen.

## Honest by design

- **Unclear audio** (low recognition confidence, or speech the AI judges garbled) is marked and **not translated**. You can replay the clip. It never guesses.
- **Answers** come only from the transcript, with citations checked against real sentences. Time-window questions ("last two minutes") are answered by a deterministic engine, not a model.
- **Whisper hallucinations** on silence ("Thank you", "END", or its own prompt) are filtered out.
- **Languages:** Hindi and English are tested end to end. Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam and Punjabi are marked **beta**: AI translation that works but has not been evaluated.
- **The sample class** uses simulated teacher audio and says so on screen.

## How it works

```
Browser                                            Server (Node/Express, stateless)
 mic ──> live speech recognition (instant words)
         └─ each finished sentence ─────────────> /api/translate  gpt-oss-120b (Groq): clean-up + translations + key terms
 tab audio / no live recognition ── 5 s audio ──> /api/stt        Whisper large-v3 (Groq) + hallucination filter
 voice question ──────────────────────────────> /api/ask         grounded answer with citations (AI or built-in engine)
 end of class ────────────────────────────────> /api/recap       recap + key-term meanings
 lessons saved in localStorage (audio clips stay in memory only)
```

- **Translation:** sentences are batched, with one request in flight at a time. Each sentence is translated once for all chosen languages.
- **Rate limits:** if the primary model is rate-limited (free tier), the server retries on `qwen3.8-27b`, then `gpt-oss-20b`.
- **Silent recognition:** a watchdog detects browsers whose live recognition does nothing (e.g. Brave or Chromium) and switches to Whisper automatically.

Code: `client/src/engine.js` (capture), `client/src/Room.jsx` (live class), `server/src/ai.js` (translation, recap, meanings), `server/src/qa.js` (grounded answers).

## What needs a key

| Variable | Enables | Without it |
|---|---|---|
| `GROQ_API_KEY` | Translation, AI answers, recap, term meanings, tab-audio and fallback transcription | Live text in Chrome/Edge, the sample class (with built-in English and Hindi), built-in Q&A and search all still work; the screen says "AI key not set" |

## Deploy (live link)

One Railway service: **New Project → Deploy from GitHub repo**. Railway uses the root `Dockerfile`. Then:
- Add `GROQ_API_KEY` under Variables.
- Under Settings, Networking, choose **Generate Domain**. It's HTTPS, which the microphone needs.

## Tests

`cd server && npm test`: grounded Q&A, number and formula protection, and the Whisper hallucination filter.

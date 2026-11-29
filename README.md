# EduFlow: one teacher, every language

**Theme:** Inclusive education · Wispr Flow × Scaler, *Build for Bharat*, Round 2

A voice-first classroom companion. The teacher speaks Hindi, English or both in one sentence. You follow every sentence **live in your own language**, ask out loud what you missed, and revise the class later.

## Run it (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:8080**. No `.env` and no keys are required to start. With no key, live text (browser recognition) and the guided class work; translation, AI answers and tab audio show a clear "AI key not set" state. Add `GROQ_API_KEY` (free at console.groq.com) for the full experience. `.env.example` lists every variable.

Without Docker (Node 20+), two terminals:
1. **Server:** `cd server && npm install && GROQ_API_KEY=your_key TAVILY_API_KEY=your_key npm start`
2. **Client:** `cd client && npm install && npm run dev`, then open http://localhost:5173

That is all. The server **starts its own Chroma vector database** (from the native binaries bundled with the `chromadb` npm package, so no Python or Docker is needed) and indexes the textbook on the first start (about 30 seconds, once; the index is saved in `server/chroma_data`).

Use **Chrome or Edge** for instant live text. Other browsers fall back to AI transcription automatically.

## Start here: one button

The home page has a single **Set up my class** button:
1. Choose offline or online.
2. Choose what the teacher speaks.
3. Choose the one language you understand best.
4. Do a **live mic check**: speak and see your words.

Then choose **Start the guided class** (about 2 minutes):

- **You play the teacher**, while the screen shows what your student sees. You are asked to say five short lines, and each one shows a feature as it happens:
  1. *hello*: your sentence appears in the student's language
  2. *the topic*: it is saved as a key term
  3. *a formula*: it is pinned on the formula board
  4. *homework*: it is caught automatically
- **Then you switch roles** and ask a doubt as the student; it is answered from the class.
- **"Your turn" checklist:** I'm lost, ☆ Mark, tap a key term, "what did I miss?".
- **End class:** a short guided tour of the revision kit, covering the recap, formula sheet, homework & important, practice quiz, ask after class, and download notes.

Every spoken step also has **Type it instead** and **Skip**, so the guide never gets stuck. You can also skip the guide and go straight to a class.

## The flow (real class)

1. **Choose the class type:** *Offline class* (your phone listens in the room) or *Online class* (we listen to the Meet, Zoom or YouTube tab).
2. **Choose the languages:** what the class is spoken in, and the one language you want it in.
3. **Start listening.** Words appear **as they are spoken**. About a second after each sentence ends, it appears cleaned up and translated:
   - English terms heard in Devanagari are fixed (`फोर्स` → *force*).
   - Numbers and formulas are kept exact, and checked after translation.
4. **Feature panels stay visible beside the class:**
   - **Ask book:** questions answered from the Class IX Science textbook with page links; web search only with permission (see below).
   - **Ask a doubt:** press **Hold class**, then *press and hold* the mic and speak, or type (formulas welcome), or tap a one-tap doubt such as "What did I miss in the last 2 minutes?". The AI reads the class transcript for every kind of doubt (what did I miss, summarise, explain the example, where was X), and answers **from the class** with tappable timestamps. Doubts that were not taught get a clearly labelled **general explanation**, step by step for calculations. If browser recognition hears nothing, the recorded audio is sent to Whisper, so a question is never lost.
   - **Formula board:** every formula the teacher states, *even in words* ("force equals mass into acceleration"), is pinned with what each symbol means, its unit, and every place it was used: introduced, rearranged (`a = F / m`), and worked examples (`F = 5 × 2 = 10 N`), each linked to the moment.
   - **Key terms**, with a meaning on tap.
   - **Important:** homework, tests and deadlines the teacher *says out loud* are caught automatically ("homework: page 112, questions 3 and 4", "test on Monday"). Lines the teacher calls "important for the exam" are starred automatically, along with lines you star yourself.
5. **On every sentence:** Mark ☆, Listen, **I'm lost** (simpler explanation), and Replay audio for unclear passages.
6. **Hearing meter** (Good / Fair / Poor) for noisy classrooms.
7. **End class: the revision kit.** You get:
   - a recap and key terms in each language
   - a **formula sheet**
   - a **practice quiz** made only from the class, with each answer linked to the moment it was taught
   - doubts you can ask about the past class
   - search, and **Download notes** or Print

   Classes are saved in the browser under *Saved lessons*.

## Ask your textbook (RAG with LangChain + Chroma)

Next to *Ask a doubt*, every student has **Ask book** (also a button in the class bar, and in the revision kit): ask a question from the bundled **NCERT Class IX Science** textbook, by voice (press and hold) or text, in any language.

```
question (Hindi / Hinglish / English / ...)
   │  LangChain: prompt | ChatGroq | JSON parser      →  English search query (only when needed)
   ▼
Chroma (cosine similarity, top-6 of 742 chunks)       ←  PDF → PDFLoader → chapter map from the book's contents
   │                                                       → RecursiveCharacterTextSplitter (900/150)
   │                                                       → local embeddings (all-MiniLM-L6-v2, no key)
   ▼
LangChain: prompt | ChatGroq | JSON parser            →  answer ONLY from the retrieved text, in the student's language,
   │                                                       with chapter + page links that open the PDF at that page
   ▼
not in the book?  →  "This isn't in your book. Want me to search the web?"  [Yes] [No]
                       Yes → Tavily web search through its MCP server (LangChain MCP adapter, REST fallback),
                             answer summarised in the student's language + source links to open
```

- **Only this one book is ever indexed.** No uploads. The index is rebuilt only if the PDF or chunking settings change.
- **"Is it in the book?"** is decided in two steps, measured on this book: a best-match cosine similarity below 0.30 is rejected straight away; otherwise the model must confirm that the retrieved text really answers the question. Related-but-unanswered questions are refused too (for example the book says the *reason* sound is faster in solids is for higher classes, so that "why" is correctly "not in the book").
- **Permission first.** The server refuses any web search unless the request carries the student's explicit consent. Declining makes no web call.
- **Honest fallbacks.** No Groq key: the best passages are shown without an answer. No Tavily key: "Yes" opens a normal web search in a new tab. If Chroma cannot start, the panel says so and everything else keeps working.

| Variable | Used for |
|---|---|
| `GROQ_API_KEY` | answers, query rewriting, translation |
| `TAVILY_API_KEY` | web search for out-of-book questions (free key at tavily.com) |
| `CHROMA_URL`, `CHROMA_PATH` | optional: use your own Chroma / change where the index is stored (default: started automatically on port 8765) |

## Honest by design

- **Unclear audio** (low recognition confidence, or speech the AI judges garbled) is marked and **not translated**. You can replay the clip. It never guesses.
- **Answers** come only from the transcript, with citations checked against real sentences. Time-window questions ("last two minutes") are answered by a deterministic engine, not a model.
- **Whisper hallucinations** on silence ("Thank you", "END", or its own prompt) are filtered out.
- **Languages:** Hindi and English are tested end to end. Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam and Punjabi are marked **beta**: AI translation that works but has not been evaluated.

## How it works

```
Browser                                            Server (Node/Express, stateless)
 mic ──> live speech recognition (instant words)
         └─ each finished sentence ─────────────> /api/translate  gpt-oss-120b (Groq): clean-up, translations, key terms, formula + its symbols
 tab audio / no live recognition ── 5 s audio ──> /api/stt        Whisper large-v3 (Groq) + hallucination filter
 doubt (hold-to-speak or typed) ──────────────> /api/ask         grounded answer with citations, or a labelled general explanation
 end of class ────────────────────────────────> /api/recap, /api/quiz   recap, key-term meanings, practice questions
 lessons saved in localStorage (audio clips stay in memory only)
```

- **Translation:** sentences are batched, with one request in flight at a time. Each sentence is translated once for all chosen languages.
- **Rate limits:** if the primary model is rate-limited (free tier), the server retries on `qwen3.8-27b`, then `gpt-oss-20b`.
- **Silent recognition:** a watchdog detects browsers whose live recognition does nothing (e.g. Brave or Chromium) and switches to Whisper automatically.

Code: `client/src/engine.js` (capture), `client/src/Room.jsx` (live class), `server/src/ai.js` (translation, recap, meanings), `server/src/qa.js` (grounded answers).

## What needs a key

| Variable | Enables | Without it |
|---|---|---|
| `GROQ_API_KEY` | Translation, formula extraction, AI answers, recap, quiz, term meanings, tab-audio and fallback transcription | Live text in Chrome/Edge, the guided class (type or speak), and built-in search all still work; the screen says "AI key not set" |

## Deploy (live link)

One Railway service: **New Project → Deploy from GitHub repo**. Railway uses the root `Dockerfile`. Then:
- Add `GROQ_API_KEY` under Variables.
- Under Settings, Networking, choose **Generate Domain**. It's HTTPS, which the microphone needs.

## Tests

`cd server && npm test`: grounded Q&A, number and formula protection, and the Whisper hallucination filter.

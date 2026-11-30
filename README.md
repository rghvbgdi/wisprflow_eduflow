# EduFlow: one teacher, every language

**Theme:** Inclusive education · Wispr Flow × Scaler, *Build for Bharat*, Round 2

A voice-first classroom companion for India. The teacher speaks Hindi, English or both in one sentence. The student follows every sentence **live in their own language**, and a **crew of AI agents** finds it in the NCERT textbook, explains it, draws it and captures homework with its page number, but **only when the student asks**.

## Run it (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:8080** and press **Start demo**. No `.env` and no keys are needed to start. With no key, the app still starts and shows a clear "AI key not set" state: live text (browser recognition), the textbook index and passage search keep working. Add `GROQ_API_KEY` (free at console.groq.com) for translation, answers and the agents, and `TAVILY_API_KEY` (free at tavily.com) for web search. `.env.example` lists every variable.

Without Docker (Node 20+), two terminals:
1. **Server:** `cd server && npm install && npm start` (add `GROQ_API_KEY=… TAVILY_API_KEY=…` before `npm start`, or export them)
2. **Client:** `cd client && npm install && npm run dev`, then open http://localhost:5173

The server **starts its own Chroma vector database** (native binaries from the `chromadb` npm package: no Python, no second terminal) and indexes the bundled textbook on first start (about 30 to 60 seconds, once; saved in `server/chroma_data`).

Use **Chrome or Edge** for instant live text. Other browsers fall back to AI transcription automatically. Keep `KEY=value` lines in `.env` free of spaces around `=`.

## The demo in 3 minutes

**Start demo → 3 setup steps.** The best choices are pre-selected: *Hindi + English* (best use case) and *English* (recommended), then a live mic check.

The **guided demo** starts with the **teacher**: the uploaded textbook (large cover) and a **syllabus map** where you pick today's chapter and topics. Then a small, draggable card walks the student side in 6 stages, each stacking several features on **one message**:

1. **Teach from the book:** one line with a formula: translated, formula pinned, **Book Agent** finds it, **See page** opens the real page.
2. **One problem, three agents:** the cabinet question from Chapter 9 (p. 128): **Book Agent** (same question), **Visual Agent** (force diagram), **Language Agent** (simpler explanation).
3. **Homework, page and doubt:** homework goes into *Notes*; the Book Agent finds its page (44); **⚑ Doubt** saves it with that page.
4. **Beyond the book:** "Who wrote Julius Caesar?": the crew offers a **web search** (Tavily MCP), only if you say yes.
5. **Syllabus coverage:** **Check coverage** shows covered / touched / not covered, plus a catch-up list.
6. **Wrap up:** **End class**, then a **Next-by-Next revision-kit tour**: coverage, recap, formula sheet, homework, practice quiz.

Every spoken step has **Type it** and **Skip stage**, so the guide never gets stuck.

## The crew: multi-agent orchestration

> One question. Four specialist agents. One trusted answer, in your language.

| Agent | Role | Barrier it removes | Backed by |
|---|---|---|---|
| **Class Agent** | Remembers what the teacher said | "I missed the explanation" | `server/src/qa.js` (answers only from the transcript, with timestamps) |
| **Book Agent** | Finds it in the textbook (chapter, section, page, passage, figures); resolves homework like "Ch 3 exercise Q10" to its page | No trusted material | `server/src/rag/` (LangChain + Chroma) |
| **Visual Agent** | Draws force, flow, concept and graph diagrams from what was said | Hard to picture it | `server/src/diagram.js` (validated; numbers must be said) |
| **Language Agent** | Explains the answer in the student's language, keeping terms, numbers and page references | Learning in a second language | `server/src/rag/agent2.js` |

- **Ask the crew** (Crew tab): a **Conductor** plans which agents a question needs, runs Class and Book **in parallel**, then Visual and Language, and streams progress live (`POST /api/crew/ask`, NDJSON). Agents that are not needed are shown greyed out with the reason. Neither class nor book covers it? The crew **offers a web search** instead of guessing.
- **Per message, student's choice:** under every teacher message, **Call crew** opens the four agents; pick one and only that agent runs. You can also pick an agent in the right bar first, then tap a message on the left. Nothing runs automatically.
- Class and Book answer in English (the source of truth); the Language Agent produces the student's language and validates that numbers and page references survived.

## Crew flow: talk to the agents

Every message in the left column is numbered (**#1, #2…**). Use the mic or the text box in the Crew tab:

- “**Book Agent, run on message 3**”, “**Visual agent on the last one**”, “**Class agent and Visual agent on 2**”, “**Book agent on 2 and Visual agent on 3**”.
- “**Language agent, do this**” (no message named) opens a small **“Which message?”** pop-up with the latest messages, or type a number.
- Works in English and Hindi/Hinglish (“बुक एजेंट मैसेज तीन”). Ordinary questions (“What does the book agent do?”) are *not* treated as commands. Out-of-range numbers, messages still being translated and ambiguous requests get a short on-screen explanation instead of guessing. The class mic resumes by itself afterwards.

## Teacher view: what is the class finding confusing?

Open **Teacher view** (top bar, `#/teacher`). It shows a **class code**. Students enter it in their **Doubts** tab and press **Send to teacher** on a doubt they saved.

- **Live heat map:** doubts on the same sentence (even worded slightly differently by each student's recognition) are grouped: "**3 students stuck**" on 04:10, with each student's note in their own language (Tamil, Telugu…), and the book pages they opened.
- **How could I re-explain?** An AI suggestion, grounded in the teacher's own sentence and the matching book passage (no invented numbers or facts), with a short line the teacher can say. Student notes are treated as untrusted data.
- **Mark re-explained:** the student's doubt card shows "✓ Your teacher addressed this".
- **Privacy by design:** nothing is sent unless the student presses *Send*; students are anonymous ("Student 3"); no audio; stored in server memory only and cleared on restart. Works across devices (server-sent events), including two tabs on one laptop. **Try it with demo classmates** adds clearly labelled demo data so one person can show it.

## Whole interface in your language

Choose Hindi, Telugu, Tamil… and the interface (not the teacher's words) switches: UI strings are translated in batches by `/api/i18n` (cached in memory and in the browser), so any of the 10 languages works without hand-written dictionaries. Hindi and English are tested end to end; the others are marked **beta**.

## Ask your textbook (RAG with LangChain + Chroma)

```
question → [guardrails] → [semantic cache] → Chroma top-k (cosine, metadata filters) → keyword re-rank
        → LangChain prompt | ChatGroq (sources wrapped as DATA) → output guardrail → answer + page citations
```

- **Pipeline:** PDF → `PDFLoader` → chapter map from the book's contents → `RecursiveCharacterTextSplitter` (900/150) → local embeddings (`all-MiniLM-L6-v2`, no key) → Chroma. 742 chunks, each with document id, page, printed page, chapter, **section**, chunk id, parent id and chunk type.
- **Big page viewer:** "See page" opens the real PDF page (with diagrams) in a large window, with the matched passage highlighted, figures and the page text.
- **Prompt-injection defence:** weighted signals plus a one-shot AI judge only for borderline inputs; retrieved text is sanitised and wrapped in tags as untrusted data; the system prompt forbids following instructions inside it; generated answers are checked against the retrieved passages (numbers, key-word coverage, no secret leakage) with **no extra AI call**. Failures fall back to the normal "not in your book" answer.
- **Input guardrails:** empty, over-long (`RAG_MAX_QUESTION`), symbol-only and manipulative inputs are rejected with a clear message.
- **Semantic cache:** similar questions reuse a validated answer (cosine ≥ `SEMCACHE_THRESHOLD`, default 0.82); entries are keyed by document version, filters, language and mode; only successful, validated answers are stored (`server/.semcache/`, gitignored).
- **Metadata filters** (optional, API): `filters: { docId, page | pages:[a,b], chapter, section }` apply inside the vector query, so the keyword re-rank sees the same scope.
- **Optional language adaptation** (Book tab): *Original book answer* stays untouched; *Translate / Explain in My Language* calls the Language Agent only on **Generate Answer**, validates numbers/page references, and is cached per language.
- **Web search only with permission:** the server refuses `/api/book/web` without `consent: true`. Tavily is reached through its **MCP server** (LangChain MCP adapter), with a REST fallback; with no key, "Yes" opens a normal web search.
- **Lightweight logs:** `[guard]`, `[cache]`, `[retrieval]`, `[agent1]`, `[agent2]`, `[crew]` with timings. Questions are logged as a short hash and length, never as text; keys are never logged.

## Live class features

- **Live translation:** words appear as they are spoken; about a second after each sentence it appears cleaned and translated (Devanagari English words fixed, numbers and formulas kept exact and checked after translation).
- **Formulas** are pinned with symbols, units and every use (introduced, rearranged, worked examples); **Notes** catches homework, tests and deadlines said out loud; lines called "important for the exam" are starred.
- **On every message:** ☆ Mark, Listen, **I'm lost** (simpler explanation), ⚑ Doubt, **Call crew**, **✦ Draw this**.
- **Doubts tab** (for the student): saved messages with time, a note in any language and the book page; copy them for the teacher.
- **Library chip** (header): the selected textbook with its first-page cover; click for the list of books.
- **Revision kit:** recap, formula sheet, practice quiz made only from the class, ask-after-class, download or print notes. Classes are saved in the browser under *Saved lessons*.

## Honest by design

- Answers come only from the class transcript or the book, with citations checked against real sentences or retrieved passages. Nothing is invented; "not found" is a normal answer.
- Whisper hallucinations on silence ("Thank you", its own prompt) are filtered out.
- Rate limits (free Groq tier): the server retries on `qwen3.8-27b`, then `gpt-oss-20b`.
- One textbook is bundled (NCERT Class IX Science); the library is a list so more books can be added later, but **upload is not built yet**.
- Hindi and English are evaluated; other languages are beta.

## Configuration

| Variable | Used for | Without it |
|---|---|---|
| `GROQ_API_KEY` | translation, agents, textbook answers, UI translation, tab-audio transcription | App starts; screens say "AI key not set"; passage search works |
| `TAVILY_API_KEY` | web search (via MCP) when the student agrees | "Yes" opens a normal web search |
| `CHROMA_URL`, `CHROMA_PATH`, `CHROMA_AUTOSTART` | use your own Chroma / change index location | Chroma starts itself on port 8765 |
| `SEMCACHE_THRESHOLD`, `SEMCACHE`, `RAG_MAX_QUESTION` | cache similarity, disable cache, max question length | defaults 0.82 / on / 500 |

## Code map

`client/src/Room.jsx` live class and guided demo · `crew/` crew panel and agent cards · `LineCrew.jsx` per-message agents · `MyDoubts.jsx` · `SourceViewer.jsx` · `i18n.jsx`
`client/src/Teacher.jsx` teacher view · `voice/crewCommand.js` · `room/roomSync.js` · `server/src/room.js` + `teacher.js` · `server/src/crew/` Conductor, agents, line crew · `server/src/rag/` ingest, book, guard, semcache, filters, agent2 · `server/src/qa.js` class answers · `server/src/ai.js` translation · `server/src/diagram.js` · `server/src/i18n.js`

## Tests

`cd server && npm test`: grounded class Q&A, crew-flow voice parsing, teacher-view rooms, guardrails (injection, input, output), semantic cache, metadata filters, Language Agent validation, diagram validation, Conductor planning and homework-page parsing (47 tests, including the voice-command parser, the teacher-view rooms and syllabus coverage).

## Deploy (optional live link)

The same single Docker image runs anywhere that runs containers. **Needs about 1 GB of RAM** (local embeddings + vector database) and **HTTPS** (browsers only allow the microphone on HTTPS or localhost).

| Host | Steps |
|---|---|
| **Railway** | New Project → Deploy from GitHub repo (uses `Dockerfile` + `railway.json`) → Variables: `GROQ_API_KEY`, `TAVILY_API_KEY` → add a **Volume** mounted at `/app/chroma_data` → Settings → Networking → **Generate Domain** |
| **Render** | New → Blueprint → pick this repo (uses `render.yaml`: Docker, 1 GB disk at `/app/chroma_data`, health check `/healthz`) → enter the two keys in the dashboard |
| **Any VM / Fly.io / Cloud Run** | `docker compose up --build -d` behind an HTTPS reverse proxy; map the container port 4000 |

- **Health check:** `GET /healthz` → `{"ok":true,"book":"ready"}` (works with no keys).
- **Keys are optional:** with none set, the app starts and shows "AI key not set". Never commit keys; set them only in the host's dashboard.
- **Persistence:** the vector index is rebuilt in about a minute if the volume is lost. Teacher-view rooms live in memory, so run **one instance** (no autoscaling).
- **Check after deploy:** open the URL → main screen loads → *Start demo* → the header shows the book chip "Added".

Full checklist: [`docs/HOSTING.md`](docs/HOSTING.md).

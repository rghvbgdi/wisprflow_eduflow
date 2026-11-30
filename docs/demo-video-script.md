# EduFlow demo video script (target 2:30, hard limit 3:00; narration ≈ 261 words)

**EduFlow: a multi-agent, RAG-powered classroom companion for India (Inclusive Education) · Wispr Flow × Scaler Round 2**

Open `docs/demo-script.html` on your phone for the readable version.

| Time | On screen | Say |
|---|---|---|
| 0:00-0:12 | **Hook.** Home page: pitch cards, “Meet the crew” | In Indian classrooms the teacher mixes Hindi and English in one sentence, and students lose the class. EduFlow follows the class live, and a crew of AI agents works on the textbook, only when the student asks. |
| 0:12-0:25 | **Teacher plan.** Start demo → setup (Hindi + English, English) → large NCERT cover → Chapter 9 → tap 9.2 and 9.3 → Start class | The teacher uploads the NCERT textbook, indexed by a RAG pipeline into a Chroma vector database, and picks today's topics. Every student's agents search those first. |
| 0:25-0:55 | **Live translation + Book Agent (Stage 1).** Tap the mic and speak the line. While it processes: show the live words, the translation, the Formulas tab. Then Call crew → Book Agent → See page | **You speak:** आज हम Newton's law of motion पढ़ेंगे, F equals m into a. / Watch the live words appear, then the translation. The formula is pinned with symbols and units. Now the student calls the crew and picks the Book Agent. Semantic retrieval finds the chapter, section and page, and opens the real page with diagrams. |
| 0:55-1:25 | **Multi-agent orchestration (Stage 2).** Speak the question. While it processes: Call crew → Book Agent, then → Visual Agent, then → Language Agent | **You speak:** Using a horizontal force of 200 N, we pull a wooden cabinet at constant velocity. What is the friction force? / This is multi-agent orchestration on one message. The Book Agent finds this exact exercise, page 128. The Visual Agent draws a validated force diagram, never a number the teacher did not say. The Language Agent explains it simply in my language. |
| 1:25-1:42 | **Homework → page → doubt (Stage 3).** Speak the line. Notes tab shows page 44. Call crew → Book Agent. Tap ⚑ Doubt (page is pre-filled) | **You speak:** Chapter 3 exercise का question 10 homework है। / Homework said out loud is caught automatically, and the index resolves it to page forty-four. I save it as a doubt, with the book page, for the teacher. |
| 1:42-1:57 | **Beyond the book + MCP (Stage 4).** Crew tab: tap the mic inside the ask box and say the question. Crew says not covered → Yes, search the web | **You speak:** Who wrote Julius Caesar? / Not in the class or the book, so the crew does not guess. It asks permission, then searches over the Model Context Protocol. Guardrails block prompt injection, and a semantic cache saves repeated calls. |
| 1:57-2:10 | **Syllabus coverage (Stage 5).** Syllabus tab → Check coverage | Every line I said is matched to a book section with embeddings. Covered, missed, and a catch-up list with pages. |
| 2:10-2:30 | **Teacher view, close.** Switch to Teacher view tab: “students stuck” (demo classmates) → How could I re-explain? Then End class → Next once or twice → home | The teacher sees, live, which sentences confused the class, with a grounded way to re-explain. After class: recap, formula sheet, homework and a quiz. One docker command, no keys. One teacher, every language. |

## Full transcript

In Indian classrooms the teacher mixes Hindi and English in one sentence, and students lose the class. EduFlow follows the class live, and a crew of AI agents works on the textbook, only when the student asks.

The teacher uploads the NCERT textbook, indexed by a RAG pipeline into a Chroma vector database, and picks today's topics. Every student's agents search those first.

[Teacher says: आज हम Newton's law of motion पढ़ेंगे, F equals m into a.] Watch the live words appear, then the translation. The formula is pinned with symbols and units. Now the student calls the crew and picks the Book Agent. Semantic retrieval finds the chapter, section and page, and opens the real page with diagrams.

[Teacher says: Using a horizontal force of 200 N, we pull a wooden cabinet at constant velocity. What is the friction force?] This is multi-agent orchestration on one message. The Book Agent finds this exact exercise, page 128. The Visual Agent draws a validated force diagram, never a number the teacher did not say. The Language Agent explains it simply in my language.

[Teacher says: Chapter 3 exercise का question 10 homework है।] Homework said out loud is caught automatically, and the index resolves it to page forty-four. I save it as a doubt, with the book page, for the teacher.

[Teacher says: Who wrote Julius Caesar?] Not in the class or the book, so the crew does not guess. It asks permission, then searches over the Model Context Protocol. Guardrails block prompt injection, and a semantic cache saves repeated calls.

Every line I said is matched to a book section with embeddings. Covered, missed, and a catch-up list with pages.

The teacher sees, live, which sentences confused the class, with a grounded way to re-explain. After class: recap, formula sheet, homework and a quiz. One docker command, no keys. One teacher, every language.

## Description

EduFlow: one teacher, every language. A voice-first, multilingual classroom companion for India (theme: Inclusive Education).

What it does
- Live Hindi + English (code-switching) classroom transcription and translation into the student's language
- RAG (retrieval-augmented generation) over the NCERT Class IX Science textbook: LangChain + Chroma vector database + local embeddings, answers with chapter, section and page
- Multi-agent orchestration: a Conductor and specialist Class, Book, Visual and Language agents, called by the student on any message
- Guardrails: prompt-injection defence, input/output validation, semantic cache, metadata filtering
- Optional web search through the Model Context Protocol (Tavily MCP), only with consent
- Syllabus coverage map, teacher view of what confused the class, revision kit
- Whole interface in the student's language; runs with one docker compose command and no keys

Code: https://github.com/rghvbgdi/wisprflow_eduflow
Stack: React, Node/Express, LangChain, Chroma, Groq (Whisper large-v3, gpt-oss), Tavily MCP, Docker.

#InclusiveEducation #RAG #MultiAgent #LangChain #ChromaDB #MCP #Whisper #EdTech #India #Hindi #GenAI #VoiceFirst

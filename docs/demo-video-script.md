# EduFlow demo video script (≈ 322 words, about 2:45; hard limit 3:00)

**EduFlow: a multi-agent, RAG-powered classroom companion for India (Inclusive Education) · Wispr Flow × Scaler Round 2**

Open `docs/demo-script.html` on your phone for the readable version.

| Time | On screen | Say |
|---|---|---|
| 0:00-0:12 | **Hook.** Home page: pitch cards, “Meet the crew” | In Indian classrooms the teacher mixes Hindi and English in one sentence, and students lose the class. EduFlow is a voice-first classroom companion. It follows the class live, and a crew of AI agents works on the textbook, only when the student asks. |
| 0:12-0:28 | **Teacher side: the textbook and today's topics.** Start demo → setup (Hindi + English, English) → teacher page: large NCERT cover, “Textbook uploaded and indexed”, syllabus map → pick Chapter 9: 9.2, 9.3 → Start class | The demo starts with the teacher. The NCERT Science textbook is indexed into a Chroma vector database by a retrieval-augmented generation pipeline, RAG, built with LangChain and local embeddings. The teacher picks today's topics, and every student's agents search those first. |
| 0:28-0:55 | **One message, several features (Stage 1).** Say the line with F = m × a. Show Hindi/English colouring and translation. Formulas tab. Call crew → Book Agent → See page (big page viewer) | One sentence: transcribed live, translated, and the formula pinned. The student calls the crew and chooses the Book Agent. Semantic retrieval returns the chapter, section, page and passage, and opens the real page with its diagrams. |
| 0:55-1:22 | **Multi-agent orchestration on one problem (Stage 2).** Say the cabinet question. Call crew → Book Agent, → Visual Agent (diagram), → Language Agent (“I'm lost”) | This is multi-agent orchestration. A real exercise: a 200 newton force pulls a cabinet. The Book Agent finds it on page 128. The Visual Agent draws a validated force diagram, and never a number the teacher did not say. The Language Agent explains it simply. Three specialist agents, one message. |
| 1:22-1:42 | **Homework, page number and a doubt (Stage 3).** Say the homework line → Notes tab shows page 44 → Doubts tab: ⚑ Doubt with the page already filled | Homework said out loud is caught automatically, and the index resolves it to page forty-four. The student can save any message as a doubt, with the book page, for the teacher. |
| 1:42-1:58 | **Safe, optional web search over MCP (Stage 4).** Crew tab: “Who wrote Julius Caesar?” → not in class or book → Yes, search the web | Not in the class or the book? The crew does not guess. It asks permission, then searches the web through Tavily over the Model Context Protocol. Guardrails block prompt injection, and a semantic cache avoids repeated model calls. |
| 1:58-2:12 | **Syllabus coverage (Stage 5).** Syllabus tab → Check coverage → covered / touched / not covered + catch-up list | Every teacher line is matched to a book section with embeddings. We show what was covered, what was missed, and what to catch up on, with pages. |
| 2:12-2:30 | **Teacher view and revision kit.** Teacher view (second tab): “3 students stuck”, How could I re-explain? Then End class → Next through recap, formula sheet, homework, quiz | The teacher sees, live, which sentences confused the class, grouped across students and languages, with a grounded way to re-explain. After class: recap, formula sheet, homework and a practice quiz. |
| 2:30-2:45 | **Close.** Switch interface to Hindi or Telugu (everything changes), then the home page | The whole interface follows the student's language. One docker compose command, no keys needed, and graceful fallbacks if any AI service fails. One teacher, every language. |

## Full transcript

In Indian classrooms the teacher mixes Hindi and English in one sentence, and students lose the class. EduFlow is a voice-first classroom companion. It follows the class live, and a crew of AI agents works on the textbook, only when the student asks. The demo starts with the teacher. The NCERT Science textbook is indexed into a Chroma vector database by a retrieval-augmented generation pipeline, RAG, built with LangChain and local embeddings. The teacher picks today's topics, and every student's agents search those first. One sentence: transcribed live, translated, and the formula pinned. The student calls the crew and chooses the Book Agent. Semantic retrieval returns the chapter, section, page and passage, and opens the real page with its diagrams. This is multi-agent orchestration. A real exercise: a 200 newton force pulls a cabinet. The Book Agent finds it on page 128. The Visual Agent draws a validated force diagram, and never a number the teacher did not say. The Language Agent explains it simply. Three specialist agents, one message. Homework said out loud is caught automatically, and the index resolves it to page forty-four. The student can save any message as a doubt, with the book page, for the teacher. Not in the class or the book? The crew does not guess. It asks permission, then searches the web through Tavily over the Model Context Protocol. Guardrails block prompt injection, and a semantic cache avoids repeated model calls. Every teacher line is matched to a book section with embeddings. We show what was covered, what was missed, and what to catch up on, with pages. The teacher sees, live, which sentences confused the class, grouped across students and languages, with a grounded way to re-explain. After class: recap, formula sheet, homework and a practice quiz. The whole interface follows the student's language. One docker compose command, no keys needed, and graceful fallbacks if any AI service fails. One teacher, every language.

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

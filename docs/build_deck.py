# Builds pitch-deck.html -> pitch-deck.pdf (text-based slides; every word is selectable/readable).
import html

SLIDES = []
def slide(kicker, title, body, cls=""):
    SLIDES.append((kicker, title, body, cls))

def ul(items): return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"
def cols(*cs): return '<div class="cols">' + "".join(f'<div class="col">{c}</div>' for c in cs) + "</div>"
def table(head, rows):
    h = "".join(f"<th>{x}</th>" for x in head)
    r = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>" for row in rows)
    return f"<table><thead><tr>{h}</tr></thead><tbody>{r}</tbody></table>"


# 1 ---------------------------------------------------------------
slide("EduFlow · Inclusive education", "One teacher.<br><em>Every language.</em>",
 """<p class="lead">A voice-first, multilingual classroom companion for learners in India. The teacher speaks Hindi, English or both in one sentence. Each learner follows live in their own language, and a <b>crew of specialist AI agents</b> works over the NCERT textbook through a <b>RAG pipeline</b>, but only when the learner asks.</p>
 <p class="meta">Wispr Flow × Scaler, Build for Bharat · Round 2 · Theme: Inclusive education<br>Code: github.com/rghvbgdi/wisprflow_eduflow · Run: docker compose up --build → http://localhost:8080</p>""", "title")

# 2 ---------------------------------------------------------------
slide("The problem", "Learners can read the slide but miss what the teacher said",
 """<p class="lead">The textbook is in English; the teacher explains in English, Hindi, or a mix inside one sentence. The explanation, the worked example and the homework are spoken once and gone.</p>"""
 + cols("<h4>Who misses it</h4>" + ul([
   "School students whose home language differs from the language of the book.",
   "College students who moved between states; vocational (ITI) trainees; adult and continuing-education learners.",
   "Indian students studying overseas, following lectures in a second language."]),
   "<h4>Why current tools fall short</h4>" + ul([
   "Typing into a translator means missing the next sentence.",
   "Live captions work only for online calls, one language at a time, with no link to the textbook or to revision.",
   "A plain transcript does not follow Hindi-English code-switching, cannot say where in the book a sentence is from, and cannot answer “what did I miss?”."])))

# 3 ---------------------------------------------------------------
slide("The solution", "Follow. Ask the crew. Revise. In your language.",
 cols("<h4>What the learner does</h4>" + ul([
   "Joins a class, chooses the language to read in; everything on screen (not the teacher's words) follows that language.",
   "Sees each sentence live: transcribed, cleaned, translated, with formulas, numbers and terms kept exact.",
   "Taps <b>Call crew</b> under any message and chooses an agent: Book, Class, Visual or Language.",
   "Saves a confusing message as a <b>doubt</b> with a note in any language and the book page.",
   "Ends the class and gets a recap, formula sheet, homework with page numbers, a quiz and a syllabus coverage map."]),
  "<h4>What the teacher gets</h4>" + ul([
   "Uploads the textbook and picks today's chapter and topics on a <b>syllabus map</b>; students' agents search those topics first.",
   "A live <b>Teacher view</b>: which sentences confused the class, how many students, in which languages, which book pages they opened.",
   "A grounded suggestion for how to re-explain, in the teacher's own language.",
   "A <b>syllabus coverage map</b>: what was covered, what was only touched, what to catch up on."])))

# 4 ---------------------------------------------------------------
slide("Multi-agent orchestration", "Specialist agents, each removing one barrier",
 table(["Agent", "Role", "Barrier it removes", "How it works"], [
  ["Conductor", "Plans which agents a question needs, runs Class and Book in parallel, streams progress live", "Wasted work, opaque AI", "Deterministic router (no extra model call); NDJSON event stream; guard runs first"],
  ["Class Agent", "Remembers what the teacher said, with timestamps", "“I missed the explanation”", "Answers only from the transcript; citations validated against real sentences"],
  ["Book Agent", "Finds it in the textbook: chapter, section, page, passage, figures; resolves “Chapter 3 exercise, question 10” to its page", "No trusted material", "RAG over Chroma with metadata filters and keyword re-rank"],
  ["Visual Agent", "Draws force, flow, concept and graph diagrams from what was said", "Hard to picture it", "Structured output validated so every number was actually spoken"],
  ["Language Agent", "Explains the answer in the learner's language and script", "Second-language learning", "Validates that numbers and page references survive translation; rejects romanised text"]])
 + '<p class="callout">Students can also aim one agent at one message (Call crew), or run several agents on the same message, so a single teacher sentence can be translated, found in the book, drawn and explained simply.</p>', "dense")

# 5 ---------------------------------------------------------------
slide("RAG over the textbook", "Grounded answers with page numbers, safe by design",
 cols("<h4>Pipeline</h4>" + ul([
   "NCERT Class IX Science PDF → LangChain PDFLoader → chapter map from the book's contents → RecursiveCharacterTextSplitter → local embeddings (all-MiniLM-L6-v2, no API key) → <b>Chroma</b> vector database.",
   "742 chunks, each with document id, page, printed page, chapter, <b>section</b>, chunk id, parent id and chunk type.",
   "Retrieval: cosine similarity with optional <b>metadata filters</b> (document, page range, chapter, section), then keyword re-ranking.",
   "The model answers only from retrieved passages; if the book does not cover it, the answer is “not in your book”, never a guess.",
   "“See page” opens the real PDF page with its diagrams, with the matched passage highlighted."]),
  "<h4>Guardrails</h4>" + ul([
   "<b>Prompt-injection defence:</b> weighted signals plus a one-shot AI judge only for borderline input; retrieved text is sanitised and wrapped as untrusted data.",
   "<b>Input and output guardrails:</b> empty, over-long and manipulative input is rejected; answers are checked against the retrieved passages (numbers, key-word coverage, no secret leakage) without an extra AI call.",
   "<b>Semantic cache:</b> similar questions reuse a validated answer, keyed by document version, filters and language.",
   "<b>Web search over MCP:</b> Tavily's MCP server, only after the student says yes."])))

# 6 ---------------------------------------------------------------
slide("What is working today", "Real, tested, and honest about limits",
 table(["Part", "Status"], [
  ["Live class", "Real. Browser speech recognition for instant words (Chrome/Edge), each sentence cleaned and translated by an open-weight model; Hindi and English tested end to end; other Indian languages work through AI translation and are marked beta."],
  ["Crew and per-message agents", "Real. Class, Book, Visual and Language agents with a Conductor, live progress, and voice commands (“Book Agent, run on message 3”)."],
  ["RAG and guardrails", "Real. 742 indexed passages with section metadata, prompt-injection and output checks, semantic cache; 47 automated tests."],
  ["Teacher view and syllabus map", "Real. Class code, anonymous doubts clustered by sentence, live updates (server-sent events), re-explain suggestions, coverage map. Data is kept in server memory only."],
  ["Interface in your language", "Real. UI strings are translated on demand and cached; the teacher's own words are never altered."],
  ["Limits we state plainly", "Accuracy on strong regional accents and noisy rooms is not yet measured. One textbook is bundled; book upload is not built. Teacher-view data is not persisted. Recognition and translation are not perfect, and the product says so."]]), "dense")

# 7 ---------------------------------------------------------------
slide("Users and reach", "A focused pilot, a broad potential audience",
 cols("<h4>Pilot audience (specific)</h4>" + ul([
   "Multilingual classes where the teacher mixes English and Hindi and learners' home languages differ.",
   "Three settings: a coaching or tuition centre, a polytechnic or ITI batch, and a multilingual college class.",
   "Teachers and trainers who already explain in a mix of languages.",
   "First pilot target: about 3 institutions, 6 to 9 classes, roughly 150 to 500 learners."]),
  "<h4>Broader potential audience</h4>" + ul([
   "School students, college and university students, vocational trainees, adult learners, and Indian students overseas.",
   "Teachers and trainers who want to teach in the language that comes naturally.",
   "Sizing will be quoted from published sources (UDISE+, AISHE, Ministry of External Affairs, skill-development data), not from memory. We do not claim a precise market size."]))
 + '<p class="callout">Each added language raises the value of one shared class, because one lesson serves every language group at once.</p>')

# 8 ---------------------------------------------------------------
slide("Dependencies", "What it depends on, and what happens without it",
 table(["Dependency", "Used for", "If a key is missing, the service is down, or it becomes costly"], [
  ["Browser speech recognition (Chrome, Edge)", "Instant words from the classroom microphone", "If silent, the app switches to Whisper (with a key) or says another browser is needed. The guided demo also accepts typed lines."],
  ["Groq API: Whisper large-v3, gpt-oss-120b, qwen3.8-27b, gpt-oss-20b (open weights)", "Translation, grounded answers, agents, recap, quiz, interface translation, fallback transcription", "Automatic retry on the next model when rate-limited. With no key the app still starts and shows “AI key not set”; passage search from the textbook still works. Open weights mean the same models can be self-hosted."],
  ["Chroma + local embeddings (LangChain)", "RAG over the textbook", "Runs locally, no key and no per-query cost. If Chroma cannot start, only the book features say so."],
  ["Tavily web search (via MCP)", "Only when nothing in class or book covers a question and the student agrees", "Without a key, “Yes” opens a normal web search in a new tab."],
  ["Browser storage", "Saving lessons and the live class", "Lessons stay on the learner's device; the server stores no audio or lessons."],
  ["Hosting (optional)", "The live link", "Not required: docker compose starts the same single service with one command."]]), "dense")

# 9 ---------------------------------------------------------------
slide("Cost, availability and privacy", "Designed so no single service can break the product",
 cols("<h4>Cost drivers and mitigations</h4>" + ul([
   "Microphone classes use the browser's free speech recognition; Whisper is only for tab audio or fallback.",
   "Each sentence is translated once for all chosen languages; cost grows with lesson hours, not with learners.",
   "Semantic cache and the optional, student-triggered agents avoid repeated model calls; embeddings are local and free.",
   "Fallback chain of open-weight models; the provider is isolated, so self-hosting (faster-whisper, IndicTrans2) is a small change."]),
  "<h4>Trust and privacy</h4>" + ul([
   "No accounts. Audio clips stay in the browser's memory and are never stored on the server.",
   "The Teacher view is opt-in: nothing leaves the student's browser until they press Send; doubts are anonymous and kept in memory only.",
   "Learners are often minors: a real deployment needs an institution-level consent notice.",
   "No secret keys in the code; .env.example holds placeholders and the app starts without a .env."])))

# 10 --------------------------------------------------------------
slide("Launch plan", "A realistic first pilot, then expand",
 table(["Phase", "What we do", "How we reach people"], [
  ["Weeks 1-2: prepare", "Fix issues from our own testing; measure recognition and retrieval accuracy on real classroom audio and real NCERT questions; add a course glossary.", "Test with volunteer students and teachers from our own networks."],
  ["Weeks 3-6: pilot", "Run in 6 to 9 classes across a coaching centre, a polytechnic or ITI batch and a multilingual college class. One phone near the teacher, or learners' own phones.", "Direct outreach to small institutions and individual teachers who already teach in a mix of languages."],
  ["Weeks 7-10: learn", "Measure usage and outcomes: share of agent answers with the right page, doubts resolved, return visits, teacher feedback. Decide which languages and textbooks to add first.", "Pilot teachers become advocates; short case notes from real classes."],
  ["After the pilot: grow", "Add more textbooks (upload) and Indian languages; offer to institutions and training providers; keep it free for individual learners.", "Teacher-to-teacher referral, institution partnerships, skill-training programmes."]]), "dense")

# 11 --------------------------------------------------------------
slide("Summary", "EduFlow in one slide",
 cols(ul([
   "<b>Problem:</b> learners can read the slide but miss the spoken explanation, especially in mixed Hindi-English classes.",
   "<b>Solution:</b> live translation in the learner's language, plus a crew of specialist agents (Class, Book, Visual, Language) over the textbook via RAG, called only when asked.",
   "<b>For teachers:</b> syllabus planning and coverage, and a live view of what confused the class."]),
  ul([
   "<b>Safe:</b> prompt-injection defence, grounded answers, semantic cache, consent before any web search.",
   "<b>Resilient:</b> open-weight models with fallbacks; runs with no keys; self-hostable.",
   "<b>Launch:</b> a pilot across three institution types, measured on accuracy and learner value, then more books and languages."]))
 + '<p class="meta">Code: github.com/rghvbgdi/wisprflow_eduflow · docker compose up --build → http://localhost:8080</p>', "title")

CSS = """
@page { size: 1280px 720px; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; font-family: Inter, 'Noto Sans Devanagari', sans-serif; color: #0e0e12; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.slide { width: 1280px; height: 720px; padding: 52px 72px; background: #f6f4ef; page-break-after: always; position: relative; overflow: hidden; display: flex; flex-direction: column }
.slide::before { content: ''; position: absolute; right: -120px; top: -120px; width: 380px; height: 380px; border-radius: 50%; background: radial-gradient(circle, rgba(91,61,245,.18), transparent 70%) }
.kicker { font-size: 15px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #5b3df5; margin-bottom: 10px; position: relative }
h1 { font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; font-size: 44px; line-height: 1.08; letter-spacing: -.02em; margin: 0 0 22px; position: relative; max-width: 1050px }
h1 em { font-style: italic; color: #5b3df5 }
.title h1 { font-size: 92px; line-height: .98; margin: 20px 0 26px }
.title { justify-content: center }
.lead { font-size: 21px; line-height: 1.55; color: #3a3a44; max-width: 960px; margin: 0 0 18px }
.meta { font-size: 15px; color: #6e6e7a; line-height: 1.6; margin-top: 12px }
h4 { font-size: 17px; margin: 0 0 8px; color: #0e0e12 }
p { margin: 0 0 10px }
ul { margin: 0; padding-left: 20px } li { font-size: 16.5px; line-height: 1.45; margin-bottom: 8px; color: #25252d }
.cols { display: flex; gap: 40px; flex: 1 } .col { flex: 1; min-width: 0 } .col p { font-size: 16.5px; line-height: 1.5; color: #25252d }
table { width: 100%; border-collapse: collapse; font-size: 14.5px; line-height: 1.4 }
th { text-align: left; padding: 9px 12px; background: #0e0e12; color: #f6f4ef; font-weight: 600 }
th:first-child { border-radius: 10px 0 0 0 } th:last-child { border-radius: 0 10px 0 0 }
td { padding: 9px 12px; vertical-align: top; border-bottom: 1px solid rgba(14,14,18,.12); background: #fff }
td:first-child { font-weight: 600; width: 22% }
.callout { margin-top: auto; padding: 14px 20px; border-radius: 16px; background: rgba(91,61,245,.09); font-size: 17px; line-height: 1.5; color: #25252d }
.dense table { font-size: 12.6px; line-height: 1.32 } .dense td, .dense th { padding: 6px 10px }
.num { position: absolute; right: 40px; bottom: 22px; font-size: 13px; color: #6e6e7a }
"""

parts = ["<!doctype html><html lang='en'><head><meta charset='utf-8'><title>EduFlow pitch deck</title>",
 "<link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;600&display=swap'>",
 f"<style>{CSS}</style></head><body>"]
for i, (k, t, b, c) in enumerate(SLIDES, 1):
    parts.append(f"<section class='slide {c}'><div class='kicker'>{k}</div><h1>{t}</h1>{b}<div class='num'>EduFlow · {i}/{len(SLIDES)}</div></section>")
parts.append("</body></html>")
open("pitch-deck.html", "w", encoding="utf-8").write("\n".join(parts))
print(len(SLIDES), "slides")

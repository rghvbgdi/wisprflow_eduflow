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
 """<p class="lead">A voice-first multilingual classroom companion for learners in India. The teacher speaks naturally, in English, Hindi, or both in one sentence. Each learner follows live in the language they understand best, asks what they missed out loud, and revises later by voice.</p>
 <p class="meta">Team fable 443 · Wispr Flow × Scaler, Build for Bharat · Round 2 · Theme: Inclusive education<br>Code: github.com/rghvbgdi/wisprflow_eduflow</p>""", "title")

# 2 ---------------------------------------------------------------
slide("The problem", "Learners can read the slide but miss what the teacher said",
 """<p class="lead">In many Indian classrooms the written material is in English while the teacher explains in English, an Indian language, or a mix of both inside a single sentence. The explanation, the worked example and the clarification are spoken once and gone.</p>"""
 + cols("<h4>Who misses it</h4>" + ul([
   "School students in classes where the textbook is in English but home language is not.",
   "College students who moved between states and are learning in a language that is not their strongest.",
   "Vocational and ITI trainees, and adult or continuing-education learners, taught by a trainer who explains in a different language from the manual.",
   "Indian students studying overseas, following lectures in a second language at speed."]),
   "<h4>Why it matters</h4>" + ul([
   "A learner who understands the written page can still miss the one spoken step that makes the topic clear.",
   "Typing into a translator during class means missing what the teacher says next.",
   "Classes are mixed: learners in the same room prefer different languages, and a teacher cannot run a separate class for each."])))

# 3 ---------------------------------------------------------------
slide("Why current options fall short", "A transcript is not a multilingual learning moment",
 table(["Option learners use today", "What is missing"], [
  ["Typing into a translator during class", "Splits attention; you miss the next sentence."],
  ["Live captions in video-call tools", "Only for online classes, usually one language at a time, and no link to questions or revision. Most learners attend in a physical classroom."],
  ["A plain speech-to-text transcript", "Does not follow English-Hindi code-switching well, keeps no lesson context, cannot answer 'what did I miss?', and is not organised for revision."],
  ["Asking a classmate", "Depends on someone nearby, and the answer cannot be checked against what was actually said."]])
 + '<p class="callout">EduFlow is built around the moment of understanding: follow the shared lesson live, ask about what you missed, and return to the exact passage later, each in your own language.</p>')

# 4 ---------------------------------------------------------------
slide("The solution", "Follow. Ask. Revise.",
 cols("<h4>The product promise</h4><p>The teacher speaks naturally. Each learner can follow and revisit the lesson in the language that works best for them, without separate classes for each language group.</p>"
      "<h4>Core flow (working end to end)</h4>" + ul([
   "Choose Offline class or Online class, then say or tap two things: the language the class is spoken in, and the language you want it in.",
   "Start listening explicitly, with a clear listening state and a pause or stop control.",
   "Words appear while the teacher is still speaking; about a second later each sentence appears cleaned up and translated, with formulas, numbers and key terms kept exact.",
   "Hold the class and ask a doubt by voice or text, e.g. 'What did I miss in the last two minutes?'",
   "Get a short spoken and written answer, linked to the moment in class.",
   "Resume the class. At the end: recap, formula sheet, practice quiz and downloadable notes, saved for revision."]),
  "<h4>Honest by design</h4>" + ul([
   "If the lesson does not contain the answer, it says so and offers the closest passage. It does not invent lecture details.",
   "If the audio is unclear, the passage is marked and not translated. It never silently guesses.",
   
   "Voice is the main way in. Text is a fallback, not the product."])))

# 5 ---------------------------------------------------------------
slide("Offline and online classes", "Built for how India actually learns: mostly in the room",
 table(["", "In a classroom (offline)", "Online class"], [
  ["Audio source", "The phone or laptop microphone, using the browser's live speech recognition for instant words.", "The audio of the browser tab the class plays in (Meet, Zoom web, YouTube), transcribed by Whisper every few seconds."],
  ["Why it matters", "Most learners attend in person, where there is no meeting to translate. A phone near the teacher is all that is needed.", "Translators exist for calls, but not tied to a lesson record, grounded questions and revision."],
  ["Many learners, many languages", "Up to three languages are shown side by side, so one class can serve classmates who prefer Hindi, English or (beta) other Indian languages.", "Same."],
  ["Noise and accents", "Low-confidence sentences are flagged as unclear and not translated; listening continues. The AI writes misheard English terms back in English (e.g. फोर्स to force).", "Same, plus a filter that drops text Whisper invents on silence."]])
 + '<p class="callout">Each sentence is translated once for all chosen languages, so cost grows with lesson content, not with the number of languages or learners reading it.</p>')

# 6 ---------------------------------------------------------------
slide("What makes it different", "Features designed for real classrooms",
 cols(ul([
   "<b>Live as it is spoken.</b> Words appear while the teacher talks, Hindi and English words coloured differently, then each sentence is translated about a second later.",
   "<b>Formula board.</b> Every formula the teacher states, even in words, is pinned with what each symbol means and its unit, plus every place it was used: introduced, rearranged and worked examples, each linked to the moment.",
   "<b>Hold the class, ask a doubt.</b> Press-and-hold voice or typing. Answers come from the class with timestamps; doubts not taught get a clearly labelled general explanation, step by step for calculations.",
   "<b>Noise-safe.</b> Unclear passages are marked and not translated; a hearing meter (good, fair, poor) tells the learner when to move closer. Numbers are checked after translation."]),
  ul([
   "<b>One-tap 'I'm lost'.</b> Re-explains any sentence in simpler words, in the learner's language, using only what the teacher said.",
   "<b>Side-by-side languages.</b> Up to three languages at once, so classmates with different home languages follow the same class.",
   "<b>Homework catcher.</b> Homework, tests and deadlines said once, out loud, are caught automatically, and lines the teacher calls important for the exam are starred.",
   "<b>Revision kit.</b> Recap, formula sheet, a practice quiz made only from the class, voice search and downloadable notes. A 2-minute guided class lets a first-time user play the teacher and see every feature work on their own voice."])))

# 7 ---------------------------------------------------------------
slide("What is working today", "What is real, what is simulated",
 table(["Part", "Status"], [
  ["Guided class", "Real. A first-time user plays the teacher on their own voice (or types each line) and sees translation, key terms, the formula board and homework catching work, then asks a doubt as the student."],
  ["Ask book (textbook Q&A)", "Real. The bundled Class IX science textbook is indexed in Chroma (LangChain, local embeddings). Answers come only from retrieved passages, in the student\'s language, with chapter and page links. Out-of-book questions ask permission before a Tavily web search."],
  ["Live classroom microphone", "Real. The browser's live speech recognition shows words instantly; each sentence is cleaned and translated by gpt-oss-120b. If a browser's recognition silently fails (e.g. Brave), a watchdog switches to Whisper automatically."],
  ["Online class tab audio", "Real. Five-second audio windows go to Whisper large-v3; sentences cut by a window are joined back together. Requires the API key."],
  ["Voice questions", "Real, using browser speech recognition (Hindi and English India locales). Text input is always available."],
  ["Doubts and answers", "Real. Press-and-hold voice (with Whisper as a backup if the browser hears nothing) or typing. With a key, answers come from the transcript with validated citations, or a labelled general explanation; without a key, a built-in engine answers from the transcript."],
  ["Formula board, quiz, notes", "Real. Formulas are extracted from each sentence by the AI (a pattern check covers written formulas without it). Practice questions are generated only from the class, and questions using numbers the teacher never said are dropped."],
  ["Hindi and English", "Tested end to end. Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam and Punjabi work through AI translation and are clearly marked 'beta' (not yet evaluated)."],
  ["Accuracy", "Recognition and translation are not perfect and the product does not claim they are. Accuracy on regional accents and classroom noise is to be measured in the pilot."]]), "dense")

# 8 ---------------------------------------------------------------
slide("Users and reach", "A focused pilot audience, a broad potential audience",
 cols("<h4>Initial pilot audience (specific)</h4>" + ul([
   "Learners in a small number of multilingual classes where the teacher mixes English and Hindi and learners' home languages differ.",
   "Three starting settings: a coaching or tuition centre, a polytechnic or ITI vocational batch, and a college class with students from different states.",
   "Teachers and trainers who already explain in a mix of languages and want learners to keep up without slowing down.",
   "Target for the first pilot: about 3 institutions, 6 to 9 classes, roughly 150 to 500 learners."]),
  "<h4>Broader potential audience</h4>" + ul([
   "School students, in classrooms where teaching language and home language differ.",
   "College and university students, including those who moved between states.",
   "Vocational trainees and adult or continuing-education learners.",
   "Indian students studying overseas.",
   "Teachers and trainers who explain naturally in the language that comes easily to them.",
   "Any class where one teacher serves learners with different language strengths."]))
 + '<p class="callout">We do not claim a precise market size. Scale is described by named public sources and a bottom-up pilot plan (next slide).</p>')

# 9 ---------------------------------------------------------------
slide("Sizing the opportunity", "How we will size it, without inventing numbers",
 cols("<h4>Top-down: credible public sources</h4>" + ul([
   "School enrolment: the Government of India's UDISE+ data.",
   "Higher education enrolment: the All India Survey on Higher Education (AISHE).",
   "Indian students abroad: the Ministry of External Affairs' published figures.",
   "Vocational and adult learners: National Skill Development and state ITI data.",
   "These sources report hundreds of millions of learners across the categories. Exact figures will be quoted from the latest published release, not from memory, before any claim is made."]),
  "<h4>Bottom-up: our pilot and the first expansion</h4>" + ul([
   "Pilot: 3 institutions x 2 to 3 classes x 25 to 60 learners.",
   "Serviceable first step: classes where the teacher already mixes English and Hindi, and at least two home languages are present.",
   "Each added language raises the value of one shared class, because one lesson serves every language group at once.",
   "Success is measured by usage and learning outcomes in the pilot (slide 14), not by a headline market number."])))

# 10 --------------------------------------------------------------
slide("Dependencies", "What the prototype actually depends on, and what happens without it",
 table(["Dependency", "Used for", "If a key is missing, the service is down, or it becomes costly"], [
  ["Browser live speech recognition (Chrome, Edge)", "Instant words from the classroom microphone", "If missing or silent, the app switches to Whisper (with a key) or says clearly that another browser is needed.  The guided class can be finished by typing each line."],
  ["Groq API: Whisper large-v3 (open weights)", "Tab audio of online classes; fallback transcription", "Online mode shows 'AI key not set' and suggests the microphone. Invented text on silence is filtered."],
  ["Groq API: gpt-oss-120b, then qwen3.8-27b, then gpt-oss-20b (open weights)", "Clean-up and translation of each sentence, grounded answers, recap, term meanings, 'I'm lost'", "Automatic retry on the next model if rate-limited. Without AI, live text still shows and built-in search answers; the screen says so."],
  ["Browser speech recognition and text-to-speech", "Asking by voice; the Listen button on answers", "Typing is always available; answers are text first."],
  ["Chroma + local embeddings (LangChain)", "Ask book: the Class IX science textbook, indexed once", "Embeddings run locally, no key. If Chroma cannot start, only that panel says so."],
  ["Tavily web search (via MCP)", "Only if a question is not in the textbook and the student agrees", "Without a key, a normal web-search link is offered."],
  ["Browser local storage", "Saving lessons for revision", "Lessons stay on the learner's device; nothing is stored on the server."],
  ["Railway (optional)", "Hosting the live link", "Not needed to run. Docker Compose starts the same single service locally with one command."]]), "dense")

# 11 --------------------------------------------------------------
slide("Cost and availability risk", "Designed so no single service can break the product",
 cols("<h4>What drives cost</h4>" + ul([
   "Speech-to-text: free in the browser for microphone classes; one Whisper call per 5-second window only for tab audio or fallback.",
   "Translation: sentences are batched; one call covers every chosen language for those sentences.",
   "Questions: one model call per open question; repeated questions are cached; time-window questions use no model.",
   "So cost grows with lesson hours, not with the number of languages shown."]),
  "<h4>If it becomes costly or unavailable</h4>" + ul([
   "Models are open weights, so the same models can be self-hosted. The provider is isolated in one file, so swapping it is a small change.",
   "Self-host path: faster-whisper or AI4Bharat IndicConformer for speech, IndicTrans2 for Indian-language translation.",
   "The free tier has tokens-per-minute limits (we hit one in testing). That is why the app has model fallback, caching and a rule-based fallback.",
   "Pricing will be confirmed from each provider's current page before any commitment. We are not stating prices here."])))

# 12 --------------------------------------------------------------
slide("Trust, privacy and safety", "Learners are often minors, so we keep the data footprint small",
 ul([
   "No accounts and no sign-up in the prototype.",
   "Audio clips for replay stay in the browser's memory and disappear when the page closes. The server never stores audio or lessons.",
   "Lessons are saved only in the learner's own browser. Text is sent to the AI provider for translation; a real deployment needs an institution-level consent policy and a clear notice to learners and parents.",
   "Microphone classes use the browser's speech service; this is stated in the product and the README.",
   "The product never claims perfect recognition. It marks uncertainty instead of presenting a guess as a fact.",
   "No secret keys live in the code. The repository includes an .env.example with placeholders, and the app starts without any keys."]))

# 13 --------------------------------------------------------------
slide("Launch plan", "A realistic first pilot, then expand",
 table(["Phase", "What we do", "How we reach people"], [
  ["Weeks 1-2: prepare", "Fix the top issues from our own testing. Record accuracy on real classroom audio with Hindi-accented and regional-accented English speech. Add the pilot course glossary for subject terms.", "Test with volunteer teachers and learners from our own network."],
  ["Weeks 3-6: pilot", "Run in 6 to 9 classes across a coaching centre, a polytechnic or ITI batch and a multilingual college class. Learners use their own phones, or one phone near the teacher shown on a classroom screen.", "Approach teachers and institution heads directly. Offer a free pilot and a short setup guide. Start with teachers who already mix languages in class."],
  ["Weeks 7-10: learn", "Measure usage and outcomes (slide 14). Interview teachers and learners. Decide which languages to add first.", "Pilot learners and teachers become the first advocates; short case notes from real classes."],
  ["After the pilot: grow", "Add the next Indian languages, starting with the ones the pilot classes need. Offer to institutions and training providers; keep it free for individual learners.", "Teacher-to-teacher referral, institution partnerships, and learner communities for students who moved between states or study abroad."]]))

# 14 --------------------------------------------------------------
slide("Measuring success", "What we will measure in the pilot",
 cols("<h4>Product quality</h4>" + ul([
   "Word accuracy on real classroom audio, split by accent, noise level and language mix.",
   "Share of passages flagged unclear, and how often learners agree they were unclear.",
   "Share of questions answered with a correct, source-linked answer versus honestly 'not found'.",
   "Number of numbers or formulas flagged by the term check."]),
  "<h4>Learner value</h4>" + ul([
   "Learners who say they followed more of the class than before.",
   "Use of 'what did I miss?' and revision search.",
   "Return visits to past lessons.",
   "Teachers' feedback on whether it let them teach naturally."]),
  "<h4>Risks we will watch</h4>" + ul([
   "Accuracy on strong regional accents and noisy rooms, which we have not yet measured.",
   "Translation errors in technical content, mitigated by protected terms and the check, but not removed.",
   "Teacher and school comfort with audio capture."])))

# 15 --------------------------------------------------------------
slide("Why this, why now", "Open models make it practical; honesty makes it trusted",
 ul([
   "Open-weight speech and language models are now strong enough to follow mixed-language speech and answer from a transcript, at a cost that scales with lessons, not learners.",
   "Voice is the natural interface for learners who are more comfortable speaking than typing.",
   "Most Indian learners attend in person, and the product works there: one phone, many languages.",
   "Trust is the differentiator: grounded answers, visible uncertainty and protected formulas, so a learner can rely on it for study."])
 + '<p class="callout">Next: measure accuracy on real classrooms, add more Indian languages, and add a shared classroom screen so one phone near the teacher can serve the whole room.</p>')

# 16 --------------------------------------------------------------
slide("Summary", "EduFlow in one slide",
 cols(ul([
   "<b>Problem:</b> learners can read the slide but miss the spoken explanation, especially in mixed English-Hindi classes.",
   "<b>Solution:</b> follow a shared lesson in your own language, ask what you missed by voice, get source-linked answers, and revise later.",
   "<b>Offline and online:</b> classroom microphone with instant words, or the online-class tab audio."]),
  ul([
   "<b>Honest:</b> unclear audio is marked, answers are grounded, and simulated parts are labelled.",
   "<b>Dependencies:</b> open-weight models via Groq, with fallbacks at every layer. Runs with no keys.",
   "<b>Launch:</b> a pilot across 3 institution types, measured on accuracy and learner value, then expand languages."]))
 + '<p class="meta">Code: github.com/rghvbgdi/wisprflow_eduflow · Run: docker compose up --build · Open http://localhost:8080</p>', "title")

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

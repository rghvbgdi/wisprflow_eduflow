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
   "Join a lesson. Say or tap your explanation language (English or Hindi).",
   "Start listening explicitly, with a clear listening state and a pause or stop control.",
   "See what the teacher said, an explanation in your language, and key terms, formulas, numbers and names kept in their original form.",
   "Ask aloud: 'What did I miss in the last two minutes?', 'Explain that example in simple Hindi', 'Where was the second step?'",
   "Get a short spoken answer plus readable text, linked to a timestamp and source passage you can check.",
   "Resume listening. The lesson is saved under its course for search and revision."]),
  "<h4>Honest by design</h4>" + ul([
   "If the lesson does not contain the answer, it says so and offers the closest passage. It does not invent lecture details.",
   "If the audio is unclear, the passage is marked and not translated. It never silently guesses.",
   "Spoken replies are brief, so they do not compete with the live teacher.",
   "Voice is the main way in. Text is a fallback, not the product."])))

# 5 ---------------------------------------------------------------
slide("Offline and online classes", "Built for how India actually learns: mostly in the room",
 table(["", "In a classroom (offline)", "Online class"], [
  ["Audio source", "The learner's own phone or laptop microphone, with echo cancellation, noise suppression and gain control.", "The audio of the meeting browser tab (for example Meet, Zoom web, Teams web, a recorded stream), shared with the app."],
  ["Why it matters", "Most learners attend in person, where there is no meeting to translate. A phone near the teacher is all that is needed.", "Translators exist for calls, but not tied to a lesson record, grounded questions and revision."],
  ["Sharing", "One device near the teacher publishes a room code. Classmates join with the code and each follows in their own language.", "Same room-code sharing."],
  ["Noise and accents", "Low-confidence passages are flagged as unclear; listening continues. Course terms are given to the recogniser as hints.", "Same."]])
 + '<p class="callout">One shared lesson, a different language per learner. The app translates each passage once per language and shares it, so cost grows with lesson content, not with class size.</p>')

# 6 ---------------------------------------------------------------
slide("What makes it different", "Features designed for real classrooms",
 cols(ul([
   "<b>Code-switch aware display.</b> Hindi and English words are coloured differently inside one sentence, with a Hindi/English mix bar for each passage.",
   "<b>Protected terms.</b> Formulas, numbers with units, names and glossary terms are extracted before translation and checked after. If a number or formula did not survive, the card warns the learner to check the original.",
   "<b>Honest uncertainty.</b> Passages below a confidence threshold are marked 'audio unclear', not translated, and can be replayed (live capture).",
   "<b>Grounded answers only.</b> Each answer cites real passages with timestamps. Not found means not found."]),
  ul([
   "<b>One-tap 'I'm lost'.</b> Re-explains a passage in simpler words and sends an anonymous signal, so the teacher can see where the class is confused.",
   "<b>Class language mix.</b> A live count of learners per language in the same class.",
   "<b>Voice commands.</b> 'Pause', 'resume', 'mute', plus replay and mute for spoken replies.",
   "<b>Bilingual interface.</b> The whole interface switches between English and Hindi, with large tap targets for phones."])))

# 7 ---------------------------------------------------------------
slide("What is working today", "What is real, what is simulated",
 table(["Part", "Status"], [
  ["Demo lesson (physics, mixed English and Hindi)", "Simulated teacher audio, clearly labelled on screen. A written script with timestamps, one deliberately unclear passage, and prepared English and Hindi notes, so the whole flow can be tried with no microphone and no key. The app never shows a fake listening state as if it were hearing the user."],
  ["Live capture of a classroom microphone or tab audio", "Real. Audio is sent in short chunks to Whisper large-v3 and translated. Requires an API key. Without a key, classroom mode falls back to the browser's own speech recognition and says so; online mode reports that it needs the key."],
  ["Voice questions", "Real, using browser speech recognition (Hindi and English India locales). Text input is always available."],
  ["Answers", "A built-in retrieval engine works with no key. With a key, an open-weight language model answers from the transcript only and every citation is validated against real passages."],
  ["Hindi and English", "Work end to end. Other Indian languages appear in the picker and are marked 'not functional in this prototype'."],
  ["Accuracy", "Recognition and translation are not perfect and the product does not claim they are. Accuracy on regional accents and classroom noise is to be measured in the pilot."]]))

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
  ["Groq API: Whisper large-v3 (open weights)", "Speech-to-text for live classroom or tab audio", "Classroom mode falls back to browser speech recognition (lower accuracy on mixed language, labelled). Online mode reports 'needs key'. The demo lesson, review and search keep working."],
  ["Groq API: gpt-oss-120b, then gpt-oss-20b (open weights)", "Translating passages, grounded answers, 'I'm lost' re-explanations", "Automatic retry on the smaller model if rate-limited. If AI is unavailable, the built-in retrieval engine answers from the transcript and the screen says so. Time-window questions never depend on a model."],
  ["Browser speech recognition", "Voice questions and language selection", "Text input is always available, with a clear message. Chrome or Edge recommended."],
  ["Browser text-to-speech", "Spoken replies", "Text is shown anyway; replies can be muted."],
  ["MongoDB (optional)", "Saving lessons across restarts", "App runs fully in memory without it. It connects in the background."],
  ["Vercel and Railway (optional)", "Hosting the live link", "Not needed to run. Docker Compose starts everything locally with one command."],
  ["Google Fonts", "Typography only", "System fonts are used if unavailable."]]))

# 11 --------------------------------------------------------------
slide("Cost and availability risk", "Designed so no single service can break the product",
 cols("<h4>What drives cost</h4>" + ul([
   "Speech-to-text: one call per roughly 9-second audio window per capturing device. Not per learner.",
   "Translation: one call per spoken passage per language, shared by all learners of that language.",
   "Questions: one model call per open question; repeated questions are cached; time-window questions use no model.",
   "So cost grows with lesson hours and languages, not with class size. A class of 60 costs about the same to serve as a class of 6."]),
  "<h4>If it becomes costly or unavailable</h4>" + ul([
   "Models are open weights, so the same models can be self-hosted. The provider is isolated in one file, so swapping it is a small change.",
   "Self-host path: faster-whisper or AI4Bharat IndicConformer for speech, IndicTrans2 for Indian-language translation.",
   "The free tier has tokens-per-minute limits (we hit one in testing). That is why the app has model fallback, caching and a rule-based fallback.",
   "Pricing will be confirmed from each provider's current page before any commitment. We are not stating prices here."])))

# 12 --------------------------------------------------------------
slide("Trust, privacy and safety", "Learners are often minors, so we keep the data footprint small",
 ul([
   "No accounts and no sign-up in the prototype. Joining uses a language choice and, for shared rooms, a short code.",
   "Audio chunks are held in server memory only so a learner can replay an unclear passage. They are not written to the database.",
   "Transcripts and notes are saved with the lesson (in the optional database). A real deployment needs an institution-level consent and retention policy, with a clear notice to learners and parents.",
   "The 'I'm lost' signal is anonymous and counted per passage, not per learner.",
   "The product never claims perfect recognition. It marks uncertainty instead of presenting a guess as a fact.",
   "No secret keys live in the code. The repository includes an .env.example with placeholders, and the app starts without any keys."]))

# 13 --------------------------------------------------------------
slide("Launch plan", "A realistic first pilot, then expand",
 table(["Phase", "What we do", "How we reach people"], [
  ["Weeks 1-2: prepare", "Fix the top issues from our own testing. Record accuracy on real classroom audio with Hindi-accented and regional-accented English speech. Add the pilot course glossary for subject terms.", "Test with volunteer teachers and learners from our own network."],
  ["Weeks 3-6: pilot", "Run in 6 to 9 classes across a coaching centre, a polytechnic or ITI batch and a multilingual college class. One phone near the teacher, a room code for classmates.", "Approach teachers and institution heads directly. Offer a free pilot and a short setup guide. Start with teachers who already mix languages in class."],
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
   "Most Indian learners attend in person, and the product works there: one phone, one room code, many languages.",
   "Trust is the differentiator: grounded answers, visible uncertainty and protected formulas, so a learner can rely on it for study."])
 + '<p class="callout">Next: measure accuracy on real classrooms, add more Indian languages, and build the teacher-side confusion view from the signals the prototype already collects.</p>')

# 16 --------------------------------------------------------------
slide("Summary", "EduFlow in one slide",
 cols(ul([
   "<b>Problem:</b> learners can read the slide but miss the spoken explanation, especially in mixed English-Hindi classes.",
   "<b>Solution:</b> follow a shared lesson in your own language, ask what you missed by voice, get source-linked answers, and revise later.",
   "<b>Offline and online:</b> classroom microphone or online-class tab audio, shared with classmates through a room code."]),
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

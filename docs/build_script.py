# Builds docs/demo-script.html (phone-friendly, single file, no external assets) and docs/demo-video-script.md from one data list.
import html, re

TITLE = "EduFlow: a multi-agent, RAG-powered classroom companion for India (Inclusive Education) · Wispr Flow × Scaler Round 2"

SCENES = [
 ("0:00", "0:12", "Hook", "",
  "Home page: pitch cards, “Meet the crew”",
  "In Indian classrooms the teacher mixes Hindi and English in one sentence, and students lose the class. EduFlow follows the class live, and a crew of AI agents works on the textbook, only when the student asks."),
 ("0:12", "0:25", "Teacher plan", "",
  "Start demo → setup (Hindi + English, English) → large NCERT cover → Chapter 9 → tap 9.2 and 9.3 → Start class",
  "The teacher uploads the NCERT textbook, indexed by a RAG pipeline into a Chroma vector database, and picks today's topics. Every student's agents search those first."),
 ("0:25", "0:55", "Live translation + Book Agent (Stage 1)", "आज हम Newton's law of motion पढ़ेंगे, F equals m into a.",
  "Tap the mic and speak the line. While it processes: show the live words, the translation, the Formulas tab. Then Call crew → Book Agent → See page",
  "Watch the live words appear, then the translation. The formula is pinned with symbols and units. Now the student calls the crew and picks the Book Agent. Semantic retrieval finds the chapter, section and page, and opens the real page with diagrams."),
 ("0:55", "1:25", "Multi-agent orchestration (Stage 2)", "Using a horizontal force of 200 N, we pull a wooden cabinet at constant velocity. What is the friction force?",
  "Speak the question. While it processes: Call crew → Book Agent, then → Visual Agent, then → Language Agent",
  "This is multi-agent orchestration on one message. The Book Agent finds this exact exercise, page 128. The Visual Agent draws a validated force diagram, never a number the teacher did not say. The Language Agent explains it simply in my language."),
 ("1:25", "1:42", "Homework → page → doubt (Stage 3)", "Chapter 3 exercise का question 10 homework है।",
  "Speak the line. Notes tab shows page 44. Call crew → Book Agent. Tap ⚑ Doubt (page is pre-filled)",
  "Homework said out loud is caught automatically, and the index resolves it to page forty-four. I save it as a doubt, with the book page, for the teacher."),
 ("1:42", "1:57", "Beyond the book + MCP (Stage 4)", "Who wrote Julius Caesar?",
  "Crew tab: tap the mic inside the ask box and say the question. Crew says not covered → Yes, search the web",
  "Not in the class or the book, so the crew does not guess. It asks permission, then searches over the Model Context Protocol. Guardrails block prompt injection, and a semantic cache saves repeated calls."),
 ("1:57", "2:10", "Syllabus coverage (Stage 5)", "",
  "Syllabus tab → Check coverage",
  "Every line I said is matched to a book section with embeddings. Covered, missed, and a catch-up list with pages."),
 ("2:10", "2:30", "Teacher view, close", "",
  "Switch to Teacher view tab: “students stuck” (demo classmates) → How could I re-explain? Then End class → Next once or twice → home",
  "The teacher sees, live, which sentences confused the class, with a grounded way to re-explain. After class: recap, formula sheet, homework and a quiz. One docker command, no keys. One teacher, every language."),
]

BUZZ = [
 ("RAG (retrieval-augmented generation)", "Answers are generated only from passages retrieved from the NCERT book (LangChain + Chroma, cosine similarity, 742 chunks with chapter/section/page metadata), never from model memory."),
 ("Multi-agent orchestration", "A Conductor plans which specialist agents a question needs (Class, Book, Visual, Language), runs them in parallel where possible, and streams progress live (NDJSON). Students can also call one agent on one message."),
 ("Guardrails / prompt-injection defence", "Weighted injection signals plus a one-shot AI judge for borderline input; retrieved text is sanitised and wrapped as untrusted data; answers are checked against the retrieved passages (numbers, key-word coverage, no secret leakage) with no extra AI call."),
 ("Semantic cache", "Similar questions reuse a validated answer (cosine ≥ 0.82), keyed by document version, filters, language and mode."),
 ("Metadata filtering", "Retrieval can be limited to a document, page range, chapter or section, inside the vector query."),
 ("MCP (Model Context Protocol)", "Web search runs through Tavily's MCP server via the LangChain MCP adapter, only with the student's explicit consent."),
 ("Language Agent", "Adapts the validated answer into the student's language and script, and checks that numbers and page references survived."),
 ("Visual Agent", "Produces a structured diagram description (not raw SVG), validated so every number was actually spoken, then rendered as SVG."),
 ("Syllabus coverage", "Embedding-only matching of every teacher line to a book section: covered / touched / not covered, with a catch-up list."),
 ("Open-weight models + fallbacks", "Whisper large-v3 and gpt-oss on Groq, with automatic model fallback on rate limits; local embeddings; everything degrades to a clear “key not set” state."),
 ("Privacy by design", "No accounts; audio never stored; teacher view is opt-in, anonymous, in-memory."),
]

DESC = """EduFlow: one teacher, every language. A voice-first, multilingual classroom companion for India (theme: Inclusive Education).

What it does
- Live Hindi + English (code-switching) classroom transcription and translation into the student's language
- RAG (retrieval-augmented generation) over the NCERT Class IX Science textbook: LangChain + Chroma vector database + local embeddings, answers with chapter, section and page
- Multi-agent orchestration: a Conductor and specialist Class, Book, Visual and Language agents, called by the student on any message
- Guardrails: prompt-injection defence, input/output validation, semantic cache, metadata filtering
- Optional web search through the Model Context Protocol (Tavily MCP), only with consent
- Syllabus coverage map, teacher view of what confused the class, revision kit
- Whole interface in the student's language; runs with one docker compose command and no keys

Code: https://github.com/rghvbgdi/wisprflow_eduflow
Stack: React, Node/Express, LangChain, Chroma, Groq (Whisper large-v3, gpt-oss), Tavily MCP, Docker."""

TAGS = "#InclusiveEducation #RAG #MultiAgent #LangChain #ChromaDB #MCP #Whisper #EdTech #India #Hindi #GenAI #VoiceFirst"

def words(s): return len(re.findall(r"\S+", s))
narr = " ".join(sc[5] for sc in SCENES)
total = words(narr)
spoken = "\n\n".join((f"[Teacher says: {sc[3]}] " if sc[3] else "") + sc[5] for sc in SCENES)

def e(s): return html.escape(s)
cards = []
for i, (a, b, name, speak, do, say) in enumerate(SCENES, 1):
    cards.append(f"""<article class="scene"><header><span class="t">{a}<i>–</i>{b}</span><b>{i}. {e(name)}</b></header>
<p class="do"><span>On screen</span>{e(do)}</p>
{('<p class="teach"><span>You speak as the teacher (live)</span>' + e(speak) + '</p>') if speak else ''}
<p class="say"><span>Narrate while it processes</span>{e(say)}</p></article>""")
buzz = "".join(f"<dt>{e(k)}</dt><dd>{e(v)}</dd>" for k, v in BUZZ)

page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EduFlow demo script</title>
<style>
:root{{--bg:#f6f4ef;--card:#fff;--ink:#0e0e12;--mut:#6e6e7a;--acc:#5b3df5;--line:rgba(14,14,18,.1);--soft:rgba(91,61,245,.09);--fs:19px}}
@media (prefers-color-scheme:dark){{:root{{--bg:#09090c;--card:#15151b;--ink:#f4f4f6;--mut:#9a9aa8;--acc:#8b7bff;--line:rgba(255,255,255,.1);--soft:rgba(139,123,255,.16)}}}}
*{{box-sizing:border-box}} body{{margin:0;background:var(--bg);color:var(--ink);font:var(--fs)/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans Devanagari',sans-serif;-webkit-text-size-adjust:100%}}
main{{max-width:760px;margin:0 auto;padding:16px 16px 80px}}
h1{{font-size:1.5em;line-height:1.2;margin:.5em 0 .3em;letter-spacing:-.02em}} h2{{font-size:1.15em;margin:1.8em 0 .6em;color:var(--acc)}}
.meta{{color:var(--mut);font-size:.8em}}
.bar{{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 0;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px)}}
.bar b{{flex:1;font-size:.85em}} button{{font:inherit;font-size:.8em;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink)}} button:active{{background:var(--soft)}}
.pitch{{padding:14px 16px;border-radius:18px;background:var(--soft);border-left:4px solid var(--acc)}}
.scene{{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:14px 16px;margin:12px 0}}
.scene header{{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}} .t{{font:700 .78em ui-monospace,Menlo,monospace;background:var(--acc);color:#fff;padding:2px 10px;border-radius:999px}} .t i{{font-style:normal;opacity:.7;margin:0 3px}}
.do{{font-size:.78em;color:var(--mut);margin:.6em 0 .3em}} .say{{margin:.3em 0 0;font-size:1em}}
.teach{{margin:.5em 0;padding:10px 12px;border-radius:12px;background:var(--acc);color:#fff;font-weight:600}} .teach span{{display:block;font-size:.68em;letter-spacing:.08em;text-transform:uppercase;opacity:.8}}
.do span,.say span{{display:block;font-size:.72em;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--acc)}}
dt{{font-weight:700;margin-top:.9em}} dd{{margin:.1em 0 0;color:var(--mut);font-size:.88em}}
pre,.box{{white-space:pre-wrap;word-wrap:break-word;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;font:inherit;font-size:.9em;margin:.5em 0}}
ul.check{{list-style:none;padding:0}} ul.check li{{padding:10px 14px;margin:6px 0;border-radius:14px;background:var(--card);border:1px solid var(--line);font-size:.92em}} ul.check input{{margin-right:10px;transform:scale(1.3)}}
.tags{{color:var(--acc);font-size:.85em}}
</style></head><body><main>
<div class="bar"><b>EduFlow demo script · target 2:30</b><button onclick="z(-1)">A−</button><button onclick="z(1)">A+</button></div>
<h1>{e(TITLE)}</h1>
<p class="meta">You speak the purple teacher lines live; the app buffers a few seconds while it translates, and that is when you narrate. Narration is about {total} words (≈ 1:50) plus about 25 seconds of teacher lines and a little screen time = 2:30. Limit: 3:00. Record on the live link or <code>docker compose up</code> with both keys set.</p>

<h2>30-second pitch</h2>
<p class="pitch">When a teacher mixes Hindi and English, students lose the class. EduFlow follows the class live in the student's language, and a crew of specialist AI agents works over the NCERT textbook through a RAG pipeline (LangChain + Chroma): finding the page, drawing the problem, explaining it simply, catching homework. Guardrails, a semantic cache and an optional MCP web search keep it safe and cheap. The teacher sees what confused the class, live. One command, no keys needed.</p>

<h2>Scene-by-scene script</h2>
{''.join(cards)}

<h2>If you run long (cut in this order)</h2>
<ul class="check"><li>1. Drop scene 7 (coverage), saves 13 s</li><li>2. Shorten scene 6 to the question and “Yes, search the web”, saves 8 s</li><li>3. Skip the doubt tap in scene 5, saves 6 s</li></ul>
<p class="meta">Tip: do a dry run first so answers are cached and buffering is only 1 to 3 seconds. Never stay silent while it loads: narrate.</p>

<h2>Full transcript (paste into the video's description / captions)</h2>
<div class="bar" style="position:static"><b></b><button onclick="cp('tr')">Copy transcript</button></div>
<pre id="tr">{e(spoken)}</pre>

<h2>YouTube title and description</h2>
<div class="bar" style="position:static"><b></b><button onclick="cp('ds')">Copy description</button></div>
<pre id="ds">{e(TITLE)}

{e(DESC)}

{e(TAGS)}</pre>

<h2>Buzzwords to say, and what they mean (for questions)</h2>
<dl>{buzz}</dl>

<h2>Before you record</h2>
<ul class="check">
<li><label><input type="checkbox">Both keys set (GROQ_API_KEY, TAVILY_API_KEY); API log shows “AI key: set, web search: on”</label></li>
<li><label><input type="checkbox">Setup defaults: Hindi + English, English</label></li>
<li><label><input type="checkbox">Chrome, 1080p, quiet room, mic allowed; fall back to “Type it” if recognition slips</label></li>
<li><label><input type="checkbox">Do one dry run of the six guided stages so the semantic cache is warm</label></li>
<li><label><input type="checkbox">Open Teacher view in a second tab; add demo classmates</label></li>
<li><label><input type="checkbox">Never show a key or the .env file</label></li>
<li><label><input type="checkbox">Upload as Public or Unlisted; paste the transcript and description</label></li>
</ul>
</main>
<script>
let s=19;function z(d){{s=Math.min(28,Math.max(14,s+d));document.documentElement.style.setProperty('--fs',s+'px')}}
function cp(id){{const t=document.getElementById(id).innerText;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).catch(()=>{{const r=document.createRange();r.selectNodeContents(document.getElementById(id));const x=getSelection();x.removeAllRanges();x.addRange(r)}})}}
</script></body></html>"""
open("demo-script.html", "w", encoding="utf-8").write(page)

md = [f"# EduFlow demo video script (target 2:30, hard limit 3:00; narration ≈ {total} words)", "", f"**{TITLE}**", "", "Open `docs/demo-script.html` on your phone for the readable version.", "", "| Time | On screen | Say |", "|---|---|---|"]
for a, b, name, speak, do, say in SCENES: md.append(f"| {a}-{b} | **{name}.** {do} | {('**You speak:** ' + speak + ' / ') if speak else ''}{say} |")
md += ["", "## Full transcript", "", spoken, "", "## Description", "", DESC, "", TAGS, ""]
open("demo-video-script.md", "w", encoding="utf-8").write("\n".join(md))
print("words", total)

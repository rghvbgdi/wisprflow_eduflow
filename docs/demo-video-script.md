# EduFlow demo video: script (target 2:45, hard limit 3:00)

Upload to **YouTube as Public or Unlisted** (Vimeo / Drive links are rejected). Record the browser at 1080p, desktop width,
with the app running via `docker compose up --build` (http://localhost:8080). Use Chrome (voice input needs it).
Set the demo speed to **2×** on the Join/Live side panel so the lesson flows within the video.
Keep claims aligned with what the prototype really does: say "simulated teacher audio" when showing the demo.

| Time | On screen | Say (voice-over) |
|---|---|---|
| 0:00 to 0:12 | Home page: headline "One teacher. Every language." | "In many Indian classrooms the slides are in English but the teacher mixes English and Hindi. Learners read the page, yet miss the spoken explanation. EduFlow fixes that: one teacher, every learner in their own language." |
| 0:12 to 0:25 | Click **Try the live demo**. Step 1: choose **In a classroom**, then briefly hover **Online class**. | "It works in a physical classroom with just a phone microphone, or on an online class by capturing the meeting tab's audio." |
| 0:25 to 0:38 | Step 2: click the **mic button** and say "Hindi". The whole UI switches to Hindi. Step 3: keep **Try the demo lesson**. Click Join. | "I choose my language by voice. Hindi and English work end to end; the others are shown but clearly marked not functional." |
| 0:38 to 1:05 | Press **Start listening**. Passages stream in. Point to: the colour-coded Hindi and English words, the yellow protected terms (`F = m × a`, `10 N`), the mix bar. Show the SIM tag and "no microphone in use". | "This demo uses simulated teacher audio, labelled on screen, so no microphone is used. The teacher mixes English and Hindi in one sentence. I get the explanation in Hindi, while formulas and numbers stay exactly as spoken." |
| 1:05 | The **unclear passage** (03:34) appears. | "When the audio is unclear, it says so. It does not translate or guess." |
| 1:05 to 1:30 | Tap the orb and **say**: "What did I miss in the last two minutes?" Show the answer with timestamps. Click a timestamp to jump to the passage. | "I ask by voice. I get a short spoken answer and the full text, linked to timestamps I can check, including a warning about the unclear passage." |
| 1:30 to 1:50 | Say or type: "Where did the teacher explain the second step?" Show the source quote and AI badge. Then ask "What is the speed of light?" to show **not found**, with the closest passage offered. | "Answers come only from the lesson. If it is not in the lesson, it says so and offers the closest passage. No invented details." |
| 1:50 to 2:00 | Press **Resume listening**. Tap **I'm lost** on a passage to show the simpler explanation. | "I resume the lesson, and one tap re-explains anything in simpler words." |
| 2:00 to 2:25 | Open **One class, two languages** (`/#/split`). Start the teacher. Show Hindi and English learners side by side, the presence counts and a confusion signal. | "One teacher, two learners in different languages, same lesson. The teacher can see where the class is lost." |
| 2:25 to 2:50 | Lesson ends. Click **Review**. Show recap, key terms. Search "bus brake" with **Whole course**, jump to the passage in the past lesson. | "Every lesson is saved under its course. I can search by voice across past lessons, jump to the passage, and read the recap and key terms." |
| 2:50 to 3:00 | Home page. | "It runs with no keys, and with a free Groq key it transcribes a live classroom. EduFlow: follow, ask, revise, in your own language." |

## Before recording
- Restart the server so the demo lesson is fresh. If you want the live AI badge, start it with `GROQ_API_KEY` set.
- Rehearse the voice questions once so the browser microphone permission is already granted.
- Do not show your API key on screen.
- If you also show live classroom capture, say that it needs the key and that browser recognition is lower accuracy on mixed language.

# Hosting checklist (Wispr Flow × Scaler, Round 2)

## What the organisers require, and where it is met
| Requirement | Status |
|---|---|
| Public GitHub repo | Set the repository to **Public** (Settings → General → Danger Zone → Change visibility). |
| `docker-compose.yml`, one command | `docker compose up --build` → **http://localhost:8080** (port `8080:4000` declared in the file) |
| Port shows the real app, not a default page | The server serves the built React app on `/`; first load shows the EduFlow home page |
| Starts without secret keys | Yes. No key → "AI key not set" states; textbook passage search still works |
| `.env.example` with placeholders; app starts without `.env` | Yes |
| ~300+ lines of your own code | Yes (client and server are original code) |

## Verified before submitting (do this on a clean clone)
```bash
git clone https://github.com/rghvbgdi/wisprflow_eduflow && cd wisprflow_eduflow
git checkout <branch-you-submit>     # or merge to the default branch first
docker compose up --build            # no .env, no keys
curl localhost:8080/healthz          # {"ok":true,...}
```
Open http://localhost:8080 → **Start demo**. The first start downloads the embedding model during the image build and indexes the textbook (about a minute); the header chip shows "Preparing" then "Added".

## Optional live link (small bonus)
1. Pick **Railway** or **Render** (see README, "Deploy").
2. Provide: a Groq key (free at console.groq.com) and optionally a Tavily key (free at tavily.com), entered in the host's dashboard only.
3. Use a plan with **at least 1 GB RAM** and a persistent volume at `/app/chroma_data`.
4. Keep **one instance** (Teacher-view rooms are in memory).
5. Open the HTTPS URL, press Start demo, and allow the microphone.

If you skip the live link, nothing is lost: not having one never counts against you.

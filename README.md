# TAIZU AI

**TAIZU AI is a free AI assistant by [AIVIZOR](https://taizu-six.vercel.app/aivizor).** It picks the right AI model for each question.

Try it in your browser: **https://taizu-six.vercel.app**

TAIZU AI sends every request to a suitable AI model through its Smart Router, and moves to another one if the first is slow or busy. You can chat, write code and run it beside the chat, make images, search the web with sources, and write documents you can save as Word or PDF. Zu, an animated fennec fox, reacts to what TAIZU AI does.

> Status: live. Answers come from real AI models, listed in `api/app/models.json`.

## Structure

```
taizu/
  web/          Website and chat app (Next.js, TypeScript, Tailwind)
    app/        Pages and global styles (the design system is in globals.css)
    components/ TaizuApp, Zu, the light, the voice view, panels, icons
    lib/        Browser helpers: backend calls, encryption, files, memory, sources, light and motion
  api/          Backend (Python, FastAPI)
    app/router/     Smart Router: categories, model lists, fallback
    app/providers/  One adapter per AI provider
    tests/
```

## Look and motion

The idea: light seen through glasses, because TAIZU's mark is a pair of glasses. Things come into focus, and glass splits light into blue and orange.

- `web/lib/light.ts`: one WebGL canvas behind the whole site. On the home page the glasses are glass and words turn sharp inside them; in the app their large rims glow behind the chat bar. It stops drawing when nothing moves.
- `web/lib/lens.ts`: page, section and theme changes open inside a drop of glass whose edge bends the page. Bending needs Chrome, Edge or Android; other browsers get the drop without it, and slow devices switch to a lighter one by themselves.
- `web/lib/glass.ts`: the bending edge of the chat bar, the voice card and the first button.
- `web/lib/line.ts`: the mark as a moving line: thinking, painting, and the wave of your voice.
- Zu and the screen show which mode you are in: a temporary chat has small ghosts (`web/components/Ghosts.tsx`) and Zu under a sheet, and in Safe mode he wears a blindfold (`data-sheet` and `data-blind` in `web/components/zu-svg.ts`).
- Colours, glass and springs are at the top of `web/app/globals.css`, for dark and light. Visitors who ask their device for less motion get still pictures.

## Run locally

Website:

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

Backend:

```bash
cd api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload   # http://localhost:8000/health
pytest
```

## Database

Run `supabase/migrations/0001_init.sql` once in Supabase: **SQL Editor → New query → paste → Run**. It creates the tables with Row Level Security, so each user can only see their own chats.

## Deploy

- **Website (Vercel):** import this repo and set **Root Directory** to `web`.
- **Backend (Render):** root directory `api`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

## Rules

- API keys and passwords never go in code, commits or chat. They are set only in the Vercel, Render or Supabase dashboards. See `.env.example` for the names.
- Every AI call goes through the backend, never from the browser.

## Smart Router and Safe mode

- Models live in `api/app/models.json`. Add, remove or reorder models there; no code change is needed. After adding keys, run `python -m app.check_models` in `api/` to confirm every model id exists.
- **Best** asks the model with the strongest answers first and gives it time to think. If it stays silent, a sure one starts beside it, and takes over if the first gives up.
- **Fast** asks models without long thinking (`quick` in `models.json`). If the first hasn't spoken after 1.4 seconds, the next one starts beside it, and whoever speaks first answers. The router measures how long each model takes and prefers the better ones among the quickest; `/status` shows the seconds.
- If a model stops mid-answer, or reaches its length limit, the same answer goes on.
- **Safe mode** is a mode of its own, without Best or Fast inside it: only models marked `"privacy": "safe"` can ever answer, even as a fallback. A model is marked safe only when its provider's official terms say it does not keep user content or train on it (Cloudflare Workers AI, Groq). On OpenRouter, Safe mode requests also send `data_collection: deny` and `zdr: true`.
- The backend never logs chat text (`--no-access-log`, no body logging).
- Local test without keys: `TAIZU_FAKE_PROVIDERS=1 uvicorn app.main:app --port 8765`.

## Live facts and languages

- Before an answer (not in Safe mode, Code or small talk) a small model decides whether the web is needed and writes the search words, in any language (`api/app/planner.py`). If it doesn't answer in time, word rules decide. Meanwhile the answer is already being written, so ordinary questions don't wait.
- Models are always told today's date and whether the web was searched. Without a search they must not state prices, rates, scores or news as current (`HONEST` in `api/app/search.py`).
- Answers are in the language of the last message (`api/app/language.py`), or in the one chosen in Settings or in the mode sheet (`web/lib/answer-language.ts`).

## Public pages, privacy and SEO

- Pages: `/about`, `/aivizor`, `/privacy`, `/terms`. The facts search engines read (names, links, descriptions) are in `web/lib/site.ts`. When providers or stored data change, update `web/app/privacy/page.tsx` too.
- Vercel settings (optional): `NEXT_PUBLIC_SITE_URL` (after buying a domain) and `NEXT_PUBLIC_CONTACT_EMAIL` (shown on Privacy and Terms). With a new domain, also add it to `ALLOWED_ORIGINS` in Render and to the redirect URLs in Supabase.
- Account deletion and the profile lock-down need `supabase/migrations/0004_account_privacy.sql`.

## Encryption of saved chats

- The browser encrypts messages, titles, folder names and memories (AES-256-GCM, `web/lib/vault.ts`) before saving. Each user's key is derived by the backend from `ENCRYPTION_KEY` (`api/app/keys.py`, `GET /key`); each chat has its own key derived from that. Share links carry the one chat's key after `#`.
- **Never change or lose `ENCRYPTION_KEY`.** Saved chats can't be opened without it. Keep a copy in a password manager. Never put it in Supabase, Vercel, GitHub or a chat.
- Text saved before encryption is encrypted the next time its owner signs in.
- Needs `supabase/migrations/0005_encrypted_text.sql`. `/status` shows `"encryption": "on"` when the key is set.

## Visitors, sources and saving energy

- Visitors can send one message a day without signing in. Limits: `GUEST_PER_ADDRESS` (5) and `GUEST_DAILY_TOTAL` (300) in Render. No images, files or memory. TAIZU searches the web for all of them together at most `GUEST_WEB_TOTAL` (15) times a day.
- Each web search costs one Tavily credit; showing sources costs nothing. The same question is not searched twice within 30 minutes, and answers still come when searches run out.
- Greetings use a fast model, long chats are trimmed to about 8,000 tokens of history (about 2,500 in Fast), and slow or failing models rest longer each time (`api/app/lean.py`, `api/app/router/smart.py`).

# TAIZU

TAIZU by AIVIZOR: one assistant, the right AI model for every question.

TAIZU sends every request to the best available AI model through its Smart Router, and wraps it in a liquid-glass interface with Zu, an animated fennec fox who reacts to everything TAIZU does.

> Status: Phase 1 (Google sign-in and saved chats). Chat replies are samples until Phase 2 connects real models.

## Structure

```
taizu/
  web/          Website and chat app (Next.js, TypeScript, Tailwind)
    app/        Pages and global styles (liquid-glass design system)
    components/ TaizuApp, Logo, Zu, icons
    lib/        Preview data (replaced by the Smart Router in Phase 2)
  api/          Backend (Python, FastAPI)
    app/router/     Smart Router: categories, model lists, fallback
    app/providers/  One adapter per AI provider
    tests/
```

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
- **Backend (Render):** added in Phase 1, root directory `api`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

## Rules

- API keys and passwords never go in code, commits or chat. They are set only in the Vercel, Render or Supabase dashboards. See `.env.example` for the names.
- Every AI call goes through the backend, never from the browser.

## Smart Router and Safe mode (Phase 2)

- Models live in `api/app/models.json`. Add, remove or reorder models there; no code change is needed. After adding keys, run `python -m app.check_models` in `api/` to confirm every model id exists.
- **Best / Fast**: the router tries the top model for the category, then the next one if it is slow or fails. If a model stops mid-answer, the next one continues the same answer.
- **Safe mode**: only models marked `"privacy": "safe"` can ever answer, even as a fallback. A model is marked safe only when its provider's official terms say it does not keep user content or train on it (Cloudflare Workers AI, Groq). On OpenRouter, Safe mode requests also send `data_collection: deny` and `zdr: true`.
- The backend never logs chat text (`--no-access-log`, no body logging).
- Local test without keys: `TAIZU_FAKE_PROVIDERS=1 uvicorn app.main:app --port 8765`.

## Public pages, privacy and SEO

- Pages: `/about`, `/privacy`, `/terms`. When providers or stored data change, update `web/app/privacy/page.tsx` too.
- Vercel settings (optional): `NEXT_PUBLIC_SITE_URL` (after buying a domain) and `NEXT_PUBLIC_CONTACT_EMAIL` (shown on Privacy and Terms). With a new domain, also add it to `ALLOWED_ORIGINS` in Render and to the redirect URLs in Supabase.
- Account deletion and the profile lock-down need `supabase/migrations/0004_account_privacy.sql`.

## Encryption of saved chats

- The browser encrypts messages, titles, folder names and memories (AES-256-GCM, `web/lib/vault.ts`) before saving. Each user's key is derived by the backend from `ENCRYPTION_KEY` (`api/app/keys.py`, `GET /key`); each chat has its own key derived from that. Share links carry the one chat's key after `#`.
- **Never change or lose `ENCRYPTION_KEY`.** Saved chats can't be opened without it. Keep a copy in a password manager. Never put it in Supabase, Vercel, GitHub or a chat.
- Text saved before encryption is encrypted the next time its owner signs in.
- Needs `supabase/migrations/0005_encrypted_text.sql`. `/status` shows `"encryption": "on"` when the key is set.

## Visitors, sources and saving energy

- Visitors can send one message a day without signing in. Limits: `GUEST_PER_ADDRESS` (5) and `GUEST_DAILY_TOTAL` (300) in Render. No search, images, files or memory.
- Each web search costs one Tavily credit; showing sources costs nothing. TAIZU searches by itself for news, prices and facts (`needsFreshFacts` in `web/lib/sources.ts`), reuses the same search for 30 minutes, and still answers when searches run out.
- Greetings use a fast model, long chats are trimmed to about 8,000 tokens of history, and slow or failing models rest longer each time (`api/app/lean.py`, `api/app/router/smart.py`).

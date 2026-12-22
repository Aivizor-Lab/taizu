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

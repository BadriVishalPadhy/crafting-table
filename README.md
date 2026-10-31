# Crafting Table

Describe a frontend. Watch it build. Edit the code. Publish it.

A Lovable-style builder limited, on purpose, to frontend-only React + Tailwind apps. One streamed Claude Sonnet 5.5 call per request returns whole files; Sandpack bundles and previews them in the visitor's browser; nothing is deployed server-side.

## What it does

- Chat to build, then iterate. Follow-ups see the current files and change only what was asked.
- Live preview, file explorer and code editor (edits save automatically).
- Publish a snapshot to a public link at `/p/<slug>`.
- Download a runnable Vite project as a zip.
- GitHub sign-in. Free tier guarded by a site-wide daily generation cap and daily dollar budget, per-user and per-IP hourly caps, a daily project cap, a per-project lifetime budget, a per-project size cap, and a Turnstile check on project creation.

## Local dev

```bash
npm install
cp .env.example .env.local      # fill ANTHROPIC_API_KEY, SESSION_SECRET, GITHUB_CLIENT_ID/SECRET
npm run dev -- -p 3002
```

Without `DATABASE_URL` an in-memory store is used (resets on restart). Without `TURNSTILE_SECRET` the bot check is skipped in dev only.

GitHub OAuth app for local dev: https://github.com/settings/developers, callback `http://localhost:3002/api/auth/github/callback`.

## Deploy (free tiers)

1. **Neon** (free): create a project, copy the pooled connection string to `DATABASE_URL`.
2. **GitHub OAuth app** for production: callback `https://<your-render-host>/api/auth/github/callback`. Copy client id and secret.
3. **Cloudflare Turnstile** (free): create a widget for your Render hostname. Copy the site key to `TURNSTILE_SITE_KEY` and the secret to `TURNSTILE_SECRET`.
4. **Render** (free): New > Blueprint from this repo. `render.yaml` defines the service. Fill every `sync: false` variable in the dashboard, including `SITE_URL=https://<your-render-host>`. Every setting is read at runtime, so changing one only needs a restart, not a rebuild. The server refuses to boot in production if anything required is missing (see `instrumentation.ts`).
5. **Keep it awake**: Render free sleeps after 15 minutes idle. Add a free UptimeRobot (or cron-job.org) monitor hitting `https://<your-render-host>/api/health` every 5 minutes. Run only this one free service in the Render workspace; 750 free hours a month cover one always-on service.
6. **Anthropic Console**: set a monthly spend limit. It is the only control that works even if the app has a bug.

Optional later: a custom domain through Cloudflare (DNS + proxy); the CSP and cookie settings already assume HTTPS in production.

## Spend model

Sonnet 5.5 list price is $2 per million input tokens and $10 per million output. A first build of a multi-section page costs about 5 cents; a targeted edit 2 to 4 cents (the system prompt is cached, the current files are sent as input). A project is capped at 160k characters of code, so one generation can never cost more than about 25 cents even if someone pads the files on purpose.

Defaults: 400 generations and $15.00 a day site-wide (whichever comes first), 20 per user per hour, 30 per network per hour, 15 projects per user per day, $1.00 lifetime per project. All in `render.yaml`. Every counter is reserved atomically in Postgres before the model call, so parallel requests cannot slip under a cap; the reservation books the 25-cent worst case and is corrected to the real cost afterwards.

## Layout

```
app/
  page.tsx                      landing + sign-in + new project
  projects/page.tsx             your apps
  projects/[id]/page.tsx        the builder
  p/[slug]/page.tsx             a published app (full-screen Sandpack preview)
  privacy/, terms/              required for a public product with sign-in
  api/auth/github/*             OAuth start, callback, logout
  api/projects/*                create/list, read/update/delete, generate (SSE), publish
components/Builder.tsx          chat + preview + editor + publish + zip
components/SandpackApp.tsx      Sandpack provider (react-ts template, Tailwind Play CDN)
lib/generate.ts                 system prompt, <file> output format, parser, streamed call
lib/limits.ts                   every spend guard
lib/db.ts                       Neon or in-memory store
instrumentation.ts              boot-time config validation
```

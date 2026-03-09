# MediAnki

A full-stack React/Express web app for Internal Medicine residents. Three-tab toolkit: Flashcards, Clinical Note generator, and Protocols library. All data saved per user account.

## Architecture

- **Frontend**: React 18 + Vite (port 5000)
- **Backend**: Express.js + TypeScript via tsx (port 3001)
- **Database**: PostgreSQL (Replit built-in) via Drizzle ORM
- **Auth**: Replit Auth (OIDC) — supports Google, GitHub, Apple, email
- **AI**: Anthropic Claude API (claude-sonnet-4-20250514), called directly from browser
- **Styling**: Tailwind CSS v3

## Key Features

**Flashcards tab:**
- Paste clinical notes → Claude generates 6–12 Anki Cloze cards
- "Go Deeper" button generates 3 drill-down cards on current concept
- All sessions saved to database per user; resumable from "Saved Sessions" list
- Card addedToAnki status persisted to database

**Clinical Note tab:**
- Paste raw clinical info → Claude writes a full structured ward note
- Notes auto-saved per user; history viewable/restorable

**Protocols tab:**
- Static accordion library of disease protocols and order sets

## Environment Variables

| Secret | Description |
|--------|-------------|
| `ANTHROPIC_API_KEY` | Anthropic API key — bridged to `import.meta.env.VITE_ANTHROPIC_KEY` via vite.config.js |
| `DATABASE_URL` | PostgreSQL connection string (auto-set by Replit) |
| `SESSION_SECRET` | Express session secret (auto-set by Replit) |

## File Structure

```
src/
  App.jsx               — Main React component (all tabs + auth guard)
  LandingPage.jsx       — Login page (shown when unauthenticated)
  index.jsx             — React entry point with QueryClientProvider
  hooks/use-auth.js     — useAuth hook (wraps /api/auth/user)
  index.css             — Tailwind directives
server/
  index.ts              — Express entry point (port 3001)
  db.ts                 — Drizzle + pg pool
  routes.ts             — API routes: /api/decks, /api/notes
  replit_integrations/auth/  — Replit Auth OIDC module (do not modify)
shared/
  schema.ts             — Drizzle schema: users, sessions, flashcard_decks, flashcard_cards, clinical_notes
  models/auth.ts        — Auth table schemas (do not modify)
vite.config.js          — Proxies /api → localhost:3001; defines VITE_ANTHROPIC_KEY
drizzle.config.ts       — Drizzle kit config
tsconfig.server.json    — TypeScript config for server (path alias @shared)
```

## Running

`npm run dev` starts both servers concurrently via the "Start application" workflow:
- Express API server on port 3001
- Vite dev server on port 5000 (proxies /api to Express)

## Database

Tables: `users`, `sessions`, `flashcard_decks`, `flashcard_cards`, `clinical_notes`
Run `npm run db:push` to sync schema changes.

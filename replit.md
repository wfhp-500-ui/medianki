# MediAnki

A full-stack React/Express web app for Internal Medicine residents. Five-tab toolkit: Flashcards, Clinical Note, Protocols, Clinical Tools, and Rounding. All data saved per user account.

## Architecture

- **Frontend**: React 18 + Vite (port 5000)
- **Backend**: Express.js + TypeScript via tsx (port 3001)
- **Database**: PostgreSQL (Replit built-in) via Drizzle ORM
- **Auth**: Email + password (bcrypt, session-based via connect-pg-simple)
- **AI**: Anthropic Claude API (claude-sonnet-4-20250514), called directly from browser via `VITE_ANTHROPIC_KEY`
- **Styling**: Tailwind CSS v3
- **PWA**: manifest.json + service worker (public/sw.js), registered in src/index.jsx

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

**Clinical Tools tab:**
- DDx assistant: ranked differential diagnosis from symptom description
- Drug Interaction Checker: up to 6 drugs, grouped Major/Moderate/Minor severity
- Renal Dose Calculator: drug + eGFR slider → adjusted dose with monitoring notes

**Rounding tab:**
- Ward patient dashboard with add/edit/delete for each data section
- AI-powered text import (parses freehand notes into patient fields)
- Per-patient sections: HPI, labs, cultures, A/P problems, imaging, consults, ABx, meds, tasks
- Generates formatted ward note from patient data

## Auth System

- `POST /api/auth/register` — creates account with bcrypt-hashed password
- `POST /api/auth/login` — validates credentials, sets `req.session.userId`
- `POST /api/auth/logout` — destroys session
- `GET /api/auth/user` — returns current user (no password hash)
- `isAuthenticated` middleware checks `req.session.userId`
- Admin flag: `UPDATE users SET is_admin = true WHERE email = 'owner@email.com';`

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string (auto-set)
- `SESSION_SECRET` — session signing secret
- `VITE_ANTHROPIC_KEY` — Anthropic API key (used in browser)

## Key Files

- `server/index.ts` — Express app entry, analytics middleware
- `server/routes.ts` — All API routes (flashcards, notes, rounding, admin)
- `server/replit_integrations/auth/replitAuth.ts` — Auth setup + route registration
- `shared/models/auth.ts` — Users table schema (passwordHash nullable)
- `shared/schema.ts` — All other DB tables
- `src/App.jsx` — Main app shell, tab navigation
- `src/LandingPage.jsx` — Login/register page
- `src/hooks/use-auth.js` — Auth state + mutations
- `src/RoundingView.jsx` — Full ward rounding dashboard
- `src/ClinicalToolsView.jsx` — DDx, Drug Interactions, Renal Dose tools
- `src/AdminView.jsx` — Admin analytics (isAdmin users only)
- `public/manifest.json` — PWA manifest
- `public/sw.js` — Service worker (network-first caching)
- `public/logo.png` — App logo

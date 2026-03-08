# MediAnki

A React web app that turns clinical notes into high-yield Anki flashcards for Internal Medicine residents studying for USMLE Step 3 / ABIM boards.

## Architecture

- **Framework**: React 18 + Vite
- **Styling**: Tailwind CSS v3
- **AI**: Anthropic Claude API (claude-sonnet-4-20250514), called directly from the browser
- **Storage**: localStorage (session persistence)

## Key Features

- Paste clinical notes (Round Notes, ICU Transfer, Literature, Other)
- AI extracts teachable concepts and generates 6–12 Cloze deletion flashcards
- Each card has: Text (cloze), Extra (attending-level explanation), Tags (specialty)
- "Go Deeper" button generates 3 additional drill-down cards on the current concept
- Copy buttons for each field to paste directly into Anki's Add Card dialog
- Mark cards as added to Anki with visual progress tracking
- Keyboard navigation (← → arrow keys)
- Session auto-saved to localStorage; resume on reload
- Completion modal with summary

## Environment Variables

| Secret | Description |
|--------|-------------|
| `ANTHROPIC_API_KEY` | Anthropic API key — bridged to `import.meta.env.VITE_ANTHROPIC_KEY` via vite.config.js |

## File Structure

```
src/
  App.jsx       — Main component (all UI and logic)
  index.jsx     — React entry point
  index.css     — Tailwind directives
tailwind.config.js
postcss.config.js
vite.config.js  — Defines VITE_ANTHROPIC_KEY from ANTHROPIC_API_KEY
```

## Running

The app runs on port 5000 via `npm run dev`. Configured as the "Start application" workflow.

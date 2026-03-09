import type { Express } from "express";
import { isAuthenticated } from "./replit_integrations/auth";
import { db } from "./db";
import { flashcardDecks, flashcardCards, clinicalNotes } from "../shared/schema";
import { eq, and, desc } from "drizzle-orm";

export function registerRoutes(app: Express) {

  // ── FLASHCARD DECKS ────────────────────────────────────────────────────────

  // List all decks for the current user (with card counts)
  app.get("/api/decks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const decks = await db
        .select()
        .from(flashcardDecks)
        .where(eq(flashcardDecks.userId, userId))
        .orderBy(desc(flashcardDecks.createdAt));

      const decksWithCards = await Promise.all(
        decks.map(async (deck) => {
          const cards = await db
            .select()
            .from(flashcardCards)
            .where(eq(flashcardCards.deckId, deck.id))
            .orderBy(flashcardCards.sortOrder);
          return { ...deck, cards };
        })
      );

      res.json(decksWithCards);
    } catch (err) {
      console.error("GET /api/decks error:", err);
      res.status(500).json({ message: "Failed to fetch decks" });
    }
  });

  // Create a new deck with cards
  app.post("/api/decks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { name, noteType, cards } = req.body;

      const [deck] = await db
        .insert(flashcardDecks)
        .values({ userId, name: name || "Untitled Session", noteType: noteType || "rounds" })
        .returning();

      if (cards && cards.length > 0) {
        await db.insert(flashcardCards).values(
          cards.map((c: any, i: number) => ({
            deckId: deck.id,
            text: c.text,
            extra: c.extra || "",
            tags: Array.isArray(c.tags) ? c.tags : [],
            addedToAnki: !!c.addedToAnki,
            isDeep: !!c.isDeep,
            sortOrder: i,
          }))
        );
      }

      const savedCards = await db
        .select()
        .from(flashcardCards)
        .where(eq(flashcardCards.deckId, deck.id))
        .orderBy(flashcardCards.sortOrder);

      res.json({ ...deck, cards: savedCards });
    } catch (err) {
      console.error("POST /api/decks error:", err);
      res.status(500).json({ message: "Failed to create deck" });
    }
  });

  // Update a single card (addedToAnki, isDeep)
  app.put("/api/decks/:deckId/cards/:cardId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const deckId = parseInt(req.params.deckId);
      const cardId = parseInt(req.params.cardId);

      // Verify deck belongs to user
      const [deck] = await db
        .select()
        .from(flashcardDecks)
        .where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));

      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const { addedToAnki, isDeep } = req.body;
      const updates: any = {};
      if (addedToAnki !== undefined) updates.addedToAnki = addedToAnki;
      if (isDeep !== undefined) updates.isDeep = isDeep;

      const [card] = await db
        .update(flashcardCards)
        .set(updates)
        .where(and(eq(flashcardCards.id, cardId), eq(flashcardCards.deckId, deckId)))
        .returning();

      res.json(card);
    } catch (err) {
      console.error("PUT /api/decks/:id/cards/:id error:", err);
      res.status(500).json({ message: "Failed to update card" });
    }
  });

  // Add deep-dive cards to an existing deck
  app.post("/api/decks/:deckId/cards", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const deckId = parseInt(req.params.deckId);

      const [deck] = await db
        .select()
        .from(flashcardDecks)
        .where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));

      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const { cards, afterIndex } = req.body;
      const existingCards = await db
        .select()
        .from(flashcardCards)
        .where(eq(flashcardCards.deckId, deckId))
        .orderBy(flashcardCards.sortOrder);

      const baseOrder = afterIndex !== undefined ? afterIndex + 1 : existingCards.length;

      const inserted = await db
        .insert(flashcardCards)
        .values(
          cards.map((c: any, i: number) => ({
            deckId,
            text: c.text,
            extra: c.extra || "",
            tags: Array.isArray(c.tags) ? c.tags : [],
            addedToAnki: false,
            isDeep: true,
            sortOrder: baseOrder + i,
          }))
        )
        .returning();

      res.json(inserted);
    } catch (err) {
      console.error("POST /api/decks/:id/cards error:", err);
      res.status(500).json({ message: "Failed to add cards" });
    }
  });

  // Delete a deck
  app.delete("/api/decks/:deckId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const deckId = parseInt(req.params.deckId);

      const [deck] = await db
        .select()
        .from(flashcardDecks)
        .where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));

      if (!deck) return res.status(404).json({ message: "Deck not found" });

      await db.delete(flashcardCards).where(eq(flashcardCards.deckId, deckId));
      await db.delete(flashcardDecks).where(eq(flashcardDecks.id, deckId));

      res.json({ success: true });
    } catch (err) {
      console.error("DELETE /api/decks/:id error:", err);
      res.status(500).json({ message: "Failed to delete deck" });
    }
  });

  // ── CLINICAL NOTES ─────────────────────────────────────────────────────────

  // List last 20 notes for the user
  app.get("/api/notes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const notes = await db
        .select()
        .from(clinicalNotes)
        .where(eq(clinicalNotes.userId, userId))
        .orderBy(desc(clinicalNotes.createdAt))
        .limit(20);
      res.json(notes);
    } catch (err) {
      console.error("GET /api/notes error:", err);
      res.status(500).json({ message: "Failed to fetch notes" });
    }
  });

  // Save a new note
  app.post("/api/notes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { inputText, generatedNote } = req.body;

      const [note] = await db
        .insert(clinicalNotes)
        .values({ userId, inputText, generatedNote })
        .returning();

      // Keep only 20 most recent notes for this user
      const allNotes = await db
        .select({ id: clinicalNotes.id })
        .from(clinicalNotes)
        .where(eq(clinicalNotes.userId, userId))
        .orderBy(desc(clinicalNotes.createdAt));

      if (allNotes.length > 20) {
        const toDelete = allNotes.slice(20).map((n) => n.id);
        for (const id of toDelete) {
          await db.delete(clinicalNotes).where(eq(clinicalNotes.id, id));
        }
      }

      res.json(note);
    } catch (err) {
      console.error("POST /api/notes error:", err);
      res.status(500).json({ message: "Failed to save note" });
    }
  });

  // Delete a note
  app.delete("/api/notes/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const noteId = parseInt(req.params.id);

      const [note] = await db
        .select()
        .from(clinicalNotes)
        .where(and(eq(clinicalNotes.id, noteId), eq(clinicalNotes.userId, userId)));

      if (!note) return res.status(404).json({ message: "Note not found" });

      await db.delete(clinicalNotes).where(eq(clinicalNotes.id, noteId));
      res.json({ success: true });
    } catch (err) {
      console.error("DELETE /api/notes/:id error:", err);
      res.status(500).json({ message: "Failed to delete note" });
    }
  });
}

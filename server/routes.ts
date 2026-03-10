import type { Express } from "express";
import { isAuthenticated } from "./replit_integrations/auth";
import { db } from "./db";
import { flashcardDecks, flashcardCards, clinicalNotes, roundingPatients, analyticsEvents } from "../shared/schema";
import { users } from "../shared/models/auth";
import { eq, and, desc, sql, gte } from "drizzle-orm";

export function registerRoutes(app: Express) {

  // ── FLASHCARD DECKS ────────────────────────────────────────────────────────

  app.get("/api/decks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const decks = await db.select().from(flashcardDecks).where(eq(flashcardDecks.userId, userId)).orderBy(desc(flashcardDecks.createdAt));
      const decksWithCards = await Promise.all(
        decks.map(async (deck) => {
          const cards = await db.select().from(flashcardCards).where(eq(flashcardCards.deckId, deck.id)).orderBy(flashcardCards.sortOrder);
          return { ...deck, cards };
        })
      );
      res.json(decksWithCards);
    } catch (err) {
      console.error("GET /api/decks error:", err);
      res.status(500).json({ message: "Failed to fetch decks" });
    }
  });

  app.post("/api/decks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const { name, noteType, cards } = req.body;
      const [deck] = await db.insert(flashcardDecks).values({ userId, name: name || "Untitled Session", noteType: noteType || "rounds" }).returning();
      if (cards && cards.length > 0) {
        await db.insert(flashcardCards).values(
          cards.map((c: any, i: number) => ({ deckId: deck.id, text: c.text, extra: c.extra || "", tags: Array.isArray(c.tags) ? c.tags : [], addedToAnki: !!c.addedToAnki, isDeep: !!c.isDeep, sortOrder: i }))
        );
      }
      const savedCards = await db.select().from(flashcardCards).where(eq(flashcardCards.deckId, deck.id)).orderBy(flashcardCards.sortOrder);
      res.json({ ...deck, cards: savedCards });
    } catch (err) {
      console.error("POST /api/decks error:", err);
      res.status(500).json({ message: "Failed to create deck" });
    }
  });

  app.put("/api/decks/:deckId/cards/:cardId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const deckId = parseInt(req.params.deckId);
      const cardId = parseInt(req.params.cardId);
      const [deck] = await db.select().from(flashcardDecks).where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));
      if (!deck) return res.status(404).json({ message: "Deck not found" });
      const { addedToAnki, isDeep } = req.body;
      const updates: any = {};
      if (addedToAnki !== undefined) updates.addedToAnki = addedToAnki;
      if (isDeep !== undefined) updates.isDeep = isDeep;
      const [card] = await db.update(flashcardCards).set(updates).where(and(eq(flashcardCards.id, cardId), eq(flashcardCards.deckId, deckId))).returning();
      res.json(card);
    } catch (err) {
      console.error("PUT /api/decks/:id/cards/:id error:", err);
      res.status(500).json({ message: "Failed to update card" });
    }
  });

  app.post("/api/decks/:deckId/cards", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const deckId = parseInt(req.params.deckId);
      const [deck] = await db.select().from(flashcardDecks).where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));
      if (!deck) return res.status(404).json({ message: "Deck not found" });
      const { cards, afterIndex } = req.body;
      const existingCards = await db.select().from(flashcardCards).where(eq(flashcardCards.deckId, deckId)).orderBy(flashcardCards.sortOrder);
      const baseOrder = afterIndex !== undefined ? afterIndex + 1 : existingCards.length;
      const inserted = await db.insert(flashcardCards).values(
        cards.map((c: any, i: number) => ({ deckId, text: c.text, extra: c.extra || "", tags: Array.isArray(c.tags) ? c.tags : [], addedToAnki: false, isDeep: true, sortOrder: baseOrder + i }))
      ).returning();
      res.json(inserted);
    } catch (err) {
      console.error("POST /api/decks/:id/cards error:", err);
      res.status(500).json({ message: "Failed to add cards" });
    }
  });

  app.delete("/api/decks/:deckId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const deckId = parseInt(req.params.deckId);
      const [deck] = await db.select().from(flashcardDecks).where(and(eq(flashcardDecks.id, deckId), eq(flashcardDecks.userId, userId)));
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

  app.get("/api/notes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const notes = await db.select().from(clinicalNotes).where(eq(clinicalNotes.userId, userId)).orderBy(desc(clinicalNotes.createdAt)).limit(20);
      res.json(notes);
    } catch (err) {
      console.error("GET /api/notes error:", err);
      res.status(500).json({ message: "Failed to fetch notes" });
    }
  });

  app.post("/api/notes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const { inputText, generatedNote } = req.body;
      const [note] = await db.insert(clinicalNotes).values({ userId, inputText, generatedNote }).returning();
      const allNotes = await db.select({ id: clinicalNotes.id }).from(clinicalNotes).where(eq(clinicalNotes.userId, userId)).orderBy(desc(clinicalNotes.createdAt));
      if (allNotes.length > 20) {
        const toDelete = allNotes.slice(20).map((n) => n.id);
        for (const id of toDelete) await db.delete(clinicalNotes).where(eq(clinicalNotes.id, id));
      }
      res.json(note);
    } catch (err) {
      console.error("POST /api/notes error:", err);
      res.status(500).json({ message: "Failed to save note" });
    }
  });

  app.delete("/api/notes/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const noteId = parseInt(req.params.id);
      const [note] = await db.select().from(clinicalNotes).where(and(eq(clinicalNotes.id, noteId), eq(clinicalNotes.userId, userId)));
      if (!note) return res.status(404).json({ message: "Note not found" });
      await db.delete(clinicalNotes).where(eq(clinicalNotes.id, noteId));
      res.json({ success: true });
    } catch (err) {
      console.error("DELETE /api/notes/:id error:", err);
      res.status(500).json({ message: "Failed to delete note" });
    }
  });

  // ── ROUNDING PATIENTS ──────────────────────────────────────────────────────

  app.get("/api/patients", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const rows = await db.select().from(roundingPatients).where(eq(roundingPatients.userId, userId)).orderBy(roundingPatients.updatedAt);
      res.json(rows.map((r) => ({ ...r.patientData as object, _dbId: r.id })));
    } catch (err) {
      console.error("GET /api/patients error:", err);
      res.status(500).json({ message: "Failed to fetch patients" });
    }
  });

  app.post("/api/patients", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const { patientData } = req.body;
      const [row] = await db.insert(roundingPatients).values({ userId, patientData }).returning();
      res.json({ ...patientData, _dbId: row.id });
    } catch (err) {
      console.error("POST /api/patients error:", err);
      res.status(500).json({ message: "Failed to create patient" });
    }
  });

  app.put("/api/patients/:dbId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const dbId = parseInt(req.params.dbId);
      const { patientData } = req.body;
      const [existing] = await db.select().from(roundingPatients).where(and(eq(roundingPatients.id, dbId), eq(roundingPatients.userId, userId)));
      if (!existing) return res.status(404).json({ message: "Patient not found" });
      await db.update(roundingPatients).set({ patientData, updatedAt: new Date() }).where(eq(roundingPatients.id, dbId));
      res.json({ success: true });
    } catch (err) {
      console.error("PUT /api/patients/:id error:", err);
      res.status(500).json({ message: "Failed to update patient" });
    }
  });

  app.delete("/api/patients/:dbId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const dbId = parseInt(req.params.dbId);
      const [existing] = await db.select().from(roundingPatients).where(and(eq(roundingPatients.id, dbId), eq(roundingPatients.userId, userId)));
      if (!existing) return res.status(404).json({ message: "Patient not found" });
      await db.delete(roundingPatients).where(eq(roundingPatients.id, dbId));
      res.json({ success: true });
    } catch (err) {
      console.error("DELETE /api/patients/:id error:", err);
      res.status(500).json({ message: "Failed to delete patient" });
    }
  });

  // ── ANALYTICS ──────────────────────────────────────────────────────────────

  app.post("/api/analytics/event", async (req: any, res) => {
    try {
      const { eventType } = req.body;
      const userId = (req as any).session?.userId || null;
      const sessionId = req.sessionID || null;
      if (!eventType) return res.status(400).json({ message: "eventType required" });
      await db.insert(analyticsEvents).values({ eventType, userId, sessionId });
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ message: "Failed to track event" });
    }
  });

  // ── ADMIN ──────────────────────────────────────────────────────────────────

  app.get("/api/admin/analytics", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.session as any).userId;
      const [me] = await db.select().from(users).where(eq(users.id, userId));
      if (!me?.isAdmin) return res.status(403).json({ message: "Access denied" });

      const [{ count: totalUsers }] = await db.select({ count: sql<number>`count(*)` }).from(users);
      const [{ count: totalPageviews }] = await db.select({ count: sql<number>`count(*)` }).from(analyticsEvents).where(eq(analyticsEvents.eventType, "pageview"));
      const [{ count: totalSignins }] = await db.select({ count: sql<number>`count(*)` }).from(analyticsEvents).where(eq(analyticsEvents.eventType, "signin"));

      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const recentRaw = await db
        .select({ day: sql<string>`DATE(created_at)`, count: sql<number>`count(*)` })
        .from(analyticsEvents)
        .where(and(eq(analyticsEvents.eventType, "signin"), gte(analyticsEvents.createdAt, thirtyDaysAgo)))
        .groupBy(sql`DATE(created_at)`)
        .orderBy(sql`DATE(created_at)`);

      const userList = await db
        .select({ id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName, createdAt: users.createdAt })
        .from(users)
        .orderBy(desc(users.createdAt));

      const lastSignins = await db
        .select({ userId: analyticsEvents.userId, lastSeen: sql<string>`MAX(created_at)` })
        .from(analyticsEvents)
        .where(eq(analyticsEvents.eventType, "signin"))
        .groupBy(analyticsEvents.userId);

      const lastSeenMap: Record<string, string> = {};
      lastSignins.forEach((r) => { if (r.userId) lastSeenMap[r.userId] = r.lastSeen; });

      res.json({
        totalUsers: Number(totalUsers),
        totalPageviews: Number(totalPageviews),
        totalSignins: Number(totalSignins),
        recentSignins: recentRaw.map((r) => ({ day: r.day, count: Number(r.count) })),
        userList: userList.map((u) => ({ ...u, lastSeen: lastSeenMap[u.id] || null })),
      });
    } catch (err) {
      console.error("GET /api/admin/analytics error:", err);
      res.status(500).json({ message: "Failed to fetch analytics" });
    }
  });
}

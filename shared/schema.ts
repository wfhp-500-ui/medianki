export * from "./models/auth";

import { pgTable, serial, varchar, text, boolean, timestamp, jsonb, integer } from "drizzle-orm/pg-core";

export const flashcardDecks = pgTable("flashcard_decks", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  noteType: varchar("note_type", { length: 50 }).notNull().default("rounds"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const flashcardCards = pgTable("flashcard_cards", {
  id: serial("id").primaryKey(),
  deckId: integer("deck_id").notNull(),
  text: text("text").notNull(),
  extra: text("extra").notNull().default(""),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  addedToAnki: boolean("added_to_anki").notNull().default(false),
  isDeep: boolean("is_deep").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const clinicalNotes = pgTable("clinical_notes", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  inputText: text("input_text").notNull(),
  generatedNote: text("generated_note").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const roundingPatients = pgTable("rounding_patients", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  patientData: jsonb("patient_data").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const analyticsEvents = pgTable("analytics_events", {
  id: serial("id").primaryKey(),
  eventType: varchar("event_type", { length: 50 }).notNull(),
  userId: varchar("user_id"),
  sessionId: varchar("session_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type FlashcardDeck = typeof flashcardDecks.$inferSelect;
export type InsertFlashcardDeck = typeof flashcardDecks.$inferInsert;
export type FlashcardCard = typeof flashcardCards.$inferSelect;
export type InsertFlashcardCard = typeof flashcardCards.$inferInsert;
export type ClinicalNote = typeof clinicalNotes.$inferSelect;
export type InsertClinicalNote = typeof clinicalNotes.$inferInsert;
export type RoundingPatient = typeof roundingPatients.$inferSelect;
export type InsertRoundingPatient = typeof roundingPatients.$inferInsert;
export type AnalyticsEvent = typeof analyticsEvents.$inferSelect;

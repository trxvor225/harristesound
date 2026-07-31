import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// Define the 'users' table (required for Firebase Auth)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(), // Firebase Auth UID
  email: text("email").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Define the 'cantiques' table
export const cantiques = pgTable("cantiques", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  chorale: text("chorale").notNull(),
  album: text("album").default(""),
  duration: text("duration").default("3:15"),
  audioUrl: text("audio_url"),
  category: text("category").default("Louange"),
  image: text("image"),
  year: integer("year").default(2026),
  lyrics: text("lyrics"),
  meaning: text("meaning"),
  language: text("language").default("Adjoukrou"),
  cliquettes: integer("cliquettes").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// Define the 'chorale_profiles' table
export const choraleProfiles = pgTable("chorale_profiles", {
  name: text("name").primaryKey(),
  paroisse: text("paroisse").default(""),
  region: text("region").default(""),
  departement: text("departement").default(""),
  ville: text("ville").default(""),
  president: text("president").default(""),
  maitreChoeur: text("maitre_choeur").default(""),
  telephone: text("telephone").default(""),
  email: text("email").default(""),
  description: text("description"),
  creationYear: integer("creation_year").default(2026),
  membersCount: integer("members_count").default(30),
  bio: text("bio"),
  logo: text("logo"),
  validated: integer("validated").default(0),
  paid: integer("paid").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

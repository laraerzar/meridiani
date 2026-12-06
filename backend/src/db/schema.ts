import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 255 }).notNull(),
    username: varchar("username", { length: 50 }).notNull(),
    // Nikoli gesla, samo hash (bcrypt ali argon2), ki ga naredi API ob registraciji
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  // Unikatnost ne loči velikih in malih črk, da Luka@... in luka@... nista dva računa
  (t) => [
    uniqueIndex("users_email_lower_idx").on(sql`lower(${t.email})`),
    uniqueIndex("users_username_lower_idx").on(sql`lower(${t.username})`),
  ],
);

export const questionCategory = pgEnum("question_category", [
  "capitals",
  "countries",
  "cities",
  "landforms",
  "seas",
  "islands",
  "lakes",
  "rivers",
  "basins",
  "guess_country",
]);

export const questions = pgTable("questions", {
  // Brez samodejnega štetja, ker seed določi stalne številke vprašanj
  id: integer("id").primaryKey(),
  category: questionCategory("category").notNull(),
  prompt: text("prompt").notNull(),
  hint: text("hint").notNull(),
  fact: text("fact").notNull(),
  // Besedilni odgovor, samo pri vprašanjih iz kategorije guess_country
  answer: text("answer"),
  // Pravilni odgovor, ki ga API razkrije šele po oddanem odgovoru
  lng: doublePrecision("lng").notNull(),
  lat: doublePrecision("lat").notNull(),
  // Ime v europe.geo.json, nastavljeno samo, ko je odgovor država
  country: text("country"),
  difficulty: integer("difficulty").notNull().default(1),
});

export const mapGames = pgTable(
  "map_games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // ključ načina igre, enako kot game_results.mode
    mode: text("mode").notNull(),
    // 1 = lahka, 2 = srednja, 3 = težka
    level: integer("level").notNull().default(1),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [check("map_games_level_chk", sql`${t.level} between 1 and 3`)],
);

export const mapGameRounds = pgTable(
  "map_game_rounds",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => mapGames.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    questionId: integer("question_id").notNull(),

    shownAt: timestamp("shown_at", { withTimezone: true }),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answerLng: doublePrecision("answer_lng"),
    answerLat: doublePrecision("answer_lat"),
    answerTimeMs: integer("answer_time_ms"),
    isCorrect: boolean("is_correct"),
    distanceKm: doublePrecision("distance_km"),
    basePoints: integer("base_points"),
    points: integer("points"),
    hintUsed: boolean("hint_used").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.position] })],
);

export const guessCountries = pgTable("guess_countries", {
  // Brez samodejnega štetja, ker seed določi stalne številke držav
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  // Imena v europe.geo.json, nekatere države so tam razdeljene na več delov
  mapCountries: text("map_countries").array().notNull(),
  // Druga sprejeta imena poleg name
  aliases: text("aliases")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
});

export const countryGuessGames = pgTable("country_guess_games", {
  id: uuid("id").primaryKey().defaultRandom(),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // Nastavljen, dokler je igra začasno ustavljena
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  // Skupen čas prejšnjih pavz, ki se ne šteje v čas igre
  pausedMs: integer("paused_ms").notNull().default(0),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const countryGuessRoundStatus = pgEnum("country_guess_round_status", [
  "pending",
  "correct",
  "skipped",
]);

export const countryGuessRounds = pgTable(
  "country_guess_rounds",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => countryGuessGames.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    countryId: integer("country_id")
      .notNull()
      .references(() => guessCountries.id, { onDelete: "cascade" }),
    status: countryGuessRoundStatus("status").notNull().default("pending"),
    // Pravilen ali zadnji napačen odgovor igralca
    lastAnswer: text("last_answer"),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.position] })],
);

//
export const gameResults = pgTable(
  "game_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // ključ načina igre ("cities", "countries", "guess_country"), pozneje bodo še novi načini
    // trenutno je text in ne enum, da nov način ne zahteva nove migracije
    mode: text("mode").notNull(),

    // težavnost 1-3, privzeto je 1, dokler se stopnje ne uvedejo
    level: integer("level").notNull().default(1),
    points: integer("points").notNull(),
    correctAnswers: integer("correct_answers").notNull(),
    totalQuestions: integer("total_questions").notNull(),

    // čas igre je v ms, nastavljen samo pri igrah, ki ga merijo
    durationMs: integer("duration_ms"),
    playedAt: timestamp("played_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("game_results_user_played_idx").on(t.userId, t.playedAt),
    index("game_results_user_mode_idx").on(t.userId, t.mode),
    index("game_results_leaderboard_idx").on(t.mode, t.level, t.points),
    check("game_results_level_chk", sql`${t.level} between 1 and 3`),
  ],
);

// odgovori v posamezni igri, iz katerih se izračuna statistika po kategorijah in teme za ponovitev
export const gameResultAnswers = pgTable(
  "game_result_answers",
  {
    resultId: uuid("result_id")
      .notNull()
      .references(() => gameResults.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),

    // brez tujega ključa: pri "guess_country" je to id iz guess_countries, drugje iz questions, seed vprašanja občasno izbriše in znova vnese
    questionId: integer("question_id").notNull(),
    category: questionCategory("category").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    points: integer("points").notNull().default(0),
    distanceKm: doublePrecision("distance_km"),
    answerTimeMs: integer("answer_time_ms"),
    basePoints: integer("base_points").notNull().default(0),

    // za namige
    hintUsed: boolean("hint_used").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.resultId, t.position] }),
    index("game_result_answers_category_idx").on(t.category),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type NewGuessCountry = typeof guessCountries.$inferInsert;
export type GameResult = typeof gameResults.$inferSelect;
export type NewGameResult = typeof gameResults.$inferInsert;
export type NewGameResultAnswer = typeof gameResultAnswers.$inferInsert;
export type MapGame = typeof mapGames.$inferSelect;
export type NewMapGame = typeof mapGames.$inferInsert;
export type MapGameRound = typeof mapGameRounds.$inferSelect;

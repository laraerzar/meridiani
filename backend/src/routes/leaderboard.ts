import { Router } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { gameResults, users } from "../db/schema.js";
import { MAX_LEVEL, MIN_LEVEL, isLevel } from "../scoring.js";
import { gameModeCategories, isGameMode } from "./questions.js";

const LEADERBOARD_SIZE = 20;

export const leaderboardRouter = Router();

// javna pot: najboljši rezultat vsakega igralca za način in težavnost
leaderboardRouter.get("/", async (req, res) => {
  const { mode } = req.query;
  const level = Number(req.query.level ?? MIN_LEVEL);

  if (!isGameMode(mode)) {
    res.status(400).json({
      error: `mode mora biti eden od: ${Object.keys(gameModeCategories).join(", ")}`,
    });
    return;
  }
  if (!isLevel(level)) {
    res.status(400).json({
      error: `level mora biti celo število od ${MIN_LEVEL} do ${MAX_LEVEL}`,
    });
    return;
  }

  const best = db
    .select({
      userId: gameResults.userId,
      score: sql<number>`max(${gameResults.points})`
        .mapWith(Number)
        .as("score"),
    })
    .from(gameResults)
    .where(and(eq(gameResults.mode, mode), eq(gameResults.level, level)))
    .groupBy(gameResults.userId)
    .as("best");

  const rows = await db
    .select({ name: users.username, score: best.score })
    .from(best)
    .innerJoin(users, eq(users.id, best.userId))
    .orderBy(desc(best.score), asc(users.username))
    .limit(LEADERBOARD_SIZE);

  res.json(
    rows.map((row, index) => ({
      rank: index + 1,
      name: row.name,
      score: row.score,
    })),
  );
});

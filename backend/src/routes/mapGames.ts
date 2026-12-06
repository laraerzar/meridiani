import { Router } from "express";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { mapGameRounds, mapGames, questions } from "../db/schema.js";
import { featureGeometry } from "../featureShapes.js";
import { locationNames } from "../locationNames.js";
import {
  BONUS_WINDOW_MS,
  MIN_LEVEL,
  MAX_LEVEL,
  applyLevelRules,
  isLevel,
  scoreQuestion,
} from "../scoring.js";
import {
  QUESTIONS_PER_GAME,
  gameModeCategories,
  isGameMode,
  isLngLat,
} from "./questions.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const httpError = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

export const mapGamesRouter = Router();

// začne igro: strežnik izbere vprašanja in požene uro za prvo vprašanje
mapGamesRouter.post("/", async (req, res) => {
  const { mode, level = MIN_LEVEL } = (req.body ?? {}) as Record<
    string,
    unknown
  >;

  if (!isGameMode(mode)) {
    res
      .status(400)
      .json({
        error: `mode mora biti eden od: ${Object.keys(gameModeCategories).join(", ")}`,
      });
    return;
  }
  if (!isLevel(level)) {
    res
      .status(400)
      .json({
        error: `level mora biti celo število od ${MIN_LEVEL} do ${MAX_LEVEL}`,
      });
    return;
  }

  const rows = await db
    .select({
      id: questions.id,
      prompt: questions.prompt,
      hint: questions.hint,
      fact: questions.fact,
    })
    .from(questions)
    .where(eq(questions.category, gameModeCategories[mode]))
    .orderBy(sql`abs(${questions.difficulty} - ${level}) asc, random()`)
    .limit(QUESTIONS_PER_GAME);

  if (rows.length === 0) {
    res.status(404).json({ error: "Za ta način ni vprašanj" });
    return;
  }

  const now = new Date();
  const game = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(mapGames)
      .values({ mode, level })
      .returning();
    await tx.insert(mapGameRounds).values(
      rows.map((row, position) => ({
        gameId: created.id,
        position,
        questionId: row.id,
        shownAt: position === 0 ? now : null,
      })),
    );
    return created;
  });

  res.status(201).json({
    id: game.id,
    mode,
    level,
    timeLimitMs: BONUS_WINDOW_MS,
    questions: rows.map((row) =>
      locationNames[row.id]
        ? { ...row, locationName: locationNames[row.id] }
        : row,
    ),
  });
});

// odda odgovor: čas izmeri strežnik, nikoli odjemalec
mapGamesRouter.post("/:gameId/answer", async (req, res) => {
  const { gameId } = req.params;  const { questionId, answer, hintUsed } = (req.body ?? {}) as Record<string, unknown>;


  if (!UUID_PATTERN.test(gameId)) {
    res.status(400).json({ error: "Neveljaven gameId" });
    return;
  }
  if (!Number.isInteger(questionId) || !isLngLat(answer)) {
    res
      .status(400)
      .json({
        error: "Telo zahteve mora vsebovati questionId in answer z lng in lat",
      });
    return;
  }

  const now = new Date();

  const result = await db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(mapGames)
      .where(eq(mapGames.id, gameId));
    if (!game) throw httpError(404, `Igra ${gameId} ne obstaja`);
    if (game.finishedAt) throw httpError(409, "Igra je že končana");

    const [round] = await tx
      .select()
      .from(mapGameRounds)
      .where(
        and(
          eq(mapGameRounds.gameId, gameId),
          eq(mapGameRounds.questionId, questionId as number),
        ),
      );

    if (!round) throw httpError(400, "Vprašanje ne spada v to igro");
    if (round.answeredAt)
      throw httpError(409, "Na to vprašanje je že odgovorjeno");
    if (!round.shownAt) throw httpError(409, "Vprašanje še ni na vrsti");

    const [question] = await tx
      .select({
        id: questions.id,
        lng: questions.lng,
        lat: questions.lat,
        country: questions.country,
      })
      .from(questions)
      .where(eq(questions.id, round.questionId));
    if (!question)
      throw httpError(404, `Vprašanje ${round.questionId} ne obstaja več`);

    const { correctAnswer, shape, ...score } = scoreQuestion(question, answer);
    const answerTimeMs = now.getTime() - round.shownAt.getTime();
       const { points: levelPoints, isFast } = applyLevelRules(
      score.points,
      game.level,
      answerTimeMs,
    );
    // namig,igralec dobi 20% manj točk
    const points =
      hintUsed === true ? Math.round(levelPoints * 0.8) : levelPoints;

    // zahtevek: če sta se hkrati zgodila dva klica, uspe samo prvi
    const claimed = await tx
      .update(mapGameRounds)
      .set({
        answeredAt: now,
        answerLng: answer.lng,
        answerLat: answer.lat,
        answerTimeMs,
        isCorrect: score.correctness === "yes",
        distanceKm: score.distanceKm,
        basePoints: score.points,
        points,
        hintUsed: hintUsed === true,
      })
      .where(
        and(
          eq(mapGameRounds.gameId, gameId),
          eq(mapGameRounds.position, round.position),
          isNull(mapGameRounds.answeredAt),
        ),
      )
      .returning({ position: mapGameRounds.position });
    if (claimed.length === 0)
      throw httpError(409, "To vprašanje je že odgovorjeno");

    // naslednje vprašanje postane aktivno, njegova ura se začne zdaj
    const next = await tx
      .update(mapGameRounds)
      .set({ shownAt: now })
      .where(
        and(
          eq(mapGameRounds.gameId, gameId),
          eq(mapGameRounds.position, round.position + 1),
        ),
      )
      .returning({ position: mapGameRounds.position });

    const finished = next.length === 0;
    if (finished)
      await tx
        .update(mapGames)
        .set({ finishedAt: now })
        .where(eq(mapGames.id, gameId));

    return {
      correctAnswer,
      ...(shape ? { correctShape: featureGeometry(shape) } : {}),
      distanceKm: score.distanceKm,
      correctness: score.correctness,
      basePoints: score.points,
      points,
      bonusPoints: Math.max(0, points - score.points),
      answerTimeMs,
      withinTimeLimit: isFast,
      finished,
    };
  });

  res.json(result);
});

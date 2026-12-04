import { Router } from "express";
import { db } from "../db/index.js";
import { requireAuth } from "../auth.js";
import { scoreAnswer, scoreCountryAnswer, PARTIAL_DISTANCE_KM } from "../scoring.js";
import { and, asc, count, desc, eq, inArray, sql, max, getTableColumns,  } from "drizzle-orm";
import { QUESTIONS_PER_GAME, gameModeCategories, isGameMode, isLngLat } from "./questions.js";

import {
    countryGuessGames,
    countryGuessRounds,
    gameResultAnswers,
    gameResults,
    questions,
    guessCountries,
    type NewGameResultAnswer,
} from "../db/schema.js";

const COUNTRY_GUESS_MODE = "guess_country";
const POINTS_PER_COUNTRY_HIT = 1; // enako kot na frontendu, 1 točka za vsako uganjeno državo
const MIN_LEVEL = 1;
const MAX_LEVEL = 3;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
const DEFAULT_HISTORY_LIMIT = 20;
const MAX_HISTORY_LIMIT = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// teme za ponovitev: kategorija je šibka, če ima vsaj toliko odgovorov in manjšo uspešnost (v %)
const REVIEW_MIN_CATEGORY_ANSWERS = 5;
const REVIEW_WEAK_ACCURACY = 70;
const REVIEW_QUESTION_LIMIT = 5;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ResultAnswer = Omit<NewGameResultAnswer, "resultId" | "position">; // odgovor brez resultId, ki ga dobim komaj po vstavljanju igre

interface ScoredGame {
    id?: string;
    points: number;
    correctAnswers: number;
    totalQuestions: number;
    durationMs: number | null;
    answers: ResultAnswer[];
}

// delno pravilen odgovor: ni pravilen, a je od cilja oddaljen največ PARTIAL_DISTANCE_KM
const isPartialAnswer = sql`(not ${gameResultAnswers.isCorrect} and ${gameResultAnswers.distanceKm} <= ${PARTIAL_DISTANCE_KM})`;

// število delno pravilnih odgovorov posamezne igre, prešteto iz shranjenih odgovorov
const partialAnswersOfResult = sql<number>`(
    select count(*) from ${gameResultAnswers}
    where ${gameResultAnswers.resultId} = ${gameResults.id} and ${isPartialAnswer}
)`.mapWith(Number);

const resultColumns = { ...getTableColumns(gameResults), partialAnswers: partialAnswersOfResult };

const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

const isLevel = (value: unknown): value is number =>
    Number.isInteger(value) && (value as number) >= MIN_LEVEL && (value as number) <= MAX_LEVEL;

const isDuration = (value: unknown): value is number =>
    Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_DURATION_MS;

// igra na zemljevidu, odjemalec pošlje samo klike, točke izračuna strežnik, da jih ni mogoče ponarediti
const scoreMapGame = async (
    tx: Transaction,
    mode: keyof typeof gameModeCategories,
    answers: unknown,
    durationMs: unknown,
): Promise<ScoredGame> => {
    if (!Array.isArray(answers) || answers.length === 0 || answers.length > QUESTIONS_PER_GAME)
        throw httpError(400, `answers mora biti seznam z 1 do ${QUESTIONS_PER_GAME} odgovori`);
    
    for (const item of answers) {
        const { questionId, answer } = (item ?? {}) as Record<string, unknown>;

        if (!Number.isInteger(questionId) || !isLngLat(answer))
            throw httpError(400, "Vsak odgovor mora vsebovati questionId in answer z lng in lat");
    }
    const ids = answers.map(({ questionId }) => questionId as number);

    if (new Set(ids).size !== ids.length)
        throw httpError(400, "Isto vprašanje je v igri lahko samo enkrat");
    
    if (durationMs !== undefined && !isDuration(durationMs))
        throw httpError(400, "durationMs mora biti nenegativno celo število milisekund");

    const category = gameModeCategories[mode];
    const rows = await tx
        .select({ id: questions.id, category: questions.category, lng: questions.lng, lat: questions.lat, country: questions.country })
        .from(questions)
        .where(inArray(questions.id, ids));

    const questionsById = new Map(rows.map((row) => [row.id, row]));

    const scored = answers.map(({ questionId, answer }): ResultAnswer => {
        const question = questionsById.get(questionId);

        if (!question || question.category !== category)
            throw httpError(400, `Vprašanje ${questionId} ne spada v način ${mode}`);
        
        const { country, lng, lat } = question;

        const score = country
            ? scoreCountryAnswer(answer, { lng, lat }, country)
            : scoreAnswer(answer, { lng, lat });

        return {
            questionId,
            category,
            isCorrect: score.correctness === "yes",
            points: score.points,
            distanceKm: score.distanceKm,
        };
    });

    return {
        points: scored.reduce((sum, answer) => sum + (answer.points ?? 0), 0),
        correctAnswers: scored.filter(({ isCorrect }) => isCorrect).length,
        totalQuestions: scored.length,
        durationMs: (durationMs as number | undefined) ?? null,
        answers: scored,
    };
};

// ugotovi državo: stanje igre je že na strežniku, zato odjemalec pošlje samo gameId
const scoreCountryGuessGame = async (tx: Transaction, gameId: unknown): Promise<ScoredGame> => {
    if (typeof gameId !== "string" || !UUID_PATTERN.test(gameId))
        throw httpError(400, "Za način guess_country telo zahteve mora vsebovati gameId");
    
    const [game] = await tx.select().from(countryGuessGames).where(eq(countryGuessGames.id, gameId));
    
    if (!game)
        throw httpError(404, `Igra ${gameId} ne obstaja`);
    
    if (!game.finishedAt)
        throw httpError(409, "Igra še ni končana. Najprej pokliči /api/country-guess/games/:gameId/finish.");

    const rounds = await tx
        .select({ countryId: countryGuessRounds.countryId, status: countryGuessRounds.status })
        .from(countryGuessRounds)
        .where(eq(countryGuessRounds.gameId, gameId))
        .orderBy(asc(countryGuessRounds.position));

    // neodigrane države se ne štejejo v statistiko po kategorijah, v totalQuestions pa se
    const answers = rounds
        .filter(({ status }) => status !== "pending")
        .map(({ countryId, status }): ResultAnswer => ({
            questionId: countryId,
            category: "guess_country",
            isCorrect: status === "correct",
            points: status === "correct" ? POINTS_PER_COUNTRY_HIT : 0,
        }));

    const hits = answers.filter(({ isCorrect }) => isCorrect).length;

    return {
        // rezultat dobi isti id kot igra, zato iste igre ni mogoče shraniti dvakrat
        id: gameId,
        points: hits * POINTS_PER_COUNTRY_HIT,
        correctAnswers: hits,
        totalQuestions: rounds.length,
        durationMs: game.finishedAt.getTime() - game.startedAt.getTime() - game.pausedMs,
        answers,
    };
};

export const resultsRouter = Router();

// vse poti za rezultate so samo za prijavljene
resultsRouter.use(requireAuth);

// shrani rezultat končane igre
resultsRouter.post("/", async (req, res) => {
    const userId = res.locals.userId as string;
    const { mode, level = MIN_LEVEL, answers, durationMs, gameId } = (req.body ?? {}) as Record<string, unknown>;

    if (mode !== COUNTRY_GUESS_MODE && !isGameMode(mode)) {
        res.status(400).json({
            error: `Parameter mode mora biti eden od: ${[...Object.keys(gameModeCategories), COUNTRY_GUESS_MODE].join(", ")}`,
        });
        return;
    }
    if (!isLevel(level)) {
        res.status(400).json({ error: `level mora biti celo število od ${MIN_LEVEL} do ${MAX_LEVEL}` });
        return;
    }
    const saved = await db.transaction(async (tx) => {
        const game =
            mode === COUNTRY_GUESS_MODE
                ? await scoreCountryGuessGame(tx, gameId)
                : await scoreMapGame(tx, mode, answers, durationMs);

        const [result] = await tx
            .insert(gameResults)
            .values({
                ...(game.id ? { id: game.id } : {}),
                userId,
                mode,
                level,
                points: game.points,
                correctAnswers: game.correctAnswers,
                totalQuestions: game.totalQuestions,
                durationMs: game.durationMs,
        })
            .onConflictDoNothing()
            .returning();

        if (!result)
            throw httpError(409, "Rezultat te igre je že shranjen");

        if (game.answers.length > 0) {
            await tx
                .insert(gameResultAnswers)
                .values(game.answers.map((answer, position) => ({ ...answer, resultId: result.id, position })));
        }
        const partialAnswers = game.answers.filter(
            ({ isCorrect, distanceKm }) => !isCorrect && distanceKm != null && distanceKm <= PARTIAL_DISTANCE_KM,
        ).length;
        return { ...result, partialAnswers, answers: game.answers };
    });

    res.status(201).json(saved);
});

// zgodovina iger, najnovejše najprej
resultsRouter.get("/", async (req, res) => {
    const userId = res.locals.userId as string;
    const { mode, limit = String(DEFAULT_HISTORY_LIMIT) } = req.query;

    if (mode !== undefined && (typeof mode !== "string" || !mode.trim())) {
        res.status(400).json({ error: "Parameter mode mora biti neprazen niz" });
        return;
    }
    const limitNumber = Number(limit);

    if (!Number.isInteger(limitNumber) || limitNumber < 1 || limitNumber > MAX_HISTORY_LIMIT) {
        res.status(400).json({ error: `Parameter limit mora biti celo število od 1 do ${MAX_HISTORY_LIMIT}` });
        return;
    }
    const rows = await db
        .select(resultColumns)
        .from(gameResults)
        .where(and(eq(gameResults.userId, userId), mode ? eq(gameResults.mode, mode) : undefined))
        .orderBy(desc(gameResults.playedAt))
        .limit(limitNumber);

    res.json(rows);
});

// najboljši rezultat za vsak način in raven, ki ga je uporabnik igral
resultsRouter.get("/best", async (_req, res) => {
    const userId = res.locals.userId as string;

    // najprej največ točk, nato največ pravilnih, nato najkrajši čas
    const best = await db
        .selectDistinctOn([gameResults.mode, gameResults.level], resultColumns)
        .from(gameResults)
        .where(eq(gameResults.userId, userId))
        .orderBy(
            gameResults.mode,
            gameResults.level,
            desc(gameResults.points),
            desc(gameResults.correctAnswers),
            asc(gameResults.durationMs),
        );

    const played = await db
        .select({ mode: gameResults.mode, level: gameResults.level, gamesPlayed: count() })
        .from(gameResults)
        .where(eq(gameResults.userId, userId))
        .groupBy(gameResults.mode, gameResults.level);
    
    const playedCount = new Map(played.map((row) => [`${row.mode}:${row.level}`, row.gamesPlayed]));

    res.json(best.map((result) => ({ ...result, gamesPlayed: playedCount.get(`${result.mode}:${result.level}`) ?? 0 })));
});

// uspešnost po kategorijah vprašanj čez vse igre uporabnika
resultsRouter.get("/stats", async (_req, res) => {
    const userId = res.locals.userId as string;

    const rows = await db
        .select({
            category: gameResultAnswers.category,
            answered: count(),
            correct: sql<number>`count(*) filter (where ${gameResultAnswers.isCorrect})`.mapWith(Number),
            partial: sql<number>`count(*) filter (where ${isPartialAnswer})`.mapWith(Number),
            averagePoints: sql<number>`round(avg(${gameResultAnswers.points}))`.mapWith(Number),
            averageDistanceKm: sql<number | null>`round(avg(${gameResultAnswers.distanceKm})::numeric, 1)`.mapWith(
                (value) => (value === null ? null : Number(value)),
            ),
            hintsUsed: sql<number>`count(*) filter (where ${gameResultAnswers.hintUsed})`.mapWith(Number),
        })
            .from(gameResultAnswers)
            .innerJoin(gameResults, eq(gameResultAnswers.resultId, gameResults.id))
            .where(eq(gameResults.userId, userId))
            .groupBy(gameResultAnswers.category)
            .orderBy(gameResultAnswers.category);

    res.json(rows.map((row) => ({ ...row, accuracy: Math.round((row.correct / row.answered) * 100) })));
});

// teme za ponovitev: šibke kategorije in vprašanja, na katera je uporabnik nazadnje odgovoril napačno
resultsRouter.get("/review", async (_req, res) => {
    const userId = res.locals.userId as string;

    const correct = sql<number>`count(*) filter (where ${gameResultAnswers.isCorrect})`.mapWith(Number);
    const accuracy = sql`count(*) filter (where ${gameResultAnswers.isCorrect})::float / count(*)`;
    const ofUser = eq(gameResults.userId, userId);

    const categoryRows = await db
        .select({ category: gameResultAnswers.category, answered: count(), correct })
        .from(gameResultAnswers)
        .innerJoin(gameResults, eq(gameResultAnswers.resultId, gameResults.id))
        .where(ofUser)
        .groupBy(gameResultAnswers.category)
        .orderBy(asc(accuracy));

    // premalo odgovorov še ne pove dosti, zato take kategorije ne štejejo kot šibke
    const categories = categoryRows
        .map((row) => ({ ...row, accuracy: Math.round((row.correct / row.answered) * 100) }))
        .filter((row) => row.answered >= REVIEW_MIN_CATEGORY_ANSWERS && row.accuracy < REVIEW_WEAK_ACCURACY);

    // ko uporabnik na vprašanje odgovori pravilno, izgine iz seznama
    const lastAnswerCorrect = sql<boolean>`(array_agg(${gameResultAnswers.isCorrect} order by ${gameResults.playedAt} desc))[1]`;
    const questionRows = await db
        .select({
            questionId: gameResultAnswers.questionId,
            category: gameResultAnswers.category,
            attempts: count(),
            correct,
            lastPlayedAt: max(gameResults.playedAt),
        })
            .from(gameResultAnswers)
            .innerJoin(gameResults, eq(gameResultAnswers.resultId, gameResults.id))
            .where(ofUser)
            .groupBy(gameResultAnswers.category, gameResultAnswers.questionId)
            .having(sql`not ${lastAnswerCorrect}`)
            .orderBy(asc(accuracy), desc(count()), desc(max(gameResults.playedAt)))
            .limit(REVIEW_QUESTION_LIMIT);

    // besedilo vprašanja: pri guess_country iz guess_countries, drugje iz questions
    const guessIds = questionRows.filter((row) => row.category === "guess_country").map((row) => row.questionId);
    const mapIds = questionRows.filter((row) => row.category !== "guess_country").map((row) => row.questionId);

    const [mapQuestions, countries] = await Promise.all([
        mapIds.length
        ? db
            .select({ id: questions.id, prompt: questions.prompt, fact: questions.fact, lng: questions.lng, lat: questions.lat })
            .from(questions)
            .where(inArray(questions.id, mapIds))
        : [],
        guessIds.length
        ? db.select({ id: guessCountries.id, name: guessCountries.name }).from(guessCountries).where(inArray(guessCountries.id, guessIds))
        : [],
    ]);

    const mapById = new Map(mapQuestions.map((row) => [row.id, row]));
    const countryById = new Map(countries.map((row) => [row.id, row]));

    const questionDetails = (category: string, questionId: number) => {
        if (category === "guess_country") {
            const country = countryById.get(questionId);
            return country && { prompt: `Prepoznaj državo: ${country.name}`, fact: "", location: null };
        }
        const question = mapById.get(questionId);
        return question && { prompt: question.prompt, fact: question.fact, location: { lng: question.lng, lat: question.lat } };
    };

    const reviewQuestions = questionRows.flatMap((row) => {
        const details = questionDetails(row.category, row.questionId);

        // vprašanja, ki ga seed medtem ni več vnesel, ne prikažemo
        if (!details)
            return [];
        
        return [{ ...row, ...details, accuracy: Math.round((row.correct / row.attempts) * 100) }];
    });

    res.json({ categories, questions: reviewQuestions });
});
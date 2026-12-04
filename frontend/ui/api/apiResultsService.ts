import { requestJson } from './api';
import type {
    SaveGameResult,
    SavedGameResult,
    BestGameResult,
    CategoryStat,
    ReviewQuestion,
    ReviewTopics,
    WeakCategory
} from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const isSavedGameResult = (value: unknown): value is SavedGameResult =>
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.mode === 'string' &&
    typeof value.level === 'number' &&
    typeof value.points === 'number' &&
    typeof value.correctAnswers === 'number' &&
    typeof value.partialAnswers === 'number' &&
    typeof value.totalQuestions === 'number' &&
    (typeof value.durationMs === 'number' || value.durationMs === null) &&
    typeof value.playedAt === 'string';

const isBestGameResult = (value: unknown): value is BestGameResult =>
    isSavedGameResult(value) && typeof (value as unknown as Record<string, unknown>).gamesPlayed === 'number';

const pickGameResult = ({
    id,
    mode,
    level,
    points,
    correctAnswers,
    partialAnswers,
    totalQuestions,
    durationMs,
    playedAt,
}: SavedGameResult): SavedGameResult => ({
    id,
    mode,
    level,
    points,
    correctAnswers,
    partialAnswers,
    totalQuestions,
    durationMs,
    playedAt
});

export const saveGameResult = async (result: SaveGameResult): Promise<SavedGameResult> => {
    const data = await requestJson('/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result),
    });

    if (!isSavedGameResult(data))
        throw new TypeError('Invalid game result returned by the API');

    return pickGameResult(data);
};

// zgodovina iger prijavljenega uporabnika, najnovejše najprej
export const getGameResults = async (limit = 20): Promise<SavedGameResult[]> => {
    const data = await requestJson(`/results?${new URLSearchParams({ limit: String(limit) })}`);

    if (!Array.isArray(data) || !data.every(isSavedGameResult))
        throw new TypeError('Invalid game results returned by the API');

    return data.map(pickGameResult);
};

// najboljši rezultat za vsak način in raven
export const getBestGameResults = async (): Promise<BestGameResult[]> => {
    const data = await requestJson('/results/best');

    if (!Array.isArray(data) || !data.every(isBestGameResult))
        throw new TypeError('Invalid best results returned by the API');

    return data.map((item) => ({ ...pickGameResult(item), gamesPlayed: item.gamesPlayed }));
};

const isCategoryStat = (value: unknown): value is CategoryStat =>
    isRecord(value) &&
    typeof value.category === 'string' &&
    typeof value.answered === 'number' &&
    typeof value.correct === 'number' &&
    typeof value.partial === 'number' &&
    typeof value.accuracy === 'number' &&
    typeof value.averagePoints === 'number' &&
    (typeof value.averageDistanceKm === 'number' || value.averageDistanceKm === null);

const isWeakCategory = (value: unknown): value is WeakCategory =>
    isRecord(value) &&
    typeof value.category === 'string' &&
    typeof value.answered === 'number' &&
    typeof value.correct === 'number' &&
    typeof value.accuracy === 'number';

const isReviewQuestion = (value: unknown): value is ReviewQuestion =>
    isRecord(value) &&
    typeof value.questionId === 'number' &&
    typeof value.category === 'string' &&
    typeof value.prompt === 'string' &&
    typeof value.fact === 'string' &&
    typeof value.attempts === 'number' &&
    typeof value.correct === 'number' &&
    typeof value.accuracy === 'number';

// uspešnost po kategorijah vprašanj
export const getCategoryStats = async (): Promise<CategoryStat[]> => {
    const data = await requestJson('/results/stats');

    if (!Array.isArray(data) || !data.every(isCategoryStat))
        throw new TypeError('Invalid category stats returned by the API');

    return data.map(({ category, answered, correct, partial, accuracy, averagePoints, averageDistanceKm }) => ({
        category,
        answered,
        correct,
        partial,
        accuracy,
        averagePoints,
        averageDistanceKm,
    }));
};

// šibke kategorije in vprašanja, na katera je uporabnik nazadnje odgovoril napačno
export const getReviewTopics = async (): Promise<ReviewTopics> => {
    const data = await requestJson('/results/review');

    if (
        !isRecord(data) ||
        !Array.isArray(data.categories) ||
        !data.categories.every(isWeakCategory) ||
        !Array.isArray(data.questions) ||
        !data.questions.every(isReviewQuestion)
    ) {
        throw new TypeError('Invalid review topics returned by the API');
    }

    return {
        categories: data.categories.map(({ category, answered, correct, accuracy }) => ({
            category,
            answered,
            correct,
            accuracy,
        })),
        questions: data.questions.map(({ questionId, category, prompt, fact, attempts, correct, accuracy }) => ({
        questionId,
        category,
        prompt,
        fact,
        attempts,
        correct,
        accuracy,
        })),
    };
};
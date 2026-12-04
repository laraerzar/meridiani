import { requestJson } from './api';
import type { SaveGameResult, SavedGameResult, BestGameResult } from './types';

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
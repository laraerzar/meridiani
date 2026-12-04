import { requestJson } from './api';
import type { SaveGameResult, SavedGameResult } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const isSavedGameResult = (value: unknown): value is SavedGameResult =>
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.mode === 'string' &&
    typeof value.level === 'number' &&
    typeof value.points === 'number' &&
    typeof value.correctAnswers === 'number' &&
    typeof value.totalQuestions === 'number' &&
    (typeof value.durationMs === 'number' || value.durationMs === null) &&
    typeof value.playedAt === 'string';

export const saveGameResult = async (result: SaveGameResult): Promise<SavedGameResult> => {
    const data = await requestJson('/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result),
    });

    if (!isSavedGameResult(data))
        throw new TypeError('Invalid game result returned by the API');

    const { id, mode, level, points, correctAnswers, totalQuestions, durationMs, playedAt } = data;
    return { id, mode, level, points, correctAnswers, totalQuestions, durationMs, playedAt };
};
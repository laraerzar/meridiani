import { requestJson } from './api';
import { MapGame, MapAnswerFeedback } from './types';
import type {
  CheckQuestionAnswer,
  LeaderboardEntry,
  LngLat,
  Question,
  QuestionAnswerFeedback,
  QuestionType,
} from './types';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isLngLat = (value: unknown): value is LngLat =>
  isRecord(value) &&
  typeof value.lng === 'number' &&
  Number.isFinite(value.lng) &&
  typeof value.lat === 'number' &&
  Number.isFinite(value.lat);

const isCorrectness = (value: unknown): value is QuestionAnswerFeedback['correctness'] =>
  value === 'yes' || value === 'no' || value === 'partially';

const isQuestion = (value: unknown): value is Question =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  Number.isFinite(value.id) &&
  typeof value.prompt === 'string' &&
  typeof value.hint === 'string' &&
  typeof value.fact === 'string' &&
  (typeof value.locationName === 'undefined' || typeof value.locationName === 'string');

const SHAPE_TYPES = ['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString'];

const isShape = (value: unknown): value is NonNullable<QuestionAnswerFeedback['correctShape']> =>
  isRecord(value) &&
  typeof value.type === 'string' &&
  SHAPE_TYPES.includes(value.type) &&
  Array.isArray(value.coordinates);

const isLeaderboardEntry = (value: unknown): value is LeaderboardEntry =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.score === 'number' &&
  Number.isFinite(value.score) &&
  typeof value.rank === 'number' &&
  Number.isFinite(value.rank);

export const checkQuestionAnswer = async (
  checkQuestionAnswer: CheckQuestionAnswer,
): Promise<QuestionAnswerFeedback> => {
  const data = await requestJson('/questions/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(checkQuestionAnswer),
  });

  if (
    !isRecord(data) ||
    !isLngLat(data.correctAnswer) ||
    !isCorrectness(data.correctness) ||
    typeof data.points !== 'number' ||
    !Number.isFinite(data.points) ||
    typeof data.distanceKm !== 'number' ||
    !Number.isFinite(data.distanceKm) ||
    (data.correctShape !== undefined && !isShape(data.correctShape))
  ) {
    throw new TypeError('Invalid question answer feedback returned by the API');
  }

  return {
    correctAnswer: data.correctAnswer,
    correctness: data.correctness,
    points: data.points,
    distanceKm: data.distanceKm,
    correctShape: data.correctShape,
  };
};

export const getQuestionsForType = async (type: QuestionType): Promise<Question[]> => {
  const query = new URLSearchParams({ type });
  const data = await requestJson(`/questions?${query}`);

  if (!Array.isArray(data) || !data.every(isQuestion)) {
    throw new TypeError('Invalid questions returned by the API');
  }

  return data;
};

export const getLeaderboard = async (mode: QuestionType, level: number): Promise<LeaderboardEntry[]> => {
  const query = new URLSearchParams({ mode, level: String(level) });
  const data = await requestJson(`/leaderboard?${query}`);

  if (!Array.isArray(data) || !data.every(isLeaderboardEntry)) {
    throw new TypeError('Invalid leaderboard returned by the API');
  }
  return data;
};

const isMapGame = (value: unknown): value is MapGame =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.mode === 'string' &&
  typeof value.level === 'number' &&
  typeof value.timeLimitMs === 'number' &&
  Array.isArray(value.questions) &&
  value.questions.every(isQuestion);

// strežnik izbere vprašanja in požene uro za prvo vprašanje
export const createMapGame = async (mode: QuestionType, level: number): Promise<MapGame> => {
  const data = await requestJson('/map-games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, level }),
  });

  if (!isMapGame(data)) throw new TypeError('Invalid map game returned by the API');

  return data;
};

export const answerMapQuestion = async (
  gameId: string,
  body: { questionId: number; answer: LngLat; hintUsed?: boolean },
): Promise<MapAnswerFeedback> => {
  const data = await requestJson(`/map-games/${encodeURIComponent(gameId)}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

  if (
    !isRecord(data) ||
    !isLngLat(data.correctAnswer) ||
    !isCorrectness(data.correctness) ||
    !isNumber(data.points) ||
    !isNumber(data.basePoints) ||
    !isNumber(data.bonusPoints) ||
    !isNumber(data.answerTimeMs) ||
    !isNumber(data.distanceKm) ||
    typeof data.withinTimeLimit !== 'boolean' ||
    typeof data.finished !== 'boolean' ||
    (data.correctShape !== undefined && !isShape(data.correctShape))
  ) {
    throw new TypeError('Invalid map answer returned by the API');
  }

  return {
    correctAnswer: data.correctAnswer,
    correctness: data.correctness,
    points: data.points,
    basePoints: data.basePoints,
    bonusPoints: data.bonusPoints,
    answerTimeMs: data.answerTimeMs,
    distanceKm: data.distanceKm,
    withinTimeLimit: data.withinTimeLimit,
    finished: data.finished,
    correctShape: data.correctShape,
  };
};

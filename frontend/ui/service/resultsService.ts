import {
  saveGameResult as saveApiGameResult,
  getGameResults as getApiGameResults,
  getBestGameResults as getApiBestGameResults,
  getCategoryStats as getApiCategoryStats,
  getReviewTopics as getApiReviewTopics,
} from '../api/apiResultsService';
import type { SaveGameResult, SavedGameResult, BestGameResult, CategoryStat, ReviewTopics } from '../api/types';

// mock vprašanj strežnik ne pozna, zato se rezultat v tem načinu ne shrani
const useMock = process.env.NEXT_PUBLIC_USE_MOCK_QUESTIONS === 'true';

export const saveGameResult = (result: SaveGameResult): Promise<SavedGameResult | null> =>
  useMock ? Promise.resolve(null) : saveApiGameResult(result);

export const getGameResults = (limit?: number): Promise<SavedGameResult[]> =>
  useMock ? Promise.resolve([]) : getApiGameResults(limit);

export const getBestGameResults = (): Promise<BestGameResult[]> =>
  useMock ? Promise.resolve([]) : getApiBestGameResults();

export const getCategoryStats = (): Promise<CategoryStat[]> => (useMock ? Promise.resolve([]) : getApiCategoryStats());

export const getReviewTopics = (): Promise<ReviewTopics> =>
  useMock ? Promise.resolve({ categories: [], questions: [] }) : getApiReviewTopics();

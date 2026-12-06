import { useReducer } from 'react';
import type { QuestionFeedback } from '@meridiani/components';
import type { ReactNode } from 'react';
import { QuestionType, type CountryGuessQuestion, type LngLat, type Question } from '@/api/types';
import type { EuropeMapDisplay } from '@meridiani/components';
import { gameText } from './gameText';

export const GAME_MODES = [
  {
    id: 1,
    kind: 'map',
    ...gameText.modes.capitalCities,
    type: QuestionType.CITIES,
    display: { country: true },
  },
  {
    id: 2,
    kind: 'map',
    ...gameText.modes.countriesAndRegions,
    type: QuestionType.COUNTRIES,
    display: { city: true },
  },
  {
    id: 4,
    kind: 'map',
    ...gameText.modes.lakes,
    type: QuestionType.LAKES,
    display: {},
  },
  {
    id: 5,
    kind: 'map',
    ...gameText.modes.islands,
    type: QuestionType.ISLANDS,
    display: {},
  },
  {
    id: 6,
    kind: 'map',
    ...gameText.modes.rivers,
    type: QuestionType.RIVERS,
    display: {},
  },
  {
    id: 7,
    kind: 'map',
    ...gameText.modes.landforms,
    type: QuestionType.LANDFORMS,
    display: {},
  },
  {
    id: 3,
    kind: 'countryGuess',
    ...gameText.modes.guessCountry,
    display: {},
  },
] satisfies ({
  id: number;
  name: string;
  description: string;
  icon: string;
  display: EuropeMapDisplay;
} & ({ kind: 'map'; type: QuestionType } | { kind: 'countryGuess' }))[];

export type GameMode = (typeof GAME_MODES)[number];
export type GamePhase = 'ready' | 'selecting' | 'started' | 'paused' | 'completed';

export type QuestionResult = {
  prompt: string;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  pointsEarned: number;
  quality: 'good' | 'medium' | 'bad';
  distanceKm?: number;
  bonusPoints?: number;
  withinTimeLimit?: boolean;

  // za shranjevanje rezultata, strežnik točke ponovno izračuna iz klika
  questionId?: number;
  answerCoordinates?: LngLat;
};

export type GameData = {
  phase: GamePhase;
  activeMode: GameMode | null;
  questions: (Question | CountryGuessQuestion)[];
  points: number;
  correctAnswers: number;
  questionResults: QuestionResult[];
  answerFeedbacks: QuestionFeedback[];
  selectedAnswer: string | null;
  selectedCoordinates: LngLat | null;
  questionIndex: number;
  loadingModeId: number | null;
  error: string | null;
  elapsedMs: number;
  countryGuessGameId: string | null;
  level: number;
  mapGameId: string | null;
  bonusPoints?: number;
  withinTimeLimit?: boolean;
};

export type GameAction =
  | { type: 'reset'; phase: GamePhase }
  | { type: 'phase'; phase: GamePhase }
  | { type: 'error'; message: string | null }
  | { type: 'loading'; modeId: number | null }
  | {
      type: 'modeLoaded';
      mode: GameMode;
      questions: GameData['questions'];
      level: number;
      countryGuessGameId?: string;
      mapGameId?: string;
      bonusPoints?: number;
      withinTimeLimit?: boolean;
    }
  | { type: 'selectAnswer'; coordinates: LngLat; answer: string }
  | {
      type: 'submitAnswer';
      result: QuestionResult;
      feedback: QuestionFeedback;
    }
  | { type: 'wrongGuess'; answer: string }
  | { type: 'tick'; milliseconds: number }
  | {
      type: 'countryGuessFinished';
      hits: number;
      elapsedMs: number;
      questionResults: QuestionResult[];
    }
  | { type: 'nextQuestion' };

export const initialGameData = (phase: GamePhase = 'ready'): GameData => ({
  phase,
  activeMode: null,
  questions: [],
  points: 0,
  correctAnswers: 0,
  questionResults: [],
  answerFeedbacks: [],
  selectedAnswer: null,
  selectedCoordinates: null,
  questionIndex: 0,
  loadingModeId: null,
  error: null,
  elapsedMs: 0,
  countryGuessGameId: null,
  level: 1,
  mapGameId: null,
  bonusPoints: undefined,
  withinTimeLimit: undefined,
});

export const gameReducer = (state: GameData, action: GameAction): GameData => {
  switch (action.type) {
    case 'reset':
      return initialGameData(action.phase);
    case 'phase':
      return { ...state, phase: action.phase };
    case 'error':
      return { ...state, error: action.message };
    case 'loading':
      return { ...state, loadingModeId: action.modeId };
    case 'modeLoaded':
      return {
        ...state,
        phase: 'started',
        activeMode: action.mode,
        questions: action.questions,
        level: action.level,
        countryGuessGameId: action.countryGuessGameId ?? null,
        mapGameId: action.mapGameId ?? null,
        bonusPoints: action.bonusPoints ?? undefined,
        withinTimeLimit: action.withinTimeLimit ?? undefined,
      };
    case 'selectAnswer':
      return {
        ...state,
        selectedCoordinates: action.coordinates,
        selectedAnswer: action.answer,
      };
    case 'submitAnswer':
      return {
        ...state,
        questionResults: [...state.questionResults, action.result],
        answerFeedbacks: [...state.answerFeedbacks, action.feedback],
        points: state.points + action.result.pointsEarned,
        correctAnswers: state.correctAnswers + Number(action.result.isCorrect),
      };
    case 'wrongGuess':
      return { ...state, selectedAnswer: action.answer };
    case 'tick':
      return { ...state, elapsedMs: state.elapsedMs + action.milliseconds };
    case 'countryGuessFinished':
      return {
        ...state,
        phase: 'completed',
        points: action.hits,
        correctAnswers: action.hits,
        elapsedMs: action.elapsedMs,
        questionResults: action.questionResults,
      };
    case 'nextQuestion':
      return {
        ...state,
        questionIndex: state.questionIndex + 1,
        selectedAnswer: null,
        selectedCoordinates: null,
      };
  }
};

export function useGame() {
  return useReducer(gameReducer, initialGameData());
}

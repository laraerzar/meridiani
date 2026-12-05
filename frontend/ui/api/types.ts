import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
  Position,
} from 'geojson';

export interface LngLat {
  lng: number;
  lat: number;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface RegistrationData extends LoginData {
  username: string;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  rank: number;
}

export interface Question {
  id: number;
  prompt: string;
  hint: string;
  fact: string;
  locationName?: string;
}

export interface CheckQuestionAnswer {
  questionId: number;
  answer: LngLat;
}

export interface QuestionAnswerFeedback {
  correctAnswer: LngLat;
  correctness: 'yes' | 'no' | 'partially';
  points: number;
  distanceKm: number;
  correctShape?: Geometry;
}

export interface CountryGuessQuestion extends Question {
  mapCountries: string[];
}

export interface CountryGuessGame {
  id: string;
  questions: CountryGuessQuestion[];
}

export interface CountryGuessRound {
  gameId: string;
  questionId: number;
}

export interface CheckCountryGuess extends CountryGuessRound {
  answer: string;
}

export interface CountryGuessFeedback {
  isCorrect: boolean;
  // Strežnik ime razkrije šele, ko je država uganjena ali preskočena
  correctAnswer: string | null;
  finished: boolean;
}

export interface CountryGuessResult {
  hits: number;
  totalQuestions: number;
  elapsedMs: number;
  rounds: {
    questionId: number;
    correctAnswer: string;
    submittedAnswer: string | null;
    isCorrect: boolean;
  }[];
}

export enum QuestionType {
  COUNTRIES = 'countries',
  CITIES = 'cities',
  LAKES = 'lakes',
  ISLANDS = 'islands',
  RIVERS = 'rivers',
  LANDFORMS = 'landforms',
}

export interface SavedGameResult {
  id: string;
  mode: string;
  level: number;
  points: number;
  correctAnswers: number;
  partialAnswers: number;
  totalQuestions: number;
  durationMs: number | null;
  playedAt: string;
}

// uspešnost v eni kategoriji vprašanj čez vse igre uporabnika
export interface CategoryStat {
  category: string;
  answered: number;
  correct: number;
  partial: number;
  accuracy: number;
  averagePoints: number;
  averageDistanceKm: number | null;
}

export interface WeakCategory {
  category: string;
  answered: number;
  correct: number;
  accuracy: number;
}

export interface ReviewQuestion {
  questionId: number;
  category: string;
  prompt: string;
  fact: string;
  attempts: number;
  correct: number;
  accuracy: number;
}

export interface ReviewTopics {
  categories: WeakCategory[];
  questions: ReviewQuestion[];
}

export type GeoJsonPosition = Position;
export type GeoJsonGeometry = Geometry;
export type GeoJsonFeature = Feature<Geometry, GeoJsonProperties>;
export type MapGeoData = FeatureCollection<Geometry, GeoJsonProperties>;

export const COUNTRY_GUESS_MODE = 'guess_country';

export interface MapGame {
  id: string;
  mode: string;
  level: number;
  timeLimitMs: number;
  questions: Question[];
}

export interface MapAnswerFeedback extends QuestionAnswerFeedback {
  basePoints: number;   
  bonusPoints: number;
  answerTimeMs: number;
  withinTimeLimit: boolean;
  finished: boolean;
}

// pri igrah na zemljevidu strežnik točke izračuna sam iz klikov, pri Ugotovi državo pa iz stanja igre
export type SaveGameResult = {
  mode: QuestionType | typeof COUNTRY_GUESS_MODE;
  gameId: string;
};

export interface BestGameResult extends SavedGameResult {
  gamesPlayed: number;
}
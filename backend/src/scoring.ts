import {
  isInsideCountry,
  nearestCountryBoundaryDistance,
} from "./countryShapes.js";
import {
  distanceToFeatureKm,
  featureShape,
  type FeatureShape,
} from "./featureShapes.js";

export interface LngLat {
  lng: number;
  lat: number;
}

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 3;

export const isLevel = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= MIN_LEVEL &&
  (value as number) <= MAX_LEVEL;

export type Correctness = "yes" | "partially" | "no";
export const MAX_POINTS = 1000;

// odgovor je pravilen do 50 km od cilja in delno pravilen do 250 km
export const CORRECT_DISTANCE_KM = 50;
export const PARTIAL_DISTANCE_KM = 250;

const distanceInKilometers = (first: LngLat, second: LngLat) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.lat - first.lat);
  const longitudeDifference = radians(second.lng - first.lng);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(first.lat)) *
      Math.cos(radians(second.lat)) *
      Math.sin(longitudeDifference / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

export const pointsForDistance = (distanceKm: number) =>
  distanceKm <= 25
    ? MAX_POINTS
    : Math.round(MAX_POINTS * Math.exp(-(distanceKm - 25) / 600));

const correctnessForDistance = (distanceKm: number): Correctness =>
  distanceKm <= CORRECT_DISTANCE_KM
    ? "yes"
    : distanceKm <= PARTIAL_DISTANCE_KM
      ? "partially"
      : "no";

const resultForDistance = (distanceKm: number) => ({
  distanceKm,
  correctness: correctnessForDistance(distanceKm),
  points: pointsForDistance(distanceKm),
});

export const scoreAnswer = (answer: LngLat, correctAnswer: LngLat) =>
  resultForDistance(distanceInKilometers(answer, correctAnswer));

export const scoreCountryAnswer = (
  answer: LngLat,
  _correctAnswer: LngLat,
  country: string,
) => {
  if (isInsideCountry(answer, country)) {
    return { distanceKm: 0, correctness: "yes" as const, points: MAX_POINTS };
  }

  return resultForDistance(nearestCountryBoundaryDistance(answer, country));
};

export const scoreFeatureAnswer = (answer: LngLat, shape: FeatureShape) =>
  resultForDistance(distanceToFeatureKm(answer, shape));

export const BONUS_WINDOW_MS = 8_000;
// majhna toleranca med shownAt in prikazom vprašanja
export const TIME_GRACE_MS = 500;

// množitelj točk za hiter in počasen odgovor
const LEVEL_RULES: Record<number, { fast: number; slow: number }> = {
  1: { fast: 1, slow: 1 }, // lahka
  2: { fast: 1.5, slow: 1 }, // srednja
  3: { fast: 2, slow: 0 }, // težka
};

export const applyLevelRules = (
  basePoints: number,
  level: number,
  answerTimeMs: number,
) => {
  const rule = LEVEL_RULES[level] ?? LEVEL_RULES[MIN_LEVEL];
  const isFast = answerTimeMs <= BONUS_WINDOW_MS + TIME_GRACE_MS;
  return {
    points: Math.round(basePoints * (isFast ? rule.fast : rule.slow)),
    isFast,
  };
};

// enako točkovanje za /check, igre na zemljevidu in shranjevanje
export const scoreQuestion = (
  question: { id: number; lng: number; lat: number; country: string | null },
  answer: LngLat,
) => {
  const correctAnswer = { lng: question.lng, lat: question.lat };
  const shape = question.country
    ? undefined
    : (featureShape(question.id) ?? undefined);
  const score = question.country
    ? scoreCountryAnswer(answer, correctAnswer, question.country)
    : shape
      ? scoreFeatureAnswer(answer, shape)
      : scoreAnswer(answer, correctAnswer);

  return { correctAnswer, shape, ...score };
};

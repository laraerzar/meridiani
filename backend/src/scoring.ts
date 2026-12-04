import { isInsideCountry, nearestCountryBoundaryDistance } from "./countryShapes.js";
import { distanceToFeatureKm, type FeatureShape } from "./featureShapes.js";

export interface LngLat {
  lng: number;
  lat: number;
}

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
  distanceKm <= CORRECT_DISTANCE_KM ? "yes" : distanceKm <= PARTIAL_DISTANCE_KM ? "partially" : "no";

const resultForDistance = (distanceKm: number) => ({
  distanceKm,
  correctness: correctnessForDistance(distanceKm),
  points: pointsForDistance(distanceKm),
});

export const scoreAnswer = (answer: LngLat, correctAnswer: LngLat) =>
  resultForDistance(distanceInKilometers(answer, correctAnswer));

export const scoreCountryAnswer = (answer: LngLat, _correctAnswer: LngLat, country: string) => {
  if (isInsideCountry(answer, country)) {
    return { distanceKm: 0, correctness: "yes" as const, points: MAX_POINTS };
  }

  return resultForDistance(nearestCountryBoundaryDistance(answer, country));
};


export const scoreFeatureAnswer = (answer: LngLat, shape: FeatureShape) =>
  resultForDistance(distanceToFeatureKm(answer, shape));

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 3;
export const BONUS_WINDOW_MS = 8_000;
export const BASE_MAX_POINTS = 1000;
export const BONUS_MULTIPLIER_MEDIUM = 1.5;
export const BONUS_MULTIPLIER_HARD = 2.0;

export const maxPointsForLevel = (level: number) =>
  level === 1
    ? BASE_MAX_POINTS
    : level === 2
      ? Math.round(BASE_MAX_POINTS * BONUS_MULTIPLIER_MEDIUM)
      : Math.round(BASE_MAX_POINTS * BONUS_MULTIPLIER_HARD);

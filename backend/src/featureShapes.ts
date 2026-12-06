import { existsSync, readFileSync } from "node:fs";
import type { LngLat } from "./scoring.js";

const FEATURE_FILES = [
  "lakes.geojson",
  "islands.geojson",
  "rivers.geojson",
  "mountains.geojson",
];

type Position = number[];
type Ring = Position[];
type Polygon = Ring[];
type Line = Position[];

type FeatureGeometry =
  | { type: "Polygon"; coordinates: Polygon }
  | { type: "MultiPolygon"; coordinates: Polygon[] }
  | { type: "LineString"; coordinates: Line }
  | { type: "MultiLineString"; coordinates: Line[] };

interface FeatureCollection {
  features: {
    properties: { questionId: number };
    geometry: FeatureGeometry | null;
  }[];
}

export type FeatureShape =
  | { kind: "area"; polygons: Polygon[] }
  | { kind: "line"; lines: Line[] };

const shapes = new Map<number, FeatureShape>();

const addGeometry = (questionId: number, geometry: FeatureGeometry) => {
  const existing = shapes.get(questionId);
  if (geometry.type === "Polygon" || geometry.type === "MultiPolygon") {
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.coordinates;
    const previous = existing?.kind === "area" ? existing.polygons : [];
    shapes.set(questionId, {
      kind: "area",
      polygons: [...previous, ...polygons],
    });
  } else {
    const lines =
      geometry.type === "LineString"
        ? [geometry.coordinates]
        : geometry.coordinates;
    const previous = existing?.kind === "line" ? existing.lines : [];
    shapes.set(questionId, { kind: "line", lines: [...previous, ...lines] });
  }
};

for (const file of FEATURE_FILES) {
  const url = new URL(`./data/${file}`, import.meta.url);
  if (!existsSync(url)) {
    console.warn(
      `Obrisi ${file} manjkajo, ta vprašanja se točkujejo po razdalji do točke`,
    );
    continue;
  }
  const collection: FeatureCollection = JSON.parse(readFileSync(url, "utf8"));
  for (const { properties, geometry } of collection.features) {
    if (geometry) addGeometry(Number(properties.questionId), geometry);
  }
}

export const featureShape = (questionId: number): FeatureShape | undefined =>
  shapes.get(questionId);

export const featureGeometry = (shape: FeatureShape): FeatureGeometry =>
  shape.kind === "area"
    ? { type: "MultiPolygon", coordinates: shape.polygons }
    : { type: "MultiLineString", coordinates: shape.lines };

const isInsideRing = ({ lng, lat }: LngLat, ring: Ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lngA, latA] = ring[i];
    const [lngB, latB] = ring[j];
    if (
      latA > lat !== latB > lat &&
      lng < ((lngB - lngA) * (lat - latA)) / (latB - latA) + lngA
    ) {
      inside = !inside;
    }
  }
  return inside;
};

export const isInsideArea = (point: LngLat, polygons: Polygon[]) =>
  polygons.some(
    ([outer, ...holes]) =>
      isInsideRing(point, outer) &&
      !holes.some((hole) => isInsideRing(point, hole)),
  );

const KM_PER_DEGREE = 111.195;

const segmentDistanceKm = (
  point: LngLat,
  [lngA, latA]: Position,
  [lngB, latB]: Position,
) => {
  const scaleX = Math.cos((point.lat * Math.PI) / 180) * KM_PER_DEGREE;
  const ax = (lngA - point.lng) * scaleX;
  const ay = (latA - point.lat) * KM_PER_DEGREE;
  const bx = (lngB - point.lng) * scaleX;
  const by = (latB - point.lat) * KM_PER_DEGREE;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
  return Math.hypot(ax + t * dx, ay + t * dy);
};

const distanceToLinesKm = (point: LngLat, lines: Line[]) => {
  let nearest = Infinity;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      nearest = Math.min(
        nearest,
        segmentDistanceKm(point, line[i - 1], line[i]),
      );
    }
  }
  return nearest;
};

export const distanceToFeatureKm = (point: LngLat, shape: FeatureShape) => {
  if (shape.kind === "line") return distanceToLinesKm(point, shape.lines);
  if (isInsideArea(point, shape.polygons)) return 0;
  return distanceToLinesKm(point, shape.polygons.flat());
};

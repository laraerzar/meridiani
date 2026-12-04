import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceToFeatureKm, featureShape, type FeatureShape } from "./featureShapes.js";
import { scoreFeatureAnswer } from "./scoring.js";

const shapeFor = (questionId: number) => {
  const shape = featureShape(questionId);
  assert.ok(shape, `vprašanje ${questionId} nima obrisa`);
  return shape;
};

test("razdalja do daljice je pravokotna razdalja, ne razdalja do krajišča", () => {
  const line: FeatureShape = { kind: "line", lines: [[[1, -1], [1, 1]]] };
  const distance = distanceToFeatureKm({ lng: 0, lat: 0 }, line);
  assert.ok(Math.abs(distance - 111.2) < 1, `dobljeno ${distance}`);
});

test("klik sredi Balatona je pravilen", () => {
  const result = scoreFeatureAnswer({ lng: 17.75, lat: 46.85 }, shapeFor(7004));
  assert.equal(result.correctness, "yes");
  assert.equal(result.distanceKm, 0);
});

test("klik na severni breg Balatona (Balatonfüred) je pravilen, čeprav ni na točki iz seeda", () => {
  const result = scoreFeatureAnswer({ lng: 17.88, lat: 46.96 }, shapeFor(7004));
  assert.equal(result.correctness, "yes");
});

test("klik v Budimpešti za Balaton ni pravilen", () => {
  const result = scoreFeatureAnswer({ lng: 19.04, lat: 47.5 }, shapeFor(7004));
  assert.notEqual(result.correctness, "yes");
  assert.ok(result.distanceKm > 50);
});

test("klik na Malto je pravilen, klik v Rimu ni", () => {
  assert.equal(scoreFeatureAnswer({ lng: 14.41, lat: 35.92 }, shapeFor(6010)).correctness, "yes");
  assert.equal(scoreFeatureAnswer({ lng: 12.5, lat: 41.9 }, shapeFor(6010)).correctness, "no");
});

test("klik na Dunaju je pravilen za Donavo", () => {
  const result = scoreFeatureAnswer({ lng: 16.37, lat: 48.21 }, shapeFor(8001));
  assert.equal(result.correctness, "yes");
  assert.ok(result.distanceKm < 10, `dobljeno ${result.distanceKm}`);
});

test("Sava ima tudi slovenski del (iz ne_10m_rivers_europe)", () => {
  const result = scoreFeatureAnswer({ lng: 14.51, lat: 46.05 }, shapeFor(8006));
  assert.equal(result.correctness, "yes");
});

test("napačno poimenovana Ljubljanica na Hrvaškem je izločena", () => {
  assert.equal(scoreFeatureAnswer({ lng: 14.51, lat: 46.05 }, shapeFor(8010)).correctness, "yes");
  assert.ok(distanceToFeatureKm({ lng: 16.7, lat: 45.4 }, shapeFor(8010)) > 100);
});

test("vprašanja brez obrisa (Blejsko jezero) ostanejo na točkovanju po točki", () => {
  assert.equal(featureShape(7010), undefined);
});

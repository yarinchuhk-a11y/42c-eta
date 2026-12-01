import assert from "node:assert/strict";
import test from "node:test";
import {
  concentratedEffectiveWidth,
  designSlab,
  flatSlabMoment,
  flatSlabShear,
  flatSlabThickness,
  oneWayMoments,
  twoWayCoefficients,
} from "./slab1987.js";

test("Table 3.5 and the simply-supported equilibrium moment", () => {
  const simple = oneWayMoments({ dead: 5, imposed: 3, spanMm: 4000, place: "simple" });
  assert.ok(Math.abs(simple.moment - (8 * 16) / 8) < 1e-9);
  const end = oneWayMoments({ dead: 6, imposed: 4, spanMm: 5000, place: "end-support" });
  const span = 5;
  const expected = -(6 * span) * span / 10 - (4 * span) * span / 9;
  assert.ok(Math.abs(end.moment - expected) < 1e-9);
  assert.equal(end.face, "top");
});

test("Tables 3.6 and 3.7 multiply w by the short span squared", () => {
  const simple = twoWayCoefficients("two-simple", "interior", 1);
  assert.equal(simple.positive.bx.value, 0.062);
  assert.equal(simple.positive.by.value, 0.062);
  const restrained = twoWayCoefficients("two-restrained", "interior", 1.5);
  assert.equal(restrained.positive.bx.value, 0.045);
  assert.equal(restrained.negative.by.value, 0.033);
  const between = twoWayCoefficients("two-simple", "interior", 1.15);
  assert.equal(between.positive.bx.value, Math.max(0.074, 0.084));
  assert.equal(between.positive.bx.status, "adjacent-envelope");
});

test("clause 3.2.9 effective width and clause 3.7 flat-slab moment", () => {
  const width = concentratedEffectiveWidth({ loadWidth: 300, x: 2000, span: 4000, solid: true });
  assert.ok(Math.abs(width - (300 + 2.4 * 2000 * 0.5)) < 1e-6);
  const nearEdge = concentratedEffectiveWidth({ loadWidth: 300, x: 2000, span: 4000, edgeDistance: 400 });
  assert.ok(nearEdge <= width / 2 + 400 + 1e-6);
  const hollow = concentratedEffectiveWidth({ loadWidth: 200, x: 3000, span: 6000, solid: false });
  assert.ok(Math.abs(hollow - (200 + 4 * 0.5 * 0.5 * 1000)) < 1e-6);
  const moment = flatSlabMoment(10, 6000, 6000, 1200);
  assert.ok(Math.abs(moment - (10 * 6 / 8) * (6 - 0.8) ** 2) < 1e-9);
  assert.equal(flatSlabThickness(6000, { end: true, drops: false }), Math.max(125, 6000 / 32));
  assert.equal(flatSlabThickness(3000, { end: false, drops: true }), 125);
  const shear = flatSlabShear({ shear: 200000, moment: 40e6, perimeter: 2400, effectiveDepth: 160, side: 600, edge: false });
  const factor = Math.max(1.15, 1 + (1.5 * 40e6) / (200000 * 600));
  assert.ok(Math.abs(shear.v - (200000 / (2400 * 160)) * factor) < 1e-9);
});

test("a simply supported one-way slab uses Grade 460/425 and Table 3.1 grade 30 by default", () => {
  const result = designSlab({
    kind: "one",
    h: 150,
    cover: 20,
    bar: 12,
    span: 4000,
    place: "simple",
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
  });
  assert.equal(result.ok, true);
  assert.equal(result.steel.pst, 230);
  assert.ok(result.tension.area >= 0.0015 * 150 * 1000);
  assert.ok(result.checks.some((check) => check.clause === "3.2.1(3)" && check.pass));
});

test("an interior flat-slab panel reports the empirical moment", () => {
  const result = designSlab({
    kind: "flat",
    h: 200,
    cover: 20,
    bar: 12,
    span: 6000,
    ly: 6000,
    head: 1200,
    panel: "interior",
    drops: false,
    strip: "column",
    face: "top",
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
    series: true,
  });
  assert.equal(result.ok, true);
  assert.ok(result.steps.some((step) => step.symbol === "M0" && step.clause === "3.7.13"));
});

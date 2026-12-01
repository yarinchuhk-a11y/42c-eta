import assert from "node:assert/strict";
import test from "node:test";
import { barArea, selfWeightKnM2 } from "../../rc-beam-1987/js/cop1987.js";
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
    columnShear: 180,
    columnMoment: 0,
    perimeter: 2800,
    perimeterSide: 700,
  });
  assert.equal(result.ok, true, result.checks.filter((check) => check.pass !== true).map((check) => check.detail).join(" "));
  assert.ok(result.steps.some((step) => step.symbol === "M0" && step.clause === "3.7.13"));
  assert.equal(portionPercent(result), 46);
});

function slabBase(extra) {
  return {
    h: 200,
    cover: 20,
    bar: 12,
    span: 6000,
    ly: 6000,
    head: 1200,
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
    series: true,
    columnShear: 180,
    columnMoment: 0,
    perimeter: 2800,
    perimeterSide: 700,
    ...extra,
  };
}

function portionPercent(result) {
  const step = result.steps.find((item) => item.symbol === "M0");
  const match = step.detail.match(/takes (\d+)%/);
  return Number(match[1]);
}

test("an interior two-way panel uses the entered Lx and designs the long-span negative steel", () => {
  const result = designSlab({
    kind: "two-restrained",
    panel: "interior",
    h: 150,
    cover: 20,
    bar: 12,
    span: 4000,
    ly: 6000,
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
    shear: 20,
  });
  const w = selfWeightKnM2(150) + 1 + 2.5;
  const shortNegative = 0.059 * w * 16;
  const longNegative = 0.033 * w * 16;
  assert.equal(result.input.lx, 4000);
  const mx = result.steps.find((step) => step.symbol === "Mx");
  assert.ok(Math.abs(mx.value - shortNegative) < 1e-6);
  assert.match(mx.detail, /Ly\/Lx = 1\.500/);
  const action = result.actions.find((item) => item.direction === "long" && item.sign === "negative");
  assert.ok(action);
  assert.equal(action.governing, undefined);
  assert.ok(Math.abs(action.moment - longNegative) < 1e-6);
  assert.ok(action.area > 0);
  assert.ok(result.notes.some((note) => /Long-span negative reinforcement/.test(note.text)));
  assert.ok(result.steps.some((step) => step.symbol === "Myn" && Math.abs(step.value - longNegative) < 1e-6));
});

test("exterior flat-slab stations use Table 3.13, and a drops value of no is not treated as yes", () => {
  const columnPositive = designSlab(slabBase({
    kind: "flat",
    panel: "exterior",
    station: "positive",
    edgeSupport: "column",
    strip: "column",
    drops: false,
  }));
  const wallPositive = designSlab(slabBase({
    kind: "flat",
    panel: "exterior",
    station: "positive",
    edgeSupport: "wall",
    strip: "column",
    drops: false,
  }));
  const interiorNegative = designSlab(slabBase({
    kind: "flat",
    panel: "exterior",
    station: "interior-negative",
    edgeSupport: "column",
    strip: "column",
    drops: false,
  }));
  const exteriorNegative = designSlab(slabBase({
    kind: "flat",
    panel: "exterior",
    station: "exterior-negative",
    edgeSupport: "column",
    strip: "column",
    drops: false,
  }));
  const wallMiddle = designSlab(slabBase({
    kind: "flat",
    panel: "exterior",
    station: "exterior-negative",
    edgeSupport: "wall",
    strip: "middle",
    drops: false,
  }));
  assert.equal(portionPercent(columnPositive), 28);
  assert.equal(columnPositive.face, "bottom");
  assert.equal(portionPercent(wallPositive), 40);
  assert.equal(portionPercent(interiorNegative), 46);
  assert.equal(interiorNegative.face, "top");
  assert.equal(portionPercent(exteriorNegative), 41);
  assert.equal(portionPercent(wallMiddle), 6);
  const plain = designSlab(slabBase({ kind: "flat", panel: "interior", face: "top", strip: "column", drops: "no" }));
  const dropped = designSlab(slabBase({ kind: "flat", panel: "interior", face: "top", strip: "column", drops: "yes" }));
  assert.equal(portionPercent(plain), 46);
  assert.equal(portionPercent(dropped), 50);
  assert.match(plain.checks.find((check) => check.clause === "3.7.5").detail, /167 mm/);
  assert.match(dropped.checks.find((check) => check.clause === "3.7.5").detail, /150 mm/);
});

test("clause 3.7.6 is not a pass when the column shear or perimeter is omitted", () => {
  const skipped = designSlab(slabBase({
    kind: "flat",
    panel: "interior",
    face: "top",
    strip: "column",
    drops: false,
    columnShear: 0,
    perimeter: 0,
  }));
  const check = skipped.checks.find((item) => item.clause === "3.7.6");
  assert.equal(check.state, "unchecked");
  assert.notEqual(check.pass, true);
  assert.match(check.detail, /Not checked/);
  assert.equal(skipped.ok, false);
  const entered = designSlab(slabBase({
    kind: "flat",
    panel: "interior",
    face: "top",
    strip: "column",
    drops: false,
    columnShear: 180,
    perimeter: 2800,
  }));
  const done = entered.checks.find((item) => item.clause === "3.7.6");
  assert.notEqual(done.state, "unchecked");
  assert.match(done.detail, /Nominal shear stress/);
});

test("a continuous one-way slab does not treat a blank shear as half the span load", () => {
  const common = {
    kind: "one",
    place: "end-support",
    h: 200,
    cover: 20,
    bar: 12,
    span: 5000,
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
  };
  const blank = designSlab({ ...common, shear: 0 });
  const check = blank.checks.find((item) => item.clause === "3.2.7");
  assert.equal(check.state, "unchecked");
  assert.notEqual(check.pass, true);
  assert.match(check.detail, /Not checked/);
  assert.match(check.detail, /not used/);
  assert.equal(blank.shear, null);
  assert.equal(blank.ok, false);
  assert.equal(blank.checks.some((item) => item.pass === false), false);
  const stiffness = blank.checks.find((item) => item.clause === "3.1.9(1)");
  assert.match(stiffness.detail, /allows 31\.50/);
  assert.equal(stiffness.pass, true);
  const entered = designSlab({ ...common, shear: 40 });
  const stress = entered.checks.find((item) => String(item.clause).startsWith("3.2.7"));
  assert.notEqual(stress.state, "unchecked");
  assert.match(stress.detail, /Shear stress/);
  const d = 200 - 20 - 12 / 2;
  const implied = entered.shear.v * 1000 * d / 1e3;
  assert.ok(Math.abs(implied - 40) < 1e-6, `shear used ${implied} kN`);
  const w = selfWeightKnM2(200) + 1 + 2.5;
  assert.ok(Math.abs(implied - (w * 5) / 2) > 1);
});

test("blank or zero slab geometry is not replaced by a hidden default", () => {
  const common = {
    kind: "one",
    place: "simple",
    cover: 20,
    bar: 12,
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
  };
  const clearedThickness = designSlab({ ...common, h: "", span: 4000 });
  const zeroThickness = designSlab({ ...common, h: 0, span: 4000 });
  const clearedSpan = designSlab({ ...common, h: 200, span: "" });
  for (const result of [clearedThickness, zeroThickness, clearedSpan]) {
    assert.equal(result.ok, false);
    assert.match(result.input.error, /Blank or zero geometry is not a section/);
    assert.notEqual(result.input.h, 150);
    assert.notEqual(result.input.span, 4500);
    assert.equal(result.tension, undefined);
  }
  assert.match(clearedThickness.input.error, /thickness h/);
  assert.match(clearedSpan.input.error, /span Lx/);
  const clearedLy = designSlab({
    ...common,
    kind: "two-restrained",
    panel: "interior",
    h: 150,
    span: 4000,
    ly: "",
    shear: 20,
  });
  assert.equal(clearedLy.ok, false);
  assert.match(clearedLy.input.error, /long span Ly/);
  assert.notEqual(clearedLy.input.ly, 6000);
  const oneWayIgnoresLy = designSlab({ ...common, h: 150, span: 4000, ly: "" });
  assert.equal(oneWayIgnoresLy.ok, true);
  const clearedRib = designSlab({
    kind: "ribbed",
    h: 250,
    b: "",
    ribSpacing: 600,
    topping: 50,
    span: 4000,
    cover: 25,
    finish: 1,
    imposed: 2.5,
  });
  assert.equal(clearedRib.ok, false);
  assert.match(clearedRib.input.error, /rib breadth/);
  assert.notEqual(clearedRib.input.b, 125);
});

test("a continuous ribbed slab does not take a blank shear as half the rib load", () => {
  const common = {
    kind: "ribbed",
    h: 250,
    topping: 50,
    b: 125,
    ribSpacing: 600,
    span: 4000,
    cover: 25,
    bar: 12,
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
  };
  for (const place of ["end-middle", "end-support", "interior-middle", "interior-support"]) {
    const blank = designSlab({ ...common, place, shear: "" });
    const check = blank.checks.find((item) => item.clause === "3.2.7");
    assert.equal(check.state, "unchecked", place);
    assert.match(check.detail, /Not checked/);
    assert.match(check.detail, /not used/);
    assert.equal(blank.ok, false, place);
    assert.equal(blank.checks.some((item) => item.pass === false), false, place);
    assert.equal(blank.shear, null, place);
  }
  const simple = designSlab({ ...common, place: "simple" });
  assert.equal(simple.ok, true, simple.checks.filter((item) => item.pass !== true).map((item) => item.detail).join(" "));
  assert.match(simple.notes.find((note) => note.clause === "3.2.7").text, /half the total load on one rib/);
  assert.ok(simple.shear.v > 0);
  const cantilever = designSlab({ ...common, place: "cantilever" });
  assert.notEqual(cantilever.checks.find((item) => item.clause === "3.2.7")?.state, "unchecked");
  assert.match(cantilever.notes.find((note) => note.clause === "3.2.7").text, /full load on one rib/);
  assert.ok(Math.abs(cantilever.shear.v - 2 * simple.shear.v) < 1e-9);
  const entered = designSlab({ ...common, place: "end-support", shear: 8 });
  const stress = entered.checks.find((item) => String(item.clause).startsWith("3.2.7"));
  assert.notEqual(stress.state, "unchecked");
  assert.match(stress.detail, /Shear stress/);
});

test("provided bars on a one-metre strip use the spacing rate, and a rib counts the bars that fit", () => {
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
    provided: { diameter: 12, spacing: 220 },
  });
  const rate = (1000 / 220) * barArea(12);
  const check = result.checks.find((item) => item.clause === "3.2.1(3)");
  assert.ok(Math.abs(rate - 514.1) < 0.1);
  assert.ok(Math.abs(result.flexure.designAst - 548.7) < 0.1);
  assert.ok(Math.abs(result.tension.area - rate) < 1e-6);
  assert.ok(result.tension.area < result.flexure.Ast);
  assert.ok(rate < 5 * barArea(12));
  assert.equal(check.pass, false);
  assert.equal(result.ok, false);
  const rib = designSlab({
    kind: "ribbed",
    h: 250,
    topping: 50,
    b: 125,
    ribSpacing: 600,
    span: 4000,
    cover: 25,
    place: "simple",
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
    shear: 5,
    provided: { diameter: 12, spacing: 50 },
  });
  assert.equal(rib.tension.count, 2);
  assert.ok(Math.abs(rib.tension.area - 2 * barArea(12)) < 1e-6);
  const crowded = designSlab({
    ...{
      kind: "ribbed",
      h: 250,
      topping: 50,
      b: 125,
      ribSpacing: 600,
      span: 4000,
      cover: 25,
      place: "simple",
      concreteGrade: 30,
      steelGrade: 460,
      finish: 1,
      imposed: 2.5,
      shear: 5,
    },
    provided: { diameter: 32, spacing: 30 },
  });
  assert.equal(crowded.tension.feasible, false);
  assert.equal(crowded.ok, false);
  assert.equal(crowded.checks.some((item) => item.clause === "3.1.8" && item.pass === false), true);
});

test("a load-factor slab fails clause 3.1.9(1) when span/overall depth exceeds Table 3.3", () => {
  const result = designSlab({
    kind: "one",
    h: 100,
    cover: 20,
    bar: 12,
    span: 8000,
    place: "simple",
    method: "load-factor",
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 1.5,
  });
  const check = result.checks.find((item) => item.clause === "3.1.9(1)");
  assert.equal(check.pass, false);
  assert.equal(check.actual, 80);
  assert.equal(check.basic, 30);
  assert.equal(check.allowed, 25.5);
  assert.match(check.detail, /3\.2\.6\(4\)/);
  assert.equal(result.ok, false);
  const within = designSlab({
    kind: "one",
    h: 200,
    cover: 20,
    bar: 12,
    span: 4000,
    place: "simple",
    method: "load-factor",
    concreteGrade: 30,
    steelGrade: 460,
    finish: 1,
    imposed: 2.5,
  });
  const allowed = within.checks.find((item) => item.clause === "3.1.9(1)");
  assert.equal(allowed.pass, true);
  assert.equal(allowed.basic, 30);
  assert.equal(allowed.allowed, 27);
  assert.equal(within.ok, true, within.checks.filter((item) => item.pass !== true).map((item) => item.detail).join(" "));
});

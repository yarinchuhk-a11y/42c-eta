import assert from "node:assert/strict";
import { test } from "node:test";
import { barArea, concreteShearStress, flexureSection } from "../../rc-beam/js/cop2013.js";
import { crackWidthAt, crackedSection, estimatedServiceStress } from "../../rc-beam/js/torsion-sls.js";
import {
  designSlab,
  oneWayActions,
  restrainedCoefficients,
  shearCoefficient,
  simplySupportedCoefficients,
  ultimateSlabLoad,
} from "./slab2013.js";

const LOAD = { qk: 1.5, gkFinish: 1 };

function close(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);
}

test("equations 6.26 and 6.27 reproduce Table 6.5", () => {
  const atOne = simplySupportedCoefficients(1);
  close(atOne.short, 0.0625, 1e-12, "square short");
  close(atOne.long, 0.0625, 1e-12, "square long");
  // (1.5)^4 / (8 (1 + (1.5)^4)) = 5.0625 / 48.5 = 0.10438; the table rounds to 0.104.
  const at15 = simplySupportedCoefficients(1.5);
  close(at15.short, (1.5 ** 4) / (8 * (1 + 1.5 ** 4)), 1e-12, "1.5 short");
  close(at15.long, (1.5 ** 2) / (8 * (1 + 1.5 ** 4)), 1e-12, "1.5 long");
  close(at15.short, 0.104, 0.0005, "table 6.5 short");
  close(at15.long, 0.046, 0.0005, "table 6.5 long");
});

test("Table 6.4 end span and the simply supported static moment", () => {
  // F = n l, M = 0.086 F l = 0.086 n l². l = 6 m, n = 12 kN/m².
  const end = oneWayActions("end-simple", 12, 6);
  close(end.sag, 0.086 * 12 * 36, 1e-12, "end sagging");
  close(end.hog, 0.086 * 12 * 36, 1e-12, "first interior hogging");
  close(end.shear, 0.6 * 12 * 6, 1e-12, "0.6F");
  const simple = oneWayActions("simple", 12, 6);
  close(simple.sag, 12 * 36 / 8, 1e-12, "wl2/8");
  close(simple.shear, 0.5 * 12 * 6, 1e-12, "wl/2");
});

test("Table 6.6 interior square panel and linear interpolation", () => {
  const square = restrainedCoefficients("interior", 1);
  close(square.shortPos, 0.024, 1e-12, "positive");
  close(square.shortNeg, 0.031, 1e-12, "negative");
  close(square.longPos, 0.024, 1e-12, "long positive");
  close(square.longNeg, 0.032, 1e-12, "long negative");
  // Halfway from 1.1 to 1.2: short negative (0.037 + 0.042) / 2 = 0.0395.
  const mid = restrainedCoefficients("interior", 1.15);
  close(mid.shortNeg, (0.037 + 0.042) / 2, 1e-12, "interpolated");
  assert.equal(shearCoefficient("interior", 1), 0.33);
});

test("Tables 6.5 to 6.7 stop at ly/lx = 2", () => {
  const result = designSlab({
    kind: "two-simple", h: 200, cover: 25, lx: 4000, ly: 9000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "ratio");
  assert.equal(check.pass, false);
  assert.equal(check.clause, "Table 6.5 / Table 6.6");
});

test("design load is 1.4 Gk + 1.6 Qk", () => {
  // sw = 24.5 × 0.200 = 4.9. Gk = 4.9 + 1.0 = 5.9. n = 1.4×5.9 + 1.6×1.5 = 10.66.
  const loads = ultimateSlabLoad({ h: 200, qk: 1.5, gkFinish: 1 });
  close(loads.selfWeight, 24.5 * 0.2, 1e-12, "self-weight");
  close(loads.gk, 5.9, 1e-12, "Gk");
  close(loads.n, 1.4 * 5.9 + 1.6 * 1.5, 1e-12, "n");
  const result = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  close(result.sag, loads.n * 4.5 ** 2 / 8, 1e-9, "moment uses n");
  close(result.shearForce, 0.5 * loads.n * 4.5, 1e-9, "shear uses n");
  const symbols = result.steps.filter((step) => step.group === "Loads").map((step) => step.symbol);
  assert.deepEqual(symbols, ["sw", "finishes", "Gk", "Qk", "n"]);
});

test("one-way slab: 200 mm, 4.5 m, T12, load from Qk and finishes", () => {
  // n from Table 2.1. M = n × 4.5² / 8. V = 0.5 × n × 4.5.
  // d = 200 − 25 − 6 = 169 mm. K is small, so z = 0.95d (equation 6.10).
  // As = M / (0.87 fy z).
  const loads = ultimateSlabLoad({ h: 200, ...LOAD });
  const M = loads.n * 4.5 ** 2 / 8;
  const d = 169;
  const z = 0.95 * d;
  const asReq = (M * 1e6) / (0.87 * 500 * z);
  const flex = flexureSection({ b: 1000, d, M, fcu: 35, fy: 500, betaB: 1 });
  close(flex.As, asReq, 0.05, "As");
  const result = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  close(result.sag, M, 1e-9, "moment");
  close(result.shearForce, 0.5 * loads.n * 4.5, 1e-9, "shear force");
  assert.equal(result.bottom.bars.diameter, 12);
  assert.equal(result.bottom.bars.spacing, 250);
  close(result.bottom.bars.area, (1000 * barArea(12)) / 250, 1e-6, "provided");
  // v = V / d on a 1 m strip. No links because v is below vc from Table 6.3.
  const vc = concreteShearStress(35, result.bottom.bars.area, 1000, d, false).vc;
  close(result.shear.v, result.shearForce / d, 1e-9, "v");
  close(result.shear.vc, vc, 1e-9, "vc");
  assert.ok(result.shear.v < vc);
  assert.equal(result.shear.region, "none");
  // fs = (2/3) fy (As,req / As,prov), βb = 1. Equation 7.2 at the soffit between bars.
  const As = result.bottom.bars.area;
  const fs = estimatedServiceStress(500, flex.As, As, 1);
  const cracked = crackedSection({ b: 1000, d, As, fcu: 35 });
  const acr = Math.hypot(result.bottom.bars.spacing / 2, 25 + 6) - 6;
  const width = crackWidthAt({
    b: 1000, h: 200, d, x: cracked.x, As, fs, aPrime: 200, acr, cmin: 25,
  });
  close(result.crack.fs, fs, 1e-6, "fs");
  close(result.crack.width, width.width, 1e-6, "crack width");
  assert.equal(result.crack.pass, true);
  const mOverBd2 = (M * 1e6) / (1000 * d * d);
  const factor = Math.min(2, 0.55 + (477 - fs) / (120 * (0.9 + mOverBd2)));
  close(result.deflection.allowable, 20 * factor, 1e-6, "allowable l/d");
  close(result.deflection.actual, 4500 / d, 1e-9, "l/d");
  assert.equal(result.deflection.pass, true);
  const crackCheck = result.checks.find((item) => item.id === "crack");
  assert.equal(crackCheck.clause, "7.2.3 / Table 7.1");
});

test("a projecting cantilever longer than 1200 mm is outside clause 9.4.1", () => {
  const result = designSlab({
    kind: "one", place: "cantilever", h: 175, cover: 25, lx: 1500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  const check = result.checks.find((item) => item.id === "cantilever-span");
  assert.equal(check.pass, false);
  assert.equal(check.clause, "9.4.1");
  assert.equal(result.ok, false);
});

test("calculation steps include flexure, shear, crack width and span/depth", () => {
  const result = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  const symbols = result.steps.map((step) => `${step.group}:${step.symbol}`);
  for (const expected of [
    "Loads:sw", "Loads:Gk", "Loads:Qk", "Loads:n",
    "Actions:Msag", "Actions:V", "Geometry:d",
    "Flexure, sagging lx:K", "Flexure, sagging lx:z", "Flexure, sagging lx:As,req",
    "Reinforcement:As,min", "Reinforcement:Sagging lx", "Reinforcement:Secondary",
    "Shear:v", "Shear:vc", "Shear:vmax",
    "Crack width:fs", "Crack width:w",
    "Deflection:l/d", "Deflection:allow",
  ]) {
    assert.ok(symbols.includes(expected), expected);
  }
  const loads = ultimateSlabLoad({ h: 200, ...LOAD });
  const moment = result.steps.find((step) => step.symbol === "Msag");
  close(moment.value, loads.n * 4.5 ** 2 / 8, 1e-9, "step moment");
  const steel = result.steps.find((step) => step.group === "Flexure, sagging lx" && step.symbol === "As,req");
  close(steel.value, result.bottom.flex.As, 1e-9, "step As");
});

test("continuous, cantilever and two-way steps follow the actions that were calculated", () => {
  const end = designSlab({
    kind: "one", place: "end-simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  assert.ok(end.steps.some((step) => step.symbol === "Msag" && step.clause === "Table 6.4"));
  assert.ok(end.steps.some((step) => step.symbol === "Mhog"));
  assert.ok(end.steps.some((step) => step.group === "Flexure, hogging lx" && step.symbol === "As,req"));

  const cantilever = designSlab({
    kind: "one", place: "cantilever", h: 175, cover: 25, lx: 1000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  assert.ok(cantilever.steps.some((step) => step.symbol === "Mhog"));
  assert.equal(cantilever.steps.some((step) => step.symbol === "Msag"), false);
  assert.ok(cantilever.steps.some((step) => step.group === "Flexure, hogging lx"));

  const two = designSlab({
    kind: "two-restrained", panel: "adjacent", h: 200, cover: 25, lx: 5000, ly: 6000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  for (const symbol of ["msx+", "msx−", "msy+", "msy−", "V"]) {
    assert.ok(two.steps.some((step) => step.symbol === symbol), symbol);
  }
  assert.ok(two.steps.some((step) => step.symbol === "As,corner" && step.clause === "6.1.3.3(e)"));
  const interior = designSlab({
    kind: "two-restrained", panel: "interior", h: 200, cover: 25, lx: 5000, ly: 6000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  });
  assert.equal(interior.steps.some((step) => step.symbol === "As,corner"), false);
  assert.ok(two.steps.some((step) => step.group.startsWith("Flexure, sagging ly")));

  const punched = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
    punchV: 250, punchA: 300, punchB: 300,
  });
  assert.ok(punched.steps.some((step) => step.group === "Punching" && step.symbol === "v,face"));
  assert.equal(end.steps.some((step) => step.group === "Punching"), false);
});

test("punching perimeters follow equations 6.42 and 6.43", () => {
  // 300 mm square patch, V = 250 kN, d = 169 mm.
  // u0 = 2(300+300) = 1200. Face stress = 250×10³ / (1200×169).
  // u at 1.5d = 2(300+300) + 12×169 = 3228.
  const result = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
    punchV: 250, punchA: 300, punchB: 300,
  });
  const d = 169;
  close(result.punching.face, 250e3 / (1200 * d), 1e-9, "face");
  close(result.punching.u, 2 * (300 + 300) + 12 * d, 1e-9, "perimeter");
  close(result.punching.v, 250e3 / ((2 * 600 + 12 * d) * d), 1e-9, "v at 1.5d");
  assert.ok(result.punching.v < result.punching.vc);
  assert.equal(result.punching.pass, true);
  const heavy = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
    punchV: 900, punchA: 300, punchB: 300,
  });
  assert.ok(heavy.punching.v > 2 * heavy.punching.vc);
  assert.equal(heavy.punching.pass, false);
  assert.equal(heavy.checks.find((item) => item.id === "punching").clause, "6.1.3.6 / 6.1.5.7");
});

function oneWaySlab(overrides = {}) {
  return {
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
    ...overrides,
  };
}

test("repeating the automatic slab bars still passes", () => {
  const auto = designSlab(oneWaySlab());
  assert.equal(auto.ok, true);
  const again = designSlab({
    ...oneWaySlab(),
    provided: {
      bottom: { diameter: auto.bottom.bars.diameter, spacing: auto.bottom.bars.spacing },
      distribution: { diameter: auto.distribution.diameter, spacing: auto.distribution.spacing },
    },
  });
  assert.equal(again.userProvided, true);
  assert.equal(again.ok, true, JSON.stringify(again.checks.filter((item) => !item.pass), null, 2));
  assert.equal(again.bottom.bars.diameter, auto.bottom.bars.diameter);
  assert.equal(again.bottom.bars.spacing, auto.bottom.bars.spacing);
  close(again.bottom.bars.area, auto.bottom.bars.area, 1e-6, "main area");
  close(again.bottom.d, auto.bottom.d, 1e-6, "d");
  close(again.crack.width, auto.crack.width, 1e-6, "crack");
  assert.equal(again.distribution.spacing, auto.distribution.spacing);
});

test("omitting the slab override keeps the automatic bars", () => {
  const auto = designSlab(oneWaySlab());
  const cleared = designSlab(oneWaySlab());
  assert.equal(cleared.userProvided, undefined);
  assert.equal(cleared.bottom.bars.spacing, auto.bottom.bars.spacing);
  assert.equal(cleared.distribution.spacing, auto.distribution.spacing);
  assert.equal(cleared.ok, auto.ok);
});

test("a closer main-bar spacing than the automatic choice still passes", () => {
  const result = designSlab({
    ...oneWaySlab(),
    provided: {
      bottom: { diameter: 12, spacing: 200 },
      distribution: { diameter: 12, spacing: 400 },
    },
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.bottom.bars.spacing, 200);
  close(result.bottom.bars.area, (1000 * barArea(12)) / 200, 1e-6, "closer bars");
  const steel = result.checks.find((item) => item.id === "bottom-steel");
  assert.equal(steel.pass, true);
});

test("main bars wider than the spacing limit fail", () => {
  const result = designSlab({
    ...oneWaySlab(),
    provided: {
      bottom: { diameter: 12, spacing: 300 },
      distribution: { diameter: 12, spacing: 400 },
    },
  });
  assert.equal(result.ok, false);
  const steel = result.checks.find((item) => item.id === "bottom-steel");
  assert.equal(steel.pass, false);
  assert.match(steel.detail, /exceeds the maximum|less than the required/);
});

test("secondary bars short of the minimum fail", () => {
  const result = designSlab({
    ...oneWaySlab(),
    provided: {
      bottom: { diameter: 12, spacing: 250 },
      distribution: { diameter: 10, spacing: 400 },
    },
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "distribution");
  assert.equal(check.pass, false);
  assert.match(check.detail, /less than the required|exceeds the maximum/);
});

test("each two-way bar set can be checked from its own size and spacing", () => {
  const input = {
    kind: "two-restrained", panel: "interior", h: 200, cover: 25, lx: 5000, ly: 6000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, ...LOAD,
  };
  const auto = designSlab(input);
  assert.equal(auto.ok, true);
  const again = designSlab({
    ...input,
    provided: {
      bottom: { diameter: auto.bottom.bars.diameter, spacing: auto.bottom.bars.spacing },
      top: { diameter: auto.top.bars.diameter, spacing: auto.top.bars.spacing },
      bottomLong: { diameter: auto.bottomLong.bars.diameter, spacing: auto.bottomLong.bars.spacing },
      topLong: { diameter: auto.topLong.bars.diameter, spacing: auto.topLong.bars.spacing },
    },
  });
  assert.equal(again.ok, true, JSON.stringify(again.checks.filter((item) => !item.pass), null, 2));
  const failed = designSlab({
    ...input,
    provided: {
      bottom: { diameter: 12, spacing: 250 },
      top: { diameter: 12, spacing: 250 },
      bottomLong: { diameter: 12, spacing: 400 },
      topLong: { diameter: 12, spacing: 250 },
    },
  });
  assert.equal(failed.ok, false);
  const check = failed.checks.find((item) => item.id === "bottom-long-steel");
  assert.equal(check.pass, false);
  assert.match(check.detail, /exceeds the maximum|less than the required/);
});

test("two-way shear uses each Table 6.7 edge and keeps the more adverse", () => {
  // Square three-short: βvy = 0.45 at the continuous short edge, βvx = 0.29.
  // The long-span support is checked with topLong and d of the inner layer.
  const three = designSlab({
    kind: "two-restrained", panel: "three-short", h: 200, cover: 25, lx: 5000, ly: 5000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 5, gkFinish: 2,
    provided: { topLong: { diameter: 16, spacing: 150 } },
  });
  assert.equal(three.shear.direction, "long-span support");
  assert.equal(three.shear.symbol, "βvy");
  assert.equal(three.shear.beta, 0.45);
  close(three.shear.d, three.topLong.d, 1e-6, "long-span d");
  close(three.shear.As, three.topLong.bars.area, 1e-6, "topLong");
  assert.ok(Math.abs(three.shear.d - three.bottom.d) > 1);
  assert.ok(Math.abs(three.shear.As - three.bottom.bars.area) > 1);
  close(three.shear.v, three.shear.V / three.shear.d, 1e-9, "v");
  const threeShear = three.checks.find((item) => item.id === "shear");
  assert.match(threeShear.detail, /Long-span support/);
  assert.match(threeShear.detail, /βvy = 0\.450/);

  const two = designSlab({
    kind: "two-restrained", panel: "two-long", h: 200, cover: 25, lx: 5000, ly: 5000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 5, gkFinish: 2,
  });
  assert.equal(two.shear.direction, "long-span support");
  assert.equal(two.shear.beta, 0.4);
  close(two.shear.d, two.topLong.d, 1e-6, "two-long d");
  close(two.shear.As, two.topLong.bars.area, 1e-6, "two-long As");
  assert.equal(shearCoefficient("three-short", 1), 0.45);
  assert.equal(shearCoefficient("two-long", 1), 0.4);

  const punched = designSlab({
    kind: "two-restrained", panel: "three-short", h: 200, cover: 25, lx: 5000, ly: 5000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 5, gkFinish: 2,
    punchV: 100, punchA: 300, punchB: 300,
  });
  const punchD = 100e3 / (2 * (300 + 300) * punched.punching.face);
  close(punchD, punched.bottom.d, 0.05, "punching keeps the present d");
  assert.ok(Math.abs(punchD - punched.shear.d) > 1);
});

test("cantilever top steel is spaced at 150 mm and is at least 10 mm", () => {
  const auto = designSlab({
    kind: "one", place: "cantilever", h: 150, cover: 25, lx: 1000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 1.5, gkFinish: 1,
  });
  assert.ok(auto.top.bars.spacing <= 150);
  assert.ok(auto.top.bars.diameter >= 10);
  assert.equal(auto.top.bars.spacing, 150);
  assert.equal(auto.checks.find((item) => item.id === "top-steel").pass, true);
  assert.equal(auto.checks.find((item) => item.id === "cantilever-steel").pass, true);

  const wide = designSlab({
    kind: "one", place: "cantilever", h: 150, cover: 25, lx: 1000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 1.5, gkFinish: 1,
    provided: { top: { diameter: 12, spacing: 200 } },
  });
  assert.equal(wide.checks.find((item) => item.id === "top-steel").pass, false);
  assert.equal(wide.checks.find((item) => item.id === "cantilever-steel").pass, false);
  assert.match(wide.checks.find((item) => item.id === "top-steel").detail, /200 mm/);
  assert.match(wide.checks.find((item) => item.id === "cantilever-steel").detail, /200 mm/);

  const small = designSlab({
    kind: "one", place: "cantilever", h: 150, cover: 25, lx: 1000,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 1.5, gkFinish: 1,
    provided: { top: { diameter: 8, spacing: 125 } },
  });
  assert.equal(small.checks.find((item) => item.id === "top-steel").pass, false);
  assert.equal(small.checks.find((item) => item.id === "cantilever-steel").pass, false);
});

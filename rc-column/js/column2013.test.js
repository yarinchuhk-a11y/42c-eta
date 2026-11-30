import assert from "node:assert/strict";
import test from "node:test";
import { barArea } from "../../rc-beam/js/cop2013.js";
import {
  axialCapacity,
  betaDeflection,
  betaEnd,
  biaxialBeta,
  bracedInitialMoment,
  designColumn,
  minimumEccentricity,
  sectionAtNeutralAxis,
  momentCapacity,
} from "./column2013.js";

function close(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);
}

const EXAMPLE = {
  b: 400, h: 400, cover: 40, linkDia: 10, hagg: 20,
  fcu: 35, fy: 500, fyv: 500, lo: 3200, n: 1200,
  mx2: 60, mx1: 20, my2: 25, my1: 0,
  xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
  xCurve: "single", yCurve: "single",
};

test("axial capacity follows equation 6.50", () => {
  const asc = 4 * barArea(20);
  const anc = 300 * 300 - asc;
  close(axialCapacity(300, 300, asc, 35, 500), 0.45 * 35 * anc + 0.87 * 500 * asc, 1e-6, "Nuz");
});

test("stress block at a chosen neutral axis matches Figure 6.1", () => {
  // 300 mm square, 4T20, d′ = 50 mm, x = 250 mm.
  // Block depth 0.9x = 225 mm. Concrete stress 0.45 fcu.
  // Compression steel yields because εs′ = 0.0035 × 200/250 > 0.87 fy / Es.
  const two = 2 * barArea(20);
  const bars = [{ y: 50, area: two }, { y: 250, area: two }];
  const sigma = 0.45 * 35;
  const cc = sigma * 300 * 225;
  const compression = (0.87 * 500 - sigma) * two;
  const result = sectionAtNeutralAxis({ width: 300, depth: 300, bars, fcu: 35, fy: 500, x: 250 });
  close(result.block, 225, 1e-9, "block");
  close(result.n, cc + compression, 1e-4, "N");
  close(result.m, cc * (150 - 112.5) + compression * (150 - 50), 1e-2, "M");
  const capacity = momentCapacity({ width: 300, depth: 300, bars, fcu: 35, fy: 500 }, result.n);
  close(capacity.m, result.m, 5e4, "capacity");
});

test("effective-height and biaxial coefficients are the tabulated values", () => {
  assert.equal(betaEnd(true, 1, 1), 0.75);
  assert.equal(betaEnd(true, 2, 2), 0.85);
  assert.equal(betaEnd(true, 3, 3), 1);
  assert.equal(betaEnd(false, 1, 1), 1.2);
  assert.equal(betaEnd(false, 4, 1), 2.2);
  assert.equal(betaEnd(false, 3, 3), null);
  assert.equal(betaEnd(true, 4, 1), null);
  close(betaDeflection(6000, 300), 0.2, 1e-12, "βa at le/b = 20");
  close(betaDeflection(9000, 300), 0.45, 1e-12, "βa at le/b = 30");
  close(biaxialBeta(0), 1, 1e-12, "β at 0");
  close(biaxialBeta(0.25), 0.71, 1e-12, "β midway");
  close(biaxialBeta(0.6), 0.3, 1e-12, "β at 0.6");
  close(biaxialBeta(0.8), 0.3, 1e-12, "β above 0.6");
  assert.equal(minimumEccentricity(500), 20);
  assert.equal(minimumEccentricity(200), 10);
  close(bracedInitialMoment(-40, 100), 44, 1e-12, "Mi");
  close(bracedInitialMoment(50, 100), 80, 1e-12, "single curvature");
});

test("the worked example is a short braced column with equation 6.57", () => {
  const result = designColumn(EXAMPLE);
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.short, true);
  assert.equal(result.input.x.beta, 0.8);
  close(result.input.x.le, 2560, 1e-9, "lex");
  close(result.input.x.ratio, 6.4, 1e-9, "lex/h");
  close(result.actions.x.design, 60, 1e-9, "Mx");
  close(result.actions.y.design, 25, 1e-9, "My");
  const ratio = (1200 * 1000) / (400 * 400 * 35);
  const beta = biaxialBeta(ratio);
  close(result.capacity.moment, 60 + beta * 25, 1e-6, "Mx'");
  assert.equal(result.capacity.axis, "x");
  assert.equal(result.steel.diameter, 12);
  assert.equal(result.steel.count, 12);
  assert.ok(result.steel.rho >= 0.008 && result.steel.rho <= 0.06);
  assert.ok(result.capacity.m / 1e6 > result.capacity.moment);
  const symbols = result.steps.map((step) => `${step.group}:${step.symbol}`);
  for (const expected of ["Effective height:lex", "Biaxial:Mx′", "Axial capacity:Nuz", "Flexure:Mcap", "Links:sv"]) {
    assert.ok(symbols.includes(expected), expected);
  }
});

test("a braced slender column uses equations 6.51 to 6.53", () => {
  const result = designColumn({
    b: 300, h: 300, cover: 35, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 6000, n: 400,
    mx2: 100, mx1: 40, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 2, yTop: 2, yBottom: 2,
    xCurve: "double",
  });
  assert.equal(result.ok, true);
  assert.equal(result.short, false);
  close(result.input.x.le, 0.85 * 6000, 1e-9, "le");
  close(result.actions.x.mi, 44, 1e-9, "Mi");
  close(result.actions.x.beta, (5100 / 300) ** 2 / 2000, 1e-12, "βa");
  close(result.actions.k, 1, 1e-9, "K");
  const madd = 400 * result.actions.x.beta * 300 / 1000;
  close(result.actions.x.madd, madd, 1e-6, "Madd");
  close(result.actions.x.design, 100, 1e-6, "end moment governs");
  assert.equal(result.actions.y.design, 0);
});

test("zero end moments are not taken below the minimum eccentricity", () => {
  const result = designColumn({
    ...EXAMPLE, n: 500, mx2: 0, mx1: 0, my2: 0, my1: 0,
  });
  assert.equal(result.ok, true);
  close(result.actions.x.design, 500 * 20 / 1000, 1e-9, "emin N");
  assert.equal(result.actions.y.design, 0);
  assert.equal(result.actions.emin.raised, "x");
});

test("members outside the column rules are refused", () => {
  const wall = designColumn({ ...EXAMPLE, h: 1700, b: 400 });
  assert.equal(wall.ok, false);
  assert.equal(wall.checks.find((item) => item.id === "wall").clause, "5.2.1.1(e) / 9.5");
  const ends = designColumn({ ...EXAMPLE, xBraced: "unbraced", xTop: 3, xBottom: 3 });
  assert.equal(ends.ok, false);
  assert.equal(ends.checks.find((item) => item.id === "beta").pass, false);
  const tall = designColumn({ ...EXAMPLE, lo: 25000 });
  assert.equal(tall.ok, false);
  assert.equal(tall.checks.find((item) => item.id === "clear-height").clause, "6.2.1.1(f)");
  const grade = designColumn({ ...EXAMPLE, fcu: 70 });
  assert.equal(grade.ok, false);
  assert.equal(grade.checks[0].id, "input");
});

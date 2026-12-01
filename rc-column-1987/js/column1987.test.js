import assert from "node:assert/strict";
import test from "node:test";
import { barArea } from "../../rc-beam-1987/js/cop1987.js";
import {
  axialCapacity,
  biaxialCapacity,
  designColumn,
  elasticColumnStresses,
  helicalCapacity,
  loadFactorUniaxial,
  placeBars,
  uncrackedStresses,
} from "./column1987.js";

test("equation (1) and the helical limit of equation (2)", () => {
  const steel = 4 * barArea(25);
  const capacity = axialCapacity({ breadth: 400, depth: 400, steelArea: steel, pcc: 7.5, psc: 175 });
  assert.ok(Math.abs(capacity - (7.5 * (160000 - steel) + 175 * steel)) < 1e-6);
  const tied = capacity;
  const limited = helicalCapacity({
    tiedCapacity: tied,
    coreConcrete: 90000,
    steelArea: steel,
    helixArea: 500,
    pcc: 7.5,
    psc: 175,
    concreteArea: 160000 - steel,
    grade: 30,
  });
  const coreTerms = Math.min(7.5 * 90000 + 185 * 500, 0.5 * 30 * (160000 - steel));
  assert.ok(Math.abs(limited - Math.max(tied, coreTerms + 175 * steel)) < 1e-4);
});

test("an uncracked column matches the transformed-section stresses at m = 15", () => {
  const bars = placeBars(4, 400, 400, 40, 8, 25);
  assert.equal(bars.length, 4);
  const axial = 800e3;
  const moment = 40e6;
  const stresses = uncrackedStresses({ breadth: 400, depth: 400, bars, axial, momentX: moment, momentY: 0 });
  const steel = 4 * barArea(25);
  const area = 160000 + 14 * steel;
  let inertia = (400 * 400 ** 3) / 12;
  for (const bar of bars) inertia += 14 * bar.area * bar.y ** 2;
  const expected = axial / area + (moment * 200) / inertia;
  assert.equal(stresses.cracked, false);
  assert.ok(Math.abs(stresses.concrete - expected) < 1e-6);
  assert.ok(stresses.concrete < 10);
});

test("equations (3) to (5) meet at the balanced eccentricity", () => {
  const result = loadFactorUniaxial({
    breadth: 400,
    overall: 400,
    d1: 340,
    d2: 60,
    ascHalf: 2 * barArea(25),
    steelArea: 4 * barArea(25),
    pcc: 7.5,
    psc: 175,
    pst: 230,
    axialCapacity: 1400e3,
    eccentricity: 0,
  });
  assert.ok(Math.abs(result.x - 595 / (700 + 1.8 * 230)) < 1e-12);
  const atBalance = loadFactorUniaxial({
    breadth: 400,
    overall: 400,
    d1: 340,
    d2: 60,
    ascHalf: 2 * barArea(25),
    steelArea: 4 * barArea(25),
    pcc: 7.5,
    psc: 175,
    pst: 230,
    axialCapacity: 1400e3,
    eccentricity: result.eb,
  });
  assert.ok(Math.abs(atBalance.compression - atBalance.pb) / atBalance.pb < 0.02);
  assert.ok(atBalance.eb > 0);
  const biaxial = biaxialCapacity(900e3, 800e3, 1400e3);
  assert.ok(Math.abs(1 / biaxial - (1 / 900e3 + 1 / 800e3 - 1 / 1400e3)) < 1e-12);
});

test("a short column with a working moment passes the elastic stresses and the 1% minimum", () => {
  const result = designColumn({
    b: 400,
    h: 400,
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 900,
    Mx: 40,
    My: 0,
    storey: 3200,
    ends: "fixed-fixed",
  });
  assert.equal(result.ok, true, result.checks.filter((check) => !check.pass).map((check) => check.detail).join(" "));
  assert.ok(result.axial.ratio >= 0.01);
  assert.ok(result.axial.ratio <= 0.08);
  assert.equal(result.steel.pst, 230);
  assert.notEqual(result.concrete.pcc, 35);
});

test("the cracked solver agrees with the uncracked stresses when the section is uncracked", () => {
  const bars = placeBars(4, 400, 400, 40, 8, 25);
  const direct = elasticColumnStresses({ breadth: 400, depth: 400, bars, axial: 800e3, momentX: 20e6, momentY: 10e6 });
  const closed = uncrackedStresses({ breadth: 400, depth: 400, bars, axial: 800e3, momentX: 20e6, momentY: 10e6 });
  assert.equal(direct.plane, "uncracked");
  assert.ok(Math.abs(direct.concrete - closed.concrete) < 1e-6);
});

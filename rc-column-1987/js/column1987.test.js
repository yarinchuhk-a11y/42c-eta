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

test("equation (3) is Pb = pcc b d1 X − Asc(pst − psc), and tension meets Pb at eb", () => {
  const breadth = 400;
  const overall = 400;
  const d1 = 340;
  const d2 = 60;
  const pcc = 7.5;
  const pst = 230;
  const psc = 175;
  const ascHalf = 4 * barArea(20);
  const steelArea = 8 * barArea(20);
  const x = 595 / (700 + 1.8 * pst);
  const pbPrinted = pcc * breadth * d1 * x - ascHalf * (pst - psc);
  const pbOldTerm = pcc * breadth * d1 * x - ascHalf * (psc - pcc);
  assert.ok(Math.abs(pbPrinted - pbOldTerm) > 1000);
  const rhs = pcc * breadth * d1 * d1 * x * (1 - x / 2) + ascHalf * psc * (d1 - d2);
  const eb = rhs / pbPrinted - (d1 - d2) / 2;
  const ratio = steelArea / (breadth * overall);
  const y = (ratio / 2) * ((pst - psc) / pcc);
  const rootTerm = 0.5 - eb / overall - y;
  const inside = rootTerm ** 2 + ratio * (psc / pcc) * ((d1 - d2) / overall) + y * ((2 * d1) / overall - y);
  const tensionPrinted = pcc * breadth * overall * (rootTerm + Math.sqrt(inside));
  assert.ok(Math.abs(tensionPrinted - pbPrinted) / pbPrinted < 1e-9);
  const atBalance = loadFactorUniaxial({
    breadth,
    overall,
    d1,
    d2,
    ascHalf,
    steelArea,
    pcc,
    psc,
    pst,
    axialCapacity: 1400e3,
    eccentricity: eb,
  });
  assert.ok(Math.abs(atBalance.pb - pbPrinted) < 1e-6);
  assert.ok(Math.abs(atBalance.x - x) < 1e-12);
  assert.ok(Math.abs(atBalance.eb - eb) < 1e-6);
  assert.ok(Math.abs(atBalance.tension - pbPrinted) / pbPrinted < 1e-9);
  assert.ok(Math.abs(atBalance.compression - pbPrinted) / pbPrinted < 1e-9);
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

test("a long column with Table 3.9 coefficient 0 does not pass as a short column", () => {
  const common = {
    b: 300,
    h: 300,
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 0,
    Mx: 5,
    My: 0,
    ends: "fixed-fixed",
    factor: 0.75,
    method: "elastic",
    provided: { diameter: 20, count: 4, linkDiameter: 8, linkSpacing: 200 },
  };
  const slender = designColumn({ ...common, storey: 22800 });
  assert.equal(slender.reduction.coefficient, 0);
  assert.equal(slender.ok, false);
  const moment = slender.checks.filter((check) => check.clause === "3.3.2(3)");
  assert.ok(moment.some((check) => check.pass === false && /coefficient is 0/.test(check.detail)));
  assert.ok(!moment.some((check) => /N\/1\.000/.test(check.detail)));
  const short = designColumn({ ...common, storey: 3000 });
  assert.equal(short.ok, true, short.checks.filter((check) => !check.pass).map((check) => check.detail).join(" "));
});

test("clause 3.3.2(4) compares face steel with the required tension area", () => {
  const result = designColumn({
    b: 400,
    h: 400,
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 10,
    Mx: 80,
    My: 80,
    storey: 3000,
    ends: "fixed-fixed",
    factor: 0.75,
    method: "load-factor",
    provided: { diameter: 20, count: 4, linkDiameter: 8, linkSpacing: 200 },
  });
  const check = result.checks.find((item) => item.clause === "3.3.2(4)");
  assert.equal(check.pass, false);
  assert.match(check.detail, /628 mm² against 1171 mm² of tension steel/);
  assert.match(result.notes.find((note) => note.clause === "3.3.2(4)").text, /does not state how to combine/);
  const face = 2 * barArea(20);
  assert.ok(face + 1 >= 1171 / 2);
  assert.ok(face + 1 < 1171);
});

test("blank or zero column geometry is not replaced by a hidden default", () => {
  const common = {
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 900,
    Mx: 40,
    storey: 3200,
  };
  const clearedBreadth = designColumn({ ...common, b: "", h: 400 });
  const zeroDepth = designColumn({ ...common, b: 400, h: 0 });
  const clearedStorey = designColumn({ ...common, b: 400, h: 400, storey: "" });
  for (const result of [clearedBreadth, zeroDepth, clearedStorey]) {
    assert.equal(result.ok, false);
    assert.match(result.input.error, /Blank or zero geometry is not a section/);
    assert.equal(result.arrangement, undefined);
  }
  assert.match(clearedBreadth.input.error, /breadth b/);
  assert.notEqual(clearedBreadth.input.b, 400);
  assert.match(zeroDepth.input.error, /depth h/);
  assert.match(clearedStorey.input.error, /storey height/);
  assert.notEqual(clearedStorey.input.storey, 3500);
  const zeroAxial = designColumn({ ...common, b: 400, h: 400, N: 0, Mx: 0 });
  assert.equal(zeroAxial.input.error, undefined);
});

test("clause 3.3.2(4) uses flexure when the axial load is zero", () => {
  const result = designColumn({
    b: 400,
    h: 400,
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 0,
    Mx: 200,
    My: 0,
    storey: 3200,
    ends: "fixed-fixed",
    factor: 0.75,
    method: "load-factor",
    provided: { diameter: 20, count: 8, linkDiameter: 8, linkSpacing: 200 },
  });
  const check = result.checks.find((item) => item.clause === "3.3.2(4)");
  assert.equal(check.pass, false);
  assert.match(check.detail, /flexure only/);
  assert.match(check.detail, /942 mm² against 3008 mm² of tension steel/);
  assert.doesNotMatch(check.detail, /171\.6 kN/);
  assert.equal(result.input.error, undefined);
});

test("clause 3.3.2(4) divides a flexure-only moment by the Table 3.9 coefficient", () => {
  const result = designColumn({
    b: 400,
    h: 400,
    cover: 40,
    linkDia: 8,
    concreteGrade: 30,
    steelGrade: 460,
    linkGrade: 250,
    N: 20,
    Mx: 20,
    My: 0,
    storey: 24000,
    ends: "fixed-fixed",
    factor: 0.75,
    method: "load-factor",
    provided: { diameter: 25, count: 4, linkDiameter: 8, linkSpacing: 200 },
  });
  assert.equal(result.reduction.coefficient, 0.2);
  const check = result.checks.find((item) => item.clause === "3.3.2(4)");
  assert.equal(check.pass, false);
  assert.match(check.detail, /flexure only/);
  assert.match(check.detail, /982 mm² against 1492 mm² of tension steel/);
  assert.match(check.detail, /coefficient 0\.200/);
  assert.doesNotMatch(check.detail, /276 mm²/);
});

test("the cracked solver agrees with the uncracked stresses when the section is uncracked", () => {
  const bars = placeBars(4, 400, 400, 40, 8, 25);
  const direct = elasticColumnStresses({ breadth: 400, depth: 400, bars, axial: 800e3, momentX: 20e6, momentY: 10e6 });
  const closed = uncrackedStresses({ breadth: 400, depth: 400, bars, axial: 800e3, momentX: 20e6, momentY: 10e6 });
  assert.equal(direct.plane, "uncracked");
  assert.ok(Math.abs(direct.concrete - closed.concrete) < 1e-6);
});

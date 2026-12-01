import assert from "node:assert/strict";
import test from "node:test";
import {
  TABLE_3_1,
  TABLE_3_2,
  TABLE_3_3,
  TABLE_3_5,
  TABLE_3_6,
  TABLE_3_7,
  anchorageLength,
  barArea,
  columnReductionCoefficient,
  concreteStresses,
  designBeam,
  designElasticFlexure,
  designLoadFactorFlexure,
  elasticNeutralAxis,
  elasticStresses,
  flangeMomentFactor,
  hookAllowance,
  localBondStress,
  nominalShearRatio,
  selfWeightKnM2,
  shearRequirement,
  slenderBeamCoefficient,
  spanDepthFactor,
  steelStresses,
  torsionalShearStress,
  torsionReinforcement,
} from "./cop1987.js";

const TABLE_3_8 = {
  1: [0.25, 0.25, 0.25, 0.25, 0.25, 0.25],
  2: [0.25, 0.22, 0.2, 0.185, 0.175, 0.125],
  4: [0.25, 0.2, 0.17, 0.15, 0.14, 0.062],
  6: [0.25, 0.195, 0.165, 0.14, 0.125, 0.042],
  8: [0.25, 0.19, 0.16, 0.135, 0.12, 0.031],
  Infinity: [0.25, 0.185, 0.145, 0.12, 0.1, 0],
};

test("Table 3.1 and Table 3.2 are the grades printed in the Code", () => {
  assert.deepEqual(TABLE_3_1[30], { pcc: 7.5, pcb: 10, pv: 0.87, pt: 0.18, pba: 1, pbl: 1.47 });
  assert.deepEqual(TABLE_3_1[20], { pcc: 5, pcb: 6.7, pv: 0.67, pt: 0.16, pba: 0.8, pbl: 1.2 });
  assert.deepEqual(TABLE_3_1[45], { pcc: 11.3, pcb: 15, pv: 0.9, pt: 0.21, pba: 1, pbl: 1.5 });
  assert.equal(TABLE_3_2[250].pst, 140);
  assert.equal(TABLE_3_2[250].psv, 140);
  assert.equal(TABLE_3_2[250].psc, 125);
  assert.equal(TABLE_3_2[460].pst, 230);
  assert.equal(TABLE_3_2[460].psv, 175);
  assert.equal(TABLE_3_2[460].psc, 175);
  assert.equal(TABLE_3_2[500], undefined);
});

test("clause 3.1.6 caps the wind increase in reinforcement at 250 N/mm²", () => {
  const steel = steelStresses(460, { wind: true });
  assert.equal(steel.pst, 250);
  assert.ok(Math.abs(steel.psv - 218.75) < 1e-9);
  const concrete = concreteStresses(30, { wind: true, deformed: true });
  assert.equal(concrete.pcb, 12.5);
  assert.equal(concrete.pba, 1.25 * 1.25);
});

test("clause 3.1.9 reduces the Table 3.3 ratio for high stresses", () => {
  assert.equal(TABLE_3_3["beam-simple"], 20);
  assert.equal(TABLE_3_3["beam-continuous"], 25);
  assert.equal(TABLE_3_3["slab-one-simple"], 30);
  assert.equal(TABLE_3_3["slab-two-continuous"], 40);
  assert.equal(TABLE_3_3["slab-cantilever"], 12);
  assert.equal(spanDepthFactor(140, 10), 1);
  assert.equal(spanDepthFactor(141, 10), 0.9);
  assert.equal(spanDepthFactor(140, 10.1), 0.9);
  assert.equal(spanDepthFactor(141, 10.1), 0.85);
});

test("Table 3.4 and Table 3.9 interpolate and stop at the printed end", () => {
  assert.equal(slenderBeamCoefficient(30).coefficient, 1);
  assert.equal(slenderBeamCoefficient(45).coefficient, 0.625);
  assert.equal(slenderBeamCoefficient(60).coefficient, 0.25);
  assert.equal(slenderBeamCoefficient(61).coefficient, null);
  assert.equal(columnReductionCoefficient(15).coefficient, 1);
  assert.equal(columnReductionCoefficient(18).coefficient, 0.9);
  assert.ok(Math.abs(columnReductionCoefficient(33).coefficient - 0.4) < 1e-12);
  assert.ok(Math.abs(columnReductionCoefficient(37.5).coefficient - 0.325) < 1e-12);
  assert.equal(columnReductionCoefficient(57).coefficient, 0);
  assert.equal(columnReductionCoefficient(58).coefficient, null);
});

test("clause 3.2.6 reproduces Table 3.8 from the printed formula", () => {
  const depthRatios = [2, 3, 4, 5, 6, 1000];
  for (const [breadthRatio, row] of Object.entries(TABLE_3_8)) {
    depthRatios.forEach((depthRatio, index) => {
      const flange = 1000;
      const rib = breadthRatio === "Infinity" ? 0.0001 : flange / Number(breadthRatio);
      const d = 1000;
      const ds = d / depthRatio;
      const factor = flangeMomentFactor(flange, rib, d, ds);
      assert.ok(Math.abs(factor - row[index]) <= 0.005, `${breadthRatio} at d/ds ${depthRatio}: ${factor} vs ${row[index]}`);
    });
  }
});

test("clause 3.2.6 rectangular lever arm and concrete limit", () => {
  const b = 300;
  const d = 500;
  const pcb = 10;
  const pst = 230;
  const moment = 80e6;
  const result = designLoadFactorFlexure({ b, d, d2: 50, moment, pcb, pst, psc: 175, compressionCapArea: b * 550 });
  assert.equal(result.mode, "single");
  const tension = result.Ast * pst;
  const lever = d - (3 * tension) / (4 * b * pcb);
  assert.ok(Math.abs(result.lever - lever) < 1e-6);
  assert.ok(Math.abs(tension * lever - moment) / moment < 1e-6);
  assert.ok(result.lever > 0.75 * d);
  const concreteLimit = (pcb / 4) * b * d * d;
  const over = designLoadFactorFlexure({ b, d, d2: 50, moment: concreteLimit + 20e6, pcb, pst, psc: 175, compressionCapArea: b * 600 });
  assert.equal(over.mode, "double");
  const pscUsed = Math.min(175, 390 * (1 - 50 / (d / 2)));
  assert.equal(over.pscUsed, pscUsed);
  const resisted = concreteLimit + over.Asc * pscUsed * (d - 50);
  assert.ok(Math.abs(resisted - (concreteLimit + 20e6)) < 1);
  const concreteForce = (pcb * b * d) / 3;
  assert.ok(Math.abs(over.Ast * pst - (concreteForce + over.Asc * pscUsed)) < 1e-4);
});

test("elastic neutral axis follows m = 15 and plane sections", () => {
  const b = 300;
  const d = 540;
  const Ast = 3 * barArea(20);
  const m = 15;
  const n = elasticNeutralAxis({ b, d, Ast, m });
  const residual = (b / 2) * n * n - m * Ast * (d - n);
  assert.ok(Math.abs(residual) < 1e-4);
  const moment = 100e6;
  const stresses = elasticStresses({ b, d, Ast, m }, moment);
  const inertia = (b * n ** 3) / 3 + m * Ast * (d - n) ** 2;
  assert.ok(Math.abs(stresses.fc - (moment * n) / inertia) < 1e-6);
  assert.ok(Math.abs(stresses.fs - m * stresses.fc * (d - n) / n) < 1e-6);
  const designed = designElasticFlexure({
    b, d, d2: 45, moment, pcb: 10, pst: 230, psc: 175, compressionCapArea: b * 600,
  });
  assert.equal(designed.mode, "single");
  assert.ok(designed.fs <= 230 + 1e-6);
  assert.ok(designed.fc <= 10 + 1e-6);
});

test("shear and torsion use the printed section formulae", () => {
  const shear = shearRequirement({
    shearForce: 150000,
    breadth: 300,
    effectiveDepth: 500,
    pv: 0.87,
    psv: 175,
    shearGrade: 460,
  });
  assert.ok(Math.abs(shear.v - 150000 / (300 * 500)) < 1e-12);
  assert.equal(shear.mode, "full");
  assert.ok(Math.abs(shear.asvPerS - 150000 / (175 * 500)) < 1e-12);
  const half = shearRequirement({
    shearForce: 100000,
    breadth: 300,
    effectiveDepth: 500,
    pv: 0.87,
    psv: 175,
    shearGrade: 460,
  });
  assert.equal(half.mode, "half");
  assert.ok(Math.abs(half.asvPerS - (0.5 * 100000) / (175 * 500)) < 1e-12);
  assert.equal(nominalShearRatio(250), 0.002);
  assert.equal(nominalShearRatio(460), 0.0012);
  const full = shearRequirement({
    shearForce: 200000,
    breadth: 300,
    effectiveDepth: 500,
    pv: 0.87,
    psv: 140,
    shearGrade: 250,
    concreteShearIgnored: true,
  });
  assert.equal(full.mode, "full");
  assert.ok(Math.abs(full.asvPerS - 200000 / (140 * 500)) < 1e-12);
  const vt = torsionalShearStress(20e6, 300, 600);
  assert.ok(Math.abs(vt - (2 * 20e6) / (300 ** 2 * (600 - 100))) < 1e-9);
  const torsion = torsionReinforcement({ torsion: 20e6, A: 240, B: 540, psv: 175, pst: 230 });
  assert.ok(Math.abs(torsion.asvPerS - 20e6 / (0.8 * 240 * 540 * 175)) < 1e-12);
  assert.ok(Math.abs(torsion.Atl - torsion.asvPerS * (175 / 230) * (240 + 540)) < 1e-8);
});

test("Table 3.5 and bond lengths keep the printed denominators", () => {
  assert.equal(TABLE_3_5["end-middle"].dead, 1 / 12);
  assert.equal(TABLE_3_5["end-middle"].imposed, 1 / 10);
  assert.equal(TABLE_3_5["end-support"].dead, -1 / 10);
  assert.equal(TABLE_3_5["end-support"].imposed, -1 / 9);
  assert.equal(TABLE_3_5["interior-middle"].dead, 1 / 24);
  assert.equal(TABLE_3_5["interior-middle"].imposed, 1 / 12);
  assert.equal(TABLE_3_5["interior-support"].imposed, -1 / 9);
  assert.equal(TABLE_3_6.ax[0], 0.062);
  assert.equal(TABLE_3_6.ay[9], 0.014);
  assert.equal(TABLE_3_7.interior.negative.bx[0], 0.033);
  assert.equal(TABLE_3_7["four-edges"].positive.by, 0.05);
  assert.equal(TABLE_3_7["two-long"].negative.by, 0.056);
  assert.equal(TABLE_3_7["two-short"].negative.by, null);
  assert.ok(Math.abs(anchorageLength(20, 230, 1) - (20 * 230) / 4) < 1e-9);
  assert.ok(Math.abs(anchorageLength(20, 175, 1, false) - (20 * 175) / 5) < 1e-9);
  assert.equal(hookAllowance(20, 180), 16 * 20);
  assert.equal(hookAllowance(20, 90), 8 * 20);
  assert.ok(Math.abs(localBondStress(100000, 500, 20, 3) - 100000 / (500 * 3 * Math.PI * 20)) < 1e-9);
});

test("self-weight uses 2400 kg/m³ from clause 2.2", () => {
  assert.ok(Math.abs(selfWeightKnM2(200) - (2400 * 9.81 * 200) / 1e6) < 1e-12);
});

test("a rectangular beam at grade 30 and Grade 460/425 meets the working-stress checks", () => {
  const result = designBeam({
    b: 300,
    h: 600,
    cover: 25,
    linkDia: 10,
    hagg: 20,
    concreteGrade: 30,
    steelGrade: 460,
    shearGrade: 460,
    M: 120,
    V: 80,
    span: 6000,
    support: "continuous",
  });
  assert.equal(result.ok, true);
  assert.equal(result.method, "elastic");
  assert.ok(result.service.fs <= 230);
  assert.ok(result.service.fc <= 10);
  assert.ok(result.shear.v <= 0.87 * 3.5);
  assert.equal(result.materials.main.pst, 230);
  assert.notEqual(result.materials.main.pst, 500);
});

test("too little tension steel fails the permissible tensile stress", () => {
  const result = designBeam({
    b: 300,
    h: 600,
    cover: 25,
    linkDia: 10,
    hagg: 20,
    concreteGrade: 30,
    steelGrade: 460,
    shearGrade: 460,
    M: 120,
    V: 40,
    span: 6000,
    provided: {
      tension: { diameter: 12, count: 2 },
      links: { diameter: 8, spacing: 200, legs: 2 },
    },
  });
  assert.equal(result.ok, false);
  assert.ok(result.checks.some((check) => check.clause === "3.1.5" && check.pass === false));
});

test("Grade 500 is rejected because it is not in Table 3.2", () => {
  const result = designBeam({ b: 300, h: 600, cover: 25, concreteGrade: 30, steelGrade: 500, M: 10, V: 10 });
  assert.equal(result.ok, false);
});

test("a zero breadth or depth is not a section", () => {
  const result = designBeam({ b: 0, h: 300, cover: 25, M: 40, V: 20 });
  assert.equal(result.ok, false);
  assert.match(result.input.error, /positive breadth and overall depth/);
});

test("a load-factor beam fails clause 3.1.9(1) when span/overall depth exceeds Table 3.3", () => {
  const result = designBeam({
    b: 300,
    h: 300,
    cover: 25,
    linkDia: 10,
    concreteGrade: 30,
    steelGrade: 460,
    shearGrade: 460,
    M: 40,
    V: 20,
    span: 12000,
    support: "continuous",
    method: "load-factor",
  });
  const check = result.checks.find((item) => item.clause === "3.1.9(1)");
  assert.equal(check.pass, false);
  assert.equal(check.actual, 40);
  assert.equal(check.basic, 25);
  assert.equal(check.allowed, 21.25);
  assert.match(check.detail, /fs 195\.9/);
  assert.match(check.detail, /fc 10\.71/);
  assert.match(check.detail, /3\.2\.6\(4\)/);
  assert.equal(result.ok, false);
  assert.deepEqual(result.checks.filter((item) => item.pass === false).map((item) => item.clause), ["3.1.9(1)"]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { barArea, designBeam } from "./cop2013.js";
import {
  crackedSection,
  crackWidthAt,
  designCrackWidth,
  elasticModulus,
  estimatedServiceStress,
  linkCentreDimensions,
  spanDepthCheck,
  suggestTorsionBars,
  torsionLinkDemand,
  torsionLongitudinalArea,
  torsionStressLimits,
  torsionalShearStress,
} from "./torsion-sls.js";

function close(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

const OFFICE = {
  b: 300,
  h: 600,
  cover: 30,
  linkDia: 10,
  tensionBar: 25,
  compressionBar: 20,
  hagg: 20,
  fcu: 35,
  fy: 500,
  fyv: 500,
  M: 250,
  V: 180,
  support: "simple",
};

test("equation 6.65 and Table 6.17 for a 300 × 600 beam with T = 30 kNm", () => {
  // hmax = 600, hmin = 300.
  // vt = 2 × 30×10^6 / (300² × (600 − 300/3)) = 60×10^6 / 45×10^6 = 4/3.
  const stress = torsionalShearStress(300, 600, 30);
  close(stress.vt, 4 / 3, 1e-12, "vt");
  // vt,min = 0.067√35 = 0.396377, vtu = 0.8√35 = 4.732864.
  const limits = torsionStressLimits(35);
  close(limits.vtMin, 0.067 * Math.sqrt(35), 1e-12, "vt,min");
  close(limits.vtu, 0.8 * Math.sqrt(35), 1e-12, "vtu");
  assert.ok(stress.vt > limits.vtMin);
  // x1 = 300 − 2×30 − 10 = 230, y1 = 600 − 60 − 10 = 530 < 550.
  const box = linkCentreDimensions(300, 600, 30, 10);
  assert.equal(box.x1, 230);
  assert.equal(box.y1, 530);
  const vtCap = limits.vtu * box.y1 / 550;
  assert.ok(stress.vt < vtCap);
  // Asv/sv = 30×10^6 / (0.8 × 230 × 530 × 0.87 × 500) = 0.707194.
  const demand = torsionLinkDemand({ T: 30, x1: 230, y1: 530, fy: 500, fyv: 500 });
  close(demand.asvPerS, 30e6 / (0.8 * 230 * 530 * 0.87 * 500), 1e-12, "Asv/sv");
  assert.equal(demand.spacingLimit, 200);
});

test("T = 30 kNm adds the shear and torsion link demands on the same cage, clause 6.3.6", () => {
  const plain = designBeam(OFFICE);
  assert.equal(plain.links.text, "2-leg T10 @ 400 mm");
  assert.equal(plain.torsion, null);
  const result = designBeam({ ...OFFICE, T: 30 });
  const shear = result.shear.asvPerS;
  const torsion = result.torsion.asvPerS;
  // Shear is about 0.286 mm²/mm. Equation 6.67 torsion is about 0.707 mm²/mm.
  // Clause 6.3.6: torsion steel is additional. For a 2-leg cage the two legs
  // are the outer legs, so they must provide the sum, about 0.993 mm²/mm.
  // 2-leg T10 @ 200 mm gives 2 × 78.54 / 200 = 0.785, which beats each demand
  // on its own and fails this test.
  const twoLegAt200 = (2 * barArea(10)) / 200;
  const outerRequired = torsion + shear * (2 / 2);
  assert.ok(twoLegAt200 < outerRequired, "2-leg T10 @ 200 mm is short of the sum");
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.links.text, "2-leg T10 @ 150 mm");
  close(result.links.outerAsvPerS, (2 * barArea(10)) / 150, 1e-9, "outer Asv/sv");
  assert.ok(result.links.outerAsvPerS + 1e-9 >= outerRequired);
  assert.ok(result.links.asvPerS + 1e-9 >= shear);
  // Equation 6.68 uses the provided two-outer Asv/sv: 1.0472 × (230 + 530).
  const asLong = torsionLongitudinalArea(result.links.outerAsvPerS, 230, 530, 500, 500);
  close(result.torsion.asLong, asLong, 1e-6, "As,t");
  close(asLong, ((2 * barArea(10)) / 150) * 760, 1e-6, "As,t arithmetic");
  const bars = suggestTorsionBars(asLong, 230, 530);
  assert.equal(bars.count, 6);
  assert.equal(bars.diameter, 16);
  close(shear, plain.shear.asvPerS, 1e-9, "shear Asv/s unchanged");
  const linksCheck = result.checks.find((item) => item.id === "links");
  assert.equal(linksCheck.pass, true);
  assert.equal(linksCheck.clause, "Table 6.2 / 6.3.6");
  const torsionLinks = result.checks.find((item) => item.id === "torsion-links");
  assert.equal(torsionLinks.pass, true);
});

test("vt below vt,min does not change the shear links, clause 6.3.5", () => {
  // T = 5 kNm gives vt = (5/30)×4/3 = 0.2222 < 0.067√35.
  const result = designBeam({ ...OFFICE, T: 5 });
  close(result.torsion.vt, (5 / 30) * (4 / 3), 1e-12, "vt");
  assert.ok(result.torsion.vt < result.torsion.vtMin);
  assert.equal(result.links.spacing, 400);
  const check = result.checks.find((item) => item.id === "torsion-reinforcement");
  assert.equal(check.pass, true);
});

test("v + vt above vtu fails clause 6.3.4 and extra links cannot remove it", () => {
  // T = 90 kNm gives vt = 3×4/3 = 4. v is about 1.096, so v + vt is about 5.096.
  // vtu = 0.8√35 = 4.733.
  const result = designBeam({ ...OFFICE, T: 90 });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "torsion-stress");
  assert.equal(check.pass, false);
  assert.ok(result.shear.v + result.torsion.vt > torsionStressLimits(35).vtu);
});

test("equation 7.1 crack width for the 300 × 600 beam with 3T25", () => {
  // d = 547.5 mm, As,prov = 3T25 = 1472.62 mm², As,req = 1163.53 mm².
  // Table 7.4 note 2 with βb = 1: fs = (2/3)×500×(1163.525/1472.622) = 263.368 N/mm².
  const asProv = 3 * barArea(25);
  const asReq = 1163.5251;
  const fs = estimatedServiceStress(500, asReq, asProv, null);
  close(fs, (2 / 3) * 500 * (asReq / asProv), 1e-9, "fs");
  // Ec = 3.46√35 + 3.21 = 23.680 kN/mm². Half of that is used for crack strains.
  close(elasticModulus(35), 3.46 * Math.sqrt(35) + 3.21, 1e-12, "Ec");
  const section = crackedSection({ b: 300, d: 547.5, As: asProv, fcu: 35 });
  const coverToSteel = 40;
  const centres = [52.5, 150, 247.5];
  const pitch = centres[1] - centres[0];
  const acr = Math.hypot(pitch / 2, coverToSteel + 12.5) - 12.5;
  const atBetween = crackWidthAt({
    b: 300, h: 600, d: 547.5, x: section.x, As: asProv, fs,
    aPrime: 600, acr, cmin: coverToSteel,
  });
  const width = designCrackWidth({
    b: 300, h: 600, d: 547.5, x: section.x, As: asProv, fs, fy: 500,
    coverToSteel, diameter: 25, count: 3, limit: 0.3,
  });
  assert.equal(width.point, "soffit between bars");
  close(width.width, atBetween.width, 1e-9, "governing width");
  assert.ok(width.width > 0.2 && width.width < 0.3);
  assert.equal(width.pass, true);
  const beam = designBeam(OFFICE);
  close(beam.crack.width, width.width, 0.002, "designBeam width");
  close(beam.crack.fs, fs, 0.5, "designBeam fs");
  assert.equal(beam.crack.pass, true);
});

test("a service moment replaces the Table 7.4 stress estimate", () => {
  const estimated = designBeam(OFFICE);
  const stated = designBeam({ ...OFFICE, Ms: 150 });
  assert.equal(stated.crack.fsBasis, "service moment");
  assert.ok(stated.crack.fs < estimated.crack.fs);
  assert.ok(stated.crack.width < estimated.crack.width);
  assert.equal(stated.crack.pass, true);
});

test("Table 7.1 water-retaining limit is 0.2 mm", () => {
  const result = designBeam({ ...OFFICE, crackCase: "water" });
  assert.equal(result.crack.limit, 0.2);
  assert.equal(result.crack.pass, false);
  assert.ok(result.crack.width > 0.2);
});

test("clause 7.3.4 span/effective depth for a simply supported 7.5 m beam", () => {
  // fs = 263.368 N/mm², M/bd² = 250×10^6 / (300 × 547.5²) = 2.78004.
  // Factor = 0.55 + (477 − fs) / (120 × (0.9 + M/bd²)) = 1.03376 ≤ 2.
  // Compression factor = 1. Basic ratio 20. Allowable 20.675. l/d = 7500/547.5 = 13.699.
  const fs = 263.3682073382124;
  const mOverBd2 = 250e6 / (300 * 547.5 * 547.5);
  const factor = Math.min(2, 0.55 + (477 - fs) / (120 * (0.9 + mOverBd2)));
  const check = spanDepthCheck({
    span: 7500, d: 547.5, b: 300, support: "simple", M: 250, fs, asPrime: 0,
  });
  close(check.factorTension, factor, 1e-9, "tension factor");
  close(check.allowable, 20 * factor, 1e-9, "allowable");
  close(check.actual, 7500 / 547.5, 1e-12, "l/d");
  assert.equal(check.pass, true);
  const beam = designBeam({ ...OFFICE, span: 7500 });
  assert.equal(beam.deflection.pass, true);
  close(beam.deflection.allowable, check.allowable, 0.02, "beam allowable");
  const deflection = beam.checks.find((item) => item.id === "deflection");
  assert.equal(deflection.pass, true);
});

test("a cantilever longer than 10 m is not covered by Table 7.3", () => {
  const result = designBeam({ ...OFFICE, span: 12000, support: "cantilever" });
  const check = result.checks.find((item) => item.id === "deflection");
  assert.equal(check.pass, false);
  assert.equal(check.clause, "7.3.4.3");
  assert.equal(result.deflection.code, "cantilever-long");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  alphaMin,
  barArea,
  concreteShearStress,
  countForCentreSpacing,
  designBeam,
  durabilityCover,
  epsilonCu,
  flexureSection,
  longitudinalLimits,
  resolveRedistribution,
  shearSection,
  spacingFieldFromCount,
} from "./cop2013.js";

/**
 * Expected values below were worked from the cited clauses, independently of
 * the module: K = M/(fcu b d²), z from eq 6.10 or 6.13, x = (d−z)/s,
 * As = M/(0.87 fy z), and As′ from eq 6.15 or Figure 3.9 when compression
 * steel has not reached 0.87 fy. Shear uses Table 6.3 Note 2 and Table 6.2.
 * Moments are in kNm, lengths in mm, strengths in N/mm².
 */

const TABLE_63 = {
  0.15: [0.45, 0.43, 0.41, 0.4, 0.39, 0.38, 0.36, 0.34],
  0.25: [0.53, 0.51, 0.49, 0.47, 0.46, 0.45, 0.43, 0.4],
  0.5: [0.67, 0.64, 0.62, 0.6, 0.58, 0.56, 0.54, 0.5],
  0.75: [0.77, 0.73, 0.71, 0.68, 0.66, 0.65, 0.62, 0.57],
  1: [0.84, 0.81, 0.78, 0.75, 0.73, 0.71, 0.68, 0.63],
  1.5: [0.97, 0.92, 0.89, 0.86, 0.83, 0.81, 0.78, 0.72],
  2: [1.06, 1.02, 0.98, 0.95, 0.92, 0.89, 0.86, 0.8],
  3: [1.22, 1.16, 1.12, 1.08, 1.05, 1.02, 0.98, 0.91],
};
const TABLE_63_DEPTHS = [125, 150, 175, 200, 225, 250, 300, 400];

function close(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
}

test("Table 6.3 Note 2 reproduces the published vc values at fcu = 25", () => {
  for (const [ratioText, row] of Object.entries(TABLE_63)) {
    const ratio = Number(ratioText);
    row.forEach((published, index) => {
      const d = TABLE_63_DEPTHS[index];
      const As = (ratio / 100) * 1000 * d;
      const result = concreteShearStress(25, As, 1000, d, true);
      close(result.vc, published, 0.01, `100As/bd=${ratio}, d=${d}`);
    });
  }
});

test("singly reinforced section, eq 6.7 to 6.12, redistribution not exceeding 10%", () => {
  // b = 300, d = 550, fcu = 35 ≤ 45 so K′ = 0.156 and x = (d−z)/0.45.
  // M = 200 kNm.
  // K = 200e6 / (300 × 550² × 35) = 0.06296734
  // z = 550 [0.5 + √(0.25 − K/0.9)] = 508.36876 mm < 0.95d
  // x = (550 − z) / 0.45 = 92.51386 mm < 0.5d
  // As = 200e6 / (0.87 × 500 × z) = 904.4028 mm²
  const result = flexureSection({ b: 300, d: 550, dPrime: 50, M: 200, fcu: 35, fy: 500, betaB: null });
  assert.equal(result.mode, "single");
  assert.equal(result.kPrime, 0.156);
  close(result.K, 0.06296734, 1e-7, "K");
  close(result.z, 508.36876, 0.01, "z");
  close(result.x, 92.51386, 0.01, "x");
  close(result.As, 904.4028, 0.02, "As");
  assert.equal(result.AsPrime, 0);
  assert.ok(result.x < result.xLimit);
});

test("blank βb, βb = 1 and βb = 0.95 all use the not-exceeding-10% K′", () => {
  for (const betaB of [null, 1, 0.95]) {
    const limits = resolveRedistribution(35, betaB);
    assert.equal(limits.kPrime, 0.156);
    assert.equal(limits.xLimitRatio, 0.5);
    assert.equal(limits.exceeds, false);
  }
  const atBoundary = resolveRedistribution(50, 0.9);
  assert.equal(atBoundary.kPrime, 0.12);
  assert.equal(atBoundary.exceeds, false);
});

test("doubly reinforced section with compression steel at 0.87 fy, eq 6.13 to 6.16", () => {
  // b = 300, d = 500, d′ = 60, fcu = 35, fy = 500, M = 500 kNm.
  // K = 0.19047619 > K′ = 0.156.
  // z = 500 [0.5 + √(0.25 − 0.156/0.9)] = 388.44373 mm
  // x = (500 − z) / 0.45 = 247.90282 mm; d′/x = 0.242 < 0.3786 so fs′ = 0.87 fy
  // As′ = 472.8318 mm², As = 2896.2955 mm²
  const result = flexureSection({ b: 300, d: 500, dPrime: 60, M: 500, fcu: 35, fy: 500 });
  assert.equal(result.mode, "double");
  assert.equal(result.compressionYields, true);
  close(result.K, 0.19047619, 1e-7, "K");
  close(result.z, 388.44373, 0.01, "z");
  close(result.x, 247.90282, 0.02, "x");
  close(result.fsPrime, 435, 1e-6, "fs'");
  close(result.AsPrime, 472.8318, 0.02, "As'");
  close(result.As, 2896.2955, 0.05, "As");
});

test("compression steel stress from Figure 3.9 when d′/x exceeds the yield limit", () => {
  // b = 300, d = 400, d′ = 120, fcu = 35, M = 350 kNm.
  // K = 0.20833333, z = 310.75498, x = 198.32226
  // d′/x = 0.605 > 1 − 0.002175/0.0035 = 0.37857
  // εs′ = 0.0035 (x − d′)/x = 0.00138223
  // fs′ = 200000 × εs′ = 276.4469 N/mm²
  // As′ = 1135.8419 mm², As = 2660.6101 mm²
  const result = flexureSection({ b: 300, d: 400, dPrime: 120, M: 350, fcu: 35, fy: 500 });
  assert.equal(result.mode, "double");
  assert.equal(result.compressionYields, false);
  close(result.epsilonCu, 0.0035, 1e-12, "ecu");
  close(result.yieldLimit, 0.37857143, 1e-6, "limit");
  close(result.fsPrime, 276.4469, 0.01, "fs'");
  close(result.AsPrime, 1135.8419, 0.05, "As'");
  close(result.As, 2660.6101, 0.05, "As");
  assert.ok(result.AsPrime > result.forcePrime / 435);
});

test("redistribution βb = 0.8 requires compression steel that βb ≥ 0.9 would not", () => {
  // Clause 5.2.9.1 and eq 6.9. fcu = 35, βb = 0.8.
  // K′ = 0.402×0.4 − 0.18×0.4² = 0.132; x ≤ 0.4d.
  // b = 300, d = 550, d′ = 55, M = 480 kNm gives K = 0.15112.
  // 0.132 < K < 0.156, so steel is doubly reinforced only because of redistribution.
  // As = 2415.3666 mm², As′ = 282.0620 mm², fs′ = 435.
  const limits = resolveRedistribution(35, 0.8);
  close(limits.kPrime, 0.132, 1e-9, "K'");
  close(limits.xLimitRatio, 0.4, 1e-12, "x/d");
  const result = flexureSection({ b: 300, d: 550, dPrime: 55, M: 480, fcu: 35, fy: 500, betaB: 0.8 });
  assert.equal(result.mode, "double");
  assert.equal(result.compressionYields, true);
  close(result.As, 2415.3666, 0.05, "As");
  close(result.AsPrime, 282.062, 0.05, "As'");
  const without = flexureSection({ b: 300, d: 550, dPrime: 55, M: 480, fcu: 35, fy: 500, betaB: null });
  assert.equal(without.mode, "single");
});

test("fcu above 45 uses the second stress-block divisor and K′ = 0.120", () => {
  // fcu = 50, eq 6.8 and 6.11: K′ = 0.120, x = (d−z)/0.40, x ≤ 0.4d.
  // b = 300, d = 500, M = 280 kNm, K = 0.07466667 < 0.120
  // z = 454.35082, x = 114.12294, As = 1416.6986
  const limits = resolveRedistribution(50, null);
  assert.equal(limits.kPrime, 0.12);
  assert.equal(limits.sDivisor, 0.4);
  const result = flexureSection({ b: 300, d: 500, M: 280, fcu: 50, fy: 500 });
  assert.equal(result.mode, "single");
  close(result.z, 454.35082, 0.01, "z");
  close(result.x, 114.12294, 0.02, "x");
  close(result.As, 1416.6986, 0.05, "As");
  assert.equal(resolveRedistribution(45, null).kPrime, 0.156);
  assert.equal(resolveRedistribution(70, null).kPrime, 0.12);
  assert.equal(resolveRedistribution(100, null).kPrime, 0.094);
  assert.equal(resolveRedistribution(70.1, null).sDivisor, 0.36);
});

test("fcu above 60 reduces εcu, and fcu above 70 cannot be redistributed", () => {
  close(epsilonCu(60), 0.0035, 1e-12, "ecu60");
  close(epsilonCu(80), 0.00323167, 1e-7, "ecu80");
  const blocked = resolveRedistribution(80, 0.8);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "beta-high-fcu");
  const allowed = resolveRedistribution(60, 0.75);
  close(allowed.kPrime, 0.0803125, 1e-8, "K' 60");
  assert.equal(allowed.xLimitRatio, 0.25);
});

test("lever arm is capped at 0.95d when K is small, eq 6.10", () => {
  const result = flexureSection({ b: 300, d: 550, M: 10, fcu: 35, fy: 500 });
  close(result.z, 522.5, 1e-6, "z");
  assert.equal(result.zCapped, true);
  close(result.As, 43.9971, 0.01, "As");
});

test("fy = 250 doubles As relative to fy = 500 for the same singly reinforced section", () => {
  const high = flexureSection({ b: 300, d: 550, M: 200, fcu: 35, fy: 500 });
  const mild = flexureSection({ b: 300, d: 550, M: 200, fcu: 35, fy: 250 });
  close(mild.As, high.As * 2, 0.02, "As");
  close(mild.z, high.z, 1e-6, "z");
});

test("minimum longitudinal steel, Table 9.1", () => {
  const grade500 = longitudinalLimits(300, 600, 35, 500);
  assert.equal(alphaMin(35, 500), 1);
  close(grade500.AsMin, 234, 0.01, "As,min");
  close(grade500.AsMax, 7200, 1e-6, "As,max");
  close(grade500.AsPrimeMin, 360, 1e-6, "As',min");
  const grade250 = longitudinalLimits(300, 600, 35, 250);
  close(grade250.alpha, 1.71198, 1e-4, "alpha");
  close(grade250.AsMin, 0.0024 * grade250.alpha * 300 * 600, 0.01, "As,min 250");
  assert.equal(longitudinalLimits(300, 600, 35, 460).applicable, false);
  const richer = longitudinalLimits(300, 600, 80, 500);
  close(richer.alpha, 1.485308, 1e-4, "alpha 80");
});

test("shear resisted by minimum links when v does not exceed vc + vr", () => {
  // b = 300, d = 550, As = 1500, fcu = 35, fyv = 500, V = 80 kN.
  // 100As/bd = 0.909091, (400/d)^(1/4) < 1 but minimum links keep it at 1.
  // vc = 0.684903, vr = 0.4, v = 0.484848.
  // 0.5 vc < v < vc + vr, so Table 6.2 minimum links govern.
  // Asv/s = 0.4 × 300 / (0.87 × 500) = 0.275862 mm²/mm. Clause: Table 6.2 Note 2 and eq 9.4.
  const result = shearSection({ b: 300, d: 550, V: 80, fcu: 35, fyv: 500, As: 1500 });
  assert.equal(result.region, "minimum");
  close(result.v, 0.484848, 1e-5, "v");
  close(result.vc, 0.684903, 1e-4, "vc");
  close(result.vr, 0.4, 1e-12, "vr");
  close(result.asvPerS, 0.275862, 1e-5, "Asv/s");
  assert.equal(result.concrete.size, 1);
  assert.ok(result.concrete.sizeRaw < 1);
});

test("shear links beyond the minimum, Table 6.2", () => {
  // Same section, V = 250 kN. v = 1.515152 > vc + vr = 1.084903.
  // Asv/s = 300 (v − vc) / (0.87 × 500) = 0.572585 mm²/mm.
  const result = shearSection({ b: 300, d: 550, V: 250, fcu: 35, fyv: 500, As: 1500 });
  assert.equal(result.region, "design");
  close(result.v, 1.515152, 1e-5, "v");
  close(result.vc, 0.684903, 1e-4, "vc");
  close(result.asvPerS, 0.572585, 1e-4, "Asv/s");
  assert.ok(result.asvPerS > result.asvPerSMin);
});

test("shear above 0.8√fcu fails clause 6.1.2.5(a) and links cannot correct it", () => {
  // b = 200, d = 300, fcu = 30, V = 400 kN.
  // v = 6.666667 > min(0.8√30, 7) = 4.381780.
  const result = shearSection({ b: 200, d: 300, V: 400, fcu: 30, fyv: 500, As: 800 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "v-max");
  close(result.v, 6.666667, 1e-5, "v");
  close(result.vmax, 4.38178, 1e-4, "vmax");
});

test("vc and vr cap fcu at 80, while vmax uses the actual fcu up to 7 N/mm²", () => {
  const high = concreteShearStress(100, 2000, 300, 600, true);
  const capped = concreteShearStress(80, 2000, 300, 600, true);
  close(high.vc, capped.vc, 1e-9, "vc cap");
  const shear = shearSection({ b: 300, d: 600, V: 300, fcu: 90, fyv: 500, As: 2000 });
  close(shear.vmax, 7, 1e-9, "vmax");
  close(shear.vr, 0.63496042, 1e-5, "vr");
  const low = concreteShearStress(20, 1500, 300, 550, true);
  assert.equal(low.fcuFactor, 1);
});

test("members without shear reinforcement may reduce (400/d)^(1/4) down to 0.67", () => {
  const withLinks = concreteShearStress(25, 1200, 300, 800, true);
  const without = concreteShearStress(25, 1200, 300, 800, false);
  assert.equal(withLinks.size, 1);
  close(without.size, Math.pow(400 / 800, 0.25), 1e-9, "size");
  assert.ok(without.vc < withLinks.vc);
});

test("Table 4.2 nominal cover for a beam", () => {
  const internal = durabilityCover(1, 35);
  assert.equal(internal.required, 30);
  assert.equal(internal.gradeUsed, 35);
  const moderate = durabilityCover(2, 32);
  assert.equal(moderate.required, 40);
  assert.equal(moderate.gradeUsed, 30);
  const severe = durabilityCover(3, 35);
  assert.equal(severe.sufficientGrade, false);
  assert.equal(durabilityCover(1, 60).required, 25);
});

test("office beam: 300 × 600, M = 250 kNm, V = 180 kN, singly reinforced and passing", () => {
  // d = 600 − 30 − 10 − 12.5 = 547.5 mm for one layer of T25.
  // K = 0.079430, z = 493.9409, x = 119.0202, As = 1163.525 mm² (eq 6.7–6.12).
  // 3T25 = 1472.62 mm². v = 1.09589 < 4.73286. Links are required slightly
  // above the minimum: Asv/s = 0.285618, so 2-leg T10 at 400 mm (0.75d governs).
  const result = designBeam({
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
    betaB: null,
    exposure: 1,
    support: "simple",
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.flexure.mode, "single");
  close(result.geometry.d, 547.5, 0.05, "d");
  close(result.flexure.K, 0.07942962, 1e-6, "K");
  close(result.flexure.As, 1163.5251, 0.05, "As");
  assert.equal(result.tension.diameter, 25);
  assert.equal(result.tension.countPerLayer, 3);
  assert.equal(result.tension.layers, 1);
  close(result.tension.area, 3 * barArea(25), 1e-6, "3T25");
  close(result.shear.v, 1.095890, 1e-4, "v");
  close(result.shear.asvPerS, 0.285618, 1e-4, "Asv/s");
  assert.equal(result.shear.region, "design");
  assert.equal(result.links.diameter, 10);
  assert.equal(result.links.legs, 2);
  assert.equal(result.links.spacing, 400);
  assert.ok(result.links.asvPerS >= result.shear.asvPerS);
});

test("designBeam reports a shear-limit failure while flexure still passes", () => {
  // b = 250, h = 450, c = 30, T10 links, assumed T20.
  // V = 600 kN. Even after the provided bars set d, v is about 6 N/mm²
  // and exceeds 0.8√30 = 4.38178. M = 100 kNm stays singly reinforced.
  const result = designBeam({
    b: 250,
    h: 450,
    cover: 30,
    linkDia: 10,
    tensionBar: 20,
    compressionBar: 16,
    hagg: 20,
    fcu: 30,
    fy: 500,
    fyv: 500,
    M: 100,
    V: 600,
    exposure: 1,
    support: "simple",
  });
  assert.equal(result.ok, false);
  assert.equal(result.flexure.mode, "single");
  const shearCheck = result.checks.find((item) => item.id === "v-max");
  assert.equal(shearCheck.pass, false);
  assert.equal(shearCheck.clause, "6.1.2.5(a)");
  assert.ok(result.shear.v > result.shear.vmax);
  const flexureChecks = ["x-limit", "z-limit", "as-min", "as-max", "tension-fit"];
  for (const id of flexureChecks) {
    const check = result.checks.find((item) => item.id === id);
    assert.equal(check.pass, true, id);
  }
});

test("tension steel above 4% of bh fails clause 9.2.1.3", () => {
  const result = designBeam({
    b: 200,
    h: 350,
    cover: 25,
    linkDia: 10,
    tensionBar: 20,
    compressionBar: 16,
    hagg: 20,
    fcu: 30,
    fy: 500,
    fyv: 500,
    M: 320,
    V: 80,
    exposure: 1,
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "as-max");
  assert.equal(check.pass, false);
  assert.ok(result.flexure.As > 0.04 * 200 * 350);
});

test("βb below 0.7 is rejected by clause 5.2.9.1", () => {
  const result = designBeam({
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
    M: 200,
    V: 100,
    betaB: 0.6,
    exposure: 1,
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "beta");
  assert.equal(check.pass, false);
  assert.equal(check.clause, "5.2.9.1");
});

test("a deep beam is identified from clause 5.2.1.1(a) and is not passed as a normal beam", () => {
  const result = designBeam({
    b: 300,
    h: 800,
    cover: 30,
    linkDia: 10,
    tensionBar: 25,
    compressionBar: 20,
    hagg: 20,
    fcu: 35,
    fy: 500,
    fyv: 500,
    M: 400,
    V: 200,
    exposure: 1,
    span: 1500,
    support: "simple",
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "deep-beam");
  assert.equal(check.pass, false);
});

function officeBeam(overrides = {}) {
  return {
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
    betaB: null,
    exposure: 1,
    support: "simple",
    ...overrides,
  };
}

function providedFrom(result) {
  const provided = {
    tension: {
      diameter: result.tension.diameter,
      count: result.tension.countPerLayer * result.tension.layers,
    },
    links: {
      diameter: result.links.diameter,
      spacing: result.links.spacing,
      legs: result.links.legs,
    },
  };
  if (result.compression && result.compression.feasible) {
    provided.compression = {
      diameter: result.compression.diameter,
      count: result.compression.countPerLayer * result.compression.layers,
    };
  }
  return provided;
}

test("centre spacing shown in the field selects the same bar count", () => {
  const section = { b: 300, cover: 30, linkDia: 10 };
  for (const diameter of [12, 20, 25, 32]) {
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const spacing = spacingFieldFromCount({ ...section, diameter, count });
      const again = countForCentreSpacing({ ...section, diameter, spacing });
      assert.equal(again, count, `T${diameter} count ${count}, spacing ${spacing}`);
    }
  }
});

test("provided reinforcement that repeats the automatic arrangement still passes", () => {
  const auto = designBeam(officeBeam());
  assert.equal(auto.ok, true);
  const again = designBeam({ ...officeBeam(), provided: providedFrom(auto) });
  assert.equal(again.userProvided, true);
  assert.equal(again.ok, true, JSON.stringify(again.checks.filter((item) => !item.pass), null, 2));
  assert.equal(again.tension.countPerLayer, auto.tension.countPerLayer);
  assert.equal(again.tension.diameter, auto.tension.diameter);
  assert.equal(again.tension.layers, auto.tension.layers);
  close(again.tension.area, auto.tension.area, 1e-6, "As provided");
  assert.equal(again.links.diameter, auto.links.diameter);
  assert.equal(again.links.legs, auto.links.legs);
  assert.equal(again.links.spacing, auto.links.spacing);
  close(again.flexure.As, auto.flexure.As, 0.05, "As required");
  close(again.geometry.d, auto.geometry.d, 0.05, "d");
  assert.equal(again.userProvided, true);
});

test("omitting the provided override keeps the automatic arrangement", () => {
  const auto = designBeam(officeBeam());
  const cleared = designBeam(officeBeam());
  assert.equal(cleared.userProvided, undefined);
  assert.equal(cleared.tension.text, auto.tension.text);
  assert.equal(cleared.links.text, auto.links.text);
  assert.equal(cleared.ok, auto.ok);
});

test("a closer link spacing than the automatic choice still passes", () => {
  const auto = designBeam(officeBeam());
  const provided = providedFrom(auto);
  provided.links.spacing = 300;
  const result = designBeam({ ...officeBeam(), provided });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.links.spacing, 300);
  assert.equal(result.links.text, "2-leg T10 @ 300 mm");
  assert.ok(result.links.asvPerS > auto.links.asvPerS);
  const links = result.checks.find((item) => item.id === "links");
  assert.equal(links.pass, true);
});

test("provided tension short of the required area fails", () => {
  const result = designBeam({
    ...officeBeam(),
    provided: {
      tension: { diameter: 12, count: 3 },
      links: { diameter: 10, spacing: 200, legs: 2 },
    },
  });
  assert.equal(result.ok, false);
  assert.ok(result.tension.feasible);
  assert.equal(result.tension.layers, 1);
  assert.ok(result.tension.area + 1e-6 < result.flexure.As);
  const check = result.checks.find((item) => item.id === "tension-fit");
  assert.equal(check.pass, false);
  assert.match(check.detail, /less than the required/);
});

test("provided bars closer than the minimum clear distance fail even when the area is enough", () => {
  const result = designBeam({
    ...officeBeam(),
    provided: {
      tension: { diameter: 25, count: 5 },
      links: { diameter: 10, spacing: 200, legs: 2 },
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.tension.layers, 1);
  assert.ok(result.tension.area > result.flexure.As);
  const check = result.checks.find((item) => item.id === "tension-fit");
  assert.equal(check.pass, false);
  assert.match(check.detail, /less than the minimum/);
});

test("a bar count that does not fit in one layer is arranged in equal layers", () => {
  const result = designBeam({
    ...officeBeam(),
    provided: {
      tension: { diameter: 20, count: 6 },
      links: { diameter: 10, spacing: 200, legs: 2 },
    },
  });
  assert.equal(result.tension.layers, 2);
  assert.equal(result.tension.countPerLayer, 3);
  assert.equal(result.tension.text, "6T20 (2 layers, 3 per layer)");
  assert.equal(result.tension.spacingOk, true);
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
});

test("more tension bars than the automatic arrangement still pass when they fit", () => {
  const result = designBeam({
    ...officeBeam(),
    provided: {
      tension: { diameter: 25, count: 4 },
      links: { diameter: 10, spacing: 400, legs: 2 },
    },
  });
  assert.equal(result.tension.layers, 1);
  assert.equal(result.tension.countPerLayer, 4);
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
});

test("compression bars are entered as a size and a number", () => {
  const input = officeBeam({ M: 900, V: 260 });
  const auto = designBeam(input);
  assert.equal(auto.flexure.mode, "double");
  const provided = providedFrom(auto);
  provided.compression.count = 2;
  provided.compression.diameter = 12;
  const result = designBeam({ ...input, provided });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "as-prime-min");
  assert.equal(check.pass, false);
  assert.match(check.detail, /Provided/);
});

test("link spacing wider than the detailing limit fails", () => {
  const auto = designBeam(officeBeam());
  const provided = providedFrom(auto);
  provided.links.spacing = 600;
  const result = designBeam({ ...officeBeam(), provided });
  assert.equal(result.ok, false);
  assert.equal(result.links.spacing, 600);
  const check = result.checks.find((item) => item.id === "links");
  assert.equal(check.pass, false);
  assert.match(check.detail, /exceeds the limit|less than the required/);
});

test("a provided arrangement round-trips a doubly reinforced section", () => {
  const input = officeBeam({ M: 900, V: 260 });
  const auto = designBeam(input);
  assert.equal(auto.flexure.mode, "double");
  assert.equal(auto.compression.feasible, true);
  const again = designBeam({ ...input, provided: providedFrom(auto) });
  assert.equal(again.compression.countPerLayer, auto.compression.countPerLayer);
  assert.equal(again.compression.diameter, auto.compression.diameter);
  assert.equal(again.compression.layers, auto.compression.layers);
  close(again.compression.area, auto.compression.area, 1e-6, "As'");
  assert.equal(again.tension.countPerLayer, auto.tension.countPerLayer);
  assert.equal(again.ok, auto.ok, JSON.stringify(again.checks.filter((item) => !item.pass), null, 2));
});

test("entered bars are kept when the assumed T40 geometry has d′ beyond x", () => {
  // h = 180, cover = 40, preferred T40 and T16 links. The first guess is
  // d = 110 mm and d′ = 70 mm once the entered T10 links set φv, and that
  // guess has d′ > x. The entered 2T16 and 2T12 give d = 122 mm and d′ = 56 mm,
  // and equation 6.15 then applies.
  const result = designBeam({
    b: 300, h: 180, cover: 40, linkDia: 16, tensionBar: 40, compressionBar: 40,
    hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 60, V: 10,
    provided: {
      tension: { diameter: 16, count: 2 },
      compression: { diameter: 12, count: 2 },
      links: { diameter: 10, spacing: 80, legs: 2 },
    },
  });
  assert.equal(result.tension && result.tension.text, "2T16 (single layer)");
  assert.equal(result.compression && result.compression.text, "2T12 (single layer)");
  assert.equal(result.links && result.links.text, "2-leg T10 @ 80 mm");
  assert.equal(result.tension.userSpecified, true);
  assert.equal(result.compression.userSpecified, true);
  close(result.geometry.d, 122, 0.1, "d from 2T16");
  close(result.geometry.dPrime, 56, 0.1, "d′ from 2T12");
  assert.ok(result.geometry.dPrime < result.flexure.x);
  assert.equal(result.flexure.code, "double");
  assert.ok(result.flexure.As > 0);
  assert.equal(result.checks.some((item) => item.id === "d-prime"), false);
});

test("d′ still beyond x after the entered bars is a fail with those bars shown", () => {
  const result = designBeam({
    b: 300, h: 180, cover: 40, linkDia: 16, tensionBar: 40, compressionBar: 40,
    hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 60, V: 10,
    provided: {
      tension: { diameter: 16, count: 2 },
      compression: { diameter: 32, count: 2 },
      links: { diameter: 10, spacing: 80, legs: 2 },
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.tension.text, "2T16 (single layer)");
  assert.equal(result.compression.text, "2T32 (single layer)");
  assert.equal(result.links.text, "2-leg T10 @ 80 mm");
  close(result.geometry.d, 122, 0.1, "d");
  close(result.geometry.dPrime, 66, 0.1, "d′");
  assert.ok(result.geometry.dPrime > result.flexure.x);
  const check = result.checks.find((item) => item.id === "d-prime");
  assert.equal(check.pass, false);
  assert.equal(check.clause, "6.1.2.4(c)");
  const tension = result.checks.find((item) => item.id === "tension-fit");
  assert.match(tension.detail, /Provided 402 mm²/);
  assert.match(tension.detail, /maximum/);
  const compression = result.checks.find((item) => item.id === "compression-fit");
  assert.match(compression.detail, /1608/);
});

test("cover to a main bar uses the larger of the tension and compression diameters", () => {
  // Clause 4.2.4.1(b): c + φv is compared with the bar diameter.
  // c = 25 and φv = 10 give 35 mm. That is not less than a T32, so the
  // check passes, and the detail has to name 32 mm rather than the T20.
  const passes = designBeam({
    b: 300, h: 600, cover: 25, linkDia: 10, tensionBar: 25, compressionBar: 20,
    hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 650, V: 100,
    provided: {
      tension: { diameter: 20, count: 6 },
      compression: { diameter: 32, count: 2 },
      links: { diameter: 10, spacing: 150, legs: 2 },
    },
  });
  assert.equal(passes.flexure.mode, "double");
  const passCheck = passes.checks.find((item) => item.id === "cover-bar");
  assert.equal(passCheck.pass, true);
  assert.match(passCheck.detail, /larger main-bar diameter of 32 mm/);
  assert.equal(passCheck.clause, "4.2.4.1(b)(c)");

  const fails = designBeam({
    b: 300, h: 600, cover: 25, linkDia: 10, tensionBar: 25, compressionBar: 20,
    hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 700, V: 80,
    provided: {
      tension: { diameter: 20, count: 4 },
      compression: { diameter: 40, count: 2 },
      links: { diameter: 10, spacing: 150, legs: 2 },
    },
  });
  const failCheck = fails.checks.find((item) => item.id === "cover-bar");
  assert.equal(failCheck.pass, false);
  assert.match(failCheck.detail, /larger main-bar diameter of 40 mm/);
});

test("a compression layer wider than 0.4b warns under 8.7.2 and 9.2.1.3", () => {
  const result = designBeam({
    b: 300, h: 600, cover: 40, linkDia: 10, tensionBar: 25, compressionBar: 20,
    hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 650, V: 100,
    provided: {
      tension: { diameter: 25, count: 5 },
      compression: { diameter: 25, count: 5 },
      links: { diameter: 10, spacing: 150, legs: 2 },
    },
  });
  assert.equal(result.flexure.mode, "double");
  assert.equal(result.compression.lapDiameterSum, 125);
  const compression = result.notes.find((item) => item.id === "lap-compression");
  assert.ok(compression);
  assert.equal(compression.clause, "8.7.2 / 9.2.1.3");
  assert.match(compression.text, /125 mm/);
  assert.match(compression.text, /120 mm/);
  const tension = result.notes.find((item) => item.id === "lap-tension");
  assert.ok(tension);
  assert.equal(tension.clause, "9.2.1.3");
  assert.match(tension.text, /tension-bar/);
  const cap = result.checks.find((item) => item.id === "as-prime-max");
  assert.equal(cap.clause, "9.2.1.3");
  assert.equal(cap.pass, true);
  assert.match(cap.detail, /4%/);
});

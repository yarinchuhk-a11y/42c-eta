import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { SECTIONS } from "./sections.js";
import {
  E,
  bendingStrength,
  classifySection,
  compressiveStrength,
  design,
  designStrength,
  effectivePlasticModulus,
  equivalentMomentFactor,
  equivalentUniformFactor,
  shearCapacity,
  table811Kyx,
  uniformMomentFactor,
} from "./cop-steel.js";

function close(actual, expected, tolerance, message) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message || ""} ${actual} vs ${expected}`);
}

const rolledTable = {
  // Table 8.3a, columns py = 275, 355 and 460.
  30: { 275: 275, 355: 355, 460: 446 },
  35: { 275: 273, 355: 341, 460: 426 },
  40: { 275: 262, 355: 325, 460: 404 },
  50: { 275: 238, 355: 292, 460: 356 },
  80: { 275: 165, 355: 190, 460: 214 },
  100: { 275: 125, 355: 139, 460: 151 },
  150: { 275: 67, 355: 71, 460: 75 },
  200: { 275: 40, 355: 42, 460: 44 },
};

const weldedTable = {
  // Table 8.3b, py = 355.
  40: 301,
  80: 179,
  120: 104,
};

const curveA = {
  // Table 8.8(a), py = 275 and 355.
  20: { 275: 273, 355: 351 },
  30: { 275: 267, 355: 343 },
  50: { 275: 251, 355: 318 },
  80: { 275: 203, 355: 235 },
  100: { 275: 157, 355: 171 },
};

const curveB = { 30: 262, 50: 237, 100: 141 };
const curveC = { 30: 255, 50: 220, 100: 125 };
const curveD = { 30: 247, 50: 204, 100: 111 };
const curveA0 = { 30: [387, 396, 415, 425, 443], 50: [359, 367, 383, 391, 406] };
const curveA0Py = [400, 410, 430, 440, 460];

function beam(overrides = {}) {
  return {
    shape: "I",
    h: 303.4,
    b: 165,
    tw: 6,
    tf: 10.2,
    r: 8.9,
    bOut: (165 - 6) / 2,
    dWeb: 303.4 - 2 * 10.2 - 2 * 8.9,
    A: 5130,
    Ix: 85e6,
    Iy: 7.6e6,
    ix: 128.7,
    iy: 38.5,
    Zx: 560e3,
    Zy: 92e3,
    Sx: 630e3,
    Sy: 143e3,
    rv: 38.5,
    ...overrides,
  };
}

test("Table 3.2 design strengths follow the thickness steps", () => {
  assert.equal(designStrength("S355", 16).py, 355);
  assert.equal(designStrength("S355", 16.01).py, 345);
  assert.equal(designStrength("S355", 40).py, 345);
  assert.equal(designStrength("S355", 63).py, 335);
  assert.equal(designStrength("S355", 80).py, 325);
  assert.equal(designStrength("S355", 100).py, 315);
  assert.equal(designStrength("S355", 150).py, 295);
  assert.equal(designStrength("S355", 150.1).ok, false);
  assert.equal(designStrength("S275", 16).py, 275);
  assert.equal(designStrength("S275", 80).py, 245);
  assert.equal(designStrength("S275", 150).py, 225);
  assert.equal(designStrength("S460", 16).py, 460);
  assert.equal(designStrength("S460", 100).py, 400);
  assert.equal(designStrength("S450", 100).py, 380);
  assert.equal(designStrength("S450", 101).ok, false);
  assert.equal(designStrength("S550", 50).py, 550);
  assert.equal(designStrength("S690", 50).py, 690);
  assert.equal(designStrength("S690", 150).py, 630);
  assert.equal(E, 205000);
});

test("rolled pb matches Table 8.3a within rounding", () => {
  for (const [lambda, row] of Object.entries(rolledTable)) {
    for (const [py, expected] of Object.entries(row)) {
      const value = bendingStrength(Number(py), Number(lambda));
      close(value, expected, 0.6, `rolled λ ${lambda} py ${py}`);
    }
  }
});

test("welded pb matches Table 8.3b within rounding", () => {
  for (const [lambda, expected] of Object.entries(weldedTable)) {
    close(bendingStrength(355, Number(lambda), { welded: true }), expected, 0.6, `welded λ ${lambda}`);
  }
});

test("pc matches Tables 8.8(a0) to 8.8(d) within rounding", () => {
  for (const [lambda, row] of Object.entries(curveA)) {
    close(compressiveStrength(275, Number(lambda), "a"), row[275], 0.6, `curve a py 275 λ ${lambda}`);
    close(compressiveStrength(355, Number(lambda), "a"), row[355], 0.6, `curve a py 355 λ ${lambda}`);
  }
  for (const [lambda, expected] of Object.entries(curveB)) {
    close(compressiveStrength(275, Number(lambda), "b"), expected, 0.6, `curve b λ ${lambda}`);
  }
  for (const [lambda, expected] of Object.entries(curveC)) {
    close(compressiveStrength(275, Number(lambda), "c"), expected, 0.6, `curve c λ ${lambda}`);
  }
  for (const [lambda, expected] of Object.entries(curveD)) {
    close(compressiveStrength(275, Number(lambda), "d"), expected, 0.6, `curve d λ ${lambda}`);
  }
  for (const [lambda, expected] of Object.entries(curveA0)) {
    curveA0Py.forEach((py, index) => {
      close(compressiveStrength(py, Number(lambda), "a0"), expected[index], 0.6, `curve a0 py ${py} λ ${lambda}`);
    });
  }
  close(compressiveStrength(215, 30, "d"), 197, 0.6, "Table 8.8(h) Q235");
  close(compressiveStrength(305, 50, "d"), 222, 0.6, "Table 8.8(h) Q345");
});

test("moment factors reproduce Tables 8.4a, 8.9 and 8.12", () => {
  assert.equal(equivalentUniformFactor(1), 1);
  assert.equal(equivalentUniformFactor(0), 0.6);
  assert.equal(equivalentUniformFactor(-0.4), 0.46);
  assert.equal(equivalentUniformFactor(-1), 0.44);
  assert.equal(equivalentMomentFactor(0.5), 0.8);
  assert.equal(equivalentMomentFactor(-0.5), 0.5);
  assert.equal(equivalentMomentFactor(-1), 0.4);
  close(equivalentUniformFactor(0.95), 0.98, 1e-9, "mLT interpolation");
  assert.equal(uniformMomentFactor(1), 1);
  assert.equal(uniformMomentFactor(0), 0.6);
  assert.equal(uniformMomentFactor(-1), 0.4);
});

test("classification of a stocky rolled I-section in bending is class 1", () => {
  const section = beam();
  const py = designStrength("S355", 10.2).py;
  const result = classifySection(section, py, 0, { x: 1, y: 0 });
  assert.equal(result.classX, 1);
  assert.ok(section.bOut / section.tf < 9 * result.eps);
  assert.ok(section.dWeb / section.tw < 80 * result.eps);
});

test("flange and web class limits and class 4 reduction", () => {
  const py = 275;
  const slender = beam({ bOut: 200, tf: 10, dWeb: 400, tw: 8, h: 500 });
  const bending = classifySection(slender, py, 0, { x: 1, y: 0 });
  assert.equal(bending.classX, 4);
  const eps = Math.sqrt(275 / py);
  const limit = 15 * eps;
  const ratio = slender.bOut / slender.tf;
  assert.ok(ratio > limit);
  const axial = classifySection(beam({ bOut: 140, tf: 10 }), py, 1000, { x: 0, y: 0 });
  assert.equal(axial.classN >= 3, true);
  const compact = classifySection(beam(), py, 0, { x: 1, y: 0 });
  assert.equal(compact.classX, 1);
});

test("web with axial compression uses the Table 7.1 stress-ratio limits", () => {
  const py = 275;
  const eps = Math.sqrt(275 / py);
  const section = beam({ dWeb: 90 * eps * 6, tw: 6, bOut: 40, tf: 16 });
  const pure = classifySection(section, py, 0, { x: 1, y: 0 });
  assert.equal(pure.classX, 2);
  const r1 = 0.5;
  const force = r1 * section.dWeb * section.tw * py;
  const shifted = classifySection(section, py, force, { x: 1, y: 0 });
  const limit2 = Math.max(100 * eps / (1 + 1.5 * r1), 40 * eps);
  const ratio = section.dWeb / section.tw;
  assert.equal(ratio > limit2, true);
  assert.equal(shifted.classX, 4);
});

test("CHS and hot-finished and cold-formed RHS use Table 7.2", () => {
  const py = 355;
  const eps = Math.sqrt(275 / py);
  const chs = { shape: "chs", h: 40 * eps * eps * 200, b: 200, t: 200, A: 1000, Sx: 1, Sy: 1, Zx: 1, Zy: 1 };
  chs.h = 30 * eps * eps * chs.t;
  assert.equal(classifySection(chs, py, 0, { x: 1, y: 0 }).classX, 1);
  chs.h = 100 * eps * eps * chs.t;
  assert.equal(classifySection(chs, py, 0, { x: 1, y: 0 }).classX, 3);
  chs.h = 160 * eps * eps * chs.t;
  assert.equal(classifySection(chs, py, 0, { x: 1, y: 0 }).classX, 4);
  const rhs = { shape: "box", h: 200, b: 100, t: 5, A: 2800, Sx: 2, Sy: 1, Zx: 1, Zy: 1 };
  const hot = classifySection(rhs, py, 0, { x: 1, y: 0 }, "HF");
  const cold = classifySection({ ...rhs, t: 8, h: 200, b: 200 }, py, 0, { x: 1, y: 0 }, "CF");
  assert.ok(hot.classX >= 1 && hot.classX <= 4);
  assert.ok(cold.classX >= 1 && cold.classX <= 4);
  const stocky = { shape: "box", h: 100, b: 100, t: 10, A: 3000, Sx: 1, Sy: 1, Zx: 1, Zy: 1 };
  assert.equal(classifySection(stocky, py, 0, { x: 1, y: 0 }, "HF").classX, 1);
  const formed = { ...stocky, t: 4, h: 180, b: 180 };
  const hotClass = classifySection(formed, py, 0, { x: 1, y: 0 }, "HF").classX;
  const coldClass = classifySection(formed, py, 0, { x: 1, y: 0 }, "CF").classX;
  assert.ok(coldClass >= hotClass);
});

test("shear and low and high shear moment follow clauses 8.2.1 and 8.2.2", () => {
  const py = 355;
  const section = beam();
  const av = section.tw * section.h;
  close(shearCapacity(py, av), py * av / Math.sqrt(3), 1e-6, "Vc");
  const low = design({ section, grade: "S355", axial: 0, Mx: 50, Vx: 10, restraint: "full" });
  const mc = low.checks.find((item) => item.id === "mcx");
  const plastic = Math.min(py * section.Sx, 1.2 * py * section.Zx) / 1e6;
  close(mc.capacity, plastic, 1e-6, "low shear Mc");
  assert.equal(mc.status, "pass");
  const vc = shearCapacity(py, av) / 1000;
  const highShear = vc * 0.8;
  const high = design({ section, grade: "S355", Mx: 10, Vx: highShear, restraint: "full" });
  const highMc = high.checks.find((item) => item.id === "mcx");
  const rho = (2 * 0.8 - 1) ** 2;
  const sv = section.tw * section.h ** 2 / 4;
  const expected = Math.min(py * (section.Sx - rho * sv), 1.2 * py * (section.Zx - rho * sv / 1.5)) / 1e6;
  close(highMc.capacity, expected, 1e-4, "high shear Mc");
});

test("tension capacity uses gross area and the eccentric reductions", () => {
  const section = { ...beam(), shape: "angle", t: 10, h: 100, b: 100, A: 1900, Zx: 20000, Sx: 36000, rv: 19, ix: 30, iy: 30 };
  const axial = design({ section, grade: "S275", axial: -100, restraint: "full", connection: "axial" });
  const tension = axial.checks.find((item) => item.id === "tension");
  close(tension.capacity, 275 * 1900 / 1000, 1e-6, "Pt");
  const bolted = design({ section, grade: "S275", axial: -100, restraint: "full", connection: "bolted", connectedLeg: "long" });
  const reduced = bolted.checks.find((item) => item.id === "tension");
  const a1 = 10 * 100;
  const a2 = 1900 - a1;
  close(reduced.capacity, 275 * (1900 - 0.5 * a2) / 1000, 1e-6, "bolted angle");
  const welded = design({ section, grade: "S355", axial: -50, restraint: "full", connection: "welded", connectedLeg: "long" });
  const weld = welded.checks.find((item) => item.id === "tension");
  close(weld.capacity, designStrength("S355", 10).py * (1900 - 0.3 * a2) / 1000, 1e-6, "welded angle");
  const unspecified = design({ section, grade: "S355", axial: -50, restraint: "full", holes: 200 });
  assert.equal(unspecified.checks.find((item) => item.id === "tension").status, "incomplete");
  const located = design({
    section, grade: "S355", axial: -50, restraint: "full", connection: "bolted",
    connectedLeg: "long", holes: 200, holesIn: "connected",
  });
  const outstanding = a2;
  const ae = Math.min(1.1 * (a1 - 200), a1) + outstanding;
  const net = located.checks.find((item) => item.id === "tension");
  close(net.capacity, designStrength("S355", 10).py * (ae - 0.5 * outstanding) / 1000, 1e-6, "element ae");
  assert.ok(net.capacity < designStrength("S355", 10).py * Math.min(1.1 * (1900 - 200), 1900) / 1000);
});

test("equal-angle buckling resistance follows equations 8.64 and 8.65", () => {
  const py = 275;
  const section = {
    shape: "angle", h: 100, b: 100, t: 10, A: 1900, Zx: 25000, Sx: 45000, Sy: 45000, Zy: 25000,
    Ix: 1.8e6, Iy: 1.8e6, ix: 30, iy: 30, rv: 19.5, bOut: 100, dWeb: 100,
  };
  const compression = design({
    section, grade: "S275", Mx: 1, restraint: "simple", lengthX: 1000, lengthV: 1000, heel: "compression",
  });
  const heel = compression.checks.find((item) => item.id === "ltb");
  close(heel.capacity, 0.8 * py * section.Zx / 1e6, 1e-6, "8.64");
  const eps = Math.sqrt(275 / py);
  const le = 1000;
  const expected = py * section.Zx * (1350 * eps - le / section.rv) / (1625 * eps) / 1e6;
  const tension = design({
    section, grade: "S275", Mx: 1, restraint: "simple", lengthX: 4000, lengthV: 1000, heel: "tension",
  });
  const missingLv = design({
    section, grade: "S275", Mx: 1, restraint: "simple", lengthX: 1000, heel: "tension",
  });
  assert.equal(missingLv.checks.find((item) => item.id === "ltb").status, "incomplete");
  close(tension.checks.find((item) => item.id === "ltb").capacity, Math.min(expected, 0.8 * py * section.Zx / 1e6), 1e-6, "8.65");
});

test("compression curve depends on the section type and grade", () => {
  const ub = { ...beam(), shape: "I", tf: 16, ix: 130, iy: 35 };
  const uc = { ...beam(), shape: "H", tf: 50, ix: 130, iy: 80, h: 320, b: 310 };
  const column = design({ section: ub, grade: "S355", axial: 100, lengthX: 4000, lengthY: 4000, kx: 1, ky: 1, restraint: "full" });
  const text = column.checks.find((item) => item.id === "compression").detail;
  assert.match(text, /rolled I-section/);
  const heavy = design({ section: uc, grade: "S355", axial: 100, lengthX: 4000, lengthY: 4000, restraint: "full" });
  assert.match(heavy.checks.find((item) => item.id === "compression").detail, /averaged/);
  const hollow = {
    shape: "box", h: 200, b: 200, t: 10, A: 7400, Ix: 4e7, Iy: 4e7, ix: 73, iy: 73,
    Zx: 4e5, Zy: 4e5, Sx: 5e5, Sy: 5e5, bOut: 200, dWeb: 200,
  };
  const hot = design({ section: hollow, grade: "S355", finish: "HF", axial: 500, lengthX: 3000, lengthY: 3000, restraint: "full" });
  const cold = design({ section: hollow, grade: "S355", finish: "CF", axial: 500, lengthX: 3000, lengthY: 3000, restraint: "full" });
  const high = design({ section: hollow, grade: "S460", finish: "HF", axial: 500, lengthX: 3000, lengthY: 3000, restraint: "full" });
  assert.match(hot.checks.find((item) => item.id === "compression").detail, /below grade S460/);
  assert.match(cold.checks.find((item) => item.id === "compression").detail, /cold-formed/);
  assert.match(high.checks.find((item) => item.id === "compression").detail, /a0|S460 or higher/);
  assert.ok(cold.checks.find((item) => item.id === "compression").capacity < hot.checks.find((item) => item.id === "compression").capacity);
});

test("combined tension and compression equations", () => {
  const section = beam();
  const py = 355;
  const tension = design({ section, grade: "S355", axial: -200, Mx: 20, My: 5, restraint: "full" });
  const combined = tension.checks.find((item) => item.id === "combine-tension");
  const pt = py * section.A;
  const mcx = Math.min(py * section.Sx, 1.2 * py * section.Zx);
  const mcy = Math.min(py * section.Sy, 1.2 * py * section.Zy);
  const expected = (200 * 1000) / pt + (20e6) / mcx + (5e6) / mcy;
  close(combined.util, expected, 1e-6, "8.77");
  assert.equal(tension.classification.classX, 1);
  const compression = design({
    section, grade: "S355", axial: 50, Mx: 30, My: 0, lengthX: 5000, lengthY: 5000, restraint: "full", psiX: 1,
  });
  assert.equal(compression.classification.classX, 1);
  const cross = compression.checks.find((item) => item.id === "combine-section");
  const crossExpected = (50 * 1000) / (section.A * py) + (30e6) / mcx;
  close(cross.util, crossExpected, 1e-6, "8.78");
  const buckling = compression.checks.find((item) => item.id === "combine-buckling");
  assert.equal(buckling.clause, "8.9.3");
  const lambdaX = 5000 / section.ix;
  const pcx = compressiveStrength(py, lambdaX, "a");
  const pcy = compressiveStrength(py, 5000 / section.iy, "b");
  const lamBar = lambdaX / (Math.PI * Math.sqrt(E / py));
  const rx = (50 * 1000) / (section.A * pcx);
  const kxx = Math.min(1 * (1 + (lamBar - 0.2) * rx), 1 * (1 + 0.8 * rx));
  const mb = mcx;
  const util = Math.max(
    (50 * 1000) / (section.A * pcx) + kxx * 30e6 / mb,
    (50 * 1000) / (section.A * pcy),
  );
  close(buckling.util, util, 1e-6, "8.9.3");
});

test("class 3 effective plastic modulus reaches the elastic and plastic ends", () => {
  const py = 275;
  const eps = Math.sqrt(275 / py);
  const beta2 = 100 * eps;
  const beta3 = 120 * eps;
  const atClass2 = beam({ dWeb: beta2 * 8, tw: 8, bOut: 8 * 9 * eps, tf: 16 });
  const atClass3 = beam({ dWeb: beta3 * 8, tw: 8, bOut: 8 * 9 * eps, tf: 16 });
  const class2 = classifySection(atClass2, py, 0, { x: 1, y: 0 });
  const class3 = classifySection(atClass3, py, 0, { x: 1, y: 0 });
  assert.equal(class2.classX <= 2, true);
  assert.equal(class3.classX, 3);
  const seff = effectivePlasticModulus(atClass3, py, "x", class3);
  close(seff, atClass3.Zx, atClass3.Sx * 0.05, "Seff near Z at the class 3 limit");
});

test("library section 305x165x40 is class 1 in S355 and matches the published area and inertia", () => {
  const section = SECTIONS.find((item) => item.id === "UB:305x165x40");
  assert.ok(section);
  close(section.A, 51.3 * 100, 51.3 * 100 * 0.02, "area");
  close(section.Ix, 8500 * 1e4, 8500 * 1e4 * 0.02, "Ix");
  const result = design({
    section, grade: "S355", Mx: 80, Vx: 40, lengthX: 6000, restraint: "full",
  });
  assert.equal(result.classification.classX, 1);
  assert.equal(result.py, 355);
  assert.equal(result.status, "Pass");
  assert.equal(result.factors.gammaM1, 1);
  assert.equal(result.factors.gammaM2, 1.1);
});

test("lateral torsional buckling of a rolled beam uses Appendix 8.1 and clause 8.3.5.3", () => {
  const section = beam();
  const result = design({
    section, grade: "S355", Mx: 20, lengthX: 6000, restraint: "simple", psiX: 1,
  });
  const ltb = result.checks.find((item) => item.id === "ltb");
  assert.equal(ltb.clause, "8.3.5.2");
  const py = 355;
  const le = 6000;
  const x = section.h / section.tf;
  const lambda = le / section.iy;
  const v = 1 / (1 + 0.05 * (lambda / x) ** 2) ** 0.25;
  const lambdaLT = 0.9 * v * lambda;
  const pb = bendingStrength(py, lambdaLT);
  const expected = pb * section.Sx / 1e6;
  close(ltb.capacity, expected, 1e-4, "Mb");
});

test("deflection is compared with Table 5.1", () => {
  const section = beam();
  const result = design({
    section,
    grade: "S355",
    restraint: "full",
    deflection: { span: 8000, load: 10, pattern: "udl", support: "simple", finish: "brittle" },
  });
  const check = result.checks.find((item) => item.id === "deflection");
  const delta = 5 * 10 * 8000 ** 4 / (384 * E * section.Ix);
  close(check.demand, delta, 1e-6, "deflection");
  close(check.capacity, 8000 / 360, 1e-9, "span/360");
});

test("flange outstand is measured from the web face, not inside the root", () => {
  const py = 275;
  const rolled = {
    shape: "I", h: 250, b: 200, tw: 8, tf: 10, r: 15,
    bOut: (200 - 8) / 2,
    dWeb: 250 - 2 * 10 - 2 * 15,
    A: 6000, Ix: 1, Iy: 1, ix: 10, iy: 10, Zx: 1, Zy: 1, Sx: 2, Sy: 2,
  };
  assert.equal(rolled.bOut, 96);
  assert.ok(rolled.bOut / rolled.tf > 9);
  assert.ok((rolled.bOut - rolled.r) / rolled.tf < 9);
  assert.equal(classifySection(rolled, py, 0, { x: 1, y: 0 }).classX, 2);
  const channel = {
    shape: "channel", h: 160, b: 113, tw: 8, tf: 10, r: 20,
    bOut: 113 - 8,
    dWeb: 100,
    A: 4000, Ix: 1, Iy: 1, ix: 10, iy: 10, Zx: 1, Zy: 1, Sx: 2, Sy: 2,
  };
  assert.equal(channel.bOut, 105);
  assert.ok(channel.bOut / channel.tf > 10);
  assert.ok((channel.bOut - channel.r) / channel.tf <= 9);
  assert.equal(classifySection(channel, py, 0, { x: 1, y: 0 }).classX, 3);
  const ub = SECTIONS.find((item) => item.id === "UB:305x165x40");
  const pfc = SECTIONS.find((item) => item.family === "PFC");
  assert.equal(ub.bOut, (ub.b - ub.tw) / 2);
  assert.equal(pfc.bOut, pfc.b - pfc.tw);
});

test("cantilever effective length comes from Table 8.1", () => {
  const section = beam();
  const py = 355;
  const length = 2000;
  const missing = design({ section, grade: "S355", Mx: 10, restraint: "cantilever", lengthX: length });
  const missingLtb = missing.checks.find((item) => item.id === "ltb");
  assert.equal(missingLtb.status, "incomplete");
  assert.match(missingLtb.detail, /Table 8.1/);
  const free = design({
    section, grade: "S355", Mx: 10, restraint: "cantilever", lengthX: length,
    cantileverSupport: "a", cantileverTip: "1",
  });
  const le = 3 * length;
  const x = section.h / section.tf;
  const lambda = le / section.iy;
  const v = 1 / (1 + 0.05 * (lambda / x) ** 2) ** 0.25;
  const pb = bendingStrength(py, 0.9 * v * lambda);
  close(free.checks.find((item) => item.id === "ltb").capacity, pb * section.Sx / 1e6, 1e-4, "Table 8.1 a1");
  const destabilised = design({
    section, grade: "S355", Mx: 10, restraint: "cantilever", lengthX: length,
    cantileverSupport: "a", cantileverTip: "1", destabilizing: true,
  });
  const leDestabilised = 7.5 * length;
  const lambdaDestabilised = leDestabilised / section.iy;
  const vDestabilised = 1 / (1 + 0.05 * (lambdaDestabilised / x) ** 2) ** 0.25;
  const pbDestabilised = bendingStrength(py, 0.9 * vDestabilised * lambdaDestabilised);
  close(destabilised.checks.find((item) => item.id === "ltb").capacity, pbDestabilised * section.Sx / 1e6, 1e-4, "Table 8.1 destabilising");
  assert.notEqual(free.checks.find((item) => item.id === "ltb").capacity, destabilised.checks.find((item) => item.id === "ltb").capacity);
  const tip = design({
    section, grade: "S355", Mx: 10, restraint: "cantilever", lengthX: length,
    cantileverSupport: "a", cantileverTip: "1", tipMoment: true,
  });
  const leTip = le + Math.max(0.3 * le, 0.3 * length);
  const lambdaTip = leTip / section.iy;
  const vTip = 1 / (1 + 0.05 * (lambdaTip / x) ** 2) ** 0.25;
  close(tip.checks.find((item) => item.id === "ltb").capacity, bendingStrength(py, 0.9 * vTip * lambdaTip) * section.Sx / 1e6, 1e-4, "tip moment");
});

test("no design effects are Incomplete, and incomplete Mb is not replaced", () => {
  const section = beam();
  assert.equal(design({ section, grade: "S355", restraint: "full" }).status, "Incomplete");
  const slender = beam({ bOut: 220, tf: 8 });
  const buckled = design({
    section: slender, grade: "S275", axial: 100, Mx: 20, lengthX: 4000, lengthY: 4000, restraint: "simple",
  });
  const ltb = buckled.checks.find((item) => item.id === "ltb");
  const interaction = buckled.checks.find((item) => item.id === "combine-buckling");
  assert.equal(ltb.status, "incomplete");
  assert.equal(interaction.status, "incomplete");
  assert.match(interaction.detail, /not used in place of Mb/);
});

test("channel lateral-torsional buckling needs the shear-centre confirmation", () => {
  const section = {
    ...beam(), shape: "channel", bOut: 113 - 8, b: 113, tw: 8, tf: 10.2,
  };
  const unconfirmed = design({ section, grade: "S355", Mx: 10, lengthX: 3000, restraint: "simple" });
  assert.equal(unconfirmed.checks.find((item) => item.id === "ltb").status, "incomplete");
  const confirmed = design({
    section, grade: "S355", Mx: 10, lengthX: 3000, restraint: "simple", shearCentre: true,
  });
  assert.equal(confirmed.checks.find((item) => item.id === "ltb").status, "pass");
  assert.match(confirmed.checks.find((item) => item.id === "ltb").detail, /shear centre/);
});

test("high strength class 4 is not permitted", () => {
  const section = beam({ bOut: 220, tf: 8 });
  const result = design({ section, grade: "S550", Mx: 10, restraint: "full" });
  assert.equal(result.checks.find((item) => item.id === "class4-hs").status, "fail");
  assert.equal(result.status, "Fail");
});

function rolledIAtMinorSlenderness(section, lamBarY) {
  const py = 355;
  const lambdaY = lamBarY * Math.PI * Math.sqrt(E / py);
  const lengthY = lambdaY * section.iy;
  const pcy = compressiveStrength(py, lambdaY, "b");
  const axial = 0.5 * section.A * pcy / 1000;
  return { py, lambdaY, lengthY, pcy, axial };
}

test("Table 8.11 kyx is not divided when CmLT is not greater than 0.25", () => {
  assert.equal(table811Kyx(true, 1, 0.25, 0.5), null);
  assert.equal(table811Kyx(false, 1, 0.2, 0.5), null);
  const reduced = 1 - (0.1 * 0.2 / 0.75) * 10;
  const capped = table811Kyx(true, 0.2, 1, 10);
  close(capped, Math.min(0.8, reduced), 1e-12, "low slenderness upper bound");
  assert.ok(capped < 0.8);
  close(table811Kyx(false, 2, 1, 0.5), 1 - (0.05 * 2 / 0.75) * 0.5, 1e-12, "elastic above 1");
  close(table811Kyx(false, 0.5, 1, 0.5), 1 - (0.05 / 0.75) * 0.5, 1e-12, "elastic cap");
});

test("Table 8.11 kyx fails a class 1 I-section that Table 8.10 would pass at kyx = 0", () => {
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const { lengthY, axial } = rolledIAtMinorSlenderness(section, 1);
  const lengthX = 800;
  const py = 355;
  const x = section.h / section.tf;
  const lambda = lengthX / section.iy;
  const v = 1 / (1 + 0.05 * (lambda / x) ** 2) ** 0.25;
  const pb = bendingStrength(py, 0.9 * v * lambda);
  const mb = pb * section.Sx;
  const Mx = 0.6 * mb / 1e6;
  const result = design({
    section, grade: "S355", axial, Mx, My: 0, lengthX, lengthY, restraint: "simple", psiX: 1, psiY: 1,
  });
  assert.equal(result.classification.classX, 1);
  assert.equal(result.py, py);
  const ltb = result.checks.find((item) => item.id === "ltb");
  assert.equal(ltb.clause, "8.3.5.2");
  assert.equal(ltb.status, "pass");
  close(Mx / ltb.capacity, 0.6, 1e-9, "Mx/Mb");
  const pcx = compressiveStrength(py, lengthX / section.ix, "a");
  const rx = (axial * 1000) / (section.A * pcx);
  const lamBarX = (lengthX / section.ix) / (Math.PI * Math.sqrt(E / py));
  const kxx = Math.min(1 * (1 + (lamBarX - 0.2) * rx), 1 * (1 + 0.8 * rx));
  const equationA = rx + kxx * 0.6;
  assert.ok(equationA <= 1, `equation 8.82a is ${equationA}; kyx = 0 would pass`);
  const kyx = 1 - (0.1 * 1 * 0.5) / (1 - 0.25);
  const equationB = 0.5 + kyx * 0.6;
  close(kyx, 0.9333333333333333, 1e-12, "Table 8.11 plastic kyx");
  close(equationB, 1.06, 1e-12, "equation 8.82b");
  const buckling = result.checks.find((item) => item.id === "combine-buckling");
  assert.equal(buckling.clause, "8.9.3");
  assert.equal(buckling.status, "fail");
  close(buckling.util, 1.06, 1e-4, "equation 8.82b governs");
  assert.ok(buckling.util > 1);
  assert.match(buckling.detail, /Table 8\.11/);
  assert.doesNotMatch(buckling.detail, /Table 8\.10/);
  assert.match(buckling.detail, /kyx = 0\.933/);
});

test("Table 8.11 plastic bounds and the low slenderness value", () => {
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const lengthX = 800;
  const py = 355;
  function bucklingAt(lamBarY) {
    const { lengthY, axial } = rolledIAtMinorSlenderness(section, lamBarY);
    const result = design({
      section, grade: "S355", axial, Mx: 10, My: 0, lengthX, lengthY, restraint: "simple", psiX: 1,
    });
    assert.equal(result.classification.classX, 1);
    const buckling = result.checks.find((item) => item.id === "combine-buckling");
    assert.equal(buckling.clause, "8.9.3");
    assert.match(buckling.detail, /Table 8\.11/);
    assert.match(buckling.detail, /plastic/);
    return buckling.detail;
  }
  assert.match(bucklingAt(0.2), /kyx = 0\.800/);
  assert.match(bucklingAt(2), /kyx = 0\.933/);
});

test("Table 8.11 elastic kyx keeps the upper bound when the minor-axis slenderness is below 1", () => {
  const section = SECTIONS.find((item) => item.id === "UB:305x165x40");
  const py = 355;
  const lamBarY = 0.5;
  const lambdaY = lamBarY * Math.PI * Math.sqrt(E / py);
  const lengthY = lambdaY * section.iy;
  const pcy = compressiveStrength(py, lambdaY, "b");
  const axial = 0.5 * section.A * pcy / 1000;
  const result = design({
    section, grade: "S355", axial, Mx: 20, My: 0, lengthX: 4000, lengthY, restraint: "simple", psiX: 1,
  });
  assert.equal(result.classification.classX, 3);
  const buckling = result.checks.find((item) => item.id === "combine-buckling");
  assert.match(buckling.detail, /Table 8\.11/);
  assert.match(buckling.detail, /elastic/);
  assert.match(buckling.detail, /kyx = 0\.967/);
  assert.doesNotMatch(buckling.detail, /kyx = 0\.000/);
});

test("Table 8.11 still supplies kyx when there is minor-axis moment, and an H-section is included", () => {
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const { lengthY, axial } = rolledIAtMinorSlenderness(section, 1);
  const withMinor = design({
    section, grade: "S355", axial, Mx: 10, My: 2, lengthX: 800, lengthY, restraint: "simple", psiX: 1, psiY: 1,
  });
  const minor = withMinor.checks.find((item) => item.id === "combine-buckling");
  assert.match(minor.detail, /Table 8\.11/);
  assert.match(minor.detail, /kyx = 0\.933/);
  const hSection = { ...section, shape: "H" };
  const hResult = design({
    section: hSection, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 800, lengthY: 1500, restraint: "simple", psiX: 1,
  });
  const hBuckling = hResult.checks.find((item) => item.id === "combine-buckling");
  assert.match(hBuckling.detail, /Table 8\.11/);
  assert.doesNotMatch(hBuckling.detail, /kyx = 0\.000/);
});

test("a fully restrained I-section keeps the Table 8.10 uniaxial footnote", () => {
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const result = design({
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000, restraint: "full", psiX: 1,
  });
  const buckling = result.checks.find((item) => item.id === "combine-buckling");
  assert.equal(buckling.clause, "8.9.3");
  assert.match(buckling.detail, /Table 8\.10/);
  assert.match(buckling.detail, /kyx = 0\.000/);
  assert.notEqual(buckling.status, "incomplete");
});

test("Table 8.12 end-moment factor is only evaluated for ψ from -1 to 1", () => {
  assert.equal(uniformMomentFactor(1), 1);
  assert.equal(uniformMomentFactor(0), 0.6);
  assert.notEqual(uniformMomentFactor(0), 0.95);
  assert.equal(uniformMomentFactor(-1), 0.4);
  assert.equal(uniformMomentFactor(-0.25), 0.5);
  assert.equal(uniformMomentFactor(1.01), null);
  assert.equal(uniformMomentFactor(-1.01), null);
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const outside = design({
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000, restraint: "full", psiX: 1.5, psiY: 1,
  });
  const buckling = outside.checks.find((item) => item.id === "combine-buckling");
  assert.equal(buckling.status, "incomplete");
  assert.equal(buckling.clause, "8.9.3");
  assert.match(buckling.detail, /Table 8\.12/);
  assert.match(buckling.detail, /-1 to 1/);
  const minorOnly = design({
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000, restraint: "full", psiX: 1, psiY: 2,
  });
  assert.equal(minorOnly.checks.find((item) => item.id === "combine-buckling").status, "incomplete");
  const inside = design({
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000, restraint: "full", psiX: -0.25, psiY: -1,
  });
  assert.notEqual(inside.checks.find((item) => item.id === "combine-buckling").status, "incomplete");
  const sway = design({
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000, restraint: "full", sway: true, psiX: 3, psiY: -3,
  });
  const swayBuckling = sway.checks.find((item) => item.id === "combine-buckling");
  assert.equal(swayBuckling.clause, "8.9.3");
  assert.notEqual(swayBuckling.status, "incomplete");
  assert.match(swayBuckling.detail, /Table 8\.10/);
  assert.match(swayBuckling.detail, /Cmx = 0\.90/);
});

function channelSection() {
  return {
    shape: "channel", h: 160, b: 90, tw: 10, tf: 12, r: 8,
    bOut: 80, dWeb: 80,
    A: 4000, Ix: 2e7, Iy: 2e6, ix: 70, iy: 22,
    Zx: 250000, Zy: 40000, Sx: 280000, Sy: 60000, rv: 22,
  };
}

test("sway on the clause 8.9.2 path does not use equation 8.83", () => {
  const section = channelSection();
  const common = {
    section, grade: "S355", axial: 40, Mx: 8, My: 0, lengthX: 3000, lengthY: 3000,
    restraint: "simple", psiX: 1, psiY: 1, shearCentre: true,
  };
  const steady = design(common);
  const steadyBuckling = steady.checks.find((item) => item.id === "combine-buckling");
  assert.equal(steadyBuckling.clause, "8.9.2");
  assert.notEqual(steadyBuckling.status, "incomplete");
  assert.match(steadyBuckling.detail, /8\.83/);
  const sway = design({ ...common, sway: true });
  const swayBuckling = sway.checks.find((item) => item.id === "combine-buckling");
  assert.equal(swayBuckling.status, "incomplete");
  assert.equal(swayBuckling.clause, "8.9.2");
  assert.match(swayBuckling.detail, /8\.79/);
  assert.match(swayBuckling.detail, /8\.82/);
  assert.equal(swayBuckling.util, null);
  const rolled = design({
    section: SECTIONS.find((item) => item.id === "UB:127x76x13"),
    grade: "S355", axial: 40, Mx: 8, lengthX: 3000, lengthY: 3000, restraint: "full", sway: true,
  });
  const rolledBuckling = rolled.checks.find((item) => item.id === "combine-buckling");
  assert.equal(rolledBuckling.clause, "8.9.3");
  assert.notEqual(rolledBuckling.status, "incomplete");
  assert.match(rolledBuckling.detail, /Cmx = 0\.90/);
});

function angleSection() {
  return {
    shape: "angle", h: 100, b: 100, t: 10, A: 1900, Zx: 25000, Sx: 45000, Sy: 45000, Zy: 25000,
    Ix: 1.8e6, Iy: 1.8e6, ix: 30, iy: 30, rv: 19.5, bOut: 100, dWeb: 100,
  };
}

test("clause 8.7.7 does not design an eccentrically connected strut as concentric", () => {
  const angle = angleSection();
  const unresolved = design({
    section: angle, grade: "S275", axial: 40, lengthX: 1000, lengthY: 1000, restraint: "full",
  });
  const unresolvedCompression = unresolved.checks.find((item) => item.id === "compression");
  assert.equal(unresolvedCompression.status, "incomplete");
  assert.equal(unresolvedCompression.clause, "8.7.7");
  assert.equal(unresolvedCompression.capacity, undefined);
  assert.equal(unresolved.checks.find((item) => item.id === "combine-buckling"), undefined);
  const concentric = design({
    section: angle, grade: "S275", axial: 40, lengthX: 200, lengthY: 200, lengthV: 200, restraint: "full", concentric: true,
  });
  const compression = concentric.checks.find((item) => item.id === "compression");
  assert.equal(compression.clause, "8.7.5");
  assert.notEqual(compression.status, "incomplete");
  const py = 275;
  const eps = Math.sqrt(275 / py);
  const lambda = 200 / 30;
  const lambdaV = 200 / angle.rv;
  const raw = Math.min(
    compressiveStrength(py, lambda, "c"),
    compressiveStrength(py, lambdaV, "c"),
  );
  const effX = Math.max(lambda, 0.5 * 85.8 * eps + 0.7 * lambda);
  const effV = Math.max(lambdaV, 0.35 * 85.8 * eps + 0.7 * lambdaV);
  const eff = Math.min(compressiveStrength(py, effX, "c"), compressiveStrength(py, effV, "c"));
  close(compression.capacity, angle.A * raw / 1000, 1e-6, "raw slenderness");
  assert.ok(eff < raw);
  assert.ok(compression.capacity > angle.A * eff / 1000 + 1);
  assert.doesNotMatch(compression.detail, /λeff|lambdaeff|8\.76/i);
  const withMoment = design({
    section: angle, grade: "S275", axial: 20, Mx: 1, lengthX: 1000, lengthY: 1000, lengthV: 1000, restraint: "simple", heel: "compression",
  });
  assert.equal(withMoment.checks.find((item) => item.id === "compression").clause, "8.7.5");
  const truss = design({
    section: angle, grade: "S275", axial: 10, lengthX: 1000, lengthY: 1000, lengthV: 800, restraint: "full", trussWeb: true,
  });
  const trussCompression = truss.checks.find((item) => item.id === "compression");
  assert.equal(trussCompression.clause, "8.7.9");
  assert.notEqual(trussCompression.status, "incomplete");
  const lx = Math.max(1000 / 30, 0.5 * 85.8 * eps + 0.7 * (1000 / 30));
  const lv = Math.max(800 / angle.rv, 0.35 * 85.8 * eps + 0.7 * (800 / angle.rv));
  const pc = Math.min(compressiveStrength(py, lx, "c"), compressiveStrength(py, lv, "c"));
  close(trussCompression.capacity, angle.A * pc / 1000, 1e-6, "clause 8.7.9 λeff");
  const channel = channelSection();
  const channelUnresolved = design({
    section: channel, grade: "S355", axial: 40, lengthX: 3000, lengthY: 3000, restraint: "full",
  });
  assert.equal(channelUnresolved.checks.find((item) => item.id === "compression").clause, "8.7.7");
  assert.equal(channelUnresolved.checks.find((item) => item.id === "compression").status, "incomplete");
  const channelConcentric = design({
    section: channel, grade: "S355", axial: 40, lengthX: 3000, lengthY: 3000, restraint: "full", concentric: true,
  });
  assert.equal(channelConcentric.checks.find((item) => item.id === "compression").clause, "8.7.5");
  const tee = {
    shape: "tee", h: 100, b: 100, tw: 10, tf: 10, bOut: 45,
    A: 1900, Ix: 1.2e6, Iy: 8e5, ix: 25, iy: 20,
    Zx: 20000, Zy: 12000, Sx: 30000, Sy: 18000,
  };
  const teeUnresolved = design({
    section: tee, grade: "S275", axial: 20, lengthX: 1000, lengthY: 1000, restraint: "full",
  });
  assert.equal(teeUnresolved.checks.find((item) => item.id === "compression").status, "incomplete");
  assert.equal(teeUnresolved.checks.find((item) => item.id === "compression").clause, "8.7.7");
  const rolled = design({
    section: SECTIONS.find((item) => item.id === "UB:127x76x13"),
    grade: "S355", axial: 40, lengthX: 3000, lengthY: 3000, restraint: "full",
  });
  assert.equal(rolled.checks.find((item) => item.id === "compression").clause, "8.7.5");
  const page = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("./app.js", import.meta.url), "utf8");
  assert.match(page, /The connection is concentric, so clause 8\.7\.7 does not apply/);
  assert.match(app, /concentric/);
});

test("a cantilever uses CmLT = 1 in Table 8.11, and a closed section keeps kyx = 0", () => {
  const section = SECTIONS.find((item) => item.id === "UB:127x76x13");
  const cantilever = design({
    section, grade: "S355", axial: 30, Mx: 5, lengthX: 1500, lengthY: 1500,
    restraint: "cantilever", cantileverSupport: "a", cantileverTip: "1", psiX: -1,
  });
  const buckling = cantilever.checks.find((item) => item.id === "combine-buckling");
  assert.equal(buckling.clause, "8.9.3");
  assert.match(buckling.detail, /Table 8\.11/);
  assert.match(buckling.detail, /CmLT = 1\.00/);
  const box = {
    shape: "box", h: 150, b: 150, t: 10, A: 5600,
    Ix: 1.8e7, Iy: 1.8e7, ix: 56, iy: 56,
    Zx: 2.4e5, Zy: 2.4e5, Sx: 2.8e5, Sy: 2.8e5,
  };
  const closed = design({
    section: box, grade: "S355", finish: "HF", axial: 100, Mx: 10, My: 0,
    lengthX: 3000, lengthY: 3000, restraint: "full",
  });
  const closedBuckling = closed.checks.find((item) => item.id === "combine-buckling");
  assert.equal(closedBuckling.clause, "8.9.3");
  assert.match(closedBuckling.detail, /Table 8\.10/);
  assert.match(closedBuckling.detail, /kyx = 0\.000/);
});

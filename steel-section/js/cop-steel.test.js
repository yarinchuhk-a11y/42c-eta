import assert from "node:assert/strict";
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

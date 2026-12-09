import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EXAMPLE,
  GUIDE,
  bearingCapacity,
  compactionPressure,
  coulombKa,
  designWall,
  factoredAngle,
  polygonAreaCentroid,
  rankineKa,
} from "./geoguide1.js";

function close(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: ${actual} vs ${expected} (tolerance ${tolerance})`,
  );
}

test("Table 6 and Table 7 partial factors", () => {
  assert.equal(GUIDE.load.wall, 1);
  assert.equal(GUIDE.load.soil, 1);
  assert.equal(GUIDE.load.water, 1);
  assert.equal(GUIDE.load.surchargeUnfavourable, 1.5);
  assert.equal(GUIDE.load.surchargeFavourable, 0);
  assert.equal(GUIDE.material.drainedShear, 1.2);
  assert.equal(GUIDE.material.baseFriction, 1.2);
  assert.equal(GUIDE.material.unitWeight, 1);
});

test("Figure 15 Rankine Ka for level ground is (1 − sin φ′) / (1 + sin φ′)", () => {
  for (const phi of [30, 32, 36, 38]) {
    const s = Math.sin((phi * Math.PI) / 180);
    close(rankineKa(phi, 0), (1 - s) / (1 + s), 1e-12, `φ′ ${phi}`);
  }
});

test("Figure 17 reduces to Rankine when α = 0 and δ = β", () => {
  close(coulombKa(30, 0, 0, 0), rankineKa(30, 0), 1e-12, "level");
  close(coulombKa(35, 10, 0, 10), rankineKa(35, 10), 1e-12, "slope");
});

test("a usual back batter is a negative Figure 17 α and it reduces Ka", () => {
  const vertical = coulombKa(35, 15, 0, 0);
  const batter = coulombKa(35, 15, -10, 0);
  assert.ok(batter < vertical);
  assert.ok(coulombKa(35, 15, 10, 0) > vertical);
});

test("§4.3.4 applies γm to tan φ′, not to the angle", () => {
  const phi = 38;
  const t = Math.tan((phi * Math.PI) / 180) / 1.2;
  close(factoredAngle(phi, 1.2), (Math.atan(t) * 180) / Math.PI, 1e-9, "φf");
  close(factoredAngle(phi, 1), phi, 1e-9, "service");
});

test("§6.8: Q1 of 10 kN/m on soil at 19 kN/m³ gives a compaction pressure of about 11 kPa", () => {
  const phm = compactionPressure(1, { K: 0.4, gamma: 19, Q1: 10 });
  close(phm, Math.sqrt((2 * 10 * 19) / Math.PI), 1e-9, "phm");
  assert.ok(phm > 10.5 && phm < 11.5);
});

test("Figure 27 depths zc and hc", () => {
  const K = 0.5;
  const gamma = 20;
  const Q1 = 10;
  const root = Math.sqrt((2 * Q1) / (Math.PI * gamma));
  const zc = K * root;
  const hc = root / K;
  const phm = Math.sqrt((2 * Q1 * gamma) / Math.PI);
  close(compactionPressure(zc / 2, { K, gamma, Q1 }), (gamma * (zc / 2)) / K, 1e-9, "upper line");
  close(compactionPressure((zc + hc) / 2, { K, gamma, Q1 }), phm, 1e-9, "plateau");
  close(compactionPressure(hc + 1, { K, gamma, Q1 }), K * gamma * (hc + 1), 1e-9, "overburden");
  close(compactionPressure(0.2, { K, gamma, Q1, sloping: true }), phm, 1e-9, "slope zc = 0");
});

test("Figure A2 factors at φ′ = 30° match the Vesic expressions printed on the figure", () => {
  const found = bearingCapacity({
    phiDeg: 30,
    c: 0,
    gammaPrime: 20,
    Bprime: 3,
    Qn: 100,
    Qs: 0,
    qPrime: 0,
    betaFrontDeg: 0,
    omegaDeg: 0,
    length: null,
  });
  const phi = (30 * Math.PI) / 180;
  const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.tan(Math.PI / 4 + phi / 2) ** 2;
  const Ngamma = 2 * (Nq + 1) * Math.tan(phi);
  close(found.Nq, 18.401, 0.01, "Nq");
  close(found.Nc, 30.14, 0.01, "Nc");
  close(found.Ngamma, Ngamma, 1e-9, "Nγ");
  close(found.qult, 0.5 * 20 * 3 * Ngamma, 1e-6, "strip, level, no shear");
  assert.equal(found.iq, 1);
});

test("rectangle centroid", () => {
  const poly = polygonAreaCentroid([
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 1 },
    { x: 0, y: 1 },
  ]);
  close(poly.area, 2, 1e-12, "area");
  close(poly.x, 1, 1e-12, "x");
  close(poly.y, 0.5, 1e-12, "y");
});

test("illustrative RC wall matches an independent Figure 15 and Figure 39 equilibrium", () => {
  const result = designWall(EXAMPLE);
  assert.equal(result.ok, true);
  assert.equal(result.verdict, "pass");

  const H = 4;
  const gamma = 19;
  const q = 10;
  const phi = 38;
  const s = Math.sin((phi * Math.PI) / 180);
  const ka = (1 - s) / (1 + s);
  const P = ka * (q * H + 0.5 * gamma * H * H);
  const yp = (q * H * H / 2 + gamma * H ** 3 / 6) / (q * H + 0.5 * gamma * H * H);
  const stem = 0.35 * 3.6 * 24;
  const base = 2.85 * 0.4 * 24;
  const soil = 1.8 * 3.6 * 19;
  const W = stem + base + soil;
  const xw = (stem * 0.875 + base * 1.425 + soil * 1.95) / W;
  const Mo = P * yp;
  const Mr = W * xw;
  const e = 2.85 / 2 - (Mr - Mo) / W;

  close(result.service.ka, ka, 1e-12, "service Ka");
  close(result.service.Pah, P, 0.02, "service Pa");
  close(result.service.yp, yp, 0.002, "service yp");
  close(result.service.W, W, 0.02, "W");
  close(result.service.e, e, 0.002, "e");
  assert.equal(result.checks.find((item) => item.id === "middle-third").status, "pass");
  assert.ok(e > 0 && e <= 2.85 / 6);

  const phiF = factoredAngle(38, 1.2);
  const sf = Math.sin((phiF * Math.PI) / 180);
  const kaF = (1 - sf) / (1 + sf);
  const qUls = 10 * 1.5;
  const Fa = kaF * (qUls * H + 0.5 * gamma * H * H);
  const deltaB = factoredAngle(34, 1.2);
  const Fr = W * Math.tan((deltaB * Math.PI) / 180);
  close(result.stability.Fa, Fa, 0.05, "ULS Fa");
  close(result.stability.Fr, Fr, 0.05, "ULS Fr");
  assert.ok(Fr / Fa > 1);
  assert.equal(result.checks.find((item) => item.id === "sliding").status, "pass");
  assert.equal(result.checks.find((item) => item.id === "overturning").status, "not-required");
  assert.equal(result.checks.find((item) => item.id === "bearing").status, "pass");
  assert.equal(result.checks.find((item) => item.id === "overall").status, "not-evaluated");

  const Ko = 1 - s;
  const Hs = 3.6;
  const V = Ko * (q * Hs + 0.5 * gamma * Hs * Hs);
  const M = Ko * (q * Hs * Hs / 2 + gamma * Hs ** 3 / 6);
  close(result.structural.stem.V, V, 0.05, "stem shear");
  close(result.structural.stem.M, M, 0.05, "stem moment");
  assert.equal(result.structural.status, "incomplete");
});

test("Rankine is refused when the slope is steeper than φ′/2", () => {
  const result = designWall({ ...EXAMPLE, beta: 25 });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /6\.5\.1/);
});

test("active structural option omits compaction and is no longer incomplete", () => {
  const result = designWall({ ...EXAMPLE, structural: "active" });
  assert.equal(result.structural.status, "calculated");
  assert.equal(result.structural.waived, true);
  const ka = rankineKa(38, 0);
  const Hs = 3.6;
  const V = ka * (10 * Hs + 0.5 * 19 * Hs * Hs);
  close(result.structural.stem.V, V, 0.05, "active stem shear");
});

test("compaction line load raises the stem shear above the at-rest triangle", () => {
  const plain = designWall(EXAMPLE);
  const compacted = designWall({ ...EXAMPLE, Q1: 10 });
  assert.equal(compacted.structural.status, "calculated");
  assert.ok(compacted.structural.stem.V > plain.structural.stem.V);
});

test("a narrow base fails sliding", () => {
  const result = designWall({ ...EXAMPLE, toe: 0.2, heel: 0.4, phiCv: 20, phi: 30 });
  assert.equal(result.ok, true);
  assert.equal(result.verdict, "fail");
  assert.equal(result.checks.find((item) => item.id === "sliding").status, "fail");
});

test("vertical gravity wall with δ = 0 matches Rankine on the back face", () => {
  const result = designWall({
    ...EXAMPLE,
    wallType: "gravity",
    H: 3,
    B: 1.5,
    topWidth: 1.5,
    frontOffset: 0,
    deltaMode: "zero",
    q: 0,
    embedment: 0,
    phi: 36,
    gamma: 20,
    gammaConcrete: 24,
    phiFound: 36,
    phiCv: 30,
  });
  assert.equal(result.ok, true);
  const phiF = factoredAngle(36, 1.2);
  const ka = rankineKa(phiF, 0);
  const Pa = 0.5 * ka * 20 * 9;
  close(result.stability.ka, ka, 1e-9, "Ka");
  close(result.stability.Pah, Pa, 0.02, "Pa");
  close(result.geometry.alphaDeg, 0, 1e-9, "alpha");
});

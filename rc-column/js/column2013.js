/**
 * Rectangular reinforced-concrete column.
 * Code of Practice for Structural Use of Concrete 2013 (2020 Edition),
 * clauses 4.2.4.1, 6.1.2.5, 6.2.1 and 9.5.
 * Clause numbers below are citations only.
 *
 * The February 2022 amendment adds plain-concrete linings at clause 6.2.3.
 * The June 2023 amendment does not change these column clauses.
 * The April 2024 amendment adds Figure 9.5(g), (h) and (i).
 * The 135° hook requirement is clause 9.5.2.2, not those figures.
 */

import { STEEL_FACTOR, ES, barArea, concreteShearStress, minimumShearStress } from "../../rc-beam/js/cop2013.js";

export const BAR_DIAMETERS = [12, 16, 20, 25, 32, 40];
export const EPS_CU = 0.0035;

const BRACED_BETA = {
  "1-1": 0.75, "1-2": 0.8, "1-3": 0.9,
  "2-1": 0.8, "2-2": 0.85, "2-3": 0.95,
  "3-1": 0.9, "3-2": 0.95, "3-3": 1,
};

const UNBRACED_BETA = {
  "1-1": 1.2, "1-2": 1.3, "1-3": 1.6,
  "2-1": 1.3, "2-2": 1.5, "2-3": 1.8,
  "3-1": 1.6, "3-2": 1.8,
  "4-1": 2.2,
};

const BIAXIAL_BETA = [
  [0, 1],
  [0.1, 0.88],
  [0.2, 0.77],
  [0.3, 0.65],
  [0.4, 0.53],
  [0.5, 0.42],
  [0.6, 0.3],
];

export function betaEnd(braced, top, bottom) {
  const key = `${top}-${bottom}`;
  const table = braced ? BRACED_BETA : UNBRACED_BETA;
  if (!Object.prototype.hasOwnProperty.call(table, key)) return null;
  return table[key];
}

/** Equation 6.51. b is the dimension the clause assigns to that direction. */
export function betaDeflection(le, b) {
  return (1 / 2000) * (le / b) ** 2;
}

export function minimumEccentricity(dimension) {
  return Math.min(0.05 * dimension, 20);
}

/** Equation 6.53. M1 is negative when the column is bent in double curvature. */
export function bracedInitialMoment(m1, m2) {
  return Math.max(0.4 * m1 + 0.6 * m2, 0.4 * m2);
}

/** Table 6.14. Linear between the stated values. At and above 0.6 the value stays 0.30. */
export function biaxialBeta(axialRatio) {
  if (axialRatio >= 0.6) return 0.3;
  if (axialRatio <= 0) return 1;
  for (let i = 1; i < BIAXIAL_BETA.length; i += 1) {
    const [x0, y0] = BIAXIAL_BETA[i - 1];
    const [x1, y1] = BIAXIAL_BETA[i];
    if (axialRatio <= x1) return y0 + ((axialRatio - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0.3;
}

/** Depth of the Figure 6.1 stress block, from the factors in equations 6.11 and 6.14. */
export function stressBlockFactor(fcu) {
  if (fcu <= 45) return 0.9;
  if (fcu <= 70) return 0.8;
  return 0.72;
}

/** Equation 6.50. Asc is deducted from the concrete area. Forces in N. */
export function axialCapacity(b, h, asc, fcu, fy) {
  const anc = b * h - asc;
  return 0.45 * fcu * anc + STEEL_FACTOR * fy * asc;
}

/**
 * Forces on a rectangular section for one neutral-axis depth.
 * x and bar y are measured from the compression face, in mm.
 * N is in N (compression positive). M is in Nmm about the centroid.
 */
export function sectionAtNeutralAxis({ width, depth, bars, fcu, fy, x }) {
  const lambda = stressBlockFactor(fcu);
  const block = Math.min(Math.max(lambda * x, 0), depth);
  const sigma = 0.45 * fcu;
  const fyd = STEEL_FACTOR * fy;
  let n = sigma * width * block;
  let m = n * (depth / 2 - block / 2);
  const steel = [];
  for (const bar of bars) {
    const strain = x > 1e-9 ? EPS_CU * (x - bar.y) / x : -EPS_CU;
    const raw = ES * strain;
    const fs = Math.sign(raw) * Math.min(Math.abs(raw), fyd);
    const displaced = bar.y >= -1e-9 && bar.y <= block + 1e-9 ? sigma : 0;
    const force = (fs - displaced) * bar.area;
    n += force;
    m += force * (depth / 2 - bar.y);
    steel.push({ y: bar.y, strain, fs, displaced, force });
  }
  return { n, m, block, steel };
}

export function momentCapacity(section, axialN) {
  const samples = [];
  const push = (x) => samples.push({ x, ...sectionAtNeutralAxis({ ...section, x }) });
  for (let i = 0; i <= 120; i += 1) push(section.depth * (0.02 + (1.8 * i) / 120));
  for (let i = 1; i <= 40; i += 1) push(section.depth * 2 * Math.pow(10, i / 10));
  samples.sort((a, b) => a.x - b.x);
  let best = null;
  for (let i = 1; i < samples.length; i += 1) {
    const left = samples[i - 1];
    const right = samples[i];
    if ((left.n - axialN) * (right.n - axialN) > 0) continue;
    if (right.n === left.n) continue;
    const t = (axialN - left.n) / (right.n - left.n);
    const x = left.x + t * (right.x - left.x);
    const exact = sectionAtNeutralAxis({ ...section, x });
    const candidate = { x, n: exact.n, m: exact.m };
    if (!best || Math.abs(candidate.m) > Math.abs(best.m)) best = candidate;
  }
  return best;
}

/**
 * Clause 6.1.2.5(c). As is longitudinal reinforcement in tension at this
 * axial force. A bar beyond mid-depth is omitted while its strain stays compressive.
 */
export function tensionReinforcementArea(section, fcu, fy, axialN) {
  if (!(axialN >= 0)) return 0;
  const capacity = momentCapacity({ ...section, fcu, fy }, axialN);
  if (!capacity) return 0;
  const state = sectionAtNeutralAxis({ ...section, fcu, fy, x: capacity.x });
  let area = 0;
  for (let i = 0; i < state.steel.length; i += 1) {
    if (state.steel[i].strain < -1e-10) area += section.bars[i].area;
  }
  return area;
}

function num(value) {
  if (value === "" || value == null) return NaN;
  return Number(value);
}

function addStep(steps, group, symbol, value, digits, unit, clause, detail) {
  steps.push({ group, symbol, value, digits, unit, clause, detail });
}

function fmt(value, digits) {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function endPair(larger, smaller, curvature) {
  const m2 = Math.max(Math.abs(larger), Math.abs(smaller));
  const minor = Math.min(Math.abs(larger), Math.abs(smaller));
  const m1 = curvature === "double" ? -minor : minor;
  return { m1, m2 };
}

function barsAlong(depth, countOnFace, sideCount, dPrime, area) {
  const bars = [
    { y: dPrime, area: countOnFace * area },
    { y: depth - dPrime, area: countOnFace * area },
  ];
  for (let i = 1; i <= sideCount; i += 1) {
    const y = dPrime + ((depth - 2 * dPrime) * i) / (sideCount + 1);
    bars.push({ y, area: 2 * area });
  }
  return bars;
}

function centreSpacing(face, count, dPrime) {
  if (count < 2) return Infinity;
  return (face - 2 * dPrime) / (count - 1);
}

function clearLimit(phi, hagg) {
  return Math.max(phi, hagg + 5, 20);
}

/**
 * One closed link restrains the corners. Alternate remaining bars need a crosstie.
 * The added legs are the crossties parallel to the face length.
 */
export function crosstieLegs(barsOnFace) {
  return Math.max(0, Math.floor((barsOnFace - 2) / 2));
}

function arrangementFits({ b, h, cover, linkDia, phi, hagg, nH, nB }) {
  const dPrime = cover + linkDia + phi / 2;
  if (!(dPrime > 0) || dPrime * 2 >= b || dPrime * 2 >= h) return null;
  const alongB = centreSpacing(b, nH, dPrime);
  const alongH = centreSpacing(h, 2 + nB, dPrime);
  const clear = clearLimit(phi, hagg);
  const clearB = alongB - phi;
  const clearH = alongH - phi;
  const within150 = alongB <= 150 + 1e-9 && alongH <= 150 + 1e-9;
  const clearOk = clearB + 1e-9 >= clear && clearH + 1e-9 >= clear;
  // 8.7.2 / 9.5.1: 100% laps at one section are a warning, not a reason to reject the arrangement.
  if (!within150 || !clearOk) return null;
  const area = barArea(phi);
  const count = 2 * nH + 2 * nB;
  const asc = count * area;
  return {
    phi, nH, nB, count, asc, dPrime, area,
    aboutX: { width: b, depth: h, bars: barsAlong(h, nH, nB, dPrime, area) },
    aboutY: { width: h, depth: b, bars: barsAlong(b, 2 + nB, nH - 2, dPrime, area) },
  };
}

function candidates(data) {
  const found = [];
  for (const phi of BAR_DIAMETERS) {
    if (data.linkDia + 1e-9 < Math.max(6, phi / 4)) continue;
    for (let nH = 2; nH <= 8; nH += 1) {
      for (let nB = 0; nB <= 6; nB += 1) {
        const item = arrangementFits({ ...data, phi, nH, nB });
        if (!item) continue;
        const rho = item.asc / (data.b * data.h);
        if (rho + 1e-12 < 0.008 || rho > 0.06 + 1e-12) continue;
        found.push(item);
      }
    }
  }
  found.sort((a, b) => a.asc - b.asc || a.phi - b.phi || a.count - b.count);
  return found;
}

function reductionK(nuz, nbal, axialN) {
  if (!(nuz > nbal)) return 1;
  return Math.min(1, Math.max(0, (nuz - axialN) / (nuz - nbal)));
}

function balancedLoad(data, dPrime) {
  const dx = data.h - dPrime;
  const dy = data.b - dPrime;
  return 0.25 * data.fcu * Math.max(data.b * dx, data.h * dy);
}

function axisMoment(axis, add) {
  if (!axis.slender) return { structural: axis.m2, mi: null, used: "end" };
  if (!axis.braced) return { structural: axis.m2 + add, mi: null, used: "unbraced" };
  const mi = bracedInitialMoment(axis.m1, axis.m2);
  const structural = Math.max(axis.m2, mi + add, axis.m1 + add / 2, 0);
  return { structural, mi, used: "braced" };
}

function applyMinimumEccentricity(mx, my, h, b, axialKn) {
  const eminX = minimumEccentricity(h);
  const eminY = minimumEccentricity(b);
  const floorX = axialKn * eminX / 1000;
  const floorY = axialKn * eminY / 1000;
  const xOk = mx + 1e-9 >= floorX;
  const yOk = my + 1e-9 >= floorY;
  if (xOk || yOk) return { mx, my, eminX, eminY, floorX, floorY, raised: null };
  const xRatio = floorX > 0 ? mx / floorX : 0;
  const yRatio = floorY > 0 ? my / floorY : 0;
  if (xRatio >= yRatio) return { mx: floorX, my, eminX, eminY, floorX, floorY, raised: "x" };
  return { mx, my: floorY, eminX, eminY, floorX, floorY, raised: "y" };
}

function buildActions(data, k, dPrime) {
  const axialN = data.nKn * 1000;
  const smaller = Math.min(data.b, data.h);
  const appliedX = data.x.m2 > 1e-9;
  const appliedY = data.y.m2 > 1e-9;
  const axialOnly = !appliedX && !appliedY && !data.induceX && !data.induceY;
  // Table 6.13 note: b is the smaller side. Clause 6.2.1.3(f) uses the
  // dimension in that plane only when bending is already significant about both axes.
  // Clauses 6.2.1.3(d) and (e) do not switch b to the larger side.
  const betaBFor = (depth) => (data.significantBoth ? depth : smaller);
  const addOf = (le, depth) => {
    const betaB = betaBFor(depth);
    const beta = betaDeflection(le, betaB);
    const au = beta * k * depth;
    const madd = data.nKn * au / 1000;
    return { beta, au, madd, betaB };
  };
  const none = { beta: 0, au: 0, madd: 0 };
  const useX = data.induceX || (data.x.slender && (appliedX || axialOnly));
  const useY = data.induceY || (data.y.slender && (appliedY || (axialOnly && !useX)));
  const xAdd = useX ? addOf(data.x.le, data.h) : { ...none, betaB: data.h };
  const yAdd = useY ? addOf(data.y.le, data.b) : { ...none, betaB: data.b };
  const xRes = axisMoment(data.x, xAdd.madd);
  const yRes = axisMoment(data.y, yAdd.madd);
  const emin = applyMinimumEccentricity(xRes.structural, yRes.structural, data.h, data.b, data.nKn);
  return {
    k, dPrime, axialN,
    x: { ...xRes, ...xAdd, design: emin.mx },
    y: { ...yRes, ...yAdd, design: emin.my },
    emin,
  };
}

function classifyAxis(braced, top, bottom, lo, depth, limit) {
  const beta = betaEnd(braced, top, bottom);
  if (beta == null) return { beta: null };
  const le = beta * lo;
  return { beta, le, slender: le / depth >= limit - 1e-12, ratio: le / depth, braced, top, bottom };
}

function describeEnds(top, bottom) {
  return `top ${top}, bottom ${bottom}`;
}

function nominalCoverCheck(data) {
  const pass = data.cover + 1e-9 >= data.hagg;
  return {
    id: "cover-nominal",
    pass,
    clause: "4.2.4.1(c)",
    detail: `Nominal cover is ${fmt(data.cover, 0)} mm and the aggregate size is ${fmt(data.hagg, 0)} mm.`,
  };
}

function mainBarCoverCheck(data, phi) {
  const provided = data.cover + data.linkDia;
  return {
    id: "cover-bar",
    pass: provided + 1e-9 >= phi,
    clause: "4.2.4.1(b)",
    detail: `Cover to a main bar is nominal cover plus the link diameter, ${fmt(provided, 0)} mm, against a ${fmt(phi, 0)} mm bar.`,
  };
}

/** 8.7.2 and 9.5.1: 100% laps at one section, summed bar diameters in one layer. */
function lapWarning(item, b, h) {
  const faces = [
    { name: "each face across b", sum: item.nH * item.phi, breadth: b },
    { name: "each face across h", sum: (2 + item.nB) * item.phi, breadth: h },
  ].filter((face) => face.sum > 0.4 * face.breadth + 1e-9);
  if (!faces.length) return null;
  const detail = faces
    .map((face) => `${face.name} sums to ${fmt(face.sum, 0)} mm, and 40% of ${fmt(face.breadth, 0)} mm is ${fmt(0.4 * face.breadth, 0)} mm`)
    .join("; ");
  return {
    clause: "8.7.2 / 9.5.1",
    text: `Lapping every bar at one section is limited to a sum of diameters, in a particular layer, of 40% of the breadth. ${detail}. Stagger the laps or use mechanical couplers. Clause 9.5.1(c) allows the longitudinal steel at laps to reach 10%. The 6% limit away from laps still applies.`,
  };
}

function evaluateArrangement(data, item, k) {
  const local = buildActions(data, k, item.dPrime);
  const nuz = axialCapacity(data.b, data.h, item.asc, data.fcu, data.fy);
  if (local.axialN > nuz + 1) return null;
  const demand = resolveDemand(data, local, item);
  const section = demand.axis === "x" ? item.aboutX : item.aboutY;
  const capacity = momentCapacity({ ...section, fcu: data.fcu, fy: data.fy }, local.axialN);
  if (!capacity || !Number.isFinite(capacity.m) || Math.abs(capacity.m) + 1e-6 < demand.moment * 1e6) return null;
  return { item, local, nuz, demand, capacity };
}

/**
 * Equation 6.49 for this arrangement. K does not depend on the moment,
 * so the value is closed-form. Clause 6.2.1.3(a) still allows K = 1.
 */
function arrangementK(data, item, axialN, useK) {
  if (!useK) return 1;
  const nuz = axialCapacity(data.b, data.h, item.asc, data.fcu, data.fy);
  const nbal = balancedLoad(data, item.dPrime);
  return reductionK(nuz, nbal, axialN);
}

function selectArrangement(data, pool, useK) {
  const axialN = data.nKn * 1000;
  for (const item of pool) {
    const chosen = evaluateArrangement(data, item, arrangementK(data, item, axialN, useK));
    if (chosen) return chosen;
  }
  return null;
}

function columnProvided(input) {
  if (!input || typeof input !== "object" || !input.provided || typeof input.provided !== "object") return null;
  const source = input.provided.longitudinal || input.provided;
  if (!source || typeof source !== "object" || source.diameter == null && source.count == null) return null;
  if (source.diameter == null || source.count == null) return null;
  return { diameter: source.diameter, count: source.count };
}

function wholeBarCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 1 || Math.abs(count - Math.round(count)) > 1e-6) return null;
  return Math.round(count);
}

function assessArrangement(data, item, k) {
  const local = buildActions(data, k, item.dPrime);
  const nuz = axialCapacity(data.b, data.h, item.asc, data.fcu, data.fy);
  const demand = resolveDemand(data, local, item);
  const section = demand.axis === "x" ? item.aboutX : item.aboutY;
  const capacity = momentCapacity({ ...section, fcu: data.fcu, fy: data.fy }, local.axialN);
  const axialOk = local.axialN <= nuz + 1;
  const momentOk = Boolean(capacity) && Number.isFinite(capacity.m) && Math.abs(capacity.m) + 1e-6 >= demand.moment * 1e6;
  return { item, local, nuz, demand, capacity, axialOk, momentOk };
}

function layoutProblem(data, phi, nH, nB) {
  const dPrime = data.cover + data.linkDia + phi / 2;
  if (!(dPrime > 0) || dPrime * 2 >= data.b || dPrime * 2 >= data.h) {
    return "the cover, link and bar diameter leave no room for the bars";
  }
  const alongB = centreSpacing(data.b, nH, dPrime);
  const alongH = centreSpacing(data.h, 2 + nB, dPrime);
  const clear = clearLimit(phi, data.hagg);
  const reasons = [];
  if (alongB - phi + 1e-9 < clear) reasons.push(`clear distance across b is ${fmt(alongB - phi, 0)} mm, below ${fmt(clear, 0)} mm`);
  if (alongH - phi + 1e-9 < clear) reasons.push(`clear distance across h is ${fmt(alongH - phi, 0)} mm, below ${fmt(clear, 0)} mm`);
  if (alongB > 150 + 1e-9) reasons.push(`centre spacing across b is ${fmt(alongB, 0)} mm, above 150 mm`);
  if (alongH > 150 + 1e-9) reasons.push(`centre spacing across h is ${fmt(alongH, 0)} mm, above 150 mm`);
  return reasons.join("; ");
}

/**
 * Place a user-entered bar size and count with the same face rules as candidates():
 * nH bars on each face across b, nB intermediate bars on each side, count = 2 nH + 2 nB.
 * Layouts stay in that search order. The caller keeps the first that resists the actions.
 */
function userColumnLayouts(data, spec) {
  const phi = Number(spec.diameter);
  const count = wholeBarCount(spec.count);
  if (!(phi > 0) || count == null) {
    return { items: [], detail: "Enter a bar size and the number of bars." };
  }
  if (count < 4 || count % 2 !== 0) {
    return {
      items: [],
      detail: `${count} bars cannot be arranged symmetrically. Use an even number, at least four.`,
    };
  }
  const splits = [];
  for (let nH = 2; nH <= 8; nH += 1) {
    for (let nB = 0; nB <= 6; nB += 1) {
      if (2 * nH + 2 * nB === count) splits.push({ nH, nB });
    }
  }
  if (!splits.length) {
    return {
      items: [],
      detail: `${count}T${fmt(phi, 0)} is outside the arrangements on this page. Each face across b can take 2 to 8 bars, with up to 6 intermediate bars on each side.`,
    };
  }
  const items = [];
  const failures = [];
  for (const split of splits) {
    const problem = layoutProblem(data, phi, split.nH, split.nB);
    if (problem) {
      failures.push(`${split.nH} bars on each face across b and ${split.nB} intermediate on each side: ${problem}`);
      continue;
    }
    const item = arrangementFits({ ...data, phi, nH: split.nH, nB: split.nB });
    if (item) items.push(item);
    else failures.push(`${split.nH} bars on each face across b and ${split.nB} intermediate on each side: the bars do not fit the section`);
  }
  if (!items.length) {
    return {
      items: [],
      detail: `${count}T${fmt(phi, 0)} does not meet the 150 mm restraint spacing or the clear-distance rule. ${failures[0] || ""}`.trim(),
    };
  }
  return { items, detail: "" };
}

function columnShearPasses(data, assessment) {
  const item = assessment.item;
  const smaller = Math.min(data.b, data.h);
  const svDetail = Math.min(12 * item.phi, smaller, 400);
  const legsX = 2 + crosstieLegs(item.nH);
  const legsY = 2 + crosstieLegs(2 + item.nB);
  return shearCheck(data, item, assessment.local, legsX, legsY, svDetail).check.pass;
}

/**
 * Keep the existing search order. Among layouts that already pass 150 mm,
 * clear distance, axial force and moment, prefer one that also passes shear.
 */
function selectUserColumn(data, items, useK) {
  const axialN = data.nKn * 1000;
  const passingAt = (kFor) => {
    const passing = [];
    let first = null;
    for (const item of items) {
      const assessment = assessArrangement(data, item, kFor(item));
      if (!first) first = assessment;
      if (assessment.axialOk && assessment.momentOk) passing.push(assessment);
    }
    return { passing, first };
  };
  let adoptedK1 = false;
  let { passing, first } = passingAt((item) => arrangementK(data, item, axialN, useK));
  if (!passing.length && useK) {
    const fallback = passingAt(() => 1);
    if (fallback.passing.length) {
      passing = fallback.passing;
      first = fallback.first;
      adoptedK1 = true;
    }
  }
  const chosen = passing.find((assessment) => columnShearPasses(data, assessment)) || passing[0] || first;
  if (chosen) chosen.capacityOk = Boolean(chosen.axialOk && chosen.momentOk);
  return { chosen, adoptedK1, legal: passing };
}

export function designColumn(input) {
  const checks = [];
  const notes = [];
  const steps = [];
  const data = readInput(input);
  if (data.error) {
    checks.push({ id: "input", pass: false, clause: "6.2.1", detail: data.error });
    return { ok: false, checks, notes, steps, input: data };
  }

  const ac = data.b * data.h;
  const larger = Math.max(data.b, data.h);
  const smaller = Math.min(data.b, data.h);
  addStep(steps, "Geometry", "b", data.b, 0, "mm", "6.2.1.1", "Dimension in the plane of My");
  addStep(steps, "Geometry", "h", data.h, 0, "mm", "6.2.1.1", "Dimension in the plane of Mx");
  addStep(steps, "Geometry", "lo", data.lo, 0, "mm", "6.2.1.1(e)", "Clear height between end restraints");

  if (larger > 4 * smaller + 1e-9) {
    checks.push({
      id: "wall",
      pass: false,
      clause: "5.2.1.1(e) / 9.5",
      detail: `The larger side is ${fmt(larger / smaller, 2)} times the smaller. Above 4, the member is a wall.`,
    });
    return { ok: false, checks, notes, steps, input: data };
  }
  checks.push({
    id: "wall",
    pass: true,
    clause: "5.2.1.1(e) / 9.5",
    detail: `Larger / smaller = ${fmt(larger / smaller, 2)}, not above 4, so the member is a column.`,
  });

  const thicknessLimit = 60 * smaller;
  const thicknessOk = data.lo <= thicknessLimit + 1e-9;
  checks.push({
    id: "clear-height",
    pass: thicknessOk,
    clause: "6.2.1.1(f)",
    detail: `lo = ${fmt(data.lo, 0)} mm. The limit is 60 × ${fmt(smaller, 0)} = ${fmt(thicknessLimit, 0)} mm.`,
  });
  addStep(steps, "Geometry", "lo,max", thicknessLimit, 0, "mm", "6.2.1.1(f)", "60 times the lesser side");
  if (!thicknessOk) return { ok: false, checks, notes, steps, input: data };

  if ((!data.xBraced && (data.xTop === 4 || data.xBottom === 4)) || (!data.yBraced && (data.yTop === 4 || data.yBottom === 4))) {
    const cantileverLimit = Math.min((100 * smaller * smaller) / larger, 60 * smaller);
    const cantileverOk = data.lo <= cantileverLimit + 1e-9;
    checks.push({
      id: "cantilever",
      pass: cantileverOk,
      clause: "Eq. 6.47",
      detail: `A free unbraced end: lo should not exceed 100b²/h or 60b. b = ${fmt(smaller, 0)} mm, h = ${fmt(larger, 0)} mm, limit ${fmt(cantileverLimit, 0)} mm.`,
    });
    addStep(steps, "Geometry", "lo,cant", cantileverLimit, 0, "mm", "Eq. 6.47", "The smaller of 100b²/h and 60b");
    if (!cantileverOk) return { ok: false, checks, notes, steps, input: data };
  }

  const x = classifyAxis(data.xBraced, data.xTop, data.xBottom, data.lo, data.h, data.xBraced ? 15 : 10);
  const y = classifyAxis(data.yBraced, data.yTop, data.yBottom, data.lo, data.b, data.yBraced ? 15 : 10);
  if (x.beta == null || y.beta == null) {
    checks.push({
      id: "beta",
      pass: false,
      clause: data.xBraced && data.yBraced ? "Table 6.11" : "Table 6.11 / 6.12",
      detail: "Tables 6.11 and 6.12 do not give β for this pair of end conditions.",
    });
    return { ok: false, checks, notes, steps, input: data };
  }
  data.x = { ...x, ...endPair(data.mx2, data.mx1, data.xCurve) };
  data.y = { ...y, ...endPair(data.my2, data.my1, data.yCurve) };

  addStep(steps, "Effective height", "βx", x.beta, 2, "", x.braced ? "Table 6.11" : "Table 6.12", describeEnds(data.xTop, data.xBottom));
  addStep(steps, "Effective height", "lex", x.le, 0, "mm", "Eq. 6.46", `${fmt(x.beta, 2)} × lo`);
  addStep(steps, "Effective height", "lex/h", x.ratio, 2, "", "6.2.1.1(b)", x.slender ? "Slender about x" : "Short about x");
  addStep(steps, "Effective height", "βy", y.beta, 2, "", y.braced ? "Table 6.11" : "Table 6.12", describeEnds(data.yTop, data.yBottom));
  addStep(steps, "Effective height", "ley", y.le, 0, "mm", "Eq. 6.46", `${fmt(y.beta, 2)} × lo`);
  addStep(steps, "Effective height", "ley/b", y.ratio, 2, "", "6.2.1.1(b)", y.slender ? "Slender about y" : "Short about y");

  const majorDepth = larger;
  const majorIsX = data.h >= data.b;
  const majorMoment = majorIsX ? Math.max(data.mx1, data.mx2) : Math.max(data.my1, data.my2);
  const minorMoment = majorIsX ? Math.max(data.my1, data.my2) : Math.max(data.mx1, data.mx2);
  const majorLe = majorIsX ? x.le : y.le;
  const slenderSomewhere = x.slender || y.slender;
  const induceMinor = slenderSomewhere && minorMoment <= 1e-9 && majorMoment > 1e-9
    && (majorDepth / smaller >= 3 - 1e-9 || majorLe / majorDepth > 20);
  data.induceX = induceMinor && !majorIsX;
  data.induceY = induceMinor && majorIsX;
  data.significantBoth = Math.max(data.mx1, data.mx2) > 1e-9 && Math.max(data.my1, data.my2) > 1e-9;
  if (induceMinor) {
    const deep = majorDepth / smaller >= 3 - 1e-9;
    const long = majorLe / majorDepth > 20;
    notes.push({
      clause: deep && long ? "6.2.1.3(d) / 6.2.1.3(e)" : deep ? "6.2.1.3(e)" : "6.2.1.3(d)",
      text: "There is no initial moment about the minor axis. The additional moment about that axis is included, and the section is checked by the biaxial method. The deflection factor uses the smaller side.",
    });
  } else if (slenderSomewhere && data.significantBoth) {
    notes.push({
      clause: "6.2.1.3(f)",
      text: "Bending is significant about both axes, so the deflection factor uses the section dimension in the plane being considered.",
    });
  }

  const short = !x.slender && !y.slender;
  checks.push({
    id: "slenderness",
    pass: true,
    clause: "6.2.1.1(b)",
    detail: short
      ? "Both lex/h and ley/b are below the short-column limits."
      : `Slender about ${[x.slender ? "x" : null, y.slender ? "y" : null].filter(Boolean).join(" and ")}.`,
  });

  checks.push(nominalCoverCheck(data));
  addStep(steps, "Cover", "c", data.cover, 0, "mm", "4.2.4.1(c)", "Nominal cover, compared with the aggregate size");
  notes.push({
    clause: "Table 4.2",
    text: "Nominal cover for durability depends on the exposure condition. No exposure class is entered, so Table 4.2 is not applied.",
  });

  const providedBars = columnProvided(input);
  const useK = slenderSomewhere || induceMinor;
  let chosen = null;
  let legalSplits = [];
  if (providedBars) {
    const layouts = userColumnLayouts(data, providedBars);
    if (!layouts.items.length) {
      checks.push({
        id: "bars",
        pass: false,
        clause: "9.5.1 / 9.5.2.2",
        detail: layouts.detail,
      });
      return { ok: false, checks, notes, steps, input: data, userProvided: true };
    }
    const selected = selectUserColumn(data, layouts.items, useK);
    chosen = selected.chosen;
    legalSplits = selected.legal;
    if (selected.adoptedK1) {
      notes.push({
        clause: "6.2.1.3(a)",
        text: "K is taken as 1. Clause 6.2.1.3(a) allows that value, and it is conservative.",
      });
    }
  } else {
    const pool = candidates(data);
    if (!pool.length) {
      checks.push({
        id: "bars",
        pass: false,
        clause: "9.5.1 / 9.5.2.1",
        detail: "No bar arrangement meets 0.8% to 6%, the 12 mm minimum, the link-diameter rule, the 150 mm restraint spacing and the clear-spacing rule.",
      });
      return { ok: false, checks, notes, steps, input: data };
    }

    chosen = selectArrangement(data, pool, useK);
    if (!chosen && useK) {
      const fallback = selectArrangement(data, pool, false);
      if (fallback) {
        notes.push({
          clause: "6.2.1.3(a)",
          text: "K is taken as 1. Clause 6.2.1.3(a) allows that value, and it is conservative.",
        });
        chosen = fallback;
      }
    }

    if (!chosen) {
      const probeItem = pool[pool.length - 1];
      const probe = buildActions(data, arrangementK(data, probeItem, data.nKn * 1000, useK), probeItem.dPrime);
      recordActionSteps(steps, data, probe);
      checks.push({
        id: "capacity",
        pass: false,
        clause: "6.2.1.4(a)",
        detail: "No arrangement within 0.8% to 6% resists the design axial force and moment.",
      });
      return { ok: false, checks, notes, steps, input: data, actions: probe };
    }
    chosen.capacityOk = true;
  }

  if (!chosen.capacity) {
    checks.push({
      id: "capacity",
      pass: false,
      clause: "6.2.1.4(a)",
      detail: "The provided bars do not balance the design axial force.",
    });
    return { ok: false, checks, notes, steps, input: data, userProvided: Boolean(providedBars) };
  }

  const { item, nuz, demand, capacity } = chosen;
  const actions = chosen.local;
  const nbal = balancedLoad(data, item.dPrime);
  recordActionSteps(steps, data, actions);
  addStep(steps, "Axial capacity", "Asc", item.asc, 0, "mm²", "Eq. 6.50", `${item.count}T${item.phi}`);
  addStep(steps, "Axial capacity", "Nuz", nuz / 1000, 1, "kN", "Eq. 6.50", "0.45 fcu Anc + 0.87 fy Asc");
  if (slenderSomewhere || induceMinor) {
    addStep(steps, "Axial capacity", "Nbal", nbal / 1000, 1, "kN", "Eq. 6.49", "0.25 fcu b d, using the larger of the two axes");
    addStep(steps, "Axial capacity", "K", actions.k, 3, "", "Eq. 6.49", "(Nuz − N) / (Nuz − Nbal), not above 1");
  }
  addStep(steps, "Flexure", "x", capacity.x, 1, "mm", "6.1.2.4(a)", "Neutral-axis depth for the design axial force. Stress block of Figure 6.1, εcu = 0.0035.");
  addStep(steps, "Flexure", "Mcap", Math.abs(capacity.m) / 1e6, 2, "kNm", "6.2.1.4(a)", `About the ${demand.axis} axis`);

  const rho = item.asc / ac;
  const capacityBase = `Mcap = ${fmt(Math.abs(capacity.m) / 1e6, 2)} kNm against M' = ${fmt(demand.moment, 2)} kNm. N = ${fmt(data.nKn, 1)} kN against Nuz = ${fmt(nuz / 1000, 1)} kN.`;
  checks.push({
    id: "capacity",
    pass: chosen.capacityOk !== false,
    clause: "6.2.1.4(a)",
    detail: chosen.capacityOk === false
      ? `${capacityBase} The provided bars do not resist the design axial force and moment.`
      : capacityBase,
  });
  const steelOk = rho >= 0.008 - 1e-12 && rho <= 0.06 + 1e-12 && item.phi + 1e-9 >= 12 && item.count >= 4;
  checks.push({
    id: "steel-area",
    pass: steelOk,
    clause: "9.5.1",
    detail: `Asc / Ac = ${fmt(rho * 100, 2)}%. The limits used are 0.8% and 6% for a vertically cast column. Bars are ${item.phi} mm, at least 12 mm, and there are ${item.count}, at least four.`,
  });

  const svDetail = Math.min(12 * item.phi, smaller, 400);
  const legsX = 2 + crosstieLegs(item.nH);
  const legsY = 2 + crosstieLegs(2 + item.nB);
  const shear = shearCheck(data, item, actions, legsX, legsY, svDetail);
  const sv = shear.sv;
  const sideWord = item.nB === 1 ? "bar" : "bars";
  const layout = `${item.nH} bars on each face across b, ${item.nB} intermediate ${sideWord} on each side`;
  addStep(steps, "Cover", "c+φv", data.cover + data.linkDia, 0, "mm", "4.2.4.1(b)", "Nominal cover plus the link diameter, compared with the main-bar diameter");
  addStep(steps, "Reinforcement", "ρ", rho * 100, 2, "%", "9.5.1", `${item.count}T${item.phi}, ${layout}`);
  addStep(steps, "Links", "φv,min", Math.max(6, item.phi / 4), 1, "mm", "9.5.2.1", "The greater of 6 mm and one-quarter of the largest longitudinal bar");
  addStep(steps, "Links", "sv", sv, 0, "mm", shear.clause, shear.stepDetail);
  for (const plane of [shear.x, shear.y]) {
    addStep(steps, "Shear", `V${plane.axis}`, plane.shearKn, 2, "kN", "6.2.1.4(e)", plane.axis === "x" ? "Shear paired with Mx and h" : "Shear paired with My and b");
    addStep(steps, "Shear", `v${plane.axis}`, plane.v, 3, "N/mm²", "6.1.2.5(a)", `Compared with vmax ${fmt(plane.vmax, 2)} N/mm²`);
    addStep(steps, "Shear", `As${plane.axis}`, plane.as, 0, "mm²", "6.1.2.5(c)", "Longitudinal bars in tension on this plane. Bars still in compression are excluded.");
    if (!plane.exempt) {
      addStep(steps, "Shear", `vc′${plane.axis}`, plane.vcPrime, 3, "N/mm²", "6.1.2.5(k)", "vc with the axial enhancement. Vh/M is not taken above 1.");
      if (plane.stress != null) {
        addStep(steps, "Shear", `vr${plane.axis}`, plane.vr, 3, "N/mm²", "Table 6.2 note 2", data.fcu <= 40 ? "fcu ≤ 40, so vr = 0.4" : "0.4 (fcu/40)^(2/3), with fcu not taken above 80");
      }
    }
  }
  checks.push(mainBarCoverCheck(data, item.phi));
  checks.push({
    id: "links",
    pass: data.linkDia + 1e-9 >= Math.max(6, item.phi / 4) && sv > 0,
    clause: "9.5.2.1",
    detail: `T${data.linkDia} closed links at ${fmt(sv, 0)} mm. The diameter is at least the greater of 6 mm and one-quarter of the largest longitudinal bar.`,
  });
  checks.push({
    id: "link-restraint",
    pass: true,
    clause: "9.5.2.2",
    detail: "No bar in a compression zone is more than 150 mm from a restrained bar. The closed link restrains the corners and alternate bars are tied. Centre spacing is kept to 150 mm. Hooks turn through at least 135°. Figure 9.5(g), (h) and (i), added in April 2024, are arrangement details and are not the source of the hook rule.",
  });
  checks.push(shear.check);
  const laps = lapWarning(item, data.b, data.h);
  if (laps) notes.push(laps);
  if (legalSplits.length > 1) {
    const others = legalSplits
      .filter((assessment) => assessment.item !== item)
      .map((assessment) => {
        const sideWord = assessment.item.nB === 1 ? "bar" : "bars";
        return `${assessment.item.nH} bars on each face across b and ${assessment.item.nB} intermediate ${sideWord} on each side`;
      });
    if (others.length) {
      notes.push({
        id: "other-splits",
        clause: "9.5.2.2",
        text: `This bar count also satisfies the 150 mm restraint spacing, the clear distance, and the axial force and moment with ${others.join("; ")}.`,
      });
    }
  }
  if (demand.biaxial) {
    notes.push({
      clause: "6.2.1.4(d)",
      text: "The two design moments are replaced by one increased moment about the more adverse axis. h′ and b′ are the effective depths to the centre of the outer bars.",
    });
  }
  if ((!data.x.braced && data.x.slender) || (!data.y.braced && data.y.slender)) {
    notes.push({
      clause: "6.2.1.3(g)",
      text: "The joint-stiffness ratio is not an input, so the whole additional moment is taken at the critical end.",
    });
  }
  notes.push({
    clause: "6.1.2.4(c)",
    text: "Concrete strain at the compression face is 0.0035, the value implied for fcu not above 60 N/mm². The stress block is Figure 6.1, as clause 6.2.1.4(a) allows through clause 6.1.2.4(a).",
  });

  const ok = checks.every((check) => check.pass !== false);
  const result = {
    ok,
    checks,
    notes,
    steps,
    input: data,
    actions,
    steel: {
      diameter: item.phi,
      count: item.count,
      acrossB: item.nH,
      sideExtras: item.nB,
      area: item.asc,
      rho,
      dPrime: item.dPrime,
      layout,
    },
    links: { diameter: data.linkDia, spacing: sv, legsX, legsY },
    capacity: { nuz, nbal, x: capacity.x, m: Math.abs(capacity.m), moment: demand.moment, axis: demand.axis },
    shear,
    short,
  };
  if (providedBars) result.userProvided = true;
  return result;
}

function resolveDemand(data, actions, item) {
  const mx = actions.x.design;
  const my = actions.y.design;
  const hPrime = data.h - item.dPrime;
  const bPrime = data.b - item.dPrime;
  const axialRatio = actions.axialN / (data.b * data.h * data.fcu);
  if (mx > 1e-9 && my > 1e-9) {
    const beta = biaxialBeta(axialRatio);
    if (mx / hPrime >= my / bPrime) {
      const moment = mx + beta * (hPrime / bPrime) * my;
      return { axis: "x", moment, beta, hPrime, bPrime, axialRatio, biaxial: true, mx, my };
    }
    const moment = my + beta * (bPrime / hPrime) * mx;
    return { axis: "y", moment, beta, hPrime, bPrime, axialRatio, biaxial: true, mx, my };
  }
  if (my > mx) return { axis: "y", moment: my, beta: null, hPrime, bPrime, axialRatio, biaxial: false, mx, my };
  return { axis: "x", moment: mx, beta: null, hPrime, bPrime, axialRatio, biaxial: false, mx, my };
}

function recordActionSteps(steps, data, actions) {
  addStep(steps, "Design moments", "Mx2", data.x.m2, 2, "kNm", "6.2.1.3", data.xCurve === "double" ? "Larger end moment. The other end is taken as double curvature." : "Larger end moment.");
  addStep(steps, "Design moments", "Mx1", data.x.m1, 2, "kNm", "6.2.1.3(b)", "Smaller end moment, negative in double curvature");
  if (actions.x.mi != null) addStep(steps, "Design moments", "Mix", actions.x.mi, 2, "kNm", "Eq. 6.53", "0.4 Mx1 + 0.6 Mx2, not less than 0.4 Mx2");
  if (actions.x.madd > 0) {
    addStep(steps, "Additional moment", "βa,x", actions.x.beta, 3, "", "Eq. 6.51", `(lex / ${fmt(actions.x.betaB, 0)})² / 2000`);
    addStep(steps, "Additional moment", "aux", actions.x.au, 2, "mm", "Eq. 6.48", "βa K h");
    addStep(steps, "Additional moment", "Madd,x", actions.x.madd, 2, "kNm", "Eq. 6.52", "N au");
  }
  addStep(steps, "Design moments", "My2", data.y.m2, 2, "kNm", "6.2.1.3", data.yCurve === "double" ? "Larger end moment. The other end is taken as double curvature." : "Larger end moment.");
  addStep(steps, "Design moments", "My1", data.y.m1, 2, "kNm", "6.2.1.3(b)", "Smaller end moment, negative in double curvature");
  if (actions.y.mi != null) addStep(steps, "Design moments", "Miy", actions.y.mi, 2, "kNm", "Eq. 6.53", "0.4 My1 + 0.6 My2, not less than 0.4 My2");
  if (actions.y.madd > 0) {
    addStep(steps, "Additional moment", "βa,y", actions.y.beta, 3, "", "Eq. 6.51", `(ley / ${fmt(actions.y.betaB, 0)})² / 2000`);
    addStep(steps, "Additional moment", "auy", actions.y.au, 2, "mm", "Eq. 6.48", "βa K b");
    addStep(steps, "Additional moment", "Madd,y", actions.y.madd, 2, "kNm", "Eq. 6.52", "N au");
  }
  addStep(steps, "Minimum eccentricity", "emin,x", actions.emin.eminX, 1, "mm", "6.2.1.2(d)", "0.05h, but not more than 20 mm");
  addStep(steps, "Minimum eccentricity", "emin,y", actions.emin.eminY, 1, "mm", "6.2.1.2(d)", "0.05b, but not more than 20 mm");
  addStep(steps, "Design moments", "Mx", actions.x.design, 2, "kNm", "6.2.1.2(d)", actions.emin.raised === "x" ? "Raised to emin N. Only one axis is raised." : "Design moment about x");
  addStep(steps, "Design moments", "My", actions.y.design, 2, "kNm", "6.2.1.2(d)", actions.emin.raised === "y" ? "Raised to emin N. Only one axis is raised." : "Design moment about y");
  if (actions.x.design > 1e-9 && actions.y.design > 1e-9) {
    const itemPrime = actions.dPrime;
    const hPrime = data.h - itemPrime;
    const bPrime = data.b - itemPrime;
    const ratio = actions.axialN / (data.b * data.h * data.fcu);
    const beta = biaxialBeta(ratio);
    addStep(steps, "Biaxial", "N/bhfcu", ratio, 3, "", "Table 6.14", "Interpolation between the stated values");
    addStep(steps, "Biaxial", "β", beta, 3, "", "Table 6.14", "Coefficient in equations 6.57 and 6.58");
    addStep(steps, "Biaxial", "h′", hPrime, 1, "mm", "Fig. 6.18", "Effective depth about x, to the centre of the outer bar");
    addStep(steps, "Biaxial", "b′", bPrime, 1, "mm", "Fig. 6.18", "Effective depth about y, to the centre of the outer bar");
    const increased = actions.x.design / hPrime >= actions.y.design / bPrime
      ? actions.x.design + beta * (hPrime / bPrime) * actions.y.design
      : actions.y.design + beta * (bPrime / hPrime) * actions.x.design;
    const symbol = actions.x.design / hPrime >= actions.y.design / bPrime ? "Mx′" : "My′";
    const clause = actions.x.design / hPrime >= actions.y.design / bPrime ? "Eq. 6.57" : "Eq. 6.58";
    addStep(steps, "Biaxial", symbol, increased, 2, "kNm", clause, "Increased uniaxial moment");
  }
}

function shearPlane(data, item, actions, axis, legs) {
  const depth = axis === "x" ? data.h : data.b;
  const width = axis === "x" ? data.b : data.h;
  const section = axis === "x" ? item.aboutX : item.aboutY;
  const moment = Math.max(axis === "x" ? actions.x.design : actions.y.design, 0);
  const shearKn = Math.max(axis === "x" ? data.vx : data.vy, 0);
  const d = depth - item.dPrime;
  const e = data.nKn > 0 ? (moment / data.nKn) * 1000 : Infinity;
  const v = d > 0 && width > 0 ? (shearKn * 1000) / (width * d) : Infinity;
  const vmax = Math.min(0.8 * Math.sqrt(data.fcu), 7);
  const as = tensionReinforcementArea(section, data.fcu, data.fy, actions.axialN);
  const concrete = concreteShearStress(data.fcu, as, width, Math.max(d, 0), true);
  const vr = minimumShearStress(data.fcu).vr;
  const vhOverM = moment > 1e-9 ? Math.min(1, (shearKn * depth) / (moment * 1000)) : 1;
  const vcPrime = concrete.vc + 0.6 * (actions.axialN / (data.b * data.h)) * vhOverM;
  const exempt = e <= 0.6 * depth + 1e-9 && v <= vmax + 1e-9;
  let stress = null;
  let asvPerS = null;
  if (!exempt && v > vcPrime && v <= vmax + 1e-9) {
    stress = Math.max(v - vcPrime, vr);
    asvPerS = (width * stress) / (STEEL_FACTOR * data.fyv);
  }
  return {
    axis, depth, width, d, moment, shearKn, e, v, vmax, as,
    vc: concrete.vc, vr, vhOverM, vcPrime, exempt, stress, asvPerS, legs,
  };
}

function planeSentence(plane) {
  const name = plane.axis === "x" ? "Vx with Mx and h" : "Vy with My and b";
  if (plane.v > plane.vmax + 1e-9) {
    return `${name}: v = ${fmt(plane.v, 3)} N/mm² exceeds ${fmt(plane.vmax, 2)} N/mm².`;
  }
  if (plane.exempt) {
    return `${name}: M/N = ${fmt(plane.e, 1)} mm does not exceed 0.6 × ${fmt(plane.depth, 0)} mm, and v = ${fmt(plane.v, 3)} N/mm² is within ${fmt(plane.vmax, 2)} N/mm².`;
  }
  if (plane.stress != null) {
    return `${name}: v = ${fmt(plane.v, 3)} N/mm², vc′ = ${fmt(plane.vcPrime, 3)} N/mm². Links use max(v − vc′, vr = ${fmt(plane.vr, 3)}) = ${fmt(plane.stress, 3)} N/mm².`;
  }
  return `${name}: v = ${fmt(plane.v, 3)} N/mm² does not exceed vc′ = ${fmt(plane.vcPrime, 3)} N/mm².`;
}

function shearCheck(data, item, actions, legsX, legsY, svDetail) {
  const x = shearPlane(data, item, actions, "x", legsX);
  const y = shearPlane(data, item, actions, "y", legsY);
  let sv = svDetail;
  for (const plane of [x, y]) {
    if (!(plane.asvPerS > 0)) continue;
    const asv = plane.legs * barArea(data.linkDia);
    sv = Math.min(sv, asv / plane.asvPerS);
  }
  sv = Math.floor((sv + 1e-9) / 5) * 5;
  const over = x.v > x.vmax + 1e-9 || y.v > y.vmax + 1e-9;
  const pass = !over && sv > 0 && Number.isFinite(x.v) && Number.isFinite(y.v);
  const linked = x.stress != null || y.stress != null;
  const clause = over
    ? "6.1.2.5(a)"
    : x.exempt && y.exempt
      ? "6.2.1.4(e)(ii)"
      : linked
        ? "Table 6.2 / 6.2.1.4(e)"
        : "6.2.1.4(e)";
  const detail = `${planeSentence(x)} ${planeSentence(y)}`;
  const stepDetail = linked
    ? "The tighter of the detailing limit and the shear spacing on each plane."
    : "Least of 12φ, the lesser side and 400 mm.";
  const check = { id: "shear", pass, clause, detail };
  return { sv, clause, detail, stepDetail, check, x, y, v: Math.max(x.v, y.v), vmax: x.vmax };
}

function readInput(input) {
  const data = {
    b: num(input.b),
    h: num(input.h),
    cover: num(input.cover),
    linkDia: num(input.linkDia),
    hagg: num(input.hagg),
    fcu: num(input.fcu),
    fy: num(input.fy),
    fyv: num(input.fyv),
    lo: num(input.lo),
    nKn: num(input.n),
    mx2: num(input.mx2),
    mx1: num(input.mx1),
    my2: num(input.my2),
    my1: num(input.my1),
    vx: input.vx === "" || input.vx == null ? 0 : num(input.vx),
    vy: input.vy === "" || input.vy == null ? 0 : num(input.vy),
    xBraced: input.xBraced !== "unbraced",
    yBraced: input.yBraced !== "unbraced",
    xTop: Number(input.xTop ?? 2),
    xBottom: Number(input.xBottom ?? 1),
    yTop: Number(input.yTop ?? 2),
    yBottom: Number(input.yBottom ?? 1),
    xCurve: input.xCurve === "double" ? "double" : "single",
    yCurve: input.yCurve === "double" ? "double" : "single",
  };
  const positive = ["b", "h", "cover", "linkDia", "hagg", "fcu", "fy", "fyv", "lo"];
  for (const key of positive) {
    if (!(data[key] > 0)) return { error: "Enter the section, clear height, cover, link, aggregate and material strengths." };
  }
  if (!(data.nKn >= 0) || !(data.mx1 >= 0) || !(data.mx2 >= 0) || !(data.my1 >= 0) || !(data.my2 >= 0)) {
    return { error: "Enter the axial force and the end moments. Shear may be left blank." };
  }
  if (!(data.vx >= 0) || !(data.vy >= 0)) return { error: "Shear forces cannot be negative on this page." };
  if (data.fcu > 60) return { error: "This page uses εcu = 0.0035, which clause 6.1.2.4(c) states for fcu not above 60 N/mm²." };
  const ends = [data.xTop, data.xBottom, data.yTop, data.yBottom];
  if (ends.some((value) => ![1, 2, 3, 4].includes(value))) return { error: "End conditions are numbered 1 to 4." };
  if ((data.xBraced && data.xTop === 4) || (data.yBraced && data.yTop === 4)) {
    return { error: "A braced column has no free end in Table 6.11. Condition 4 is only for an unbraced column." };
  }
  return data;
}

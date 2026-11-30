/**
 * Solid slab design to the Code of Practice for Structural Use of Concrete
 * 2013 (2020 Edition). The February 2022, June 2023 and April 2024
 * amendments do not replace clauses 6.1.3, 6.1.5.7, 7.2, 7.3.4 or 9.3.
 * Ribbed slabs (6.1.4) and flat slabs (6.1.5) are separate methods and are
 * not designed here. Clause numbers are citations.
 *
 * Moments and shears are per metre width. Lengths are mm unless noted.
 * The ultimate load n is kN/m². Moments are kNm/m.
 */

import {
  BAR_DIAMETERS,
  barArea,
  concreteShearStress,
  flexureSection,
  minimumShearStress,
} from "../../rc-beam/js/cop2013.js";
import {
  crackWidthAt,
  crackedSection,
  estimatedServiceStress,
} from "../../rc-beam/js/torsion-sls.js";

const RATIOS = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2];

/** Table 6.6. Null means that edge does not exist (the em dash in the table). */
const TABLE_66 = {
  interior: {
    label: "Interior panel, four edges continuous",
    shortNeg: [0.031, 0.037, 0.042, 0.046, 0.05, 0.053, 0.059, 0.063],
    shortPos: [0.024, 0.028, 0.032, 0.035, 0.037, 0.04, 0.044, 0.048],
    longNeg: 0.032,
    longPos: 0.024,
    basic: 26,
  },
  "one-short": {
    label: "One short edge discontinuous",
    shortNeg: [0.039, 0.044, 0.048, 0.052, 0.055, 0.058, 0.063, 0.067],
    shortPos: [0.029, 0.033, 0.036, 0.039, 0.041, 0.043, 0.047, 0.05],
    longNeg: 0.037,
    longPos: 0.028,
    basic: 26,
  },
  "one-long": {
    label: "One long edge discontinuous",
    shortNeg: [0.039, 0.049, 0.056, 0.062, 0.068, 0.073, 0.082, 0.089],
    shortPos: [0.03, 0.036, 0.042, 0.047, 0.051, 0.055, 0.062, 0.067],
    longNeg: 0.037,
    longPos: 0.028,
    basic: 26,
  },
  adjacent: {
    label: "Two adjacent edges discontinuous",
    shortNeg: [0.047, 0.056, 0.063, 0.069, 0.074, 0.078, 0.087, 0.093],
    shortPos: [0.036, 0.042, 0.047, 0.051, 0.055, 0.059, 0.065, 0.07],
    longNeg: 0.045,
    longPos: 0.034,
    basic: 26,
  },
  "two-short": {
    label: "Two short edges discontinuous",
    shortNeg: [0.046, 0.05, 0.054, 0.057, 0.06, 0.062, 0.067, 0.07],
    shortPos: [0.034, 0.038, 0.04, 0.043, 0.045, 0.047, 0.05, 0.053],
    longNeg: null,
    longPos: 0.034,
    basic: 26,
  },
  "two-long": {
    label: "Two long edges discontinuous",
    shortNeg: null,
    shortPos: [0.034, 0.046, 0.056, 0.065, 0.072, 0.078, 0.091, 0.1],
    longNeg: 0.045,
    longPos: 0.034,
    basic: 26,
  },
  "three-long": {
    label: "Three edges discontinuous, one long edge continuous",
    shortNeg: [0.057, 0.065, 0.071, 0.076, 0.081, 0.084, 0.092, 0.098],
    shortPos: [0.043, 0.048, 0.053, 0.057, 0.06, 0.063, 0.069, 0.074],
    longNeg: null,
    longPos: 0.044,
    basic: 23,
  },
  "three-short": {
    label: "Three edges discontinuous, one short edge continuous",
    shortNeg: null,
    shortPos: [0.042, 0.054, 0.063, 0.071, 0.078, 0.084, 0.096, 0.105],
    longNeg: 0.058,
    longPos: 0.044,
    basic: 23,
  },
  "four-discontinuous": {
    label: "Four edges discontinuous, corners restrained",
    shortNeg: null,
    shortPos: [0.055, 0.065, 0.074, 0.081, 0.087, 0.092, 0.103, 0.111],
    longNeg: null,
    longPos: 0.056,
    basic: 20,
  },
};

/** Table 6.7. The slab shear check uses the largest coefficient for the panel. */
const TABLE_67 = {
  interior: { vx: [0.33, 0.36, 0.39, 0.41, 0.43, 0.45, 0.48, 0.5], vy: 0.33 },
  "one-short": { vx: [0.36, 0.39, 0.42, 0.44, 0.45, 0.47, 0.5, 0.52], vy: [0.36, 0.24] },
  "one-long": { vx: [0.36, 0.4, 0.44, 0.47, 0.49, 0.51, 0.55, 0.59], disc: [0.24, 0.27, 0.29, 0.31, 0.32, 0.34, 0.36, 0.38], vy: 0.36 },
  adjacent: { vx: [0.4, 0.44, 0.47, 0.5, 0.52, 0.54, 0.57, 0.6], disc: [0.26, 0.29, 0.31, 0.33, 0.34, 0.35, 0.38, 0.4], vy: [0.4, 0.26] },
  "two-short": { vx: [0.4, 0.43, 0.45, 0.47, 0.48, 0.49, 0.52, 0.54], vy: 0.26 },
  "two-long": { vx: [0.26, 0.3, 0.33, 0.36, 0.38, 0.4, 0.44, 0.47], vy: 0.4 },
  "three-long": { vx: [0.45, 0.48, 0.51, 0.53, 0.55, 0.57, 0.6, 0.63], disc: [0.3, 0.32, 0.34, 0.35, 0.36, 0.37, 0.39, 0.41], vy: 0.29 },
  "three-short": { vx: [0.29, 0.33, 0.36, 0.38, 0.4, 0.42, 0.45, 0.48], vy: [0.45, 0.3] },
  "four-discontinuous": { vx: [0.33, 0.36, 0.39, 0.41, 0.43, 0.45, 0.48, 0.5], vy: 0.33 },
};

function interpolate(values, ratio) {
  if (values == null) return null;
  if (ratio <= RATIOS[0]) return values[0];
  if (ratio >= RATIOS[RATIOS.length - 1]) return values[values.length - 1];
  for (let i = 0; i < RATIOS.length - 1; i += 1) {
    if (ratio <= RATIOS[i + 1] + 1e-12) {
      const t = (ratio - RATIOS[i]) / (RATIOS[i + 1] - RATIOS[i]);
      return values[i] + t * (values[i + 1] - values[i]);
    }
  }
  return values[values.length - 1];
}

/** Equations 6.26 and 6.27. These reproduce Table 6.5. */
export function simplySupportedCoefficients(ratio) {
  const r4 = ratio ** 4;
  const r2 = ratio ** 2;
  const denom = 8 * (1 + r4);
  return { short: r4 / denom, long: r2 / denom };
}

export function restrainedCoefficients(panel, ratio) {
  const row = TABLE_66[panel];
  if (!row) return null;
  return {
    label: row.label,
    shortNeg: row.shortNeg ? interpolate(row.shortNeg, ratio) : 0,
    shortPos: interpolate(row.shortPos, ratio),
    longNeg: row.longNeg || 0,
    longPos: row.longPos,
    basic: row.basic,
  };
}

export function shearCoefficient(panel, ratio) {
  const row = TABLE_67[panel];
  if (!row) return null;
  const values = [interpolate(row.vx, ratio)];
  if (row.disc) values.push(interpolate(row.disc, ratio));
  if (Array.isArray(row.vy)) values.push(...row.vy);
  else values.push(row.vy);
  return Math.max(...values);
}

/** Table 6.4, plus the single-span and projecting-cantilever static cases. */
export function oneWayActions(place, n, spanMetres) {
  const fl = n * spanMetres * spanMetres;
  const f = n * spanMetres;
  if (place === "simple") {
    return { sag: fl / 8, hog: 0, shear: 0.5 * f, basic: 20, clause: "6.1.3.2(a)", label: "Simply supported" };
  }
  if (place === "end-simple") {
    return { sag: 0.086 * fl, hog: 0.086 * fl, shear: 0.6 * f, basic: 23, clause: "Table 6.4", label: "End span, simple outer support" };
  }
  if (place === "end-continuous") {
    return { sag: 0.075 * fl, hog: 0.086 * fl, shear: 0.6 * f, basic: 23, clause: "Table 6.4", label: "End span, continuous outer support" };
  }
  if (place === "interior") {
    return { sag: 0.063 * fl, hog: 0.063 * fl, shear: 0.5 * f, basic: 26, clause: "Table 6.4", label: "Interior span" };
  }
  if (place === "cantilever") {
    return { sag: 0, hog: 0.5 * fl, shear: f, basic: 7, clause: "6.1.3.2(a) / 9.4", label: "Projecting cantilever" };
  }
  return null;
}

function depth(h, cover, dia, layersAbove) {
  return h - cover - layersAbove * dia - dia / 2;
}

function minSteel(h, fcu, fy) {
  const ratio = fy === 250 ? 0.0024 : fy === 500 ? 0.0013 : null;
  if (ratio == null) return { applicable: false, As: 0 };
  const alpha = Math.max(1, (40 * Math.pow(fcu, 2 / 3)) / fy);
  return { applicable: true, alpha, As: ratio * alpha * 1000 * h };
}

export function provideBars({ As, h, hagg, preferred, principal, minDia = 0 }) {
  const sMax = principal ? Math.min(2 * h, 250) : Math.min(3 * h, 400);
  const order = [];
  for (const dia of [preferred, ...BAR_DIAMETERS]) {
    if (dia + 1e-9 >= minDia && !order.includes(dia)) order.push(dia);
  }
  let best = null;
  for (const dia of order) {
    const clearMin = Math.max(dia, hagg + 5, 20);
    const limit = Math.min(sMax, (1000 * barArea(dia)) / As);
    const spacing = Math.floor((limit + 1e-9) / 25) * 25;
    if (spacing < dia + clearMin - 1e-6 || spacing < 50) continue;
    const area = (1000 * barArea(dia)) / spacing;
    if (area + 1e-6 < As) continue;
    const rank = [dia === preferred ? 0 : 1, -spacing, dia];
    const better = !best || rank[0] < best.rank[0] || (rank[0] === best.rank[0] && rank[1] < best.rank[1]) || (rank[0] === best.rank[0] && rank[1] === best.rank[1] && rank[2] < best.rank[2]);
    if (better) best = { feasible: true, diameter: dia, spacing, area, sMax, rank };
  }
  if (best) delete best.rank;
  return best || { feasible: false, sMax, required: As };
}

function serviceStress(section, fy, asRequired, asProvided, betaB, serviceMoment) {
  if (serviceMoment != null && asProvided > 0) {
    const cracked = crackedSection({
      b: 1000, d: section.d, As: asProvided, fcu: section.fcu,
    });
    const z = section.d - cracked.x / 3;
    return { fs: (serviceMoment * 1e6) / (asProvided * z), x: cracked.x, basis: "service load" };
  }
  return {
    fs: estimatedServiceStress(fy, asRequired, asProvided, betaB),
    x: null,
    basis: "Table 7.4 note 2",
  };
}

function crackFor(section, bars, h, cover, fy, limit) {
  if (!bars.feasible) return null;
  const cracked = crackedSection({ b: 1000, d: section.d, As: bars.area, fcu: section.fcu });
  const fs = section.fs;
  const cmin = cover;
  const under = crackWidthAt({
    b: 1000, h, d: section.d, x: cracked.x, As: bars.area, fs,
    aPrime: h, acr: cmin, cmin,
  });
  const acr = Math.hypot(bars.spacing / 2, cmin + bars.diameter / 2) - bars.diameter / 2;
  const between = crackWidthAt({
    b: 1000, h, d: section.d, x: cracked.x, As: bars.area, fs,
    aPrime: h, acr, cmin,
  });
  const chosen = between.width >= under.width ? { ...between, name: "soffit between bars" } : { ...under, name: "soffit under a bar" };
  return {
    width: chosen.width,
    point: chosen.name,
    limit,
    fs,
    x: cracked.x,
    pass: fs <= 0.8 * fy + 1e-6 && chosen.width <= limit + 1e-9,
  };
}

function shearCheck({ V, d, h, As, fcu, fyv }) {
  const v = V / d;
  const vmax = Math.min(0.8 * Math.sqrt(fcu), 7);
  const concrete = concreteShearStress(fcu, Math.max(As, 0), 1000, d, false);
  const vr = minimumShearStress(fcu).vr;
  let region = "none";
  let asv = 0;
  let spacing = null;
  let pass = v <= vmax + 1e-9 && (v <= concrete.vc + 1e-9 || h >= 200);
  if (v > concrete.vc + 1e-9) {
    if (h < 200 || v > vmax + 1e-9) {
      region = v > vmax + 1e-9 ? "v-max" : "too-thin";
      pass = false;
    } else if (v <= concrete.vc + vr) {
      region = "minimum";
      spacing = Math.floor(d / 25) * 25;
      asv = (vr * 1000 * spacing) / (0.87 * Math.min(fyv, 500));
    } else {
      region = "design";
      spacing = Math.floor(d / 25) * 25;
      asv = (1000 * spacing * (v - concrete.vc)) / (0.87 * Math.min(fyv, 500));
    }
  }
  return { v, vc: concrete.vc, vr, vmax, region, asv, spacing, pass };
}

/**
 * Clause 7.3.4 for a solid slab. Basic ratios are the slab column of Table 7.3,
 * including 23 for an end span. Factors are the equations under Tables 7.4 and 7.5.
 */
export function slabSpanDepth({ span, d, b = 1000, basic, M, fs, asPrime = 0 }) {
  if (!(span > 0) || !(d > 0) || basic == null) return { checked: false };
  const spanMetres = span / 1000;
  if (spanMetres > 10 && basic === 7) {
    return { checked: true, pass: false, code: "cantilever-long", actual: span / d, basic };
  }
  const longSpanFactor = spanMetres > 10 ? 10 / spanMetres : 1;
  const mOverBd2 = (M * 1e6) / (b * d * d);
  const factorTension = Math.min(2, 0.55 + (477 - fs) / (120 * (0.9 + mOverBd2)));
  const compressionPercent = (100 * Math.max(asPrime, 0)) / (b * d);
  const factorCompression = Math.min(1.5, 1 + compressionPercent / (3 + compressionPercent));
  const allowable = basic * longSpanFactor * factorTension * factorCompression;
  const actual = span / d;
  return {
    checked: true,
    pass: actual <= allowable + 1e-9,
    code: "span-depth",
    basic,
    longSpanFactor,
    factorTension,
    factorCompression,
    mOverBd2,
    allowable,
    actual,
    fs,
  };
}

function punching({ V, a, b, d, h, As, fcu, fyv }) {
  if (!(V > 0) || !(a > 0) || !(b > 0) || !(d > 0)) return { checked: false };
  const u0 = 2 * (a + b);
  const face = (V * 1e3) / (u0 * d);
  const u = 2 * (a + b) + 12 * d;
  const v = (V * 1e3) / (u * d);
  const vmax = Math.min(0.8 * Math.sqrt(fcu), 7);
  const concrete = concreteShearStress(fcu, Math.max(As, 0), 1000, d, false);
  const vr = minimumShearStress(fcu).vr;
  let region = "none";
  let asv = 0;
  let pass = face <= vmax + 1e-9 && v <= concrete.vc + 1e-9;
  if (face > vmax + 1e-9) {
    region = "face";
    pass = false;
  } else if (v > 2 * concrete.vc + 1e-9) {
    region = "above-2vc";
    pass = false;
  } else if (v > concrete.vc + 1e-9) {
    if (h < 200) {
      region = "too-thin";
      pass = false;
    } else if (v <= 1.6 * concrete.vc) {
      region = "links-6.44";
      asv = Math.max((v - concrete.vc) * u * d, vr * u * d) / (0.87 * Math.min(fyv, 500));
      pass = true;
    } else {
      region = "links-6.45";
      asv = Math.max(5 * (0.7 * v - concrete.vc) * u * d, vr * u * d) / (0.87 * Math.min(fyv, 500));
      pass = true;
    }
  }
  return { checked: true, face, v, vc: concrete.vc, vmax, u0, u, region, asv, pass };
}

function designSection(M, d, h, cover, data, principal, betaB, serviceMoment, minAs) {
  if (!(M > 0)) return null;
  const flex = flexureSection({ b: 1000, d, M, fcu: data.fcu, fy: data.fy, betaB });
  if (!(flex.As > 0)) return { M, d, flex, bars: { feasible: false }, target: minAs, fs: null };
  const target = Math.max(flex.As, minAs);
  const bars = provideBars({
    As: target, h, hagg: data.hagg, preferred: data.bar, principal, minDia: data.minDia || 0,
  });
  let fs = null;
  let fsBasis = null;
  if (bars.feasible && flex.As > 0) {
    const stress = serviceStress(
      { d, fcu: data.fcu }, data.fy, flex.As, bars.area, betaB, serviceMoment,
    );
    fs = stress.fs;
    fsBasis = stress.basis;
  }
  return { M, d, fcu: data.fcu, flex, bars, target, fs, fsBasis, betaB };
}

function fmt(value, digits) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

export function designSlab(input) {
  const data = {
    kind: input.kind || "one",
    place: input.place || "simple",
    panel: input.panel || "interior",
    h: Number(input.h),
    cover: Number(input.cover),
    lx: Number(input.lx),
    ly: input.ly === "" || input.ly == null ? null : Number(input.ly),
    bar: Number(input.bar),
    hagg: Number(input.hagg),
    fcu: Number(input.fcu),
    fy: Number(input.fy),
    fyv: Number(input.fyv),
    n: Number(input.n),
    ns: input.ns === "" || input.ns == null ? null : Number(input.ns),
    betaB: input.betaB === "" || input.betaB == null ? null : Number(input.betaB),
    crackCase: input.crackCase === "water" ? "water" : "building",
    exposed: input.exposed === true || input.exposed === "yes",
    punchV: input.punchV === "" || input.punchV == null ? null : Number(input.punchV),
    punchA: input.punchA === "" || input.punchA == null ? null : Number(input.punchA),
    punchB: input.punchB === "" || input.punchB == null ? null : Number(input.punchB),
  };
  const checks = [];
  const notes = [];
  const steps = [];
  const required = ["h", "cover", "lx", "bar", "hagg", "fcu", "fy", "fyv", "n"];
  for (const key of required) {
    if (!(data[key] > 0)) return { ok: false, code: "input", checks, notes, steps, input: data, field: key };
  }
  if (data.kind !== "one") {
    if (!(data.ly > 0)) return { ok: false, code: "input", checks, notes, steps, input: data, field: "ly" };
    if (data.ly < data.lx) {
      const longer = data.lx;
      data.lx = data.ly;
      data.ly = longer;
    }
  }
  const ratio = data.kind === "one" ? null : data.ly / data.lx;
  if (ratio != null && ratio > 2 + 1e-9) {
    checks.push({
      id: "ratio",
      pass: false,
      clause: "Table 6.5 / Table 6.6",
      detail: `ly/lx = ${fmt(ratio, 2)}. Tables 6.5 to 6.7 stop at 2. Above that, use one-way design or an elastic analysis (clause 6.1.3.2(a)).`,
    });
    return { ok: false, checks, notes, steps, input: data };
  }

  const steel = minSteel(data.h, data.fcu, data.fy);
  const dOuter = depth(data.h, data.cover, data.bar, 0);
  const dInner = depth(data.h, data.cover, data.bar, 1);
  if (!(dOuter > 20)) {
    return { ok: false, code: "geometry", checks, notes, steps, input: data };
  }

  let sag = 0;
  let hog = 0;
  let sagLong = 0;
  let hogLong = 0;
  let shearForce = 0;
  let basic = 20;
  let momentClause = "";
  let spanForDeflection = data.lx;
  const serviceScale = data.ns != null && data.n > 0 ? data.ns / data.n : null;

  if (data.kind === "one") {
    const actions = oneWayActions(data.place, data.n, data.lx / 1000);
    sag = actions.sag;
    hog = actions.hog;
    shearForce = actions.shear;
    basic = actions.basic;
    momentClause = actions.clause;
    steps.push({ group: "Actions", symbol: "M", value: Math.max(sag, hog), digits: 2, unit: "kNm/m", clause: actions.clause, detail: actions.label });
  } else if (data.kind === "two-simple") {
    const coeff = simplySupportedCoefficients(ratio);
    const nlx2 = data.n * (data.lx / 1000) ** 2;
    sag = coeff.short * nlx2;
    sagLong = coeff.long * nlx2;
    basic = 20;
    momentClause = "Eq. 6.24–6.27";
    const shearBeta = shearCoefficient("four-discontinuous", ratio);
    shearForce = shearBeta * data.n * (data.lx / 1000);
    steps.push({ group: "Actions", symbol: "msx", value: sag, digits: 2, unit: "kNm/m", clause: "Eq. 6.24", detail: `αsx = ${fmt(coeff.short, 3)}` });
    steps.push({ group: "Actions", symbol: "msy", value: sagLong, digits: 2, unit: "kNm/m", clause: "Eq. 6.25", detail: `αsy = ${fmt(coeff.long, 3)}` });
  } else {
    const coeff = restrainedCoefficients(data.panel, ratio);
    const nlx2 = data.n * (data.lx / 1000) ** 2;
    sag = coeff.shortPos * nlx2;
    hog = coeff.shortNeg * nlx2;
    sagLong = coeff.longPos * nlx2;
    hogLong = coeff.longNeg * nlx2;
    basic = coeff.basic;
    momentClause = "Eq. 6.28–6.29 / Table 6.6";
    shearForce = shearCoefficient(data.panel, ratio) * data.n * (data.lx / 1000);
    notes.push({
      id: "two-way-conditions",
      clause: "6.1.3.3(d)(e)",
      text: "Table 6.6 assumes adjacent panels have similar loads and spans, corners are held down, and torsion steel is provided where an edge is discontinuous. Middle strips are three-quarters of the panel; edge strips need only minimum steel plus that torsion steel.",
    });
  }

  const betaSpan = data.betaB == null ? 1 : data.betaB;
  const betaSupport = data.betaB == null ? 0.85 : data.betaB;
  const minAs = steel.applicable ? steel.As : 0;
  const bottom = designSection(sag, dOuter, data.h, data.cover, data, true, betaSpan, serviceScale == null ? null : sag * serviceScale, minAs);
  const top = designSection(hog, dOuter, data.h, data.cover, data, true, betaSupport, serviceScale == null ? null : hog * serviceScale, data.place === "cantilever" ? Math.max(minAs, 0.0025 * 1000 * data.h) : minAs);
  const useInner = data.kind !== "one" && (sagLong > 0 || hogLong > 0);
  const bottomLong = designSection(sagLong, useInner ? dInner : dOuter, data.h, data.cover, data, true, betaSpan, serviceScale == null ? null : sagLong * serviceScale, minAs);
  const topLong = designSection(hogLong, useInner ? dInner : dOuter, data.h, data.cover, data, true, betaSupport, serviceScale == null ? null : hogLong * serviceScale, minAs);

  let distribution = null;
  if (data.kind === "one" && bottom && bottom.bars.feasible) {
    const secondary = Math.max(0.2 * bottom.bars.area, minAs);
    distribution = provideBars({
      As: secondary, h: data.h, hagg: data.hagg, preferred: Math.min(data.bar, 12), principal: false,
    });
    distribution.required = secondary;
  }

  const shearAs = (hog > 0 && top && top.bars.feasible) ? top.bars.area : (bottom && bottom.bars.feasible ? bottom.bars.area : minAs);
  const shear = shearCheck({
    V: shearForce, d: (hog > sag ? dOuter : dOuter), h: data.h, As: shearAs, fcu: data.fcu, fyv: data.fyv,
  });

  const crackLimit = data.place === "cantilever" && data.exposed ? 0.1 : (data.crackCase === "water" ? 0.2 : 0.3);
  const crackSection = (bottom && bottom.fs != null) ? bottom : top;
  let crack = null;
  if (crackSection && crackSection.bars.feasible) {
    crack = crackFor(crackSection, crackSection.bars, data.h, data.cover, data.fy, crackLimit);
    crack.basis = crackSection.fsBasis;
    if (data.betaB == null) {
      notes.push({
        id: "beta-slab",
        clause: "9.3.1.1",
        text: "βb was not entered. Span moments use βb = 1 and support moments use βb = 0.85, which is the slab rule when the redistribution is unknown.",
      });
    }
  }

  const deflectionMoment = sag > 0 ? sag : hog;
  const deflectionFs = sag > 0 && bottom && bottom.fs != null ? bottom.fs : (top && top.fs);
  const deflection = slabSpanDepth({
    span: spanForDeflection,
    d: sag > 0 ? dOuter : dOuter,
    basic,
    M: deflectionMoment,
    fs: deflectionFs || 0,
  });

  const punch = punching({
    V: data.punchV, a: data.punchA, b: data.punchB || data.punchA,
    d: dOuter, h: data.h, As: shearAs, fcu: data.fcu, fyv: data.fyv,
  });

  const maxMidspanAs = Math.max(
    bottom && bottom.bars.feasible ? bottom.bars.area : 0,
    bottomLong && bottomLong.bars.feasible ? bottomLong.bars.area : 0,
  );
  let corner = null;
  if (data.kind === "two-restrained" && maxMidspanAs > 0) {
    const full = 0.75 * maxMidspanAs;
    corner = { full, half: 0.5 * full, extend: data.lx / 5 };
  }

  const push = (check) => checks.push(check);
  if (!steel.applicable) {
    push({ id: "as-min", pass: false, clause: "9.3.1.1(a)", detail: "Clause 9.3.1.1(a) gives minimum steel only for fy = 250 and 500 N/mm²." });
  }
  for (const [id, section, clause] of [
    ["bottom", bottom, momentClause],
    ["top", top, momentClause],
    ["bottom-long", bottomLong, momentClause],
    ["top-long", topLong, momentClause],
  ]) {
    if (!section) continue;
    push({
      id: `${id}-steel`,
      pass: section.bars.feasible && section.bars.area + 1e-6 >= section.target,
      clause: `6.1.3.4 / ${clause}`,
      detail: section.bars.feasible
        ? `${section.bars.diameter} mm at ${section.bars.spacing} mm, As = ${fmt(section.bars.area, 0)} mm²/m. Required ${fmt(section.target, 0)} mm²/m, of which flexure needs ${fmt(section.flex.As, 0)} mm²/m. d = ${fmt(section.d, 1)} mm.`
        : `Required ${fmt(section.target, 0)} mm²/m cannot be placed within the spacing limits of clause 9.3.1.1(b).`,
    });
  }
  if (distribution) {
    push({
      id: "distribution",
      pass: distribution.feasible,
      clause: "9.3.1.1(a)",
      detail: distribution.feasible
        ? `Secondary steel ${distribution.diameter} mm at ${distribution.spacing} mm, As = ${fmt(distribution.area, 0)} mm²/m. At least 20% of the principal steel and not less than the minimum.`
        : "The secondary reinforcement cannot be arranged.",
    });
  }
  push({
    id: "shear",
    pass: shear.pass,
    clause: "6.35 / Table 6.8",
    detail: shear.region === "none"
      ? `v = ${fmt(shear.v, 3)} N/mm², vc = ${fmt(shear.vc, 3)} N/mm². No shear reinforcement.`
      : shear.region === "too-thin"
        ? `v = ${fmt(shear.v, 3)} N/mm² exceeds vc = ${fmt(shear.vc, 3)} N/mm². Clause 9.3.2 says shear reinforcement should not be used in a slab less than 200 mm thick.`
        : shear.region === "v-max"
          ? `v = ${fmt(shear.v, 3)} N/mm² exceeds 0.8√fcu = ${fmt(shear.vmax, 3)} N/mm².`
          : `v = ${fmt(shear.v, 3)} N/mm², vc = ${fmt(shear.vc, 3)} N/mm². Provide Asv = ${fmt(shear.asv, 0)} mm² per metre at ${shear.spacing} mm centres.`,
  });
  if (crack) {
    push({
      id: "crack",
      pass: crack.pass,
      clause: crack.limit === 0.1 ? "9.4.1(k) / 7.2.3" : "7.2.3 / Table 7.1",
      detail: crack.width <= 0
        ? `The section is uncracked under equation 7.2 (εm is not positive). Limit ${fmt(crack.limit, 1)} mm. fs = ${fmt(crack.fs, 1)} N/mm² (${crack.basis}).`
        : `Calculated crack width ${fmt(crack.width, 3)} mm at the ${crack.point}. Limit ${fmt(crack.limit, 1)} mm. fs = ${fmt(crack.fs, 1)} N/mm² (${crack.basis}).`,
    });
  }
  if (deflection.checked) {
    push({
      id: "deflection",
      pass: deflection.pass,
      clause: deflection.code === "cantilever-long" ? "7.3.4.3" : "7.3.4 / Table 7.3",
      detail: deflection.code === "cantilever-long"
        ? "A cantilever longer than 10 m is outside Table 7.3. Clause 7.3.4.3 requires a curvature calculation, and Table 7.6 gives K only as diagrams."
        : `l/d = ${fmt(deflection.actual, 2)}. Allowable ${fmt(deflection.allowable, 2)} (basic ${deflection.basic} × ${fmt(deflection.factorTension, 3)}).`,
    });
  }
  if (punch.checked) {
    push({
      id: "punching",
      pass: punch.pass,
      clause: "6.1.3.6 / 6.1.5.7",
      detail: punch.region === "none"
        ? `Face stress ${fmt(punch.face, 3)} N/mm². At 1.5d, v = ${fmt(punch.v, 3)} N/mm² and vc = ${fmt(punch.vc, 3)} N/mm². No punching steel.`
        : punch.region === "face"
          ? `The stress on the loaded perimeter is ${fmt(punch.face, 3)} N/mm², above 0.8√fcu = ${fmt(punch.vmax, 3)} N/mm² (equation 6.42).`
          : punch.region === "above-2vc"
            ? `v = ${fmt(punch.v, 3)} N/mm² exceeds 2 vc. Equations 6.44 and 6.45 stop at 2 vc.`
            : punch.region === "too-thin"
              ? "Punching stress exceeds vc and the slab is under 200 mm, so shear reinforcement should not be used."
              : `v = ${fmt(punch.v, 3)} N/mm². Provide ΣAsv = ${fmt(punch.asv, 0)} mm² on the perimeter (${punch.region}).`,
    });
  } else {
    notes.push({
      id: "punch-skip",
      clause: "6.1.3.6",
      text: "Punching was not checked. Enter a concentrated load and its loaded rectangle when clause 6.1.5.7 applies.",
    });
  }
  if (data.place === "cantilever") {
    const thickness = data.lx <= 500 ? 110 : data.lx <= 750 ? 125 : data.lx <= 1000 ? 150 : data.lx <= 1200 ? 175 : null;
    if (data.lx > 1200) {
      push({ id: "cantilever-span", pass: false, clause: "9.4.1", detail: "A pure cantilever slab should not span more than 1200 mm. Use a beam-and-slab arrangement." });
    } else if (data.h + 1e-6 < thickness) {
      push({ id: "cantilever-thickness", pass: false, clause: "9.4.1", detail: `A projecting cantilever of this span needs at least ${thickness} mm thickness.` });
    } else {
      push({ id: "cantilever-thickness", pass: true, clause: "9.4.1", detail: `Thickness ${fmt(data.h, 0)} mm meets the ${thickness} mm minimum for this span.` });
    }
    if (top && top.bars.feasible) {
      const spacingOk = top.bars.spacing <= 150 && top.bars.diameter >= 10;
      const ratioOk = top.bars.area + 1e-6 >= 0.0025 * 1000 * data.h;
      push({
        id: "cantilever-steel",
        pass: spacingOk && ratioOk,
        clause: "9.4.2",
        detail: "Top tension steel in a projecting cantilever is at least 0.25% of the gross area, at least 10 mm, and at not more than 150 mm centres.",
      });
    }
  }
  if (corner) {
    notes.push({
      id: "corner",
      clause: "6.1.3.3(e)",
      text: `Where both edges at a corner are discontinuous, provide ${fmt(corner.full, 0)} mm²/m in each of the four layers (top and bottom, both directions) for a distance ${fmt(corner.extend, 0)} mm. Where only one edge is discontinuous, provide half of that. No torsion steel is required where both edges are continuous.`,
    });
  }
  notes.push({
    id: "scope",
    clause: "6.1.3 / 9.3",
    text: "This page designs a solid slab on beams or walls, per metre width. Ribbed slabs, flat slabs, and a curvature deflection calculation are not included.",
  });

  const ok = checks.every((check) => check.pass !== false);
  return {
    ok, checks, notes, steps, input: data,
    sag, hog, sagLong, hogLong, shearForce, ratio, basic,
    bottom, top, bottomLong, topLong, distribution,
    shear, crack, deflection, punching: punch, corner, steel,
  };
}

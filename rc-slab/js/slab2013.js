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

/** Reinforced concrete, Appendix A of the Code of Practice for Dead and Imposed Loads, which clause 2.3.1.1 adopts for Gk. */
export const RC_DENSITY = 24.5;

/**
 * Ultimate uniform load for a slab. Clause 2.3.1.1 and Table 2.1 combination 1:
 * both dead and imposed loads are adverse, so n = 1.4 Gk + 1.6 Qk.
 * The glossary gives the same example, F = 1.4 Gk + 1.6 Qk.
 * Self-weight is 24.5 kN/m³ times the thickness. Finishes are the rest of Gk.
 */
export function ultimateSlabLoad({ h, qk, gkFinish }) {
  const selfWeight = RC_DENSITY * (h / 1000);
  const gk = selfWeight + gkFinish;
  const n = 1.4 * gk + 1.6 * qk;
  return { density: RC_DENSITY, selfWeight, gkFinish, gk, qk, n };
}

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

/** Table 6.7. Each coefficient is the shear on that edge; the check uses the more adverse. */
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

/**
 * One Table 6.7 shear for each edge that has a coefficient.
 * vx is the short-span edge. Where the panel has a continuous long edge, that
 * vx belongs to it; disc, when the table gives it, is the discontinuous long edge.
 * vy is the long-span edge, and a second value is the discontinuous short edge.
 */
function shearEdges(panel, ratio) {
  const row = TABLE_67[panel];
  const moments = TABLE_66[panel];
  if (!row || !moments) return [];
  const shortHog = moments.shortNeg != null;
  const longHog = moments.longNeg != null;
  const edges = [{
    beta: interpolate(row.vx, ratio),
    span: "short",
    hogging: shortHog,
    continuous: shortHog,
  }];
  if (row.disc) {
    edges.push({
      beta: interpolate(row.disc, ratio),
      span: "short",
      hogging: false,
      continuous: false,
    });
  }
  const vy = Array.isArray(row.vy) ? row.vy : [row.vy];
  edges.push({
    beta: vy[0],
    span: "long",
    hogging: longHog,
    continuous: longHog,
  });
  if (vy.length > 1) {
    edges.push({
      beta: vy[1],
      span: "long",
      hogging: false,
      continuous: false,
    });
  }
  return edges;
}

function shearEdgeLabel(edge) {
  if (edge.span === "long") return edge.continuous ? "long-span support" : "long-span discontinuous edge";
  return edge.continuous ? "short-span support" : "short-span discontinuous edge";
}

function shearScore(check) {
  const overMax = check.v > check.vmax + 1e-9 ? 1 : 0;
  const ratio = overMax
    ? (check.vmax > 0 ? check.v / check.vmax : Infinity)
    : (check.vc > 0 ? check.v / check.vc : Infinity);
  return overMax * 1000 + ratio;
}

function reinforcementAtEdge(hogging, support, spanSection, fallbackD, minAs) {
  if (hogging && support && support.bars && support.bars.feasible) {
    return { As: support.bars.area, d: support.d > 0 ? support.d : fallbackD };
  }
  if (spanSection && spanSection.bars && spanSection.bars.feasible) {
    return { As: spanSection.bars.area, d: spanSection.d > 0 ? spanSection.d : fallbackD };
  }
  return { As: minAs, d: fallbackD };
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

export function provideBars({ As, h, hagg, preferred, principal, minDia = 0, maxSpacing = Infinity }) {
  const sMax = Math.min(principal ? Math.min(2 * h, 250) : Math.min(3 * h, 400), maxSpacing);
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

function slabProvided(input) {
  if (!input || typeof input !== "object" || !input.provided || typeof input.provided !== "object") return null;
  const source = input.provided;
  const out = {};
  let any = false;
  for (const key of ["bottom", "top", "bottomLong", "topLong", "distribution"]) {
    if (source[key] && typeof source[key] === "object") {
      out[key] = source[key];
      any = true;
    }
  }
  return any ? out : null;
}

function userSlabBars(spec, { h, hagg, principal, As, minDia = 0, maxSpacing = Infinity }) {
  const diameter = Number(spec.diameter);
  const spacing = Number(spec.spacing);
  const sMax = Math.min(principal ? Math.min(2 * h, 250) : Math.min(3 * h, 400), maxSpacing);
  if (!(diameter > 0) || !(spacing > 0)) {
    return {
      feasible: false,
      userSpecified: true,
      sMax,
      failureDetail: "Enter a bar size and a spacing.",
    };
  }
  const clearMin = Math.max(diameter, hagg + 5, 20);
  const minSpacing = Math.max(diameter + clearMin, 50);
  const area = (1000 * barArea(diameter)) / spacing;
  const reasons = [];
  if (minDia > 0 && diameter + 1e-9 < minDia) {
    reasons.push(`Bar size ${fmt(diameter, 0)} mm is below ${fmt(minDia, 0)} mm.`);
  }
  if (spacing + 1e-6 < minSpacing) {
    reasons.push(`Spacing ${fmt(spacing, 0)} mm is less than the minimum ${fmt(minSpacing, 0)} mm.`);
  }
  if (spacing > sMax + 1e-6) {
    reasons.push(`Spacing ${fmt(spacing, 0)} mm exceeds the maximum ${fmt(sMax, 0)} mm.`);
  }
  if (As != null && area + 1e-6 < As) {
    reasons.push(`As = ${fmt(area, 0)} mm²/m is less than the required ${fmt(As, 0)} mm²/m.`);
  }
  return {
    feasible: true,
    userSpecified: true,
    diameter,
    spacing,
    area,
    sMax,
    diameterOk: !(minDia > 0) || diameter + 1e-9 >= minDia,
    spacingOk: spacing + 1e-6 >= minSpacing && spacing <= sMax + 1e-6,
    areaOk: As == null || area + 1e-6 >= As,
    failureDetail: reasons.join(" "),
  };
}

function applySlabProvided(section, spec, { h, cover, hagg, fcu, fy, principal, layersAbove = 0, diaAbove = 0, minDia = 0, maxSpacing = Infinity }) {
  if (!section || !spec) return section;
  const diameter = Number(spec.diameter);
  const spacing = Number(spec.spacing);
  if (section.bars && section.bars.feasible
    && diameter === section.bars.diameter
    && spacing === section.bars.spacing) {
    return {
      ...section,
      bars: { ...section.bars, userSpecified: true, spacingOk: true, areaOk: true, failureDetail: "" },
    };
  }
  let d = section.d;
  let flex = section.flex;
  let target = section.target;
  if (diameter > 0) {
    const outer = diaAbove > 0 ? diaAbove : diameter;
    const nextD = layersAbove > 0
      ? h - cover - layersAbove * outer - diameter / 2
      : h - cover - diameter / 2;
    if (!(nextD > 20)) {
      return {
        ...section,
        bars: {
          feasible: false,
          userSpecified: true,
          failureDetail: "The bar diameter leaves insufficient effective depth.",
        },
      };
    }
    if (Math.abs(nextD - d) > 1e-9 && section.M > 0) {
      d = nextD;
      flex = flexureSection({ b: 1000, d, M: section.M, fcu, fy, betaB: section.betaB });
      target = Math.max(flex.As || 0, section.minAs || 0);
    }
  }
  const bars = userSlabBars(spec, {
    h, hagg, principal, As: target, minDia: minDia || 0, maxSpacing: maxSpacing || Infinity,
  });
  let fs = null;
  let fsBasis = null;
  if (bars.feasible && flex && flex.As > 0 && bars.area > 0) {
    const stress = serviceStress({ d, fcu }, fy, flex.As, bars.area, section.betaB, section.serviceMoment);
    fs = stress.fs;
    fsBasis = stress.basis;
  }
  return { ...section, d, flex, bars, target, fs, fsBasis };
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
  return { v, vc: concrete.vc, vr, vmax, region, asv, spacing, pass, concrete, d, V };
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

function designSection(M, d, h, cover, data, principal, betaB, serviceMoment, minAs, limits = {}) {
  if (!(M > 0)) return null;
  const flex = flexureSection({ b: 1000, d, M, fcu: data.fcu, fy: data.fy, betaB });
  if (!(flex.As > 0)) {
    return { M, d, flex, bars: { feasible: false }, target: minAs, fs: null, betaB, minAs, serviceMoment };
  }
  const target = Math.max(flex.As, minAs);
  const bars = provideBars({
    As: target,
    h,
    hagg: data.hagg,
    preferred: data.bar,
    principal,
    minDia: Math.max(data.minDia || 0, limits.minDia || 0),
    maxSpacing: limits.maxSpacing || Infinity,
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
  return { M, d, fcu: data.fcu, flex, bars, target, fs, fsBasis, betaB, minAs, serviceMoment };
}

function fmt(value, digits) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

function addStep(steps, group, symbol, value, digits, unit, clause, detail) {
  steps.push({ group, symbol, value, digits, unit, clause, detail });
}

function flexureSteps(steps, group, section) {
  const flex = section && section.flex;
  if (!flex || flex.As == null) return;
  const d = section.d;
  addStep(steps, group, "K", flex.K, 4, "", "Eq. 6.7", `${fmt(section.M, 3)} × 10⁶ / (${fmt(section.fcu, 1)} × 1000 × ${fmt(d, 1)}²)`);
  const exceeds = flex.redistribution && flex.redistribution.exceeds;
  addStep(steps, group, "K′", flex.kPrime, 4, "", exceeds ? "Eq. 6.9" : "Eq. 6.8", exceeds ? `βb = ${fmt(flex.redistribution.betaB, 3)}` : "Redistribution not exceeding 10%");
  addStep(steps, group, "z", flex.z, 1, "mm", flex.mode === "double" ? "Eq. 6.13" : "Eq. 6.10", `not greater than 0.95d = ${fmt(0.95 * d, 1)} mm${flex.zCapped ? " (capped)" : ""}`);
  addStep(steps, group, "x", flex.x, 1, "mm", flex.mode === "double" ? "Eq. 6.14" : "Eq. 6.11", `(d − z) / ${fmt(flex.sDivisor, 2)}; limit ${fmt(flex.xLimit, 1)} mm`);
  addStep(steps, group, "As,req", flex.As, 0, "mm²/m", "Eq. 6.12", `M / (0.87 fy z); 0.87 fy = ${fmt(flex.fyd, 1)} N/mm²`);
}

function shearFactorText(concrete) {
  const parts = [
    `100As/(bv d) = ${fmt(concrete.ratio, 3)}, using ${fmt(concrete.ratioUsed, 3)}`,
    `(400/d)^(1/4) = ${fmt(concrete.sizeRaw, 3)}, using ${fmt(concrete.size, 3)}`,
    "γm = 1.25",
  ];
  if (concrete.fcuFactor !== 1) parts.push(`(fcu/25)^(1/3) = ${fmt(concrete.fcuFactor, 3)}, using fcu = ${fmt(concrete.fcuUsed, 0)}`);
  else parts.push("fcu ≤ 25; Table 6.3 note 3 does not reduce the tabulated vc");
  parts.push("no minimum links, so the size factor is not raised to 1");
  return parts.join("; ");
}

function recordLoadSteps(steps, loads) {
  addStep(steps, "Loads", "sw", loads.selfWeight, 2, "kN/m²", "2.3.1.1", `${fmt(loads.density, 1)} kN/m³ × h. Reinforced concrete from the Code of Practice for Dead and Imposed Loads, which this clause adopts for Gk.`);
  addStep(steps, "Loads", "finishes", loads.gkFinish, 2, "kN/m²", "2.3.1.1", "Superimposed dead load from finishes");
  addStep(steps, "Loads", "Gk", loads.gk, 2, "kN/m²", "2.3.1.1", "Self-weight + finishes");
  addStep(steps, "Loads", "Qk", loads.qk, 2, "kN/m²", "2.3.1.1", "Imposed live load");
  addStep(steps, "Loads", "n", loads.n, 2, "kN/m²", "Table 2.1", "1.4 Gk + 1.6 Qk. Combination 1, both loads adverse.");
}

function recordSteps(steps, ctx) {
  const { data, action } = ctx;
  if (data.loads) recordLoadSteps(steps, data.loads);
  const spanM = data.lx / 1000;
  if (action && action.kind === "one") {
    addStep(steps, "Actions", "n", data.n, 2, "kN/m²", action.clause, action.label);
    addStep(steps, "Actions", "lx", spanM, 3, "m", action.clause, "Span of the one-way strip");
    if (action.sag > 0) {
      const factor = action.place === "simple" ? "1/8" : fmt(action.sag / (data.n * spanM * spanM), 3);
      addStep(steps, "Actions", "Msag", action.sag, 2, "kNm/m", action.clause, `${factor} × n × lx²`);
    }
    if (action.hog > 0) {
      const factor = fmt(action.hog / (data.n * spanM * spanM), 3);
      addStep(steps, "Actions", "Mhog", action.hog, 2, "kNm/m", action.clause, `${factor} × n × lx²`);
    }
    addStep(steps, "Actions", "V", action.shear, 2, "kN/m", action.clause, `${fmt(action.shear / (data.n * spanM), 2)} × n × lx`);
  } else if (action && action.kind === "two-simple") {
    addStep(steps, "Actions", "ly/lx", ctx.ratio, 3, "", "Table 6.5", `lx = ${fmt(spanM, 3)} m, ly = ${fmt(data.ly / 1000, 3)} m`);
    addStep(steps, "Actions", "αsx", action.coeff.short, 3, "", "Eq. 6.26", "(ly/lx)⁴ / {8 [1 + (ly/lx)⁴]}");
    addStep(steps, "Actions", "αsy", action.coeff.long, 3, "", "Eq. 6.27", "(ly/lx)² / {8 [1 + (ly/lx)⁴]}");
    addStep(steps, "Actions", "msx", ctx.sag, 2, "kNm/m", "Eq. 6.24", `αsx × n × lx² = ${fmt(action.coeff.short, 3)} × ${fmt(data.n, 2)} × ${fmt(spanM, 3)}²`);
    addStep(steps, "Actions", "msy", ctx.sagLong, 2, "kNm/m", "Eq. 6.25", `αsy × n × lx² = ${fmt(action.coeff.long, 3)} × ${fmt(data.n, 2)} × ${fmt(spanM, 3)}²`);
    addStep(steps, "Actions", "V", ctx.shearForce, 2, "kN/m", "Table 6.7", ctx.shear && ctx.shear.direction
      ? `${ctx.shear.direction}, ${ctx.shear.symbol} = ${fmt(ctx.shear.beta, 3)}`
      : `β × n × lx, β = ${fmt(action.shearBeta, 3)}`);
  } else if (action && action.kind === "two-restrained") {
    addStep(steps, "Actions", "ly/lx", ctx.ratio, 3, "", "Table 6.6", action.coeff.label);
    if (ctx.sag > 0) addStep(steps, "Actions", "msx+", ctx.sag, 2, "kNm/m", "Eq. 6.28", `βsx = ${fmt(action.coeff.shortPos, 3)} at mid-span`);
    if (ctx.hog > 0) addStep(steps, "Actions", "msx−", ctx.hog, 2, "kNm/m", "Eq. 6.28", `βsx = ${fmt(action.coeff.shortNeg, 3)} at the continuous edge`);
    if (ctx.sagLong > 0) addStep(steps, "Actions", "msy+", ctx.sagLong, 2, "kNm/m", "Eq. 6.29", `βsy = ${fmt(action.coeff.longPos, 3)} at mid-span`);
    if (ctx.hogLong > 0) addStep(steps, "Actions", "msy−", ctx.hogLong, 2, "kNm/m", "Eq. 6.29", `βsy = ${fmt(action.coeff.longNeg, 3)} at the continuous edge`);
    addStep(steps, "Actions", "V", ctx.shearForce, 2, "kN/m", "Table 6.7", ctx.shear && ctx.shear.direction
      ? `${ctx.shear.direction}, ${ctx.shear.symbol} = ${fmt(ctx.shear.beta, 3)}`
      : `largest β × n × lx, β = ${fmt(action.shearBeta, 3)}`);
  }

  addStep(steps, "Geometry", "d", ctx.dOuter, 1, "mm", "6.1.3.4", `h − c − φ/2 = ${fmt(data.h, 0)} − ${fmt(data.cover, 0)} − ${fmt(data.bar, 0)}/2`);
  if (ctx.useInner) {
    addStep(steps, "Geometry", "d,ly", ctx.dInner, 1, "mm", "6.1.3.4", "Long-span bars sit on the short-span bars, so d is measured to the inner layer");
  }

  flexureSteps(steps, "Flexure, sagging lx", ctx.bottom);
  flexureSteps(steps, "Flexure, hogging lx", ctx.top);
  flexureSteps(steps, "Flexure, sagging ly", ctx.bottomLong);
  flexureSteps(steps, "Flexure, hogging ly", ctx.topLong);

  if (ctx.steel && ctx.steel.applicable) {
    addStep(steps, "Reinforcement", "As,min", ctx.minAs, 0, "mm²/m", "9.3.1.1(a)", `${data.fy === 250 ? "0.24" : "0.13"}% × αmin × bh per metre. αmin = max(1, 40 fcu^(2/3) / fy) = ${fmt(ctx.steel.alpha, 3)}`);
  }
  const provided = [
    ["Sagging lx", ctx.bottom],
    ["Hogging lx", ctx.top],
    ["Sagging ly", ctx.bottomLong],
    ["Hogging ly", ctx.topLong],
  ];
  for (const [name, section] of provided) {
    if (!section || !section.bars || !section.bars.feasible) continue;
    const generalCap = Math.min(2 * ctx.data.h, 250);
    const spacingText = section.bars.sMax + 1e-6 < generalCap
      ? `Maximum spacing ${fmt(section.bars.sMax, 0)} mm under clause 9.4.2, and not more than min(2h, 250) = ${fmt(generalCap, 0)} mm.`
      : `Maximum spacing min(2h, 250) = ${fmt(section.bars.sMax, 0)} mm.`;
    addStep(steps, "Reinforcement", name, section.bars.area, 0, "mm²/m", "9.3.1.1(b)", `T${section.bars.diameter} at ${section.bars.spacing} mm. ${spacingText} Required ${fmt(section.target, 0)} mm²/m.`);
  }
  if (ctx.distribution && ctx.distribution.feasible) {
    addStep(steps, "Reinforcement", "Secondary", ctx.distribution.area, 0, "mm²/m", "9.3.1.1(a)", `At least 20% of the principal steel and not less than As,min: ${fmt(ctx.distribution.required, 0)} mm²/m. T${ctx.distribution.diameter} at ${ctx.distribution.spacing} mm. Maximum spacing ${fmt(ctx.distribution.sMax, 0)} mm.`);
  }
  if (ctx.corner) {
    addStep(steps, "Reinforcement", "As,corner", ctx.corner.full, 0, "mm²/m", "6.1.3.3(e)", `Three-quarters of the maximum mid-span steel, in each of four layers, for ${fmt(ctx.corner.extend, 0)} mm from a corner where both edges are discontinuous. Half of this where only one edge is discontinuous.`);
  }

  if (ctx.shear) {
    const shearWhere = ctx.shear.direction ? `${ctx.shear.direction}. ` : "";
    addStep(steps, "Shear", "v", ctx.shear.v, 3, "N/mm²", "Eq. 6.35", `${shearWhere}${fmt(ctx.shear.V != null ? ctx.shear.V : ctx.shearForce, 2)} kN/m / ${fmt(ctx.shear.d, 1)} mm, on a 1 m strip`);
    if (ctx.shear.concrete) addStep(steps, "Shear", "vc", ctx.shear.vc, 3, "N/mm²", "Table 6.3", shearFactorText(ctx.shear.concrete));
    addStep(steps, "Shear", "vmax", ctx.shear.vmax, 3, "N/mm²", "6.1.3.5(a)", `min(0.8√fcu, 7) = min(${fmt(0.8 * Math.sqrt(data.fcu), 3)}, 7)`);
    const shearNote = ctx.shear.region === "none"
      ? "v does not exceed vc. Table 6.8 requires no shear reinforcement."
      : ctx.shear.region === "too-thin"
        ? "v exceeds vc and h < 200 mm. Clause 9.3.2: do not use shear reinforcement."
        : ctx.shear.region === "v-max"
          ? "v exceeds 0.8√fcu."
          : `Table 6.8, ${ctx.shear.region} links. Asv = ${fmt(ctx.shear.asv, 0)} mm² per metre at ${ctx.shear.spacing} mm.`;
    addStep(steps, "Shear", "Asv", ctx.shear.asv, 0, "mm²/m", "Table 6.8", shearNote);
  }

  if (ctx.punch && ctx.punch.checked) {
    addStep(steps, "Punching", "u0", ctx.punch.u0, 0, "mm", "Eq. 6.42", "Perimeter of the loaded rectangle");
    addStep(steps, "Punching", "v,face", ctx.punch.face, 3, "N/mm²", "Eq. 6.42", `V / (u0 d). Limit min(0.8√fcu, 7) = ${fmt(ctx.punch.vmax, 3)}`);
    addStep(steps, "Punching", "u", ctx.punch.u, 0, "mm", "6.1.5.7(f)", "Rectangular perimeter 1.5d outside the loaded area: 2(a + b) + 12d");
    addStep(steps, "Punching", "v", ctx.punch.v, 3, "N/mm²", "Eq. 6.43", `V / (u d). vc = ${fmt(ctx.punch.vc, 3)} N/mm²`);
  }

  if (ctx.crack) {
    addStep(steps, "Crack width", "fs", ctx.crack.fs, 1, "N/mm²", ctx.crack.basis === "service load" ? "7.2.3" : "Table 7.4 note 2", ctx.crack.basis === "service load" ? "From the service load on the cracked section" : "(2 fy / 3) × (As,req / As,prov) / βb");
    addStep(steps, "Crack width", "x", ctx.crack.x, 1, "mm", "7.2.3", "Neutral axis of the cracked section, with Ec taken as half equation 3.1");
    addStep(steps, "Crack width", "w", ctx.crack.width, 3, "mm", "Eq. 7.1", `${ctx.crack.point}. Limit ${fmt(ctx.crack.limit, 1)} mm. εm from equation 7.2.`);
  }

  if (ctx.deflection && ctx.deflection.checked && ctx.deflection.allowable != null) {
    addStep(steps, "Deflection", "l/d", ctx.deflection.actual, 2, "", "7.3.4", `${fmt(data.lx, 0)} / ${fmt(ctx.dOuter, 1)}`);
    addStep(steps, "Deflection", "basic", ctx.deflection.basic, 0, "", "Table 7.3", "Slab column. End spans use 23.");
    addStep(steps, "Deflection", "factor", ctx.deflection.factorTension, 3, "", "Table 7.4", `0.55 + (477 − fs) / [120 (0.9 + M/bd²)], M/bd² = ${fmt(ctx.deflection.mOverBd2, 3)}`);
    addStep(steps, "Deflection", "allow", ctx.deflection.allowable, 2, "", "7.3.4", `basic × tension factor × compression factor${ctx.deflection.longSpanFactor < 1 ? " × 10/span" : ""} = ${fmt(ctx.deflection.basic, 0)} × ${fmt(ctx.deflection.factorTension, 3)} × ${fmt(ctx.deflection.factorCompression, 3)}`);
  } else if (ctx.deflection && ctx.deflection.code === "cantilever-long") {
    addStep(steps, "Deflection", "l/d", ctx.deflection.actual, 2, "", "7.3.4.3", "A cantilever longer than 10 m is outside Table 7.3");
  }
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
    qk: input.qk === "" || input.qk == null ? NaN : Number(input.qk),
    gkFinish: input.gkFinish === "" || input.gkFinish == null ? NaN : Number(input.gkFinish),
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
  const required = ["h", "cover", "lx", "bar", "hagg", "fcu", "fy", "fyv"];
  for (const key of required) {
    if (!(data[key] > 0)) return { ok: false, code: "input", checks, notes, steps, input: data, field: key };
  }
  if (!(data.qk >= 0) || !(data.gkFinish >= 0)) {
    return { ok: false, code: "input", checks, notes, steps, input: data, field: "load" };
  }
  const loads = ultimateSlabLoad({ h: data.h, qk: data.qk, gkFinish: data.gkFinish });
  data.n = loads.n;
  data.loads = loads;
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
  let action = null;
  const serviceScale = data.ns != null && data.n > 0 ? data.ns / data.n : null;
  if (data.kind === "one" && ["end-simple", "end-continuous", "interior"].includes(data.place)) {
    const within = data.qk <= 5 + 1e-9 && data.loads.gk > 0 && data.qk / data.loads.gk <= 1.25 + 1e-9;
    notes.push({
      id: "table-64",
      clause: "6.1.3.2(c)",
      text: within
        ? `Qk/Gk = ${fmt(data.qk / data.loads.gk, 2)} and Qk = ${fmt(data.qk, 2)} kN/m² are within the Table 6.4 limits (Qk/Gk ≤ 1.25 and Qk ≤ 5 kN/m²). The bay must still exceed 30 m².`
        : `Table 6.4 also requires Qk/Gk ≤ 1.25, Qk ≤ 5 kN/m² and a bay over 30 m². Here Qk/Gk = ${fmt(data.loads.gk > 0 ? data.qk / data.loads.gk : NaN, 2)} and Qk = ${fmt(data.qk, 2)} kN/m². The coefficients are still used.`,
    });
  }

  if (data.kind === "one") {
    const actions = oneWayActions(data.place, data.n, data.lx / 1000);
    sag = actions.sag;
    hog = actions.hog;
    shearForce = actions.shear;
    basic = actions.basic;
    momentClause = actions.clause;
    action = { kind: "one", ...actions, spanM: data.lx / 1000 };
  } else if (data.kind === "two-simple") {
    const coeff = simplySupportedCoefficients(ratio);
    const nlx2 = data.n * (data.lx / 1000) ** 2;
    sag = coeff.short * nlx2;
    sagLong = coeff.long * nlx2;
    basic = 20;
    momentClause = "Eq. 6.24–6.27";
    const shearBeta = shearCoefficient("four-discontinuous", ratio);
    shearForce = shearBeta * data.n * (data.lx / 1000);
    action = { kind: "two-simple", coeff, shearBeta, nlx2, spanM: data.lx / 1000 };
  } else {
    const coeff = restrainedCoefficients(data.panel, ratio);
    const nlx2 = data.n * (data.lx / 1000) ** 2;
    sag = coeff.shortPos * nlx2;
    hog = coeff.shortNeg * nlx2;
    sagLong = coeff.longPos * nlx2;
    hogLong = coeff.longNeg * nlx2;
    basic = coeff.basic;
    momentClause = "Eq. 6.28–6.29 / Table 6.6";
    const shearBeta = shearCoefficient(data.panel, ratio);
    shearForce = shearBeta * data.n * (data.lx / 1000);
    action = { kind: "two-restrained", coeff, shearBeta, nlx2, spanM: data.lx / 1000 };
    notes.push({
      id: "two-way-conditions",
      clause: "6.1.3.3(d)(e)",
      text: "Table 6.6 assumes adjacent panels have similar loads and spans, corners are held down, and torsion steel is provided where an edge is discontinuous. Middle strips are three-quarters of the panel; edge strips need only minimum steel plus that torsion steel.",
    });
  }

  const betaSpan = data.betaB == null ? 1 : data.betaB;
  const betaSupport = data.betaB == null ? 0.85 : data.betaB;
  const minAs = steel.applicable ? steel.As : 0;
  const cantileverTop = data.place === "cantilever" ? { minDia: 10, maxSpacing: 150 } : {};
  let bottom = designSection(sag, dOuter, data.h, data.cover, data, true, betaSpan, serviceScale == null ? null : sag * serviceScale, minAs);
  let top = designSection(hog, dOuter, data.h, data.cover, data, true, betaSupport, serviceScale == null ? null : hog * serviceScale, data.place === "cantilever" ? Math.max(minAs, 0.0025 * 1000 * data.h) : minAs, cantileverTop);
  const useInner = data.kind !== "one" && (sagLong > 0 || hogLong > 0);
  let bottomLong = designSection(sagLong, useInner ? dInner : dOuter, data.h, data.cover, data, true, betaSpan, serviceScale == null ? null : sagLong * serviceScale, minAs);
  let topLong = designSection(hogLong, useInner ? dInner : dOuter, data.h, data.cover, data, true, betaSupport, serviceScale == null ? null : hogLong * serviceScale, minAs);

  const provided = slabProvided(input);
  const sectionContext = {
    h: data.h, cover: data.cover, hagg: data.hagg, fcu: data.fcu, fy: data.fy, principal: true,
  };
  if (provided) {
    bottom = applySlabProvided(bottom, provided.bottom, sectionContext);
    top = applySlabProvided(top, provided.top, { ...sectionContext, ...cantileverTop });
    const outerDia = (bottom && bottom.bars && bottom.bars.diameter)
      || (top && top.bars && top.bars.diameter)
      || data.bar;
    bottomLong = applySlabProvided(bottomLong, provided.bottomLong, { ...sectionContext, layersAbove: 1, diaAbove: outerDia });
    topLong = applySlabProvided(topLong, provided.topLong, { ...sectionContext, layersAbove: 1, diaAbove: outerDia });
  }

  let distribution = null;
  if (data.kind === "one" && bottom && bottom.bars && bottom.bars.feasible) {
    const secondary = Math.max(0.2 * bottom.bars.area, minAs);
    if (provided && provided.distribution) {
      distribution = userSlabBars(provided.distribution, {
        h: data.h, hagg: data.hagg, principal: false, As: secondary,
      });
    } else {
      distribution = provideBars({
        As: secondary, h: data.h, hagg: data.hagg, preferred: Math.min(data.bar, 12), principal: false,
      });
    }
    distribution.required = secondary;
  }

  const shearAs = (hog > 0 && top && top.bars.feasible) ? top.bars.area : (bottom && bottom.bars.feasible ? bottom.bars.area : minAs);
  const shearD = hog > sag
    ? (top && top.d > 0 ? top.d : dOuter)
    : (bottom && bottom.d > 0 ? bottom.d : dOuter);
  let shear;
  if (data.kind === "one") {
    shear = shearCheck({
      V: shearForce, d: shearD, h: data.h, As: shearAs, fcu: data.fcu, fyv: data.fyv,
    });
  } else {
    const panel = data.kind === "two-simple" ? "four-discontinuous" : data.panel;
    shear = null;
    for (const edge of shearEdges(panel, ratio)) {
      const long = edge.span === "long";
      const steel = reinforcementAtEdge(
        edge.hogging,
        long ? topLong : top,
        long ? bottomLong : bottom,
        long && useInner ? dInner : dOuter,
        minAs,
      );
      const checked = shearCheck({
        V: edge.beta * data.n * (data.lx / 1000),
        d: steel.d,
        h: data.h,
        As: steel.As,
        fcu: data.fcu,
        fyv: data.fyv,
      });
      const candidate = {
        ...checked,
        As: steel.As,
        beta: edge.beta,
        direction: shearEdgeLabel(edge),
        span: edge.span,
        symbol: long ? "βvy" : "βvx",
      };
      if (!shear || shearScore(candidate) > shearScore(shear) + 1e-12) shear = candidate;
    }
    shearForce = shear.V;
  }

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
  const deflectionD = sag > 0
    ? (bottom && bottom.d > 0 ? bottom.d : dOuter)
    : (top && top.d > 0 ? top.d : dOuter);
  const deflection = slabSpanDepth({
    span: spanForDeflection,
    d: deflectionD,
    basic,
    M: deflectionMoment,
    fs: deflectionFs || 0,
  });

  const punch = punching({
    V: data.punchV, a: data.punchA, b: data.punchB || data.punchA,
    d: shearD, h: data.h, As: shearAs, fcu: data.fcu, fyv: data.fyv,
  });

  const maxMidspanAs = Math.max(
    bottom && bottom.bars.feasible ? bottom.bars.area : 0,
    bottomLong && bottomLong.bars.feasible ? bottomLong.bars.area : 0,
  );
  let corner = null;
  if (data.kind === "two-restrained" && data.panel !== "interior" && maxMidspanAs > 0) {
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
    const bars = section.bars;
    const steelOk = Boolean(bars && bars.feasible)
      && bars.area + 1e-6 >= section.target
      && bars.spacingOk !== false
      && bars.diameterOk !== false;
    const steelBase = bars && bars.feasible
      ? `${bars.diameter} mm at ${bars.spacing} mm, As = ${fmt(bars.area, 0)} mm²/m. Required ${fmt(section.target, 0)} mm²/m, of which flexure needs ${fmt(section.flex.As, 0)} mm²/m. d = ${fmt(section.d, 1)} mm.`
      : (bars && bars.failureDetail) || `Required ${fmt(section.target, 0)} mm²/m cannot be placed within the spacing limits of clause 9.3.1.1(b).`;
    push({
      id: `${id}-steel`,
      pass: steelOk,
      clause: `6.1.3.4 / ${clause}`,
      detail: bars && bars.feasible && bars.failureDetail ? `${steelBase} ${bars.failureDetail}` : steelBase,
    });
  }
  if (distribution) {
    const distributionOk = distribution.feasible
      && distribution.area + 1e-6 >= distribution.required
      && distribution.spacingOk !== false;
    const distributionBase = distribution.feasible
      ? `Secondary steel ${distribution.diameter} mm at ${distribution.spacing} mm, As = ${fmt(distribution.area, 0)} mm²/m. At least 20% of the principal steel and not less than the minimum.`
      : (distribution.failureDetail || "The secondary reinforcement cannot be arranged.");
    push({
      id: "distribution",
      pass: distributionOk,
      clause: "9.3.1.1(a)",
      detail: distribution.feasible && distribution.failureDetail ? `${distributionBase} ${distribution.failureDetail}` : distributionBase,
    });
  }
  const shearLead = shear.direction
    ? `${shear.direction.charAt(0).toUpperCase()}${shear.direction.slice(1)} (${shear.symbol} = ${fmt(shear.beta, 3)}). `
    : "";
  push({
    id: "shear",
    pass: shear.pass,
    clause: "6.35 / Table 6.8",
    detail: shear.region === "none"
      ? `${shearLead}v = ${fmt(shear.v, 3)} N/mm², vc = ${fmt(shear.vc, 3)} N/mm². No shear reinforcement.`
      : shear.region === "too-thin"
        ? `${shearLead}v = ${fmt(shear.v, 3)} N/mm² exceeds vc = ${fmt(shear.vc, 3)} N/mm². Clause 9.3.2 says shear reinforcement should not be used in a slab less than 200 mm thick.`
        : shear.region === "v-max"
          ? `${shearLead}v = ${fmt(shear.v, 3)} N/mm² exceeds 0.8√fcu = ${fmt(shear.vmax, 3)} N/mm².`
          : `${shearLead}v = ${fmt(shear.v, 3)} N/mm², vc = ${fmt(shear.vc, 3)} N/mm². Provide Asv = ${fmt(shear.asv, 0)} mm² per metre at ${shear.spacing} mm centres.`,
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
      const reasons = [];
      if (!(top.bars.diameter >= 10)) reasons.push(`Bar size ${fmt(top.bars.diameter, 0)} mm is below 10 mm.`);
      if (!(top.bars.spacing <= 150)) reasons.push(`Spacing ${fmt(top.bars.spacing, 0)} mm is wider than 150 mm.`);
      if (!ratioOk) reasons.push(`As = ${fmt(top.bars.area, 0)} mm²/m is below 0.25% of the gross area.`);
      push({
        id: "cantilever-steel",
        pass: spacingOk && ratioOk,
        clause: "9.4.2",
        detail: reasons.length
          ? `Top tension steel in a projecting cantilever is at least 0.25% of the gross area, at least 10 mm, and at not more than 150 mm centres. ${reasons.join(" ")}`
          : "Top tension steel in a projecting cantilever is at least 0.25% of the gross area, at least 10 mm, and at not more than 150 mm centres.",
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

  recordSteps(steps, {
    data, action, sag, hog, sagLong, hogLong, shearForce, ratio, basic,
    dOuter, dInner, useInner, steel, minAs,
    bottom, top, bottomLong, topLong, distribution,
    shear, crack, deflection, punch, corner,
  });

  const ok = checks.every((check) => check.pass !== false);
  const result = {
    ok, checks, notes, steps, input: data,
    sag, hog, sagLong, hogLong, shearForce, ratio, basic,
    bottom, top, bottomLong, topLong, distribution,
    shear, crack, deflection, punching: punch, corner, steel,
  };
  if (provided) result.userProvided = true;
  return result;
}

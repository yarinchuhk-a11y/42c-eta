/**
 * Working-stress calculations for the Hong Kong Code of Practice for the
 * Structural Use of Concrete 1987 (Reprinted 1992).
 *
 * Clause 7 (limit-state design by BS 8110 or BS 5400) is not implemented.
 * Numerical factors below are the values printed in Sections 2 and 3.
 */

export const MODULAR_RATIO = 15;
export const CONCRETE_DENSITY_KG_M3 = 2400;
export const GRAVITY_M_S2 = 9.81;

/** Table 3.1. Stresses in N/mm². */
export const TABLE_3_1 = {
  20: { pcc: 5.0, pcb: 6.7, pv: 0.67, pt: 0.16, pba: 0.8, pbl: 1.2 },
  25: { pcc: 6.3, pcb: 8.3, pv: 0.77, pt: 0.17, pba: 0.9, pbl: 1.34 },
  30: { pcc: 7.5, pcb: 10.0, pv: 0.87, pt: 0.18, pba: 1.0, pbl: 1.47 },
  35: { pcc: 8.8, pcb: 11.7, pv: 0.9, pt: 0.19, pba: 1.0, pbl: 1.5 },
  40: { pcc: 10.0, pcb: 13.3, pv: 0.9, pt: 0.2, pba: 1.0, pbl: 1.5 },
  45: { pcc: 11.3, pcb: 15.0, pv: 0.9, pt: 0.21, pba: 1.0, pbl: 1.5 },
};

/** Table 3.2. Stresses in N/mm². */
export const TABLE_3_2 = {
  250: { pst: 140, psv: 140, psc: 125, label: "Grade 250" },
  460: { pst: 230, psv: 175, psc: 175, label: "Grade 460/425" },
};

/** Table 3.3. Span divided by overall depth. */
export const TABLE_3_3 = {
  "beam-simple": 20,
  "beam-continuous": 25,
  "beam-cantilever": 10,
  "slab-one-simple": 30,
  "slab-one-continuous": 35,
  "slab-two-simple": 35,
  "slab-two-continuous": 40,
  "slab-cantilever": 12,
};

/** Table 3.4. */
export const TABLE_3_4 = [
  { ratio: 30, coefficient: 1 },
  { ratio: 40, coefficient: 0.75 },
  { ratio: 50, coefficient: 0.5 },
  { ratio: 60, coefficient: 0.25 },
];

/** Table 3.5. Moment = coefficient × total load on the span × span. */
export const TABLE_3_5 = {
  "end-middle": { dead: 1 / 12, imposed: 1 / 10, face: "bottom" },
  "end-support": { dead: -1 / 10, imposed: -1 / 9, face: "top" },
  "interior-middle": { dead: 1 / 24, imposed: 1 / 12, face: "bottom" },
  "interior-support": { dead: -1 / 12, imposed: -1 / 9, face: "top" },
};

/** Table 3.6. Both moments use the short span: M = α w Lx². */
export const TABLE_3_6_RATIOS = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.5, 3];
export const TABLE_3_6 = {
  ax: [0.062, 0.074, 0.084, 0.093, 0.099, 0.104, 0.113, 0.118, 0.122, 0.124],
  ay: [0.062, 0.061, 0.059, 0.055, 0.051, 0.046, 0.037, 0.029, 0.02, 0.014],
};

/**
 * Table 3.7. Short-span coefficients at Ly/Lx = 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2 or more.
 * A null entry means that moment is not required for that edge arrangement.
 * by is the long-span coefficient for every tabulated ratio.
 */
export const TABLE_3_7_RATIOS = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2];
export const TABLE_3_7 = {
  interior: {
    label: "Case 1. Interior panels",
    negative: { bx: [0.033, 0.04, 0.045, 0.05, 0.054, 0.059, 0.071, 0.083], by: 0.033 },
    positive: { bx: [0.025, 0.03, 0.034, 0.038, 0.041, 0.045, 0.053, 0.062], by: 0.025 },
  },
  "one-edge": {
    label: "Case 2. One short or long edge discontinuous",
    negative: { bx: [0.041, 0.047, 0.053, 0.057, 0.061, 0.065, 0.075, 0.085], by: 0.041 },
    positive: { bx: [0.031, 0.035, 0.04, 0.043, 0.046, 0.049, 0.056, 0.064], by: 0.031 },
  },
  adjacent: {
    label: "Case 3. Two adjacent edges discontinuous",
    negative: { bx: [0.049, 0.056, 0.062, 0.066, 0.07, 0.073, 0.082, 0.09], by: 0.049 },
    positive: { bx: [0.037, 0.042, 0.047, 0.05, 0.053, 0.055, 0.062, 0.068], by: 0.037 },
  },
  "two-short": {
    label: "Case 4. Two short edges discontinuous",
    negative: { bx: [0.056, 0.061, 0.065, 0.069, 0.071, 0.073, 0.077, 0.08], by: null },
    positive: { bx: [0.044, 0.046, 0.049, 0.051, 0.053, 0.055, 0.058, 0.06], by: 0.044 },
  },
  "two-long": {
    label: "Case 5. Two long edges discontinuous",
    negative: { bx: [null, null, null, null, null, null, null, null], by: 0.056 },
    positive: { bx: [0.044, 0.053, 0.06, 0.065, 0.068, 0.071, 0.077, 0.08], by: 0.044 },
  },
  "three-edges": {
    label: "Case 6. Three edges discontinuous",
    negative: { bx: [0.058, 0.065, 0.071, 0.077, 0.081, 0.085, 0.092, 0.098], by: 0.058 },
    positive: { bx: [0.044, 0.049, 0.054, 0.058, 0.061, 0.064, 0.069, 0.074], by: 0.044 },
  },
  "four-edges": {
    label: "Case 7. Four edges discontinuous",
    negative: { bx: [null, null, null, null, null, null, null, null], by: null },
    positive: { bx: [0.05, 0.057, 0.062, 0.067, 0.071, 0.075, 0.081, 0.083], by: 0.05 },
  },
};

/** Table 3.9. */
export const TABLE_3_9 = [
  { ratio: 15, coefficient: 1 },
  { ratio: 18, coefficient: 0.9 },
  { ratio: 21, coefficient: 0.8 },
  { ratio: 24, coefficient: 0.7 },
  { ratio: 27, coefficient: 0.6 },
  { ratio: 30, coefficient: 0.5 },
  { ratio: 33, coefficient: 0.4 },
  { ratio: 36, coefficient: 0.35 },
  { ratio: 39, coefficient: 0.3 },
  { ratio: 42, coefficient: 0.25 },
  { ratio: 45, coefficient: 0.2 },
  { ratio: 48, coefficient: 0.15 },
  { ratio: 51, coefficient: 0.1 },
  { ratio: 54, coefficient: 0.05 },
  { ratio: 57, coefficient: 0 },
];

/** Table 3.12. Fractions of the panel moment. */
export const TABLE_3_12 = {
  negative: { column: 0.75, middle: 0.25 },
  positive: { column: 0.55, middle: 0.45 },
};

/**
 * Table 3.13. Fractions of M0.
 * Exterior rows are [column-strip column support, column-strip wall support,
 * middle-strip column support, middle-strip wall support].
 */
export const TABLE_3_13 = {
  interior: {
    drops: { negative: { column: 0.5, middle: 0.15 }, positive: { column: 0.2, middle: 0.15 } },
    plain: { negative: { column: 0.46, middle: 0.16 }, positive: { column: 0.22, middle: 0.16 } },
  },
  exterior: {
    drops: {
      "exterior-negative": { columnSupports: 0.45, columnWall: 0.06, middleSupports: 0.1, middleWall: 0.06 },
      positive: { columnSupports: 0.25, columnWall: 0.36, middleSupports: 0.19, middleWall: 0.26 },
      "interior-negative": { columnSupports: 0.5, columnWall: 0.72, middleSupports: 0.15, middleWall: 0.22 },
    },
    plain: {
      "exterior-negative": { columnSupports: 0.41, columnWall: 0.06, middleSupports: 0.1, middleWall: 0.06 },
      positive: { columnSupports: 0.28, columnWall: 0.4, middleSupports: 0.2, middleWall: 0.28 },
      "interior-negative": { columnSupports: 0.46, columnWall: 0.66, middleSupports: 0.16, middleWall: 0.24 },
    },
  },
};

export const BAR_DIAMETERS = [10, 12, 16, 20, 25, 32, 40];
export const LINK_DIAMETERS = [6, 8, 10, 12, 16];

export function barArea(diameter) {
  return (Math.PI * diameter * diameter) / 4;
}

export function selfWeightKnM3() {
  return (CONCRETE_DENSITY_KG_M3 * GRAVITY_M_S2) / 1000;
}

export function selfWeightKnM2(thicknessMm) {
  return selfWeightKnM3() * (thicknessMm / 1000);
}

export function concreteStresses(grade, { wind = false, deformed = false } = {}) {
  const row = TABLE_3_1[Number(grade)];
  if (!row) return null;
  const scale = wind ? 1.25 : 1;
  const bond = deformed ? 1.25 : 1;
  return {
    grade: Number(grade),
    pcc: row.pcc * scale,
    pcb: row.pcb * scale,
    pv: row.pv * scale,
    pt: row.pt * scale,
    pba: row.pba * scale * bond,
    pbl: row.pbl * scale * bond,
    wind,
    deformed,
  };
}

export function steelStresses(grade, { wind = false } = {}) {
  const row = TABLE_3_2[Number(grade)];
  if (!row) return null;
  const cap = (value) => (wind ? Math.min(value * 1.25, 250) : value);
  return {
    grade: Number(grade),
    label: row.label,
    pst: cap(row.pst),
    psv: cap(row.psv),
    psc: cap(row.psc),
    wind,
  };
}

export function nominalShearRatio(shearGrade) {
  return Number(shearGrade) === 250 ? 0.002 : 0.0012;
}

export function sideFaceRatio(steelGrade) {
  return Number(steelGrade) === 250 ? 0.002 : 0.0012;
}

export function slabMainRatio(deformed) {
  return deformed ? 0.0015 : 0.0025;
}

export function slabDistributionRatio(deformed) {
  return deformed ? 0.0012 : 0.0015;
}

function interpolateTable(table, ratio) {
  if (!Number.isFinite(ratio)) return { coefficient: null, status: "missing" };
  if (ratio <= table[0].ratio) return { coefficient: table[0].coefficient, status: "below-or-first" };
  const last = table[table.length - 1];
  if (ratio >= last.ratio) return { coefficient: last.coefficient, status: ratio > last.ratio ? "above" : "exact" };
  for (let i = 0; i < table.length - 1; i += 1) {
    const left = table[i];
    const right = table[i + 1];
    if (ratio >= left.ratio && ratio <= right.ratio) {
      const t = (ratio - left.ratio) / (right.ratio - left.ratio);
      return { coefficient: left.coefficient + t * (right.coefficient - left.coefficient), status: "interpolated" };
    }
  }
  return { coefficient: null, status: "missing" };
}

/** Table 3.4. Linear interpolation is stated in clause 3.2.1(2). Ratios above 60 are outside the table. */
export function slenderBeamCoefficient(slenderness) {
  if (slenderness <= 30) return { coefficient: 1, status: "not-slender" };
  if (slenderness > 60) return { coefficient: null, status: "above" };
  return interpolateTable(TABLE_3_4, slenderness);
}

/** Table 3.9. Linear interpolation is stated in clause 3.3.2(1)(d). */
export function columnReductionCoefficient(slenderness) {
  if (slenderness <= 15) return { coefficient: 1, status: "short" };
  if (slenderness > 57) return { coefficient: null, status: "above" };
  return interpolateTable(TABLE_3_9, slenderness);
}

/**
 * Tables 3.6 and 3.7 do not authorise intermediate ratios.
 * The coefficient used is the larger of the two adjacent tabulated values.
 */
export function tabulatedCoefficient(ratios, values, ratio) {
  if (!Number.isFinite(ratio) || ratio < ratios[0]) return { value: null, status: "below" };
  const last = ratios[ratios.length - 1];
  if (ratio > last) {
    return { value: values[values.length - 1], status: "above-last", ratioUsed: last };
  }
  for (let i = 0; i < ratios.length; i += 1) {
    if (Math.abs(ratio - ratios[i]) < 1e-9) return { value: values[i], status: "exact", ratioUsed: ratios[i] };
  }
  let index = 0;
  while (index < ratios.length - 1 && ratios[index + 1] < ratio) index += 1;
  const left = values[index];
  const right = values[index + 1];
  if (left == null && right == null) return { value: null, status: "none" };
  if (left == null) return { value: right, status: "adjacent-envelope", ratioUsed: ratios[index + 1] };
  if (right == null) return { value: left, status: "adjacent-envelope", ratioUsed: ratios[index] };
  return { value: Math.max(left, right), status: "adjacent-envelope", ratioUsed: [ratios[index], ratios[index + 1]] };
}

/** Clause 3.1.9(1). */
export function spanDepthFactor(steelStress, concreteStress) {
  const steelHigh = steelStress > 140;
  const concreteHigh = concreteStress > 10;
  if (steelHigh && concreteHigh) return 0.85;
  if (steelHigh || concreteHigh) return 0.9;
  return 1;
}

export function allowableSpanDepth(memberKey, steelStress, concreteStress) {
  const basic = TABLE_3_3[memberKey];
  if (basic == null) return null;
  return basic * spanDepthFactor(steelStress, concreteStress);
}

/**
 * Clause 3.1.9(1), including the check clause 3.2.6(4) requires of a load-factor member.
 * Known working-load fs and fc bring in the 90% and 85% modifiers.
 * Without those stresses the basic Table 3.3 value is the limit.
 */
export function spanDepthCheck({ memberKey, span, overallDepth, steelStress, concreteStress, loadFactor = false }) {
  const basic = TABLE_3_3[memberKey];
  if (basic == null || !(span > 0) || !(overallDepth > 0)) return null;
  const actual = span / overallDepth;
  const known = Number.isFinite(steelStress) && Number.isFinite(concreteStress);
  const factor = known ? spanDepthFactor(steelStress, concreteStress) : 1;
  const allowed = basic * factor;
  const because = loadFactor ? "Clause 3.2.6(4) requires the stiffness check in clause 3.1.9(1). " : "";
  const ratio = `Span/overall depth is ${actual.toFixed(2)}.`;
  let limits;
  if (!known) {
    limits = `Table 3.3 allows ${basic.toFixed(2)}. Working-load stresses are not available, so the basic limit is used.`;
  } else if (factor === 1) {
    limits = `Table 3.3 allows ${allowed.toFixed(2)}.`;
  } else {
    limits = `Table 3.3 allows ${basic.toFixed(2)} before the stress modifier, and clause 3.1.9(1) allows ${allowed.toFixed(2)} for working-load stresses fs ${steelStress.toFixed(1)} N/mm² and fc ${concreteStress.toFixed(2)} N/mm².`;
  }
  return {
    clause: "3.1.9(1)",
    detail: `${because}${ratio} ${limits}`,
    pass: actual <= allowed + 1e-6,
    actual,
    allowed,
    basic,
  };
}

/**
 * Clause 3.2.6 footnote. Mf is 0.25 when d1/ds is 2 or less, matching Table 3.8.
 * Mf = br/(4b) + (1/3)(1 − br/b)[2 ds/d1 − (ds/d1)²]
 */
export function flangeMomentFactor(flangeBreadth, ribBreadth, effectiveDepth, slabDepth) {
  if (!(flangeBreadth > 0) || !(ribBreadth > 0) || !(effectiveDepth > 0) || !(slabDepth > 0)) return null;
  const r = slabDepth / effectiveDepth;
  if (r >= 0.5) return 0.25;
  const brOverB = Math.min(1, ribBreadth / flangeBreadth);
  const factor = brOverB / 4 + (1 / 3) * (1 - brOverB) * (2 * r - r * r);
  return Math.min(0.25, Math.max(0, factor));
}

/** Clause 3.2.1(5) and (6). Breadth assumed to take compression. */
export function compressionFlangeBreadth({ shape, span, ribBreadth, slabDepth, ribCentres, clearBetweenRibs }) {
  if (shape === "T") {
    const limits = [span / 3, ribCentres, ribBreadth + 12 * slabDepth].filter((value) => Number.isFinite(value) && value > 0);
    return limits.length ? Math.min(...limits) : null;
  }
  if (shape === "L") {
    const limits = [span / 6, ribBreadth + 0.5 * clearBetweenRibs, ribBreadth + 4 * slabDepth].filter((value) => Number.isFinite(value) && value > 0);
    return limits.length ? Math.min(...limits) : null;
  }
  return null;
}

function quadraticPositiveRoot(a, b, c) {
  const disc = b * b - 4 * a * c;
  if (disc < 0 || a === 0) return null;
  return (-b + Math.sqrt(disc)) / (2 * a);
}

/**
 * Cracked transformed section, clause 3.1.3.
 * Concrete in tension is ignored. Compression steel uses (m − 1) where it replaces concrete.
 */
export function elasticNeutralAxis({ b, br = null, ds = 0, d, d2 = 0, Ast, Asc = 0, m = MODULAR_RATIO }) {
  if (!(Ast > 0) || !(d > 0)) return null;
  const rib = br == null ? b : br;
  const rectangular = (breadth) => {
    const a = breadth / 2;
    const useCompression = Asc > 0;
    const bTerm = (useCompression ? (m - 1) * Asc : 0) + m * Ast;
    const cTerm = -((useCompression ? (m - 1) * Asc * d2 : 0) + m * Ast * d);
    const n = quadraticPositiveRoot(a, bTerm, cTerm);
    if (n == null) return null;
    if (useCompression && n < d2) {
      const b2 = m * (Ast + Asc);
      const c2 = -(m * Ast * d + m * Asc * d2);
      return quadraticPositiveRoot(a, b2, c2);
    }
    return n;
  };

  if (!(ds > 0) || br == null || Math.abs(br - b) < 1e-9) return rectangular(b);
  const nWide = rectangular(b);
  if (nWide != null && nWide <= ds) return nWide;

  const a = rib / 2;
  const bTerm = b * ds - rib * ds + (m - 1) * Asc + m * Ast;
  const cTerm = (rib * ds * ds) / 2 - (b * ds * ds) / 2 - (m - 1) * Asc * d2 - m * Ast * d;
  const n = quadraticPositiveRoot(a, bTerm, cTerm);
  if (n == null) return nWide;
  if (Asc > 0 && n < d2) return nWide;
  return n;
}

export function elasticInertia({ b, br = null, ds = 0, n, d, d2 = 0, Ast, Asc = 0, m = MODULAR_RATIO }) {
  if (!(n > 0)) return 0;
  const rib = br == null ? b : br;
  let inertia;
  if (!(ds > 0) || br == null || n <= ds) {
    inertia = (b * n ** 3) / 3;
  } else {
    inertia = (b * ds ** 3) / 12 + b * ds * (n - ds / 2) ** 2 + (rib * (n - ds) ** 3) / 3;
  }
  inertia += m * Ast * (d - n) ** 2;
  if (Asc > 0) {
    if (n >= d2) inertia += (m - 1) * Asc * (n - d2) ** 2;
    else inertia += m * Asc * (d2 - n) ** 2;
  }
  return inertia;
}

/** Stresses under a working moment, in N/mm². Moment is in Nmm. */
export function elasticStresses(section, moment) {
  const n = elasticNeutralAxis(section);
  if (!(n > 0) || !(moment > 0)) {
    return { n, inertia: 0, fc: 0, fs: 0, fsc: 0 };
  }
  const inertia = elasticInertia({ ...section, n });
  const m = section.m ?? MODULAR_RATIO;
  const fc = (moment * n) / inertia;
  const fs = (m * fc * (section.d - n)) / n;
  let fsc = 0;
  if (section.Asc > 0) {
    fsc = n >= section.d2 ? (m * fc * (n - section.d2)) / n : (-m * fc * (section.d2 - n)) / n;
  }
  return { n, inertia, fc, fs, fsc };
}

export function elasticMomentCapacity(section, limits) {
  const probe = elasticStresses(section, 1);
  if (!(probe.n > 0) || !(probe.inertia > 0)) return 0;
  const caps = [limits.pcb / probe.fc];
  if (probe.fs > 0) caps.push(limits.pst / probe.fs);
  if (section.Asc > 0 && probe.fsc > 0) caps.push(limits.psc / probe.fsc);
  const scale = Math.min(...caps.filter((value) => Number.isFinite(value) && value > 0));
  return Number.isFinite(scale) ? scale : 0;
}

function minimumAreaForCapacity(sectionOf, capacityOf, requiredMoment, upper) {
  if (!(requiredMoment > 0)) return 0;
  if (capacityOf(upper) < requiredMoment) return null;
  let lo = 0;
  let hi = upper;
  for (let i = 0; i < 48; i += 1) {
    const mid = (lo + hi) / 2;
    if (capacityOf(mid) >= requiredMoment) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * Elastic design for a working moment, clauses 3.1.3, 3.1.4 and 3.1.5.
 * Tension steel is chosen so that it reaches its permissible stress first.
 * If the concrete would then exceed its permissible bending stress, compression
 * steel is added at the balanced neutral-axis depth. Clause 3.2.1(4) counts
 * at most 4% compression steel in the resistance moment.
 */
export function designElasticFlexure({
  b, br = null, ds = 0, d, d2 = 0, moment, pcb, pst, psc, m = MODULAR_RATIO, compressionCapArea,
}) {
  const cap = Math.max(0, compressionCapArea ?? b * d);
  const base = { b, br, ds, d, d2, m };
  const nBalanced = d / (1 + pst / (m * pcb));
  if (!(moment > 0)) {
    return { ok: true, mode: "single", Ast: 0, Asc: 0, n: 0, fc: 0, fs: 0, fsc: 0, countedAsc: 0 };
  }
  const balancedAst = tensionAreaForNeutralAxis({ ...base, n: nBalanced, fc: pcb, pst, psc, Asc: 0, m });
  const balancedMoment = momentAboutNeutralAxis({ ...base, n: nBalanced, fc: pcb, Ast: balancedAst.Ast, Asc: 0, fsc: 0, m });
  const singleCapacity = (Ast) => {
    const stresses = elasticStresses({ ...base, Ast, Asc: 0 }, 1);
    if (!(stresses.fs > 0) || !(stresses.n > 0)) return 0;
    if (stresses.n > nBalanced * (1 + 1e-6)) return 0;
    const atSteel = pst / stresses.fs;
    const atConcrete = pcb / stresses.fc;
    return Math.min(atSteel, atConcrete);
  };
  if (moment <= balancedMoment * (1 + 1e-7)) {
    const Ast = minimumAreaForCapacity(null, singleCapacity, moment, Math.max(balancedAst.Ast, 1));
    if (Ast == null) {
      return { ok: false, mode: "inadequate", Ast: null, Asc: 0, reason: "The singly reinforced section cannot reach the working moment at the permissible stresses." };
    }
    const stresses = elasticStresses({ ...base, Ast, Asc: 0 }, moment);
    return { ok: true, mode: "single", Ast, Asc: 0, countedAsc: 0, ...stresses };
  }
  const maxAsc = 0.04 * cap;
  let lo = 0;
  let hi = maxAsc;
  let found = null;
  const assess = (Asc) => doublyReinforcedAtBalance({ ...base, n: nBalanced, fc: pcb, pst, psc, Asc, m });
  const top = assess(maxAsc);
  if (!top || top.moment + 1 < moment) {
    return { ok: false, mode: "inadequate", Ast: top?.Ast ?? null, Asc: maxAsc, reason: "4% compression steel is not enough" };
  }
  for (let i = 0; i < 42; i += 1) {
    const mid = (lo + hi) / 2;
    const trial = assess(mid);
    if (trial && trial.moment >= moment) {
      hi = mid;
      found = trial;
    } else lo = mid;
  }
  const stresses = elasticStresses({ ...base, Ast: found.Ast, Asc: found.Asc }, moment);
  return { ok: true, mode: "double", Ast: found.Ast, Asc: found.Asc, countedAsc: found.Asc, pscUsed: found.fsc, ...stresses };
}

function compressionAreaMoment(section, n, fc) {
  const { b, br, ds = 0 } = section;
  const rib = br == null ? b : br;
  if (!(ds > 0) || br == null || n <= ds) {
    const force = 0.5 * fc * b * n;
    return { force, momentAboutNeutralAxis: force * (2 * n / 3) };
  }
  const fBottom = fc * (n - ds) / n;
  const flange = b * ds * (fc + fBottom) / 2;
  const flangeCentroidFromTop = ds * (fc + 2 * fBottom) / (3 * (fc + fBottom));
  const web = 0.5 * fBottom * rib * (n - ds);
  const webCentroidFromNeutralAxis = (2 / 3) * (n - ds);
  const moment = flange * (n - flangeCentroidFromTop) + web * webCentroidFromNeutralAxis;
  return { force: flange + web, momentAboutNeutralAxis: moment };
}

function tensionAreaForNeutralAxis(section) {
  const area = compressionAreaMoment(section, section.n, section.fc);
  const Ast = area.force / section.pst;
  return { Ast, force: area.force };
}

function momentAboutNeutralAxis({ n, fc, d, d2 = 0, Ast, Asc = 0, fsc = 0, b, br = null, ds = 0, m = MODULAR_RATIO }) {
  const concrete = compressionAreaMoment({ b, br, ds }, n, fc);
  const fc2 = n > d2 ? fc * (n - d2) / n : 0;
  const netCompressionSteel = Asc > 0 && n > d2 ? Asc * (fsc - fc2) : 0;
  const tension = Ast * (m * fc * (d - n) / n);
  return concrete.momentAboutNeutralAxis + netCompressionSteel * (n - d2) + tension * (d - n);
}

function doublyReinforcedAtBalance({ b, br, ds, d, d2, n, fc, pst, psc, Asc, m }) {
  if (!(n > d2) || !(d > n)) return null;
  const concrete = compressionAreaMoment({ b, br, ds }, n, fc);
  const fc2 = fc * (n - d2) / n;
  const fsc = Math.min(m * fc2, psc);
  const net = Asc * (fsc - fc2);
  if (net < -1e-6) return null;
  const Ast = (concrete.force + net) / pst;
  const moment = concrete.momentAboutNeutralAxis + net * (n - d2) + (concrete.force + net) * (d - n);
  return { Ast, Asc, fsc, moment, n };
}

/**
 * Clause 3.2.6(2) and (3). Moment and result areas are for working loads.
 * psc is the lesser of Table 3.2 and 390(1 − d2/dn), with dn = d1/2 at the concrete limit.
 */
export function designLoadFactorFlexure({
  b, br = null, ds = 0, d, d2 = 0, moment, pcb, pst, psc, compressionCapArea,
}) {
  const capArea = compressionCapArea ?? b * d;
  const flange = br != null && ds > 0 && br < b - 1e-6;
  const concreteFactor = flange ? flangeMomentFactor(b, br, d, ds) : 0.25;
  const concreteMoment = concreteFactor * pcb * b * d * d;
  const pscLimit = d > 0 && d2 < d / 2 ? Math.min(psc, 390 * (1 - d2 / (d / 2))) : 0;
  if (moment <= concreteMoment * (1 + 1e-9)) {
    if (!flange) {
      const a = 3 / (4 * b * pcb);
      const disc = d * d - 4 * a * moment;
      if (disc < 0) return { ok: false, mode: "inadequate", Ast: null, Asc: 0 };
      const tension = (d - Math.sqrt(Math.max(0, disc))) / (2 * a);
      const Ast = tension / pst;
      const lever = d - (3 * tension) / (4 * b * pcb);
      return { ok: true, mode: "single", Ast, Asc: 0, lever, concreteMoment, concreteFactor, pscUsed: pscLimit };
    }
    const lever = d - ds / 2;
    if (!(lever > 0)) return { ok: false, mode: "inadequate", Ast: null, Asc: 0 };
    return {
      ok: true,
      mode: "single",
      Ast: moment / (pst * lever),
      Asc: 0,
      lever,
      concreteMoment,
      concreteFactor,
      pscUsed: pscLimit,
    };
  }
  if (!(pscLimit > 0) || !(d > d2)) {
    return { ok: false, mode: "inadequate", Ast: null, Asc: 0, concreteMoment, concreteFactor, reason: "compression steel cannot be used" };
  }
  let Asc = (moment - concreteMoment) / (pscLimit * (d - d2));
  const cap = 0.04 * capArea;
  const counted = Math.min(Asc, cap);
  const resisted = concreteMoment + counted * pscLimit * (d - d2);
  if (resisted < moment - 1) {
    return { ok: false, mode: "inadequate", Ast: null, Asc: cap, concreteMoment, concreteFactor, pscUsed: pscLimit, reason: "4% compression steel is not enough" };
  }
  const concreteForce = (pcb * b * d) / 3;
  const Ast = (concreteForce + counted * pscLimit) / pst;
  return { ok: true, mode: "double", Ast, Asc: counted, lever: null, concreteMoment, concreteFactor, pscUsed: pscLimit };
}

export function minimumClearHorizontal(diameter, aggregate, vibrator = false) {
  if (vibrator) return (2 / 3) * aggregate;
  return Math.max(diameter, aggregate + 5);
}

export function minimumClearVertical(aggregate) {
  return Math.max(15, aggregate);
}

export function maxBarsInLayer({ breadth, cover, linkDiameter, barDiameter, aggregate, vibrator = false }) {
  const clear = minimumClearHorizontal(barDiameter, aggregate, vibrator);
  const edge = cover + linkDiameter + barDiameter / 2;
  const available = breadth - 2 * edge;
  if (available < -1e-6) return 0;
  if (available <= 1e-6) return 1;
  const pitch = barDiameter + clear;
  return Math.floor(available / pitch + 1e-9) + 1;
}

export function layerCentroidFromSoffit({ cover, linkDiameter, barDiameter, layers, aggregate }) {
  const first = cover + linkDiameter + barDiameter / 2;
  const pitch = barDiameter + minimumClearVertical(aggregate);
  let sum = 0;
  for (let layer = 0; layer < layers; layer += 1) sum += first + layer * pitch;
  return sum / layers;
}

export function arrangeArea({
  requiredArea,
  breadth,
  cover,
  linkDiameter = 0,
  aggregate,
  vibrator = false,
  diameters = BAR_DIAMETERS,
  minimumCount = 1,
  maximumLayers = 4,
  preferredDiameter = null,
}) {
  const ordered = preferredDiameter
    ? [preferredDiameter, ...diameters.filter((diameter) => diameter !== preferredDiameter)]
    : diameters;
  let fallback = null;
  for (const diameter of ordered) {
    const perLayer = maxBarsInLayer({ breadth, cover, linkDiameter, barDiameter: diameter, aggregate, vibrator });
    if (perLayer < 1) continue;
    for (let layers = 1; layers <= maximumLayers; layers += 1) {
      const count = Math.max(minimumCount, Math.ceil((requiredArea - 1e-6) / barArea(diameter)));
      const countPerLayer = Math.ceil(count / layers);
      if (countPerLayer > perLayer) continue;
      const used = countPerLayer * layers;
      const area = used * barArea(diameter);
      const centroid = layerCentroidFromSoffit({ cover, linkDiameter, barDiameter: diameter, layers, aggregate });
      const candidate = {
        feasible: true,
        diameter,
        count: used,
        layers,
        countPerLayer,
        area,
        centroidFromSoffit: centroid,
        text: `${used} no. ${diameter} mm`,
      };
      if (area + 1e-6 >= requiredArea && (fallback == null || area < fallback.area || (area === fallback.area && diameter < fallback.diameter))) {
        fallback = candidate;
      }
      if (layers === 1 && countPerLayer <= perLayer && area + 1e-6 >= requiredArea) {
        return candidate;
      }
    }
  }
  return fallback ?? { feasible: false, diameter: null, count: 0, layers: 0, countPerLayer: 0, area: 0, text: "No arrangement fits" };
}

/** Clause 3.2.7. Forces in N, lengths in mm, stresses in N/mm². */
export function shearRequirement({ shearForce, breadth, effectiveDepth, pv, psv, shearGrade, slabsExemptNominal = false, concreteShearIgnored = false }) {
  const v = shearForce / (breadth * effectiveDepth);
  const half = 0.5 * pv;
  const limit = 3.5 * pv;
  let mode = "none";
  let resisted = 0;
  if (concreteShearIgnored) {
    mode = "full";
    resisted = shearForce;
  } else if (v > pv) {
    mode = "full";
    resisted = shearForce;
  } else if (v > half) {
    mode = "half";
    resisted = 0.5 * shearForce;
  } else if (!slabsExemptNominal) {
    mode = "nominal";
    resisted = 0;
  }
  const asvPerS = mode === "nominal"
    ? nominalShearRatio(shearGrade) * breadth
    : mode === "none"
      ? 0
      : resisted / (psv * effectiveDepth);
  return { v, pv, half, limit, mode, resisted, asvPerS, stressOk: v <= limit + 1e-9 };
}

/** Clause 3.2.8(1)(a). b is the smaller section dimension. */
export function torsionalShearStress(torsion, smaller, larger) {
  return (2 * torsion) / (smaller * smaller * (larger - smaller / 3));
}

export function linkCentreDimensions(breadth, depth, cover, linkDiameter) {
  return {
    acrossBreadth: breadth - 2 * cover - linkDiameter,
    acrossDepth: depth - 2 * cover - linkDiameter,
  };
}

/**
 * Clause 3.2.8(2)(a).
 * Asv/s >= T / (0.8 A B psv)
 * Atl >= (Asv/s) (psv/pst) (A + B)
 */
export function torsionReinforcement({ torsion, A, B, psv, pst }) {
  if (!(A > 0) || !(B > 0) || !(psv > 0)) return { asvPerS: Infinity, Atl: Infinity };
  const minor = Math.min(A, B);
  const major = Math.max(A, B);
  const asvPerS = torsion / (0.8 * minor * major * psv);
  const Atl = asvPerS * (psv / pst) * (minor + major);
  return { asvPerS, Atl, minor, major };
}

export function chooseLinks({
  asvPerS,
  breadth,
  depth,
  cover,
  effectiveDepth,
  mode,
  torsionLimited = false,
  extraMaxSpacing = Infinity,
  preferredDiameter = null,
  preferredLegs = null,
  preferredSpacing = null,
}) {
  if (preferredDiameter && preferredLegs && preferredSpacing) {
    const provided = (preferredLegs * barArea(preferredDiameter)) / preferredSpacing;
    return {
      feasible: provided + 1e-9 >= asvPerS,
      diameter: preferredDiameter,
      legs: preferredLegs,
      spacing: preferredSpacing,
      asvPerS: provided,
      text: `${preferredLegs}-leg ${preferredDiameter} mm at ${preferredSpacing} mm`,
    };
  }
  const diameters = preferredDiameter ? [preferredDiameter, ...LINK_DIAMETERS.filter((d) => d !== preferredDiameter)] : LINK_DIAMETERS;
  const legChoices = preferredLegs ? [preferredLegs, 2, 3, 4, 5, 6, 8] : [2, 3, 4, 5, 6, 8];
  let best = null;
  for (const diameter of diameters) {
    for (const legs of legChoices) {
      const area = legs * barArea(diameter);
      const dims = linkCentreDimensions(breadth, depth, cover, diameter);
      const minor = Math.min(dims.acrossBreadth, dims.acrossDepth);
      const major = Math.max(dims.acrossBreadth, dims.acrossDepth);
      if (!(minor > 0) || !(major > 0)) continue;
      let spacingMax = asvPerS > 1e-9 ? area / asvPerS : 1e9;
      let spacingMin = 0;
      if (mode === "full" || mode === "half" || torsionLimited) spacingMin = Math.max(8 * diameter, 75);
      if (mode === "nominal") {
        spacingMax = Math.min(spacingMax, 0.75 * effectiveDepth);
        const inner = breadth - 2 * cover - diameter;
        const lateral = legs > 1 ? inner / (legs - 1) : inner;
        if (lateral > 0.75 * effectiveDepth + 1e-6) continue;
      }
      if (torsionLimited) spacingMax = Math.min(spacingMax, minor, major / 2, 200);
      if (Number.isFinite(extraMaxSpacing)) spacingMax = Math.min(spacingMax, extraMaxSpacing);
      if (spacingMax + 1e-6 < spacingMin) continue;
      const spacing = Math.max(spacingMin, Math.floor(spacingMax / 5) * 5);
      if (spacing + 1e-6 < spacingMin || spacing < 5) continue;
      if ((area / spacing) + 1e-9 < asvPerS) continue;
      const candidate = {
        feasible: true,
        diameter,
        legs,
        spacing,
        asvPerS: area / spacing,
        text: `${legs}-leg ${diameter} mm at ${spacing} mm`,
      };
      const better = !best
        || legs < best.legs
        || (legs === best.legs && diameter < best.diameter)
        || (legs === best.legs && diameter === best.diameter && spacing > best.spacing);
      if (better) best = candidate;
    }
  }
  return best ?? { feasible: false, diameter: null, legs: 2, spacing: null, asvPerS: 0, text: "No link arrangement fits" };
}

export function localBondStress(shearForce, effectiveDepth, barDiameter, barCount) {
  const perimeter = barCount * Math.PI * barDiameter;
  if (!(perimeter > 0) || !(effectiveDepth > 0)) return Infinity;
  return shearForce / (effectiveDepth * perimeter);
}

/** Clause 3.1.10(1) and (8). */
export function anchorageLength(diameter, stress, averageBond, tension = true) {
  const factor = tension ? 4 : 5;
  return (diameter * stress) / (factor * averageBond);
}

export function hookAllowance(diameter, angleDegrees) {
  return Math.min(16 * diameter, 4 * diameter * (angleDegrees / 45));
}

/**
 * Design a rectangular, T or L beam for working loads.
 * Distances are millimetres. Moment and torsion are kNm. Shear and axial force are kN.
 * `cover` is the concrete cover to the outermost steel.
 */
export function designBeam(raw) {
  const notes = [];
  const checks = [];
  const steps = [];
  const input = normaliseBeamInput(raw);
  if (input.error) {
    return { ok: false, input, checks: [{ clause: "Input", detail: input.error, pass: false }], steps, notes, flexure: { Ast: null } };
  }
  const concrete = concreteStresses(input.concreteGrade, { wind: input.wind, deformed: input.deformed });
  const main = steelStresses(input.steelGrade, { wind: input.wind });
  const shearSteel = steelStresses(input.shearGrade, { wind: input.wind });
  const materials = { concrete, main, shearSteel, m: MODULAR_RATIO };

  let flangeB = input.b;
  if (input.shape !== "rectangular") {
    flangeB = compressionFlangeBreadth({
      shape: input.shape,
      span: input.span,
      ribBreadth: input.b,
      slabDepth: input.slabDepth,
      ribCentres: input.ribCentres,
      clearBetweenRibs: input.clearBetweenRibs,
    });
    notes.push({
      clause: input.shape === "T" ? "3.2.1(5)" : "3.2.1(6)",
      text: `The flange breadth used in compression is the least of the limits in this clause: ${round(flangeB, 0)} mm.`,
    });
    notes.push({
      clause: "3.2.1(6)",
      text: `Transverse reinforcement where the slab acts as a flange should cross the full flange and be at least 0.3% of the flange thickness, ${(0.003 * input.slabDepth).toFixed(3)} mm²/mm.`,
    });
  }

  const reduction = beamStressReduction(input, flangeB);
  const pcb = concrete.pcb * (reduction.coefficient ?? 1);
  const psc = main.psc * (reduction.coefficient ?? 1);
  if (reduction.note) notes.push(reduction.note);
  checks.push(reduction.check);

  const depthUsed = reduction.depthCap != null ? Math.min(input.h, reduction.depthCap) : input.h;
  if (reduction.depthCap != null && input.h > reduction.depthCap) {
    checks.push({
      clause: "3.2.1(2)",
      detail: `Overall depth ${input.h} mm exceeds 8 times the compression breadth. Strength is calculated on ${reduction.depthCap} mm.`,
      pass: false,
    });
  }

  const momentNmm = Math.abs(input.M) * 1e6;
  const shearN = Math.abs(input.V) * 1e3;
  const torsionNmm = Math.abs(input.T) * 1e6;
  const provided = input.provided;

  let tensionDia = provided?.tension?.diameter ?? input.tensionBar;
  let tensionLayers = 1;
  let tensionCount = provided?.tension?.count ?? null;
  let compressionDia = provided?.compression?.diameter ?? input.compressionBar;
  let compressionCount = provided?.compression?.count ?? 0;
  let flexure = null;
  let tension = null;
  let compression = null;

  const designOnce = (dia, layers, compDia, compCount) => {
    const centroid = layerCentroidFromSoffit({
      cover: input.cover,
      linkDiameter: input.linkDia,
      barDiameter: dia,
      layers,
      aggregate: input.hagg,
    });
    const d = depthUsed - centroid;
    const d2 = input.cover + input.linkDia + compDia / 2;
    const capArea = input.shape === "rectangular" ? input.b * input.h : input.h * input.b;
    const Asc = compCount > 0 ? compCount * barArea(compDia) : 0;
    const common = {
      b: input.shape === "rectangular" ? input.b : flangeB,
      br: input.shape === "rectangular" ? null : input.b,
      ds: input.shape === "rectangular" ? 0 : input.slabDepth,
      d,
      d2,
      moment: momentNmm,
      pcb,
      pst: main.pst,
      psc,
      compressionCapArea: capArea,
    };
    const designed = input.method === "load-factor" ? designLoadFactorFlexure(common) : designElasticFlexure({ ...common, m: MODULAR_RATIO });
    return { designed, d, d2, capArea };
  };

  if (!provided) {
    const search = searchBeamBars({ input, designOnce, depthUsed });
    flexure = search.flexure;
    tension = search.tension;
    compression = search.compression;
    tensionDia = tension?.diameter ?? tensionDia;
    tensionLayers = tension?.layers ?? 1;
    tensionCount = tension?.count ?? 0;
    compressionDia = compression?.diameter ?? compressionDia;
    compressionCount = compression?.count ?? 0;
  } else {
    tensionLayers = 1;
    const perLayer = maxBarsInLayer({
      breadth: input.b,
      cover: input.cover,
      linkDiameter: input.linkDia,
      barDiameter: tensionDia,
      aggregate: input.hagg,
      vibrator: input.vibrator,
    });
    tensionLayers = Math.max(1, Math.ceil(tensionCount / Math.max(1, perLayer)));
    const once = designOnce(tensionDia, tensionLayers, compressionDia, compressionCount);
    flexure = once.designed;
    const area = tensionCount * barArea(tensionDia);
    tension = {
      feasible: tensionCount >= 1 && perLayer >= 1,
      diameter: tensionDia,
      count: tensionCount,
      layers: tensionLayers,
      countPerLayer: Math.ceil(tensionCount / tensionLayers),
      area,
      centroidFromSoffit: depthUsed - once.d,
      text: `${tensionCount} no. ${tensionDia} mm`,
    };
    if (compressionCount > 0) {
      compression = {
        feasible: true,
        diameter: compressionDia,
        count: compressionCount,
        layers: 1,
        countPerLayer: compressionCount,
        area: compressionCount * barArea(compressionDia),
        text: `${compressionCount} no. ${compressionDia} mm`,
      };
    }
    flexure = { ...flexure, d: once.d, d2: once.d2 };
    flexure.providedAst = area;
    flexure.providedAsc = compression?.area ?? 0;
  }

  if ((!provided || input.method === "load-factor") && (!flexure || flexure.Ast == null || !flexure.ok)) {
    checks.push({
      clause: input.method === "load-factor" ? "3.2.6" : "3.1.3",
      detail: flexure?.reason || "The working moment exceeds the resistance available within the 4% compression-steel limit.",
      pass: false,
    });
  }

  const d = flexure?.d ?? (depthUsed - input.cover - input.linkDia - tensionDia / 2);
  const d2 = flexure?.d2 ?? (input.cover + input.linkDia + compressionDia / 2);
  const Ast = tension?.area ?? 0;
  const Asc = compression?.area ?? 0;
  const section = {
    b: input.shape === "rectangular" ? input.b : flangeB,
    br: input.shape === "rectangular" ? null : input.b,
    ds: input.shape === "rectangular" ? 0 : input.slabDepth,
    d,
    d2,
    Ast,
    Asc,
    m: MODULAR_RATIO,
  };
  const service = input.method === "elastic" && Ast > 0
    ? elasticStresses(section, momentNmm)
    : null;
  if (provided && input.method === "elastic" && service && flexure) {
    flexure.ok = service.fc <= pcb + 1e-6
      && service.fs <= main.pst + 1e-6
      && (!(Asc > 0) || service.fsc <= psc + 1e-6);
  }

  const shearBreadth = input.shape === "rectangular" ? input.b : input.b;
  const shear = shearRequirement({
    shearForce: shearN,
    breadth: shearBreadth,
    effectiveDepth: d,
    pv: concrete.pv,
    psv: shearSteel.psv,
    shearGrade: input.shearGrade,
    slabsExemptNominal: false,
    concreteShearIgnored: Boolean(reduction.ignoreConcreteShear),
  });

  const smaller = Math.min(input.b, depthUsed);
  const larger = Math.max(input.b, depthUsed);
  const vt = torsionNmm > 0 ? torsionalShearStress(torsionNmm, smaller, larger) : 0;
  const torsionActive = vt > concrete.pt + 1e-9;
  let torsionSteel = { asvPerS: 0, Atl: 0 };
  const linkCoverDia = provided?.links?.diameter ?? input.linkDia;
  const dims = linkCentreDimensions(input.b, depthUsed, input.cover, linkCoverDia);
  if (torsionActive) {
    torsionSteel = torsionReinforcement({
      torsion: torsionNmm,
      A: dims.acrossBreadth,
      B: dims.acrossDepth,
      psv: shearSteel.psv,
      pst: main.pst,
    });
  }
  let asvNeed = shear.asvPerS + (torsionActive ? torsionSteel.asvPerS : 0);
  const extraMax = Asc > 0 ? 12 * compressionDia : Infinity;
  let links = chooseLinks({
    asvPerS: asvNeed,
    breadth: input.b,
    depth: depthUsed,
    cover: input.cover,
    effectiveDepth: d,
    mode: shear.mode,
    torsionLimited: torsionActive,
    extraMaxSpacing: extraMax,
    preferredDiameter: provided?.links?.diameter ?? null,
    preferredLegs: provided?.links?.legs ?? null,
    preferredSpacing: provided?.links?.spacing ?? null,
  });
  if (!provided?.links && links.feasible && torsionActive && links.diameter !== linkCoverDia) {
    const sized = linkCentreDimensions(input.b, depthUsed, input.cover, links.diameter);
    torsionSteel = torsionReinforcement({
      torsion: torsionNmm,
      A: sized.acrossBreadth,
      B: sized.acrossDepth,
      psv: shearSteel.psv,
      pst: main.pst,
    });
    asvNeed = shear.asvPerS + torsionSteel.asvPerS;
    links = chooseLinks({
      asvPerS: asvNeed,
      breadth: input.b,
      depth: depthUsed,
      cover: input.cover,
      effectiveDepth: d,
      mode: shear.mode,
      torsionLimited: true,
      extraMaxSpacing: extraMax,
    });
  }

  const longitudinalCover = input.cover + input.linkDia;
  checks.push({
    clause: "3.1.7(3)",
    detail: `Cover to a longitudinal beam bar is ${round(longitudinalCover, 1)} mm. The clause requires at least 25 mm and at least the bar diameter (${tensionDia} mm).`,
    pass: longitudinalCover + 1e-6 >= 25 && longitudinalCover + 1e-6 >= tensionDia,
  });
  checks.push({
    clause: "3.1.7(5)",
    detail: `Cover to the links is ${input.cover} mm. Other reinforcement requires at least 15 mm and at least the bar diameter (${input.linkDia} mm).`,
    pass: input.cover + 1e-6 >= 15 && input.cover + 1e-6 >= input.linkDia,
  });

  if (tension?.feasible && tension.count > 1) {
    const clear = minimumClearHorizontal(tension.diameter, input.hagg, input.vibrator);
    const edge = input.cover + input.linkDia + tension.diameter / 2;
    const available = input.b - 2 * edge;
    const actual = tension.countPerLayer > 1 ? available / (tension.countPerLayer - 1) - tension.diameter : clear;
    checks.push({
      clause: "3.1.8",
      detail: input.vibrator
        ? `With an immersion vibrator, the clear horizontal gap used is ${(2 / 3) * input.hagg} mm. The arrangement clear gap is ${round(actual, 1)} mm.`
        : `The clear horizontal gap is ${round(actual, 1)} mm. Clause 3.1.8 requires the greater of the bar diameter and 5 mm more than the ${input.hagg} mm aggregate.`,
      pass: actual + 1e-6 >= clear,
    });
  }
  if (tension?.layers > 1) {
    checks.push({
      clause: "3.1.8",
      detail: `Vertical clear distance between main bars is at least ${minimumClearVertical(input.hagg)} mm.`,
      pass: true,
    });
  }

  if (input.h > 750) {
    const eachFace = sideFaceRatio(input.steelGrade) * input.b * input.h;
    notes.push({
      clause: "3.1.8",
      text: `Overall depth exceeds 750 mm. Provide side-face bars over two-thirds of the depth at not more than 250 mm centres, at least ${round(eachFace, 0)} mm² on each face.`,
    });
  }

  if (service) {
    checks.push({
      clause: "3.1.4",
      detail: `Concrete bending stress is ${round(service.fc, 2)} N/mm². The permissible stress used is ${round(pcb, 2)} N/mm².`,
      pass: service.fc <= pcb + 1e-6,
    });
    checks.push({
      clause: "3.1.5",
      detail: `Tensile steel stress is ${round(service.fs, 2)} N/mm². The permissible stress is ${round(main.pst, 2)} N/mm².`,
      pass: service.fs <= main.pst + 1e-6,
    });
    if (Asc > 0) {
      checks.push({
        clause: "3.1.5(3)",
        detail: `Compression steel stress is ${round(service.fsc, 2)} N/mm², compared with 15 times the concrete stress at that level and with ${round(psc, 2)} N/mm².`,
        pass: service.fsc <= psc + 1e-6,
      });
    }
  } else if (flexure?.ok && Ast + 1e-6 >= (flexure.Ast ?? 0) && Asc + 1e-6 >= (flexure.Asc ?? 0)) {
    checks.push({
      clause: "3.2.6",
      detail: `Provided areas meet the clause 3.2.6 requirement of ${round(flexure.Ast, 0)} mm² tension and ${round(flexure.Asc, 0)} mm² compression.`,
      pass: true,
    });
  } else if (flexure?.ok) {
    checks.push({
      clause: "3.2.6",
      detail: `Tension steel provided is ${round(Ast, 0)} mm² against ${round(flexure.Ast, 0)} mm² required. Compression steel provided is ${round(Asc, 0)} mm² against ${round(flexure.Asc, 0)} mm².`,
      pass: false,
    });
  }

  checks.push({
    clause: "3.2.7(1)",
    detail: `Shear stress v is ${round(shear.v, 3)} N/mm². Permissible pv is ${round(concrete.pv, 3)} N/mm² and 3.5 pv is ${round(shear.limit, 3)} N/mm². The shear resisted by links follows ${shear.mode}.`,
    pass: shear.stressOk,
  });
  checks.push({
    clause: "3.2.7(2)",
    detail: links.feasible
      ? `${links.text} provides ${round(links.asvPerS, 3)} mm²/mm. Required Asv/s is ${round(asvNeed, 3)} mm²/mm.`
      : `No link arrangement provides the required ${round(asvNeed, 3)} mm²/mm within the spacing rules.`,
    pass: Boolean(links.feasible) && links.asvPerS + 1e-9 >= asvNeed && shear.stressOk,
  });
  if (Asc > 0 && links.spacing != null) {
    checks.push({
      clause: "3.2.1(4)",
      detail: `Compression bars are anchored at ${links.spacing} mm centres. The clause limits that spacing to 12 bar diameters (${12 * compressionDia} mm).`,
      pass: links.spacing <= 12 * compressionDia + 1e-6,
    });
    const gross = input.shape === "rectangular" ? input.b * input.h : input.h * input.b;
    checks.push({
      clause: "3.2.1(4)",
      detail: `Compression steel is ${round((Asc / gross) * 100, 2)}% of the area used by the clause. Only 4% is counted in the resistance moment.`,
      pass: Asc <= 0.04 * gross + 1e-6 || (flexure?.Asc ?? 0) <= 0.04 * gross + 1e-6,
    });
  }

  if (torsionNmm > 0) {
    const finalDims = linkCentreDimensions(input.b, depthUsed, input.cover, links.diameter || linkCoverDia);
    const linkB = Math.max(finalDims.acrossBreadth, finalDims.acrossDepth);
    const small = linkB < 550;
    const torsionLimit = small ? 3.5 * concrete.pv * (linkB / 550) : Infinity;
    checks.push({
      clause: "3.2.8(1)",
      detail: `Torsional shear stress vt is ${round(vt, 3)} N/mm². pt is ${round(concrete.pt, 3)} N/mm². v + vt is ${round(shear.v + vt, 3)} N/mm² and 3.5 pv is ${round(3.5 * concrete.pv, 3)} N/mm².`,
      pass: shear.v + vt <= 3.5 * concrete.pv + 1e-6 && (!small || vt <= torsionLimit + 1e-6),
    });
    if (torsionActive) {
      notes.push({
        clause: "3.2.8(2)",
        text: `Provide closed links and additional longitudinal steel of at least ${round(torsionSteel.Atl, 0)} mm², distributed around the link with at least four bars and clear spacing not more than 300 mm. Extend the torsion reinforcement one full section depth past where it is required.`,
      });
    }
  }

  if (input.span > 0 && service) {
    const key = input.support === "cantilever" ? "beam-cantilever" : input.support === "simple" ? "beam-simple" : "beam-continuous";
    const allowed = allowableSpanDepth(key, service.fs, service.fc);
    const actual = input.span / input.h;
    checks.push({
      clause: "3.1.9(1)",
      detail: `Span/overall depth is ${round(actual, 2)}. Table 3.3, modified for the stresses, allows ${round(allowed, 2)}.`,
      pass: actual <= allowed + 1e-6,
    });
  } else if (input.span > 0 && input.method === "load-factor") {
    const key = input.support === "cantilever" ? "beam-cantilever" : input.support === "simple" ? "beam-simple" : "beam-continuous";
    const worked = Ast > 0 && d > 0 && momentNmm > 0 ? elasticStresses(section, momentNmm) : null;
    const known = worked && Number.isFinite(worked.fs) && Number.isFinite(worked.fc);
    const stiffness = spanDepthCheck({
      memberKey: key,
      span: input.span,
      overallDepth: input.h,
      steelStress: known ? worked.fs : null,
      concreteStress: known ? worked.fc : null,
      loadFactor: true,
    });
    if (stiffness) checks.push(stiffness);
  }

  if (tension?.feasible) {
    const bond = localBondStress(shearN, d, tension.diameter, tension.count);
    checks.push({
      clause: "3.1.10(2)",
      detail: `Local bond stress is ${round(bond, 3)} N/mm². The permissible local bond stress is ${round(concrete.pbl, 3)} N/mm².`,
      pass: bond <= concrete.pbl + 1e-6,
    });
    const fst = service ? Math.max(0, service.fs) : main.pst;
    const length = anchorageLength(tension.diameter, fst, concrete.pba, true);
    notes.push({
      clause: "3.1.10(1)",
      text: `From a section where the bar stress is ${round(fst, 1)} N/mm², provide an anchorage of ${round(length, 0)} mm, and at least 12 bar diameters past the point where the bar is no longer required. A standard hook may be credited under clause 3.1.10(5).`,
    });
  }

  if (input.wind) {
    notes.push({
      clause: "3.1.6",
      text: "Permissible stresses include the 25% increase for wind alone. Reinforcement stress is kept at or below 250 N/mm².",
    });
  }
  if (input.deformed) {
    notes.push({
      clause: "3.1.10(10)",
      text: "Bond stresses include the 25% increase for deformed bars.",
    });
  }
  notes.push({
    clause: "3.1.3",
    text: input.method === "elastic"
      ? "Flexure uses the elastic theory with modular ratio 15 and the permissible stresses in Tables 3.1 and 3.2."
      : "Flexure uses the load-factor simplified formulae of clause 3.2.6, expressed at working loads. This is not the Clause 7 limit-state method.",
  });
  notes.push({
    clause: "7",
    text: "Design to BS 8110 or BS 5400 under Clause 7 is not included.",
  });

  steps.push(
    { group: "Materials", symbol: "m", clause: "3.1.3", value: MODULAR_RATIO, digits: 0, unit: "", detail: "Modular ratio." },
    { group: "Materials", symbol: "pcb", clause: "Table 3.1", value: pcb, digits: 2, unit: "N/mm²", detail: "Permissible bending stress used, after any slender-beam or wind modification." },
    { group: "Materials", symbol: "pst", clause: "Table 3.2", value: main.pst, digits: 2, unit: "N/mm²", detail: "Permissible tensile stress other than in shear reinforcement." },
    { group: "Materials", symbol: "psv", clause: "Table 3.2", value: shearSteel.psv, digits: 2, unit: "N/mm²", detail: "Permissible tensile stress in shear reinforcement." },
    { group: "Section", symbol: "d1", clause: "3.2.1(1)", value: d, digits: 1, unit: "mm", detail: "Effective depth to the centroid of the tension steel." },
    { group: "Flexure", symbol: "Ast", clause: input.method === "elastic" ? "3.1.3" : "3.2.6", value: flexure?.Ast ?? null, digits: 0, unit: "mm²", detail: "Tension steel required for the working moment." },
    { group: "Flexure", symbol: "Asc", clause: input.method === "elastic" ? "3.1.5(3)" : "3.2.6", value: flexure?.Asc ?? 0, digits: 0, unit: "mm²", detail: "Compression steel required for the working moment." },
    { group: "Shear", symbol: "v", clause: "3.2.7(1)(a)", value: shear.v, digits: 3, unit: "N/mm²", detail: "v = V / (b d1), with the rib breadth for a T or L beam." },
  );
  if (service) {
    steps.push(
      { group: "Flexure", symbol: "fc", clause: "3.1.3", value: service.fc, digits: 2, unit: "N/mm²", detail: "Concrete stress at the compression face." },
      { group: "Flexure", symbol: "fs", clause: "3.1.3", value: service.fs, digits: 2, unit: "N/mm²", detail: "Stress in the tension steel." },
    );
  }
  if (torsionNmm > 0) {
    steps.push({ group: "Torsion", symbol: "vt", clause: "3.2.8(1)(a)", value: vt, digits: 3, unit: "N/mm²", detail: "vt = 2T / [b² (d − b/3)], with b the smaller dimension." });
  }

  const failed = checks.some((check) => check.pass === false) || !tension?.feasible || !links.feasible || !flexure?.ok;
  return {
    ok: !failed,
    input,
    materials,
    method: input.method,
    flangeBreadth: flangeB,
    flexure: { ...(flexure ?? { Ast: null, Asc: 0, ok: false }), d, d2 },
    service,
    tension,
    compression,
    shear,
    links,
    torsion: {
      vt,
      active: torsionActive,
      ...torsionSteel,
      ...linkCentreDimensions(input.b, depthUsed, input.cover, links.diameter || linkCoverDia),
    },
    checks,
    steps,
    notes,
  };
}

function betterArrangement(next, current) {
  if (next.tension.layers !== current.tension.layers) return next.tension.layers < current.tension.layers;
  if ((next.compression?.layers ?? 0) !== (current.compression?.layers ?? 0)) {
    return (next.compression?.layers ?? 0) < (current.compression?.layers ?? 0);
  }
  if (Math.abs(next.score - current.score) > 1) return next.score < current.score;
  return next.tension.count < current.tension.count;
}

function diametersWithinCover(cover, linkDiameter, { column = false } = {}) {
  const coverToBar = cover + linkDiameter;
  return BAR_DIAMETERS.filter((diameter) => {
    if (column && diameter < 12) return false;
    if (coverToBar + 1e-6 < diameter) return false;
    if (!column && coverToBar + 1e-6 < 25) return false;
    return true;
  });
}

function searchBeamBars({ input, designOnce }) {
  const diameters = diametersWithinCover(input.cover, input.linkDia);
  let best = null;
  for (const dia of diameters) {
    for (let layers = 1; layers <= 3; layers += 1) {
      const trial = designOnce(dia, layers, input.compressionBar, 0);
      if (!trial.designed.ok && trial.designed.mode !== "double" && trial.designed.Asc == null) continue;
      if (!trial.designed.ok && !(trial.designed.Asc > 0)) continue;
      const arranged = arrangeArea({
        requiredArea: trial.designed.Ast ?? 0,
        breadth: input.b,
        cover: input.cover,
        linkDiameter: input.linkDia,
        aggregate: input.hagg,
        vibrator: input.vibrator,
        diameters: [dia],
        minimumCount: 2,
        maximumLayers: 3,
      });
      if (!arranged.feasible || arranged.layers !== layers) continue;
      const confirmed = designOnce(dia, layers, input.compressionBar, 0);
      if (!confirmed.designed.ok) continue;
      if (arranged.area + 1e-6 < confirmed.designed.Ast) continue;
      let compression = null;
      if (confirmed.designed.Asc > 0) {
        compression = arrangeArea({
          requiredArea: confirmed.designed.Asc,
          breadth: input.b,
          cover: input.cover,
          linkDiameter: input.linkDia,
          aggregate: input.hagg,
          vibrator: input.vibrator,
          diameters: diametersWithinCover(input.cover, input.linkDia),
          minimumCount: 2,
          maximumLayers: 1,
          preferredDiameter: input.compressionBar,
        });
        if (!compression.feasible) continue;
        const recount = designOnce(dia, layers, compression.diameter, compression.count);
        if (!recount.designed.ok) continue;
        if (compression.area + 1e-6 < recount.designed.Asc) continue;
        confirmed.designed = recount.designed;
        confirmed.d = recount.d;
        confirmed.d2 = recount.d2;
      }
      const score = arranged.area + (compression?.area ?? 0);
      const candidate = {
        score,
        flexure: { ...confirmed.designed, d: confirmed.d, d2: confirmed.d2 },
        tension: arranged,
        compression,
      };
      if (!best || betterArrangement(candidate, best)) best = candidate;
    }
  }
  if (best) return best;
  const fallback = designOnce(input.tensionBar, 1, input.compressionBar, 0);
  return {
    flexure: { ...fallback.designed, d: fallback.d, d2: fallback.d2 },
    tension: { feasible: false, text: "No arrangement fits", area: 0, diameter: input.tensionBar, count: 0, layers: 1, countPerLayer: 0 },
    compression: null,
  };
}

function beamStressReduction(input, flangeBreadth) {
  const breadth = input.shape === "rectangular" ? input.b : flangeBreadth;
  if (!(input.restraint > 0) || !(breadth > 0)) {
    return {
      coefficient: 1,
      depthCap: null,
      ignoreConcreteShear: false,
      check: { clause: "3.2.1(2)", detail: "No distance between lateral restraints was entered, so the slender-beam reduction is not applied.", pass: true },
      note: null,
    };
  }
  const ratio = input.restraint / breadth;
  let axialGoverned = false;
  if (input.N > 0 && input.M > 0) {
    const eccentricity = (Math.abs(input.M) * 1e6) / (Math.abs(input.N) * 1e3);
    axialGoverned = eccentricity < 5 * input.h;
  }
  if (ratio <= 30 && !axialGoverned) {
    return {
      coefficient: 1,
      depthCap: null,
      ignoreConcreteShear: false,
      check: { clause: "3.2.1(2)", detail: `L/b is ${round(ratio, 2)}, which does not exceed 30.`, pass: true },
      note: null,
    };
  }
  const fromColumn = axialGoverned ? columnReductionCoefficient(ratio) : null;
  const fromBeam = slenderBeamCoefficient(ratio);
  const chosen = axialGoverned ? fromColumn : fromBeam;
  const pass = chosen?.coefficient != null;
  return {
    coefficient: chosen?.coefficient ?? 0,
    depthCap: ratio > 30 ? 8 * breadth : null,
    ignoreConcreteShear: ratio > 30,
    check: {
      clause: axialGoverned ? "3.2.1(2) and Table 3.9" : "3.2.1(2) and Table 3.4",
      detail: pass
        ? `L/b is ${round(ratio, 2)}. The compressive-stress coefficient is ${round(chosen.coefficient, 3)}.${ratio > 30 ? " Concrete shear resistance is ignored." : ""}`
        : `L/b is ${round(ratio, 2)}. The applicable table does not extend to this ratio.`,
      pass,
    },
    note: axialGoverned
      ? { clause: "3.2.1(2)", text: "The moment divided by the longitudinal load is less than 5 times the overall depth, so the column coefficient in Table 3.9 is used." }
      : null,
  };
}

function normaliseBeamInput(raw) {
  const num = (value, fallback = null) => {
    if (value == null || value === "") return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  };
  const input = {
    b: num(raw.b),
    h: num(raw.h),
    cover: num(raw.cover),
    linkDia: num(raw.linkDia, 10),
    tensionBar: num(raw.tensionBar, 20),
    compressionBar: num(raw.compressionBar, 16),
    hagg: num(raw.hagg, 20),
    concreteGrade: num(raw.concreteGrade, 30),
    steelGrade: num(raw.steelGrade, 460),
    shearGrade: num(raw.shearGrade, 460),
    M: num(raw.M, 0),
    V: num(raw.V, 0),
    T: num(raw.T, 0),
    N: num(raw.N, 0),
    span: num(raw.span, 0),
    restraint: num(raw.restraint, 0),
    slabDepth: num(raw.slabDepth, 0),
    ribCentres: num(raw.ribCentres, 0),
    clearBetweenRibs: num(raw.clearBetweenRibs, 0),
    support: raw.support || "continuous",
    shape: raw.shape || "rectangular",
    method: raw.method === "load-factor" ? "load-factor" : "elastic",
    wind: Boolean(raw.wind),
    deformed: raw.deformed !== false,
    vibrator: Boolean(raw.vibrator),
    provided: raw.provided ?? null,
  };
  if ([input.b, input.h, input.cover, input.M, input.V].some((value) => !Number.isFinite(value))) {
    return { error: "Enter the breadth, depth, cover, working moment and working shear as numbers." };
  }
  if (!(input.b > 0) || !(input.h > 0)) {
    return { error: "Enter a positive breadth and overall depth. Blank or zero geometry is not a section." };
  }
  if (!TABLE_3_1[input.concreteGrade] || !TABLE_3_2[input.steelGrade] || !TABLE_3_2[input.shearGrade]) {
    return { error: "Concrete grade must be one of Table 3.1 and steel must be Grade 250 or Grade 460/425." };
  }
  if (input.provided) input.provided = normaliseProvided(input.provided);
  return input;
}

function normaliseProvided(provided) {
  const num = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const next = {};
  if (provided.tension) {
    next.tension = { diameter: num(provided.tension.diameter), count: num(provided.tension.count) };
  }
  if (provided.compression) {
    next.compression = { diameter: num(provided.compression.diameter), count: num(provided.compression.count) };
  }
  if (provided.links) {
    next.links = {
      diameter: num(provided.links.diameter),
      spacing: num(provided.links.spacing),
      legs: num(provided.links.legs),
    };
  }
  return next;
}

function round(value, digits) {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

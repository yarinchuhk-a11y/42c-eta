/**
 * Column design to the Hong Kong Code of Practice for the Structural Use of Concrete
 * 1987 (Reprinted 1992), working-stress method. Clause 7 is not used.
 */
import {
  MODULAR_RATIO,
  barArea,
  columnReductionCoefficient,
  concreteStresses,
  designElasticFlexure,
  steelStresses,
} from "../../rc-beam-1987/js/cop1987.js";

export const END_FACTORS = {
  "fixed-fixed": { factor: 0.75, min: 0.75, max: 0.75, clause: "Table 3.10" },
  "imperfect-direction": { factor: 1, min: 0.75, max: 1, clause: "Table 3.10" },
  "imperfect-both": { factor: 2, min: 1, max: 2, clause: "Table 3.10" },
};

/** Equation (1) of clause 3.3.2(1). */
export function axialCapacity({ breadth, depth, steelArea, pcc, psc }) {
  const gross = breadth * depth;
  const concrete = Math.max(0, gross - steelArea);
  return pcc * concrete + psc * steelArea;
}

/**
 * Equation (2) of clause 3.3.2(1). 185 N/mm² is the printed helix stress.
 * pcc Ak + 185 Ah is not taken as greater than 0.5 uw Ac.
 * The permissible load is the greater of equations (1) and (2).
 */
export function helicalCapacity({ tiedCapacity, coreConcrete, steelArea, helixArea, pcc, psc, concreteArea, grade }) {
  let coreTerms = pcc * coreConcrete + 185 * helixArea;
  const limit = 0.5 * grade * concreteArea;
  if (coreTerms > limit) coreTerms = limit;
  return Math.max(tiedCapacity, coreTerms + psc * steelArea);
}

export function placeBars(count, breadth, depth, cover, linkDiameter, barDiameter) {
  const x0 = breadth / 2 - cover - linkDiameter - barDiameter / 2;
  const y0 = depth / 2 - cover - linkDiameter - barDiameter / 2;
  const area = barArea(barDiameter);
  const used = Math.max(4, count - (count % 2));
  const corners = [
    [-x0, -y0], [x0, -y0], [x0, y0], [-x0, y0],
  ];
  const bars = corners.map(([x, y]) => ({ x, y, area, diameter: barDiameter }));
  let extraPairs = (used - 4) / 2;
  let alongBreadth = 0;
  let alongDepth = 0;
  while (extraPairs > 0) {
    if (alongBreadth <= alongDepth) alongBreadth += 1;
    else alongDepth += 1;
    extraPairs -= 1;
  }
  for (const y of [-y0, y0]) {
    for (let i = 1; i <= alongBreadth; i += 1) {
      bars.push({ x: -x0 + (2 * x0 * i) / (alongBreadth + 1), y, area, diameter: barDiameter });
    }
  }
  for (const x of [-x0, x0]) {
    for (let i = 1; i <= alongDepth; i += 1) {
      bars.push({ x, y: -y0 + (2 * y0 * i) / (alongDepth + 1), area, diameter: barDiameter });
    }
  }
  return bars;
}

export function uncrackedStresses({ breadth, depth, bars, axial, momentX, momentY, modularRatio = MODULAR_RATIO }) {
  const steel = bars.reduce((sum, bar) => sum + bar.area, 0);
  const area = breadth * depth + (modularRatio - 1) * steel;
  let ix = (breadth * depth ** 3) / 12;
  let iy = (depth * breadth ** 3) / 12;
  for (const bar of bars) {
    ix += (modularRatio - 1) * bar.area * bar.y ** 2;
    iy += (modularRatio - 1) * bar.area * bar.x ** 2;
  }
  const corners = [
    [breadth / 2, depth / 2],
    [-breadth / 2, depth / 2],
    [breadth / 2, -depth / 2],
    [-breadth / 2, -depth / 2],
  ].map(([x, y]) => axial / area + (momentX * y) / ix + (momentY * x) / iy);
  const steelStressesAtBars = bars.map((bar) => modularRatio * (axial / area + (momentX * bar.y) / ix + (momentY * bar.x) / iy));
  return {
    cracked: Math.min(...corners) < -1e-8,
    concrete: Math.max(...corners),
    concreteMin: Math.min(...corners),
    steelCompression: Math.max(0, ...steelStressesAtBars),
    steelTension: Math.max(0, ...steelStressesAtBars.map((stress) => -stress)),
    area,
    ix,
    iy,
  };
}

function sectionForces(breadth, depth, bars, s0, gx, gy, modularRatio) {
  const nx = 28;
  const ny = 28;
  const dx = breadth / nx;
  const dy = depth / ny;
  let axial = 0;
  let momentX = 0;
  let momentY = 0;
  for (let i = 0; i < nx; i += 1) {
    const x = -breadth / 2 + dx * (i + 0.5);
    for (let j = 0; j < ny; j += 1) {
      const y = -depth / 2 + dy * (j + 0.5);
      const stress = s0 + gx * x + gy * y;
      if (stress > 0) {
        const piece = dx * dy;
        axial += stress * piece;
        momentX += stress * piece * y;
        momentY += stress * piece * x;
      }
    }
  }
  for (const bar of bars) {
    const stress = s0 + gx * bar.x + gy * bar.y;
    const force = (stress > 0 ? (modularRatio - 1) * stress : modularRatio * stress) * bar.area;
    axial += force;
    momentX += force * bar.y;
    momentY += force * bar.x;
  }
  return { axial, momentX, momentY };
}

function solve3(columns, target) {
  const m = columns.map((column, index) => [...column, target[index]]);
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 3; row += 1) if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const scale = m[col][col];
    for (let k = col; k < 4; k += 1) m[col][k] /= scale;
    for (let row = 0; row < 3; row += 1) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let k = col; k < 4; k += 1) m[row][k] -= factor * m[col][k];
    }
  }
  return [m[0][3], m[1][3], m[2][3]];
}

export function elasticColumnStresses({ breadth, depth, bars, axial, momentX, momentY, modularRatio = MODULAR_RATIO }) {
  const direct = uncrackedStresses({ breadth, depth, bars, axial, momentX, momentY, modularRatio });
  if (!direct.cracked && axial > 0) return { ...direct, solved: true, plane: "uncracked" };
  const steel = bars.reduce((sum, bar) => sum + bar.area, 0);
  const transformed = breadth * depth + (modularRatio - 1) * steel;
  let s0 = transformed > 0 ? axial / transformed : 0;
  let gx = direct.iy > 0 ? momentY / direct.iy : 0;
  let gy = direct.ix > 0 ? momentX / direct.ix : 0;
  for (let iteration = 0; iteration < 24; iteration += 1) {
    const base = sectionForces(breadth, depth, bars, s0, gx, gy, modularRatio);
    const residual = [base.axial - axial, base.momentY - momentY, base.momentX - momentX];
    const scale = Math.max(1, Math.abs(axial), Math.abs(momentX), Math.abs(momentY));
    if (Math.hypot(...residual) < scale * 1e-4) break;
    const step = Math.max(1e-4, Math.abs(s0) * 1e-3, 0.01);
    const column = (next) => {
      const sample = sectionForces(breadth, depth, bars, next[0], next[1], next[2], modularRatio);
      return [(sample.axial - base.axial) / step, (sample.momentY - base.momentY) / step, (sample.momentX - base.momentX) / step];
    };
    const jacobian = [
      column([s0 + step, gx, gy]),
      column([s0, gx + step, gy]),
      column([s0, gx, gy + step]),
    ];
    const delta = solve3(jacobian, residual.map((value) => -value));
    if (!delta) return { ...direct, solved: false, plane: "unsolved" };
    s0 += delta[0];
    gx += delta[1];
    gy += delta[2];
  }
  const corners = [
    [breadth / 2, depth / 2],
    [-breadth / 2, depth / 2],
    [breadth / 2, -depth / 2],
    [-breadth / 2, -depth / 2],
  ].map(([x, y]) => s0 + gx * x + gy * y);
  const barStress = bars.map((bar) => modularRatio * (s0 + gx * bar.x + gy * bar.y));
  return {
    cracked: true,
    solved: true,
    plane: "cracked",
    concrete: Math.max(0, ...corners),
    concreteMin: Math.min(...corners),
    steelCompression: Math.max(0, ...barStress),
    steelTension: Math.max(0, ...barStress.map((stress) => -stress)),
  };
}

/**
 * Clause 3.3.2(4), equations (3), (4) and (5), and the tension-controlled expression.
 * AscHalf is the compression steel for the axis under consideration, half of the total where the reinforcement is symmetrical.
 */
export function loadFactorUniaxial({ breadth, overall, d1, d2, ascHalf, steelArea, pcc, psc, pst, axialCapacity: p0, eccentricity }) {
  const x = 595 / (700 + 1.8 * pst);
  // Equation (3): Pb = pcc b d1 X − Asc (pst − psc). Asc is half the total steel.
  const pb = pcc * breadth * d1 * x - ascHalf * (pst - psc);
  const rhs = pcc * breadth * d1 * d1 * x * (1 - x / 2) + ascHalf * psc * (d1 - d2);
  const eb = pb > 0 ? rhs / pb - (d1 - d2) / 2 : 0;
  const compression = pb > 0 ? p0 / (1 + (p0 / pb - 1) * (eccentricity / eb)) : 0;
  const ratio = steelArea / (breadth * overall);
  const y = (ratio / 2) * ((pst - psc) / pcc);
  const rootTerm = 0.5 - eccentricity / overall - y;
  const inside = rootTerm ** 2 + ratio * (psc / pcc) * ((d1 - d2) / overall) + y * ((2 * d1) / overall - y);
  const tension = pcc * breadth * overall * (rootTerm + Math.sqrt(Math.max(0, inside)));
  const enhanced = enhancedCompression({ p0, pb, eb, pcc, breadth, d1, d2, ascHalf, psc, eccentricity });
  return { x, pb, eb, compression, tension, capacity: eccentricity <= eb ? compression : tension, enhanced };
}

function enhancedCompression({ p0, pb, eb, pcc, breadth, d1, d2, ascHalf, psc, eccentricity }) {
  const pp = 0.59 * pcc * breadth * d1;
  const rhs = pcc * breadth * d1 * d1 * 0.59 * (1 - 0.59 / 2) + ascHalf * psc * (d1 - d2);
  const ep = pp > 0 ? rhs / pp - (d1 - d2) / 2 : eb;
  if (eccentricity <= 0) return p0;
  if (eccentricity <= ep) {
    return (pp * ep * p0) / (eccentricity * (p0 - pp) + pp * ep);
  }
  if (eccentricity > eb) return null;
  const momentAtEnhanced = pp * ep;
  const momentAtBalance = pb * eb;
  const slope = (momentAtBalance - momentAtEnhanced) / (pb - pp);
  const intercept = momentAtEnhanced - slope * pp;
  const denominator = eccentricity - slope;
  if (Math.abs(denominator) < 1e-9) return pb;
  return intercept / denominator;
}

export function biaxialCapacity(px, py, p0) {
  if (!(px > 0) || !(py > 0) || !(p0 > 0)) return 0;
  const reciprocal = 1 / px + 1 / py - 1 / p0;
  return reciprocal > 0 ? 1 / reciprocal : Math.max(px, py, p0);
}

export function designColumn(raw) {
  const input = normaliseColumn(raw);
  const checks = [];
  const notes = [];
  const steps = [];
  if (input.error) return { ok: false, input, checks: [{ clause: "Input", detail: input.error, pass: false }], notes, steps };
  const concrete = concreteStresses(input.concreteGrade, { wind: input.wind, deformed: input.deformed });
  const steel = steelStresses(input.steelGrade, { wind: input.wind });
  const links = steelStresses(input.linkGrade, { wind: input.wind });
  const ends = END_FACTORS[input.ends] ?? END_FACTORS["fixed-fixed"];
  const factor = Math.min(ends.max, Math.max(ends.min, input.factor || ends.factor));
  const effective = factor * input.storey;
  const least = Math.min(input.b, input.h);
  const slenderness = least > 0 ? effective / least : Infinity;
  const reduction = input.withinEighth
    ? { coefficient: 1, status: "end-eighth" }
    : columnReductionCoefficient(slenderness);
  checks.push({
    clause: "3.3.2(1) and Table 3.10",
    detail: reduction.coefficient == null
      ? `The effective-length ratio is ${slenderness.toFixed(2)}. Table 3.9 stops at 57.`
      : `Effective length is ${factor} × ${input.storey} mm. The ratio to the least side is ${slenderness.toFixed(2)} and the Table 3.9 coefficient is ${reduction.coefficient.toFixed(3)}.`,
    pass: reduction.coefficient != null,
  });
  const arrangement = input.provided?.diameter
    ? {
      diameter: input.provided.diameter,
      count: input.provided.count,
      bars: placeBars(input.provided.count, input.b, input.h, input.cover, input.provided.linkDiameter || input.linkDia, input.provided.diameter),
    }
    : chooseBars(input, concrete, steel, reduction.coefficient ?? 0);
  const steelArea = arrangement.bars.reduce((sum, bar) => sum + bar.area, 0);
  const gross = input.b * input.h;
  const ratio = steelArea / gross;
  const p0 = axialCapacity({ breadth: input.b, depth: input.h, steelArea, pcc: concrete.pcc, psc: steel.psc });
  const allowableAxial = (reduction.coefficient ?? 0) * p0;
  const axial = Math.abs(input.N) * 1e3;
  const momentX = Math.abs(input.Mx) * 1e6;
  const momentY = Math.abs(input.My) * 1e6;
  checks.push({
    clause: "3.3.1(1)",
    detail: `Longitudinal steel is ${(ratio * 100).toFixed(2)}% of the gross area and the bars are ${arrangement.diameter} mm. The clause requires 1% to 8% and bars of at least 12 mm.`,
    pass: ratio + 1e-9 >= 0.01 && ratio <= 0.08 + 1e-9 && arrangement.diameter + 1e-9 >= 12,
  });
  if (input.lapped && ratio > 0.04) {
    notes.push({ clause: "3.3.1(1)", text: "Where bars are lapped with the column below, the steel percentage should usually not exceed 4%." });
  }
  checks.push({
    clause: "3.3.2(1)(b)",
    detail: `Working axial load is ${(axial / 1e3).toFixed(1)} kN. Equation (1), multiplied by the slenderness coefficient, allows ${(allowableAxial / 1e3).toFixed(1)} kN.`,
    pass: axial <= allowableAxial + 1,
  });
  const coverToBar = input.cover + (input.provided?.linkDiameter || input.linkDia);
  checks.push({
    clause: "3.1.7(2)",
    detail: `Cover to a longitudinal bar is ${coverToBar} mm. A column requires 40 mm, or 25 mm when its least side is 200 mm or less and the bars do not exceed 12 mm.`,
    pass: coverToBar + 1e-6 >= 40 || (least <= 200 && arrangement.diameter <= 12 && coverToBar + 1e-6 >= 25),
  });
  const linkDiameter = input.provided?.linkDiameter || Math.max(6, Math.ceil(arrangement.diameter / 4));
  const linkSpacing = input.provided?.linkSpacing || Math.floor(Math.min(least, 12 * arrangement.diameter, 300) / 5) * 5;
  checks.push({
    clause: "3.3.1(2)",
    detail: `Links are ${linkDiameter} mm at ${linkSpacing} mm. The diameter must be at least 5 mm and one-quarter of the largest bar. The pitch must not exceed the least side, 12 bar diameters or 300 mm.`,
    pass: linkDiameter + 1e-6 >= 5 && linkDiameter + 1e-6 >= arrangement.diameter / 4 && linkSpacing <= Math.min(least, 12 * arrangement.diameter, 300) + 1e-6,
  });
  const coefficient = reduction.coefficient;
  let stresses = null;
  const momentApplied = momentX > 0 || momentY > 0;
  if (momentApplied) {
    if (!(coefficient > 0)) {
      checks.push({
        clause: "3.3.2(3)",
        detail: coefficient == null
          ? "The ratio of effective length to the least side is above 57. Table 3.9 gives no coefficient, so the moment is not checked as a short-column moment."
          : "The Table 3.9 coefficient is 0. A non-zero moment has no permissible value on this long column, and the section is not assessed as a short column.",
        pass: false,
      });
    } else {
      stresses = elasticColumnStresses({
        breadth: input.b,
        depth: input.h,
        bars: arrangement.bars,
        axial: axial / coefficient,
        momentX: momentX / coefficient,
        momentY: momentY / coefficient,
      });
      checks.push({
        clause: "3.3.2(3)",
        detail: stresses.solved
          ? `Elastic stresses under the short-column actions N/${coefficient.toFixed(3)} and M/${coefficient.toFixed(3)} are concrete ${stresses.concrete.toFixed(2)} N/mm², compression steel ${stresses.steelCompression.toFixed(1)} N/mm² and tension steel ${stresses.steelTension.toFixed(1)} N/mm².`
          : "The cracked elastic stress distribution did not converge.",
        pass: Boolean(stresses.solved) && stresses.concrete <= concrete.pcb + 0.05 && stresses.steelCompression <= steel.psc + 0.05 && stresses.steelTension <= steel.pst + 0.05,
      });
      checks.push({
        clause: "3.3.2(3)",
        detail: "When the elastic theory is used, the axial load must also stay within the load permissible for an axially loaded column.",
        pass: axial <= allowableAxial + 1,
      });
    }
  }
  if (input.method === "load-factor" && momentApplied) {
    const loadFactor = assessLoadFactor({ input, arrangement, concrete, steel, p0, axial, momentX, momentY, coefficient: coefficient ?? 0 });
    checks.push(loadFactor.check);
    notes.push(...loadFactor.notes);
    if (hasBarsOffTheCorners(arrangement.bars)) {
      notes.push({
        clause: "3.3.2(4)",
        text: "Equations (3) to (5) assume symmetrical reinforcement in the two faces parallel to the axis of bending. Intermediate side bars are not given a separate force in this check.",
      });
    }
  }
  if (input.wind) notes.push({ clause: "3.1.6", text: "Permissible stresses include the 25% wind increase, with reinforcement limited to 250 N/mm²." });
  notes.push({ clause: "7", text: "Design to BS 8110 or BS 5400 under Clause 7 is not included." });
  notes.push({ clause: "3.3.2(1)(c)", text: "Helical reinforcement and equation (2) are not used for this rectangular tied column. Equation (2) is available for a circular core when that section is selected in a separate check." });
  steps.push(
    { group: "Axial", symbol: "P0", clause: "3.3.2(1)(b)", value: p0 / 1e3, digits: 1, unit: "kN", detail: "P0 = pcc Ac + psc Asc." },
    { group: "Axial", symbol: "k", clause: "Table 3.9", value: reduction.coefficient, digits: 3, unit: "", detail: "Slenderness coefficient. Short columns, ratio not above 15, use 1." },
    { group: "Section", symbol: "Asc", clause: "3.3.1(1)", value: steelArea, digits: 0, unit: "mm²", detail: `${arrangement.bars.length} no. ${arrangement.diameter} mm.` },
  );
  const failed = checks.some((check) => check.pass === false);
  return {
    ok: !failed,
    input,
    concrete,
    steel,
    arrangement: { ...arrangement, area: steelArea, text: `${arrangement.bars.length} no. ${arrangement.diameter} mm` },
    links: { diameter: linkDiameter, spacing: linkSpacing, text: `${linkDiameter} mm links at ${linkSpacing} mm` },
    axial: { p0, allowable: allowableAxial, ratio },
    stresses,
    reduction,
    checks,
    notes,
    steps,
  };
}

function chooseBars(input, concrete, steel, coefficient) {
  const diameters = [12, 16, 20, 25, 32, 40].filter((diameter) => input.cover + input.linkDia + 1e-6 >= Math.max(40, diameter) || (Math.min(input.b, input.h) <= 200 && diameter <= 12 && input.cover + input.linkDia >= 25));
  const counts = [4, 6, 8, 10, 12, 16];
  let best = null;
  for (const diameter of diameters.length ? diameters : [12]) {
    for (const count of counts) {
      const bars = placeBars(count, input.b, input.h, input.cover, input.linkDia, diameter);
      const area = bars.reduce((sum, bar) => sum + bar.area, 0);
      const ratio = area / (input.b * input.h);
      if (ratio < 0.01 - 1e-9 || ratio > 0.08 + 1e-9) continue;
      const candidate = { diameter, count, bars, area };
      if (!best || area < best.area) {
        if (columnWorks(input, candidate, concrete, steel, coefficient)) best = candidate;
      }
    }
  }
  if (best) return best;
  const fallbackDiameter = diameters[0] || 12;
  return { diameter: fallbackDiameter, count: 4, bars: placeBars(4, input.b, input.h, input.cover, input.linkDia, fallbackDiameter) };
}

function columnWorks(input, arrangement, concrete, steel, coefficient) {
  const area = arrangement.bars.reduce((sum, bar) => sum + bar.area, 0);
  const p0 = axialCapacity({ breadth: input.b, depth: input.h, steelArea: area, pcc: concrete.pcc, psc: steel.psc });
  const axial = Math.abs(input.N) * 1e3;
  if (!(coefficient > 0) || axial > coefficient * p0 + 1) return false;
  if (!(Math.abs(input.Mx) > 0 || Math.abs(input.My) > 0)) return true;
  const stresses = elasticColumnStresses({
    breadth: input.b,
    depth: input.h,
    bars: arrangement.bars,
    axial: axial / coefficient,
    momentX: Math.abs(input.Mx) * 1e6 / coefficient,
    momentY: Math.abs(input.My) * 1e6 / coefficient,
  });
  return stresses.solved
    && stresses.concrete <= concrete.pcb + 0.05
    && stresses.steelCompression <= steel.psc + 0.05
    && stresses.steelTension <= steel.pst + 0.05;
}

function steelOnFace(bars, coord) {
  const target = Math.max(...bars.map((bar) => bar[coord]));
  return bars.filter((bar) => Math.abs(bar[coord] - target) <= 1).reduce((sum, bar) => sum + bar.area, 0);
}

function hasBarsOffTheCorners(bars) {
  if (bars.length < 5) return false;
  const maxX = Math.max(...bars.map((bar) => Math.abs(bar.x)));
  const maxY = Math.max(...bars.map((bar) => Math.abs(bar.y)));
  return bars.some((bar) => Math.abs(Math.abs(bar.x) - maxX) > 1 || Math.abs(Math.abs(bar.y) - maxY) > 1);
}

function assessLoadFactor({ input, arrangement, concrete, steel, p0, axial, momentX, momentY, coefficient }) {
  const notes = [];
  if (!(coefficient > 0)) {
    return {
      check: {
        clause: "3.3.2(4)",
        detail: "The Table 3.9 coefficient is 0, so the load-factor permissible combination of axial load and moment is zero.",
        pass: false,
      },
      notes,
    };
  }
  const coverLine = input.cover + (input.provided?.linkDiameter || input.linkDia) + arrangement.diameter / 2;
  const d1 = input.h - coverLine;
  const d2 = coverLine;
  const momentApplied = momentX > 0 || momentY > 0;
  if (momentApplied && !(axial > 0)) {
    return flexureOnlyLoadFactor({
      input, arrangement, concrete, steel, momentX, momentY, coefficient, coverLine, d1, reason: "zero-axial",
    });
  }
  const steelArea = arrangement.bars.reduce((sum, bar) => sum + bar.area, 0);
  const aboutX = loadFactorUniaxial({
    breadth: input.b,
    overall: input.h,
    d1,
    d2,
    ascHalf: steelArea / 2,
    steelArea,
    pcc: concrete.pcc,
    psc: steel.psc,
    pst: steel.pst,
    axialCapacity: p0,
    eccentricity: momentX > 0 ? momentX / axial : 0,
  });
  const aboutY = loadFactorUniaxial({
    breadth: input.h,
    overall: input.b,
    d1: input.b - coverLine,
    d2: coverLine,
    ascHalf: steelArea / 2,
    steelArea,
    pcc: concrete.pcc,
    psc: steel.psc,
    pst: steel.pst,
    axialCapacity: p0,
    eccentricity: momentY > 0 ? momentY / axial : 0,
  });
  const px = aboutX.enhanced == null ? aboutX.tension : aboutX.enhanced;
  const py = aboutY.enhanced == null ? aboutY.tension : aboutY.enhanced;
  const combined = biaxialCapacity(px, py, p0) * coefficient;
  let pass = axial <= combined + 1;
  const tensionGoverned = aboutX.enhanced == null || aboutY.enhanced == null;
  let detail = `Load-factor permissible axial load for the two eccentricities is ${(combined / 1e3).toFixed(1)} kN after the slenderness coefficient. X is ${aboutX.x.toFixed(3)}.${tensionGoverned ? " An eccentricity beyond eb uses the tension-controlled expression." : ""}`;
  if (combined < 0.1 * p0 * coefficient) {
    return flexureOnlyLoadFactor({
      input, arrangement, concrete, steel, momentX, momentY, coefficient, coverLine, d1, reason: "below-ten-percent",
    });
  }
  return {
    check: {
      clause: "3.3.2(4)",
      detail,
      pass,
    },
    notes,
  };
}

function flexureOnlyLoadFactor({ input, arrangement, concrete, steel, momentX, momentY, coefficient, coverLine, d1, reason }) {
  const designMoment = (moment) => (moment > 0 ? moment / coefficient : 0);
  const flexureX = momentX > 0 ? designElasticFlexure({
    b: input.b, d: d1, d2: coverLine, moment: designMoment(momentX), pcb: concrete.pcb, pst: steel.pst, psc: steel.psc, compressionCapArea: input.b * input.h,
  }) : null;
  const flexureY = momentY > 0 ? designElasticFlexure({
    b: input.h, d: input.b - coverLine, d2: coverLine, moment: designMoment(momentY), pcb: concrete.pcb, pst: steel.pst, psc: steel.psc, compressionCapArea: input.b * input.h,
  }) : null;
  const faceX = steelOnFace(arrangement.bars, "y");
  const faceY = steelOnFace(arrangement.bars, "x");
  const axisOk = (moment, flexure, face) => {
    if (!(moment > 0)) return true;
    if (!flexure?.ok || flexure.Ast == null) return false;
    return face + 1 >= flexure.Ast && face + 1 >= (flexure.Asc || 0);
  };
  const describe = (name, flexure, face) => {
    const required = flexure?.Ast == null || flexure.ok === false
      ? "more tension steel than this section can provide at the permissible stresses"
      : `${Math.round(flexure.Ast)} mm² of tension steel`;
    const compression = flexure?.Asc > 0 ? ` and ${Math.round(flexure.Asc)} mm² of compression steel in the opposite face` : "";
    return `${name} the face has ${Math.round(face)} mm² against ${required}${compression}`;
  };
  const parts = [];
  if (momentX > 0) parts.push(describe("for Mx", flexureX, faceX));
  if (momentY > 0) parts.push(describe("for My", flexureY, faceY));
  const both = momentX > 0 && momentY > 0;
  const opening = reason === "zero-axial"
    ? (both
      ? "No axial load is acting with the moments, so each axis is designed for flexure only."
      : "No axial load is acting with the moment, so the member is designed for flexure only.")
    : "The biaxial permissible load is below 10% of P0, so the section is judged by flexure only.";
  const note = both
    ? `${opening} The Code does not state how to combine the two flexure moments, so each axis is checked on its own.`
    : opening;
  return {
    check: {
      clause: "3.3.2(4)",
      detail: `${opening} ${parts.join("; ")}. Clause 3.3.2(3) applies the Table 3.9 coefficient ${coefficient.toFixed(3)}, so each moment is divided by that coefficient.`,
      pass: axisOk(momentX, flexureX, faceX) && axisOk(momentY, flexureY, faceY),
    },
    notes: [{ clause: "3.3.2(4)", text: note }],
  };
}

function normaliseColumn(raw) {
  const num = (value, fallback) => {
    if (value == null || value === "") return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  };
  const positive = (value) => {
    if (value == null || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };
  const b = positive(raw.b);
  const h = positive(raw.h);
  const storey = positive(raw.storey);
  const cover = positive(raw.cover);
  const missing = [];
  if (b == null) missing.push("breadth b");
  if (h == null) missing.push("depth h");
  if (storey == null) missing.push("storey height");
  if (cover == null) missing.push("cover");
  if (missing.length) {
    return { error: `Enter a positive ${missing.join(", ")}. Blank or zero geometry is not a section.` };
  }
  const input = {
    b,
    h,
    cover,
    linkDia: num(raw.linkDia, 8),
    hagg: num(raw.hagg, 20),
    concreteGrade: num(raw.concreteGrade, 30),
    steelGrade: num(raw.steelGrade, 460),
    linkGrade: num(raw.linkGrade, 250),
    N: num(raw.N, 0),
    Mx: num(raw.Mx, 0),
    My: num(raw.My, 0),
    storey,
    ends: raw.ends || "fixed-fixed",
    factor: num(raw.factor, null),
    wind: Boolean(raw.wind),
    deformed: raw.deformed !== false,
    lapped: Boolean(raw.lapped),
    withinEighth: Boolean(raw.withinEighth),
    method: raw.method === "load-factor" ? "load-factor" : "elastic",
    provided: raw.provided ?? null,
  };
  if (!Number.isFinite(input.N) || !Number.isFinite(input.Mx) || !Number.isFinite(input.My)) {
    return { error: "Enter the working axial load and the moments as numbers. Zero is a valid load." };
  }
  if (input.provided) {
    input.provided = {
      diameter: num(input.provided.diameter, null),
      count: num(input.provided.count, null),
      linkDiameter: num(input.provided.linkDiameter, null),
      linkSpacing: num(input.provided.linkSpacing, null),
    };
  }
  return input;
}


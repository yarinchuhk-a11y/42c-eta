/**
 * Member checks to the Code of Practice for the Structural Use of Steel 2011
 * (2023 Edition), together with the April 2026 amendments.
 * Clause numbers identify the procedure. Design strengths are the tabulated
 * values, not values divided again by the material factors.
 */

export const E = 205000;
const SQRT3 = Math.sqrt(3);

/** Table 3.2. Rows are [maximum thickness mm, py N/mm²], already design strengths. */
export const TABLE_3_2 = {
  S235: [[16, 235], [40, 225], [63, 215], [80, 215], [100, 215], [150, 205]],
  S275: [[16, 275], [40, 265], [63, 255], [80, 245], [100, 235], [150, 225]],
  S355: [[16, 355], [40, 345], [63, 335], [80, 325], [100, 315], [150, 295]],
  S450: [[16, 450], [40, 430], [63, 410], [80, 390], [100, 380]],
  S460: [[16, 460], [40, 440], [63, 430], [80, 410], [100, 400]],
  S550: [[50, 550], [100, 530], [150, 490]],
  S690: [[50, 690], [100, 650], [150, 630]],
};

/** Equation 9.10 as amended April 2026. Grades not listed have no stated Ke. */
export const KE_NET = { S275: 1.2, S355: 1.1, S460: 1.0, S550: 0.84, S690: 0.80 };

/** Appendix 8.4 Robertson constants. */
export const ROBERTSON = { a0: 1.8, a: 2.0, b: 3.5, c: 5.5, d: 8.0 };

/** Table 8.4a, end-moment ratio β to mLT. */
const MLT_TABLE = [
  [1, 1], [0.9, 0.96], [0.8, 0.92], [0.7, 0.88], [0.6, 0.84], [0.5, 0.8],
  [0.4, 0.76], [0.3, 0.72], [0.2, 0.68], [0.1, 0.64], [0, 0.6],
  [-0.1, 0.56], [-0.2, 0.52], [-0.3, 0.48], [-0.4, 0.46], [-0.5, 0.44],
  [-0.6, 0.44], [-0.7, 0.44], [-0.8, 0.44], [-0.9, 0.44], [-1, 0.44],
];

/** Table 8.9, end-moment ratio β to m. */
const M_TABLE = [
  [1, 1], [0.9, 0.96], [0.8, 0.92], [0.7, 0.88], [0.6, 0.84], [0.5, 0.8],
  [0.4, 0.76], [0.3, 0.72], [0.2, 0.68], [0.1, 0.64], [0, 0.6],
  [-0.1, 0.58], [-0.2, 0.56], [-0.3, 0.54], [-0.4, 0.52], [-0.5, 0.5],
  [-0.6, 0.48], [-0.7, 0.46], [-0.8, 0.44], [-0.9, 0.42], [-1, 0.4],
];

/**
 * Table 8.1. Each entry is [normal, destabilising] times L.
 * Support rows a–d and tip cases 1–4 are the rows and columns of the table.
 */
export const TABLE_8_1 = {
  a: { 1: [3.0, 7.5], 2: [2.7, 7.5], 3: [2.4, 4.5], 4: [2.1, 3.6] },
  b: { 1: [2.0, 5.0], 2: [1.8, 5.0], 3: [1.6, 3.0], 4: [1.4, 2.4] },
  c: { 1: [1.0, 2.5], 2: [0.9, 2.5], 3: [0.8, 1.5], 4: [0.7, 1.2] },
  d: { 1: [0.8, 1.4], 2: [0.7, 1.4], 3: [0.6, 0.6], 4: [0.5, 0.5] },
};

/**
 * Clause 8.3.4.3. Returns LE in the same units as length, or null when the
 * Table 8.1 case is not identified. Never falls back to the span.
 */
export function cantileverEffectiveLength(length, support, tip, destabilizing, tipMoment, intermediate) {
  const factors = TABLE_8_1[support]?.[Number(tip)];
  if (!factors || !(length > 0)) return null;
  const normalSpecial = !destabilizing && ((support === "c" && Number(tip) === 4) || (support === "d" && Number(tip) === 4));
  if (intermediate && normalSpecial) return length;
  let le = factors[destabilizing ? 1 : 0] * length;
  if (tipMoment && !intermediate) le += Math.max(0.3 * le, 0.3 * length);
  return le;
}

/** Table 8.2, D/B to the coefficient of ε². */
const RHS_LTB_LIMITS = [
  [1.25, 770], [1.33, 670], [1.4, 580], [1.44, 550], [1.5, 515], [1.67, 435],
  [1.75, 410], [1.8, 395], [2, 340], [2.5, 275], [3, 225], [4, 170],
];

export function epsilon(py) {
  return Math.sqrt(275 / py);
}

export function designStrength(grade, thickness) {
  const rows = TABLE_3_2[grade];
  if (!rows) return { ok: false, reason: "Grade is not in Table 3.2." };
  if (!(thickness > 0)) return { ok: false, reason: "Thickness is not positive." };
  for (const [limit, py] of rows) {
    if (thickness <= limit) return { ok: true, py, limit, grade };
  }
  const last = rows[rows.length - 1][0];
  return { ok: false, reason: `Thickness exceeds Table 3.2 for ${grade} (${last} mm).` };
}

export function materialFactors(grade) {
  if (grade === "S550" || grade === "S690") return { class: "1H", gammaM1: 1.0, gammaM2: 1.05 };
  return { class: "1", gammaM1: 1.0, gammaM2: 1.1 };
}

export function governingThickness(section) {
  return Math.max(section.tf || 0, section.tw || 0, section.t || 0);
}

function interpolate(table, beta) {
  if (beta >= table[0][0]) return table[0][1];
  const last = table[table.length - 1];
  if (beta <= last[0]) return last[1];
  for (let i = 0; i < table.length - 1; i += 1) {
    const [x0, y0] = table[i];
    const [x1, y1] = table[i + 1];
    if (beta <= x0 && beta >= x1) {
      const span = x0 - x1;
      return y0 + (y1 - y0) * (x0 - beta) / span;
    }
  }
  return last[1];
}

export function equivalentMomentFactor(beta) {
  return interpolate(M_TABLE, beta);
}

export function equivalentUniformFactor(beta) {
  return interpolate(MLT_TABLE, beta);
}

/**
 * Table 8.12 end-moment factor, Cm = 0.6 + 0.4ψ ≥ 0.4.
 * The formula applies only for −1 ≤ ψ ≤ 1. Outside that range the factor is
 * not evaluated. ψ = 0 is an end-moment case, Cm = 0.6, not a uniform load.
 */
export function uniformMomentFactor(psi) {
  if (!(psi >= -1 && psi <= 1)) return null;
  return Math.max(0.4, 0.6 + 0.4 * psi);
}

/**
 * Table 8.11 kyx for a member susceptible to torsional deformations.
 * plastic is the class 1 and class 2 column. The other column is class 3
 * and class 4 effective properties. fcOverPcy is Fc / Pcy.
 * Returns null when CmLT ≤ 0.25 so the denominator is not used.
 */
export function table811Kyx(plastic, lamBarY, cmLT, fcOverPcy) {
  if (!(cmLT > 0.25) || !Number.isFinite(lamBarY) || !Number.isFinite(fcOverPcy)) return null;
  const denom = cmLT - 0.25;
  if (plastic) {
    const reduced = 1 - (0.1 * lamBarY / denom) * fcOverPcy;
    if (lamBarY < 0.4) return Math.min(0.6 + lamBarY, reduced);
    const lower = 1 - (0.1 / denom) * fcOverPcy;
    return Math.max(reduced, lower);
  }
  const reduced = 1 - (0.05 * lamBarY / denom) * fcOverPcy;
  const upper = 1 - (0.05 / denom) * fcOverPcy;
  return Math.min(reduced, upper);
}

function perryParts(py, lambda, eta) {
  if (!(lambda > 0)) return { pc: py, pE: null, phi: null, eta, lambda };
  const pE = (Math.PI ** 2 * E) / lambda ** 2;
  const phi = (py + (eta + 1) * pE) / 2;
  const root = Math.sqrt(Math.max(0, phi * phi - pE * py));
  return { pc: Math.min(py, (pE * py) / (phi + root)), pE, phi, eta, lambda };
}

function perry(py, lambda, eta) {
  return perryParts(py, lambda, eta).pc;
}

/** Appendix 8.4. Curve is a0, a, b, c or d. The numeric result is unchanged. */
export function compressiveStrengthDetail(py, lambda, curve) {
  const alpha = ROBERTSON[curve];
  if (alpha == null) throw new Error(`Unknown strut curve ${curve}`);
  const lambda0 = 0.2 * Math.PI * Math.sqrt(E / py);
  const eta = Math.max(0, alpha * (lambda - lambda0) / 1000);
  return { curve, alpha, lambda0, ...perryParts(py, lambda, eta) };
}

export function compressiveStrength(py, lambda, curve) {
  return compressiveStrengthDetail(py, lambda, curve).pc;
}

/**
 * Appendix 8.1. Rolled sections use A8.5. Welded sections use A8.6 to A8.9.
 * αLT = 7.0 and λL0 = 0.4 π √(E/py).
 */
export function bendingStrengthDetail(py, lambdaLT, { welded = false } = {}) {
  const lambda0 = 0.4 * Math.PI * Math.sqrt(E / py);
  const alpha = 7;
  let eta = 0;
  if (!welded) {
    eta = Math.max(0, alpha * (lambdaLT - lambda0) / 1000);
  } else if (lambdaLT <= lambda0) {
    eta = 0;
  } else if (lambdaLT <= 2 * lambda0) {
    eta = 2 * alpha * (lambdaLT - lambda0) / 1000;
  } else if (lambdaLT <= 3 * lambda0) {
    eta = 2 * alpha * lambda0 / 1000;
  } else {
    eta = alpha * (lambdaLT - lambda0) / 1000;
  }
  const parts = perryParts(py, lambdaLT, eta);
  return { pb: parts.pc, lambdaLT, lambda0, alpha, eta, pE: parts.pE, phi: parts.phi, welded };
}

export function bendingStrength(py, lambdaLT, options) {
  return bendingStrengthDetail(py, lambdaLT, options).pb;
}

function elementClass(ratio, c1, c2, c3) {
  if (!(ratio >= 0) || !Number.isFinite(ratio)) return 4;
  if (c1 != null && ratio <= c1) return 1;
  if (c2 != null && ratio <= c2) return 2;
  if (c3 != null && ratio <= c3) return 3;
  return 4;
}

function worstClass(values) {
  return values.reduce((max, value) => Math.max(max, value), 1);
}

function webGeneralLimits(kind, eps, r1, r2) {
  const floor = kind === "CF" ? 35 * eps : 40 * eps;
  const clamped = Math.min(1, Math.max(-0.999, r1));
  const class3denom = 1 + 2 * r2;
  const class3 = class3denom > 0.02 ? Math.max((kind === "I" ? 120 : kind === "HF" ? 120 : 105) * eps / class3denom, floor) : Number.POSITIVE_INFINITY;
  if (kind === "I") {
    if (clamped > 0) {
      return {
        c1: Math.max(80 * eps / (1 + clamped), floor),
        c2: Math.max(100 * eps / (1 + 1.5 * clamped), floor),
        c3: class3,
      };
    }
    return {
      c1: Math.max(80 * eps / (1 + clamped), floor),
      c2: Math.max(100 * eps / (1 + clamped), floor),
      c3: class3,
    };
  }
  const c1base = kind === "HF" ? 64 : 56;
  const c2base = kind === "HF" ? 80 : 70;
  const c3base = kind === "HF" ? 120 : 105;
  const c3box = class3denom > 0.02 ? Math.max(c3base * eps / class3denom, floor) : Number.POSITIVE_INFINITY;
  return {
    c1: Math.max(c1base * eps / (1 + 0.6 * clamped), floor),
    c2: Math.max(c2base * eps / (1 + clamped), floor),
    c3: c3box,
  };
}

function flangeBendingLimits(eps, kind) {
  if (kind === "HF") return { plain1: 28 * eps, plain2: 32 * eps, plain3: 40 * eps, cap1: 80 * eps, cap2: 62 * eps, capFactor: 0.5 };
  if (kind === "CF") return { plain1: 26 * eps, plain2: 28 * eps, plain3: 35 * eps, cap1: 72 * eps, cap2: 54 * eps, capFactor: 0.5 };
  return null;
}

function boxFlangeClass(ratio, depthRatio, limits) {
  const c1 = Math.min(limits.plain1, limits.cap1 - depthRatio);
  const c2 = Math.min(limits.plain2, limits.cap2 - limits.capFactor * depthRatio);
  return elementClass(ratio, c1, c2, limits.plain3);
}

function ratioClass(ratio, limit3) {
  if (!(limit3 > 0)) return { classNo: 4, pyrFactor: 0 };
  if (ratio <= limit3) return { classNo: 3, pyrFactor: 1 };
  return { classNo: 4, pyrFactor: (limit3 / ratio) ** 2 };
}

/**
 * Section classification, clause 7 and Tables 7.1 and 7.2.
 * axialN is positive in compression, in newtons. Moments select bending limits.
 */
export function classifySection(section, py, axialN, moments, finish = "HF") {
  const eps = epsilon(py);
  const eps2 = eps * eps;
  const mx = moments?.x || 0;
  const my = moments?.y || 0;
  const slender = [];
  const note = [];

  function track(name, ratio, classNo, limit3) {
    if (classNo === 4 && limit3 > 0 && ratio > limit3) {
      slender.push({ name, ratio, limit3, factor: (limit3 / ratio) ** 2 });
    }
    return classNo;
  }

  if (section.shape === "I" || section.shape === "H" || section.shape === "channel") {
    const bOverT = section.bOut / section.tf;
    const dOverT = section.dWeb / section.tw;
    const flangeBend = [9 * eps, 10 * eps, 15 * eps];
    const flangeAxialLimit = 13 * eps;
    const r1 = axialN / (section.dWeb * section.tw * py);
    const r2 = axialN / (section.A * py);
    let webClass = 1;
    if (section.shape === "channel") {
      webClass = elementClass(dOverT, 40 * eps, 40 * eps, 40 * eps);
      track("channel web", dOverT, webClass, 40 * eps);
    } else {
      const limits = webGeneralLimits("I", eps, r1, r2);
      webClass = elementClass(dOverT, limits.c1, limits.c2, limits.c3);
      track("web", dOverT, webClass, limits.c3);
    }
    const flangeX = Math.abs(mx) > 0
      ? elementClass(bOverT, flangeBend[0], flangeBend[1], flangeBend[2])
      : elementClass(bOverT, null, null, flangeAxialLimit);
    track("flange", bOverT, flangeX, Math.abs(mx) > 0 ? flangeBend[2] : flangeAxialLimit);
    const flangeY = Math.abs(my) > 0
      ? elementClass(bOverT, flangeBend[0], flangeBend[1], flangeBend[2])
      : elementClass(bOverT, null, null, flangeAxialLimit);
    const classX = worstClass([flangeX, webClass]);
    const classY = worstClass([flangeY, section.shape === "channel" ? webClass : 1]);
    const classN = worstClass([
      elementClass(bOverT, null, null, flangeAxialLimit),
      webClass,
    ]);
    const webLimits = section.shape === "channel"
      ? { c2: 40 * eps, c3: 40 * eps }
      : webGeneralLimits("I", eps, r1, r2);
    note.push(`b/T = ${bOverT.toFixed(2)}, d/t = ${dOverT.toFixed(2)}, ε = ${eps.toFixed(3)}`);
    return {
      classX, classY, classN, eps, slender, note: note.join(" "),
      axes: {
        x: { beta2w: webLimits.c2, beta3w: webLimits.c3, beta2f: 10 * eps, beta3f: 15 * eps },
        y: { beta2w: webLimits.c2, beta3w: webLimits.c3, beta2f: 10 * eps, beta3f: 15 * eps },
      },
    };
  }

  if (section.shape === "tee") {
    const stem = section.h / section.tw;
    const bOverT = section.bOut / section.tf;
    const stemClass = elementClass(stem, 8 * eps, 9 * eps, 18 * eps);
    track("tee stem", stem, stemClass, 18 * eps);
    const bend = Math.abs(mx) > 0 || Math.abs(my) > 0;
    const flangeClass = bend
      ? elementClass(bOverT, 9 * eps, 10 * eps, 15 * eps)
      : elementClass(bOverT, null, null, 13 * eps);
    track("tee flange", bOverT, flangeClass, bend ? 15 * eps : 13 * eps);
    const classNo = worstClass([stemClass, flangeClass]);
    return { classX: classNo, classY: classNo, classN: classNo, eps, slender, note: `D/t = ${stem.toFixed(2)}, b/T = ${bOverT.toFixed(2)}` };
  }

  if (section.shape === "angle") {
    const t = section.t;
    const long = section.h / t;
    const short = section.b / t;
    const sum = (section.h + section.b) / t;
    const bendClass = (ratio) => elementClass(ratio, 9 * eps, 10 * eps, 15 * eps);
    const legClass = worstClass([bendClass(long), bendClass(short)]);
    track("angle leg", Math.max(long, short), legClass, 15 * eps);
    const axialLegs = elementClass(Math.max(long, short), null, null, 15 * eps);
    const axialSum = elementClass(sum, null, null, 24 * eps);
    track("angle axial leg", Math.max(long, short), axialLegs, 15 * eps);
    track("angle b+d", sum, axialSum, 24 * eps);
    const classN = worstClass([axialLegs, axialSum]);
    const bending = Math.abs(mx) > 0 || Math.abs(my) > 0;
    return {
      classX: bending ? legClass : classN,
      classY: bending ? legClass : classN,
      classN,
      eps,
      slender,
      note: `leg/t = ${long.toFixed(2)} and ${short.toFixed(2)}, (b+d)/t = ${sum.toFixed(2)}`,
    };
  }

  if (section.shape === "box") {
    const t = section.t;
    const kind = finish === "CF" ? "CF" : "HF";
    const deduct = kind === "CF" ? 5 : 3;
    const limits = flangeBendingLimits(eps, kind);
    const axialFlat = kind === "CF" ? 35 * eps : 40 * eps;
    function axis(depth, breadth, moment) {
      const d = depth - deduct * t;
      const b = breadth - deduct * t;
      const dRatio = d / t;
      const bRatio = b / t;
      const r1 = axialN / (2 * d * t * py);
      const r2 = axialN / (section.A * py);
      const webLimits = Math.abs(axialN) > 0 ? webGeneralLimits(kind, eps, r1, r2) : {
        c1: (kind === "HF" ? 64 : 56) * eps,
        c2: (kind === "HF" ? 80 : 70) * eps,
        c3: (kind === "HF" ? 120 : 105) * eps,
      };
      const webClass = elementClass(dRatio, webLimits.c1, webLimits.c2, webLimits.c3);
      track("box web", dRatio, webClass, webLimits.c3);
      const flangeClass = Math.abs(moment) > 0
        ? boxFlangeClass(bRatio, dRatio, limits)
        : elementClass(bRatio, null, null, axialFlat);
      const flangeLimit = Math.abs(moment) > 0 ? limits.plain3 : axialFlat;
      track("box flange", bRatio, flangeClass, flangeLimit);
      return {
        classNo: worstClass([webClass, flangeClass]),
        beta2w: webLimits.c2,
        beta3w: webLimits.c3,
        beta2f: Math.abs(moment) > 0 ? Math.min(limits.plain2, limits.cap2 - limits.capFactor * dRatio) : limits.plain2,
        beta3f: flangeLimit,
      };
    }
    const axisX = axis(section.h, section.b, mx);
    const axisY = axis(section.b, section.h, my);
    const classX = axisX.classNo;
    const classY = axisY.classNo;
    const classN = worstClass([
      elementClass((section.b - deduct * t) / t, null, null, axialFlat),
      elementClass((section.h - deduct * t) / t, null, null, axialFlat),
    ]);
    return {
      classX, classY, classN, eps, slender, axes: { x: axisX, y: axisY },
      note: `${kind} flat widths use B − ${deduct}t and D − ${deduct}t`,
    };
  }

  if (section.shape === "chs") {
    const ratio = section.h / section.t;
    const bend = elementClass(ratio, 40 * eps2, 50 * eps2, 140 * eps2);
    track("CHS", ratio, bend, 140 * eps2);
    const axial = elementClass(ratio, null, null, 80 * eps2);
    track("CHS axial", ratio, axial, 80 * eps2);
    const bending = Math.abs(mx) > 0 || Math.abs(my) > 0;
    return {
      classX: bending ? bend : axial,
      classY: bending ? bend : axial,
      classN: axial,
      eps,
      slender,
      note: `D/t = ${ratio.toFixed(2)}`,
    };
  }

  return { classX: 4, classY: 4, classN: 4, eps, slender, note: "Section shape is not classified." };
}

function reducedStrength(py, slender) {
  if (!slender.length) return py;
  const factor = Math.min(...slender.map((item) => item.factor));
  return py * Math.min(1, Math.max(0, factor));
}

function interpolationFactor(actual, lower, upper) {
  if (!(upper > lower)) return actual <= lower ? 1 : 0;
  const value = (upper / actual - 1) / (upper / lower - 1);
  return Math.min(1, Math.max(0, value));
}

/** Clauses 7.5.2 to 7.5.4. Returns the elastic modulus when the section is not class 3. */
export function effectivePlasticModulus(section, py, axisName, classification, finish = "HF") {
  const eps = classification.eps;
  const plastic = axisName === "y" ? section.Sy : section.Sx;
  const elastic = axisName === "y" ? section.Zy : section.Zx;
  const classNo = axisName === "y" ? classification.classY : classification.classX;
  if (classNo !== 3 || !(plastic > elastic)) return elastic;
  if ((section.shape === "I" || section.shape === "H") && classification.axes) {
    const webRatio = section.dWeb / section.tw;
    const flangeRatio = section.bOut / section.tf;
    const axis = classification.axes[axisName];
    const beta2w = axis.beta2w;
    const beta3w = axis.beta3w;
    const beta2f = axis.beta2f;
    const beta3f = axis.beta3f;
    const web = interpolationFactor(webRatio, beta2w, beta3w);
    const squared = ((beta3w / webRatio) ** 2 - 1) / ((beta3w / beta2w) ** 2 - 1);
    const webFactor = Math.min(1, Math.max(0, squared));
    const flangeFactor = Math.min(1, Math.max(0, interpolationFactor(flangeRatio, beta2f, beta3f)));
    if (axisName === "y") return elastic + (plastic - elastic) * flangeFactor;
    const fromWeb = elastic + (plastic - elastic) * (Number.isFinite(webFactor) ? webFactor : web);
    const fromFlange = elastic + (plastic - elastic) * flangeFactor;
    return Math.min(plastic, fromWeb, Math.max(elastic, fromFlange));
  }
  if (section.shape === "box" && classification.axes) {
    const kind = finish === "CF" ? "CF" : "HF";
    const deduct = kind === "CF" ? 5 : 3;
    const depth = axisName === "y" ? section.b : section.h;
    const breadth = axisName === "y" ? section.h : section.b;
    const webRatio = (depth - deduct * section.t) / section.t;
    const flangeRatio = (breadth - deduct * section.t) / section.t;
    const axis = classification.axes[axisName];
    const beta2w = axis.beta2w;
    const beta3w = axis.beta3w;
    const beta2f = axis.beta2f;
    const beta3f = axis.beta3f;
    const webFactor = Math.min(1, Math.max(0, interpolationFactor(webRatio, beta2w, beta3w)));
    const flangeFactor = Math.min(1, Math.max(0, interpolationFactor(flangeRatio, beta2f, beta3f)));
    const fromWeb = elastic + (plastic - elastic) * webFactor;
    const fromFlange = elastic + (plastic - elastic) * flangeFactor;
    return Math.min(plastic, Math.max(elastic, Math.min(fromWeb, Math.max(elastic, fromFlange))));
  }
  if (section.shape === "chs") {
    const ratio = section.h / section.t;
    const factor = 1.45 * (Math.sqrt(140 / ratio) * eps - 1);
    return Math.min(plastic, Math.max(elastic, elastic + factor * (plastic - elastic)));
  }
  return elastic;
}

export function shearGeometry(section, finish = "HF") {
  if (section.shape === "I" || section.shape === "H" || section.shape === "channel") {
    const major = section.tw * section.h;
    const minor = 0.9 * section.b * section.tf;
    return {
      major, minor,
      svMajor: section.tw * section.h ** 2 / 4,
      svMinor: minor * section.b / 4,
      svKnown: true,
    };
  }
  if (section.shape === "tee") {
    const major = section.tw * Math.max(section.h - section.tf, 0);
    const minor = 0.9 * section.b * section.tf;
    return {
      major, minor,
      svMajor: section.tw * Math.max(section.h - section.tf, 0) ** 2 / 4,
      svMinor: minor * section.b / 4,
      svKnown: true,
    };
  }
  if (section.shape === "box") {
    const deduct = finish === "CF" ? 5 : 3;
    const d = Math.max(section.h - deduct * section.t, 0);
    const b = Math.max(section.b - deduct * section.t, 0);
    return {
      major: 2 * section.t * d,
      minor: 2 * section.t * b,
      svMajor: section.t * d * d / 2,
      svMinor: section.t * b * b / 2,
      svKnown: true,
    };
  }
  if (section.shape === "chs") {
    const area = 0.6 * section.A;
    return { major: area, minor: area, svMajor: null, svMinor: null, svKnown: false };
  }
  const major = 0.9 * section.t * section.h;
  const minor = 0.9 * section.t * section.b;
  return { major, minor, svMajor: null, svMinor: null, svKnown: false };
}

export function shearCapacity(py, area) {
  return py * area / SQRT3;
}

function momentLow(py, plastic, elastic, classNo, seff, pyr) {
  if (classNo <= 2) return Math.min(py * plastic, 1.2 * py * elastic);
  if (classNo === 3) return py * Math.max(elastic, Math.min(plastic, seff));
  return pyr * elastic;
}

function momentHigh(py, plastic, elastic, classNo, seff, shearRatio, sv) {
  const rho = (2 * shearRatio - 1) ** 2;
  if (classNo <= 2) {
    const value = py * (plastic - rho * sv);
    const cap = 1.2 * py * (elastic - rho * sv / 1.5);
    return Math.max(0, Math.min(value, cap));
  }
  if (classNo === 3) {
    const modulus = Math.max(elastic, Math.min(plastic, seff));
    return Math.max(0, py * (modulus - rho * sv / 1.5));
  }
  return null;
}

export function curveFor(section, axis, grade, finish = "HF") {
  if (section.shape === "chs" || section.shape === "box") {
    if (finish === "CF") return { curve: "c", blend: null, note: "Table 8.7 cold-formed hollow section" };
    if (grade === "S460" || grade === "S550" || grade === "S690") {
      return { curve: "a0", blend: null, note: "Table 8.7 hot-finished hollow section, grade S460 or higher" };
    }
    return { curve: "a", blend: null, note: "Table 8.7 hot-finished hollow section below grade S460" };
  }
  if (section.shape === "channel" || section.shape === "angle" || section.shape === "tee") {
    return { curve: "c", blend: null, note: "Table 8.7 rolled angle, channel or T-section" };
  }
  const thick = section.tf > 40;
  const blend = section.tf > 40 && section.tf <= 50;
  if (section.shape === "I") {
    const thin = axis === "x" ? "a" : "b";
    const heavy = axis === "x" ? "b" : "c";
    return { curve: thick ? heavy : thin, blend: blend ? { thin, heavy } : null, note: "Table 8.7 rolled I-section" };
  }
  const thin = axis === "x" ? "b" : "c";
  const heavy = axis === "x" ? "c" : "d";
  return { curve: thick ? heavy : thin, blend: blend ? { thin, heavy } : null, note: "Table 8.7 rolled H-section" };
}

export function compressiveStrengthForSection(section, py, lambda, axis, grade, finish) {
  const choice = curveFor(section, axis, grade, finish);
  if (!choice.blend) {
    const parts = compressiveStrengthDetail(py, lambda, choice.curve);
    return { pc: parts.pc, ...choice, parts };
  }
  const low = compressiveStrengthDetail(py, lambda, choice.blend.thin);
  const high = compressiveStrengthDetail(py, lambda, choice.blend.heavy);
  return {
    pc: 0.5 * (low.pc + high.pc),
    ...choice,
    parts: { blended: true, low, high },
    note: `${choice.note}; flange between 40 mm and 50 mm, pc averaged`,
  };
}

function lateralSlenderness(section, le, py, betaW) {
  const x = section.h / (section.tf || section.t);
  const lambda = le / section.iy;
  const u = 0.9;
  const v = 1 / (1 + 0.05 * (lambda / x) ** 2) ** 0.25;
  const lambdaLT = u * v * lambda * Math.sqrt(Math.max(betaW, 0));
  const lambdaLimit = 0.4 * Math.PI * Math.sqrt(E / py);
  return { lambda, lambdaLT, lambdaLimit, u, v, x };
}

function rhsLimit(depthOverBreadth, eps) {
  const rows = RHS_LTB_LIMITS;
  if (depthOverBreadth <= rows[0][0]) return rows[0][1] * eps * eps;
  const last = rows[rows.length - 1];
  if (depthOverBreadth >= last[0]) return last[1] * eps * eps;
  for (let i = 0; i < rows.length - 1; i += 1) {
    const [x0, y0] = rows[i];
    const [x1, y1] = rows[i + 1];
    if (depthOverBreadth >= x0 && depthOverBreadth <= x1) {
      const y = y0 + (y1 - y0) * (depthOverBreadth - x0) / (x1 - x0);
      return y * eps * eps;
    }
  }
  return last[1] * eps * eps;
}

function na(id, label, clause, detail) {
  return { id, label, clause, status: "na", util: null, detail };
}

function result(id, label, clause, demand, capacity, unit, detail, incompleteDetail) {
  if (capacity == null || !Number.isFinite(capacity)) {
    return { id, label, clause, status: "incomplete", util: null, demand, capacity: null, unit, detail: incompleteDetail || detail };
  }
  if (!(capacity > 0) && demand > 0) {
    return { id, label, clause, status: "fail", util: Infinity, demand, capacity, unit, detail };
  }
  const util = demand <= 0 ? 0 : demand / capacity;
  return {
    id, label, clause, status: util <= 1 ? "pass" : "fail", util, demand, capacity, unit, detail,
  };
}

function overall(checks, hasDemand) {
  if (!hasDemand) return "Incomplete";
  const active = checks.filter((item) => item.status !== "na");
  if (active.some((item) => item.status === "fail")) return "Fail";
  if (active.some((item) => item.status === "incomplete")) return "Incomplete";
  if (!active.length) return "Incomplete";
  return "Pass";
}

function ltbLength(section, length, input) {
  const restraint = input.restraint || "simple";
  const destabilizing = Boolean(input.destabilizing);
  if (restraint === "cantilever") {
    const le = cantileverEffectiveLength(
      length,
      input.cantileverSupport,
      input.cantileverTip,
      destabilizing,
      Boolean(input.tipMoment),
      Boolean(input.cantileverIntermediate),
    );
    if (le == null) {
      return {
        ok: false,
        detail: "Cantilever effective length is taken from Table 8.1. The support and tip conditions are not both given, so LE is not taken as the length.",
      };
    }
    return { ok: true, le, clause: "8.3.4.3" };
  }
  const span = length;
  let le = span;
  let clause = "8.14";
  if (restraint === "fixed") {
    le = 0.8 * span;
    clause = "8.15";
  } else if (restraint === "unrestrained") {
    le = 1.2 * span + 2 * section.h;
    clause = "8.16";
  } else if (restraint === "segment") {
    le = destabilizing ? 1.2 * span : span;
    clause = "8.3.4.2";
    return { ok: true, le, clause };
  }
  if (destabilizing && restraint !== "segment") le *= 1.2;
  return { ok: true, le, clause };
}

/**
 * Design one member. Forces are design values: axial kN positive in compression,
 * moments kNm, shears kN, lengths mm.
 */
export function design(input) {
  const section = input.section;
  const grade = input.grade || "S355";
  const finish = input.finish || "HF";
  const thickness = input.thickness || governingThickness(section);
  const strength = designStrength(grade, thickness);
  const factors = materialFactors(grade);
  const checks = [];
  const trace = {};
  const axial = Number(input.axial) || 0;
  const mx = Math.abs(Number(input.Mx) || 0);
  const my = Math.abs(Number(input.My) || 0);
  const vx = Math.abs(Number(input.Vx) || 0);
  const vy = Math.abs(Number(input.Vy) || 0);
  const axialN = axial * 1000;
  const mxNmm = mx * 1e6;
  const myNmm = my * 1e6;
  const deflectionActive = Boolean(input.deflection && Number(input.deflection.span) > 0 && Number(input.deflection.load) > 0);
  const hasDemand = axial !== 0 || mx > 0 || my > 0 || vx > 0 || vy > 0 || deflectionActive;

  if (!strength.ok) {
    checks.push({
      id: "py", label: "Design strength", clause: "3.1.2", status: "incomplete", util: null,
      detail: strength.reason,
    });
    return { status: "Incomplete", py: null, checks, sectionClass: null, factors, trace };
  }
  const py = strength.py;
  const highStrength = grade === "S550" || grade === "S690";
  const classification = classifySection(section, py, Math.max(axialN, 0) === axialN ? axialN : axialN, { x: mx, y: my }, finish);
  const classForX = axial > 0 && mx === 0 && my === 0 ? classification.classN : classification.classX;
  const classForY = axial > 0 && mx === 0 && my === 0 ? classification.classN : classification.classY;
  const pyr = reducedStrength(py, classification.slender);
  const classReported = worstClass([
    mx > 0 ? classification.classX : 1,
    my > 0 ? classification.classY : 1,
    axial > 0 ? classification.classN : 1,
  ]);
  if (highStrength && classReported === 4) {
    checks.push({
      id: "class4-hs", label: "High strength class 4", clause: "8.2.2.1", status: "fail", util: null,
      detail: "A class 4 slender section is not permitted when high strength steel is used.",
    });
  }
  const classBits = hasDemand
    ? [`Class ${classReported} for the forces entered.`]
    : ["No design axial force, moment, shear or imposed deflection has been entered."];
  if (mx > 0) classBits.push(`Major-axis bending is class ${classification.classX}.`);
  if (my > 0) classBits.push(`Minor-axis bending is class ${classification.classY}.`);
  if (axial > 0) classBits.push(`Axial compression is class ${classification.classN}.`);
  checks.push({
    id: "class",
    label: "Section class",
    clause: "7.2",
    status: hasDemand ? "pass" : "na",
    util: null,
    detail: `${classBits.join(" ")} ${classification.note}`,
  });

  const shear = shearGeometry(section, finish);
  const vcMajor = shearCapacity(py, shear.major);
  const vcMinor = shearCapacity(py, shear.minor);
  const webSlender = (section.shape === "I" || section.shape === "H" || section.shape === "channel" || section.shape === "tee")
    && section.dWeb / (section.tw || section.t) > 70 * classification.eps;
  trace.shear = { major: shear.major, minor: shear.minor, vcMajor, vcMinor, webSlender };
  if (!hasDemand) {
    checks.push(na("shear-x", "Shear parallel to the web", "8.2.1", "No design shear has been entered."));
    checks.push(na("shear-y", "Shear parallel to the flanges", "8.2.1", "No design shear has been entered."));
  } else {
    checks.push(result(
      "shear-x", "Shear parallel to the web", "8.2.1", vx, vcMajor / 1000, "kN",
      `Av = ${shear.major.toFixed(0)} mm², Vc = py Av / √3`,
    ));
    checks.push(result(
      "shear-y", "Shear parallel to the flanges", "8.2.1", vy, vcMinor / 1000, "kN",
      `Av = ${shear.minor.toFixed(0)} mm², Vc = py Av / √3`,
    ));
  }
  if (webSlender && (vx > 0 || mx > 0)) {
    checks.push({
      id: "shear-buckling", label: "Web shear buckling", clause: "8.2.2.2", status: "incomplete", util: null,
      detail: "d/t exceeds 70ε. Moment capacity has to allow for shear buckling in clause 8.4.6, which is outside this release.",
    });
  }

  const seffX = effectivePlasticModulus(section, py, "x", { ...classification, classX: classForX, eps: classification.eps }, finish);
  const seffY = effectivePlasticModulus(section, py, "y", { ...classification, classY: classForY, eps: classification.eps }, finish);
  const pyX = classForX === 4 ? pyr : py;
  const pyY = classForY === 4 ? pyr : py;

  function axisMoment(id, label, demandKnm, classNo, plastic, elastic, seff, shearForce, vc, sv, known) {
    if (!(demandKnm > 0)) return na(id, label, "8.2.2", "No moment about this axis.");
    const ratio = vc > 0 ? (shearForce * 1000) / vc : 0;
    if (ratio > 0.6 && !known) {
      return {
        id, label, clause: "8.2.2.2", status: "incomplete", util: null,
        detail: "High shear applies, and the plastic modulus of this shear area is not defined in clause 8.2.1.",
      };
    }
    if (classNo === 4 && ratio > 0.6) {
      return {
        id, label, clause: "8.10", status: "incomplete", util: null,
        detail: "High-shear class 4 capacity uses Zeff from the effective-width method, which is not calculated in this release.",
      };
    }
    let capacity;
    let how;
    if (ratio > 0.6) {
      capacity = momentHigh(classNo === 4 ? pyr : py, plastic, elastic, classNo, seff, ratio, sv);
      how = "high shear, equation 8.7 to 8.9";
    } else {
      capacity = momentLow(classNo === 4 ? pyr : py, plastic, elastic, classNo, seff, pyr);
      how = classNo <= 2 ? "low shear, Mc = py S ≤ 1.2 py Z" : classNo === 3 ? "low shear, Mc = py Seff" : "low shear, Mc = pyr Z";
    }
    if (webSlender) {
      return {
        id, label, clause: "8.2.2.2", status: "incomplete", util: capacity ? demandKnm / (capacity / 1e6) : null,
        demand: demandKnm, capacity: capacity / 1e6, unit: "kNm",
        detail: `${how}. Not adopted: web shear buckling in clause 8.4.6 is outside this release.`,
      };
    }
    return result(id, label, "8.2.2", demandKnm, capacity / 1e6, "kNm", how);
  }

  const mcx = axisMoment("mcx", "Major-axis moment capacity", mx, classForX, section.Sx, section.Zx, seffX, vx, vcMajor, shear.svMajor, shear.svKnown);
  const mcy = axisMoment("mcy", "Minor-axis moment capacity", my, classForY, section.Sy, section.Zy, seffY, vy, vcMinor, shear.svMinor, shear.svKnown);
  checks.push(mcx, mcy);

  const restraint = input.restraint || "full";
  const lengthX = Number(input.lengthX);
  const lengthY = Number(input.lengthY);
  const kx = Number(input.kx) > 0 ? Number(input.kx) : 1;
  const ky = Number(input.ky) > 0 ? Number(input.ky) : 1;
  const psiX = input.psiX == null ? 1 : Number(input.psiX);
  const psiY = input.psiY == null ? 1 : Number(input.psiY);
  const mlt = restraint === "cantilever" ? 1 : equivalentUniformFactor(psiX);
  const mxFactor = equivalentMomentFactor(psiX);
  const myFactor = equivalentMomentFactor(psiY);

  let mb = null;
  let leLT = null;
  let ltbStatus = "na";
  const needsLtb = mx > 0 && restraint !== "full";
  const openLtb = section.shape === "I" || section.shape === "H" || section.shape === "channel";
  if (!needsLtb) {
    ltbStatus = "not-required";
    checks.push(na("ltb", "Lateral-torsional buckling", "8.3", restraint === "full"
      ? "Full lateral restraint to clause 8.2. Lateral-torsional buckling is not checked."
      : "No major-axis moment."));
  } else if (section.shape !== "angle" && !(lengthX > 0)) {
    ltbStatus = "incomplete";
    checks.push({ id: "ltb", label: "Lateral-torsional buckling", clause: "8.3", status: "incomplete", util: null, detail: "Segment length is required." });
  } else if (section.shape === "chs" || section.shape === "SHS" || (section.shape === "box" && Math.abs(section.h - section.b) < 0.1)) {
    ltbStatus = "not-required";
    checks.push(na("ltb", "Lateral-torsional buckling", "8.3.5.1", "Lateral-torsional buckling need not be checked for this section."));
  } else if (section.shape === "box") {
    const limit = rhsLimit(section.h / section.b, classification.eps);
    const lengthResult = ltbLength(section, lengthX, input);
    if (!lengthResult.ok) {
      ltbStatus = "incomplete";
      checks.push({ id: "ltb", label: "Lateral-torsional buckling", clause: "8.3.4.3", status: "incomplete", util: null, detail: lengthResult.detail });
    } else {
      leLT = lengthResult.le;
      const slenderness = lengthResult.le / section.iy;
      if (slenderness <= limit) {
        ltbStatus = "not-required";
        checks.push(na("ltb", "Lateral-torsional buckling", "8.3.5.1", `LE/ry = ${slenderness.toFixed(1)} does not exceed the Table 8.2 limit ${limit.toFixed(0)}.`));
      } else {
        ltbStatus = "incomplete";
        checks.push({
          id: "ltb", label: "Lateral-torsional buckling", clause: "8.3.5.1", status: "incomplete", util: null,
          detail: `LE/ry exceeds Table 8.2. Clause 8.3.5.3 gives λLT for equal-flange I, H and channel sections, not for this RHS.`,
        });
      }
    }
  } else if (section.shape === "tee" || (section.shape === "angle" && section.h !== section.b)) {
    ltbStatus = "incomplete";
    checks.push({
      id: "ltb", label: "Lateral-torsional buckling", clause: section.shape === "tee" ? "8.3.5.3" : "8.5", status: "incomplete", util: null,
      detail: section.shape === "tee"
        ? "Clause 8.3.5.3 applies to equal-flange I, H and channel sections. Tee buckling resistance is not given by that clause."
        : "Clause 8.5 gives the buckling resistance moment for an equal angle. An unequal angle is referred to specialist literature.",
    });
  } else if (section.shape === "angle") {
    const legRatio = section.h / section.t;
    const lengthV = Number(input.lengthV);
    if (legRatio > 15 * classification.eps) {
      ltbStatus = "incomplete";
      checks.push({
        id: "ltb", label: "Single-angle buckling resistance", clause: "8.5", status: "incomplete", util: null,
        detail: "b/t exceeds 15ε, so equations 8.64 and 8.65 do not apply.",
      });
    } else if (!(lengthV > 0)) {
      ltbStatus = "incomplete";
      checks.push({
        id: "ltb", label: "Single-angle buckling resistance", clause: "8.5", status: "incomplete", util: null,
        detail: "Lv, the distance between restraints against buckling about the v-axis, is required. Lx is not used in its place.",
      });
    } else {
      const lengthResult = ltbLength(section, lengthV, input);
      if (!lengthResult.ok) {
        ltbStatus = "incomplete";
        checks.push({ id: "ltb", label: "Single-angle buckling resistance", clause: "8.3.4.3", status: "incomplete", util: null, detail: lengthResult.detail });
      } else {
        leLT = lengthResult.le;
        const zx = section.Zx;
        let capacity;
        if (input.heel === "tension") {
          const value = py * zx * (1350 * classification.eps - lengthResult.le / section.rv) / (1625 * classification.eps);
          capacity = Math.max(0, Math.min(value, 0.8 * py * zx));
        } else {
          capacity = 0.8 * py * zx;
        }
        mb = capacity;
        ltbStatus = "checked";
        checks.push(result("ltb", "Single-angle buckling resistance", input.heel === "tension" ? "8.65" : "8.64", mx, capacity / 1e6, "kNm",
          input.heel === "tension"
            ? `Heel in tension. LE = ${lengthResult.le.toFixed(0)} mm from Lv under clause ${lengthResult.clause}.`
            : "Heel in compression. Mb = 0.8 py Zx."));
      }
    }
  } else if (openLtb) {
    if (section.shape === "channel" && !input.shearCentre) {
      ltbStatus = "incomplete";
      checks.push({
        id: "ltb", label: "Lateral-torsional buckling", clause: "8.3.5.3", status: "incomplete", util: null,
        detail: "Clause 8.3.5.3 allows the equal-flange method for a channel only when the loads pass through the shear centre and the boundary conditions apply there. That has not been confirmed.",
      });
    } else if (classForX === 4) {
      ltbStatus = "incomplete";
      checks.push({
        id: "ltb", label: "Lateral-torsional buckling", clause: "8.29", status: "incomplete", util: null,
        detail: "For a class 4 section, equation 8.29 sets βw = Zx,eff / Sx. Zeff is not calculated, so λLT is not evaluated and equation 8.24 is not applied with a substitute βw. pb is not taken from the reduced strength pyr.",
      });
    } else {
      const lengthResult = ltbLength(section, lengthX, input);
      if (!lengthResult.ok) {
        ltbStatus = "incomplete";
        checks.push({ id: "ltb", label: "Lateral-torsional buckling", clause: "8.3.4.3", status: "incomplete", util: null, detail: lengthResult.detail });
      } else {
        leLT = lengthResult.le;
        const betaW = classForX <= 2 ? 1 : Math.min(1, seffX / section.Sx);
        const lateral = lateralSlenderness(section, lengthResult.le, py, betaW);
        const pbDetail = bendingStrengthDetail(py, lateral.lambdaLT, { welded: false });
        const pb = pbDetail.pb;
        const modulus = classForX <= 2 ? section.Sx : Math.max(section.Zx, Math.min(section.Sx, seffX));
        const capacity = pb * modulus;
        mb = capacity;
        ltbStatus = "checked";
        const demand = mlt * mx;
        trace.ltb = {
          le: lengthResult.le,
          clause: lengthResult.clause,
          betaW,
          ...lateral,
          pb: pbDetail,
          mb: capacity,
          modulus,
          mlt,
          demand,
        };
        const channelNote = section.shape === "channel" ? " Loads and restraints are confirmed at the shear centre." : "";
        checks.push(result("ltb", "Buckling resistance moment", "8.3.5.2", demand, capacity / 1e6, "kNm",
          `LE = ${lengthResult.le.toFixed(0)} mm from clause ${lengthResult.clause}. λLT = ${lateral.lambdaLT.toFixed(1)} with u = 0.9 and x = D/T. pb = ${pb.toFixed(1)} N/mm² from py = ${py.toFixed(0)}. mLT = ${mlt.toFixed(2)}.${channelNote}`));
        checks.push(result("ltb-section", "Moment not exceeding section capacity", "8.19", mx, mcx.capacity, "kNm",
          "Mx ≤ Mcx in addition to the buckling check."));
      }
    }
  }

  const holes = Math.max(0, Number(input.holes) || 0);
  let tensionCapacity = null;
  if (axial < 0) {
    const connection = input.connection || "axial";
    const eccentric = connection === "bolted" || connection === "welded";
    const canReduce = section.shape === "angle" || section.shape === "channel" || section.shape === "tee";
    let a1 = section.A;
    let a2 = 0;
    if (canReduce) {
      if (section.shape === "angle") a1 = section.t * (input.connectedLeg === "short" ? section.b : section.h);
      else if (section.shape === "channel") a1 = section.tw * section.h;
      else a1 = section.tf * section.b;
      a2 = Math.max(0, section.A - a1);
    }
    const holesLocated = holes === 0 || (input.holesIn === "connected" && eccentric && canReduce && holes <= a1);
    if (holes > 0 && !holesLocated) {
      checks.push({
        id: "tension", label: "Tension capacity", clause: "9.3.4.4", status: "incomplete", util: null,
        detail: "Clause 9.3.4.4 applies Ke to each element, ae = Ke an ≤ ag. A single hole area is not distributed across the member. State that every hole is in the connected leg, channel web or tee flange, or leave the check incomplete.",
      });
    } else if (holes > 0 && KE_NET[grade] == null) {
      checks.push({
        id: "tension", label: "Tension capacity", clause: "9.10", status: "incomplete", util: null,
        detail: `The April 2026 amendment states Ke for S275, S355, S460, S550 and S690. ${grade} is not in that list.`,
      });
    } else {
      let ae = section.A;
      let holeNote = "No holes, Ae = Ag.";
      if (holes > 0) {
        const ke = KE_NET[grade];
        const aeConnected = Math.min(ke * (a1 - holes), a1);
        ae = aeConnected + a2;
        holeNote = `Holes are in the connected element. ae = min(${ke} × an, ag) + outstanding area = ${ae.toFixed(0)} mm².`;
      }
      if (eccentric && canReduce) {
        const factor = connection === "bolted" ? 0.5 : 0.3;
        tensionCapacity = py * Math.max(0, ae - factor * a2);
        trace.tension = { ae, a1, a2, factor, capacity: tensionCapacity, py };
        checks.push(result("tension", "Tension capacity", connection === "bolted" ? "8.67" : "8.68", -axial, tensionCapacity / 1000, "kN",
          `${holeNote} Eccentric ${connection} connection, a2 = ${a2.toFixed(0)} mm².`));
      } else {
        tensionCapacity = py * ae;
        trace.tension = { ae, a1, a2, factor: 0, capacity: tensionCapacity, py };
        checks.push(result("tension", "Tension capacity", "8.66", -axial, tensionCapacity / 1000, "kN", holeNote));
      }
    }
    if (Number.isFinite(lengthX) && lengthX / Math.min(section.ix, section.iy) > 300 && !input.waiveSlenderness) {
      checks.push(result("slender-tension", "Tension slenderness", "6.6.4", lengthX / Math.min(section.ix, section.iy), 300, "",
        "The slenderness should not exceed 300 unless a second-order analysis or other measures in clause 6.6.4 are used."));
    }
  } else {
    checks.push(na("tension", "Tension capacity", "8.6", "The axial force is not tensile."));
  }

  let pcx = null;
  let pcy = null;
  let pcxResistance = null;
  let pcyResistance = null;
  if (axial > 0) {
    const openEccentric = section.shape === "angle" || section.shape === "channel" || section.shape === "tee";
    const designedBy879 = section.shape === "angle" && Boolean(input.trussWeb);
    if (openEccentric && !designedBy879 && mx === 0 && my === 0 && !input.concentric) {
      checks.push({
        id: "compression",
        label: "Compression resistance",
        clause: "8.7.7",
        status: "incomplete",
        util: null,
        detail: "Clause 8.7.7 requires the eccentricity of an angle, channel or tee connection to be considered with clause 8.9, unless the member is designed to clause 8.7.9. No design moment has been entered and the connection has not been confirmed as concentric, so the member is not designed as a concentric strut.",
      });
    } else if (!(lengthX > 0) || !(lengthY > 0)) {
      checks.push({ id: "compression", label: "Compression resistance", clause: "8.7", status: "incomplete", util: null, detail: "Effective lengths are required." });
    } else {
      const pyC = classForX === 4 || classification.classN === 4 ? pyr : py;
      const lambdaX = (kx * lengthX) / section.ix;
      const lambdaY = (ky * lengthY) / section.iy;
      const lengthV = Number(input.lengthV);
      let lambdaV = null;
      if (section.shape === "angle" && input.trussWeb) {
        if (!(lengthV > 0)) {
          checks.push({
            id: "compression", label: "Compression resistance", clause: "8.7.9", status: "incomplete", util: null,
            detail: "Clause 8.7.9 needs Lv, the length between restraints about the v-axis. Lx and Ly are not used in its place.",
          });
        } else {
          lambdaV = lengthV / section.rv;
          const eps = classification.eps;
          const lv = Math.max(lambdaV, 0.35 * 85.8 * eps + 0.7 * lambdaV);
          const lx = Math.max(lambdaX, 0.5 * 85.8 * eps + 0.7 * lambdaX);
          const ly = Math.max(lambdaY, 0.5 * 85.8 * eps + 0.7 * lambdaY);
          const vx = compressiveStrengthForSection(section, pyC, lx, "x", grade, finish);
          const vy = compressiveStrengthForSection(section, pyC, ly, "y", grade, finish);
          const vv = compressiveStrengthForSection(section, pyC, lv, "x", grade, finish);
          pcx = Math.min(vx.pc, vy.pc, vv.pc);
          pcy = pcx;
          let resistance = section.A * pcx;
          if (input.singleBolt) resistance *= 0.8;
          pcxResistance = resistance;
          pcyResistance = resistance;
          checks.push(result("compression", "Compression resistance", "8.7.9", axial, resistance / 1000, "kN",
            `Truss web angle. Lv = ${lengthV.toFixed(0)} mm. λeff,v = ${lv.toFixed(1)}, λeff,x = ${lx.toFixed(1)}, λeff,y = ${ly.toFixed(1)}. Curve c. ${input.singleBolt ? "Single bolt, 80% of the two-bolt resistance." : "Two or more bolts."}`));
        }
      } else if (section.shape === "angle" && lengthV > 0) {
        lambdaV = lengthV / section.rv;
      } else if (section.shape === "angle") {
        checks.push({
          id: "compression-v", label: "Angle v-axis buckling", clause: "8.7.4", status: "incomplete", util: null,
          detail: "Lv is not given, so buckling about the v-axis is not checked. Lx and Ly are not used in its place.",
        });
      }
      if (!input.trussWeb) {
        const cx = compressiveStrengthForSection(section, pyC, lambdaX, "x", grade, finish);
        const cy = compressiveStrengthForSection(section, pyC, lambdaY, "y", grade, finish);
        pcx = cx.pc;
        pcy = cy.pc;
        let pcGov = Math.min(pcx, pcy);
        let lambdaGov = pcx <= pcy ? lambdaX : lambdaY;
        if (lambdaV != null) {
          const cv = compressiveStrengthForSection(section, pyC, lambdaV, "x", grade, finish);
          if (cv.pc < pcGov) {
            pcGov = cv.pc;
            lambdaGov = lambdaV;
          }
        }
        const resistance = (classification.classN === 4 ? section.A : section.A) * pcGov;
        pcxResistance = section.A * pcx;
        pcyResistance = section.A * pcy;
        trace.compression = { lambdaX, lambdaY, lambdaV, pyC, x: cx, y: cy, pcGov, resistance, area: section.A };
        checks.push(result("compression", "Compression resistance", "8.7.5", axial, resistance / 1000, "kN",
          `λx = ${lambdaX.toFixed(1)}, pcx = ${pcx.toFixed(1)} (${cx.note}). λy = ${lambdaY.toFixed(1)}, pcy = ${pcy.toFixed(1)} (${cy.note}). py used = ${pyC.toFixed(1)} N/mm².`));
        const slenderLimit = 200;
        if (lambdaGov > slenderLimit && !input.waiveSlenderness) {
          checks.push(result("slender-compression", "Compression slenderness", "6.6.4", lambdaGov, slenderLimit, "",
            "The slenderness should not exceed 200 unless a second-order analysis or other measures in clause 6.6.4 are used."));
        }
      }
    }
  } else {
    checks.push(na("compression", "Compression resistance", "8.7", "The axial force is not compressive."));
  }

  const mcxCap = mcx.capacity == null ? null : mcx.capacity * 1e6;
  const mcyCap = mcy.capacity == null ? null : mcy.capacity * 1e6;
  if (axial < 0 && tensionCapacity && mcx.status !== "incomplete" && mcy.status !== "incomplete") {
    const util = (-axialN) / tensionCapacity + (mcxCap ? mxNmm / mcxCap : 0) + (mcyCap ? myNmm / mcyCap : 0);
    trace.tensionCombine = { ft: -axialN, pt: tensionCapacity, mxNmm, mcxCap, myNmm, mcyCap, util };
    checks.push({
      id: "combine-tension", label: "Tension with moments", clause: "8.77",
      status: util <= 1 ? "pass" : "fail", util, demand: util, capacity: 1, unit: "",
      detail: "Ft/Pt + Mx/Mcx + My/Mcy.",
    });
  }

  if (axial > 0 && pcxResistance && mcx.status !== "incomplete" && mcy.status !== "incomplete") {
    const pyAxial = classification.classN === 4 ? pyr : py;
    const area = section.A;
    const cross = axialN / (area * pyAxial) + (mcxCap ? mxNmm / mcxCap : 0) + (mcyCap ? myNmm / mcyCap : 0);
    trace.crossSection = { axialN, area, pyAxial, mxNmm, mcxCap, myNmm, mcyCap, cross };
    checks.push({
      id: "combine-section", label: "Cross-section under compression and moments", clause: "8.78",
      status: cross <= 1 ? "pass" : "fail", util: cross, demand: cross, capacity: 1, unit: "",
      detail: classification.classN === 4
        ? "Class 4 uses pyr in place of py, clause 7.7. Effective area from clause 7.6 is not calculated."
        : "Fc/(Ag py) + Mx/Mcx + My/Mcy.",
    });

    const table10 = section.shape === "I" || section.shape === "H" || section.shape === "box";
    if (table10 && !input.swayMissing) {
      const plastic = (mx > 0 ? classForX : 1) <= 2
        && (my > 0 ? classForY : 1) <= 2
        && (!(axial > 0 && mx === 0 && my === 0) || classification.classN <= 2);
      const lamBarX = (kx * lengthX / section.ix) / (Math.PI * Math.sqrt(E / (classification.classN === 4 ? pyr : py)));
      const lamBarY = (ky * lengthY / section.iy) / (Math.PI * Math.sqrt(E / (classification.classN === 4 ? pyr : py)));
      const cmx = input.sway ? 0.9 : uniformMomentFactor(psiX);
      const cmy = input.sway ? 0.9 : uniformMomentFactor(psiY);
      if (cmx == null || cmy == null) {
        checks.push({
          id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.3", status: "incomplete", util: null,
          detail: "Table 8.12 gives Cm = 0.6 + 0.4ψ, and not less than 0.4, only for an end-moment ratio ψ from -1 to 1. The entered ψ is outside that range, so the interaction is not evaluated.",
        });
      } else {
        const rx = axialN / pcxResistance;
        const ry = axialN / pcyResistance;
        let kxx;
        let kyy;
        if (plastic) {
          kxx = Math.min(cmx * (1 + (lamBarX - 0.2) * rx), cmx * (1 + 0.8 * rx));
          if (section.shape === "box") {
            kyy = Math.min(cmy * (1 + (lamBarY - 0.2) * ry), cmy * (1 + 0.8 * ry));
          } else {
            kyy = Math.min(cmy * (1 + (2 * lamBarY - 0.6) * ry), cmy * (1 + 1.4 * ry));
          }
        } else {
          kxx = Math.min(cmx * (1 + 0.6 * lamBarX * rx), cmx * (1 + 0.6 * rx));
          kyy = Math.min(cmy * (1 + 0.6 * lamBarY * ry), cmy * (1 + 0.6 * ry));
        }
        const kxy = plastic ? 0.6 * kyy : kyy;
        // The printed kxx and kxy rows of Table 8.11 reuse old y/z names. Those factors stay on the Table 8.10 expressions. Only kyx changes.
        const susceptible = (section.shape === "I" || section.shape === "H") && ltbStatus === "checked";
        const cmLT = mlt;
        const kyx = susceptible
          ? table811Kyx(plastic, lamBarY, cmLT, ry)
          : (my === 0 ? 0 : (plastic ? 0.6 * kxx : 0.8 * kxx));
        const mbUse = mx > 0 ? (ltbStatus === "checked" ? mb : ltbStatus === "not-required" ? mcxCap : null) : 1;
        const mcyUse = my > 0 ? mcyCap : 1;
        if (susceptible && kyx == null) {
          checks.push({
            id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.3", status: "incomplete", util: null,
            detail: "Table 8.11 kyx is not evaluated because CmLT is not greater than 0.25. The expression is not divided by zero or a negative term.",
          });
        } else if (mx > 0 && ltbStatus === "incomplete") {
          checks.push({ id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.3", status: "incomplete", util: null, detail: "Mb from clause 8.3 is incomplete, so equation 8.9.3 is not evaluated. Mcx is not used in place of Mb." });
        } else if ((mx > 0 && !mbUse) || (my > 0 && !mcyUse)) {
          checks.push({ id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.3", status: "incomplete", util: null, detail: "Moment capacity is incomplete, so the interaction is not evaluated." });
        } else {
          const one = axialN / pcxResistance + kxx * mxNmm / mbUse + kxy * myNmm / mcyUse;
          const two = axialN / pcyResistance + kyx * mxNmm / mbUse + kyy * myNmm / mcyUse;
          const util = Math.max(one, two);
          trace.buckling = {
            clause: "8.9.3", one, two, util, kxx, kyy, kxy, kyx, cmx, cmy, cmLT, rx, ry,
            lamBarX, lamBarY, plastic, mbUse, mcyUse, axialN, pcxResistance, pcyResistance, mxNmm, myNmm,
          };
          const factorText = susceptible
            ? `Table 8.11, ${plastic ? "plastic" : "elastic"} factors. kyx is for a member susceptible to torsional deformations. kxx = ${kxx.toFixed(3)}, kxy = ${kxy.toFixed(3)}, kyy = ${kyy.toFixed(3)}, kyx = ${kyx.toFixed(3)}. CmLT = ${cmLT.toFixed(2)}. Cmx = ${cmx.toFixed(2)}.`
            : `Table 8.10, ${plastic ? "plastic" : "elastic"} factors. kxx = ${kxx.toFixed(3)}, kyy = ${kyy.toFixed(3)}, kxy = ${kxy.toFixed(3)}, kyx = ${kyx.toFixed(3)}. Cmx = ${cmx.toFixed(2)}.`;
          checks.push({
            id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.3",
            status: util <= 1 ? "pass" : "fail", util, demand: util, capacity: 1, unit: "",
            detail: factorText,
          });
        }
      }
    } else if (lengthX > 0 && lengthY > 0) {
      if (input.sway) {
        checks.push({
          id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.2", status: "incomplete", util: null,
          detail: "A sway member checked by clause 8.9.2 uses equation 8.79, with moments amplified by equation 8.82. This release does not collect λcr or the storey P-Δ terms, so equations 8.79 and 8.82 are not evaluated. Equation 8.83 applies only to a non-sway frame and is not used.",
        });
      } else {
        const elasticX = (classification.classN === 4 ? pyr : py) * section.Zx;
        const elasticY = (classification.classN === 4 ? pyr : py) * section.Zy;
        const pcMin = Math.min(pcxResistance, pcyResistance);
        const ncrX = (Math.PI ** 2) * E * section.Ix / (kx * lengthX) ** 2;
        const ncrY = (Math.PI ** 2) * E * section.Iy / (ky * lengthY) ** 2;
        if (axialN >= ncrX || axialN >= ncrY) {
          checks.push({ id: "combine-buckling", label: "Member buckling interaction", clause: "8.83", status: "fail", util: Infinity, detail: "The axial force reaches the Euler load used in the non-sway amplification." });
        } else {
          const ampX = 1 / (1 - axialN / ncrX);
          const ampY = 1 / (1 - axialN / ncrY);
          const mxUse = mxNmm * ampX;
          const myUse = myNmm * ampY;
          if (mx > 0 && ltbStatus === "incomplete") {
            checks.push({ id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.2", status: "incomplete", util: null, detail: "Mb from clause 8.3 is incomplete, so equations 8.80 and 8.81 are not evaluated. Mcx is not used in place of Mb." });
          } else {
            const first = axialN / pcMin + mxFactor * mxUse / elasticX + myFactor * myUse / elasticY;
            let second = 0;
            if (ltbStatus === "checked" && mb) {
              second = axialN / pcMin + mlt * mxUse / mb + myFactor * myUse / elasticY;
            }
            const util = Math.max(first, second);
            trace.buckling = {
              clause: "8.9.2", first, second, util, ampX, ampY, mxUse, myUse, pcMin,
              elasticX, elasticY, mxFactor, myFactor, mlt, axialN, mb,
            };
            checks.push({
              id: "combine-buckling", label: "Member buckling interaction", clause: "8.9.2",
              status: util <= 1 ? "pass" : "fail", util, demand: util, capacity: 1, unit: "",
              detail: `Non-sway equations 8.80 and 8.81. Moments amplified by clause 8.83 (${ampX.toFixed(3)} and ${ampY.toFixed(3)}). Mcx and Mcy in this check are the elastic values py Z.`,
            });
          }
        }
      }
    }
  }

  if (input.deflection && Number(input.deflection.span) > 0 && Number(input.deflection.load) > 0) {
    const span = Number(input.deflection.span);
    const load = Number(input.deflection.load);
    const pattern = input.deflection.pattern || "udl";
    const support = input.deflection.support || "simple";
    const brittle = input.deflection.finish === "brittle";
    const inertia = section.Ix;
    let delta;
    if (support === "cantilever" && pattern === "point") delta = (load * 1000) * span ** 3 / (3 * E * inertia);
    else if (support === "cantilever") delta = (load) * span ** 4 / (8 * E * inertia);
    else if (pattern === "point") delta = (load * 1000) * span ** 3 / (48 * E * inertia);
    else delta = 5 * load * span ** 4 / (384 * E * inertia);
    const limit = support === "cantilever" ? span / 180 : brittle ? span / 360 : span / 200;
    const clause = support === "cantilever" ? "5.1 cantilever" : brittle ? "5.1 brittle finish" : "5.1 other beams";
    checks.push(result("deflection", "Imposed-load deflection", "5.2", delta, limit, "mm",
      `${support === "cantilever" ? "Cantilever" : "Simply supported"} ${pattern === "point" ? "point load" : "uniform load"}, E = 205000 N/mm². Limit ${support === "cantilever" ? "length/180" : brittle ? "span/360" : "span/200"}.`));
    void clause;
  }

  const live = checks.filter((item) => item.status === "pass" || item.status === "fail");
  const utilization = live.reduce((max, item) => Math.max(max, item.util || 0), 0);
  return {
    status: overall(checks, hasDemand),
    py,
    pyr,
    factors,
    thickness,
    classification,
    classReported,
    utilization,
    checks,
    leLT,
    trace,
  };
}

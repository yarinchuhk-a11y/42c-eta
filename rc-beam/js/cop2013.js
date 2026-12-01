/**
 * Rectangular reinforced-concrete beam, flexure and shear.
 * Code of Practice for Structural Use of Concrete 2013 (2020 Edition),
 * Buildings Department, HKSARG, incorporating the February 2022, June 2023
 * and April 2024 amendments. Clause numbers below are citations only.
 */

import {
  crackedSection,
  designCrackWidth,
  estimatedServiceStress,
  linkCentreDimensions,
  serviceStressFromMoment,
  spanDepthCheck,
  suggestTorsionBars,
  torsionLinkDemand,
  torsionLongitudinalArea,
  torsionStressLimits,
  torsionalShearStress,
} from "./torsion-sls.js";

export const BAR_DIAMETERS = [10, 12, 16, 20, 25, 32, 40];

export const STEEL_FACTOR = 0.87;
export const ES = 200000;
export const SHEAR_GAMMA_M = 1.25;

const COVER_TABLE = {
  1: [
    { grade: 25, cover: 35 },
    { grade: 30, cover: 30 },
    { grade: 35, cover: 30 },
    { grade: 40, cover: 30 },
    { grade: 45, cover: 25 },
    { grade: 50, cover: 25 },
    { grade: 55, cover: 25 },
  ],
  2: [
    { grade: 30, cover: 40 },
    { grade: 35, cover: 35 },
    { grade: 40, cover: 35 },
    { grade: 45, cover: 30 },
    { grade: 50, cover: 30 },
    { grade: 55, cover: 30 },
  ],
  3: [
    { grade: 40, cover: 50 },
    { grade: 45, cover: 45 },
    { grade: 50, cover: 45 },
    { grade: 55, cover: 45 },
  ],
  4: [
    { grade: 50, cover: 55 },
    { grade: 55, cover: 50 },
  ],
};

export function barArea(diameter) {
  return (Math.PI * diameter * diameter) / 4;
}

export function epsilonCu(fcu) {
  if (fcu <= 60) return 0.0035;
  return 0.0035 - 0.00006 * Math.sqrt(fcu - 60);
}

export function neutralAxisDivisor(fcu) {
  if (fcu <= 45) return 0.45;
  if (fcu <= 70) return 0.4;
  return 0.36;
}

function designStress(fy) {
  return STEEL_FACTOR * fy;
}

export function resolveRedistribution(fcu, betaB) {
  if (!(fcu > 0) || fcu > 100) {
    return { ok: false, code: "fcu-range" };
  }
  const entered = betaB !== null && betaB !== undefined && betaB !== "";
  let spacingBeta = 1;
  let exceeds = false;
  let beta = null;
  if (entered) {
    beta = Number(betaB);
    if (!(beta > 0) || beta > 1) return { ok: false, code: "beta-range", betaB: beta };
    spacingBeta = beta;
    exceeds = beta < 0.9 - 1e-12;
    if (beta < 0.7 - 1e-12) {
      return { ok: false, code: "beta-30", betaB: beta, spacingBeta, exceeds: true };
    }
  }
  if (exceeds && fcu > 70) {
    return { ok: false, code: "beta-high-fcu", betaB: beta, spacingBeta, exceeds };
  }

  let kPrime;
  let xLimitRatio;
  let clause;
  if (!exceeds) {
    if (fcu <= 45) {
      kPrime = 0.156;
      xLimitRatio = 0.5;
      clause = "6.8 / 6.1";
    } else if (fcu <= 70) {
      kPrime = 0.12;
      xLimitRatio = 0.4;
      clause = "6.8 / 6.2";
    } else {
      kPrime = 0.094;
      xLimitRatio = 0.33;
      clause = "6.8 / 6.3";
    }
  } else {
    if (fcu <= 45) {
      const xi = beta - 0.4;
      if (xi <= 0) return { ok: false, code: "beta-xi", betaB: beta };
      kPrime = 0.402 * xi - 0.18 * xi * xi;
      xLimitRatio = xi;
      clause = "6.9 / 6.4";
    } else {
      const xi = beta - 0.5;
      if (xi <= 0) return { ok: false, code: "beta-xi", betaB: beta };
      kPrime = 0.357 * xi - 0.143 * xi * xi;
      xLimitRatio = xi;
      clause = "6.9 / 6.5";
    }
  }

  return {
    ok: true,
    kPrime,
    xLimitRatio,
    sDivisor: neutralAxisDivisor(fcu),
    spacingBeta,
    exceeds,
    entered,
    betaB: entered ? beta : null,
    clause,
  };
}

function leverArm(d, k) {
  const inside = 0.25 - k / 0.9;
  if (inside < 0) return { ok: false };
  let z = d * (0.5 + Math.sqrt(inside));
  const capped = z > 0.95 * d;
  if (capped) z = 0.95 * d;
  return { ok: true, z, capped };
}

/**
 * Flexural steel for a rectangular section. M is in kNm, lengths in mm,
 * stresses in N/mm². betaB null means redistribution not exceeding 10%.
 */
export function flexureSection({ b, d, dPrime = 0, M, fcu, fy, betaB = null }) {
  const redist = resolveRedistribution(fcu, betaB);
  if (!redist.ok && redist.code !== "beta-30") {
    return { ok: false, code: redist.code, redistribution: redist };
  }
  if (!(b > 0) || !(d > 0) || !(fy > 0) || !(M >= 0)) {
    return { ok: false, code: "input", redistribution: redist };
  }
  const moment = M * 1e6;
  const K = moment / (b * d * d * fcu);
  const { kPrime, xLimitRatio, sDivisor } = redist.ok
    ? redist
    : redistributionForDisplay(fcu, redist.betaB);
  if (kPrime == null) return { ok: false, code: redist.code, redistribution: redist, K };

  const fyd = designStress(fy);
  const xLimit = xLimitRatio * d;
  const singly = K <= kPrime + 1e-9;

  if (singly) {
    const arm = leverArm(d, K);
    if (!arm.ok) return { ok: false, code: "k-domain", K, kPrime, redistribution: redist };
    const x = (d - arm.z) / sDivisor;
    const As = moment <= 0 || arm.z <= 0 ? 0 : moment / (fyd * arm.z);
    return {
      ok: redist.ok && x <= xLimit + 0.05,
      code: redist.ok ? (x <= xLimit + 0.05 ? "single" : "x-limit") : redist.code,
      mode: "single",
      K,
      kPrime,
      z: arm.z,
      zCapped: arm.capped,
      x,
      xLimit,
      xLimitRatio,
      sDivisor,
      As,
      AsPrime: 0,
      fsPrime: 0,
      compressionYields: null,
      yieldLimit: null,
      epsilonCu: epsilonCu(fcu),
      epsilonSPrime: null,
      redistribution: redist,
      fyd,
    };
  }

  const arm = leverArm(d, kPrime);
  if (!arm.ok) return { ok: false, code: "k-domain", K, kPrime, redistribution: redist };
  const x = (d - arm.z) / sDivisor;
  const ecu = epsilonCu(fcu);
  const epsY = fyd / ES;
  const yieldLimit = 1 - epsY / ecu;

  if (!(dPrime > 0) || dPrime >= x) {
    return {
      ok: false,
      code: "d-prime",
      mode: "double",
      K,
      kPrime,
      z: arm.z,
      zCapped: arm.capped,
      x,
      xLimit,
      xLimitRatio,
      sDivisor,
      As: null,
      AsPrime: null,
      yieldLimit,
      epsilonCu: ecu,
      redistribution: redist,
      fyd,
    };
  }

  const epsilonSPrime = (ecu * (x - dPrime)) / x;
  const elastic = ES * epsilonSPrime;
  const compressionYields = dPrime / x <= yieldLimit + 1e-9;
  const fsPrime = compressionYields ? fyd : Math.min(fyd, elastic);
  const forcePrime = ((K - kPrime) * fcu * b * d * d) / (d - dPrime);
  const AsPrime = forcePrime / fsPrime;
  const As = (kPrime * fcu * b * d * d) / (fyd * arm.z) + forcePrime / fyd;

  return {
    ok: redist.ok && x <= xLimit + 0.05 && fsPrime > 0,
    code: redist.ok ? "double" : redist.code,
    mode: "double",
    K,
    kPrime,
    z: arm.z,
    zCapped: arm.capped,
    x,
    xLimit,
    xLimitRatio,
    sDivisor,
    As,
    AsPrime,
    fsPrime,
    forcePrime,
    compressionYields,
    yieldLimit,
    epsilonCu: ecu,
    epsilonSPrime,
    epsilonY: epsY,
    redistribution: redist,
    fyd,
  };
}

function redistributionForDisplay(fcu, beta) {
  if (!(beta > 0)) return { kPrime: null };
  if (fcu <= 45) {
    const xi = beta - 0.4;
    if (xi <= 0) return { kPrime: null };
    return {
      kPrime: 0.402 * xi - 0.18 * xi * xi,
      xLimitRatio: xi,
      sDivisor: 0.45,
    };
  }
  if (fcu <= 70) {
    const xi = beta - 0.5;
    if (xi <= 0) return { kPrime: null };
    return {
      kPrime: 0.357 * xi - 0.143 * xi * xi,
      xLimitRatio: xi,
      sDivisor: 0.4,
    };
  }
  return { kPrime: null };
}

export function alphaMin(fcu, fy) {
  const value = (40 * Math.pow(fcu, 2 / 3)) / fy;
  return Math.max(1, value);
}

export function longitudinalLimits(b, h, fcu, fy) {
  const ac = b * h;
  if (fy !== 250 && fy !== 500) {
    return {
      applicable: false,
      grossArea: ac,
      AsMax: 0.04 * ac,
      AsPrimeMax: 0.04 * ac,
      AsPrimeMin: 0.002 * ac,
    };
  }
  const alpha = alphaMin(fcu, fy);
  const ratio = fy === 250 ? 0.0024 : 0.0013;
  return {
    applicable: true,
    alpha,
    ratio,
    grossArea: ac,
    AsMin: ratio * alpha * ac,
    AsMax: 0.04 * ac,
    AsPrimeMax: 0.04 * ac,
    AsPrimeMin: 0.002 * ac,
  };
}

export function concreteShearStress(fcu, As, bv, d, withMinLinks = true) {
  let ratio = (100 * As) / (bv * d);
  const ratioRaw = ratio;
  if (ratio > 3) ratio = 3;
  if (ratio < 0.15) ratio = 0.15;
  let size = Math.pow(400 / d, 0.25);
  const sizeRaw = size;
  if (withMinLinks) size = Math.max(size, 1);
  else size = Math.max(size, 0.67);
  let vc = (0.79 * Math.pow(ratio, 1 / 3) * size) / SHEAR_GAMMA_M;
  let fcuFactor = 1;
  let fcuUsed = fcu;
  if (fcu > 25) {
    fcuUsed = Math.min(fcu, 80);
    fcuFactor = Math.pow(fcuUsed / 25, 1 / 3);
    vc *= fcuFactor;
  }
  return { vc, ratio: ratioRaw, ratioUsed: ratio, sizeRaw, size, fcuFactor, fcuUsed };
}

export function minimumShearStress(fcu) {
  if (fcu <= 40) return { vr: 0.4, fcuUsed: fcu, capped: false };
  const fcuUsed = Math.min(fcu, 80);
  return { vr: 0.4 * Math.pow(fcuUsed / 40, 2 / 3), fcuUsed, capped: fcu > 80 };
}

export function shearSection({ b, d, V, fcu, fyv, As, withMinLinks = true }) {
  if (!(b > 0) || !(d > 0) || !(fyv > 0) || !(V >= 0) || !(fcu > 0)) {
    return { ok: false, code: "input" };
  }
  const v = (V * 1e3) / (b * d);
  const vmax = Math.min(0.8 * Math.sqrt(fcu), 7);
  const concrete = concreteShearStress(fcu, Math.max(As, 0), b, d, withMinLinks);
  const min = minimumShearStress(fcu);
  const vc = concrete.vc;
  const vr = min.vr;
  const excess = v - vc;
  const governing = Math.max(excess, vr);
  const asvPerS = (b * governing) / (designStress(fyv));
  const asvPerSMin = (b * vr) / (designStress(fyv));
  let region = "minimum";
  if (v < 0.5 * vc) region = "below-half";
  else if (v > vc + vr) region = "design";
  const within = v <= vmax + 1e-9;
  return {
    ok: within,
    code: within ? region : "v-max",
    v,
    vc,
    vr,
    vmax,
    asvPerS,
    asvPerSMin,
    region,
    concrete,
    fcuForVr: min.fcuUsed,
    fyvd: designStress(fyv),
  };
}

export function durabilityCover(exposure, fcu) {
  if (exposure === 0 || exposure === null || exposure === undefined || exposure === "") {
    return { checked: false };
  }
  const exp = Number(exposure);
  if (exp === 5) return { checked: true, special: true, clause: "Table 4.2" };
  const rows = COVER_TABLE[exp];
  if (!rows) return { checked: false };
  const eligible = rows.filter((row) => fcu + 1e-9 >= row.grade);
  if (eligible.length === 0) {
    return {
      checked: true,
      sufficientGrade: false,
      minGrade: rows[0].grade,
      clause: "Table 4.2",
    };
  }
  const chosen = eligible[eligible.length - 1];
  return {
    checked: true,
    sufficientGrade: true,
    required: chosen.cover,
    gradeUsed: chosen.grade,
    clause: "Table 4.2",
  };
}

export function crackSpacingLimit(fy, spacingBeta) {
  return Math.min((70000 * spacingBeta) / fy, 300);
}

function clearGap(phi, hagg) {
  return Math.max(phi, hagg + 5, 20);
}

function layoutClear(b, cover, linkDia, phi, count, hagg, sMax) {
  const gapMin = clearGap(phi, hagg);
  const bClear = b - 2 * cover - 2 * linkDia;
  if (!(bClear > 0)) return null;
  if (count * phi + (count - 1) * gapMin > bClear + 1e-6) return null;
  if (count === 1) {
    const face = (b - phi) / 2;
    if (Number.isFinite(sMax) && face > sMax / 2 + 1e-6) return null;
    return { clear: null, gapMin, bClear, face };
  }
  const clear = (bClear - count * phi) / (count - 1);
  if (Number.isFinite(sMax) && clear > sMax + 1e-6) return null;
  const face = cover + linkDia;
  if (Number.isFinite(sMax) && face > sMax / 2 + 1e-6) return null;
  return { clear, gapMin, bClear, face };
}

function spanBetweenCentres(b, cover, linkDia, diameter) {
  return b - 2 * (cover + linkDia + diameter / 2);
}

/** Centre-to-centre spacing across the breadth, for a bar count already accepted by layoutClear. */
export function countForCentreSpacing({ b, cover, linkDia, diameter, spacing }) {
  if (!(diameter > 0) || !(spacing > 0)) return null;
  const span = spanBetweenCentres(b, cover, linkDia, diameter);
  if (!(span > 0)) return null;
  if (spacing > span + 1e-6) return 1;
  return Math.min(Math.floor(span / spacing + 1e-6) + 1, 20);
}

/** Value to show in the spacing field so countForCentreSpacing returns the same count. */
export function spacingFieldFromCount({ b, cover, linkDia, diameter, count }) {
  if (!(diameter > 0) || !(count >= 1)) return null;
  const span = spanBetweenCentres(b, cover, linkDia, diameter);
  if (!(span > 0)) return null;
  if (count <= 1) return Math.ceil((span + 0.05) * 10) / 10;
  const exact = span / (count - 1);
  let value = Math.floor(exact * 10 + 1e-9) / 10;
  if (!(value > 0)) return exact;
  let guard = 0;
  while (guard < 6 && countForCentreSpacing({ b, cover, linkDia, diameter, spacing: value }) !== count) {
    value = Math.round((value - 0.1) * 10) / 10;
    guard += 1;
    if (!(value > 0)) return exact;
  }
  return value;
}

function describeLayout(b, cover, linkDia, phi, count, hagg, sMax) {
  const gapMin = clearGap(phi, hagg);
  const bClear = b - 2 * cover - 2 * linkDia;
  const fit = layoutClear(b, cover, linkDia, phi, count, hagg, sMax);
  if (fit) return { ok: true, clear: fit.clear, gapMin, detail: "" };
  if (!(bClear > 0) || !(count >= 1)) {
    return { ok: false, clear: null, gapMin, detail: "There is no clear breadth left for the longitudinal bars." };
  }
  if (!(count > 1)) {
    return {
      ok: false,
      clear: null,
      gapMin,
      detail: `A single bar is further than half the maximum spacing (${fmt(sMax, 0)} mm) from the side face.`,
    };
  }
  const clear = (bClear - count * phi) / (count - 1);
  if (clear + 1e-6 < gapMin) {
    return {
      ok: false,
      clear,
      gapMin,
      detail: clear < 0
        ? `The bars do not fit within the clear breadth of ${fmt(bClear, 0)} mm.`
        : `Horizontal clear distance ${fmt(clear, 1)} mm is less than the minimum ${fmt(gapMin, 0)} mm.`,
    };
  }
  if (Number.isFinite(sMax) && clear > sMax + 1e-6) {
    return {
      ok: false,
      clear,
      gapMin,
      detail: `Horizontal clear distance ${fmt(clear, 1)} mm exceeds the maximum ${fmt(sMax, 0)} mm.`,
    };
  }
  return {
    ok: false,
    clear,
    gapMin,
    detail: `The side cover to the first bar exceeds half the maximum spacing (${fmt(sMax, 0)} mm).`,
  };
}

function centroidFromFace(cover, linkDia, phi, layers, hagg) {
  const gap = clearGap(phi, hagg);
  const y0 = cover + linkDia + phi / 2;
  let sum = 0;
  for (let i = 0; i < layers; i += 1) sum += y0 + i * (phi + gap);
  return { y: sum / layers, gap, inner: cover + linkDia + layers * phi + (layers - 1) * gap };
}

function candidateScore(candidate, passIndex) {
  return [
    passIndex,
    candidate.layers,
    candidate.countPerLayer * candidate.layers,
    candidate.excess,
    candidate.diameter,
  ];
}

function better(a, b) {
  const sa = candidateScore(a, a.passIndex);
  const sb = candidateScore(b, b.passIndex);
  for (let i = 0; i < sa.length; i += 1) {
    if (sa[i] !== sb[i]) return sa[i] < sb[i] ? a : b;
  }
  return a;
}

export function selectLongitudinal({
  AsTarget,
  b,
  h,
  cover,
  linkDia,
  hagg,
  sMax = Infinity,
  preferredDiameter = 25,
  otherInner = 0,
  minCount = 2,
}) {
  if (!(AsTarget > 0)) {
    return { feasible: false, code: "no-target" };
  }
  const passes = [
    { diameters: [preferredDiameter], layers: [1], minN: Math.max(2, minCount), maxN: 5, maxExcess: 1.35 },
    { diameters: [16, 20, 25, 32], layers: [1], minN: Math.max(2, minCount), maxN: 5, maxExcess: Infinity },
    { diameters: [16, 20, 25, 32], layers: [2], minN: Math.max(2, minCount), maxN: 5, maxExcess: Infinity },
    { diameters: [12, 16, 20, 25, 32, 40, 10], layers: [1, 2, 3], minN: Math.max(1, minCount), maxN: 8, maxExcess: Infinity },
  ];

  let best = null;
  passes.forEach((pass, passIndex) => {
    if (best && best.passIndex < passIndex) return;
    for (const diameter of pass.diameters) {
      if (!BAR_DIAMETERS.includes(diameter)) continue;
      for (const layers of pass.layers) {
        const face = centroidFromFace(cover, linkDia, diameter, layers, hagg);
        if (face.inner + otherInner >= h - 1e-6) continue;
        for (let count = pass.minN; count <= pass.maxN; count += 1) {
          const fit = layoutClear(b, cover, linkDia, diameter, count, hagg, sMax);
          if (!fit) continue;
          const area = count * layers * barArea(diameter);
          if (area + 1e-6 < AsTarget) continue;
          const excess = area / AsTarget;
          if (excess > pass.maxExcess) continue;
          const candidate = {
            feasible: true,
            diameter,
            countPerLayer: count,
            layers,
            area,
            excess,
            clear: fit.clear,
            gapMin: fit.gapMin,
            face,
            centroid: face.y,
            passIndex,
            lapDiameterSum: count * diameter,
          };
          best = best ? better(best, candidate) : candidate;
        }
      }
    }
  });

  if (!best) {
    return { feasible: false, code: "no-fit", AsTarget };
  }
  best.text = formatBars(best);
  return best;
}

export function formatBars(bars) {
  if (!bars || !bars.feasible) return "Cannot arrange";
  const layerText = bars.layers === 1 ? "single layer" : `${bars.layers} layers, ${bars.countPerLayer} per layer`;
  const total = bars.countPerLayer * bars.layers;
  return `${total}T${bars.diameter} (${layerText})`;
}

function wholeBarCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 1 || Math.abs(count - Math.round(count)) > 1e-6) return null;
  return Math.round(count);
}

function arrangementFailure(diameter, total, attempts) {
  const parts = attempts.filter((item) => !item.ok).map((item) => {
    const where = item.layers === 1 ? "In one layer" : `In ${item.layers} equal layers`;
    const reason = item.detail
      ? item.detail.charAt(0).toLowerCase() + item.detail.slice(1)
      : "the bars do not meet the detailing limits";
    return `${where}, ${reason}`;
  });
  return `${total}T${diameter} cannot be arranged within the clear-distance, maximum-spacing and layer limits. ${parts.join(" ")}`;
}

/**
 * The user enters a bar size and a total number of bars. Layers are not an input:
 * one layer is used when the existing clear-distance and spacing rules allow it,
 * otherwise two or three equal layers, which is as far as selectLongitudinal looks.
 */
function longitudinalFromUser(spec, { b, h, cover, linkDia, hagg, sMax, otherInner = 0 }) {
  const diameter = Number(spec.diameter);
  const total = wholeBarCount(spec.count);
  if (!(diameter > 0) || total == null) {
    return {
      feasible: false,
      userSpecified: true,
      code: "input",
      failureDetail: "Enter a bar size and the number of bars.",
    };
  }
  const attempts = [];
  let chosen = null;
  for (const layers of [1, 2, 3]) {
    if (total % layers !== 0) continue;
    const countPerLayer = total / layers;
    const face = centroidFromFace(cover, linkDia, diameter, layers, hagg);
    const depthOk = face.inner + otherInner < h - 1e-6;
    const layout = describeLayout(b, cover, linkDia, diameter, countPerLayer, hagg, sMax);
    let detail = layout.ok ? "" : layout.detail;
    if (!depthOk) {
      const depthText = "The bars do not fit within the section depth.";
      detail = detail ? `${detail} ${depthText}` : depthText;
    }
    const attempt = {
      layers,
      countPerLayer,
      face,
      layout,
      ok: layout.ok && depthOk,
      detail,
    };
    attempts.push(attempt);
    if (attempt.ok && !chosen) chosen = attempt;
  }
  const used = chosen || attempts[0];
  const bars = {
    feasible: true,
    userSpecified: true,
    diameter,
    count: total,
    countPerLayer: used.countPerLayer,
    layers: used.layers,
    area: total * barArea(diameter),
    clear: used.layout.clear,
    gapMin: used.layout.gapMin,
    face: used.face,
    centroid: used.face.y,
    lapDiameterSum: used.countPerLayer * diameter,
    spacingOk: used.ok,
    areaOk: true,
    layoutDetail: used.ok ? "" : arrangementFailure(diameter, total, attempts),
  };
  bars.text = formatBars(bars);
  return bars;
}

function barXs(b, cover, linkDia, phi, count) {
  if (count <= 1) return [b / 2];
  const x0 = cover + linkDia + phi / 2;
  const x1 = b - x0;
  const xs = [];
  for (let i = 0; i < count; i += 1) xs.push(x0 + ((x1 - x0) * i) / (count - 1));
  return xs;
}

function linksFit(b, cover, linkDia, legs, d, tension, compression) {
  const x0 = cover + linkDia / 2;
  const x1 = b - x0;
  if (x1 <= x0) return false;
  const xs = [];
  for (let i = 0; i < legs; i += 1) xs.push(x0 + ((x1 - x0) * i) / (legs - 1));
  const spacing = (x1 - x0) / (legs - 1);
  if (spacing > d + 1e-6) return false;
  if (tension) {
    const bars = barXs(b, cover, linkDia, tension.diameter, tension.countPerLayer);
    for (const bx of bars) {
      const dist = Math.min(...xs.map((x) => Math.abs(x - bx)));
      if (dist > 150 + 1e-6) return false;
    }
  }
  if (compression) {
    const bars = barXs(b, cover, linkDia, compression.diameter, compression.countPerLayer);
    const tol = compression.diameter / 2 + linkDia / 2 + 15;
    const restrained = bars.map((bx) => xs.some((x) => Math.abs(x - bx) <= tol));
    if (!restrained[0] || !restrained[bars.length - 1]) return false;
    for (let i = 0; i < bars.length; i += 2) {
      if (!restrained[i]) return false;
    }
    for (let i = 0; i < bars.length; i += 1) {
      if (restrained[i]) continue;
      const near = bars.some((bx, j) => restrained[j] && Math.abs(bx - bars[i]) <= 150);
      if (!near) return false;
    }
  }
  return true;
}

/**
 * Clause 6.3.6: torsion reinforcement is additional to the shear reinforcement.
 * For one closed-link cage the two outer legs provide the torsion Asv/sv plus
 * their share of the shear Asv/s, (Asv/s)_shear × (2 / number of legs).
 * With two legs that share is the whole shear demand, so the two legs provide the sum.
 */
export function combinedOuterDemand(shearAsvPerS, torsionAsvPerS, legs) {
  if (!(torsionAsvPerS > 0) || !(legs >= 2)) return 0;
  return torsionAsvPerS + shearAsvPerS * (2 / legs);
}

function practicalSpacings(limit) {
  const values = [];
  const start = limit + 1e-6 >= 75 ? 75 : 50;
  for (let s = start; s <= Math.min(limit, 600) + 1e-6; s += 25) values.push(s);
  if (values.length === 0 && limit >= 40) values.push(Math.floor(limit));
  return values;
}

export function selectLinks({
  b,
  d,
  cover,
  asvPerS,
  tension,
  compression = null,
  preferredDiameter = 10,
  largestLongitudinal = 10,
  torsionAsvPerS = 0,
  torsionSpacingLimit = Infinity,
}) {
  if (!(asvPerS > 0) || !(d > 0)) return { feasible: false, code: "input" };
  let spacingLimit = 0.75 * d;
  const limitNotes = ["0.75d"];
  if (compression) {
    const smallest = Math.min(tension.diameter, compression.diameter);
    const containment = Math.min(12 * smallest, b, 400);
    if (containment < spacingLimit) spacingLimit = containment;
    limitNotes.push("9.5.2.1");
  }
  const minDia = compression ? Math.max(6, largestLongitudinal / 4) : 6;
  const diameters = [];
  for (const dia of [preferredDiameter, 10, 12, 16, 20, 25]) {
    if (!diameters.includes(dia) && dia + 1e-9 >= minDia) diameters.push(dia);
  }
  let best = null;
  for (const diameter of diameters) {
    for (const legs of [2, 3, 4, 5, 6, 8]) {
      if (!linksFit(b, cover, diameter, legs, d, tension, compression)) continue;
      const providedArea = legs * barArea(diameter);
      const sFromShear = providedArea / asvPerS;
      let cap = Math.min(spacingLimit, sFromShear);
      let notes = limitNotes;
      let outerDemand = 0;
      if (torsionAsvPerS > 0) {
        outerDemand = combinedOuterDemand(asvPerS, torsionAsvPerS, legs);
        const sFromOuter = (2 * barArea(diameter)) / outerDemand;
        cap = Math.min(cap, torsionSpacingLimit, sFromOuter);
        notes = limitNotes.concat("6.3.6 / 6.3.7");
      }
      const choices = practicalSpacings(cap);
      if (choices.length === 0) continue;
      const spacing = choices[choices.length - 1];
      const candidate = {
        feasible: true,
        diameter,
        legs,
        spacing,
        spacingLimit: torsionAsvPerS > 0 ? Math.min(spacingLimit, torsionSpacingLimit) : spacingLimit,
        limitNotes: notes,
        area: providedArea,
        asvPerS: providedArea / spacing,
        outerAsvPerS: (2 * barArea(diameter)) / spacing,
        outerDemand,
        minDia,
      };
      const rank = [
        diameter === preferredDiameter ? 0 : 1,
        legs,
        -spacing,
        diameter,
      ];
      if (!best || rankLess(rank, best.rank)) best = { ...candidate, rank };
    }
  }
  if (!best) return { feasible: false, code: "no-fit", spacingLimit, minDia, limitNotes };
  best.text = formatLinks(best);
  return best;
}

function rankLess(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

export function formatLinks(links) {
  if (!links || !links.feasible) return "Cannot provide links";
  return `${links.legs}-leg T${links.diameter} @ ${links.spacing} mm`;
}

function linksFromUser(spec) {
  const diameter = Number(spec.diameter);
  const spacing = Number(spec.spacing);
  const legs = Math.round(Number(spec.legs));
  if (!(diameter > 0) || !(spacing > 0) || ![2, 3, 4, 5, 6, 8].includes(legs)) {
    return {
      feasible: false,
      userSpecified: true,
      code: "input",
      failureDetail: "Enter a link size, a spacing and the number of legs.",
    };
  }
  const area = legs * barArea(diameter);
  const links = {
    feasible: true,
    userSpecified: true,
    diameter,
    legs,
    spacing,
    area,
    asvPerS: area / spacing,
    outerAsvPerS: (2 * barArea(diameter)) / spacing,
    spacingLimit: null,
    limitNotes: [],
    outerDemand: 0,
    minDia: 6,
    spacingOk: true,
    fitOk: true,
    fitDetail: "",
  };
  links.text = formatLinks(links);
  return links;
}

export function sideFaceBars(h, b, fy) {
  if (!(h > 750)) return { required: false };
  const breadth = Math.min(b, 500);
  const spacing = 250;
  const minDiameter = Math.sqrt((spacing * breadth) / fy);
  const diameter = BAR_DIAMETERS.find((dia) => dia + 1e-9 >= minDiameter) ?? null;
  const zone = (2 / 3) * h;
  const perSide = Math.max(1, Math.ceil(zone / spacing) - 1);
  return {
    required: true,
    minDiameter,
    diameter,
    spacing,
    perSide,
    feasible: diameter != null,
    clause: "9.2.1.2",
  };
}

function depthsFromState(input, linkDia, tension, compression) {
  const hagg = input.hagg;
  const cover = input.cover;
  let d;
  let tensionInner = 0;
  if (tension && tension.feasible) {
    const face = centroidFromFace(cover, linkDia, tension.diameter, tension.layers, hagg);
    d = input.h - face.y;
    tensionInner = face.inner;
  } else {
    d = input.h - cover - linkDia - input.tensionBar / 2;
    tensionInner = cover + linkDia + input.tensionBar;
  }
  let dPrime = cover + linkDia + input.compressionBar / 2;
  let compressionInner = dPrime + input.compressionBar / 2;
  if (compression && compression.feasible) {
    const face = centroidFromFace(cover, linkDia, compression.diameter, compression.layers, hagg);
    dPrime = face.y;
    compressionInner = face.inner;
  }
  return { d, dPrime, tensionInner, compressionInner, linkDia };
}

function pushCheck(checks, check) {
  checks.push(check);
  return check.pass !== false;
}

/**
 * Full rectangular-beam design. Lengths mm, stresses N/mm², M in kNm, V in kN.
 * betaB omitted or null: redistribution not exceeding 10% (eq 6.8).
 */
function assessServiceability(data, geom, flex, shear, links, tension, compression) {
  const checks = [];
  const notes = [];
  const steps = [];
  const linkDia = links && links.feasible ? links.diameter : data.linkDia;
  const torsion = torsionLinkOptions(data, linkDia);
  let torsionResult = null;
  if (data.T > 0) {
    torsionResult = { ...torsion, bars: null };
    if (torsion.invalid || !(torsion.x1 > 0)) {
      checks.push({
        id: "torsion-geometry",
        pass: false,
        clause: "6.3.6",
        detail: "The cover and link diameter leave no room for a closed torsion link.",
      });
    } else {
      const small = torsion.y1 < 550;
      const vtCap = small ? torsion.vtu * torsion.y1 / 550 : torsion.vtu;
      const combined = (shear && Number.isFinite(shear.v) ? shear.v : 0) + torsion.vt;
      const stressPass = combined <= torsion.vtu + 1e-6 && torsion.vt <= vtCap + 1e-6;
      checks.push({
        id: "torsion-stress",
        pass: stressPass,
        clause: "6.3.4 / Table 6.17",
        detail: `vt = ${fmt(torsion.vt, 3)} N/mm², vt,min = ${fmt(torsion.vtMin, 3)} N/mm². v + vt = ${fmt(combined, 3)} N/mm²; limit vtu = ${fmt(torsion.vtu, 3)} N/mm².${small ? ` y1 = ${fmt(torsion.y1, 1)} mm < 550 mm, so vt is also limited to vtu y1/550 = ${fmt(vtCap, 3)} N/mm².` : ""}`,
      });
      if (!torsion.active) {
        checks.push({
          id: "torsion-reinforcement",
          pass: true,
          clause: "6.3.5 / Table 6.18",
          detail: `vt does not exceed vt,min. No torsion reinforcement is required. x1 = ${fmt(torsion.x1, 1)} mm, y1 = ${fmt(torsion.y1, 1)} mm.`,
        });
      } else {
        const legs = links && links.feasible ? links.legs : 2;
        const shearAsv = shear && Number.isFinite(shear.asvPerS) ? shear.asvPerS : 0;
        const outerRequired = combinedOuterDemand(shearAsv, torsion.asvPerS, legs);
        const provided = links && links.feasible ? links.outerAsvPerS : 0;
        const allLegsOk = links && links.feasible && links.asvPerS + 1e-9 >= shearAsv;
        const linksPass = allLegsOk
          && provided + 1e-9 >= outerRequired
          && links.spacing <= torsion.spacingLimit + 1e-6;
        const asvForLongitudinal = linksPass ? provided : outerRequired;
        const asLong = torsionLongitudinalArea(asvForLongitudinal, torsion.x1, torsion.y1, data.fy, data.fyv);
        const bars = suggestTorsionBars(asLong, torsion.x1, torsion.y1);
        torsionResult.bars = bars;
        torsionResult.asLong = asLong;
        torsionResult.outerRequired = outerRequired;
        checks.push({
          id: "torsion-links",
          pass: linksPass,
          clause: "6.3.6 / 6.67 / 6.3.7",
          detail: linksPass
            ? `${links.text}. Two outer legs give Asv/sv = ${fmt(provided, 3)} mm²/mm. Clause 6.3.6 adds the shear share of those legs, ${fmt(shearAsv * 2 / legs, 3)} mm²/mm, to the equation 6.67 torsion demand ${fmt(torsion.asvPerS, 3)} mm²/mm, so the outer legs must provide ${fmt(outerRequired, 3)} mm²/mm. Spacing limit ${fmt(torsion.spacingLimit, 0)} mm.`
            : `The two outer legs must provide ${fmt(outerRequired, 3)} mm²/mm: equation 6.67 requires ${fmt(torsion.asvPerS, 3)} mm²/mm in addition to their share of the shear Asv/s. Spacing must not exceed ${fmt(torsion.spacingLimit, 0)} mm. The selected links do not do both.`,
        });
        checks.push({
          id: "torsion-longitudinal",
          pass: bars.feasible,
          clause: "6.68 / 6.3.8",
          detail: bars.feasible
            ? `Additional longitudinal torsion steel As = ${fmt(asLong, 0)} mm². Provide ${bars.count}T${bars.diameter} (${fmt(bars.area, 0)} mm²), one bar in each corner, with a clear gap not greater than 300 mm. This steel is in addition to the flexural steel.`
            : `Equation 6.68 requires ${fmt(asLong, 0)} mm² of additional longitudinal steel. It cannot be arranged in T10–T40 at the spacing in clause 6.3.8.`,
        });
        notes.push({
          id: "torsion-extend",
          clause: "6.3.8 / 9.2.3",
          text: "Torsion links are closed. The torsion reinforcement should extend at least the larger section dimension beyond the point where it is no longer required.",
        });
      }
    }
    steps.push({
      group: "Torsion", symbol: "vt", value: torsion.vt, digits: 3, unit: "N/mm²", clause: "Eq. 6.65",
      detail: `2T / (hmin² (hmax − hmin/3)), hmax = ${fmt(torsion.hmax, 0)} mm, hmin = ${fmt(torsion.hmin, 0)} mm`,
    });
  } else {
    notes.push({
      id: "torsion-zero",
      clause: "6.3.1",
      text: "Torsional moment was not entered, so torsion reinforcement is not designed. Where the design relies on torsional resistance, enter T.",
    });
  }

  let crack = null;
  if (flex && flex.As > 0 && tension && tension.feasible && geom && geom.d > 0) {
    const section = crackedSection({
      b: data.b,
      d: geom.d,
      dPrime: geom.dPrime,
      As: tension.area,
      AsPrime: compression && compression.feasible ? compression.area : 0,
      fcu: data.fcu,
    });
    const beta = flex.redistribution && flex.redistribution.entered ? flex.redistribution.betaB : null;
    let fs;
    let fsBasis;
    if (data.Ms != null) {
      fs = serviceStressFromMoment({
        Ms: data.Ms,
        b: data.b,
        d: geom.d,
        dPrime: geom.dPrime,
        x: section.x,
        As: tension.area,
        AsPrime: compression && compression.feasible ? compression.area : 0,
        modular: section.modular,
      });
      fsBasis = "service moment";
    } else {
      fs = estimatedServiceStress(data.fy, flex.As, tension.area, beta);
      fsBasis = "Table 7.4 note 2";
    }
    const limit = data.crackCase === "water" ? 0.2 : 0.3;
    crack = designCrackWidth({
      b: data.b,
      h: data.h,
      d: geom.d,
      x: section.x,
      As: tension.area,
      fs,
      fy: data.fy,
      coverToSteel: data.cover + linkDia,
      diameter: tension.diameter,
      count: tension.countPerLayer,
      limit,
    });
    crack.fsBasis = fsBasis;
    crack.ms = data.Ms;
    checks.push({
      id: "crack-width",
      pass: crack.pass,
      clause: "7.2.3 / Table 7.1",
      detail: crack.strainLimited
        ? `Calculated surface crack width ${fmt(crack.width, 3)} mm at the ${crack.point}. Limit ${fmt(crack.limit, 1)} mm (${data.crackCase === "water" ? "water-retaining" : "building, exposure conditions 1 to 4"}). fs = ${fmt(crack.fs, 1)} N/mm² from ${fsBasis}${beta == null && data.Ms == null ? " with βb = 1" : ""}.`
        : `fs = ${fmt(fs, 1)} N/mm² exceeds 0.8 fy, so equation 7.1 is outside the range stated in clause 7.2.3.`,
    });
    steps.push({
      group: "Crack width", symbol: "w", value: crack.width, digits: 3, unit: "mm", clause: "Eq. 7.1",
      detail: `${crack.point}. εm from equation 7.2. x = ${fmt(section.x, 1)} mm.`,
    });
  } else {
    notes.push({
      id: "crack-unavailable",
      clause: "7.2.3",
      text: "Crack width was not calculated because the tension reinforcement could not be arranged.",
    });
  }

  let deflection = null;
  if (data.span != null && data.span > 0 && flex && flex.As > 0 && geom && geom.d > 0) {
    const beta = flex.redistribution && flex.redistribution.entered ? flex.redistribution.betaB : null;
    const fs = crack ? crack.fs : estimatedServiceStress(data.fy, flex.As, tension && tension.feasible ? tension.area : flex.As, beta);
    const asPrime = compression && compression.feasible ? compression.area : 0;
    deflection = spanDepthCheck({
      span: data.span,
      d: geom.d,
      b: data.b,
      support: data.support,
      M: data.M,
      fs,
      asPrime,
    });
    if (deflection.checked && deflection.code === "cantilever-long") {
      checks.push({
        id: "deflection",
        pass: false,
        clause: "7.3.4.3",
        detail: `Span ${fmt(data.span / 1000, 2)} m exceeds 10 m. Clause 7.3.4.3 says a cantilever of this length is not covered by Table 7.3 and has to be justified by calculation. Clause 7.3.5 needs the coefficient K from Table 7.6, which the Code gives only as diagrams.`,
      });
    } else if (deflection.checked) {
      checks.push({
        id: "deflection",
        pass: deflection.pass,
        clause: deflection.clause,
        detail: `l/d = ${fmt(deflection.actual, 2)}. Allowable ${fmt(deflection.allowable, 2)} (basic ${fmt(deflection.basic, 0)} × ${fmt(deflection.factorTension, 3)} × ${fmt(deflection.factorCompression, 3)}${deflection.longSpanFactor < 1 ? ` × ${fmt(deflection.longSpanFactor, 3)}` : ""}). fs = ${fmt(deflection.fs, 1)} N/mm². M/bd² = ${fmt(deflection.mOverBd2, 3)} N/mm².`,
      });
      steps.push({
        group: "Deflection", symbol: "l/d", value: deflection.actual, digits: 2, unit: "", clause: "7.3.4",
        detail: `Allowable ${fmt(deflection.allowable, 2)}.`,
      });
    }
  } else if (!(data.span > 0)) {
    notes.push({
      id: "deflection-span",
      clause: "7.3.4",
      text: "Deflection was not checked because the span was not entered.",
    });
  }

  return { checks, notes, steps, torsion: torsionResult, crack, deflection };
}

function torsionLinkOptions(data, linkDia) {
  if (!(data.T > 0)) {
    return { torsionAsvPerS: 0, torsionSpacingLimit: Infinity, active: false };
  }
  const box = linkCentreDimensions(data.b, data.h, data.cover, linkDia);
  const stress = torsionalShearStress(data.b, data.h, data.T);
  const limits = torsionStressLimits(data.fcu);
  if (!(box.x1 > 0) || !(box.y1 > 0)) {
    return { torsionAsvPerS: 0, torsionSpacingLimit: Infinity, active: false, invalid: true, ...box, ...stress, ...limits };
  }
  if (stress.vt <= limits.vtMin + 1e-12) {
    return { torsionAsvPerS: 0, torsionSpacingLimit: Infinity, active: false, ...box, ...stress, ...limits };
  }
  const demand = torsionLinkDemand({
    T: data.T, x1: box.x1, y1: box.y1, fy: data.fy, fyv: data.fyv,
  });
  return {
    torsionAsvPerS: demand.asvPerS,
    torsionSpacingLimit: demand.spacingLimit,
    active: true,
    ...box,
    ...stress,
    ...limits,
    ...demand,
  };
}

function normalizeProvided(input) {
  if (!input || typeof input !== "object" || !input.provided || typeof input.provided !== "object") return null;
  const source = input.provided;
  const tension = source.tension && typeof source.tension === "object" ? source.tension : null;
  const compression = source.compression && typeof source.compression === "object" ? source.compression : null;
  const links = source.links && typeof source.links === "object" ? source.links : null;
  if (!tension && !compression && !links) return null;
  return { tension, compression, links };
}

function userBarFailure(bars, asTarget) {
  const problems = [];
  if (bars.spacingOk === false && bars.layoutDetail) problems.push(bars.layoutDetail);
  if (asTarget != null && bars.area + 1e-6 < asTarget) {
    problems.push(`As = ${fmt(bars.area, 0)} mm² is less than the required ${fmt(asTarget, 0)} mm².`);
  }
  if (!problems.length) return "";
  return `${bars.text}. Provided ${fmt(bars.area, 0)} mm². ${problems.join(" ")}`;
}

/**
 * Place entered bars before equation 6.15 is accepted or refused.
 * The preferred-bar d and d′ are only a first guess; they are not the section.
 */
function placeProvidedBars(data, linkDia, provided, redist) {
  const sMax = crackSpacingLimit(data.fy, redist.spacingBeta || 1);
  let nextTension = null;
  let nextCompression = null;
  if (provided.tension) {
    nextTension = longitudinalFromUser(provided.tension, {
      b: data.b,
      h: data.h,
      cover: data.cover,
      linkDia,
      hagg: data.hagg,
      sMax,
      otherInner: 0,
    });
  }
  if (provided.compression) {
    const otherInner = nextTension && nextTension.feasible && nextTension.face ? nextTension.face.inner : 0;
    nextCompression = longitudinalFromUser(provided.compression, {
      b: data.b,
      h: data.h,
      cover: data.cover,
      linkDia,
      hagg: data.hagg,
      sMax: Infinity,
      otherInner,
    });
  }
  if (nextTension && provided.tension && nextCompression && nextCompression.feasible && nextCompression.face) {
    nextTension = longitudinalFromUser(provided.tension, {
      b: data.b,
      h: data.h,
      cover: data.cover,
      linkDia,
      hagg: data.hagg,
      sMax,
      otherInner: nextCompression.face.inner,
    });
  }
  const nextLinks = provided.links ? linksFromUser(provided.links) : null;
  return { nextTension, nextCompression, nextLinks };
}

function finalizeUserLinks(links, { data, geom, shear, tension, compression }) {
  const d = geom.d;
  let spacingLimit = 0.75 * d;
  const notes = ["0.75d"];
  const compressionBars = compression && compression.feasible ? compression : null;
  const tensionBars = tension && tension.feasible ? tension : { diameter: data.tensionBar, countPerLayer: 2 };
  if (compressionBars) {
    const smallest = Math.min(tensionBars.diameter, compressionBars.diameter);
    const containment = Math.min(12 * smallest, data.b, 400);
    if (containment < spacingLimit) spacingLimit = containment;
    notes.push("9.5.2.1");
  }
  const torsion = torsionLinkOptions(data, links.diameter);
  let outerDemand = 0;
  if (torsion.torsionAsvPerS > 0) {
    outerDemand = combinedOuterDemand(shear.asvPerS, torsion.torsionAsvPerS, links.legs);
    if (Number.isFinite(torsion.torsionSpacingLimit) && torsion.torsionSpacingLimit < spacingLimit) {
      spacingLimit = torsion.torsionSpacingLimit;
    }
    notes.push("6.3.6 / 6.3.7");
  }
  const largest = Math.max(tensionBars.diameter, compressionBars ? compressionBars.diameter : 0);
  const minDia = compressionBars ? Math.max(6, largest / 4) : 6;
  const fit = linksFit(data.b, data.cover, links.diameter, links.legs, d, tensionBars, compressionBars);
  const diaOk = links.diameter + 1e-9 >= minDia;
  links.spacingLimit = spacingLimit;
  links.limitNotes = notes;
  links.outerDemand = outerDemand;
  links.minDia = minDia;
  links.spacingOk = links.spacing <= spacingLimit + 1e-6;
  links.fitOk = Boolean(fit) && diaOk;
  links.asvPerS = links.area / links.spacing;
  links.outerAsvPerS = (2 * barArea(links.diameter)) / links.spacing;
  if (!diaOk) {
    links.fitDetail = `Link diameter ${fmt(links.diameter, 0)} mm is less than one quarter of the largest longitudinal bar.`;
  } else if (!fit) {
    links.fitDetail = "The link legs do not fit the section or do not restrain the longitudinal bars within the limits used for the automatic arrangement.";
  } else {
    links.fitDetail = "";
  }
}

function finalizeUserSteel(tension, compression, links, { data, geom, flex, shear, limits, sMax }) {
  const linkDia = geom && geom.linkDia != null ? geom.linkDia : data.linkDia;
  if (tension && tension.userSpecified && tension.feasible && geom) {
    const otherInner = compression && compression.feasible && compression.face ? compression.face.inner : 0;
    const placed = longitudinalFromUser(
      { diameter: tension.diameter, count: tension.count },
      {
        b: data.b, h: data.h, cover: data.cover, linkDia, hagg: data.hagg, sMax, otherInner,
      },
    );
    Object.assign(tension, placed);
    const asTarget = flex && flex.As != null
      ? (limits.applicable ? Math.max(flex.As, limits.AsMin) : flex.As)
      : null;
    tension.areaOk = asTarget == null || tension.area + 1e-6 >= asTarget;
    tension.failureDetail = userBarFailure(tension, asTarget);
  }
  if (compression && compression.userSpecified && compression.feasible && geom) {
    const otherInner = tension && tension.feasible && tension.face ? tension.face.inner : 0;
    const placed = longitudinalFromUser(
      { diameter: compression.diameter, count: compression.count },
      {
        b: data.b, h: data.h, cover: data.cover, linkDia, hagg: data.hagg, sMax: Infinity, otherInner,
      },
    );
    Object.assign(compression, placed);
    compression.failureDetail = userBarFailure(compression, null);
  }
  if (links && links.userSpecified && links.feasible && geom && shear) {
    finalizeUserLinks(links, { data, geom, shear, tension, compression });
  }
}

export function designBeam(input) {
  const provided = normalizeProvided(input);
  const checks = [];
  const notes = baseNotes();
  const steps = [];
  const required = ["b", "h", "cover", "linkDia", "tensionBar", "compressionBar", "hagg", "fcu", "fy", "fyv", "M", "V"];
  for (const key of required) {
    if (!(Number(input[key]) >= 0) || Number.isNaN(Number(input[key]))) {
      return { ok: false, code: "input", checks, notes, steps, field: key };
    }
  }
  const data = {
    b: Number(input.b),
    h: Number(input.h),
    cover: Number(input.cover),
    linkDia: Number(input.linkDia),
    tensionBar: Number(input.tensionBar),
    compressionBar: Number(input.compressionBar),
    hagg: Number(input.hagg),
    fcu: Number(input.fcu),
    fy: Number(input.fy),
    fyv: Number(input.fyv),
    M: Number(input.M),
    V: Number(input.V),
    T: input.T === "" || input.T === undefined || input.T === null ? 0 : Number(input.T),
    Ms: input.Ms === "" || input.Ms === undefined || input.Ms === null ? null : Number(input.Ms),
    crackCase: input.crackCase === "water" ? "water" : "building",
    betaB: input.betaB === "" || input.betaB === undefined || input.betaB === null ? null : Number(input.betaB),
    exposure: input.exposure === "" || input.exposure === undefined || input.exposure === null ? null : Number(input.exposure),
    span: input.span === "" || input.span === undefined || input.span === null ? null : Number(input.span),
    support: input.support || "simple",
    restraint: input.restraint === "" || input.restraint === undefined || input.restraint === null ? null : Number(input.restraint),
  };

  if (!(data.T >= 0) || (data.Ms !== null && !(data.Ms >= 0))) {
    return finish({ ok: false, code: "input", checks, notes, steps, input: data });
  }

  if (data.betaB !== null && !(data.betaB > 0)) {
    pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.6",
      detail: "βb must be greater than 0 and not greater than 1.",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }

  const redist = resolveRedistribution(data.fcu, data.betaB);
  let passing = true;
  if (!redist.ok && redist.code === "fcu-range") {
    passing = pushCheck(checks, {
      id: "fcu-range",
      pass: false,
      clause: "6.1 / 6.3",
      detail: "fcu must be within the range of the rectangular-section formulae in the code (not greater than 100 N/mm²).",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }
  if (!redist.ok && (redist.code === "beta-range" || redist.code === "beta-xi")) {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.6",
      detail: "βb must be greater than 0 and not greater than 1. Where redistribution exceeds 10%, the neutral-axis limit in equation 6.4 or 6.5 must also be positive.",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }
  if (!redist.ok && redist.code === "beta-high-fcu") {
    pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.3",
      detail: "Moment redistribution is not permitted when 70 < fcu ≤ 100 N/mm².",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }

  const limits = longitudinalLimits(data.b, data.h, data.fcu, data.fy);
  let tension = null;
  let compression = null;
  let linkDia = data.linkDia;
  let flex = null;
  let shear = null;
  let links = null;
  let geom = null;
  if (provided && provided.links && Number(provided.links.diameter) > 0) {
    linkDia = Number(provided.links.diameter);
  }
  let placed = false;

  for (let iter = 0; iter < 8; iter += 1) {
    geom = depthsFromState(data, linkDia, tension, compression);
    if (!(geom.d > 20) || geom.dPrime >= geom.d) {
      const geometryFailure = finish({
        ok: false,
        code: "geometry",
        checks: checks.concat([{
          id: "geometry",
          pass: false,
          clause: "6.1.2.4",
          detail: "The cover, links or bar diameter leave insufficient effective depth.",
        }]),
        notes,
        steps,
        input: data,
        geometry: geom,
      });
      if (tension) geometryFailure.tension = tension;
      if (compression) geometryFailure.compression = compression;
      if (links) geometryFailure.links = links;
      if (provided) geometryFailure.userProvided = true;
      return geometryFailure;
    }
    flex = flexureSection({
      b: data.b,
      d: geom.d,
      dPrime: geom.dPrime,
      M: data.M,
      fcu: data.fcu,
      fy: data.fy,
      betaB: data.betaB,
    });
    if (flex.code === "d-prime" || flex.As == null) {
      if (provided && !placed) {
        const seeded = placeProvidedBars(data, linkDia, provided, redist);
        if (seeded.nextTension) tension = seeded.nextTension;
        if (seeded.nextCompression) compression = seeded.nextCompression;
        if (seeded.nextLinks) {
          links = seeded.nextLinks;
          if (links.feasible && Number(links.diameter) > 0) linkDia = Number(links.diameter);
        }
        placed = true;
        continue;
      }
      break;
    }

    const asTarget = limits.applicable ? Math.max(flex.As, limits.AsMin) : flex.As;
    const sMax = crackSpacingLimit(data.fy, redist.spacingBeta || 1);
    const otherInner = flex.mode === "double" ? geom.compressionInner : 0;
    const nextTension = provided && provided.tension
      ? longitudinalFromUser(provided.tension, {
        b: data.b,
        h: data.h,
        cover: data.cover,
        linkDia,
        hagg: data.hagg,
        sMax,
        otherInner,
      })
      : selectLongitudinal({
        AsTarget: asTarget,
        b: data.b,
        h: data.h,
        cover: data.cover,
        linkDia,
        hagg: data.hagg,
        sMax,
        preferredDiameter: data.tensionBar,
        otherInner,
        minCount: 2,
      });
    let nextCompression = null;
    if (flex.mode === "double") {
      const aspTarget = Math.max(flex.AsPrime, limits.AsPrimeMin);
      const compressionInner = nextTension.feasible && nextTension.face ? nextTension.face.inner : geom.tensionInner;
      nextCompression = provided && provided.compression
        ? longitudinalFromUser(provided.compression, {
          b: data.b,
          h: data.h,
          cover: data.cover,
          linkDia,
          hagg: data.hagg,
          sMax: Infinity,
          otherInner: compressionInner,
        })
        : selectLongitudinal({
          AsTarget: aspTarget,
          b: data.b,
          h: data.h,
          cover: data.cover,
          linkDia,
          hagg: data.hagg,
          sMax: Infinity,
          preferredDiameter: data.compressionBar,
          otherInner: compressionInner,
          minCount: 2,
        });
    }
    const trialGeom = depthsFromState(data, linkDia, nextTension.feasible ? nextTension : null, nextCompression && nextCompression.feasible ? nextCompression : null);
    const asForShear = nextTension.feasible ? nextTension.area : asTarget;
    shear = shearSection({
      b: data.b,
      d: trialGeom.d,
      V: data.V,
      fcu: data.fcu,
      fyv: data.fyv,
      As: asForShear,
      withMinLinks: true,
    });
    const largestBar = Math.max(
      nextTension.feasible ? nextTension.diameter : data.tensionBar,
      nextCompression && nextCompression.feasible ? nextCompression.diameter : 0,
    );
    const torsionLinks = torsionLinkOptions(data, linkDia);
    const nextLinks = provided && provided.links
      ? linksFromUser(provided.links)
      : selectLinks({
        b: data.b,
        d: trialGeom.d,
        cover: data.cover,
        asvPerS: shear.asvPerS,
        tension: nextTension.feasible ? nextTension : { diameter: data.tensionBar, countPerLayer: 2 },
        compression: nextCompression && nextCompression.feasible ? nextCompression : null,
        preferredDiameter: data.linkDia,
        largestLongitudinal: largestBar,
        torsionAsvPerS: torsionLinks.torsionAsvPerS,
        torsionSpacingLimit: torsionLinks.torsionSpacingLimit,
      });
    const nextLinkDia = nextLinks.feasible ? nextLinks.diameter : linkDia;
    const stableTension = sameBars(tension, nextTension);
    const stableComp = sameBars(compression, nextCompression);
    const stableLink = nextLinkDia === linkDia;
    tension = nextTension;
    compression = nextCompression;
    links = nextLinks;
    linkDia = nextLinkDia;
    geom = trialGeom;
    placed = true;
    if (stableTension && stableComp && stableLink) break;
  }

  geom = depthsFromState(
    data,
    linkDia,
    tension && tension.feasible ? tension : null,
    compression && compression.feasible ? compression : null,
  );
  flex = flexureSection({
    b: data.b,
    d: geom.d,
    dPrime: geom.dPrime,
    M: data.M,
    fcu: data.fcu,
    fy: data.fy,
    betaB: data.betaB,
  });
  const asForShear = tension && tension.feasible ? tension.area : Math.max(flex.As || 0, 0);
  shear = shearSection({
    b: data.b,
    d: geom.d,
    V: data.V,
    fcu: data.fcu,
    fyv: data.fyv,
    As: asForShear,
    withMinLinks: true,
  });
  if ((!links || !links.feasible) && !(provided && provided.links)) {
    const torsionLinks = torsionLinkOptions(data, linkDia);
    links = selectLinks({
      b: data.b,
      d: geom.d,
      cover: data.cover,
      asvPerS: shear.asvPerS,
      tension: tension && tension.feasible ? tension : { diameter: data.tensionBar, countPerLayer: 2 },
      compression: compression && compression.feasible ? compression : null,
      preferredDiameter: linkDia,
      largestLongitudinal: tension && tension.feasible ? tension.diameter : data.tensionBar,
      torsionAsvPerS: torsionLinks.torsionAsvPerS,
      torsionSpacingLimit: torsionLinks.torsionSpacingLimit,
    });
  }

  const sMax = crackSpacingLimit(data.fy, (flex.redistribution && flex.redistribution.spacingBeta) || 1);
  finalizeUserSteel(tension, compression, links, { data, geom, flex, shear, limits, sMax });
  buildSteps(steps, data, geom, flex, shear, limits, tension, compression, links, sMax);

  if (!redist.ok && redist.code === "beta-30") {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "5.2.9.1",
      detail: "The resistance moment at any section shall be at least 70% of the maximum elastic moment at that section (βb ≥ 0.7).",
    });
  } else if (redist.ok && redist.exceeds && data.fcu > 70) {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.3",
      detail: "Moment redistribution is not permitted when 70 < fcu ≤ 100 N/mm².",
    });
  } else {
    const betaDetail = redist.entered
      ? `βb = ${fmt(redist.betaB, 3)}. ${redist.exceeds ? "Redistribution exceeds 10%; K′ follows equation 6.9." : "Redistribution does not exceed 10%; K′ follows equation 6.8."}`
      : "βb was not entered. Redistribution not exceeding 10% is assumed (equation 6.8). Clear spacing in equation 9.1 uses βb = 1.0.";
    passing = pushCheck(checks, {
      id: "beta",
      pass: true,
      clause: redist.clause || "6.8",
      detail: betaDetail,
    }) && passing;
  }
  if (redist.exceeds) {
    notes.push({
      id: "tall-frame",
      clause: "5.2.9.2",
      text: "Where the building is more than four storeys high and lateral stability is provided by the frame, redistribution is limited to 10%. This calculation does not apply that limit automatically.",
    });
  }

  if (flex && flex.x != null) {
    passing = pushCheck(checks, {
      id: "x-limit",
      pass: flex.x <= flex.xLimit + 0.05,
      clause: redist.exceeds ? (data.fcu <= 45 ? "6.4" : "6.5") : (data.fcu <= 45 ? "6.1" : data.fcu <= 70 ? "6.2" : "6.3"),
      detail: `x = ${fmt(flex.x, 1)} mm; limit ${fmt(flex.xLimit, 1)} mm.`,
    }) && passing;
    passing = pushCheck(checks, {
      id: "z-limit",
      pass: flex.z <= 0.95 * geom.d + 0.05,
      clause: "6.1.2.4(a)(v)",
      detail: `z = ${fmt(flex.z, 1)} mm; 0.95d = ${fmt(0.95 * geom.d, 1)} mm.`,
    }) && passing;
  }

  if (flex && flex.code === "d-prime") {
    passing = pushCheck(checks, {
      id: "d-prime",
      pass: false,
      clause: "6.1.2.4(c)",
      detail: `The compression reinforcement is not in the compression zone (d′ = ${fmt(geom.dPrime, 1)} mm ≥ x = ${fmt(flex.x, 1)} mm), so equation 6.15 does not apply. Enlarge the section or reduce the cover.`,
    });
  }

  if (flex && flex.As != null) {
    const asProv = tension && tension.feasible ? tension.area : 0;
    if (limits.applicable) {
      passing = pushCheck(checks, {
        id: "as-min",
        pass: asProv + 1e-6 >= limits.AsMin,
        clause: "Table 9.1",
        detail: `As,min = ${fmt(limits.AsMin, 0)} mm² (αmin = ${fmt(limits.alpha, 3)}). Provided ${fmt(asProv, 0)} mm².`,
      }) && passing;
    } else {
      passing = pushCheck(checks, {
        id: "as-min",
        pass: false,
        clause: "Table 9.1",
        detail: "Table 9.1 lists only fy = 250 and 500 N/mm². Minimum longitudinal reinforcement cannot be confirmed.",
      });
    }
    passing = pushCheck(checks, {
      id: "as-max",
      pass: flex.As <= limits.AsMax + 1e-6 && asProv <= limits.AsMax + 1e-6,
      clause: "9.2.1.3",
      detail: `Tension reinforcement shall not exceed 4% × bh = ${fmt(limits.AsMax, 0)} mm². Required ${fmt(flex.As, 0)} mm².`,
    }) && passing;
  }

  if (flex && flex.mode === "double" && flex.AsPrime != null && limits.AsPrimeMin != null) {
    const aspProv = compression && compression.feasible ? compression.area : 0;
    const aspRequired = Math.max(flex.AsPrime, limits.AsPrimeMin);
    passing = pushCheck(checks, {
      id: "as-prime-min",
      pass: aspProv + 1e-6 >= aspRequired,
      clause: "Table 9.1",
      detail: compression && compression.userSpecified
        ? `Provided ${fmt(aspProv, 0)} mm². Compression reinforcement required by equation 6.15 is ${fmt(flex.AsPrime, 0)} mm². The simplified minimum for a rectangular beam is 0.2% × bh = ${fmt(limits.AsPrimeMin, 0)} mm².`
        : `Compression reinforcement required by equation 6.15 is ${fmt(flex.AsPrime, 0)} mm². The simplified minimum for a rectangular beam is 0.2% × bh = ${fmt(limits.AsPrimeMin, 0)} mm².`,
    }) && passing;
    passing = pushCheck(checks, {
      id: "as-prime-max",
      pass: flex.AsPrime <= limits.AsPrimeMax + 1e-6 && aspProv <= limits.AsPrimeMax + 1e-6,
      clause: "9.2.1.3",
      detail: `Compression reinforcement shall not exceed 4% × bh = ${fmt(limits.AsPrimeMax, 0)} mm².`,
    }) && passing;
  }

  if (tension && !tension.feasible) {
    passing = pushCheck(checks, {
      id: "tension-fit",
      pass: false,
      clause: "8.2 / 9.2.1.4",
      detail: tension.userSpecified && tension.failureDetail
        ? tension.failureDetail
        : "The required tension reinforcement cannot be arranged within the clear-distance and maximum-spacing limits.",
    });
  } else if (tension && tension.feasible) {
    const userFail = tension.userSpecified === true && (tension.areaOk === false || tension.spacingOk === false);
    passing = pushCheck(checks, {
      id: "tension-fit",
      pass: !userFail,
      clause: "8.2 / 9.2.1.4",
      detail: userFail && tension.failureDetail
        ? tension.failureDetail
        : `${tension.text}, As = ${fmt(tension.area, 0)} mm².${tension.clear == null ? "" : ` Horizontal clear distance ${fmt(tension.clear, 1)} mm (minimum ${fmt(tension.gapMin, 0)} mm, maximum ${fmt(sMax, 0)} mm).`}`,
    }) && passing;
    const lapLimit = 0.4 * data.b;
    if (tension.lapDiameterSum > lapLimit + 1e-6) {
      notes.push({
        id: "lap-tension",
        clause: "9.2.1.3",
        text: `The sum of the tension-bar diameters in this layer is ${fmt(tension.lapDiameterSum, 0)} mm, which exceeds 40% of the breadth (${fmt(lapLimit, 0)} mm). Bars in that layer shall not be lapped at the same section.`,
      });
    }
  }

  if (flex && flex.mode === "double") {
    if (!compression || !compression.feasible) {
      passing = pushCheck(checks, {
        id: "compression-fit",
        pass: false,
        clause: "8.2",
        detail: compression && compression.userSpecified && compression.failureDetail
          ? compression.failureDetail
          : "The required compression reinforcement cannot be arranged.",
      });
    } else {
      const userFail = compression.userSpecified === true && compression.spacingOk === false;
      passing = pushCheck(checks, {
        id: "compression-fit",
        pass: !userFail,
        clause: "8.2 / 9.2.1.9",
        detail: userFail && compression.failureDetail
          ? compression.failureDetail
          : `${compression.text}，As′ = ${fmt(compression.area, 0)} mm²。`,
      }) && passing;
      const compressionLap = 0.4 * data.b;
      if (compression.lapDiameterSum > compressionLap + 1e-6) {
        notes.push({
          id: "lap-compression",
          clause: "8.7.2 / 9.2.1.3",
          text: `The sum of the compression-bar diameters in this layer is ${fmt(compression.lapDiameterSum, 0)} mm, which exceeds 40% of the breadth (${fmt(compressionLap, 0)} mm). Bars in that layer shall not be lapped at the same section.`,
        });
      }
    }
  }

  if (shear) {
    passing = pushCheck(checks, {
      id: "v-max",
      pass: shear.v <= shear.vmax + 1e-6,
      clause: "6.1.2.5(a)",
      detail: `v = ${fmt(shear.v, 3)} N/mm²; the limit min(0.8√fcu, 7.0) = ${fmt(shear.vmax, 3)} N/mm². Additional links cannot correct a shear stress above this limit.`,
    }) && passing;
  }

  if (!links || !links.feasible) {
    passing = pushCheck(checks, {
      id: "links",
      pass: false,
      clause: "Table 6.2 / 9.2.2",
      detail: links && links.userSpecified && links.failureDetail
        ? links.failureDetail
        : "The required links cannot be provided in T10–T25 within the spacing and leg-spacing limits.",
    });
  } else if (shear && shear.v <= shear.vmax + 1e-6) {
    const torsionNeed = torsionLinkOptions(data, links.diameter);
    const outerRequired = torsionNeed.active
      ? combinedOuterDemand(shear.asvPerS, torsionNeed.torsionAsvPerS, links.legs)
      : 0;
    const shearOk = links.asvPerS + 1e-9 >= shear.asvPerS;
    const outerOk = !torsionNeed.active
      || (links.outerAsvPerS + 1e-9 >= outerRequired && links.spacing <= torsionNeed.torsionSpacingLimit + 1e-6);
    const userLinks = links.userSpecified === true;
    const spacingOk = !userLinks || links.spacingOk !== false;
    const fitOk = !userLinks || links.fitOk !== false;
    const linksPass = shearOk && outerOk && spacingOk && fitOk;
    let linksDetail = torsionNeed.active
      ? `${links.text}. All legs Asv/s = ${fmt(links.asvPerS, 3)} mm²/mm, shear requires ${fmt(shear.asvPerS, 3)} mm²/mm. Two outer legs Asv/sv = ${fmt(links.outerAsvPerS, 3)} mm²/mm; clause 6.3.6 requires ${fmt(outerRequired, 3)} mm²/mm on those legs.`
      : `${links.text}, Asv/s = ${fmt(links.asvPerS, 3)} mm²/mm; required ${fmt(shear.asvPerS, 3)} mm²/mm. Longitudinal spacing limit ${fmt(links.spacingLimit, 0)} mm.`;
    if (userLinks && !linksPass) {
      const reasons = [];
      if (!shearOk) reasons.push(`Provided Asv/s is less than the required ${fmt(shear.asvPerS, 3)} mm²/mm.`);
      if (!outerOk) reasons.push("The outer legs do not meet the torsion demand at the spacing limit.");
      if (!spacingOk) reasons.push(`Spacing ${fmt(links.spacing, 0)} mm exceeds the limit ${fmt(links.spacingLimit, 0)} mm.`);
      if (!fitOk) reasons.push(links.fitDetail || "The link legs do not satisfy the detailing limits used for the automatic arrangement.");
      linksDetail = `${linksDetail} ${reasons.join(" ")}`;
    }
    passing = pushCheck(checks, {
      id: "links",
      pass: linksPass,
      clause: torsionNeed.active ? "Table 6.2 / 6.3.6" : "Table 6.2 / 9.4",
      detail: linksDetail,
    }) && passing;
  } else if (links) {
    notes.push({
      id: "links-ineffective",
      clause: "6.1.2.5(a)",
      text: "The shear stress is above the limit. The links below cannot make the section adequate.",
    });
  }

  const coverBar = data.cover + (links && links.feasible ? links.diameter : data.linkDia);
  const mainDiameters = [];
  if (tension && tension.feasible) mainDiameters.push(tension.diameter);
  if (compression && compression.feasible) mainDiameters.push(compression.diameter);
  const mainDia = mainDiameters.length ? Math.max(...mainDiameters) : data.tensionBar;
  const mainSource = mainDiameters.length > 1
    ? `the larger main-bar diameter of ${fmt(mainDia, 0)} mm`
    : `the main-bar diameter of ${fmt(mainDia, 0)} mm`;
  passing = pushCheck(checks, {
    id: "cover-bar",
    pass: coverBar + 1e-6 >= mainDia && data.cover + 1e-6 >= data.hagg,
    clause: "4.2.4.1(b)(c)",
    detail: `Cover to the surface of a main bar, c + φv = ${fmt(coverBar, 0)} mm, shall be not less than ${mainSource}. Nominal cover shall also be not less than the aggregate size of ${fmt(data.hagg, 0)} mm.`,
  }) && passing;

  const cover = durabilityCover(data.exposure, data.fcu);
  if (cover.checked && cover.special) {
    notes.push({
      id: "exposure-5",
      clause: "Table 4.2",
      text: "Exposure condition 5 has no general cover value. Consider abrasion separately.",
    });
  } else if (cover.checked && cover.sufficientGrade === false) {
    passing = pushCheck(checks, {
      id: "cover-durability",
      pass: false,
      clause: "Table 4.2",
      detail: `This fcu is below the minimum grade C${cover.minGrade} for exposure condition ${data.exposure}.`,
    });
  } else if (cover.checked && cover.required != null) {
    passing = pushCheck(checks, {
      id: "cover-durability",
      pass: data.cover + 1e-6 >= cover.required,
      clause: "Table 4.2",
      detail: `Condition ${data.exposure}, grade C${cover.gradeUsed}: nominal cover to a beam shall be at least ${cover.required} mm. Provided ${fmt(data.cover, 0)} mm.`,
    }) && passing;
  }

  if (data.span != null && data.span > 0) {
    const factor = data.support === "continuous" ? 2.5 : data.support === "simple" ? 2 : null;
    if (factor && data.span < factor * data.h) {
      passing = pushCheck(checks, {
        id: "deep-beam",
        pass: false,
        clause: "5.2.1.1(a) / 6.1.2.1(a)",
        detail: `The span is less than ${factor} times the overall depth, so the member should be treated as a deep beam. Deep beams are outside clause 6.1.2. See clause 6.9, strut-and-tie (April 2024 amendment).`,
      });
    } else if (factor) {
      passing = pushCheck(checks, {
        id: "deep-beam",
        pass: true,
        clause: "5.2.1.1(a)",
        detail: `l / h = ${fmt(data.span / data.h, 2)}; not a deep beam.`,
      }) && passing;
    }
  } else {
    notes.push({
      id: "span",
      clause: "5.2.1.1(a)",
      text: "Span was not entered, so the deep-beam check was not made.",
    });
  }

  if (data.restraint != null && data.restraint > 0 && flex) {
    const bc = data.b;
    const limit = data.support === "cantilever"
      ? Math.min(25 * bc, (100 * bc * bc) / geom.d)
      : Math.min(60 * bc, (250 * bc * bc) / geom.d);
    passing = pushCheck(checks, {
      id: "lateral",
      pass: data.restraint <= limit + 1e-6,
      clause: "6.1.2.1(d)",
      detail: `Clear distance between lateral restraints ${fmt(data.restraint, 0)} mm; limit ${fmt(limit, 0)} mm.`,
    }) && passing;
  }

  const sides = sideFaceBars(data.h, data.b, data.fy);
  if (sides.required) {
    notes.push({
      id: "side-bars",
      clause: "9.2.1.2",
      text: sides.diameter
        ? `h > 750 mm. Provide ${sides.perSide} no. T${sides.diameter} each side, at not more than 250 mm centres, over 2h/3 from the tension face. Calculated minimum diameter √(sb b / fy) = ${fmt(sides.minDiameter, 1)} mm. This reinforcement is not included in As.`
        : "The required side-face bar diameter exceeds T40.",
    });
    if (sides.required && !sides.feasible) passing = false;
  }

  if (data.fyv !== 250 && data.fyv !== 500) {
    notes.push({
      id: "fyv-grade",
      clause: "Table 3.3",
      text: "Table 3.3 gives reinforcement grades of 250 and 500. The link formulae still use the fyv entered.",
    });
  }

  const service = assessServiceability(data, geom, flex, shear, links, tension, compression);
  for (const check of service.checks) passing = pushCheck(checks, check) && passing;
  notes.push(...service.notes);
  steps.push(...service.steps);

  const result = finish({
    ok: passing && checks.every((check) => check.pass !== false),
    checks,
    notes,
    steps,
    input: data,
    geometry: geom,
    flexure: flex,
    shear,
    limits,
    tension,
    compression: flex && flex.mode === "double" ? compression : null,
    links,
    torsion: service.torsion,
    crack: service.crack,
    deflection: service.deflection,
    sideBars: sides,
    spacingLimit: sMax,
    linkDiameterUsed: linkDia,
  });
  if (provided) result.userProvided = true;
  return result;
}

function sameBars(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (!a.feasible && !b.feasible) return true;
  return a.feasible === b.feasible
    && a.diameter === b.diameter
    && a.countPerLayer === b.countPerLayer
    && a.layers === b.layers;
}

function finish(result) {
  result.ok = result.ok === true && (result.checks || []).every((check) => check.pass !== false);
  return result;
}

function baseNotes() {
  return [
    {
      id: "scope",
      clause: "6.1.2",
      text: "This version covers flexure, shear and torsion of a rectangular section, the surface crack width from equations 7.1 and 7.2, and the span/effective-depth deflection check in clause 7.3.4. Flanged beams, biaxial bending, combined axial force and moment, prestress and strut-and-tie are not included.",
    },
    {
      id: "axial",
      clause: "6.1.2.4(a)",
      text: "If the design axial force exceeds 0.1 fcu times the cross-sectional area, the axial force cannot be ignored and these formulae do not apply.",
    },
    {
      id: "fire",
      clause: "4.3",
      text: "Cover for fire resistance has not been checked. Check the nominal cover against the fire requirement separately.",
    },
    {
      id: "sls",
      clause: "7",
      text: "Crack width uses equations 7.1 and 7.2. Deflection uses the span/effective-depth limits in clause 7.3.4. A curvature calculation under clause 7.3.5 is not carried out: Table 7.6 gives the coefficient K only as diagrams. Bar spacing is also checked with equation 9.1.",
    },
    {
      id: "ductility",
      clause: "9.1 / 9.9",
      text: "A member that does not form part of the lateral-load resisting system need not comply with clause 9.9. Where a beam does form part of that system, critical regions have a minimum of 0.3%, a tension maximum of 2.5%, compression reinforcement not less than half the tension reinforcement, and closer links. This version does not design to clause 9.9. The June 2023 amendment allows one end of a link to be bent through 135° and the other through 90°, alternated along the bar (clause 9.9.1.3(b), Figure 9.6a).",
    },
    {
      id: "curtailment",
      clause: "6.1.2.5(c) / 9.2.1.6",
      text: "vc uses the tension reinforcement provided, and assumes that reinforcement extends at least d beyond the section and is anchored to sections 8 and 9. Curtailment and anchorage at supports are not checked in this version.",
    },
    {
      id: "minor-links",
      clause: "Table 6.2 note 1",
      text: "Where v < 0.5 vc throughout a beam, links may be omitted from a minor member (for example a lintel). This calculation provides minimum links over the full length of a structural beam.",
    },
    {
      id: "shear-near-support",
      clause: "6.1.2.5(g)–(i)",
      text: "Shear enhancement near a support, and the simplification of taking the design shear at a distance d from the face of the support, are not included. Enter the design shear used at the section.",
    },
    {
      id: "bent-up",
      clause: "6.1.2.5(e)",
      text: "Bent-up bars are not used. Links alone may provide the whole of the shear reinforcement required by Table 6.2.",
    },
  ];
}

function buildSteps(steps, data, geom, flex, shear, limits, tension, compression, links, sMax) {
  const add = (group, symbol, value, digits, unit, clause, detail) => {
    steps.push({ group, symbol, value, digits, unit, clause, detail });
  };
  add("Geometry", "d", geom.d, 1, "mm", "6.1.2", `h − c − φv − (centroid of the tension group). For one layer of assumed T${data.tensionBar} bars, the centroid is c + φv + φ/2 from the tension face.`);
  if (flex && flex.mode === "double") {
    add("Geometry", "d′", geom.dPrime, 1, "mm", "6.15", "From the compression face to the centroid of the compression group.");
  }
  if (!flex || flex.K == null) return;
  add("Flexure", "K", flex.K, 4, "", "Eq. 6.7", `${fmt(data.M, 3)} × 10⁶ / (${fmt(data.fcu, 1)} × ${fmt(data.b, 0)} × ${fmt(geom.d, 1)}²)`);
  add("Flexure", "K′", flex.kPrime, 4, "", flex.redistribution && flex.redistribution.exceeds ? "Eq. 6.9" : "Eq. 6.8", flex.redistribution && flex.redistribution.exceeds ? `βb = ${fmt(flex.redistribution.betaB, 3)}` : "Redistribution not exceeding 10%");
  add("Flexure", "z", flex.z, 1, "mm", flex.mode === "double" ? "Eq. 6.13" : "Eq. 6.10", `not greater than 0.95d = ${fmt(0.95 * geom.d, 1)} mm${flex.zCapped ? " (capped)" : ""}`);
  add("Flexure", "x", flex.x, 1, "mm", flex.mode === "double" ? "Eq. 6.14" : "Eq. 6.11", `(d − z) / ${fmt(flex.sDivisor, 2)}; limit ${fmt(flex.xLimit, 1)} mm`);
  if (flex.As != null) {
    add("Flexure", "As", flex.As, 0, "mm²", "Eq. 6.12", `M / (0.87 fy z); 0.87 fy = ${fmt(flex.fyd, 1)} N/mm²`);
  }
  if (flex.mode === "double" && flex.AsPrime != null) {
    add("Flexure", "εcu", flex.epsilonCu, 5, "", "Figure 3.8 note 3", data.fcu <= 60 ? "fcu ≤ 60, εcu = 0.0035" : "fcu > 60, εcu = 0.0035 − 0.00006√(fcu − 60)");
    add("Flexure", "fs′", flex.fsPrime, 1, "N/mm²", "Figure 3.9", flex.compressionYields
      ? `d′/x = ${fmt(geom.dPrime / flex.x, 3)} ≤ ${fmt(flex.yieldLimit, 3)}, taken as 0.87 fy`
      : `d′/x = ${fmt(geom.dPrime / flex.x, 3)} > ${fmt(flex.yieldLimit, 3)}, fs′ = Es εs′ = ${fmt(flex.fsPrime, 1)}`);
    add("Flexure", "As′", flex.AsPrime, 0, "mm²", "Eq. 6.15", flex.compressionYields
      ? "(K − K′) fcu b d² / (0.87 fy (d − d′))"
      : "(K − K′) fcu b d² / (fs′ (d − d′)); the tension reinforcement still balances that force at 0.87 fy");
  }
  if (limits.applicable) {
    add("Reinforcement limits", "As,min", limits.AsMin, 0, "mm²", "Table 9.1", `${data.fy === 250 ? "0.24" : "0.13"}% × αmin × bh; αmin = max(1, 40 fcu^(2/3) / fy) = ${fmt(limits.alpha, 3)}`);
    add("Reinforcement limits", "As,max", limits.AsMax, 0, "mm²", "9.2.1.3", "4% × bh");
  }
  add("Crack spacing", "s,max", sMax, 0, "mm", "Eq. 9.1", `min(70000 βb / fy, 300). βb = ${fmt((flex.redistribution && flex.redistribution.spacingBeta) || 1, 3)}`);
  if (!shear) return;
  add("Shear", "v", shear.v, 3, "N/mm²", "Eq. 6.19", `${fmt(data.V, 2)} × 10³ / (${fmt(data.b, 0)} × ${fmt(geom.d, 1)})`);
  add("Shear", "vc", shear.vc, 3, "N/mm²", "Table 6.3", shearClause(shear));
  add("Shear", "vmax", shear.vmax, 3, "N/mm²", "6.1.2.5(a)", `min(0.8√fcu, 7.0) = min(${fmt(0.8 * Math.sqrt(data.fcu), 3)}, 7)`);
  add("Shear", "vr", shear.vr, 3, "N/mm²", "Table 6.2 note 2", data.fcu <= 40 ? "fcu ≤ 40, vr = 0.4" : "0.4 (fcu/40)^(2/3), with fcu not greater than 80");
  add("Shear", "Asv/s", shear.asvPerS, 3, "mm²/mm", shear.region === "design" ? "Table 6.2" : "Table 6.2 / eq. 9.4", shear.region === "design"
    ? `bv (v − vc) / (0.87 fyv) = ${fmt(shear.asvPerS, 3)}, greater than the minimum links ${fmt(shear.asvPerSMin, 3)}`
    : `Minimum links vr bv / (0.87 fyv) = ${fmt(shear.asvPerSMin, 3)} (v does not exceed vc + vr)`);
  if (tension && tension.feasible) {
    add("Provided", "Tension", tension.area, 0, "mm²", "8.2 / 9.2.1.4", tension.text);
  }
  if (compression && compression.feasible) {
    add("Provided", "Compression", compression.area, 0, "mm²", "Eq. 6.15 / Table 9.1", compression.text);
  }
  if (links && links.feasible) {
    const note = links.userSpecified
      ? `${links.text}.`
      : `${links.text}. Spacing is the largest 25 mm multiple not exceeding the code limit, not a conventional detailing spacing.`;
    add("Provided", "Links", links.asvPerS, 3, "mm²/mm", "6.1.2.5(d) / 9.2.2", note);
  }
}

function shearClause(shear) {
  const c = shear.concrete;
  const parts = [
    `100As/(bv d) = ${fmt(c.ratio, 3)}, using ${fmt(c.ratioUsed, 3)}`,
    `(400/d)^(1/4) = ${fmt(c.sizeRaw, 3)}, using ${fmt(c.size, 3)}`,
    `γm = 1.25`,
  ];
  if (c.fcuFactor !== 1) parts.push(`(fcu/25)^(1/3) = ${fmt(c.fcuFactor, 3)}, using fcu = ${fmt(c.fcuUsed, 0)}`);
  else parts.push("fcu ≤ 25; Table 6.3 note 3 does not reduce the tabulated vc");
  return parts.join("; ");
}

function fmt(value, digits) {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

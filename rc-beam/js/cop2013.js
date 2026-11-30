/**
 * Rectangular reinforced-concrete beam, flexure and shear.
 * Code of Practice for Structural Use of Concrete 2013 (2020 Edition),
 * Buildings Department, HKSARG, incorporating the February 2022, June 2023
 * and April 2024 amendments. Clause numbers below are citations only.
 */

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
  if (exp === 5) return { checked: true, special: true, clause: "表 4.2" };
  const rows = COVER_TABLE[exp];
  if (!rows) return { checked: false };
  const eligible = rows.filter((row) => fcu + 1e-9 >= row.grade);
  if (eligible.length === 0) {
    return {
      checked: true,
      sufficientGrade: false,
      minGrade: rows[0].grade,
      clause: "表 4.2",
    };
  }
  const chosen = eligible[eligible.length - 1];
  return {
    checked: true,
    sufficientGrade: true,
    required: chosen.cover,
    gradeUsed: chosen.grade,
    clause: "表 4.2",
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
  if (!bars || !bars.feasible) return "未能排列";
  const layerText = bars.layers === 1 ? "單層" : `${bars.layers} 層，每層 ${bars.countPerLayer} 支`;
  const total = bars.countPerLayer * bars.layers;
  return `${total}T${bars.diameter}（${layerText}）`;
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
      const sFromArea = providedArea / asvPerS;
      const choices = practicalSpacings(Math.min(spacingLimit, sFromArea));
      if (choices.length === 0) continue;
      const spacing = choices[choices.length - 1];
      const candidate = {
        feasible: true,
        diameter,
        legs,
        spacing,
        spacingLimit,
        limitNotes,
        area: providedArea,
        asvPerS: providedArea / spacing,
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
  if (!links || !links.feasible) return "未能配箍";
  return `${links.legs} 肢 T${links.diameter} @ ${links.spacing} mm`;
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
export function designBeam(input) {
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
    betaB: input.betaB === "" || input.betaB === undefined || input.betaB === null ? null : Number(input.betaB),
    exposure: input.exposure === "" || input.exposure === undefined ? 1 : Number(input.exposure),
    span: input.span === "" || input.span === undefined || input.span === null ? null : Number(input.span),
    support: input.support || "simple",
    restraint: input.restraint === "" || input.restraint === undefined || input.restraint === null ? null : Number(input.restraint),
  };

  if (data.betaB !== null && !(data.betaB > 0)) {
    pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.6",
      detail: "βb 須大於 0 且不大於 1。",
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
      detail: "fcu 須在守則矩形截面公式適用範圍內（不大於 100 N/mm²）。",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }
  if (!redist.ok && (redist.code === "beta-range" || redist.code === "beta-xi")) {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.6",
      detail: "βb 須大於 0 且不大於 1。調幅超過 10% 時，式 6.4 或 6.5 的中和軸限值亦須為正值。",
    });
    return finish({ ok: false, checks, notes, steps, input: data });
  }
  if (!redist.ok && redist.code === "beta-high-fcu") {
    pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.3",
      detail: "70 < fcu ≤ 100 N/mm² 時不得作彎矩調幅。",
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

  for (let iter = 0; iter < 8; iter += 1) {
    geom = depthsFromState(data, linkDia, tension, compression);
    if (!(geom.d > 20) || geom.dPrime >= geom.d) {
      return finish({
        ok: false,
        code: "geometry",
        checks: checks.concat([{
          id: "geometry",
          pass: false,
          clause: "6.1.2.4",
          detail: "保護層、箍筋或鋼筋直徑使有效深度不足。",
        }]),
        notes,
        steps,
        input: data,
        geometry: geom,
      });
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
    if (flex.code === "d-prime" || flex.As == null) break;

    const asTarget = limits.applicable ? Math.max(flex.As, limits.AsMin) : flex.As;
    const sMax = crackSpacingLimit(data.fy, redist.spacingBeta || 1);
    const otherInner = flex.mode === "double" ? geom.compressionInner : 0;
    const nextTension = selectLongitudinal({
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
      nextCompression = selectLongitudinal({
        AsTarget: aspTarget,
        b: data.b,
        h: data.h,
        cover: data.cover,
        linkDia,
        hagg: data.hagg,
        sMax: Infinity,
        preferredDiameter: data.compressionBar,
        otherInner: nextTension.feasible ? nextTension.face.inner : geom.tensionInner,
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
    const nextLinks = selectLinks({
      b: data.b,
      d: trialGeom.d,
      cover: data.cover,
      asvPerS: shear.asvPerS,
      tension: nextTension.feasible ? nextTension : { diameter: data.tensionBar, countPerLayer: 2 },
      compression: nextCompression && nextCompression.feasible ? nextCompression : null,
      preferredDiameter: data.linkDia,
      largestLongitudinal: largestBar,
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
  if (!links || !links.feasible) {
    links = selectLinks({
      b: data.b,
      d: geom.d,
      cover: data.cover,
      asvPerS: shear.asvPerS,
      tension: tension && tension.feasible ? tension : { diameter: data.tensionBar, countPerLayer: 2 },
      compression: compression && compression.feasible ? compression : null,
      preferredDiameter: linkDia,
      largestLongitudinal: tension && tension.feasible ? tension.diameter : data.tensionBar,
    });
  }

  const sMax = crackSpacingLimit(data.fy, (flex.redistribution && flex.redistribution.spacingBeta) || 1);
  buildSteps(steps, data, geom, flex, shear, limits, tension, compression, links, sMax);

  if (!redist.ok && redist.code === "beta-30") {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "5.2.9.1",
      detail: "任何截面的抵抗彎矩不得少於該截面彈性最大彎矩的 70%（βb ≥ 0.7）。",
    });
  } else if (redist.ok && redist.exceeds && data.fcu > 70) {
    passing = pushCheck(checks, {
      id: "beta",
      pass: false,
      clause: "6.3",
      detail: "70 < fcu ≤ 100 N/mm² 時不得作彎矩調幅。",
    });
  } else {
    const betaDetail = redist.entered
      ? `βb = ${fmt(redist.betaB, 3)}。${redist.exceeds ? "調幅超過 10%，K′ 按式 6.9。" : "調幅不超過 10%，K′ 按式 6.8。"}`
      : "未輸入 βb，按調幅不超過 10%（式 6.8）。裂縫淨距式 9.1 取 βb = 1.0。";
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
      text: "高度超過四層且由構架提供側向穩定時，調幅限於 10%。本計算不會自動套用該限制。",
    });
  }

  if (flex && flex.x != null) {
    passing = pushCheck(checks, {
      id: "x-limit",
      pass: flex.x <= flex.xLimit + 0.05,
      clause: redist.exceeds ? (data.fcu <= 45 ? "6.4" : "6.5") : (data.fcu <= 45 ? "6.1" : data.fcu <= 70 ? "6.2" : "6.3"),
      detail: `x = ${fmt(flex.x, 1)} mm，限值 ${fmt(flex.xLimit, 1)} mm。`,
    }) && passing;
    passing = pushCheck(checks, {
      id: "z-limit",
      pass: flex.z <= 0.95 * geom.d + 0.05,
      clause: "6.1.2.4(a)(v)",
      detail: `z = ${fmt(flex.z, 1)} mm，0.95d = ${fmt(0.95 * geom.d, 1)} mm。`,
    }) && passing;
  }

  if (flex && flex.code === "d-prime") {
    passing = pushCheck(checks, {
      id: "d-prime",
      pass: false,
      clause: "6.1.2.4(c)",
      detail: "受壓鋼筋不在受壓區（d′ ≥ x），式 6.15 不適用。請加大截面或減小保護層。",
    });
  }

  if (flex && flex.As != null) {
    const asProv = tension && tension.feasible ? tension.area : 0;
    if (limits.applicable) {
      passing = pushCheck(checks, {
        id: "as-min",
        pass: asProv + 1e-6 >= limits.AsMin,
        clause: "表 9.1",
        detail: `As,min = ${fmt(limits.AsMin, 0)} mm²（αmin = ${fmt(limits.alpha, 3)}）。實配 ${fmt(asProv, 0)} mm²。`,
      }) && passing;
    } else {
      passing = pushCheck(checks, {
        id: "as-min",
        pass: false,
        clause: "表 9.1",
        detail: "表 9.1 只列出 fy = 250 及 500 N/mm²。未能核定最小縱向鋼筋。",
      });
    }
    passing = pushCheck(checks, {
      id: "as-max",
      pass: flex.As <= limits.AsMax + 1e-6 && asProv <= limits.AsMax + 1e-6,
      clause: "9.2.1.3",
      detail: `受拉鋼筋不得超過 4% × bh = ${fmt(limits.AsMax, 0)} mm²。需要 ${fmt(flex.As, 0)} mm²。`,
    }) && passing;
  }

  if (flex && flex.mode === "double" && flex.AsPrime != null && limits.AsPrimeMin != null) {
    const aspProv = compression && compression.feasible ? compression.area : 0;
    passing = pushCheck(checks, {
      id: "as-prime-min",
      pass: aspProv + 1e-6 >= Math.max(flex.AsPrime, limits.AsPrimeMin),
      clause: "表 9.1",
      detail: `受壓鋼筋按式 6.15 需要 ${fmt(flex.AsPrime, 0)} mm²，矩形樑簡化最小為 0.2% × bh = ${fmt(limits.AsPrimeMin, 0)} mm²。`,
    }) && passing;
    passing = pushCheck(checks, {
      id: "as-prime-max",
      pass: flex.AsPrime <= limits.AsPrimeMax + 1e-6 && aspProv <= limits.AsPrimeMax + 1e-6,
      clause: "9.2.1.3",
      detail: `受壓鋼筋不得超過 4% × bh = ${fmt(limits.AsPrimeMax, 0)} mm²。`,
    }) && passing;
  }

  if (tension && !tension.feasible) {
    passing = pushCheck(checks, {
      id: "tension-fit",
      pass: false,
      clause: "8.2 / 9.2.1.4",
      detail: "在淨距及最大間距限制下，未能排入所需受拉鋼筋。",
    });
  } else if (tension && tension.feasible) {
    passing = pushCheck(checks, {
      id: "tension-fit",
      pass: true,
      clause: "8.2 / 9.2.1.4",
      detail: `${tension.text}，As = ${fmt(tension.area, 0)} mm²。${tension.clear == null ? "" : `水平淨距 ${fmt(tension.clear, 1)} mm（最小 ${fmt(tension.gapMin, 0)} mm，最大 ${fmt(sMax, 0)} mm）。`}`,
    }) && passing;
    const lapLimit = 0.4 * data.b;
    if (tension.lapDiameterSum > lapLimit + 1e-6) {
      notes.push({
        id: "lap-tension",
        clause: "9.2.1.3",
        text: `此層受拉鋼筋直徑之和 ${fmt(tension.lapDiameterSum, 0)} mm，超過闊度的 40%（${fmt(lapLimit, 0)} mm）。該層不可在同一截面搭接。`,
      });
    }
  }

  if (flex && flex.mode === "double") {
    if (!compression || !compression.feasible) {
      passing = pushCheck(checks, {
        id: "compression-fit",
        pass: false,
        clause: "8.2",
        detail: "未能排入所需受壓鋼筋。",
      });
    } else {
      passing = pushCheck(checks, {
        id: "compression-fit",
        pass: true,
        clause: "8.2 / 9.2.1.9",
        detail: `${compression.text}，As′ = ${fmt(compression.area, 0)} mm²。`,
      }) && passing;
    }
  }

  if (shear) {
    passing = pushCheck(checks, {
      id: "v-max",
      pass: shear.v <= shear.vmax + 1e-6,
      clause: "6.1.2.5(a)",
      detail: `v = ${fmt(shear.v, 3)} N/mm²，上限 min(0.8√fcu, 7.0) = ${fmt(shear.vmax, 3)} N/mm²。超過上限時，增加箍筋不能補救。`,
    }) && passing;
  }

  if (!links || !links.feasible) {
    passing = pushCheck(checks, {
      id: "links",
      pass: false,
      clause: "表 6.2 / 9.2.2",
      detail: "在間距及肢距限制下，未能以 T10–T25 配出所需箍筋。",
    });
  } else if (shear && shear.v <= shear.vmax + 1e-6) {
    passing = pushCheck(checks, {
      id: "links",
      pass: links.asvPerS + 1e-9 >= shear.asvPerS,
      clause: "表 6.2 / 9.4",
      detail: `${links.text}，Asv/s = ${fmt(links.asvPerS, 3)} mm²/mm，需要 ${fmt(shear.asvPerS, 3)} mm²/mm。縱向間距上限 ${fmt(links.spacingLimit, 0)} mm。`,
    }) && passing;
  } else if (links) {
    notes.push({
      id: "links-ineffective",
      clause: "6.1.2.5(a)",
      text: "剪應力已超過上限，下列箍筋不能使截面合格。",
    });
  }

  const coverBar = data.cover + (links && links.feasible ? links.diameter : data.linkDia);
  const mainDia = tension && tension.feasible ? tension.diameter : data.tensionBar;
  passing = pushCheck(checks, {
    id: "cover-bar",
    pass: coverBar + 1e-6 >= mainDia && data.cover + 1e-6 >= data.hagg,
    clause: "4.2.4.1(b)(c)",
    detail: `主筋表面保護層 c + φv = ${fmt(coverBar, 0)} mm，須不小於主筋直徑 ${mainDia} mm；名義保護層亦須不小於骨料粒徑 ${fmt(data.hagg, 0)} mm。`,
  }) && passing;

  const cover = durabilityCover(data.exposure, data.fcu);
  if (cover.checked && cover.special) {
    notes.push({
      id: "exposure-5",
      clause: "表 4.2",
      text: "暴露情況 5 沒有通用保護層數值，須另按磨耗考慮。",
    });
  } else if (cover.checked && cover.sufficientGrade === false) {
    passing = pushCheck(checks, {
      id: "cover-durability",
      pass: false,
      clause: "表 4.2",
      detail: `此 fcu 低於暴露情況 ${data.exposure} 的最低等級 C${cover.minGrade}。`,
    });
  } else if (cover.checked && cover.required != null) {
    passing = pushCheck(checks, {
      id: "cover-durability",
      pass: data.cover + 1e-6 >= cover.required,
      clause: "表 4.2",
      detail: `情況 ${data.exposure}、按 C${cover.gradeUsed}，樑的名義保護層須 ≥ ${cover.required} mm。現為 ${fmt(data.cover, 0)} mm。`,
    }) && passing;
  }

  if (data.span != null && data.span > 0) {
    const factor = data.support === "continuous" ? 2.5 : data.support === "simple" ? 2 : null;
    if (factor && data.span < factor * data.h) {
      passing = pushCheck(checks, {
        id: "deep-beam",
        pass: false,
        clause: "5.2.1.1(a) / 6.1.2.1(a)",
        detail: `跨度小於 ${factor} 倍總深度，應作為深樑。深樑不在第 6.1.2 條範圍，可參考第 6.9 條壓桿–拉桿（2024 年 4 月修訂）。`,
      });
    } else if (factor) {
      passing = pushCheck(checks, {
        id: "deep-beam",
        pass: true,
        clause: "5.2.1.1(a)",
        detail: `l / h = ${fmt(data.span / data.h, 2)}，不屬深樑。`,
      }) && passing;
    }
  } else {
    notes.push({
      id: "span",
      clause: "5.2.1.1(a)",
      text: "未輸入跨度，未判斷深樑。",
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
      detail: `側向約束淨距 ${fmt(data.restraint, 0)} mm，上限 ${fmt(limit, 0)} mm。`,
    }) && passing;
  }

  const sides = sideFaceBars(data.h, data.b, data.fy);
  if (sides.required) {
    notes.push({
      id: "side-bars",
      clause: "9.2.1.2",
      text: sides.diameter
        ? `h > 750 mm，每側建議 ${sides.perSide} 支 T${sides.diameter}，間距不超過 250 mm，分佈於由受拉面起計 2h/3。計算直徑下限 √(sb b / fy) = ${fmt(sides.minDiameter, 1)} mm。此鋼筋未計入 As。`
        : "側面鋼筋所需直徑超過 T40。",
    });
    if (sides.required && !sides.feasible) passing = false;
  }

  if (data.fyv !== 250 && data.fyv !== 500) {
    notes.push({
      id: "fyv-grade",
      clause: "表 3.3",
      text: "表 3.3 的鋼筋等級為 250 及 500。箍筋公式仍按輸入的 fyv 計算。",
    });
  }

  return finish({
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
    sideBars: sides,
    spacingLimit: sMax,
    linkDiameterUsed: linkDia,
  });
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
      text: "本版只做矩形截面受彎及受剪。翼緣樑、扭力、雙軸彎曲、軸力與彎矩共同作用、預力、壓桿–拉桿、撓度及裂縫寬度直接計算均未包括。",
    },
    {
      id: "axial",
      clause: "6.1.2.4(a)",
      text: "若設計軸力超過 0.1 fcu 乘截面面積，不可忽略軸力，本版公式不適用。",
    },
    {
      id: "fire",
      clause: "4.3",
      text: "防火保護層未核對，須另按耐火要求檢查名義保護層。",
    },
    {
      id: "sls",
      clause: "7",
      text: "撓度及裂縫寬度的直接計算未包括。受拉鋼筋最大淨距已按式 9.1 檢查。",
    },
    {
      id: "ductility",
      clause: "9.1 / 9.9",
      text: "不參與抗側力系統的構件可不符合第 9.9 條。若樑參與抗側力系統，臨界區另有最低 0.3%、受拉上限 2.5%、受壓不少於受拉一半，以及較密箍筋。本版不進行第 9.9 條設計。2023 年 6 月修訂允許箍筋一端 135°、另一端 90° 並沿縱筋交替（第 9.9.1.3(b) 條、圖 9.6a）。",
    },
    {
      id: "curtailment",
      clause: "6.1.2.5(c) / 9.2.1.6",
      text: "vc 用實配受拉鋼筋，並假設該鋼筋在計算截面以外延伸至少 d，且錨固符合第 8 及 9 節。截斷及支座錨固未在本版核算。",
    },
    {
      id: "minor-links",
      clause: "表 6.2 註 1",
      text: "全樑 v < 0.5 vc 時，次要構件（例如過樑）可免箍筋。本計算按結構樑全長提供最少箍筋。",
    },
    {
      id: "shear-near-support",
      clause: "6.1.2.5(g)–(i)",
      text: "支座附近的剪力增強及「距支座面 d 處」的簡化算法未包括。請輸入該截面實際採用的設計剪力。",
    },
    {
      id: "bent-up",
      clause: "6.1.2.5(e)",
      text: "彎起鋼筋未採用。箍筋可單獨提供表 6.2 所需的全部剪力鋼筋。",
    },
  ];
}

function buildSteps(steps, data, geom, flex, shear, limits, tension, compression, links, sMax) {
  const add = (group, symbol, value, digits, unit, clause, detail) => {
    steps.push({ group, symbol, value, digits, unit, clause, detail });
  };
  add("幾何", "d", geom.d, 1, "mm", "6.1.2", `h − c − φv − （受拉鋼筋組形心）。單層假設筋 T${data.tensionBar} 時，形心距受拉面 c + φv + φ/2。`);
  if (flex && flex.mode === "double") {
    add("幾何", "d′", geom.dPrime, 1, "mm", "6.15", "由受壓面計至受壓鋼筋組形心。");
  }
  if (!flex || flex.K == null) return;
  add("彎矩", "K", flex.K, 4, "", "式 6.7", `${fmt(data.M, 3)} × 10⁶ / (${fmt(data.fcu, 1)} × ${fmt(data.b, 0)} × ${fmt(geom.d, 1)}²)`);
  add("彎矩", "K′", flex.kPrime, 4, "", flex.redistribution && flex.redistribution.exceeds ? "式 6.9" : "式 6.8", flex.redistribution && flex.redistribution.exceeds ? `βb = ${fmt(flex.redistribution.betaB, 3)}` : "調幅不超過 10%");
  add("彎矩", "z", flex.z, 1, "mm", flex.mode === "double" ? "式 6.13" : "式 6.10", `不大於 0.95d = ${fmt(0.95 * geom.d, 1)} mm${flex.zCapped ? "（已封頂）" : ""}`);
  add("彎矩", "x", flex.x, 1, "mm", flex.mode === "double" ? "式 6.14" : "式 6.11", `(d − z) / ${fmt(flex.sDivisor, 2)}；限值 ${fmt(flex.xLimit, 1)} mm`);
  if (flex.As != null) {
    add("彎矩", "As", flex.As, 0, "mm²", "式 6.12", `M / (0.87 fy z)，0.87 fy = ${fmt(flex.fyd, 1)} N/mm²`);
  }
  if (flex.mode === "double" && flex.AsPrime != null) {
    add("彎矩", "εcu", flex.epsilonCu, 5, "", "圖 3.8 註 3", data.fcu <= 60 ? "fcu ≤ 60，εcu = 0.0035" : "fcu > 60，εcu = 0.0035 − 0.00006√(fcu − 60)");
    add("彎矩", "fs′", flex.fsPrime, 1, "N/mm²", "圖 3.9", flex.compressionYields
      ? `d′/x = ${fmt(geom.dPrime / flex.x, 3)} ≤ ${fmt(flex.yieldLimit, 3)}，取 0.87 fy`
      : `d′/x = ${fmt(geom.dPrime / flex.x, 3)} > ${fmt(flex.yieldLimit, 3)}，fs′ = Es εs′ = ${fmt(flex.fsPrime, 1)}`);
    add("彎矩", "As′", flex.AsPrime, 0, "mm²", "式 6.15", flex.compressionYields
      ? "(K − K′) fcu b d² / (0.87 fy (d − d′))"
      : "(K − K′) fcu b d² / (fs′ (d − d′))；受拉鋼筋仍以 0.87 fy 平衡該壓力");
  }
  if (limits.applicable) {
    add("配筋限值", "As,min", limits.AsMin, 0, "mm²", "表 9.1", `${data.fy === 250 ? "0.24" : "0.13"}% × αmin × bh，αmin = max(1, 40 fcu^(2/3) / fy) = ${fmt(limits.alpha, 3)}`);
    add("配筋限值", "As,max", limits.AsMax, 0, "mm²", "9.2.1.3", "4% × bh");
  }
  add("裂縫間距", "s,max", sMax, 0, "mm", "式 9.1", `min(70000 βb / fy, 300)。βb = ${fmt((flex.redistribution && flex.redistribution.spacingBeta) || 1, 3)}`);
  if (!shear) return;
  add("剪力", "v", shear.v, 3, "N/mm²", "式 6.19", `${fmt(data.V, 2)} × 10³ / (${fmt(data.b, 0)} × ${fmt(geom.d, 1)})`);
  add("剪力", "vc", shear.vc, 3, "N/mm²", "表 6.3", shearClause(shear));
  add("剪力", "vmax", shear.vmax, 3, "N/mm²", "6.1.2.5(a)", `min(0.8√fcu, 7.0) = min(${fmt(0.8 * Math.sqrt(data.fcu), 3)}, 7)`);
  add("剪力", "vr", shear.vr, 3, "N/mm²", "表 6.2 註 2", data.fcu <= 40 ? "fcu ≤ 40，vr = 0.4" : `0.4 (fcu/40)^(2/3)，fcu 不大於 80`);
  add("剪力", "Asv/s", shear.asvPerS, 3, "mm²/mm", shear.region === "design" ? "表 6.2" : "表 6.2 / 式 9.4", shear.region === "design"
    ? `bv (v − vc) / (0.87 fyv) = ${fmt(shear.asvPerS, 3)}，大於最少箍筋 ${fmt(shear.asvPerSMin, 3)}`
    : `最少箍筋 vr bv / (0.87 fyv) = ${fmt(shear.asvPerSMin, 3)}（v 未超過 vc + vr）`);
  if (tension && tension.feasible) {
    add("建議", "受拉", tension.area, 0, "mm²", "8.2 / 9.2.1.4", tension.text);
  }
  if (compression && compression.feasible) {
    add("建議", "受壓", compression.area, 0, "mm²", "式 6.15 / 表 9.1", compression.text);
  }
  if (links && links.feasible) {
    add("建議", "箍筋", links.asvPerS, 3, "mm²/mm", "6.1.2.5(d) / 9.2.2", `${links.text}。間距取不大於守則上限的 25 mm 倍數，不是構造慣用間距。`);
  }
}

function shearClause(shear) {
  const c = shear.concrete;
  const parts = [
    `100As/(bv d) = ${fmt(c.ratio, 3)}，採用 ${fmt(c.ratioUsed, 3)}`,
    `(400/d)^(1/4) = ${fmt(c.sizeRaw, 3)}，採用 ${fmt(c.size, 3)}`,
    `γm = 1.25`,
  ];
  if (c.fcuFactor !== 1) parts.push(`(fcu/25)^(1/3) = ${fmt(c.fcuFactor, 3)}，fcu 採用 ${fmt(c.fcuUsed, 0)}`);
  else parts.push("fcu ≤ 25，表 6.3 註 3 不折減表列 vc");
  return parts.join("；");
}

function fmt(value, digits) {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

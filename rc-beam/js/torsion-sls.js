/**
 * Torsion, surface crack width and span/effective-depth deflection for a
 * rectangular beam.
 *
 * Code of Practice for Structural Use of Concrete 2013 (2020 Edition).
 * The February 2022, June 2023 and April 2024 amendments were checked:
 * none of them replaces clauses 6.3, 7.2 or 7.3.4. Clause numbers below
 * are citations. Equations are implemented from those clauses, not copied.
 */

const BAR_DIAMETERS = [10, 12, 16, 20, 25, 32, 40];

function barArea(diameter) {
  return (Math.PI * diameter * diameter) / 4;
}

/** Equation 3.1. Returns the short-term modulus in kN/mm² (Table 3.2, general use). */
export function elasticModulus(fcu) {
  return 3.46 * Math.sqrt(fcu) + 3.21;
}

/**
 * Table 6.17, note. The tabulated grades are the rounded form of these equations.
 * vt,min = 0.067√fcu ≤ 0.6 N/mm². vtu = 0.8√fcu ≤ 7.0 N/mm².
 */
export function torsionStressLimits(fcu) {
  return {
    vtMin: Math.min(0.067 * Math.sqrt(fcu), 0.6),
    vtu: Math.min(0.8 * Math.sqrt(fcu), 7),
  };
}

/**
 * Equation 6.65. T is the ultimate torsional moment in kNm.
 * hmax and hmin are the overall section dimensions in mm.
 * vt is in N/mm².
 */
export function torsionalShearStress(b, h, T) {
  const hmax = Math.max(b, h);
  const hmin = Math.min(b, h);
  const torque = T * 1e6;
  const vt = (2 * torque) / (hmin * hmin * (hmax - hmin / 3));
  return { vt, hmax, hmin };
}

/** Clause 6.3.6. x1 is the smaller centre-to-centre link dimension, y1 the larger. */
export function linkCentreDimensions(b, h, cover, linkDia) {
  const across = b - 2 * cover - linkDia;
  const down = h - 2 * cover - linkDia;
  return { x1: Math.min(across, down), y1: Math.max(across, down) };
}

/**
 * Equations 6.67 and 6.3.7.
 * Asv/sv is the required area of the two outer legs per mm.
 * sv must not exceed the least of x1, y1/2 and 200 mm.
 * fy and fyv are not taken greater than 500 N/mm² (clause 6.3.6 note).
 */
export function torsionLinkDemand({ T, x1, y1, fy, fyv }) {
  const fyUse = Math.min(fy, 500);
  const fyvUse = Math.min(fyv, 500);
  const torque = T * 1e6;
  const asvPerS = torque / (0.8 * x1 * y1 * 0.87 * fyvUse);
  const spacingLimit = Math.min(x1, y1 / 2, 200);
  return { asvPerS, spacingLimit, fyUse, fyvUse };
}

/** Equation 6.68, using the link Asv/sv actually provided. */
export function torsionLongitudinalArea(asvPerS, x1, y1, fy, fyv) {
  const fyUse = Math.min(fy, 500);
  const fyvUse = Math.min(fyv, 500);
  return (asvPerS * fyvUse * (x1 + y1)) / fyUse;
}

/**
 * Clause 6.3.8. At least four bars, one in each corner. Clear distance
 * between those bars not greater than 300 mm.
 */
export function torsionBarCount(x1, y1) {
  const extraLong = Math.max(0, Math.ceil(y1 / 300) - 1);
  const extraShort = Math.max(0, Math.ceil(x1 / 300) - 1);
  return 4 + 2 * extraLong + 2 * extraShort;
}

export function suggestTorsionBars(area, x1, y1) {
  const count = torsionBarCount(x1, y1);
  for (const diameter of BAR_DIAMETERS) {
    const provided = count * barArea(diameter);
    if (provided + 1e-6 >= area) {
      return { feasible: true, count, diameter, area: provided, required: area };
    }
  }
  return { feasible: false, count, diameter: null, area: 0, required: area };
}

/**
 * Table 7.4 note 2.
 * fs = (2 fy / 3) (As,req / As,prov) / βb.
 * When βb is not entered this calculator uses βb = 1, the same value clause
 * 9.1 is given in that case. fy here is the characteristic strength.
 */
export function estimatedServiceStress(fy, asRequired, asProvided, betaB) {
  const beta = betaB == null || !(betaB > 0) ? 1 : betaB;
  return ((2 * fy) / 3) * (asRequired / asProvided) / beta;
}

/**
 * Elastic cracked transformed section.
 * Clause 7.2.3: for crack-width strains, Ec is half the instantaneous value
 * from equation 3.1. Es = 200 kN/mm² (clause 7.3.6).
 * Compression steel, if any, is included with the transformed area (m − 1)As′.
 */
export function crackedSection({ b, d, dPrime = 0, As, AsPrime = 0, fcu }) {
  const ecHalf = 0.5 * elasticModulus(fcu);
  const es = 200;
  const modular = es / ecHalf;
  const tension = modular * As;
  const compression = Math.max(modular - 1, 0) * Math.max(AsPrime, 0);
  const A = b / 2;
  const B = compression + tension;
  const C = -(compression * Math.max(dPrime, 0) + tension * d);
  const x = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  return { x, modular, ecHalf, es };
}

/**
 * Service stress in the tension steel from a service moment, on the cracked
 * section of crackedSection(). Ms is in kNm. The concrete compression is
 * triangular; compression steel is elastic.
 */
export function serviceStressFromMoment({ Ms, b, d, dPrime = 0, x, As, AsPrime = 0, modular }) {
  const leverConcrete = d - x / 3;
  const concrete = (b * x * x * leverConcrete) / (2 * modular * (d - x));
  let steel = 0;
  if (AsPrime > 0 && x > dPrime) {
    steel = AsPrime * ((x - dPrime) / (d - x)) * (d - dPrime);
  }
  return (Ms * 1e6) / (concrete + steel);
}

/**
 * Equations 7.1 and 7.2.
 * Equation 7.2 is the rectangular-section approximation the Code gives for
 * the tension stiffening in clause 7.3.6(a). The leading 1 is 1 N/mm².
 * A negative εm means the section is uncracked at that point (clause 7.2.3).
 * Width is returned in mm.
 */
export function crackWidthAt({ b, h, d, x, As, fs, aPrime, acr, cmin }) {
  const es = 200000;
  const eps1 = (fs / es) * ((aPrime - x) / (d - x));
  const stiffening = (b * (h - x) * (aPrime - x)) / (3 * es * As * (d - x));
  const epsM = eps1 - stiffening;
  if (!(epsM > 0)) return { width: 0, uncracked: true, eps1, epsM };
  const denom = 1 + (2 * (acr - cmin)) / (h - x);
  return { width: (3 * acr * epsM) / denom, uncracked: false, eps1, epsM };
}

function barCentres(b, coverToCentre, diameter, count) {
  if (count <= 1) return [b / 2];
  const x0 = coverToCentre;
  const x1 = b - coverToCentre;
  return Array.from({ length: count }, (_, index) => x0 + ((x1 - x0) * index) / (count - 1));
}

/**
 * Design surface crack width: the larger value from equation 7.1 at the soffit
 * under a bar, the soffit between bars, and the side face at bar level.
 * cmin is the cover to the surface of the tension steel (clause 7.2.3).
 * Limit is Table 7.1: 0.3 mm for a reinforced building member in exposure
 * conditions 1 to 4, 0.2 mm for a water-retaining structure.
 */
export function designCrackWidth({
  b,
  h,
  d,
  x,
  As,
  fs,
  fy,
  coverToSteel,
  diameter,
  count,
  limit,
}) {
  const centres = barCentres(b, coverToSteel + diameter / 2, diameter, count);
  const points = [];
  const under = crackWidthAt({
    b, h, d, x, As, fs, aPrime: h, acr: coverToSteel, cmin: coverToSteel,
  });
  points.push({ name: "soffit under a bar", ...under, acr: coverToSteel });
  if (centres.length > 1) {
    const pitch = centres[1] - centres[0];
    const toCentre = Math.hypot(pitch / 2, coverToSteel + diameter / 2);
    const acr = toCentre - diameter / 2;
    const between = crackWidthAt({
      b, h, d, x, As, fs, aPrime: h, acr, cmin: coverToSteel,
    });
    points.push({ name: "soffit between bars", ...between, acr });
  }
  const side = crackWidthAt({
    b, h, d, x, As, fs, aPrime: d, acr: coverToSteel, cmin: coverToSteel,
  });
  points.push({ name: "side face at the bar", ...side, acr: coverToSteel });
  const governing = points.reduce((best, point) => (point.width > best.width ? point : best));
  const strainLimited = fs <= 0.8 * fy + 1e-9;
  const within = governing.width <= limit + 1e-9;
  return {
    width: governing.width,
    point: governing.name,
    points,
    limit,
    fs,
    strainLimited,
    pass: strainLimited && within,
    x,
  };
}

/**
 * Clause 7.3.4. Basic ratio from Table 7.3 for a rectangular beam.
 * Tension factor from the equation under Table 7.4. Compression factor from
 * the equation under Table 7.5. Spans over 10 m use clause 7.3.4.3.
 * M is the design ultimate moment in kNm. fs is in N/mm². span and d are mm.
 */
export function spanDepthCheck({ span, d, b, support, M, fs, asPrime = 0 }) {
  const basicTable = { cantilever: 7, simple: 20, continuous: 26 };
  const basic = basicTable[support];
  if (basic == null || !(span > 0) || !(d > 0)) return { checked: false };
  const spanMetres = span / 1000;
  if (spanMetres > 10 && support === "cantilever") {
    return {
      checked: true,
      pass: false,
      code: "cantilever-long",
      clause: "7.3.4.3",
      basic,
      actual: span / d,
    };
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
    clause: "7.3.4 / Table 7.3",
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

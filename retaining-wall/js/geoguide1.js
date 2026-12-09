/**
 * Retaining-wall checks to GEO (2020), Guide to Retaining Wall Design
 * (Geoguide 1), continuously updated e-version released on 1 June 2020.
 *
 * Partial factors are Tables 6 and 7. External equilibrium is Figure 39.
 * Active pressure is Figure 15 (Rankine) or Figure 17 (Coulomb).
 * Bearing is Figure A2. Compaction is Figure 27. Nothing in here is a
 * concrete-code clause: §4.3.5 and §10.2 leave reinforcement to the
 * structural code.
 */

const DEG = Math.PI / 180;

export const GUIDE = {
  edition: "GEO (2020). Guide to Retaining Wall Design (Geoguide 1). Continuously updated e-version released on 1 June 2020.",
  /** Table 6. Minimum partial load factors, ultimate limit state. */
  load: {
    wall: 1,
    soil: 1,
    water: 1,
    seismic: 1,
    surchargeUnfavourable: 1.5,
    surchargeFavourable: 0,
  },
  /** Table 7. Minimum partial material factors, ultimate limit state. */
  material: {
    unitWeight: 1,
    drainedShear: 1.2,
    baseFriction: 1.2,
    undrainedShear: 2,
  },
};

/** Illustrative site values, not a Geoguide requirement. φ′ = 38° and γ = 19 kN/m³ are the lower end of Table 8 for compacted fill. Foundation φ′ = 36° is inside the Table 8 range for insitu completely decomposed granite. δb = 34° is the Table 8 note 6 lower bound quoted for that granite, used here only as a selected value. */
export const EXAMPLE = {
  wallType: "rc",
  H: 4,
  tb: 0.4,
  ts: 0.35,
  toe: 0.7,
  heel: 1.8,
  gamma: 19,
  phi: 38,
  c: 0,
  beta: 0,
  gammaConcrete: 24,
  q: 10,
  phiFound: 36,
  cFound: 0,
  gammaFound: 19,
  phiCv: 34,
  deltaMode: "table14",
  delta: 0,
  embedment: 0.4,
  trench: false,
  usePassive: false,
  betaFront: 0,
  omega: 0,
  length: "",
  waterMode: "none",
  waterDepth: 4,
  gammaW: 9.81,
  gammaSat: "",
  U1h: 0,
  U1v: 0,
  yu1: 0,
  xu1: 0,
  U2: 0,
  xu2: 0,
  structural: "at-rest",
  Q1: "",
};

function rad(deg) {
  return deg * DEG;
}

/** Table 7 note 2 and §4.3.4: γm is applied to tan φ′, not to φ′ itself. */
export function factoredAngle(deg, gammaM) {
  if (!(gammaM > 0)) return null;
  const t = Math.tan(rad(deg)) / gammaM;
  if (t <= 0) return 0;
  return Math.atan(t) / DEG;
}

/**
 * Figure 15(a). Rankine Ka on a vertical plane. β is positive when the
 * ground rises away from the wall. Returns null when cos²β < cos²φ′.
 */
export function rankineKa(phiDeg, betaDeg) {
  const beta = rad(betaDeg);
  const phi = rad(phiDeg);
  const cb = Math.cos(beta);
  const inner = cb * cb - Math.cos(phi) * Math.cos(phi);
  if (inner < -1e-10 || cb + Math.sqrt(Math.max(0, inner)) === 0) return null;
  const root = Math.sqrt(Math.max(0, inner));
  return (cb * (cb - root)) / (cb + root);
}

/**
 * Figure 17. Coulomb Ka for a c′ = 0 soil and zero pore pressure.
 * α is the printed angle: positive α increases Ka relative to a vertical back.
 * A usual back batter (base wider) is a negative α.
 */
export function coulombKa(phiDeg, deltaDeg, alphaDeg, betaDeg) {
  const phi = rad(phiDeg);
  const delta = rad(deltaDeg);
  const alpha = rad(alphaDeg);
  const beta = rad(betaDeg);
  const cDeltaAlpha = Math.cos(delta + alpha);
  const cBetaAlpha = Math.cos(beta - alpha);
  const cAlpha = Math.cos(alpha);
  if (cDeltaAlpha <= 1e-8 || cBetaAlpha <= 1e-8 || Math.abs(cAlpha) <= 1e-8) return null;
  const inner = (Math.sin(phi + delta) * Math.sin(phi - beta)) / (cDeltaAlpha * cBetaAlpha);
  if (inner < -1e-10) return null;
  const bracket = 1 + Math.sqrt(Math.max(0, inner));
  const den = cAlpha * cAlpha * cDeltaAlpha * bracket * bracket;
  if (den <= 0) return null;
  return (Math.cos(phi - alpha) ** 2) / den;
}

/**
 * Figure 27(c). Horizontal compaction pressure at depth z.
 * phm′ = √(2 Q1 γ / π). zc = K √(2 Q1 / (π γ)). hc = (1/K) √(2 Q1 / (π γ)).
 * sloping: note 2 sets zc = 0.
 */
export function compactionPressure(z, { K, gamma, Q1, sloping = false }) {
  if (!(z >= 0) || !(K > 0) || !(gamma > 0)) return null;
  if (!(Q1 > 0)) return K * gamma * z;
  const phm = Math.sqrt((2 * Q1 * gamma) / Math.PI);
  const root = Math.sqrt((2 * Q1) / (Math.PI * gamma));
  const zc = sloping ? 0 : K * root;
  const hc = root / K;
  if (z <= zc) return (gamma * z) / K;
  if (z <= hc) return phm;
  return K * gamma * z;
}

/** Figure A2 bearing factors and qult. Per metre run. ω is in degrees and is converted to radians in tγ. */
export function bearingCapacity({
  phiDeg,
  c,
  gammaPrime,
  Bprime,
  Qn,
  Qs,
  qPrime,
  betaFrontDeg,
  omegaDeg,
  length,
}) {
  if (!(phiDeg > 0.25)) {
    return { error: "Figure A2 is for a c′–φ′ foundation. The factored φ′ is too small to evaluate Nc, Nq and Nγ." };
  }
  if (!(Bprime > 0) || !(Qn > 0)) {
    return { error: "The effective foundation is not in compression, so Figure A2 is not evaluated." };
  }
  const phi = rad(phiDeg);
  const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.tan(Math.PI / 4 + phi / 2) ** 2;
  const Nc = (Nq - 1) / Math.tan(phi);
  const Ngamma = 2 * (Nq + 1) * Math.tan(phi);
  const ratio = length > 0 ? Bprime / length : 0;
  const sc = 1 + (Nq / Nc) * ratio;
  const sgamma = 1 - 0.4 * ratio;
  const sq = 1 + Math.tan(phi) * ratio;
  const cot = 1 / Math.tan(phi);
  const denom = Qn + c * Bprime * cot;
  const Ki = denom > 0 ? Qs / denom : Infinity;
  const mi = (2 + ratio) / (1 + ratio);
  let iq;
  let igamma;
  let ic;
  if (!(Ki < 1)) {
    iq = 0;
    igamma = 0;
    ic = 0;
  } else {
    iq = (1 - Ki) ** mi;
    igamma = (1 - Ki) ** (mi + 1);
    ic = iq - (1 - iq) / (Nc * Math.tan(phi));
  }
  if (omegaDeg >= 45) {
    return { error: "Base tilt is outside the Figure A2 limit ω < 45°." };
  }
  const tiltArg = 1 - rad(omegaDeg) * Math.tan(phi);
  if (tiltArg <= 0) {
    return { error: "The Figure A2 tilt factor (1 − ω tan φ′) is not positive. ω is taken in radians." };
  }
  const tgamma = tiltArg ** 2;
  const tq = tgamma;
  const tc = Math.abs(phi) < 1e-8 ? 1 : tq - (1 - tq) / (Nc * Math.tan(phi));
  let gq;
  let ggamma;
  let gc;
  if (betaFrontDeg > 45) {
    gq = 0;
    ggamma = 0;
    gc = 0;
  } else {
    const beta = rad(betaFrontDeg);
    gq = (1 - Math.tan(beta)) ** 2;
    ggamma = gq;
    gc = Math.exp(-2 * beta * Math.tan(phi));
  }
  const qult =
    c * Nc * sc * ic * tc * gc +
    0.5 * gammaPrime * Bprime * Ngamma * sgamma * igamma * tgamma * ggamma +
    qPrime * Nq * sq * iq * tq * gq;
  return {
    qult,
    Qult: qult * Bprime,
    Nq,
    Nc,
    Ngamma,
    Ki,
    mi,
    sc,
    sgamma,
    sq,
    ic,
    igamma,
    iq,
    tc,
    tgamma,
    tq,
    gc,
    ggamma,
    gq,
  };
}

export function polygonAreaCentroid(points) {
  let twice = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const cross = points[i].x * points[j].y - points[j].x * points[i].y;
    twice += cross;
    cx += (points[i].x + points[j].x) * cross;
    cy += (points[i].y + points[j].y) * cross;
  }
  if (Math.abs(twice) < 1e-12) return null;
  return { area: twice / 2, x: cx / (3 * twice), y: cy / (3 * twice) };
}

function pressureResultant(height, intensity) {
  if (!(height > 0)) return { force: 0, yAboveBase: 0 };
  const n = 500;
  const dz = height / n;
  let force = 0;
  let moment = 0;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz;
    const p = intensity(z);
    const y = height - z;
    force += p * dz;
    moment += p * dz * y;
  }
  return { force, yAboveBase: force > 0 ? moment / force : 0 };
}

function saturatedUnitWeight(data) {
  return data.gammaSat == null ? data.gamma : data.gammaSat;
}

/** Vertical effective stress at depth z below a ground surface at groundElev. Hydrostatic mode uses equation 6.6. */
function sigmaV(z, data, groundElev, q) {
  if (data.waterMode !== "hydrostatic") return q + data.gamma * z;
  const gammaSat = saturatedUnitWeight(data);
  const waterElev = data.H - data.waterDepth;
  const dw = groundElev - waterElev;
  const submerged = Math.max(0, gammaSat - data.gammaW);
  if (dw <= 0) return q + submerged * z;
  if (z <= dw) return q + data.gamma * z;
  return q + data.gamma * dw + submerged * (z - dw);
}

function readNumber(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = typeof raw === "number" ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? n : NaN;
}

function buildInput(raw) {
  const errors = [];
  const wallType = raw.wallType === "gravity" ? "gravity" : "rc";
  function take(key, label, { min = -Infinity, max = Infinity, blank = false, fallback = null } = {}) {
    const n = readNumber(raw[key]);
    if (n === null) {
      if (blank) return fallback;
      errors.push(`${label} is required.`);
      return fallback;
    }
    if (Number.isNaN(n)) {
      errors.push(`${label} must be a number.`);
      return fallback;
    }
    if (n < min || n > max) {
      errors.push(`${label} is outside the accepted range.`);
      return n;
    }
    return n;
  }

  const data = {
    wallType,
    H: take("H", "Retained height H", { min: 0.3, max: 30 }),
    gamma: take("gamma", "Backfill unit weight", { min: 1, max: 30 }),
    phi: take("phi", "Backfill φ′", { min: 1, max: 55 }),
    c: take("c", "Backfill c′", { min: 0, max: 200 }),
    beta: take("beta", "Backfill slope", { min: -45, max: 45 }),
    gammaConcrete: take("gammaConcrete", "Concrete unit weight", { min: 10, max: 30 }),
    q: take("q", "Surcharge", { min: 0, max: 500 }),
    phiFound: take("phiFound", "Foundation φ′", { min: 0, max: 55 }),
    cFound: take("cFound", "Foundation c′", { min: 0, max: 500 }),
    gammaFound: take("gammaFound", "Foundation unit weight", { min: 1, max: 30 }),
    phiCv: take("phiCv", "Selected δb", { min: 0, max: 55 }),
    deltaMode: raw.deltaMode === "zero" || raw.deltaMode === "entered" ? raw.deltaMode : "table14",
    delta: take("delta", "Entered wall friction", { min: 0, max: 55, blank: true, fallback: 0 }),
    embedment: take("embedment", "Front soil depth", { min: 0, max: 20 }),
    trench: Boolean(raw.trench),
    usePassive: Boolean(raw.usePassive),
    betaFront: take("betaFront", "Slope in front", { min: 0, max: 60 }),
    omega: take("omega", "Base tilt", { min: 0, max: 45 }),
    length: take("length", "Wall length", { min: 0.5, max: 500, blank: true, fallback: null }),
    waterMode: raw.waterMode === "hydrostatic" || raw.waterMode === "components" ? raw.waterMode : "none",
    waterDepth: take("waterDepth", "Depth to water", { min: 0, max: 40, blank: true, fallback: 0 }),
    gammaW: take("gammaW", "Unit weight of water", { min: 5, max: 15, blank: true, fallback: 9.81 }),
    gammaSat: take("gammaSat", "Saturated unit weight", { min: 1, max: 30, blank: true, fallback: null }),
    U1h: take("U1h", "U1h", { min: 0, blank: true, fallback: 0 }),
    U1v: take("U1v", "U1v", { min: -5000, max: 5000, blank: true, fallback: 0 }),
    yu1: take("yu1", "yu1", { min: 0, blank: true, fallback: 0 }),
    xu1: take("xu1", "xu1", { min: 0, blank: true, fallback: 0 }),
    U2: take("U2", "U2", { min: 0, blank: true, fallback: 0 }),
    xu2: take("xu2", "xu2", { min: 0, blank: true, fallback: 0 }),
    structural: raw.structural === "active" ? "active" : "at-rest",
    Q1: take("Q1", "Compaction line load Q1", { min: 0, max: 200, blank: true, fallback: null }),
  };

  if (wallType === "rc") {
    data.tb = take("tb", "Base thickness", { min: 0.15, max: 3 });
    data.ts = take("ts", "Stem thickness", { min: 0.15, max: 3 });
    data.toe = take("toe", "Toe length", { min: 0, max: 15 });
    data.heel = take("heel", "Heel length", { min: 0.2, max: 20 });
    if (data.tb != null && data.H != null && data.tb >= data.H) errors.push("Base thickness must be less than the retained height.");
  } else {
    data.B = take("B", "Base width", { min: 0.3, max: 30 });
    data.topWidth = take("topWidth", "Top width", { min: 0.15, max: 20 });
    data.frontOffset = take("frontOffset", "Front offset at the top", { min: 0, max: 20 });
  }
  return { errors, data };
}

function geometryOf(data) {
  if (data.wallType === "rc") {
    const B = data.toe + data.ts + data.heel;
    const alphaDeg = 0;
    const Hv = data.H + data.heel * Math.tan(rad(data.beta));
    return {
      type: "rc",
      B,
      H: data.H,
      Hv,
      alphaDeg,
      toe: data.toe,
      heel: data.heel,
      ts: data.ts,
      tb: data.tb,
      stemHeight: data.H - data.tb,
      xStemFront: data.toe,
      xStemBack: data.toe + data.ts,
    };
  }
  const xFrontTop = data.frontOffset;
  const xBackTop = data.frontOffset + data.topWidth;
  const alphaDeg = Math.atan2(xBackTop - data.B, data.H) / DEG;
  const points = [
    { x: 0, y: 0 },
    { x: data.B, y: 0 },
    { x: xBackTop, y: data.H },
    { x: xFrontTop, y: data.H },
  ];
  return {
    type: "gravity",
    B: data.B,
    H: data.H,
    Hv: data.H,
    alphaDeg,
    topWidth: data.topWidth,
    frontOffset: data.frontOffset,
    xBackTop,
    xFrontTop,
    points,
  };
}

function concreteWeight(data, geo) {
  if (data.wallType === "gravity") {
    const poly = polygonAreaCentroid(geo.points);
    if (!poly || poly.area <= 0) return { error: "The wall outline crosses itself. Increase the base or reduce the offsets.", parts: [] };
    return {
      parts: [{ name: "Mass concrete", W: poly.area * data.gammaConcrete, x: poly.x }],
    };
  }
  const stemH = geo.stemHeight;
  const parts = [
    { name: "Stem", W: geo.ts * stemH * data.gammaConcrete, x: geo.xStemFront + geo.ts / 2 },
    { name: "Base", W: geo.B * data.tb * data.gammaConcrete, x: geo.B / 2 },
  ];
  return { parts };
}

function heelSoil(data, geo, qFactor) {
  if (data.wallType !== "rc") return { parts: [] };
  const L = data.heel;
  const tanB = Math.tan(rad(data.beta));
  const h0 = geo.stemHeight;
  const area = h0 * L + tanB * L * L / 2;
  if (area <= 0) return { error: "The ground falls below the heel slab.", parts: [] };
  const moment = data.gamma * (h0 * L * L / 2 + tanB * L * L * L / 3);
  const x = geo.xStemBack + moment / (data.gamma * area);
  const parts = [{ name: "Soil on the heel", W: area * data.gamma, x }];
  if (qFactor > 0 && data.q > 0) {
    parts.push({ name: "Surcharge on the heel", W: qFactor * data.q * L, x: geo.xStemBack + L / 2 });
  }
  return { parts };
}

function rankineThrust(data, geo, phi, c, qLat, groundElev, height) {
  const beta = data.beta;
  const cap = phi / 2;
  if (c > 0 && Math.abs(beta) > 1e-9) {
    return { error: "Equation 6.5 (Rankine-Bell) is stated for horizontal ground. Set c′ = 0 or use a level backfill." };
  }
  if (data.deltaMode === "zero" && Math.abs(beta) > 1e-9) {
    return { error: "Table 14 note 2 sets δ = 0 where the wall may settle. Rankine theory on the virtual back (§6.5.1) then does not apply to a sloping backfill, because the thrust would be steeper than δ." };
  }
  if (beta > cap + 1e-9) {
    return { error: `The backfill slope (${beta}°) is steeper than φ′/2 (${cap.toFixed(1)}°). Section 6.5.1 says not to use Rankine theory on the virtual back in that case.` };
  }
  const ka = rankineKa(phi, beta);
  if (ka == null) return { error: "Rankine Ka is not real for this φ′ and slope (Figure 15)." };
  const cut = 2 * c * Math.sqrt(Math.max(ka, 0));
  const diagram = pressureResultant(height, (z) => Math.max(0, ka * sigmaV(z, data, groundElev, qLat) - cut));
  const ia = rad(beta);
  return {
    ka,
    delta: beta,
    method: data.waterMode === "hydrostatic"
      ? "Rankine-Bell effective stress, equations 6.5 and 6.6, on a vertical plane"
      : "Rankine, Figure 15(a), on the virtual back",
    Pah: diagram.force * Math.cos(ia),
    Pav: diagram.force * Math.sin(ia),
    yp: diagram.yAboveBase,
    xp: geo.B,
    parallel: diagram.force,
  };
}

function activeThrust(data, geo, phi, c, qLat) {
  const beta = data.beta;
  if (data.wallType === "rc") {
    return rankineThrust(data, geo, phi, c, qLat, geo.Hv, geo.Hv);
  }
  if (c > 0) {
    return { error: "Figure 17 is for a c′ = 0 soil. The trial wedge method (§6.5.6) is not calculated here." };
  }
  if (data.waterMode === "hydrostatic") {
    if (Math.abs(geo.alphaDeg) > 0.05 || Math.abs(beta) > 1e-9) {
      return { error: "Figure 17 assumes zero pore pressure, and equation 6.6 is for a vertical back and horizontal ground. Use a vertical back and level fill, or enter water forces from a flow net." };
    }
    const thrust = rankineThrust(data, geo, phi, 0, qLat, geo.H, geo.H);
    if (thrust.error) return thrust;
    thrust.method = "Equation 6.6 on the vertical back. Figure 17 is not used once a water table is set, so wall friction is zero.";
    thrust.delta = 0;
    return thrust;
  }
  let delta = data.deltaMode === "zero" ? 0 : data.deltaMode === "entered" ? data.delta : (2 * phi) / 3;
  const cap = (2 * phi) / 3;
  if (delta > cap + 1e-9) delta = cap;
  const ka = coulombKa(phi, delta, geo.alphaDeg, beta);
  if (ka == null) return { error: "Coulomb Ka is not real for these angles (Figure 17)." };
  const height = geo.H;
  const soil = 0.5 * ka * data.gamma * height * height;
  const surcharge = ka * qLat * height;
  const total = soil + surcharge;
  const yp = total > 0 ? (soil * (height / 3) + surcharge * (height / 2)) / total : 0;
  const xBottom = geo.B;
  const xTop = geo.xBackTop;
  const xp = height > 0 ? xBottom + (yp / height) * (xTop - xBottom) : xBottom;
  const theta = rad(geo.alphaDeg + delta);
  return {
    ka,
    delta,
    method: "Coulomb, Figure 17, on the back face",
    Pah: total * Math.cos(theta),
    Pav: total * Math.sin(theta),
    yp,
    xp,
    parallel: total,
  };
}

function passiveForce(data, phi, c, height) {
  if (!data.usePassive || !(height > 0)) return { Rp: 0, yr: 0, kp: null, note: null };
  if (data.betaFront > 1e-9) {
    return {
      Rp: 0,
      yr: 0,
      kp: null,
      note: "Passive resistance was not calculated. The ground in front slopes, and this page uses Rankine passive only for level ground with δ = 0 (Figure 39 note 3).",
    };
  }
  const s = Math.sin(rad(phi));
  if (s >= 1) return { Rp: 0, yr: 0, kp: null, note: "Passive φ′ is not usable." };
  const kp = (1 + s) / (1 - s);
  const tri = 0.5 * kp * data.gammaFound * height * height;
  const rect = 2 * c * Math.sqrt(kp) * height;
  const Rp = tri + rect;
  const yr = Rp > 0 ? (tri * (height / 3) + rect * (height / 2)) / Rp : 0;
  return { Rp, yr, kp, note: null };
}

function waterForces(data, geo) {
  if (data.waterMode === "none") {
    return { U1h: 0, U1v: 0, yu1: 0, xu1: 0, U2: 0, xu2: 0, hw: 0, assumed: false };
  }
  if (data.waterMode === "components") {
    return {
      U1h: data.U1h,
      U1v: data.U1v,
      yu1: data.yu1,
      xu1: data.xu1,
      U2: data.U2,
      xu2: data.xu2,
      hw: null,
      assumed: false,
    };
  }
  const vertical = data.wallType === "rc" || Math.abs(geo.alphaDeg) < 0.05;
  if (!vertical) {
    return {
      error: "The hydrostatic helper is only for a vertical pressure plane. Figure 17 assumes zero pore pressure. Enter U1h, U1v and U2 from a flow net (§8.2.2), or use a vertical back.",
    };
  }
  const ground = data.wallType === "rc" ? geo.Hv : geo.H;
  const waterElev = data.H - data.waterDepth;
  const hw = Math.max(0, Math.min(ground, waterElev));
  const force = 0.5 * data.gammaW * hw * hw;
  return {
    U1h: force,
    U1v: 0,
    yu1: hw / 3,
    xu1: geo.B,
    U2: 0.5 * data.gammaW * hw * geo.B,
    xu2: (2 * geo.B) / 3,
    hw,
    assumed: true,
  };
}

function sumWeights(parts) {
  let W = 0;
  let moment = 0;
  for (const part of parts) {
    W += part.W;
    moment += part.W * part.x;
  }
  return { W, xw: W > 0 ? moment / W : 0, moment };
}

function equilibrium(data, geo, kind) {
  const uls = kind !== "service";
  const gm = uls ? GUIDE.material.drainedShear : 1;
  const phi = factoredAngle(data.phi, gm);
  const c = data.c / gm;
  const phiFound = factoredAngle(data.phiFound, uls && data.phiFound > 0 ? gm : 1);
  const cFound = data.cFound / (uls ? gm : 1);
  const deltaB = factoredAngle(data.phiCv, uls ? GUIDE.material.baseFriction : 1);
  const qLat = data.q * (kind === "service" ? 1 : GUIDE.load.surchargeUnfavourable);
  const qHeel = data.q * (kind === "bearing" ? GUIDE.load.surchargeUnfavourable : GUIDE.load.surchargeFavourable);

  const concrete = concreteWeight(data, geo);
  if (concrete.error) return { error: concrete.error };
  return assemble(data, geo, {
    phi, c, phiFound, cFound, deltaB, qLat, qHeelFactor: data.q > 0 ? qHeel / data.q : 0, concrete,
  });
}

function assemble(data, geo, p) {
  const soil = heelSoil(data, geo, p.qHeelFactor);
  if (soil.error) return { error: soil.error };
  const thrust = activeThrust(data, geo, p.phi, p.c, p.qLat);
  if (thrust.error) return { error: thrust.error };
  const frontDepth = data.trench ? Math.max(0, data.embedment - 1) : data.embedment;
  const passive = passiveForce(data, p.phiFound, p.cFound, frontDepth);
  const water = waterForces(data, geo);
  if (water.error) return { error: water.error };

  const parts = [...p.concrete.parts, ...soil.parts];
  const { W, xw } = sumWeights(parts);
  const Pah = thrust.Pah;
  const Pav = thrust.Pav;
  const N1 = W + Pav + water.U1v - water.U2;
  const Fa = Pah + water.U1h;
  const Fr = N1 > 0 ? N1 * Math.tan(rad(p.deltaB)) + passive.Rp : passive.Rp;
  const Mo = Pah * thrust.yp - Pav * thrust.xp + water.U1h * water.yu1 - water.U1v * water.xu1 + water.U2 * water.xu2;
  const Mr = W * xw + passive.Rp * passive.yr;
  let e = null;
  let xbar = null;
  if (N1 > 0) {
    xbar = (Mr - Mo) / N1;
    e = geo.B / 2 - xbar;
  }
  return {
    phi: p.phi,
    c: p.c,
    phiFound: p.phiFound,
    cFound: p.cFound,
    deltaB: p.deltaB,
    qLat: p.qLat,
    ka: thrust.ka,
    delta: thrust.delta,
    method: thrust.method,
    parts,
    W,
    xw,
    Pah,
    Pav,
    yp: thrust.yp,
    xp: thrust.xp,
    Rp: passive.Rp,
    yr: passive.yr,
    kp: passive.kp,
    passiveNote: passive.note,
    water,
    N1,
    Fa,
    Fr,
    Mo,
    Mr,
    e,
    xbar,
    frontDepth,
  };
}

function qDiagram(N, e, B) {
  if (!(N > 0)) return null;
  const xbar = B / 2 - e;
  if (xbar <= 1e-8 || xbar >= B - 1e-8) return { outside: true, xbar, e };
  const sixth = B / 6;
  if (Math.abs(e) <= sixth + 1e-8) {
    return {
      outside: false,
      shape: "trapezoid",
      qToe: (N / B) * (1 + (6 * e) / B),
      qHeel: (N / B) * (1 - (6 * e) / B),
      contact: B,
      xbar,
      e,
    };
  }
  if (e > 0) {
    const contact = 3 * xbar;
    return { outside: false, shape: "triangle-toe", qToe: (2 * N) / contact, qHeel: 0, contact, xbar, e };
  }
  const contact = 3 * (B - xbar);
  return { outside: false, shape: "triangle-heel", qToe: 0, qHeel: (2 * N) / contact, contact, xbar, e };
}

function qAt(diagram, x, B) {
  if (!diagram || diagram.outside) return 0;
  if (diagram.shape === "trapezoid") {
    return diagram.qToe + (diagram.qHeel - diagram.qToe) * (x / B);
  }
  if (diagram.shape === "triangle-toe") {
    if (x >= diagram.contact) return 0;
    return diagram.qToe * (1 - x / diagram.contact);
  }
  const start = B - diagram.contact;
  if (x <= start) return 0;
  return diagram.qHeel * ((x - start) / diagram.contact);
}

function sliceSection(x0, x1, about, down, up) {
  const n = 400;
  const width = x1 - x0;
  if (!(width > 0)) return { down: 0, up: 0, momentDown: 0, momentUp: 0 };
  const dx = width / n;
  let downF = 0;
  let upF = 0;
  let momentDown = 0;
  let momentUp = 0;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * dx;
    const lever = Math.abs(x - about);
    const d = down(x);
    const u = up(x);
    downF += d * dx;
    upF += u * dx;
    momentDown += d * dx * lever;
    momentUp += u * dx * lever;
  }
  return { down: downF, up: upF, momentDown, momentUp };
}

function koBeta(phiDeg, betaDeg) {
  const beta = betaDeg > 0 ? betaDeg : 0;
  return (1 - Math.sin(rad(phiDeg))) * (1 + Math.sin(rad(beta)));
}

function structuralPressureAt(z, data, K, ka, groundElev) {
  const hydrostatic = data.waterMode === "hydrostatic";
  if (data.structural === "active") {
    const sigma = hydrostatic ? sigmaV(z, data, groundElev, data.q) : data.q + data.gamma * z;
    return ka * sigma * Math.cos(rad(data.beta));
  }
  if (!hydrostatic && data.Q1 > 0) {
    return compactionPressure(z, {
      K,
      gamma: data.gamma,
      Q1: data.Q1,
      sloping: data.beta > 1e-9,
    }) + K * data.q;
  }
  const sigma = hydrostatic ? sigmaV(z, data, groundElev, 0) : data.gamma * z;
  const surcharge = (data.beta > 1e-9 ? koBeta(data.phi, data.beta) : K) * data.q;
  return K * sigma + surcharge;
}

function structuralBlock(data, geo) {
  if (data.wallType !== "rc") {
    return {
      status: "not-evaluated",
      summary: "Mass concrete. Section 9.3.2 says structural design is seldom critical. Section 4.3.5 refers strength to the structural code. No reinforcement is calculated.",
    };
  }
  const phi = data.phi;
  const ka = rankineKa(phi, data.beta);
  if (ka == null) {
    return { status: "incomplete", summary: "Active or at-rest pressure on the stem is not real for this φ′ and slope." };
  }
  const Kob = koBeta(phi, data.beta);
  const Ko = 1 - Math.sin(rad(phi));
  const K = data.structural === "active" ? ka : data.beta > 1e-9 ? Kob : Ko;
  const Hs = geo.stemHeight;
  const pStem = (z) => structuralPressureAt(z, data, K, ka, data.H);
  const n = 500;
  const dz = Hs / n;
  let V = 0;
  let M = 0;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz;
    const p = pStem(z);
    V += p * dz;
    M += p * dz * (Hs - z);
  }

  let waterV = 0;
  let waterM = 0;
  if (data.waterMode === "hydrostatic") {
    const waterElev = data.H - data.waterDepth;
    const yTop = data.H;
    const yBot = data.tb;
    const yWater = Math.min(yTop, waterElev);
    if (yWater > yBot) {
      const steps = 400;
      const dy = (yTop - yBot) / steps;
      for (let i = 0; i < steps; i++) {
        const y = yBot + (i + 0.5) * dy;
        const p = y < yWater ? data.gammaW * (yWater - y) : 0;
        const lever = y - yBot;
        waterV += p * dy;
        waterM += p * dy * lever;
      }
    }
  }

  const useCompaction = data.structural !== "active" && data.Q1 > 0 && data.waterMode !== "hydrostatic";
  const waived = data.structural === "active";
  let status = "calculated";
  if (data.waterMode === "hydrostatic" && data.structural !== "active" && data.Q1 > 0) status = "incomplete";
  else if (!waived && !(data.Q1 > 0)) status = "incomplete";

  const pMono = (z) => structuralPressureAt(z, data, K, ka, geo.Hv);
  const mono = pressureResultant(geo.Hv, pMono);
  const Pah = mono.force;
  const slopeParallel = data.beta > 1e-9 && !(useCompaction);
  const Pav = slopeParallel ? mono.force * Math.tan(rad(data.beta)) : 0;
  const concrete = concreteWeight(data, geo);
  const soil = heelSoil(data, geo, 1);
  const water = waterForces(data, geo);
  const parts = [...(concrete.parts || []), ...(soil.parts || [])];
  const { W, xw } = sumWeights(parts);
  const U1h = water && !water.error ? water.U1h : 0;
  const U2 = water && !water.error ? water.U2 : 0;
  const yu1 = water && !water.error ? water.yu1 : 0;
  const xu2 = water && !water.error ? water.xu2 : 0;
  const N = W + Pav - U2;
  const Mo = Pah * mono.yAboveBase - Pav * geo.B + U1h * yu1 + U2 * xu2;
  const Mr = W * xw;
  let diagram = null;
  if (N > 0) {
    const xbar = (Mr - Mo) / N;
    const e = geo.B / 2 - xbar;
    diagram = qDiagram(N, e, geo.B);
  }

  const qFn = (x) => (diagram && !diagram.outside ? qAt(diagram, x, geo.B) : 0);
  const heel = sliceSection(
    geo.xStemBack,
    geo.B,
    geo.xStemBack,
    (x) => {
      const s = x - geo.xStemBack;
      const soilH = geo.stemHeight + s * Math.tan(rad(data.beta));
      return data.gammaConcrete * data.tb + data.gamma * Math.max(0, soilH) + data.q;
    },
    qFn,
  );
  const toeSoil = Math.max(0, data.embedment - data.tb);
  const toe = sliceSection(
    0,
    geo.xStemFront,
    geo.xStemFront,
    () => data.gammaConcrete * data.tb + data.gammaFound * toeSoil,
    qFn,
  );

  return {
    status,
    K,
    Ko,
    Kob,
    ka,
    stem: { V: V + waterV, M: M + waterM, soilV: V, soilM: M, waterV, waterM, height: Hs },
    heel: {
      momentTensionTop: heel.momentDown - heel.momentUp,
      shear: heel.down - heel.up,
    },
    toe: {
      momentTensionBottom: toe.momentUp - toe.momentDown,
      shear: toe.up - toe.down,
    },
    diagram,
    N,
    waived,
    useCompaction,
  };
}

function checkRow(partial) {
  return partial;
}

export function designWall(raw) {
  const { errors, data } = buildInput(raw || {});
  if (errors.length) return { ok: false, errors };

  const geo = geometryOf(data);
  if (data.wallType === "gravity") {
    const poly = polygonAreaCentroid(geo.points);
    if (!poly || poly.area <= 0) {
      return { ok: false, errors: ["The wall outline crosses itself. Check the base width, top width and front offset."] };
    }
  }
  if (data.wallType === "rc" && geo.Hv <= data.tb) {
    return { ok: false, errors: ["The ground at the heel is below the top of the base. Reduce the downward slope or increase the retained height."] };
  }

  const warnings = [];
  const notes = [];
  if (Math.abs(data.beta) > 1e-9 && data.q > 0 && data.wallType === "gravity") {
    warnings.push("On a slope, the surcharge force Ka q H is the level-ground split in §7.3.2 applied with the Figure 17 coefficient. It is not a trial-wedge solution.");
  }
  if (data.waterMode === "hydrostatic") {
    warnings.push("Hydrostatic water and a straight-line uplift, zero at the toe, are a static assumption you have selected. Sections 8.2.2 and 8.3.2 ask for a flow net where seepage can develop.");
    if (data.gammaSat == null) notes.push("Saturated unit weight was left blank, so the bulk unit weight is also used below the water table.");
  }
  if (data.waterMode === "components") {
    warnings.push("Earth pressure is calculated for zero pore pressure (Figure 15 or Figure 17). The entered water forces are added separately in Figure 39. If the flow net puts pore pressure on the failure plane, that earth pressure is too high.");
  }
  if (data.waterMode === "none") {
    notes.push("Water pressure is taken as zero. That matches §8.1 and §8.3.2 only where drainage is adequate, such as an inclined drain, and groundwater does not rise above the base.");
  }

  const stability = equilibrium(data, geo, "stability");
  if (stability.error) return { ok: false, errors: [stability.error] };
  const bearingCase = data.wallType === "rc" && data.q > 0 ? equilibrium(data, geo, "bearing") : stability;
  if (bearingCase.error) return { ok: false, errors: [bearingCase.error] };
  const service = equilibrium(data, geo, "service");
  if (service.error) return { ok: false, errors: [service.error] };
  if (service.passiveNote) warnings.push(service.passiveNote);
  if (stability.passiveNote && stability.passiveNote !== service.passiveNote) warnings.push(stability.passiveNote);

  const checks = [];
  const slidingFactor = stability.Fa > 1e-6 ? stability.Fr / stability.Fa : null;
  const slidingPass = stability.N1 > 0 && (stability.Fa <= 1e-6 || stability.Fr >= stability.Fa - 1e-6);
  checks.push(checkRow({
    id: "sliding",
    title: "Sliding",
    status: slidingPass ? "pass" : "fail",
    factor: slidingFactor,
    required: 1,
    citation: "Figure 39, §9.2.3(2), Tables 6 and 7, §4.3.4, §5.12",
    detail: stability.Fa <= 1e-6
      ? "There is no net activating force."
      : `Fa = ${stability.Fa.toFixed(2)} kN/m. Fr = ${stability.Fr.toFixed(2)} kN/m. N1 = ${stability.N1.toFixed(2)} kN/m. δb,f = ${stability.deltaB.toFixed(2)}°.`,
  }));

  const serviceOutside = !(service.N1 > 0) || service.xbar <= 0 || service.xbar >= geo.B;
  let middleStatus = "fail";
  let middleDetail = "";
  if (!(service.N1 > 0)) {
    middleStatus = "fail";
    middleDetail = "The normal reaction is not compressive under service loads.";
  } else if (serviceOutside) {
    middleStatus = "fail";
    middleDetail = `The resultant falls outside the base (x = ${service.xbar.toFixed(3)} m from the toe).`;
  } else if (service.e < -1e-8) {
    middleStatus = "not-required";
    middleDetail = `e = ${service.e.toFixed(3)} m, toward the heel. Section 9.2.4 says the middle-third rule need not be applied when e is negative.`;
  } else if (service.e <= geo.B / 6 + 1e-8) {
    middleStatus = "pass";
    middleDetail = `e = ${service.e.toFixed(3)} m from the centre, toward the toe. B/6 = ${(geo.B / 6).toFixed(3)} m.`;
  } else {
    middleStatus = "fail";
    middleDetail = `e = ${service.e.toFixed(3)} m. B/6 = ${(geo.B / 6).toFixed(3)} m. The resultant is outside the middle third.`;
  }
  checks.push({
    id: "middle-third",
    title: "Middle third",
    status: middleStatus,
    factor: service.e,
    required: geo.B / 6,
    factorKind: "eccentricity",
    citation: "§9.2.4, Figure 39, Table 20",
    detail: middleDetail,
  });

  const overturnRequired = middleStatus !== "pass";
  const overturnFactor = stability.Mo > 1e-6 ? stability.Mr / stability.Mo : null;
  const overturnHolds = stability.N1 > 0 && stability.Mr >= stability.Mo - 1e-6;
  checks.push({
    id: "overturning",
    title: "Overturning",
    status: !overturnRequired ? "not-required" : overturnHolds ? "pass" : "fail",
    factor: overturnFactor,
    required: 1,
    citation: "Figure 39, §9.2.2(c), §9.2.4 note that the check is not required where the middle-third rule is met",
    detail: !overturnRequired
      ? `ULS moment ratio Mr/Mo = ${overturnFactor == null ? "—" : overturnFactor.toFixed(2)}. Not required because the middle-third rule is met.`
      : `Mr = ${stability.Mr.toFixed(2)} kNm/m. Mo = ${stability.Mo.toFixed(2)} kNm/m.`,
  });

  let bearingStatus = "fail";
  let bearingFactor = null;
  let bearingDetail = "";
  const frontDepth = bearingCase.frontDepth;
  if (frontDepth > geo.B + 1e-9) {
    bearingStatus = "not-evaluated";
    bearingDetail = `Front soil depth ${frontDepth.toFixed(2)} m is greater than the base width. Figure A2 applies only when the embedment is not greater than B (§A.3.1.2).`;
  } else if (!(bearingCase.N1 > 0) || bearingCase.xbar == null) {
    bearingStatus = "fail";
    bearingDetail = "There is no compressive normal load on the base.";
  } else {
    const eBearing = bearingCase.e;
    const eb = Math.max(eBearing, 0);
    const Bprime = geo.B - 2 * eb;
    if (Bprime <= 1e-8) {
      bearingStatus = "fail";
      bearingDetail = "The effective width B′ is zero. Section A.3.1.2 sets eb = 0 when e is negative; a positive e this large leaves no effective area.";
    } else {
      const gammaPrime = data.waterMode === "hydrostatic" && bearingCase.water.hw > 0
        ? data.gammaFound - data.gammaW
        : data.gammaFound;
      const qPrime = data.gammaFound * frontDepth * Math.cos(rad(data.betaFront));
      const found = bearingCapacity({
        phiDeg: bearingCase.phiFound,
        c: bearingCase.cFound,
        gammaPrime,
        Bprime,
        Qn: bearingCase.N1,
        Qs: Math.max(0, bearingCase.Fa),
        qPrime,
        betaFrontDeg: data.betaFront,
        omegaDeg: data.omega,
        length: data.length,
      });
      if (found.error) {
        bearingStatus = "not-evaluated";
        bearingDetail = found.error;
      } else {
        bearingFactor = bearingCase.N1 > 0 ? found.Qult / bearingCase.N1 : null;
        bearingStatus = found.Qult >= bearingCase.N1 - 1e-6 ? "pass" : "fail";
        bearingDetail = `Qn = ${bearingCase.N1.toFixed(2)} kN/m. Qult = ${found.Qult.toFixed(2)} kN/m. B′ = ${Bprime.toFixed(3)} m. φ′f = ${bearingCase.phiFound.toFixed(2)}°. Nγ = ${found.Ngamma.toFixed(2)}. Ki = ${found.Ki.toFixed(3)}.`;
        if (data.waterMode === "components") {
          warnings.push("With user-specified water forces, γ′ in Figure A2 is still the bulk unit weight. Section A.3.1.4 needs the foundation gradient before γ′ is reduced. That reduction is not applied in this water mode.");
        }
      }
    }
  }
  checks.push({
    id: "bearing",
    title: "Bearing",
    status: bearingStatus,
    factor: bearingFactor,
    required: 1,
    citation: "Figure 39, Appendix A, Figure A2, §A.3.1, Tables 6 and 7",
    detail: bearingDetail,
  });

  checks.push({
    id: "overall",
    title: "Overall stability",
    status: "not-evaluated",
    factor: null,
    required: null,
    citation: "§9.2.3(1). Methods: Janbu or Morgenstern & Price, to the Geotechnical Manual for Slopes (GCO, 1984)",
    detail: "Not calculated. Required where the site is only marginally stable or a weak layer is present, and for the slopes above and below the wall.",
  });

  checks.push({
    id: "hydraulic",
    title: "Hydraulic failure",
    status: "not-evaluated",
    factor: null,
    required: null,
    citation: "§9.2.3(3), §8.6",
    detail: "Not calculated. Section 9.2.3(3) says hydraulic failure of gravity walls is rare and points to §8.6.",
  });

  const structural = structuralBlock(data, geo);
  const serviceDiagram = service.N1 > 0 && service.e != null ? qDiagram(service.N1, service.e, geo.B) : null;

  const failing = checks.some((item) => item.status === "fail");
  const incomplete = checks.some((item) => item.status === "not-evaluated" && (item.id === "bearing"));
  let verdict = "pass";
  if (failing) verdict = "fail";
  else if (bearingStatus === "not-evaluated") verdict = "incomplete";

  return {
    ok: true,
    verdict,
    incomplete,
    warnings,
    notes,
    input: data,
    geometry: geo,
    stability,
    bearingCase,
    service,
    serviceDiagram,
    checks,
    structural,
  };
}

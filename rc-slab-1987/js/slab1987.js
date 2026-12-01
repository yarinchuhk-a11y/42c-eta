/**
 * Slab design to the Hong Kong Code of Practice for the Structural Use of Concrete
 * 1987 (Reprinted 1992), working-stress method. Clause 7 is not used.
 */
import {
  MODULAR_RATIO,
  TABLE_3_5,
  TABLE_3_6,
  TABLE_3_6_RATIOS,
  TABLE_3_7,
  TABLE_3_7_RATIOS,
  TABLE_3_12,
  TABLE_3_13,
  allowableSpanDepth,
  anchorageLength,
  barArea,
  concreteStresses,
  designElasticFlexure,
  designLoadFactorFlexure,
  elasticStresses,
  layerCentroidFromSoffit,
  localBondStress,
  maxBarsInLayer,
  minimumClearHorizontal,
  selfWeightKnM2,
  shearRequirement,
  slabDistributionRatio,
  slabMainRatio,
  spanDepthCheck,
  steelStresses,
  tabulatedCoefficient,
} from "../../rc-beam-1987/js/cop1987.js";

export function oneWayMoments({ dead, imposed, spanMm, place }) {
  const span = spanMm / 1000;
  const deadTotal = dead * span;
  const imposedTotal = imposed * span;
  if (place === "simple") {
    return { moment: (deadTotal + imposedTotal) * span / 8, face: "bottom", clause: "3.2.2" };
  }
  if (place === "cantilever") {
    return { moment: (deadTotal + imposedTotal) * span / 2, face: "top", clause: "3.2.2" };
  }
  const row = TABLE_3_5[place];
  if (!row) return { moment: null, face: "bottom", clause: "3.2.3" };
  const moment = deadTotal * span * row.dead + imposedTotal * span * row.imposed;
  return { moment, face: row.face, clause: "Table 3.5" };
}

export function twoWayCoefficients(kind, panel, ratio) {
  if (kind === "two-simple") {
    const ax = tabulatedCoefficient(TABLE_3_6_RATIOS, TABLE_3_6.ax, ratio);
    const ay = tabulatedCoefficient(TABLE_3_6_RATIOS, TABLE_3_6.ay, ratio);
    return {
      clause: "Table 3.6",
      positive: { bx: ax, by: ay },
      negative: { bx: { value: null }, by: { value: null } },
    };
  }
  const row = TABLE_3_7[panel] ?? TABLE_3_7.interior;
  return {
    clause: "Table 3.7",
    label: row.label,
    positive: {
      bx: tabulatedCoefficient(TABLE_3_7_RATIOS, row.positive.bx, ratio),
      by: { value: row.positive.by, status: "exact" },
    },
    negative: {
      bx: tabulatedCoefficient(TABLE_3_7_RATIOS, row.negative.bx, ratio),
      by: { value: row.negative.by, status: "exact" },
    },
  };
}

/** Clause 3.2.9. Lengths in mm. The 2.4 factor is dimensionless. The hollow-slab minimum uses 4 metres. */
export function concentratedEffectiveWidth({ loadWidth, x, span, solid = true, edgeDistance = null }) {
  const ratio = span > 0 ? x / span : 0;
  const spread = solid ? 2.4 * x * (1 - ratio) : 4 * ratio * (1 - ratio) * 1000;
  const full = loadWidth + spread;
  if (edgeDistance == null) return full;
  return Math.min(full, full / 2 + edgeDistance);
}

/** Clause 3.7.10(5) and 3.7.13. Lengths in mm, w in kN/m², result in kNm. */
export function flatSlabMoment(w, length, width, headDiameter) {
  const l1 = length / 1000;
  const l2 = width / 1000;
  const d = headDiameter / 1000;
  return (w * l2 / 8) * (l1 - (2 * d) / 3) ** 2;
}

/** Clause 3.7.5. Returns the minimum thickness in mm. */
export function flatSlabThickness(length, { end = false, drops = false } = {}) {
  let divisor = 36;
  if (end && !drops) divisor = 32;
  else if (!end && drops) divisor = 40;
  else divisor = 36;
  return Math.max(125, length / divisor);
}

export function flatSlabShear({ shear, moment, perimeter, effectiveDepth, side, edge = false, equalSpans = false }) {
  if (!(perimeter > 0) || !(effectiveDepth > 0) || !(shear > 0)) {
    return { v: 0, factor: edge ? 1.25 : 1.15 };
  }
  const momentTerm = side > 0 ? (1.5 * moment) / (shear * side) : (moment > 0 ? Infinity : 0);
  const raw = (edge ? 1.25 : 1) + (Number.isFinite(momentTerm) ? momentTerm : 0);
  let factor = edge ? Math.max(1.25, raw) : Math.max(1.15, raw);
  if (!Number.isFinite(momentTerm)) factor = Infinity;
  if (edge && equalSpans) factor = 1.4;
  return { v: (shear / (perimeter * effectiveDepth)) * factor, factor };
}

export function designSlab(raw) {
  const input = normaliseSlab(raw);
  if (input.error) return { ok: false, input, checks: [{ clause: "Input", detail: input.error, pass: false }], steps: [], notes: [] };
  if (input.kind === "flat") return designFlat(input);
  if (input.kind === "ribbed") return designRibbed(input);
  if (input.kind === "two-simple" || input.kind === "two-restrained") return designTwoWay(input);
  return designOneWay(input);
}

function designOneWay(input) {
  const loads = loadsOf(input);
  const bending = input.load > 0
    ? concentratedMoment(input, loads)
    : oneWayMoments({ dead: loads.dead, imposed: loads.imposed, spanMm: input.span, place: input.place });
  const shear = oneWayShear(input, loads);
  const strip = input.load > 0 ? bending.width : 1000;
  const designed = designStrip({
    input,
    breadth: strip,
    moment: Math.abs(bending.moment),
    shear: shear.force ?? 0,
    face: bending.face,
    depthKey: input.place === "cantilever" ? "slab-cantilever" : input.place === "simple" ? "slab-one-simple" : "slab-one-continuous",
  });
  designed.steps.unshift(
    { group: "Load", symbol: "w", clause: "2.2", value: loads.total, digits: 2, unit: "kN/m²", detail: "Self-weight from 2400 kg/m³ plus finishes and imposed load." },
    { group: "Moment", symbol: "M", clause: bending.clause, value: bending.moment, digits: 2, unit: "kNm", detail: bending.detail || "Working moment for a one-metre strip, unless a concentrated load sets the effective width." },
  );
  recordShearSource(designed, shear, "span");
  const distribution = slabDistributionRatio(input.deformed) * input.h * strip;
  designed.notes.push({
    clause: "3.2.1(3)",
    text: `Distribution steel at right angles to the main bars is at least ${Math.ceil(distribution)} mm² in this strip, at a pitch not exceeding 5 times the effective depth.`,
  });
  designed.ok = allPassed(designed.checks) && designed.tension?.feasible !== false;
  return designed;
}

function designTwoWay(input) {
  const loads = loadsOf(input);
  const ratio = input.ly / input.lx;
  const coefficients = twoWayCoefficients(input.kind, input.panel, ratio);
  const w = loads.total;
  const lx = input.lx / 1000;
  const momentOf = (coefficient) => (coefficient?.value > 0 && lx > 0 ? coefficient.value * w * lx * lx : 0);
  const actions = [
    { direction: "short", sign: "positive", moment: momentOf(coefficients.positive.bx), face: "bottom" },
    { direction: "long", sign: "positive", moment: momentOf(coefficients.positive.by), face: "bottom" },
    { direction: "short", sign: "negative", moment: momentOf(coefficients.negative.bx), face: "top" },
    { direction: "long", sign: "negative", moment: momentOf(coefficients.negative.by), face: "top" },
  ].filter((action) => action.moment > 0);
  for (const action of actions) action.outer = layerIsOuter(action, actions);
  const positiveShort = momentOf(coefficients.positive.bx);
  const positiveLong = momentOf(coefficients.positive.by);
  const governing = [...actions].sort((a, b) => b.moment - a.moment)[0] ?? null;
  if (governing) governing.governing = true;
  const designed = designStrip({
    input,
    breadth: 1000,
    moment: governing?.moment ?? 0,
    shear: input.shear > 0 ? input.shear : (w * lx) / 2,
    face: governing?.face ?? "bottom",
    outerBar: governing ? governing.outer : true,
    depthKey: input.kind === "two-simple" ? "slab-two-simple" : "slab-two-continuous",
  });
  for (const action of actions) {
    if (action.governing) {
      action.Ast = designed.flexure?.designAst ?? 0;
      action.area = designed.flexure?.Ast ?? 0;
      continue;
    }
    const sized = requiredArea({ ...input, moment: action.moment, breadth: 1000, outer: action.outer });
    const minimum = slabMainRatio(input.deformed) * 1000 * input.h;
    action.Ast = sized.Ast ?? 0;
    action.area = Math.max(sized.Ast ?? 0, sized.ok === false ? 0 : minimum);
    if (sized.ok === false) {
      designed.checks.push({
        clause: coefficients.clause,
        detail: `${momentLabel(action)} cannot be resisted at the permissible stresses with this thickness.`,
        pass: false,
      });
    }
  }
  designed.actions = actions;
  const extras = actions.filter((action) => !action.governing);
  if (extras.length) {
    designed.notes.push({
      clause: coefficients.clause,
      text: `Reinforcement is required for every moment the table lists, not only the governing bars. ${extras.map((action) => `${momentLabel(action)} is ${action.moment.toFixed(2)} kNm per metre and needs about ${Math.ceil(action.area)} mm² per metre`).join(". ")}. The arrangement above is for the governing moment.`,
    });
  }
  if (input.monolithic && input.kind === "two-restrained") {
    const supportMoment = (2 / 3) * Math.max(positiveShort, positiveLong);
    designed.notes.push({
      clause: "3.2.4(2)(b)(vi)",
      text: `Where a discontinuous edge is monolithic with its support, provide for a negative moment of ${supportMoment.toFixed(2)} kNm per metre, two-thirds of the Table 3.7 mid-span moment.`,
    });
  }
  const corner = cornerSteel(input, Math.max(positiveShort, positiveLong));
  if (corner) designed.notes.push(corner);
  const shortBeam = w * lx ** 2 / 4;
  const longBeam = (w * lx * (input.ly / 1000) - 2 * shortBeam) / 2;
  designed.notes.push({
    clause: "Fig. 3.1",
    text: `On the 45-degree division, each shorter supporting beam carries about ${shortBeam.toFixed(2)} kN and each longer supporting beam about ${Math.max(0, longBeam).toFixed(2)} kN.`,
  });
  const ratioText = Number.isFinite(ratio) ? ratio.toFixed(3) : "—";
  const governingText = governing ? `${momentLabel(governing)} governs.` : "No Table 3.6 or Table 3.7 moment was calculated.";
  designed.steps.unshift({
    group: "Moment",
    symbol: "Mx",
    clause: coefficients.clause,
    value: governing?.moment ?? 0,
    digits: 2,
    unit: "kNm/m",
    detail: `${coefficients.label || "Simply supported slab"}. Ly/Lx = ${ratioText}. Moments are coefficient × w × Lx². ${governingText}`,
  });
  const longNegative = actions.find((action) => action.direction === "long" && action.sign === "negative");
  if (longNegative && !longNegative.governing) {
    designed.steps.splice(1, 0, {
      group: "Moment",
      symbol: "Myn",
      clause: coefficients.clause,
      value: longNegative.moment,
      digits: 2,
      unit: "kNm/m",
      detail: `Long-span negative moment, coefficient × w × Lx². Provide about ${Math.ceil(longNegative.area)} mm² per metre in the long direction as well as the short-span bars.`,
    });
  }
  if (!(input.ly >= input.lx - 1e-9)) {
    designed.checks.push({
      clause: "3.2.4",
      detail: "Lx is the shorter span in Tables 3.6 and 3.7. Enter the shorter span as Lx and the longer span as Ly.",
      pass: false,
    });
  }
  const adjacent = [coefficients.positive?.bx, coefficients.positive?.by, coefficients.negative?.bx, coefficients.negative?.by]
    .some((item) => item?.status === "adjacent-envelope");
  if (adjacent) {
    designed.notes.push({
      clause: coefficients.clause,
      text: "Ly/Lx falls between tabulated ratios. The Code does not authorise interpolation in this table, so each coefficient used is the larger of the two adjacent values.",
    });
  }
  designed.ok = allPassed(designed.checks) && designed.tension?.feasible !== false;
  return designed;
}

function designFlat(input) {
  const loads = loadsOf(input);
  const m0 = flatSlabMoment(loads.total, input.span, input.ly, input.head);
  const end = input.panel === "exterior";
  const thickness = Math.max(
    flatSlabThickness(input.span, { end, drops: input.drops }),
    flatSlabThickness(input.ly, { end, drops: input.drops }),
  );
  const portion = flatPortion(input);
  const stripMoment = m0 * portion.fraction;
  const stripWidth = portion.width;
  const designed = designStrip({
    input,
    breadth: stripWidth,
    moment: Math.abs(stripMoment),
    shear: 0,
    face: portion.face,
    depthKey: input.drops ? "slab-two-continuous" : "slab-two-continuous",
  });
  designed.checks.unshift({
    clause: "3.7.5",
    detail: `Slab thickness is ${input.h} mm. The empirical minimum for this panel is ${thickness.toFixed(0)} mm.`,
    pass: input.h + 1e-6 >= thickness,
  });
  const ratio = Math.max(input.span, input.ly) / Math.min(input.span, input.ly);
  designed.checks.push({
    clause: "3.7.11(2)",
    detail: `The panel side ratio is ${ratio.toFixed(2)}. The empirical moments apply when the ratio does not exceed 4:3 and the slab is one of at least three rows in each direction.`,
    pass: ratio <= 4 / 3 + 1e-9 && input.series,
  });
  if (input.columnShear > 0 && input.perimeter > 0) {
    const d = designed.flexure?.d ?? (input.h - input.cover - 8);
    const sideAssumed = !(input.perimeterSide > 0);
    const shear = flatSlabShear({
      shear: input.columnShear * 1e3,
      moment: Math.abs(input.columnMoment) * 1e6,
      perimeter: input.perimeter,
      effectiveDepth: d,
      side: sideAssumed ? input.perimeter / 4 : input.perimeterSide,
      edge: input.columnEdge,
      equalSpans: input.equalSpans,
    });
    const concrete = concreteStresses(input.concreteGrade, { wind: input.wind, deformed: input.deformed });
    const limit = input.h < 250 || shear.v <= 0.8 * concrete.pv ? 0.8 * concrete.pv : 3.5 * concrete.pv;
    const sideNote = sideAssumed && Math.abs(input.columnMoment) > 0
      ? " The side parallel to the axis of bending was not entered, so c is taken as one quarter of the perimeter."
      : "";
    designed.checks.push({
      clause: "3.7.6",
      detail: `Nominal shear stress is ${shear.v.toFixed(3)} N/mm² with factor ${shear.factor.toFixed(2)}. The limit used from clause 3.7.6 is ${limit.toFixed(3)} N/mm².${sideNote}`,
      pass: Number.isFinite(shear.v) && shear.v <= limit + 1e-6,
    });
    if (input.h < 250 && shear.v > 0.8 * concrete.pv) {
      designed.notes.push({ clause: "3.7.6", text: "For a slab thinner than 250 mm, shear reinforcement is assumed not to contribute." });
    }
  } else {
    designed.checks.push({
      clause: "3.7.6",
      state: "unchecked",
      pass: null,
      detail: "Not checked. Enter the column shear and the shear perimeter for clause 3.7.6. A flat slab is not given an overall pass while punching shear has not been checked.",
    });
  }
  designed.steps.unshift({
    group: "Moment",
    symbol: "M0",
    clause: "3.7.13",
    value: m0,
    digits: 2,
    unit: "kNm",
    detail: `M0 = w L2 / 8 × (L1 − 2D/3)². This ${portion.name} takes ${(portion.fraction * 100).toFixed(0)}% of M0.`,
  });
  designed.notes.push({
    clause: "3.7.15",
    text: "Forty percent of the positive reinforcement should extend to within 0.125L of the column centre-line. Negative reinforcement should extend an average of at least 0.25L into the adjacent panel, and no bar less than 0.2L.",
  });
  designed.notes.push({
    clause: "3.7.10",
    text: "The continuous-frame method of clause 3.7.10 needs a frame analysis. This page uses the empirical moments in clause 3.7.13.",
  });
  designed.ok = allPassed(designed.checks);
  return designed;
}

function designRibbed(input) {
  const loads = loadsOf(input, input.h);
  const spacing = input.ribSpacing;
  const metres = spacing / 1000;
  const dead = loads.dead * metres;
  const imposed = loads.imposed * metres;
  const bending = oneWayMoments({ dead, imposed, spanMm: input.span, place: input.place });
  const topping = input.topping;
  const ribDepth = input.h - topping;
  const shear = oneWayShear(
    { ...input, shear: input.shear > 0 ? input.shear * metres : input.shear },
    { total: loads.total * metres },
  );
  const designed = designStrip({
    input: { ...input, h: input.h, cover: input.slipTiles ? 12 : input.cover },
    breadth: input.b + (input.blocksContribute ? input.blockWall : 0),
    barBreadth: input.b,
    moment: Math.abs(bending.moment),
    shear: shear.force ?? 0,
    face: bending.face,
    depthKey: input.place === "cantilever" ? "beam-cantilever" : input.place === "simple" ? "beam-simple" : "beam-continuous",
    beamCover: true,
    rib: true,
  });
  const clear = spacing - input.b;
  designed.checks.push(
    { clause: "3.2.10(7)", detail: `Rib width is ${input.b} mm. The minimum is 65 mm.`, pass: input.b + 1e-6 >= 65 },
    { clause: "3.2.10(7)", detail: `Rib depth below the topping is ${ribDepth.toFixed(0)} mm. It must not exceed four times the rib width (${4 * input.b} mm).`, pass: ribDepth <= 4 * input.b + 1e-6 },
    { clause: "3.2.10(7)", detail: `Rib spacing is ${spacing} mm. The maximum is 1000 mm centre to centre.`, pass: spacing <= 1000 + 1e-6 },
    { clause: "3.2.10(6)", detail: `Topping is ${topping} mm. ${toppingSentence(input, clear)}`, pass: topping + 1e-6 >= toppingMinimum(input, clear) },
  );
  designed.notes.push({
    clause: "3.2.10(8)",
    text: "At least half of the main tensile steel should reach the bearing. If the floor is treated as simply supported, steel over the support of at least a quarter of the mid-span area should extend 0.1 of the clear span into each bay.",
  });
  designed.notes.push({
    clause: "3.2.10",
    text: "Hollow-block permanent formwork is not counted for strength in this check unless a block wall is entered as contributing to the rib.",
  });
  recordShearSource(designed, shear, "rib");
  designed.ok = allPassed(designed.checks) && designed.tension?.feasible !== false;
  return designed;
}

function designStrip({ input, breadth, moment, shear, face, depthKey, outerBar = true, beamCover = false, rib = false, barBreadth = null }) {
  const concrete = concreteStresses(input.concreteGrade, { wind: input.wind, deformed: input.deformed });
  const steel = steelStresses(input.steelGrade, { wind: input.wind });
  const notes = [];
  const checks = [];
  const coverNeed = beamCover ? Math.max(25, input.bar) : Math.max(15, input.bar);
  const provided = input.provided;
  const bar = provided?.diameter ?? input.bar;
  const centroid = layerCentroidFromSoffit({
    cover: input.cover,
    linkDiameter: 0,
    barDiameter: outerBar ? bar : bar + input.bar,
    layers: 1,
    aggregate: input.hagg,
  });
  const d = input.h - (outerBar ? input.cover + bar / 2 : input.cover + input.bar + bar / 2);
  const required = flexureArea({
    method: input.method,
    b: breadth,
    d,
    d2: input.cover + bar / 2,
    moment: moment * 1e6,
    pcb: concrete.pcb,
    pst: steel.pst,
    psc: steel.psc,
    h: input.h,
  });
  const minimum = slabMainRatio(input.deformed) * breadth * input.h;
  const areaNeeded = Math.max(required.Ast ?? 0, minimum);
  const arrangement = provided
    ? providedStripSteel({
      provided,
      breadth: rib ? (barBreadth ?? breadth) : breadth,
      cover: input.cover,
      aggregate: input.hagg,
      rib,
    })
    : arrangeSlabBars({ area: areaNeeded, breadth: rib ? (barBreadth ?? breadth) : breadth, cover: input.cover, aggregate: input.hagg, preferred: input.bar, effectiveDepth: d });
  const shearResult = shear > 0 ? shearRequirement({
    shearForce: shear * 1e3,
    breadth,
    effectiveDepth: d,
    pv: concrete.pv,
    psv: steel.psv,
    shearGrade: input.steelGrade,
    slabsExemptNominal: true,
  }) : null;
  checks.push({
    clause: beamCover ? "3.1.7(3)" : "3.1.7(4)",
    detail: `Cover is ${input.cover} mm and the bar is ${bar} mm. This member requires at least ${coverNeed} mm.`,
    pass: input.cover + 1e-6 >= (beamCover ? 25 : 15) && input.cover + 1e-6 >= bar,
  });
  if (arrangement.spacing) {
    checks.push({
      clause: "3.1.8",
      detail: `Main-bar pitch is ${Math.round(arrangement.spacing)} mm. The maximum is 3 times the effective depth (${(3 * d).toFixed(0)} mm).`,
      pass: arrangement.spacing <= 3 * d + 1e-6,
    });
    const clear = arrangement.spacing - arrangement.diameter;
    checks.push({
      clause: "3.1.8",
      detail: `Clear gap is ${clear.toFixed(0)} mm. The minimum is the greater of the bar diameter and 5 mm more than the ${input.hagg} mm aggregate.`,
      pass: clear + 1e-6 >= minimumClearHorizontal(arrangement.diameter, input.hagg),
    });
  }
  checks.push({
    clause: "3.2.1(3)",
    detail: `Main steel is ${Math.round(arrangement.area || 0)} mm². Flexure needs ${Math.round(required.Ast || 0)} mm² and the minimum percentage needs ${Math.round(minimum)} mm².`,
    pass: (arrangement.area || 0) + 1e-6 >= areaNeeded && required.ok !== false,
  });
  if (shearResult) {
    checks.push({
      clause: "3.2.7(1)",
      detail: `Shear stress is ${shearResult.v.toFixed(3)} N/mm². pv is ${concrete.pv} N/mm². Nominal links are not required in a slab while v is below 0.5 pv.`,
      pass: shearResult.stressOk && (shearResult.mode === "none" || shearResult.mode === "nominal"),
    });
    if (shearResult.mode === "half" || shearResult.mode === "full") {
      notes.push({ clause: "3.2.7(1)(e)", text: `Shear stress is above the slab exemption. Provide links for ${shearResult.mode === "full" ? "the whole shear" : "half the shear"}, Asv/s = ${shearResult.asvPerS.toFixed(3)} mm²/mm.` });
    }
  }
  if (input.span > 0 && input.method !== "load-factor" && required.fs != null) {
    const allowed = allowableSpanDepth(depthKey, required.fs, required.fc ?? 0);
    const actual = input.span / input.h;
    if (allowed) {
      checks.push({
        clause: "3.1.9(1)",
        detail: `Span/overall depth is ${actual.toFixed(2)}. Table 3.3, modified for the stresses, allows ${allowed.toFixed(2)}.`,
        pass: actual <= allowed + 1e-6,
      });
    }
  } else if (input.span > 0 && input.method === "load-factor") {
    const worked = arrangement.area > 0 && d > 0 && moment > 0
      ? elasticStresses({
        b: breadth,
        d,
        d2: input.cover + bar / 2,
        Ast: arrangement.area,
        Asc: 0,
        m: MODULAR_RATIO,
      }, moment * 1e6)
      : null;
    const known = worked && Number.isFinite(worked.fs) && Number.isFinite(worked.fc);
    const stiffness = spanDepthCheck({
      memberKey: depthKey,
      span: input.span,
      overallDepth: input.h,
      steelStress: known ? worked.fs : null,
      concreteStress: known ? worked.fc : null,
      loadFactor: true,
    });
    if (stiffness) checks.push(stiffness);
  }
  if (arrangement.diameter && arrangement.count > 0 && shear > 0) {
    const bond = localBondStress(shear * 1e3, d, arrangement.diameter, arrangement.count || 1);
    checks.push({
      clause: "3.1.10(2)",
      detail: `Local bond stress is ${bond.toFixed(3)} N/mm². The permissible value is ${concrete.pbl.toFixed(3)} N/mm².`,
      pass: bond <= concrete.pbl + 1e-6,
    });
    notes.push({
      clause: "3.1.10(1)",
      text: `Anchorage from a bar stressed to ${Math.min(steel.pst, required.fs || steel.pst).toFixed(0)} N/mm² is ${anchorageLength(arrangement.diameter, Math.min(steel.pst, required.fs || steel.pst), concrete.pba, true).toFixed(0)} mm, and at least 12 diameters past the point where the bar is no longer required.`,
    });
  }
  const failed = checks.some((check) => check.pass === false) || arrangement.feasible === false || required.ok === false;
  return {
    ok: !failed,
    input,
    face,
    concrete,
    steel,
    flexure: { ...required, d, Ast: areaNeeded, designAst: required.Ast },
    tension: arrangement,
    shear: shearResult,
    checks,
    notes,
    steps: [
      { group: "Section", symbol: "d1", clause: "3.2.1(1)", value: d, digits: 1, unit: "mm", detail: "Effective depth to the centre of the tension steel." },
      { group: "Flexure", symbol: "Ast", clause: input.method === "load-factor" ? "3.2.6" : "3.1.3", value: required.Ast, digits: 0, unit: "mm²", detail: "Tension steel required by the selected working-stress method, before the slab minimum." },
      { group: "Materials", symbol: "pst", clause: "Table 3.2", value: steel.pst, digits: 0, unit: "N/mm²", detail: steel.label },
      { group: "Materials", symbol: "pcb", clause: "Table 3.1", value: concrete.pcb, digits: 2, unit: "N/mm²", detail: `Grade ${concrete.grade}. Modular ratio ${MODULAR_RATIO}.` },
    ],
  };
}

function flexureArea({ method, b, d, d2, moment, pcb, pst, psc, h }) {
  if (!(moment > 0)) return { ok: true, Ast: 0, Asc: 0, fs: 0, fc: 0 };
  if (!(d > 0) || !(b > 0)) {
    return { ok: false, Ast: null, Asc: 0, fs: null, fc: null, reason: "The effective depth is not positive." };
  }
  const common = { b, d, d2, moment, pcb, pst, psc, compressionCapArea: b * h };
  return method === "load-factor"
    ? designLoadFactorFlexure(common)
    : designElasticFlexure({ ...common, m: MODULAR_RATIO });
}

function requiredArea(args) {
  const concrete = concreteStresses(args.concreteGrade, { deformed: args.deformed });
  const steel = steelStresses(args.steelGrade);
  const d = args.h - args.cover - (args.outer ? args.bar / 2 : args.bar * 1.5);
  return flexureArea({
    method: args.method,
    b: args.breadth,
    d,
    d2: args.cover + args.bar / 2,
    moment: args.moment * 1e6,
    pcb: concrete.pcb,
    pst: steel.pst,
    psc: steel.psc,
    h: args.h,
  });
}

function arrangeSlabBars({ area, breadth, cover, aggregate, preferred, effectiveDepth }) {
  const diameters = [preferred, 10, 12, 16, 20, 25].filter((diameter, index, list) => list.indexOf(diameter) === index);
  for (const diameter of diameters) {
    const edge = cover + diameter / 2;
    const available = breadth - 2 * edge;
    if (available <= 0) continue;
    const minPitch = diameter + minimumClearHorizontal(diameter, aggregate);
    const maxCount = Math.floor(available / minPitch + 1e-9) + 1;
    const countForArea = Math.max(2, Math.ceil((area - 1e-6) / barArea(diameter)));
    const countForPitch = Math.max(2, Math.ceil(available / (3 * effectiveDepth)) + 1);
    const count = Math.max(countForArea, countForPitch);
    if (count > maxCount) continue;
    const spacing = count > 1 ? available / (count - 1) : available;
    return {
      feasible: true,
      diameter,
      count,
      layers: 1,
      countPerLayer: count,
      spacing,
      area: count * barArea(diameter),
      text: `${diameter} mm at ${Math.floor(spacing)} mm`,
    };
  }
  return { feasible: false, diameter: preferred, count: 0, spacing: null, area: 0, text: "No bar spacing fits" };
}

function loadsOf(input, thickness = input.h) {
  const self = selfWeightKnM2(thickness);
  const dead = self + input.finish;
  return { self, dead, imposed: input.imposed, total: dead + input.imposed };
}

function recordShearSource(designed, shear, member) {
  const piece = member === "rib" ? "one rib" : "the span";
  if (shear.source === "required") {
    designed.checks.push({
      clause: "3.2.7",
      state: "unchecked",
      pass: null,
      detail: "Not checked. Table 3.5 gives bending moments, not shear. Enter the design shear for this continuous span. Half the load on the span is the simply-supported reaction and is not used.",
    });
  } else if (shear.source === "simple") {
    designed.notes.push({
      clause: "3.2.7",
      text: `No design shear was entered. The shear used is half the total load on ${piece}, from equilibrium of a simply-supported span. It is not a Table 3.5 coefficient.`,
    });
  } else if (shear.source === "cantilever") {
    designed.notes.push({
      clause: "3.2.7",
      text: `No design shear was entered. The shear used is the full load on ${piece}, from equilibrium of the cantilever.`,
    });
  } else if (shear.source === "entered" && member === "rib") {
    designed.notes.push({
      clause: "3.2.7",
      text: "The entered shear, in kN/m, is applied to one rib at the stated centre spacing.",
    });
  }
}

function providedStripSteel({ provided, breadth, cover, aggregate, rib }) {
  const diameter = Number(provided.diameter);
  const spacing = Number(provided.spacing);
  const one = diameter > 0 ? barArea(diameter) : 0;
  if (!(diameter > 0) || !(spacing > 0) || !(breadth > 0)) {
    return {
      feasible: false,
      diameter: diameter > 0 ? diameter : null,
      count: 0,
      spacing: spacing > 0 ? spacing : null,
      area: 0,
      text: "Enter a bar size and a spacing",
    };
  }
  if (!rib) {
    const count = breadth / spacing;
    const area = count * one;
    return {
      feasible: true,
      diameter,
      count,
      spacing,
      area,
      text: `${diameter} mm at ${spacing} mm`,
    };
  }
  const placed = barsInRib({ breadth, cover, diameter, spacing, aggregate });
  return {
    feasible: placed.fits && placed.count > 0,
    diameter,
    count: placed.count,
    spacing: placed.count > 1 ? spacing : null,
    area: placed.count * one,
    text: placed.count > 0 ? `${placed.count} no. ${diameter} mm in the rib` : "No bar fits in the rib",
  };
}

function barsInRib({ breadth, cover, diameter, spacing, aggregate }) {
  const centreSpan = breadth - 2 * cover - diameter;
  if (!(centreSpan >= 0)) return { count: 0, fits: false };
  const count = Math.floor(centreSpan / spacing + 1e-9) + 1;
  const minPitch = diameter + minimumClearHorizontal(diameter, aggregate);
  const pitchOk = count === 1 || spacing + 1e-6 >= minPitch;
  const within = (count - 1) * spacing <= centreSpan + 1e-6;
  return { count, fits: count >= 1 && pitchOk && within };
}

function oneWayShear(input, loads) {
  if (input.shear > 0) return { force: input.shear, source: "entered" };
  const span = input.span / 1000;
  if (input.place === "cantilever") return { force: loads.total * span, source: "cantilever" };
  if (input.place === "simple") return { force: (loads.total * span) / 2, source: "simple" };
  return { force: null, source: "required" };
}

function allPassed(checks) {
  return checks.every((check) => check.pass === true);
}

function layerIsOuter(action, actions) {
  if (action.direction === "short") return true;
  return !actions.some((other) => other.direction === "short" && other.face === action.face);
}

function momentLabel(action) {
  const span = action.direction === "short" ? "Short-span" : "Long-span";
  const sign = action.sign === "negative" ? "negative" : "positive";
  return `${span} ${sign} reinforcement`;
}

function yesNo(value, fallback = false) {
  if (value == null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value).trim().toLowerCase();
  if (text === "yes" || text === "true") return true;
  if (text === "no" || text === "false") return false;
  return fallback;
}

function concentratedMoment(input, loads) {
  const span = input.span;
  const x = Math.min(Math.max(input.position, 0), span);
  const width = concentratedEffectiveWidth({
    loadWidth: input.loadWidth,
    x,
    span,
    solid: true,
    edgeDistance: input.edgeDistance > 0 ? input.edgeDistance : null,
  });
  const moment = input.load * (x / 1000) * ((span - x) / 1000) / (span / 1000);
  return {
    moment,
    width,
    face: "bottom",
    clause: "3.2.9",
    detail: `The concentrated load produces ${moment.toFixed(2)} kNm, resisted by an effective width of ${width.toFixed(0)} mm.`,
  };
}

function cornerSteel(input, positiveMoment) {
  if (!(positiveMoment > 0) || input.kind !== "two-restrained") return null;
  const fullCorners = { adjacent: 1, "four-edges": 4, "three-edges": 2 }[input.panel] ?? 0;
  const halfCorners = { "one-edge": 2, adjacent: 2, "two-short": 0, "two-long": 0, "three-edges": 2, "four-edges": 0 }[input.panel] ?? 0;
  if (input.panel === "interior") return { clause: "3.2.4(2)(b)(v)", text: "All four edges are continuous, so corner torsion reinforcement is not required." };
  return {
    clause: "3.2.4(2)(b)(v)",
    text: `Corner torsion steel, in each of four layers, is three-quarters of the steel for the maximum positive moment where neither edge is continuous (${fullCorners} corner${fullCorners === 1 ? "" : "s"}), and half of that where only one edge is continuous (${halfCorners} corner${halfCorners === 1 ? "" : "s"}). Extend it one-fifth of the shorter span.`,
  };
}

function flatPortion(input) {
  const width = input.ly / 2;
  if (input.panel === "interior") {
    const row = input.drops ? TABLE_3_13.interior.drops : TABLE_3_13.interior.plain;
    const bag = input.face === "top" ? row.negative : row.positive;
    const fraction = input.strip === "middle" ? bag.middle : bag.column;
    return { fraction, width: input.strip === "middle" ? input.ly - width : width, face: input.face, name: `${input.strip} strip` };
  }
  const table = input.drops ? TABLE_3_13.exterior.drops : TABLE_3_13.exterior.plain;
  const row = table[input.station] ?? table.positive;
  const wall = input.edgeSupport === "wall";
  const fraction = input.strip === "middle"
    ? (wall ? row.middleWall : row.middleSupports)
    : (wall ? row.columnWall : row.columnSupports);
  return { fraction, width, face: input.station === "positive" ? "bottom" : "top", name: `${input.strip} strip, ${input.station}` };
}

function toppingMinimum(input, clear) {
  if (input.blocksContribute && clear <= 450) return input.jointed ? 25 : 30;
  if (!input.blocksContribute && input.permanentBlocks) return Math.max(40, clear / 12);
  return 50;
}

function toppingSentence(input, clear) {
  return `The minimum for these blocks and a clear rib gap of ${clear.toFixed(0)} mm is ${toppingMinimum(input, clear).toFixed(0)} mm.`;
}

function normaliseSlab(raw) {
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
  const kind = raw.kind || "one";
  const needsLy = kind === "two-simple" || kind === "two-restrained" || kind === "flat";
  const ribbed = kind === "ribbed";
  const h = positive(raw.h);
  const span = positive(raw.span ?? raw.lx);
  const ly = needsLy ? positive(raw.ly) : num(raw.ly, 0);
  const cover = positive(raw.cover);
  const ribBreadth = ribbed ? positive(raw.b) : num(raw.b, 125);
  const ribSpacing = ribbed ? positive(raw.ribSpacing) : num(raw.ribSpacing, 600);
  const topping = ribbed ? positive(raw.topping) : num(raw.topping, 50);
  const head = kind === "flat" ? positive(raw.head) : num(raw.head, 1000);
  const missing = [];
  if (h == null) missing.push("thickness h");
  if (span == null) missing.push("span Lx");
  if (needsLy && ly == null) missing.push("long span Ly");
  if (cover == null) missing.push("cover");
  if (ribbed && ribBreadth == null) missing.push("rib breadth");
  if (ribbed && ribSpacing == null) missing.push("rib spacing");
  if (ribbed && topping == null) missing.push("topping");
  if (kind === "flat" && head == null) missing.push("column head D");
  if (missing.length) {
    return { error: `Enter a positive ${missing.join(", ")}. Blank or zero geometry is not a section.` };
  }
  const input = {
    kind,
    h,
    cover,
    bar: num(raw.bar, 12),
    hagg: num(raw.hagg, 20),
    span,
    lx: span,
    ly,
    place: raw.place || "simple",
    panel: raw.panel || "interior",
    concreteGrade: num(raw.concreteGrade, 30),
    steelGrade: num(raw.steelGrade, 460),
    deformed: raw.deformed !== false,
    wind: Boolean(raw.wind),
    finish: num(raw.finish, 1),
    imposed: num(raw.imposed, 2.5),
    shear: num(raw.shear, 0),
    method: raw.method === "load-factor" ? "load-factor" : "elastic",
    load: num(raw.load, 0),
    loadWidth: num(raw.loadWidth, 100),
    position: num(raw.position, span / 2),
    edgeDistance: num(raw.edgeDistance, 0),
    monolithic: yesNo(raw.monolithic),
    drops: yesNo(raw.drops),
    head,
    strip: raw.strip || "column",
    face: raw.face || "top",
    station: raw.station || "interior-negative",
    edgeSupport: raw.edgeSupport || "column",
    series: raw.series !== false,
    columnShear: num(raw.columnShear, 0),
    columnMoment: num(raw.columnMoment, 0),
    perimeter: num(raw.perimeter, 0),
    perimeterSide: num(raw.perimeterSide, 0),
    columnEdge: yesNo(raw.columnEdge),
    equalSpans: yesNo(raw.equalSpans),
    b: ribBreadth,
    ribSpacing,
    topping,
    blocksContribute: Boolean(raw.blocksContribute),
    blockWall: num(raw.blockWall, 20),
    permanentBlocks: raw.permanentBlocks !== false,
    jointed: Boolean(raw.jointed),
    slipTiles: Boolean(raw.slipTiles),
    provided: raw.provided ?? null,
  };
  return input;
}

export { maxBarsInLayer };

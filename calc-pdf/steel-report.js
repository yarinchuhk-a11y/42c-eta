import { citeOf, formatCalc, overallWord, pdfFilename, statusWord } from "./format.js";

function finite(value) {
  return value != null && value !== "" && Number.isFinite(Number(value));
}

function property(symbol, value, unit, digits) {
  if (!finite(value)) return null;
  return { symbol, value: formatCalc(value, digits), unit };
}

function properties(section) {
  if (!section) return [];
  const column = (items) => items.filter(Boolean);
  return column([
    column([
      property("Wt", section.mass, "kg/m", 2),
      property("D", section.h, "mm", 1),
      property("B", section.b, "mm", 1),
      property("t", section.tw ?? section.t, "mm", 2),
      property("T", section.tf, "mm", 2),
      property("d", section.dWeb, "mm", 1),
    ]),
    column([
      property("A", section.A / 100, "cm²", 2),
      property("Ix", section.Ix / 1e4, "cm⁴", 1),
      property("Iy", section.Iy / 1e4, "cm⁴", 1),
      property("rx", section.ix / 10, "cm", 2),
      property("ry", section.iy / 10, "cm", 2),
    ]),
    column([
      property("Zx", section.Zx / 1e3, "cm³", 1),
      property("Zy", section.Zy / 1e3, "cm³", 1),
      property("Sx", section.Sx / 1e3, "cm³", 1),
      property("Sy", section.Sy / 1e3, "cm³", 1),
    ]),
  ]).filter((items) => items.length);
}

function adopted(check) {
  return check?.status === "pass" || check?.status === "fail";
}

function reason(check) {
  return [{
    type: "paragraph",
    text: check.detail || check.label || "This check is not completed.",
    cite: citeOf(check.clause),
    status: statusWord(check),
  }];
}

function resistanceCompare(check, symbol) {
  const unit = check.unit || "";
  const capacity = Number(check.capacity);
  const demand = Number(check.demand);
  const equal = Math.abs(capacity - demand) <= 1e-6 * Math.max(1, Math.abs(capacity));
  const op = equal ? "=" : capacity > demand ? ">" : "<";
  const comparison = { type: "compare", text: `${op} ${formatCalc(demand)}${unit ? ` ${unit}` : ""}`, status: statusWord(check) };
  if (String(symbol).length > 16) {
    return [
      { type: "field", label: "Capacity", value: `${formatCalc(capacity)}${unit ? ` ${unit}` : ""}`, cite: citeOf(check.clause) },
      comparison,
    ];
  }
  return [
    {
      type: "equation",
      lhs: symbol,
      rhs: formatCalc(capacity),
      unit,
      cite: citeOf(check.clause),
    },
    comparison,
  ];
}

function ratioIn(note, label) {
  const match = new RegExp(`${label.replace("/", "\\/")} = ([0-9]+(?:\\.[0-9]+)?)`).exec(note || "");
  return match ? Number(match[1]) : null;
}

function storedLimit(ratio, options) {
  const usable = options.filter((item) => finite(item.value));
  if (!usable.length || !finite(ratio)) return null;
  const sorted = [...usable].sort((a, b) => a.value - b.value);
  return sorted.find((item) => ratio <= item.value + 1e-4) || sorted[sorted.length - 1];
}

function limitComparison(symbol, ratio, axis, pairName, class2, class3) {
  const chosen = storedLimit(ratio, [
    { name: `β2${pairName}`, value: axis?.[class2] },
    { name: `β3${pairName}`, value: axis?.[class3] },
  ]);
  if (!chosen) return null;
  const op = ratio <= chosen.value + 1e-4 ? "≤" : ">";
  return {
    type: "rich",
    label: symbol,
    segments: [
      { t: symbol, italic: true, blue: true },
      ` = ${formatCalc(ratio, 2)} ${op} `,
      { t: formatCalc(chosen.value, 2), blue: true },
      ` (${chosen.name})`,
    ],
    cite: "Table 7.1",
  };
}

function conclusionWithoutRatios(check, note) {
  const detail = check.detail || check.label || "";
  if (note && detail.endsWith(note)) return detail.slice(0, detail.length - note.length).trim();
  return detail;
}

function buildClass(check, result) {
  const blocks = [];
  const classification = result.classification;
  const note = classification?.note || "";
  if (finite(classification?.eps) && finite(result.py)) {
    blocks.push({
      type: "rich",
      label: "Epsilon",
      segments: [
        { t: "ε", italic: true, blue: true },
        " = √(275 / py) = ",
        { t: formatCalc(classification.eps, 3), blue: true },
      ],
      cite: "Clause 7.2",
    });
  }
  const axis = classification?.axes?.x;
  const bOverT = ratioIn(note, "b/T");
  const dOverT = ratioIn(note, "d/t");
  const flange = axis ? limitComparison("b/T", bOverT, axis, "f", "beta2f", "beta3f") : null;
  const web = axis ? limitComparison("d/t", dOverT, axis, "w", "beta2w", "beta3w") : null;
  if (flange) blocks.push(flange);
  if (web) blocks.push(web);
  if (!flange && !web && note) blocks.push({ type: "detail", text: note });
  const conclusion = conclusionWithoutRatios(check, note);
  if (conclusion) {
    blocks.push({
      type: "paragraph",
      text: conclusion,
      cite: citeOf(check.clause),
      status: statusWord(check),
    });
  }
  return blocks;
}

function buildShear(check, trace) {
  if (!adopted(check)) return reason(check);
  const area = check.id === "shear-y" ? trace?.shear?.minor : trace?.shear?.major;
  const blocks = [];
  if (finite(area)) {
    blocks.push({ type: "equation", lhs: "Av", rhs: formatCalc(area, 0), unit: "mm²", cite: "Clause 8.2.1" });
  }
  blocks.push({
    type: "rich",
    label: "Shear capacity",
    segments: [
      { t: "Vc", italic: true, blue: true },
      " = ",
      { num: "py Av", den: "√3" },
      " = ",
      { t: `${formatCalc(check.capacity)} kN`, blue: true },
    ],
    cite: "Clause 8.2.1",
  });
  const capacity = Number(check.capacity);
  const demand = Number(check.demand);
  if (capacity > 0 && demand <= 0.6 * capacity + 1e-9) blocks.push({ type: "note", text: "Low shear condition." });
  else if (capacity > 0 && demand > 0.6 * capacity) blocks.push({ type: "note", text: "High shear condition." });
  blocks.push(...resistanceCompare(check, "Vc").slice(1));
  if (check.detail) blocks.push({ type: "detail", text: check.detail });
  return blocks;
}

function buildMoment(check) {
  if (!adopted(check)) return reason(check);
  const symbol = check.id === "mcy" ? "Mcy" : "Mcx";
  return [
    { type: "detail", text: check.detail },
    ...resistanceCompare(check, symbol),
  ];
}

function buildLtb(check, trace) {
  if (!adopted(check) || !trace?.ltb) return reason(check);
  const lateral = trace.ltb;
  const pb = lateral.pb || {};
  return [
    { type: "equation", lhs: "LE", rhs: formatCalc(lateral.le, 0), unit: "mm", cite: citeOf(lateral.clause) },
    { type: "equation", lhs: "λ", rhs: formatCalc(lateral.lambda, 2), unit: "", cite: "Clause 8.3.5.3" },
    { type: "detail", text: "λ = LE / ry" },
    { type: "equation", lhs: "x", rhs: formatCalc(lateral.x, 2), unit: "", cite: "Clause 8.3.5.3" },
    { type: "detail", text: "x = D / T" },
    { type: "equation", lhs: "v", rhs: formatCalc(lateral.v, 3), unit: "", cite: "Clause 8.3.5.3" },
    { type: "detail", text: "v = 1 / [1 + 0.05 (λ / x)²]^0.25" },
    { type: "equation", lhs: "u", rhs: formatCalc(lateral.u, 1), unit: "", cite: "Clause 8.3.5.3" },
    { type: "equation", lhs: "βw", rhs: formatCalc(lateral.betaW, 3), unit: "", cite: "Clause 8.3.5.2" },
    {
      type: "rich",
      label: "Equivalent slenderness",
      segments: [
        { t: "λLT", italic: true, blue: true },
        " = u v λ √βw = ",
        { t: formatCalc(lateral.lambdaLT, 2), blue: true },
      ],
      cite: "Clause 8.3.5.3",
    },
    { type: "equation", lhs: "λL0", rhs: formatCalc(pb.lambda0, 2), unit: "", cite: "Appendix 8.1" },
    { type: "detail", text: "λL0 = 0.4 π √(E / py). αLT = 7.0 for a rolled section." },
    { type: "equation", lhs: "ηLT", rhs: formatCalc(pb.eta, 3), unit: "", cite: "Appendix 8.1" },
    { type: "detail", text: "ηLT = αLT (λLT − λL0) / 1000, and not less than zero. Rolled sections use A8.5." },
    {
      type: "rich",
      label: "Euler strength",
      segments: [
        { t: "pE", italic: true },
        " = ",
        { num: "π² E", den: "λLT²" },
        " = ",
        { t: `${formatCalc(pb.pE, 1)} N/mm²`, blue: true },
      ],
      cite: "Appendix 8.1",
    },
    { type: "equation", lhs: "φLT", rhs: formatCalc(pb.phi, 1), unit: "N/mm²", cite: "Appendix 8.1" },
    { type: "detail", text: "φLT = [py + (ηLT + 1) pE] / 2" },
    { type: "equation", lhs: "pb", rhs: formatCalc(pb.pb, 2), unit: "N/mm²", cite: "Appendix 8.1" },
    { type: "detail", text: "pb = pE py / [φLT + √(φLT² − pE py)], not taken above py." },
    { type: "equation", lhs: "mLT", rhs: formatCalc(lateral.mlt, 2), unit: "", cite: "Table 8.4a" },
    ...resistanceCompare(check, "Mb"),
  ];
}

function buildTension(check, trace) {
  if (!adopted(check)) return reason(check);
  const blocks = [];
  if (finite(trace?.tension?.ae)) {
    blocks.push({ type: "equation", lhs: "Ae", rhs: formatCalc(trace.tension.ae, 0), unit: "mm²", cite: citeOf(check.clause) });
  }
  blocks.push({ type: "detail", text: check.detail });
  blocks.push({
    type: "rich",
    label: "Tension capacity",
    segments: [
      { t: "Pt", italic: true, blue: true },
      " = py Ae = ",
      { t: `${formatCalc(check.capacity)} kN`, blue: true },
    ],
    cite: citeOf(check.clause),
  });
  blocks.push(...resistanceCompare(check, "Pt").slice(1));
  return blocks;
}

function buildCompression(check, trace) {
  if (!adopted(check) || !trace?.compression) return reason(check);
  const compression = trace.compression;
  const blocks = [
    { type: "equation", lhs: "λx", rhs: formatCalc(compression.lambdaX, 2), unit: "", cite: "Clause 8.7.5" },
    { type: "equation", lhs: "λy", rhs: formatCalc(compression.lambdaY, 2), unit: "", cite: "Clause 8.7.5" },
  ];
  if (finite(compression.lambdaV)) {
    blocks.push({ type: "equation", lhs: "λv", rhs: formatCalc(compression.lambdaV, 2), unit: "", cite: "Clause 8.7.4" });
  }
  const axis = compression.x?.pc <= compression.y?.pc ? compression.x : compression.y;
  const parts = axis?.parts?.blended ? null : axis?.parts;
  if (parts) {
    blocks.push(
      { type: "detail", text: `${axis.note || "Table 8.7"}. Strut curve ${parts.curve}, α = ${formatCalc(parts.alpha, 1)}.` },
      { type: "equation", lhs: "λ0", rhs: formatCalc(parts.lambda0, 2), unit: "", cite: "Appendix 8.4" },
      { type: "equation", lhs: "η", rhs: formatCalc(parts.eta, 3), unit: "", cite: "Appendix 8.4" },
      { type: "detail", text: "η = α (λ − λ0) / 1000, and not less than zero." },
      {
        type: "rich",
        label: "Euler strength",
        segments: [
          { t: "pE", italic: true },
          " = ",
          { num: "π² E", den: "λ²" },
          " = ",
          { t: `${formatCalc(parts.pE, 1)} N/mm²`, blue: true },
        ],
        cite: "Appendix 8.4",
      },
      { type: "equation", lhs: "φ", rhs: formatCalc(parts.phi, 1), unit: "N/mm²", cite: "Appendix 8.4" },
      { type: "equation", lhs: "pc", rhs: formatCalc(parts.pc, 2), unit: "N/mm²", cite: "Appendix 8.4" },
    );
  } else if (axis?.parts?.blended) {
    blocks.push({ type: "detail", text: axis.note });
  }
  blocks.push({ type: "detail", text: check.detail });
  blocks.push({
    type: "rich",
    label: "Compressive capacity",
    segments: [
      { t: "Pc", italic: true, blue: true },
      " = Ag pc = ",
      { t: `${formatCalc(check.capacity)} kN`, blue: true },
    ],
    cite: citeOf(check.clause),
  });
  blocks.push(...resistanceCompare(check, "Pc").slice(1));
  return blocks;
}

function formatTerm(value) {
  if (!finite(value)) return "—";
  const digits = Math.abs(value) >= 100 ? 1 : Math.abs(value) >= 10 ? 2 : 3;
  return formatCalc(value, digits).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function fractionTerm(numer, denom, coeff = 1) {
  if (!finite(numer) || Math.abs(numer) <= 1e-9) return { plain: "0" };
  if (!finite(denom) || denom === 0) return { plain: "—" };
  const term = { num: formatTerm(numer), den: formatTerm(denom) };
  if (finite(coeff) && Math.abs(coeff - 1) > 1e-3) term.coeff = formatTerm(coeff);
  return term;
}

function interactionRow(check, terms, value, withStatus = true) {
  const row = {
    type: "terms",
    terms,
    equals: formatCalc(value),
    cite: citeOf(check.clause),
  };
  if (withStatus) {
    const demand = Number(check.demand);
    const limit = Number(check.capacity);
    const op = demand <= limit + 1e-9 ? "≤" : ">";
    row.compare = `${formatCalc(demand)} ${op} ${formatCalc(limit)}`;
    row.status = statusWord(check);
  }
  return row;
}

function buildCombine(check, trace) {
  if (!adopted(check)) return reason(check);
  if (check.id === "combine-section" && trace?.crossSection) {
    const row = trace.crossSection;
    const axial = row.area * row.pyAxial;
    return [
      { type: "detail", text: "Fc / (Ag py) + Mx / Mcx + My / Mcy." },
      interactionRow(check, [
        fractionTerm(row.axialN / 1000, axial / 1000),
        fractionTerm(row.mxNmm / 1e6, finite(row.mcxCap) ? row.mcxCap / 1e6 : null),
        fractionTerm(row.myNmm / 1e6, finite(row.mcyCap) ? row.mcyCap / 1e6 : null),
      ], row.cross),
    ];
  }
  if (check.id === "combine-tension" && trace?.tensionCombine) {
    const row = trace.tensionCombine;
    return [
      { type: "detail", text: "Ft / Pt + Mx / Mcx + My / Mcy." },
      interactionRow(check, [
        fractionTerm(row.ft / 1000, finite(row.pt) ? row.pt / 1000 : null),
        fractionTerm(row.mxNmm / 1e6, finite(row.mcxCap) ? row.mcxCap / 1e6 : null),
        fractionTerm(row.myNmm / 1e6, finite(row.mcyCap) ? row.mcyCap / 1e6 : null),
      ], row.util),
    ];
  }
  return reason(check);
}

function bucklingRows(check, buckling) {
  if (buckling?.clause === "8.9.3") {
    const mx = buckling.mxNmm / 1e6;
    const my = buckling.myNmm / 1e6;
    const mb = finite(buckling.mbUse) ? buckling.mbUse / 1e6 : null;
    const mcy = finite(buckling.mcyUse) ? buckling.mcyUse / 1e6 : null;
    return [
      { type: "detail", text: "Fc / Pcx + kxx Mx / Mb + kxy My / Mcy." },
      interactionRow(check, [
        fractionTerm(buckling.axialN / 1000, finite(buckling.pcxResistance) ? buckling.pcxResistance / 1000 : null),
        fractionTerm(mx, mb, buckling.kxx),
        fractionTerm(my, mcy, buckling.kxy),
      ], buckling.one, false),
      { type: "detail", text: "Fc / Pcy + kyx Mx / Mb + kyy My / Mcy." },
      interactionRow(check, [
        fractionTerm(buckling.axialN / 1000, finite(buckling.pcyResistance) ? buckling.pcyResistance / 1000 : null),
        fractionTerm(mx, mb, buckling.kyx),
        fractionTerm(my, mcy, buckling.kyy),
      ], buckling.two, true),
    ];
  }
  if (buckling?.clause === "8.9.2") {
    const second = finite(buckling.mb) && buckling.second > 0;
    const rows = [
      { type: "detail", text: "Fc / Pc + mx Mx / (py Zx) + my My / (py Zy). Equation 8.82 is not evaluated on this path." },
      interactionRow(check, [
        fractionTerm(buckling.axialN / 1000, finite(buckling.pcMin) ? buckling.pcMin / 1000 : null),
        fractionTerm(buckling.mxUse / 1e6, finite(buckling.elasticX) ? buckling.elasticX / 1e6 : null, buckling.mxFactor),
        fractionTerm(buckling.myUse / 1e6, finite(buckling.elasticY) ? buckling.elasticY / 1e6 : null, buckling.myFactor),
      ], buckling.first, !second),
    ];
    if (second) {
      rows.push({ type: "detail", text: "Fc / Pc + mLT Mx / Mb + my My / (py Zy)." });
      rows.push(interactionRow(check, [
        fractionTerm(buckling.axialN / 1000, finite(buckling.pcMin) ? buckling.pcMin / 1000 : null),
        fractionTerm(buckling.mxUse / 1e6, buckling.mb / 1e6, buckling.mlt),
        fractionTerm(buckling.myUse / 1e6, finite(buckling.elasticY) ? buckling.elasticY / 1e6 : null, buckling.myFactor),
      ], buckling.second, true));
    }
    return rows;
  }
  return [];
}

function buildBuckling(check, trace) {
  if (!adopted(check)) return reason(check);
  const buckling = trace?.buckling;
  const rows = bucklingRows(check, buckling);
  if (rows.length) {
    return [{ type: "detail", text: check.detail }, ...rows];
  }
  const demand = Number(check.demand);
  const op = demand <= Number(check.capacity) + 1e-9 ? "≤" : ">";
  return [
    { type: "detail", text: check.detail },
    { type: "compare", text: `${formatCalc(demand)} ${op} ${formatCalc(check.capacity)}`, status: statusWord(check), cite: citeOf(check.clause) },
  ];
}

function buildDeflection(check) {
  if (!adopted(check)) return reason(check);
  const demand = Number(check.demand);
  const limit = Number(check.capacity);
  const op = demand <= limit + 1e-9 ? "≤" : ">";
  return [
    { type: "detail", text: check.detail },
    { type: "equation", lhs: "δ", rhs: formatCalc(demand, 2), unit: "mm", cite: citeOf(check.clause) },
    { type: "compare", text: `${formatCalc(demand, 2)} mm ${op} ${formatCalc(limit, 2)} mm`, status: statusWord(check) },
  ];
}

function blocksFor(check, result) {
  const trace = result.trace || {};
  if (check.id === "class") return buildClass(check, result);
  if (check.id === "shear-x" || check.id === "shear-y") return buildShear(check, trace);
  if (check.id === "mcx" || check.id === "mcy") return buildMoment(check);
  if (check.id === "ltb") return buildLtb(check, trace);
  if (check.id === "tension") return buildTension(check, trace);
  if (check.id === "compression") return buildCompression(check, trace);
  if (check.id === "combine-tension" || check.id === "combine-section") return buildCombine(check, trace);
  if (check.id === "combine-buckling") return buildBuckling(check, trace);
  if (check.id === "deflection") return buildDeflection(check);
  if (!adopted(check)) return reason(check);
  return [
    { type: "detail", text: check.detail || check.label },
    ...(finite(check.demand) && finite(check.capacity) ? resistanceCompare(check, check.label || "Value") : [{
      type: "paragraph",
      text: check.label || "Check",
      cite: citeOf(check.clause),
      status: statusWord(check),
    }]),
  ];
}

export function buildSteelSheet(result, memberMark, { section, input } = {}) {
  const safe = result || { status: "Incomplete", checks: [], trace: {} };
  const actions = input || {};
  const grade = actions.grade || "S355";
  const designation = section ? `${section.name} ${section.family}` : "steel member";
  const title = memberMark ? `Design for ${memberMark} — ${designation}` : `Design for ${designation}`;
  const axial = Number(actions.axial) || 0;
  const data = [
    { type: "field", label: "Member mark", value: memberMark || "—", plain: !memberMark },
    { type: "field", label: "Member size", value: section ? `${section.name}  ${section.family}` : "—", cite: section?.standard || "" },
    { type: "field", label: "Steel grade", value: grade, cite: "Table 3.2" },
    finite(safe.py) ? { type: "equation", lhs: "py", rhs: formatCalc(safe.py, 0), unit: "N/mm²", cite: "Table 3.2" } : null,
    finite(safe.thickness) ? { type: "field", label: "Governing thickness", value: `${formatCalc(safe.thickness, 1)} mm`, cite: "Table 3.2" } : null,
    { type: "props", columns: properties(section), diagram: section ? { shape: section.shape } : null },
    { type: "field", label: "Result", value: overallWord(safe) },
  ];
  const loads = [
    { type: "equation", lhs: "V", rhs: formatCalc(Math.abs(Number(actions.Vx) || 0)), unit: "kN" },
    { type: "equation", lhs: "Vy", rhs: formatCalc(Math.abs(Number(actions.Vy) || 0)), unit: "kN" },
    { type: "equation", lhs: "Mx", rhs: formatCalc(Math.abs(Number(actions.Mx) || 0)), unit: "kNm" },
    { type: "equation", lhs: "My", rhs: formatCalc(Math.abs(Number(actions.My) || 0)), unit: "kNm" },
    { type: "equation", lhs: "Fc", rhs: formatCalc(Math.max(axial, 0)), unit: "kN" },
    { type: "equation", lhs: "Ft", rhs: formatCalc(Math.max(-axial, 0)), unit: "kN" },
  ];
  if (finite(actions.lengthX)) loads.push({ type: "equation", lhs: "Lx", rhs: formatCalc(actions.lengthX, 0), unit: "mm", cite: "Clause 8.3" });
  if (finite(actions.lengthY)) loads.push({ type: "equation", lhs: "Ly", rhs: formatCalc(actions.lengthY, 0), unit: "mm", cite: "Clause 8.7" });
  const sections = [
    { heading: "Design Data", blocks: data },
    { heading: "Ultimate Design Load", blocks: loads },
  ];
  for (const check of safe.checks || []) {
    sections.push({ heading: check.label || "Check", blocks: blocksFor(check, safe) });
  }
  return {
    appId: "steel-section",
    title,
    memberMark,
    filename: pdfFilename("steel-section", memberMark || section?.id || designation),
    sections,
  };
}

import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildSlabSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.h, 0) ? `${num(input.h, 0)} mm RC slab` : "RC slab";
  return buildRcSheet({
    appId: "rc-slab-1987",
    title: memberMark ? `Design for ${memberMark} — ${size}` : `Design for ${size}`,
    memberMark,
    designation: num(input.h, 0) ? `h${input.h}` : memberMark,
    diagram: num(input.h, 0) ? { shape: "slab" } : null,
    dimensions: [num(input.h, 0) && { symbol: "h", value: num(input.h, 0), unit: "mm" }].filter(Boolean),
    fields: [
      { label: "Code", value: "Code of Practice for Structural Use of Concrete 1987, working-stress method" },
      { label: "Slab", value: [input.kind, input.place].filter(Boolean).join(", ") },
      { label: "Nominal cover", value: num(input.cover, 0), unit: "mm" },
      { label: "Span", value: num(input.span, 0), unit: "mm" },
      input.ly != null && { label: "Long span", value: num(input.ly, 0), unit: "mm" },
      { label: "Concrete grade", value: input.concreteGrade != null ? String(input.concreteGrade) : null, cite: "Table 3.1" },
      { label: "Steel grade", value: input.steelGrade != null ? String(input.steelGrade) : null, cite: "Table 3.2" },
      { label: "Finishes", value: num(input.finish, 2), unit: "kN/m²" },
      { label: "Imposed load", value: num(input.imposed, 2), unit: "kN/m²" },
    ].filter(Boolean),
    result,
  });
}

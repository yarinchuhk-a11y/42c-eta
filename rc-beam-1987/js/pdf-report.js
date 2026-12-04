import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildBeamSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.b, 0) && num(input.h, 0) ? `${num(input.b, 0)} × ${num(input.h, 0)} mm RC beam` : "RC beam";
  return buildRcSheet({
    appId: "rc-beam-1987",
    title: memberMark ? `Design for ${memberMark} — ${size}` : `Design for ${size}`,
    memberMark,
    designation: num(input.b, 0) ? `${input.b}x${input.h}` : memberMark,
    diagram: num(input.b, 0) && num(input.h, 0) ? { shape: input.shape === "T" || input.shape === "L" ? "tee" : "rect" } : null,
    dimensions: [
      num(input.b, 0) && { symbol: "b", value: num(input.b, 0), unit: "mm" },
      num(input.h, 0) && { symbol: "h", value: num(input.h, 0), unit: "mm" },
    ].filter(Boolean),
    fields: [
      { label: "Code", value: "Code of Practice for Structural Use of Concrete 1987, working-stress method" },
      { label: "Section", value: input.shape || "rectangular" },
      { label: "Method", value: input.method || "elastic" },
      { label: "Nominal cover", value: num(input.cover, 0), unit: "mm" },
      { label: "Concrete grade", value: input.concreteGrade != null ? String(input.concreteGrade) : null, cite: "Table 3.1" },
      { label: "Steel grade", value: input.steelGrade != null ? String(input.steelGrade) : null, cite: "Table 3.2" },
      { label: "Working moment M", value: num(input.M, 2), unit: "kNm" },
      { label: "Working shear V", value: num(input.V, 2), unit: "kN" },
      input.span != null && { label: "Span", value: num(input.span, 0), unit: "mm" },
      input.support && { label: "Support", value: String(input.support) },
    ].filter(Boolean),
    result,
  });
}

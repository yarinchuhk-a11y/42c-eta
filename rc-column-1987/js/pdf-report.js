import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildColumnSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.b, 0) && num(input.h, 0) ? `${num(input.b, 0)} × ${num(input.h, 0)} mm RC column` : "RC column";
  return buildRcSheet({
    appId: "rc-column-1987",
    title: memberMark ? `Design for ${memberMark} — ${size}` : `Design for ${size}`,
    memberMark,
    designation: num(input.b, 0) ? `${input.b}x${input.h}` : memberMark,
    diagram: num(input.b, 0) && num(input.h, 0) ? { shape: "rect" } : null,
    dimensions: [
      num(input.b, 0) && { symbol: "b", value: num(input.b, 0), unit: "mm" },
      num(input.h, 0) && { symbol: "h", value: num(input.h, 0), unit: "mm" },
    ].filter(Boolean),
    fields: [
      { label: "Code", value: "Code of Practice for Structural Use of Concrete 1987, working-stress method" },
      { label: "Nominal cover", value: num(input.cover, 0), unit: "mm" },
      { label: "Storey height", value: num(input.storey, 0), unit: "mm" },
      { label: "Concrete grade", value: input.concreteGrade != null ? String(input.concreteGrade) : null, cite: "Table 3.1" },
      { label: "Steel grade", value: input.steelGrade != null ? String(input.steelGrade) : null, cite: "Table 3.2" },
      { label: "Axial load N", value: num(input.N, 1), unit: "kN" },
      { label: "Moment Mx", value: num(input.Mx, 2), unit: "kNm" },
      { label: "Moment My", value: num(input.My, 2), unit: "kNm" },
      input.ends && { label: "Ends", value: String(input.ends) },
    ].filter(Boolean),
    result,
  });
}

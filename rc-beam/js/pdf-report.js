import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildBeamSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.b, 0) && num(input.h, 0) ? `${num(input.b, 0)} × ${num(input.h, 0)} mm RC beam` : "RC beam";
  return buildRcSheet({
    appId: "rc-beam",
    title: memberMark ? `Design for ${memberMark} — ${size}` : `Design for ${size}`,
    memberMark,
    designation: num(input.b, 0) ? `${input.b}x${input.h}` : memberMark,
    diagram: num(input.b, 0) && num(input.h, 0) ? { shape: "rect" } : null,
    dimensions: [
      num(input.b, 0) && { symbol: "b", value: num(input.b, 0), unit: "mm" },
      num(input.h, 0) && { symbol: "h", value: num(input.h, 0), unit: "mm" },
    ].filter(Boolean),
    fields: [
      { label: "Code", value: "Code of Practice for Structural Use of Concrete 2013 (2020 Edition)" },
      { label: "Nominal cover", value: num(input.cover, 0), unit: "mm" },
      { label: "Concrete fcu", value: num(input.fcu, 1), unit: "N/mm²" },
      { label: "Reinforcement fy", value: num(input.fy, 0), unit: "N/mm²" },
      { label: "Links fyv", value: num(input.fyv, 0), unit: "N/mm²" },
      { label: "Aggregate", value: num(input.hagg, 0), unit: "mm" },
      { label: "Ultimate moment M", value: num(input.M, 2), unit: "kNm" },
      { label: "Ultimate shear V", value: num(input.V, 2), unit: "kN" },
      { label: "Ultimate torsion T", value: num(input.T, 2), unit: "kNm" },
      input.Ms != null && { label: "Service moment Ms", value: num(input.Ms, 2), unit: "kNm" },
      input.span != null && { label: "Span", value: num(input.span, 0), unit: "mm" },
      input.support && { label: "Support", value: String(input.support) },
      input.betaB != null && { label: "Redistribution βb", value: num(input.betaB, 3), cite: "Clause 6.6" },
    ].filter(Boolean),
    result,
  });
}

import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildColumnSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.b, 0) && num(input.h, 0) ? `${num(input.b, 0)} × ${num(input.h, 0)} mm RC column` : "RC column";
  return buildRcSheet({
    appId: "rc-column",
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
      { label: "Clear height lo", value: num(input.lo, 0), unit: "mm", cite: "Eq. 6.46" },
      { label: "Concrete fcu", value: num(input.fcu, 1), unit: "N/mm²" },
      { label: "Reinforcement fy", value: num(input.fy, 0), unit: "N/mm²" },
      { label: "Links fyv", value: num(input.fyv, 0), unit: "N/mm²" },
      { label: "Axial force N", value: num(input.nKn, 1), unit: "kN" },
      { label: "Mx, top", value: num(input.mx2, 2), unit: "kNm" },
      { label: "Mx, bottom", value: num(input.mx1, 2), unit: "kNm" },
      { label: "My, top", value: num(input.my2, 2), unit: "kNm" },
      { label: "My, bottom", value: num(input.my1, 2), unit: "kNm" },
      { label: "Bracing", value: `x-x ${input.xBraced ? "braced" : "unbraced"}, y-y ${input.yBraced ? "braced" : "unbraced"}` },
    ].filter(Boolean),
    result,
  });
}

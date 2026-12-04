import { buildRcSheet } from "../../calc-pdf/rc-report.js";
import { formatCalc } from "../../calc-pdf/format.js";

function num(value, digits) {
  return Number.isFinite(Number(value)) ? formatCalc(value, digits) : null;
}

export function buildSlabSheet(result, memberMark = "") {
  const input = result?.input || {};
  const size = num(input.h, 0) ? `${num(input.h, 0)} mm solid slab` : "solid RC slab";
  return buildRcSheet({
    appId: "rc-slab",
    title: memberMark ? `Design for ${memberMark} — ${size}` : `Design for ${size}`,
    memberMark,
    designation: num(input.h, 0) ? `h${input.h}` : memberMark,
    diagram: num(input.h, 0) ? { shape: "slab" } : null,
    dimensions: [num(input.h, 0) && { symbol: "h", value: num(input.h, 0), unit: "mm" }].filter(Boolean),
    fields: [
      { label: "Code", value: "Code of Practice for Structural Use of Concrete 2013 (2020 Edition)" },
      { label: "Slab", value: [input.kind, input.place, input.panel].filter(Boolean).join(", ") },
      { label: "Nominal cover", value: num(input.cover, 0), unit: "mm" },
      { label: "Short span lx", value: num(input.lx, 0), unit: "mm" },
      input.ly != null && { label: "Long span ly", value: num(input.ly, 0), unit: "mm" },
      { label: "Concrete fcu", value: num(input.fcu, 1), unit: "N/mm²" },
      { label: "Reinforcement fy", value: num(input.fy, 0), unit: "N/mm²" },
      { label: "Links fyv", value: num(input.fyv, 0), unit: "N/mm²" },
      { label: "Imposed load Qk", value: num(input.qk, 2), unit: "kN/m²" },
      { label: "Finishes", value: num(input.gkFinish, 2), unit: "kN/m²" },
      input.betaB != null && { label: "Redistribution βb", value: num(input.betaB, 3), cite: "Clause 6.6" },
    ].filter(Boolean),
    result,
  });
}

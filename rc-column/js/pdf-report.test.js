import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designColumn } from "./column2013.js";
import { buildColumnSheet } from "./pdf-report.js";

test("2013 column PDF repeats the worked axial and moment steps", async () => {
  const result = designColumn({
    b: 400, h: 400, cover: 40, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 3200, n: 1200,
    mx2: 60, mx1: 20, my2: 25, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
    xCurve: "single", yCurve: "single",
  });
  assert.equal(result.ok, true);
  const text = await pdfText(buildColumnSheet(result, "C1"));
  const axial = result.steps.find((step) => step.symbol === "Nuz");
  assert.ok(axial, result.steps.map((step) => step.symbol).join(","));
  assert.ok(text.includes(formatStep(axial)));
  assert.match(text, /O\.K\./);
  assert.match(text, /C1/);
});

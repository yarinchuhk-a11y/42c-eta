import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designColumn } from "./column1987.js";
import { buildColumnSheet } from "./pdf-report.js";

test("1987 column PDF repeats the axial capacity from designColumn", async () => {
  const result = designColumn({
    b: 400, h: 400, cover: 40, linkDia: 8,
    concreteGrade: 30, steelGrade: 460, linkGrade: 250,
    N: 900, Mx: 40, My: 0, storey: 3200, ends: "fixed-fixed",
  });
  assert.equal(result.ok, true, result.checks.filter((check) => !check.pass).map((check) => check.detail).join(" "));
  const text = await pdfText(buildColumnSheet(result, "K1"));
  const axial = result.steps.find((step) => step.symbol === "P0");
  assert.ok(axial);
  assert.ok(text.includes(formatStep(axial)));
  assert.match(text, /O\.K\./);
  assert.match(text, /K1/);
});

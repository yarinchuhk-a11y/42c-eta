import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designSlab } from "./slab1987.js";
import { buildSlabSheet } from "./pdf-report.js";

test("1987 slab PDF repeats the tension steel from designSlab", async () => {
  const result = designSlab({
    kind: "one", h: 150, cover: 20, bar: 12, span: 4000, place: "simple",
    concreteGrade: 30, steelGrade: 460, finish: 1, imposed: 2.5,
  });
  assert.equal(result.ok, true);
  const text = await pdfText(buildSlabSheet(result, ""));
  const steel = result.steps.find((step) => step.symbol === "Ast");
  assert.ok(steel);
  assert.ok(text.includes(formatStep(steel)));
  assert.match(text, /O\.K\./);
});

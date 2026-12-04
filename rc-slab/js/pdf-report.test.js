import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designSlab } from "./slab2013.js";
import { buildSlabSheet } from "./pdf-report.js";

test("2013 slab PDF repeats the design load and the result", async () => {
  const result = designSlab({
    kind: "one", place: "simple", h: 200, cover: 25, lx: 4500,
    bar: 12, hagg: 20, fcu: 35, fy: 500, fyv: 500, qk: 1.5, gkFinish: 1,
  });
  assert.equal(result.ok, true);
  const text = await pdfText(buildSlabSheet(result, "S1"));
  const load = result.steps.find((step) => step.symbol === "n");
  assert.ok(text.includes(formatStep(load)));
  assert.match(text, /O\.K\./);
  assert.match(text, /S1/);
});

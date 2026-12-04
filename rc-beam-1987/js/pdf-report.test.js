import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designBeam } from "./cop1987.js";
import { buildBeamSheet } from "./pdf-report.js";

const passing = {
  b: 300, h: 600, cover: 25, linkDia: 10, hagg: 20,
  concreteGrade: 30, steelGrade: 460, shearGrade: 460,
  M: 120, V: 80, span: 6000, support: "continuous",
};

test("1987 beam PDF matches a passing working-stress design", async () => {
  const result = designBeam(passing);
  assert.equal(result.ok, true);
  const text = await pdfText(buildBeamSheet(result, "WB1"));
  const stress = result.steps.find((step) => step.symbol === "fs");
  assert.ok(stress);
  assert.ok(text.includes(formatStep(stress)), formatStep(stress));
  assert.match(text, /O\.K\./);
  assert.match(text, /WB1/);
  assert.match(text, /1987/);
});

test("1987 beam PDF records too little tension steel as Fail", async () => {
  const result = designBeam({
    ...passing,
    V: 40,
    provided: { tension: { diameter: 12, count: 2 }, links: { diameter: 8, spacing: 200, legs: 2 } },
  });
  assert.equal(result.ok, false);
  const failed = result.checks.find((check) => check.clause === "3.1.5" && check.pass === false);
  assert.ok(failed);
  const text = await pdfText(buildBeamSheet(result, ""));
  assert.match(text, /Fail/);
  assert.match(text, /3\.1\.5/);
  assert.ok(text.includes(failed.detail.slice(0, 40)));
});

test("1987 Grade 500 is Incomplete and is not passed", async () => {
  const result = designBeam({ b: 300, h: 600, cover: 25, concreteGrade: 30, steelGrade: 500, M: 10, V: 10 });
  assert.equal(result.ok, false);
  const sheetResult = {
    ...result,
    status: "Incomplete",
    checks: (result.checks || []).map((check) => ({ ...check, status: "incomplete" })),
  };
  const text = await pdfText(buildBeamSheet(sheetResult, ""));
  assert.match(text, /Incomplete/);
  assert.doesNotMatch(text, /O\.K\./);
  assert.ok(text.includes(result.input.error.slice(0, 40)));
});

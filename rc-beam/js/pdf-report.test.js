import assert from "node:assert/strict";
import test from "node:test";
import { formatStep } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { designBeam } from "./cop2013.js";
import { buildBeamSheet } from "./pdf-report.js";

const office = {
  b: 300, h: 600, cover: 30, linkDia: 10, tensionBar: 25, compressionBar: 20,
  hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 250, V: 180, betaB: null,
  exposure: 1, support: "simple",
};

test("2013 beam PDF uses the designBeam numbers and an O.K. result", async () => {
  const result = designBeam(office);
  assert.equal(result.ok, true);
  const text = await pdfText(buildBeamSheet(result, "B1"));
  const as = result.steps.find((step) => step.symbol === "As");
  const shear = result.steps.find((step) => step.symbol === "v");
  assert.ok(text.includes(formatStep(as)), formatStep(as));
  assert.ok(text.includes(formatStep(shear)), formatStep(shear));
  assert.match(text, /O\.K\./);
  assert.match(text, /B1/);
  assert.ok(text.includes("Kewisk"));
  assert.ok(text.includes("Engineering & Consulting Co. Ltd."));
  assert.equal(result.checks.filter((check) => check.pass === false).length, 0);
});

test("2013 beam PDF records a shear-limit failure", async () => {
  const result = designBeam({
    b: 250, h: 450, cover: 30, linkDia: 10, tensionBar: 20, compressionBar: 16,
    hagg: 20, fcu: 30, fy: 500, fyv: 500, M: 100, V: 600, exposure: 1, support: "simple",
  });
  assert.equal(result.ok, false);
  const text = await pdfText(buildBeamSheet(result, ""));
  const failed = result.checks.find((check) => check.id === "v-max");
  assert.equal(failed.pass, false);
  assert.match(text, /Fail/);
  assert.match(text, /6\.1\.2\.5\(a\)/);
  const shear = result.steps.find((step) => step.symbol === "v");
  assert.ok(text.includes(formatStep(shear)));
  assert.ok(text.includes(failed.detail.slice(0, 40)));
});

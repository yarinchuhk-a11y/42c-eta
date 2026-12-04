import assert from "node:assert/strict";
import test from "node:test";
import { formatCalc } from "../../calc-pdf/format.js";
import { pdfText } from "../../calc-pdf/render-text.js";
import { SECTIONS } from "./sections.js";
import { design } from "./cop-steel.js";
import { buildSectionSheet } from "./pdf-report.js";

function sheetText(result, input, mark = "") {
  return pdfText(buildSectionSheet(result, mark, { section: input.section, input }));
}

test("steel PDF matches a passing UB design, including shear capacity", async () => {
  const section = SECTIONS.find((item) => item.id === "UB:305x165x40");
  const input = { section, grade: "S355", Mx: 80, Vx: 40, lengthX: 6000, restraint: "full" };
  const result = design(input);
  assert.equal(result.status, "Pass");
  const text = await sheetText(result, input, "R1");
  const shear = result.checks.find((check) => check.id === "shear-x");
  assert.equal(shear.status, "pass");
  assert.ok(text.includes(formatCalc(shear.capacity)), formatCalc(shear.capacity));
  assert.ok(text.includes(formatCalc(shear.demand)));
  assert.ok(text.includes(String(result.py)));
  assert.match(text, /O\.K\./);
  assert.match(text, /R1/);
  assert.match(text, /305×165×40|305x165x40/);
  assert.match(text, /Clause 8\.2\.1/);
});

test("steel classification keeps the class number intact and stacks the interaction", async () => {
  const section = SECTIONS.find((item) => item.id === "UB:305x165x40");
  const input = {
    section, grade: "S355", Mx: 13.64, My: 4.29, Vx: 17.22, axial: 3.18,
    lengthX: 510, lengthY: 510, restraint: "full",
  };
  const result = design(input);
  const text = (await sheetText(result, input, "2 (OutputCase =ULS)")).replace(/\u00a0/g, " ");
  const clause = result.checks.find((check) => check.id === "class");
  assert.match(clause.detail, /is class \d/);
  assert.match(text, /is class \d/);
  assert.doesNotMatch(text, /is class\s+O\.K\./);
  assert.doesNotMatch(text, /is class\nO\.K\./);
  assert.doesNotMatch(text, /is class\n\d/);
  const combined = result.checks.find((check) => check.id === "combine-section");
  assert.equal(combined.status, "pass");
  assert.ok(text.includes(formatCalc(combined.demand)));
  assert.match(text, /b\/T/);
  assert.match(text, /β2f|β3f/);
});

test("steel PDF keeps an incomplete lateral-torsional check incomplete", async () => {
  const section = SECTIONS.find((item) => item.id === "UB:305x165x40");
  const input = { section, grade: "S355", restraint: "full" };
  const result = design(input);
  assert.equal(result.status, "Incomplete");
  const text = await sheetText(result, input);
  assert.match(text, /Incomplete/);
  assert.match(text, /No design axial force, moment, shear or imposed deflection/);
  assert.doesNotMatch(text, /O\.K\./);
  assert.doesNotMatch(text, /Utilisation/);
});

test("steel PDF records a high-strength class 4 failure without adopting it", async () => {
  const section = {
    ...SECTIONS.find((item) => item.family === "UB"),
    id: "slender",
    name: "slender test",
    bOut: 220,
    tf: 8,
  };
  const input = { section, grade: "S550", Mx: 10, restraint: "full" };
  const result = design(input);
  const failed = result.checks.find((check) => check.id === "class4-hs");
  assert.equal(failed.status, "fail");
  assert.equal(result.status, "Fail");
  const text = await sheetText(result, input);
  assert.match(text, /Fail/);
  assert.ok(text.includes("not permitted"));
  assert.match(text, /8\.2\.2\.1/);
});

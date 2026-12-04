import assert from "node:assert/strict";
import test from "node:test";
import { hongKongStamp } from "./format.js";
import { pdfText, SAMPLE_NOW } from "./render-text.js";

test("Hong Kong stamp uses d-m-yy and 24-hour time", () => {
  const stamp = hongKongStamp(SAMPLE_NOW);
  assert.equal(stamp.date, "4-11-26");
  assert.equal(stamp.time, "10:11");
});

test("the sheet header matches the Kewisk layout text", async () => {
  const text = await pdfText({
    title: "Design for 300 x 600 mm RC beam",
    memberMark: "B1",
    sections: [
      {
        heading: "Design Data",
        blocks: [
          { type: "field", label: "Member mark", value: "B1" },
          { type: "equation", lhs: "M", rhs: "250.00", unit: "kNm" },
          {
            type: "rich",
            label: "Shear capacity",
            segments: [
              { t: "Vc", italic: true, blue: true },
              " = ",
              { num: "py Av", den: "√3" },
              " = ",
              { t: "381.05 kN", blue: true },
            ],
            cite: "Clause 8.2.1",
          },
          { type: "compare", text: "> 17.22 kN", status: "O.K." },
        ],
      },
    ],
  });
  assert.ok(text.includes("Kewisk"));
  assert.ok(text.includes("Engineering & Consulting Co. Ltd."));
  assert.match(text, /嘉藝工程及顧問有限公司/);
  assert.match(text, /Design for 300 x 600 mm RC beam/);
  assert.match(text, /Page 1/);
  assert.match(text, /Date: 4-11-26/);
  assert.match(text, /Time: 10:11/);
  assert.match(text, /A\)\s+Design Data/);
  assert.match(text, /381\.05 kN/);
  assert.match(text, /O\.K\./);
  assert.match(text, /Clause 8\.2\.1/);
  assert.match(text, /Member mark: B1|Member mark/);
});

test("a long classification paragraph does not put O.K. inside the class number", async () => {
  const sentence = "Class 3 for the forces entered. Major-axis bending is class 1. Minor-axis bending is class 1. Axial compression is class 3. b/T = 7.79, d/t = 44.20, ε = 0.880";
  const text = (await pdfText({
    title: "Design for section class",
    sections: [{
      heading: "Section class",
      blocks: [{ type: "paragraph", text: sentence, status: "O.K.", cite: "Clause 7.2" }],
    }],
  })).replace(/\u00a0/g, " ");
  assert.match(text, /Axial compression is class 3/);
  assert.doesNotMatch(text, /is class\s+O\.K\./);
  assert.doesNotMatch(text, /is class\nO\.K\./);
  assert.doesNotMatch(text, /is class\n3/);
  const axial = text.indexOf("Axial compression is class 3");
  const verdict = text.indexOf("O.K.", axial);
  assert.ok(axial >= 0 && verdict > axial);
});

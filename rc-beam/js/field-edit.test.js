import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { classifyEntry, commitOnBlur, createFieldBook, keepFormDraft } from "./field-edit.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("an entry can be empty, unfinished, or a real number", () => {
  assert.equal(classifyEntry("").kind, "empty");
  assert.equal(classifyEntry("   ").kind, "empty");
  assert.equal(classifyEntry("-").kind, "partial");
  assert.equal(classifyEntry("+").kind, "partial");
  assert.equal(classifyEntry(".").kind, "partial");
  assert.equal(classifyEntry("-.").kind, "partial");
  assert.deepEqual(classifyEntry("12."), { kind: "partial", number: 12 });
  assert.deepEqual(classifyEntry("-3."), { kind: "partial", number: -3 });
  assert.deepEqual(classifyEntry("007"), { kind: "number", number: 7 });
  assert.deepEqual(classifyEntry("0"), { kind: "number", number: 0 });
  assert.deepEqual(classifyEntry(".5"), { kind: "number", number: 0.5 });
  assert.deepEqual(classifyEntry("35"), { kind: "number", number: 35 });
  assert.equal(classifyEntry("12.5.1").kind, "invalid");
  assert.equal(classifyEntry("abc").kind, "invalid");
});

test("blur keeps a usable number and restores the previous one otherwise", () => {
  assert.equal(commitOnBlur("12.", "25").text, "12.");
  assert.equal(commitOnBlur("007", "500").text, "007");
  assert.equal(commitOnBlur("40", "35").text, "40");
  assert.equal(commitOnBlur("", "35").text, "35");
  assert.equal(commitOnBlur("-", "35").text, "35");
  assert.equal(commitOnBlur(".", "35").text, "35");
  assert.equal(commitOnBlur("abc", "35").text, "35");
  assert.equal(commitOnBlur("", null).text, "");
});

test("clearing a filled box leaves it empty until blur", () => {
  const book = createFieldBook();
  const size = { value: "" };
  const spacing = { value: "" };
  assert.equal(book.applyCalculated(size, 12), true);
  assert.equal(book.applyCalculated(spacing, 150), true);
  assert.equal(size.value, "12");
  assert.equal(spacing.value, "150");

  size.value = "";
  book.noteEdit(size);
  assert.equal(book.applyCalculated(size, 12, { focused: true }), false);
  assert.equal(book.applyCalculated(spacing, 150), true);
  assert.equal(size.value, "");
  assert.equal(spacing.value, "150");
  assert.equal(book.textForCalculation(size), "12");
  assert.equal(book.textForCalculation(spacing), "150");

  assert.equal(book.finishEdit(size), true);
  assert.equal(size.value, "12");
});

test("a focused box is not refilled even before the edit is recorded", () => {
  const book = createFieldBook();
  const breadth = { value: "" };
  book.applyCalculated(breadth, 300);
  breadth.value = "";
  assert.equal(book.applyCalculated(breadth, 300, { focused: true }), false);
  assert.equal(breadth.value, "");
  assert.equal(book.textForCalculation(breadth), "300");
});

test("partial digits, a trailing decimal and leading zeros stay as typed", () => {
  const book = createFieldBook();
  const box = { value: "" };
  book.applyCalculated(box, 500);

  box.value = "5";
  book.noteEdit(box);
  assert.equal(book.applyCalculated(box, 500, { focused: true }), false);
  assert.equal(box.value, "5");
  assert.equal(book.textForCalculation(box), "5");

  box.value = "12.";
  book.noteEdit(box);
  assert.equal(book.applyCalculated(box, 12, { focused: true }), false);
  assert.equal(box.value, "12.");
  assert.equal(book.finishEdit(box), false);
  assert.equal(box.value, "12.");

  box.value = "007";
  book.noteEdit(box);
  assert.equal(book.applyCalculated(box, 7, { focused: true }), false);
  assert.equal(box.value, "007");
  assert.equal(book.textForCalculation(box), "007");

  box.value = "-";
  book.noteEdit(box);
  assert.equal(book.applyCalculated(box, 35, { focused: true }), false);
  assert.equal(box.value, "-");
  assert.equal(book.textForCalculation(box), "007");
  assert.equal(book.finishEdit(box), true);
  assert.equal(box.value, "007");
});

test("replacing a number keeps the new digits", () => {
  const book = createFieldBook();
  const box = { value: "" };
  book.applyCalculated(box, 25);
  box.value = "8";
  book.noteEdit(box);
  assert.equal(book.applyCalculated(box, 25, { focused: true }), false);
  assert.equal(box.value, "8");
  assert.equal(book.textForCalculation(box), "8");
});

test("an edited box is not cleared by a failed arrangement", () => {
  const book = createFieldBook();
  const size = { value: "20" };
  const count = { value: "" };
  book.noteEdit(count);
  assert.equal(book.clearCalculated(size), true);
  assert.equal(book.clearCalculated(count), false);
  assert.equal(size.value, "");
  assert.equal(count.value, "");
});

test("reset allows the calculated arrangement to fill the boxes again", () => {
  const book = createFieldBook();
  const size = { value: "" };
  book.applyCalculated(size, 12);
  size.value = "16";
  book.noteEdit(size);
  assert.equal(book.applyCalculated(size, 12), false);
  assert.equal(size.value, "16");
  book.releaseAll([size]);
  assert.equal(book.applyCalculated(size, 12), true);
  assert.equal(size.value, "12");
});

test("Enter in a form field does not submit the page", () => {
  const listeners = {};
  const form = {
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  keepFormDraft(form);
  const submit = { preventDefault() { this.defaultPrevented = true; }, defaultPrevented: false };
  listeners.submit(submit);
  assert.equal(submit.defaultPrevented, true);
  const enter = {
    key: "Enter",
    target: { tagName: "INPUT" },
    preventDefault() { this.defaultPrevented = true; },
    defaultPrevented: false,
  };
  listeners.keydown(enter);
  assert.equal(enter.defaultPrevented, true);
  const letter = {
    key: "5",
    target: { tagName: "INPUT" },
    preventDefault() { this.defaultPrevented = true; },
    defaultPrevented: false,
  };
  listeners.keydown(letter);
  assert.equal(letter.defaultPrevented, false);
});

test("calculator pages do not write a text box except through the field book", () => {
  const beam = readFileSync(join(repoRoot, "rc-beam/js/app.js"), "utf8");
  const slab = readFileSync(join(repoRoot, "rc-slab/js/app.js"), "utf8");
  const column = readFileSync(join(repoRoot, "rc-column/js/app.js"), "utf8");
  const writes = (source) => source.match(/\.value\s*=(?!=)/g) || [];
  assert.deepEqual(writes(beam), []);
  assert.deepEqual(writes(slab), []);
  assert.deepEqual(writes(column), [".value ="]);
  assert.match(column, /top\.value = "3"/);
  assert.match(beam, /keepFormDraft\(form\)/);
  assert.match(slab, /keepFormDraft\(form\)/);
  assert.match(column, /keepFormDraft\(form\)/);
  assert.match(beam, /finishEdit/);
  assert.match(slab, /finishEdit/);
  assert.match(column, /finishEdit/);
});

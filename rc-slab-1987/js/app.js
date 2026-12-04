import { designSlab } from "./slab1987.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "../../rc-beam/js/field-edit.js";

const form = document.querySelector("#slab-form");
const summary = document.querySelector("#output-summary");
const detail = document.querySelector("#output-detail");
const panel = document.querySelector("#provided-panel");
const providedNote = document.querySelector("#provided-note");
const providedTag = document.querySelector("#provided-tag");
const providedReadout = document.querySelector("#provided-readout");
const sizeInput = document.querySelector("#prov-size");
const spacingInput = document.querySelector("#prov-spacing");
const fields = createFieldBook();
let userProvided = false;
let latestResult = null;

function readForm() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  const kind = value("kind");
  return {
    kind,
    h: value("h"),
    cover: value("cover"),
    bar: value("bar"),
    hagg: value("hagg"),
    span: value("span"),
    ly: value("ly"),
    concreteGrade: value("concreteGrade"),
    steelGrade: value("steelGrade"),
    deformed: value("deformed") === "deformed",
    method: value("method"),
    finish: value("finish"),
    imposed: value("imposed"),
    place: value("place"),
    panel: kind === "flat" ? value("flatPanel") : value("panel"),
    shear: value("shear"),
    load: value("load"),
    loadWidth: value("loadWidth"),
    position: value("position"),
    monolithic: value("monolithic") === "yes",
    head: value("head"),
    drops: value("drops") === "yes",
    strip: value("strip"),
    face: value("face"),
    station: value("station"),
    edgeSupport: value("edgeSupport"),
    columnShear: value("columnShear"),
    columnMoment: value("columnMoment"),
    perimeter: value("perimeter"),
    perimeterSide: value("perimeterSide"),
    columnEdge: value("columnEdge") === "yes",
    equalSpans: value("equalSpans") === "yes",
    b: value("b"),
    ribSpacing: value("ribSpacing"),
    topping: value("topping"),
    series: true,
  };
}

function showFields() {
  const data = new FormData(form);
  const kind = data.get("kind");
  const flatPanel = data.get("flatPanel");
  for (const node of form.querySelectorAll("[data-show]")) {
    const tokens = node.dataset.show.split(/\s+/);
    const kindOk = tokens.some((token) => (token === "two" ? kind.startsWith("two") : kind === token));
    const flatLimit = node.dataset.flat;
    const flatOk = !flatLimit || (kind === "flat" && flatPanel === flatLimit);
    node.hidden = !(kindOk && flatOk);
  }
}

function render() {
  showFields();
  const input = readForm();
  if (userProvided) {
    const spacing = Number(fields.textForCalculation(spacingInput) ?? spacingInput.value);
    const diameter = Number(fields.textForCalculation(sizeInput) ?? sizeInput.value);
    input.provided = { diameter, spacing };
  }
  const result = designSlab(input);
  latestResult = result.input?.error
    ? { ...result, status: "Incomplete", checks: (result.checks || []).map((check) => ({ ...check, status: "incomplete" })) }
    : result;
  const outcome = summarise(result);
  const longNegative = (result.actions || []).find((action) => action.direction === "long" && action.sign === "negative" && !action.governing);
  const extra = longNegative
    ? card("Long-span negative", `${fmt(longNegative.area, 0)} mm²/m`, `${fmt(longNegative.moment, 2)} kNm/m`)
    : "";
  summary.innerHTML = result.input?.error
    ? `<div class="alert">${esc(result.input.error)}</div>`
    : `${verdict(outcome.tone, outcome.title, outcome.text)}<div class="bars">${card("Main steel", result.tension?.text || "—", result.flexure ? `${fmt(result.tension?.area, 0)} mm² provided` : "")}${extra}</div>`;
  detail.innerHTML = result.input?.error ? "" : `
    <section class="panel"><h2>Checks</h2><div class="checks">${(result.checks || []).map(renderCheck).join("")}</div></section>
    <section class="panel"><h2>Calculation</h2><div class="steps">${(result.steps || []).map(renderStep).join("")}</div></section>
    <section class="panel"><h2>Notes</h2><ul class="notes">${(result.notes || []).map((note) => `<li><span class="clause">${esc(note.clause)}</span><p>${esc(note.text)}</p></li>`).join("")}</ul></section>`;
  panel.hidden = !result.tension;
  if (!result.tension) return;
  if (!userProvided) {
    fields.applyCalculated(sizeInput, result.tension.diameter ?? "", { focused: document.activeElement === sizeInput });
    fields.applyCalculated(spacingInput, result.tension.spacing ? Math.floor(result.tension.spacing) : "", { focused: document.activeElement === spacingInput });
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement. Other spacings that meet the same checks are also lawful.";
  } else {
    providedTag.hidden = false;
    providedTag.textContent = result.ok ? "Pass" : "Fail";
    providedTag.className = `tag ${result.ok ? "pass" : "fail"}`;
    providedNote.textContent = "Checking your bars. Reset returns to the automatic arrangement.";
  }
  providedReadout.textContent = result.tension.text || "";
}

function summarise(result) {
  const checks = result.checks || [];
  const failed = checks.some((check) => check.pass === false);
  const unchecked = checks.some((check) => check.state === "unchecked");
  if (result.ok && !failed && !unchecked) {
    return { tone: "pass", title: "Pass", text: "The slab meets the 1987 working-stress checks below." };
  }
  if (!failed && unchecked) {
    return { tone: "fail", title: "Incomplete", seal: "Open", text: "A required check has not been run. This is not a pass." };
  }
  return { tone: "fail", title: "Fail", seal: "Fail", text: "One or more 1987 checks fail. Do not treat this result as an adequate design." };
}
function verdict(tone, title, text) {
  const seal = title === "Incomplete" ? "Open" : title;
  return `<div class="verdict ${tone}"><div class="copy"><strong>${esc(title)}</strong><p>${esc(text)}</p></div><div class="seal">${esc(seal)}</div></div>`;
}
function card(role, title, meta) {
  return `<article class="bar-card"><div class="role">${esc(role)}</div><div><strong>${esc(title)}</strong><em>${esc(meta)}</em></div></article>`;
}
function renderCheck(check) {
  if (check.state === "unchecked") {
    return `<article class="check"><div class="tag warn">Open</div><div><b><span class="clause">${esc(check.clause)}</span></b><p>${esc(check.detail)}</p></div></article>`;
  }
  const pass = check.pass === true;
  return `<article class="check"><div class="tag ${pass ? "pass" : "fail"}">${pass ? "Pass" : "Fail"}</div><div><b><span class="clause">${esc(check.clause)}</span></b><p>${esc(check.detail)}</p></div></article>`;
}
function renderStep(step) {
  const value = Number.isFinite(step.value) ? `${fmt(step.value, step.digits)} ${step.unit || ""}` : "—";
  return `<article class="step"><header><b><span class="sym">${esc(step.symbol)}</span> <span class="clause">${esc(step.clause)}</span></b><span class="value">${esc(value)}</span></header><p class="expr">${esc(step.detail)}</p></article>`;
}
function fmt(value, digits) {
  if (!Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("en-GB", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

form.addEventListener("input", render);
keepFormDraft(form);
panel.addEventListener("input", (event) => {
  if (event.target.tagName === "INPUT") fields.noteEdit(event.target);
  userProvided = true;
  render();
});
panel.addEventListener("focusout", (event) => {
  if (event.target.tagName !== "INPUT") return;
  if (fields.finishEdit(event.target)) render();
});
document.querySelector("#provided-reset").addEventListener("click", () => {
  userProvided = false;
  fields.releaseAll([sizeInput, spacingInput]);
  render();
});
bindPdfDownload(async (mark) => {
  const { buildSlabSheet } = await import("./pdf-report.js");
  return buildSlabSheet(latestResult, mark);
});
render();

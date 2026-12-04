import { designColumn } from "./column1987.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "../../rc-beam/js/field-edit.js";

const form = document.querySelector("#column-form");
const summary = document.querySelector("#output-summary");
const detail = document.querySelector("#output-detail");
const panel = document.querySelector("#provided-panel");
const providedNote = document.querySelector("#provided-note");
const providedTag = document.querySelector("#provided-tag");
const providedReadout = document.querySelector("#provided-readout");
const sizeInput = document.querySelector("#prov-size");
const countInput = document.querySelector("#prov-count");
const linkSize = document.querySelector("#prov-link-size");
const linkSpacing = document.querySelector("#prov-link-spacing");
const fields = createFieldBook();
const inputs = [sizeInput, countInput, linkSize, linkSpacing];
let userProvided = false;
let latestResult = null;

function valueOf(input) {
  return fields.textForCalculation(input) ?? input.value;
}

function render() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  const input = {
    b: value("b"),
    h: value("h"),
    cover: value("cover"),
    linkDia: value("linkDia"),
    hagg: value("hagg"),
    concreteGrade: value("concreteGrade"),
    steelGrade: value("steelGrade"),
    linkGrade: value("linkGrade"),
    method: value("method"),
    N: value("N"),
    Mx: value("Mx"),
    My: value("My"),
    storey: value("storey"),
    ends: value("ends"),
    factor: value("factor"),
    lapped: value("lapped") === "yes",
    withinEighth: value("withinEighth") === "yes",
    wind: value("wind") === "yes",
  };
  if (userProvided) {
    input.provided = {
      diameter: valueOf(sizeInput),
      count: valueOf(countInput),
      linkDiameter: valueOf(linkSize),
      linkSpacing: valueOf(linkSpacing),
    };
  }
  const result = designColumn(input);
  latestResult = result.input?.error
    ? { ...result, status: "Incomplete", checks: (result.checks || []).map((check) => ({ ...check, status: "incomplete" })) }
    : result;
  const text = result.ok
    ? "The column meets the 1987 working-stress checks below."
    : "One or more 1987 checks fail. Do not treat this result as an adequate design.";
  summary.innerHTML = result.input?.error
    ? `<div class="alert">${esc(result.input.error)}</div>`
    : `${verdict(result.ok, text)}<div class="bars">${card("Bars", result.arrangement?.text || "—", result.axial ? `${(result.axial.ratio * 100).toFixed(2)}% of the gross area` : "")}${card("Links", result.links?.text || "—", result.axial ? `P0 = ${fmt(result.axial.p0 / 1e3, 0)} kN` : "")}</div>`;
  detail.innerHTML = result.input?.error ? "" : `
    <section class="panel"><h2>Checks</h2><div class="checks">${(result.checks || []).map(renderCheck).join("")}</div></section>
    <section class="panel"><h2>Calculation</h2><div class="steps">${(result.steps || []).map(renderStep).join("")}</div></section>
    <section class="panel"><h2>Notes</h2><ul class="notes">${(result.notes || []).map((note) => `<li><span class="clause">${esc(note.clause)}</span><p>${esc(note.text)}</p></li>`).join("")}</ul></section>`;
  panel.hidden = !result.arrangement;
  if (!result.arrangement) return;
  if (!userProvided) {
    fields.applyCalculated(sizeInput, result.arrangement.diameter, { focused: document.activeElement === sizeInput });
    fields.applyCalculated(countInput, result.arrangement.bars.length, { focused: document.activeElement === countInput });
    fields.applyCalculated(linkSize, result.links.diameter, { focused: document.activeElement === linkSize });
    fields.applyCalculated(linkSpacing, result.links.spacing, { focused: document.activeElement === linkSpacing });
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement. Other lawful bar arrangements can be entered and checked.";
  } else {
    providedTag.hidden = false;
    providedTag.textContent = result.ok ? "Pass" : "Fail";
    providedTag.className = `tag ${result.ok ? "pass" : "fail"}`;
    providedNote.textContent = "Checking your reinforcement. Reset returns to the automatic arrangement.";
  }
  providedReadout.textContent = `${result.arrangement.text} · ${result.links.text}`;
}

function verdict(ok, text) {
  return `<div class="verdict ${ok ? "pass" : "fail"}"><div class="copy"><strong>${ok ? "Pass" : "Fail"}</strong><p>${esc(text)}</p></div><div class="seal">${ok ? "Pass" : "Fail"}</div></div>`;
}
function card(role, title, meta) {
  return `<article class="bar-card"><div class="role">${esc(role)}</div><div><strong>${esc(title)}</strong><em>${esc(meta)}</em></div></article>`;
}
function renderCheck(check) {
  const pass = check.pass !== false;
  return `<article class="check"><div class="tag ${pass ? "pass" : "fail"}">${pass ? "Pass" : "Fail"}</div><div><b><span class="clause">${esc(check.clause)}</span></b><p>${esc(check.detail)}</p></div></article>`;
}
function renderStep(step) {
  const value = Number.isFinite(step.value) ? `${fmt(step.value, step.digits)} ${step.unit || ""}` : "—";
  return `<article class="step"><header><b><span class="sym">${esc(step.symbol)}</span> <span class="clause">${esc(step.clause)}</span></b><span class="value">${esc(value)}</span></header><p class="expr">${esc(step.detail)}</p></article>`;
}
function fmt(value, digits) {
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
  fields.releaseAll(inputs);
  render();
});
bindPdfDownload(async (mark) => {
  const { buildColumnSheet } = await import("./pdf-report.js");
  return buildColumnSheet(latestResult, mark);
});
render();

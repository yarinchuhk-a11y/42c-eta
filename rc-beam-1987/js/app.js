import { designBeam } from "./cop1987.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "../../rc-beam/js/field-edit.js";

const form = document.querySelector("#beam-form");
const summary = document.querySelector("#output-summary");
const detail = document.querySelector("#output-detail");
const panel = document.querySelector("#provided-panel");
const providedNote = document.querySelector("#provided-note");
const providedTag = document.querySelector("#provided-tag");
const providedReadout = document.querySelector("#provided-readout");
const providedReset = document.querySelector("#provided-reset");
const compressionBlock = document.querySelector("#prov-compression");
const tensionSize = document.querySelector("#prov-tension-size");
const tensionCount = document.querySelector("#prov-tension-count");
const compressionSize = document.querySelector("#prov-compression-size");
const compressionCount = document.querySelector("#prov-compression-count");
const linkSize = document.querySelector("#prov-link-size");
const linkSpacing = document.querySelector("#prov-link-spacing");
const linkLegs = document.querySelector("#prov-link-legs");

let userProvided = false;
let latestResult = null;
const fields = createFieldBook();
const providedInputs = [tensionSize, tensionCount, compressionSize, compressionCount, linkSize, linkSpacing, linkLegs];

function readForm() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  return {
    b: value("b"),
    h: value("h"),
    cover: value("cover"),
    linkDia: value("linkDia"),
    hagg: value("hagg"),
    concreteGrade: value("concreteGrade"),
    steelGrade: value("steelGrade"),
    shearGrade: value("shearGrade"),
    deformed: value("deformed") === "deformed",
    M: value("M"),
    V: value("V"),
    T: value("T"),
    N: value("N"),
    span: value("span"),
    support: value("support"),
    method: value("method"),
    shape: value("shape"),
    slabDepth: value("slabDepth"),
    ribCentres: value("ribCentres"),
    clearBetweenRibs: value("clearBetweenRibs"),
    restraint: value("restraint"),
    wind: value("wind") === "yes",
    vibrator: value("vibrator") === "yes",
  };
}

function providedText(input) {
  const text = fields.textForCalculation(input);
  return text == null ? input.value : text;
}

function readProvided() {
  const provided = {
    tension: { diameter: providedText(tensionSize), count: providedText(tensionCount) },
    links: { diameter: providedText(linkSize), spacing: providedText(linkSpacing), legs: linkLegs.value },
  };
  const diameter = providedText(compressionSize);
  const count = providedText(compressionCount);
  if (Number(count) > 0) provided.compression = { diameter, count };
  return provided;
}

function render() {
  const numeric = readForm();
  if (userProvided) numeric.provided = readProvided();
  const result = designBeam(numeric);
  latestResult = result.input?.error
    ? { ...result, status: "Incomplete", checks: (result.checks || []).map((check) => ({ ...check, status: "incomplete" })) }
    : result;
  summary.innerHTML = renderSummary(result);
  detail.innerHTML = renderDetail(result);
  updatePanel(result);
}

function renderSummary(result) {
  if (result.input?.error) return `<div class="alert">${esc(result.input.error)}</div>`;
  const text = result.ok
    ? "The section meets the 1987 working-stress checks below."
    : "One or more 1987 checks fail. Do not treat this result as an adequate design.";
  return `${verdict(result.ok, text)}${renderBars(result)}`;
}

function renderBars(result) {
  if (!result.tension && !result.links) return "";
  const cards = [];
  cards.push(card("Tension", result.tension?.feasible ? result.tension.text : "Does not fit", result.flexure?.Ast != null ? `required ${fmt(result.flexure.Ast, 0)} mm²` : ""));
  if ((result.flexure?.Asc ?? 0) > 0 || (result.compression?.count ?? 0) > 0) {
    cards.push(card("Compression", result.compression?.text || "Does not fit", `required ${fmt(result.flexure?.Asc ?? 0, 0)} mm²`));
  }
  cards.push(card("Links", result.links?.feasible ? result.links.text : "Does not fit", result.shear ? `v = ${fmt(result.shear.v, 3)} N/mm²` : ""));
  if (result.torsion?.active) cards.push(card("Torsion", `vt = ${fmt(result.torsion.vt, 3)}`, `extra longitudinal ${fmt(result.torsion.Atl, 0)} mm²`));
  return `<div class="bars">${cards.join("")}</div>`;
}

function renderDetail(result) {
  if (result.input?.error) return "";
  const groups = groupSteps(result.steps || []);
  return `
    <section class="panel"><h2>Checks</h2><div class="checks">${(result.checks || []).map(renderCheck).join("")}</div></section>
    <section class="panel"><h2>Calculation</h2>${groups.map(([name, steps]) => `<h3 class="group-label">${esc(name)}</h3><div class="steps">${steps.map(renderStep).join("")}</div>`).join("")}</section>
    <section class="panel"><h2>Notes</h2><ul class="notes">${(result.notes || []).map((note) => `<li><span class="clause">${esc(note.clause)}</span><p>${esc(note.text)}</p></li>`).join("")}</ul></section>`;
}

function updatePanel(result) {
  const show = Boolean(result.tension || result.links);
  panel.hidden = !show;
  if (!show) return;
  compressionBlock.hidden = !((result.flexure?.Asc ?? 0) > 0 || (result.compression?.count ?? 0) > 0);
  if (!userProvided) {
    assign(tensionSize, result.tension?.diameter ?? "");
    assign(tensionCount, result.tension?.count ?? "");
    assign(compressionSize, result.compression?.diameter ?? "");
    assign(compressionCount, result.compression?.count ?? "");
    assign(linkSize, result.links?.diameter ?? "");
    assign(linkSpacing, result.links?.spacing ?? "");
    if (result.links?.legs) assign(linkLegs, result.links.legs);
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement from the 1987 rules. Other bar sizes that meet the same checks are also lawful. Edit any value to re-check.";
  } else {
    providedTag.hidden = false;
    providedTag.textContent = result.ok ? "Pass" : "Fail";
    providedTag.className = `tag ${result.ok ? "pass" : "fail"}`;
    providedNote.textContent = "Checking your reinforcement. Reset returns to the automatic arrangement.";
  }
  const parts = [result.tension?.text, result.compression?.text, result.links?.text].filter(Boolean);
  providedReadout.textContent = parts.join(" · ");
}

function assign(input, value) {
  fields.applyCalculated(input, value, { focused: document.activeElement === input });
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
  const value = Number.isFinite(step.value) ? `${fmt(step.value, step.digits)}${step.unit ? ` ${step.unit}` : ""}` : "—";
  return `<article class="step"><header><b><span class="sym">${esc(step.symbol)}</span> <span class="clause">${esc(step.clause)}</span></b><span class="value">${esc(value)}</span></header><p class="expr">${esc(step.detail)}</p></article>`;
}

function groupSteps(steps) {
  const order = [];
  const map = new Map();
  for (const step of steps) {
    if (!map.has(step.group)) {
      map.set(step.group, []);
      order.push(step.group);
    }
    map.get(step.group).push(step);
  }
  return order.map((name) => [name, map.get(name)]);
}

function fmt(value, digits) {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function isTextInput(node) {
  if (!node || node.tagName !== "INPUT") return false;
  const type = String(node.type || "text").toLowerCase();
  return type !== "button" && type !== "submit" && type !== "checkbox" && type !== "radio";
}

form.addEventListener("input", render);
keepFormDraft(form);
panel.addEventListener("input", (event) => {
  const target = event.target;
  if (isTextInput(target) || target?.tagName === "SELECT") fields.noteEdit(target);
  userProvided = true;
  render();
});
panel.addEventListener("focusout", (event) => {
  if (!isTextInput(event.target)) return;
  if (fields.finishEdit(event.target)) render();
});
providedReset.addEventListener("click", () => {
  userProvided = false;
  fields.releaseAll(providedInputs);
  render();
});
bindPdfDownload(async (mark) => {
  const { buildBeamSheet } = await import("./pdf-report.js");
  return buildBeamSheet(latestResult, mark);
});
render();

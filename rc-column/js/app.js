import { designColumn } from "./column2013.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "../../rc-beam/js/field-edit.js";

const form = document.querySelector("#column-form");
const summary = document.querySelector("#output-summary");
const detail = document.querySelector("#output-detail");
const panel = document.querySelector("#provided-panel");
const providedNote = document.querySelector("#provided-note");
const providedTag = document.querySelector("#provided-tag");
const providedReadout = document.querySelector("#provided-readout");
const providedReset = document.querySelector("#provided-reset");
const barSize = document.querySelector("#prov-bar-size");
const barCount = document.querySelector("#prov-bar-count");

let userProvided = false;
let latestResult = null;
const fields = createFieldBook();
const providedInputs = [barSize, barCount];

function assignField(input, value) {
  fields.applyCalculated(input, value, { focused: document.activeElement === input });
}

function readForm() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  return {
    b: value("b"),
    h: value("h"),
    cover: value("cover"),
    linkDia: value("linkDia"),
    hagg: value("hagg"),
    fcu: value("fcu"),
    fy: value("fy"),
    fyv: value("fyv"),
    lo: value("lo"),
    n: value("n"),
    mx2: value("mx2"),
    mx1: value("mx1"),
    my2: value("my2"),
    my1: value("my1"),
    vx: value("vx"),
    vy: value("vy"),
    xBraced: value("xBraced"),
    yBraced: value("yBraced"),
    xTop: value("xTop"),
    xBottom: value("xBottom"),
    yTop: value("yTop"),
    yBottom: value("yBottom"),
    xCurve: value("xCurve"),
    yCurve: value("yCurve"),
  };
}

function syncEndConditions() {
  for (const axis of ["x", "y"]) {
    const braced = form.elements[`${axis}Braced`].value !== "unbraced";
    const top = form.elements[`${axis}Top`];
    const free = [...top.options].find((item) => item.value === "4");
    if (free) free.disabled = braced;
    if (braced && top.value === "4") top.value = "3";
  }
}

function render() {
  const raw = readForm();
  for (const key of ["b", "h", "cover", "linkDia", "hagg", "fcu", "fy", "fyv", "lo", "n", "mx2", "mx1", "my2", "my1"]) {
    if (raw[key] === "" || Number.isNaN(Number(raw[key]))) {
      summary.innerHTML = `<div class="alert">Enter the section, clear height, materials, axial force and both end moments. Shear may be left blank.</div>`;
      detail.innerHTML = "";
      panel.hidden = true;
      latestResult = {
        ok: false,
        status: "Incomplete",
        input: raw,
        checks: [{ status: "incomplete", clause: "Input", detail: "Enter the section, clear height, materials, axial force and end moments before the calculation can be written." }],
        steps: [],
        notes: [],
      };
      return;
    }
  }
  if (userProvided) {
    const diameter = fields.textForCalculation(barSize);
    const count = fields.textForCalculation(barCount);
    if (diameter != null && count != null) {
      raw.provided = { longitudinal: { diameter, count } };
    }
  }
  const result = designColumn(raw);
  latestResult = result;
  const parts = renderResult(result);
  summary.innerHTML = parts.summary;
  detail.innerHTML = parts.detail;
  updatePanel(result);
}

function renderResult(result) {
  const groups = groupSteps(result.steps || []);
  const failed = (result.checks || []).some((item) => item.pass === false);
  const text = verdictText(result);
  return {
    summary: `${verdict(!failed && result.ok, text)}${renderSummary(result)}`,
    detail: `
    ${renderSection(result)}
    <section class="panel">
      <h2>Limit checks</h2>
      <div class="checks">${(result.checks || []).map(renderCheck).join("")}</div>
    </section>
    ${groups.length ? `<section class="panel"><h2>Calculation steps</h2>${groups.map(([name, steps]) => `<h3 class="group-label">${esc(name)}</h3><div class="steps">${steps.map(renderStep).join("")}</div>`).join("")}</section>` : ""}
    <section class="panel">
      <h2>Notes</h2>
      ${renderNotes(result.notes)}
    </section>`,
  };
}

function verdictText(result) {
  if (!userProvided) {
    return result.ok
      ? "The column meets the code limits checked on this page."
      : "One or more items do not meet the code limits. Do not treat this result as an adequate design.";
  }
  return result.ok
    ? "The provided reinforcement meets the required steel and the detailing limits checked on this page."
    : "The provided reinforcement does not meet the required steel or a detailing limit. Do not treat this result as an adequate design.";
}

function updatePanel(result) {
  const show = Boolean(result && (result.steel || userProvided));
  panel.hidden = !show;
  if (!show) return;
  if (result.steel) {
    assignField(barSize, result.steel.diameter);
    assignField(barCount, result.steel.count);
  }
  const failed = (result.checks || []).find((item) => item.pass === false);
  providedReadout.textContent = result.steel
    ? `${result.steel.count}T${result.steel.diameter}. ${result.steel.layout}.`
    : (failed ? failed.detail : "");
  if (!userProvided) {
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement. Change the bar size or the number of bars to check your own reinforcement.";
  } else {
    providedTag.hidden = false;
    providedTag.textContent = result.ok ? "Pass" : "Fail";
    providedTag.className = `tag ${result.ok ? "pass" : "fail"}`;
    providedNote.textContent = "Checking your bars. Reset returns to the automatic arrangement.";
  }
}

function renderSummary(result) {
  if (!result.steel) return "";
  const cards = [
    card("Longitudinal", `${result.steel.count}T${result.steel.diameter}`, `${result.steel.layout}. Asc = ${fmt(result.steel.area, 0)} mm²`),
    card("Links", `T${result.links.diameter} at ${fmt(result.links.spacing, 0)} mm`, "Closed links, 135° hooks, clause 9.5.2.2"),
    card("Axial", `${fmt(result.input.nKn, 1)} kN`, `Nuz = ${fmt(result.capacity.nuz / 1000, 1)} kN`),
    card(result.capacity.axis === "x" ? "Moment about x" : "Moment about y", `${fmt(result.capacity.moment, 2)} kNm`, `Capacity ${fmt(result.capacity.m / 1e6, 2)} kNm`),
  ];
  return `<div class="bars">${cards.join("")}</div>`;
}

function renderSection(result) {
  if (!result.steel || !result.input) return "";
  const input = result.input;
  const steel = result.steel;
  const phi = steel.diameter;
  const dPrime = steel.dPrime;
  const viewW = 280;
  const plotH = Math.max(150, Math.min(320, 28 + (220 * input.h) / Math.max(input.b, 1)));
  const viewH = plotH + 22;
  const scale = Math.min((viewW - 36) / input.b, (plotH - 24) / input.h);
  const x0 = (viewW - input.b * scale) / 2;
  const y0 = 8;
  const sx = (mm) => x0 + mm * scale;
  const sy = (mm) => y0 + mm * scale;
  const radius = Math.max(2.3, (phi / 2) * scale);
  let marks = "";
  const dot = (x, y) => {
    marks += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius.toFixed(1)}" fill="#8f2d2d"/>`;
  };
  for (const x of linePositions(input.b, steel.acrossB, dPrime)) {
    dot(sx(x), sy(dPrime));
    dot(sx(x), sy(input.h - dPrime));
  }
  for (let i = 1; i <= steel.sideExtras; i += 1) {
    const y = dPrime + ((input.h - 2 * dPrime) * i) / (steel.sideExtras + 1);
    dot(sx(dPrime), sy(y));
    dot(sx(input.b - dPrime), sy(y));
  }
  const caption = `${steel.layout}. Horizontal side b = ${input.b} mm, vertical side h = ${input.h} mm. Nominal cover ${input.cover} mm.`;
  const linkW = Math.max(1, input.linkDia * scale).toFixed(1);
  return `<figure class="section-fig">
    <svg viewBox="0 0 ${viewW} ${viewH.toFixed(0)}" role="img" aria-label="${esc(caption)}">
      <rect x="${sx(0).toFixed(1)}" y="${sy(0).toFixed(1)}" width="${(input.b * scale).toFixed(1)}" height="${(input.h * scale).toFixed(1)}" fill="#e7e1d6" stroke="#1c1915" stroke-width="1.2"/>
      <rect x="${sx(input.cover).toFixed(1)}" y="${sy(input.cover).toFixed(1)}" width="${((input.b - 2 * input.cover) * scale).toFixed(1)}" height="${((input.h - 2 * input.cover) * scale).toFixed(1)}" fill="none" stroke="#3d4c57" stroke-width="${linkW}"/>
      ${marks}
      <text x="${(sx(0) + (input.b * scale) / 2).toFixed(1)}" y="${(sy(input.h) + 16).toFixed(1)}" text-anchor="middle" font-size="11" fill="#5e584e">b = ${input.b} mm</text>
    </svg>
    <figcaption>${esc(caption)}</figcaption>
  </figure>`;
}

function linePositions(length, count, dPrime) {
  if (count <= 1) return [length / 2];
  const start = dPrime;
  const end = length - dPrime;
  return Array.from({ length: count }, (_, index) => start + ((end - start) * index) / (count - 1));
}

function verdict(ok, text) {
  return `<div class="verdict ${ok ? "pass" : "fail"}">
    <div class="copy"><strong>${ok ? "Pass" : "Fail"}</strong><p>${esc(text)}</p></div>
    <div class="seal">${ok ? "Pass" : "Fail"}</div>
  </div>`;
}

function card(role, title, meta) {
  return `<article class="bar-card"><div class="role">${esc(role)}</div><div><strong>${esc(title)}</strong><em>${esc(meta)}</em></div></article>`;
}

function renderCheck(check) {
  const pass = check.pass !== false;
  return `<article class="check">
    <div class="tag ${pass ? "pass" : "fail"}">${pass ? "Pass" : "Fail"}</div>
    <div>
      <b><span class="clause">${esc(check.clause)}</span></b>
      <p>${esc(check.detail)}</p>
    </div>
  </article>`;
}

function renderStep(step) {
  const value = Number.isFinite(step.value) ? `${fmt(step.value, step.digits)}${step.unit ? " " + step.unit : ""}` : "—";
  return `<article class="step">
    <header>
      <b><span class="sym">${esc(step.symbol)}</span> <span class="clause">${esc(step.clause)}</span></b>
      <span class="value">${esc(value)}</span>
    </header>
    <p class="expr">${esc(step.detail)}</p>
  </article>`;
}

function renderNotes(notes) {
  return `<ul class="notes">${(notes || []).map((note) => `<li><span class="clause">${esc(note.clause)}</span><p>${esc(note.text)}</p></li>`).join("")}</ul>`;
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
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function update() {
  syncEndConditions();
  render();
}

function isTextInput(node) {
  if (!node || node.tagName !== "INPUT") return false;
  const type = String(node.type || "text").toLowerCase();
  return type !== "button" && type !== "submit" && type !== "reset" && type !== "checkbox" && type !== "radio";
}

form.addEventListener("input", update);
form.addEventListener("change", update);
keepFormDraft(form);
panel.addEventListener("input", (event) => {
  if (isTextInput(event.target)) fields.noteEdit(event.target);
  userProvided = true;
  update();
});
panel.addEventListener("focusout", (event) => {
  if (!isTextInput(event.target)) return;
  if (fields.finishEdit(event.target)) update();
});
providedReset.addEventListener("click", () => {
  userProvided = false;
  fields.releaseAll(providedInputs);
  update();
});
bindPdfDownload(async (mark) => {
  const { buildColumnSheet } = await import("./pdf-report.js");
  return buildColumnSheet(latestResult, mark);
});
update();

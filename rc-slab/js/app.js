import { designSlab } from "./slab2013.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "../../rc-beam/js/field-edit.js";

const form = document.querySelector("#slab-form");
const summary = document.querySelector("#output-summary");
const detail = document.querySelector("#output-detail");
const panel = document.querySelector("#provided-panel");
const providedNote = document.querySelector("#provided-note");
const providedTag = document.querySelector("#provided-tag");
const providedReadout = document.querySelector("#provided-readout");
const providedReset = document.querySelector("#provided-reset");

const barGroups = [
  ["bottom", "prov-bottom", "prov-bottom-size", "prov-bottom-spacing"],
  ["top", "prov-top", "prov-top-size", "prov-top-spacing"],
  ["bottomLong", "prov-bottom-long", "prov-bottom-long-size", "prov-bottom-long-spacing"],
  ["topLong", "prov-top-long", "prov-top-long-size", "prov-top-long-spacing"],
  ["distribution", "prov-distribution", "prov-distribution-size", "prov-distribution-spacing"],
].map(([key, block, size, spacing]) => ({
  key,
  block: document.querySelector(`#${block}`),
  size: document.querySelector(`#${size}`),
  spacing: document.querySelector(`#${spacing}`),
}));

let userProvided = false;
let latestResult = null;
const fields = createFieldBook();

function assignField(input, value) {
  fields.applyCalculated(input, value, { focused: document.activeElement === input });
}

function readForm() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  return {
    h: value("h"),
    cover: value("cover"),
    lx: value("lx"),
    ly: value("ly"),
    bar: value("bar"),
    hagg: value("hagg"),
    fcu: value("fcu"),
    fy: value("fy"),
    fyv: value("fyv"),
    qk: value("qk"),
    gkFinish: value("gkFinish"),
    ns: value("ns"),
    betaB: value("betaB"),
    kind: value("kind"),
    place: value("place"),
    panel: value("panel"),
    crackCase: value("crackCase"),
    exposed: value("exposed"),
    punchV: value("punchV"),
    punchA: value("punchA"),
    punchB: value("punchB"),
  };
}

function showFields() {
  const kind = form.elements.kind.value;
  const place = form.elements.place.value;
  for (const node of form.querySelectorAll("[data-for]")) {
    const token = node.dataset.for;
    const visible = token === "two" ? kind !== "one"
      : token === "one" ? kind === "one"
        : token === "panel" ? kind === "two-restrained"
          : token === "cantilever" ? kind === "one" && place === "cantilever"
            : true;
    node.hidden = !visible;
  }
}

function barsOf(result, key) {
  if (key === "distribution") return result.distribution && result.distribution.feasible ? result.distribution : null;
  const section = result[key];
  return section && section.bars && section.bars.feasible ? section.bars : null;
}

function readProvidedFields() {
  const provided = {};
  for (const group of barGroups) {
    if (group.block.hidden) continue;
    const diameter = fields.textForCalculation(group.size);
    const spacing = fields.textForCalculation(group.spacing);
    if (diameter == null || spacing == null) continue;
    provided[group.key] = { diameter, spacing };
  }
  return provided;
}

function render() {
  showFields();
  const raw = readForm();
  for (const key of ["h", "cover", "lx", "bar", "hagg", "fcu", "fy", "fyv", "qk", "gkFinish"]) {
    if (raw[key] === "" || Number.isNaN(Number(raw[key]))) {
      summary.innerHTML = `<div class="alert">Enter the thickness, cover, span, bar, aggregate, materials, live load and finishing load. Service load, βb and the concentrated load may be left blank.</div>`;
      detail.innerHTML = "";
      panel.hidden = true;
      latestResult = {
        ok: false,
        status: "Incomplete",
        input: raw,
        checks: [{ status: "incomplete", clause: "Input", detail: "Enter the thickness, spans, materials and loads before the calculation can be written." }],
        steps: [],
        notes: [],
      };
      return;
    }
  }
  if (userProvided) raw.provided = readProvidedFields();
  const result = designSlab(raw);
  latestResult = result;
  const parts = renderResult(result);
  summary.innerHTML = parts.summary;
  detail.innerHTML = parts.detail;
  updatePanel(result);
}

function renderResult(result) {
  if (!result.bottom && !result.top && !result.checks.length) {
    return {
      summary: `<div class="alert">The spans and load could not be read. Two-way slabs need both spans.</div>`,
      detail: "",
    };
  }
  const groups = groupSteps(result.steps || []);
  const text = verdictText(result);
  return {
    summary: `${verdict(result.ok, text)}${renderBars(result)}`,
    detail: `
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
      ? "The slab meets the code limits checked on this page."
      : "One or more items do not meet the code limits. Do not treat this result as an adequate design.";
  }
  return result.ok
    ? "The provided reinforcement meets the required steel and the detailing limits checked on this page."
    : "The provided reinforcement does not meet the required steel or a detailing limit. Do not treat this result as an adequate design.";
}

function updatePanel(result) {
  const anyBars = barGroups.some((group) => barsOf(result, group.key));
  const show = Boolean(result && (anyBars || userProvided));
  panel.hidden = !show;
  if (!show) return;
  const parts = [];
  for (const group of barGroups) {
    const bars = barsOf(result, group.key);
    const section = group.key === "distribution" ? result.distribution : result[group.key];
    const visible = userProvided ? Boolean(section) : Boolean(bars);
    group.block.hidden = !visible;
    if (!visible || !bars) continue;
    assignField(group.size, bars.diameter);
    assignField(group.spacing, bars.spacing);
    parts.push(`T${bars.diameter} at ${bars.spacing} mm`);
  }
  providedReadout.textContent = parts.join(" · ");
  if (!userProvided) {
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement. Change a bar size or spacing to check your own reinforcement.";
  } else {
    providedTag.hidden = false;
    providedTag.textContent = result.ok ? "Pass" : "Fail";
    providedTag.className = `tag ${result.ok ? "pass" : "fail"}`;
    providedNote.textContent = "Checking your bars. Reset returns to the automatic arrangement.";
  }
}

function verdict(ok, text) {
  return `<div class="verdict ${ok ? "pass" : "fail"}">
    <div class="copy"><strong>${ok ? "Pass" : "Fail"}</strong><p>${esc(text)}</p></div>
    <div class="seal">${ok ? "Pass" : "Fail"}</div>
  </div>`;
}

function barLine(section) {
  if (!section || !section.bars) return "Not required";
  if (!section.bars.feasible) return "Cannot arrange";
  return `T${section.bars.diameter} at ${section.bars.spacing} mm`;
}

function renderBars(result) {
  const cards = [];
  if (result.bottom) cards.push(card("Sagging lx", barLine(result.bottom), `As = ${fmt(result.bottom.bars.area, 0)} mm²/m · M ${fmt(result.sag, 2)}`));
  if (result.top) cards.push(card("Hogging lx", barLine(result.top), `As = ${fmt(result.top.bars.area, 0)} mm²/m · M ${fmt(result.hog, 2)}`));
  if (result.bottomLong) cards.push(card("Sagging ly", barLine(result.bottomLong), `As = ${fmt(result.bottomLong.bars.area, 0)} mm²/m · M ${fmt(result.sagLong, 2)}`));
  if (result.topLong) cards.push(card("Hogging ly", barLine(result.topLong), `As = ${fmt(result.topLong.bars.area, 0)} mm²/m · M ${fmt(result.hogLong, 2)}`));
  if (result.distribution && result.distribution.feasible) {
    cards.push(card("Secondary", `T${result.distribution.diameter} at ${result.distribution.spacing} mm`, `As = ${fmt(result.distribution.area, 0)} mm²/m`));
  }
  if (result.crack) cards.push(card("Crack width", `${fmt(result.crack.width, 3)} mm`, `limit ${fmt(result.crack.limit, 1)} mm`));
  if (result.deflection && result.deflection.checked && result.deflection.allowable != null) {
    cards.push(card("Deflection", `l/d = ${fmt(result.deflection.actual, 2)}`, `allowable ${fmt(result.deflection.allowable, 2)}`));
  }
  if (result.shear) cards.push(card("Shear", `v = ${fmt(result.shear.v, 3)}`, `vc = ${fmt(result.shear.vc, 3)} N/mm²`));
  return `<div class="bars">${cards.join("")}</div>`;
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

function isTextInput(node) {
  if (!node || node.tagName !== "INPUT") return false;
  const type = String(node.type || "text").toLowerCase();
  return type !== "button" && type !== "submit" && type !== "reset" && type !== "checkbox" && type !== "radio";
}

form.addEventListener("input", render);
form.addEventListener("change", render);
keepFormDraft(form);
panel.addEventListener("input", (event) => {
  if (isTextInput(event.target)) fields.noteEdit(event.target);
  userProvided = true;
  render();
});
panel.addEventListener("focusout", (event) => {
  if (!isTextInput(event.target)) return;
  if (fields.finishEdit(event.target)) render();
});
providedReset.addEventListener("click", () => {
  userProvided = false;
  fields.releaseAll(barGroups.flatMap((group) => [group.size, group.spacing]));
  render();
});
bindPdfDownload(async (mark) => {
  const { buildSlabSheet } = await import("./pdf-report.js");
  return buildSlabSheet(latestResult, mark);
});
render();

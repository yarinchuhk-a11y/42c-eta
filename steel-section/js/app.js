import { SECTIONS } from "./sections.js";
import { design } from "./cop-steel.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "./field-edit.js";

const FAMILIES = [
  ["UB", "Universal beams (UB)"],
  ["UC", "Universal columns (UC)"],
  ["PFC", "Parallel flange channels (PFC)"],
  ["EA", "Equal angles"],
  ["UA", "Unequal angles"],
  ["TEE", "Tees cut from UB and UC"],
  ["SHS", "Square hollow sections"],
  ["RHS", "Rectangular hollow sections"],
  ["CHS", "Circular hollow sections"],
];

const form = document.querySelector("#steel-form");
const results = document.querySelector("#results");
let latestSheet = { result: null, section: null, input: {} };
const fields = createFieldBook();
keepFormDraft(form);

const familySelect = form.elements.family;
const sectionSelect = form.elements.section;
for (const [id, label] of FAMILIES) {
  const option = document.createElement("option");
  option.value = id;
  option.textContent = label;
  familySelect.append(option);
}
familySelect.value = "UB";

function sectionsFor(family, filter) {
  const query = filter.trim().toLowerCase().replaceAll("×", "x").replaceAll(" ", "");
  return SECTIONS.filter((item) => {
    if (item.family !== family) return false;
    if (!query) return true;
    return item.id.toLowerCase().includes(query) || item.name.toLowerCase().replaceAll("×", "x").includes(query);
  });
}

function fillSections(preferred) {
  const list = sectionsFor(familySelect.value, form.elements.filter.value);
  const previous = preferred || sectionSelect.value;
  sectionSelect.replaceChildren();
  for (const item of list) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name}  ·  ${item.mass} kg/m`;
    sectionSelect.append(option);
  }
  if (list.some((item) => item.id === previous)) sectionSelect.value = previous;
  document.querySelector("#finish-field").hidden = !["SHS", "RHS", "CHS"].includes(familySelect.value);
  const angle = familySelect.value === "EA" || familySelect.value === "UA";
  document.querySelector("#leg-field").hidden = !angle;
  document.querySelector("#heel-field").hidden = familySelect.value !== "EA";
  document.querySelector("#truss-field").hidden = !angle;
  const eccentric = angle || familySelect.value === "PFC" || familySelect.value === "TEE";
  document.querySelector("#concentric-field").hidden = !eccentric;
  document.querySelector("#bolt-field").hidden = !angle;
  document.querySelector("#lv-field").hidden = !angle;
  document.querySelector("#shear-centre-field").hidden = familySelect.value !== "PFC";
  document.querySelector("#cantilever-fields").hidden = form.elements.restraint.value !== "cantilever";
}

function numberFrom(name, fallback) {
  const text = fields.textForCalculation(form.elements[name]);
  if (text == null || String(text).trim() === "") return fallback;
  const value = Number(text);
  return Number.isFinite(value) ? value : fallback;
}

function render() {
  const section = SECTIONS.find((item) => item.id === sectionSelect.value);
  if (!section) {
    latestSheet = {
      result: {
        status: "Incomplete",
        checks: [{ status: "incomplete", clause: "Input", detail: "No section matches that filter." }],
        trace: {},
      },
      section: null,
      input: {},
    };
    results.innerHTML = `<div class="verdict incomplete"><strong>Incomplete</strong><p>No section matches that filter.</p></div>`;
    return;
  }
  const span = numberFrom("span", 0);
  const serviceLoad = numberFrom("serviceLoad", 0);
  const input = {
    section,
    grade: form.elements.grade.value,
    finish: form.elements.finish.value,
    lengthX: numberFrom("lengthX", null),
    lengthY: numberFrom("lengthY", null),
    kx: numberFrom("kx", 1),
    ky: numberFrom("ky", 1),
    restraint: form.elements.restraint.value,
    destabilizing: form.elements.destabilizing.checked,
    cantileverSupport: form.elements.cantileverSupport.value,
    cantileverTip: form.elements.cantileverTip.value,
    tipMoment: form.elements.tipMoment.checked,
    cantileverIntermediate: form.elements.cantileverIntermediate.checked,
    shearCentre: form.elements.shearCentre.checked,
    lengthV: numberFrom("lengthV", null),
    sway: form.elements.sway.checked,
    waiveSlenderness: form.elements.waiveSlenderness.checked,
    psiX: numberFrom("psiX", 1),
    psiY: numberFrom("psiY", 1),
    axial: numberFrom("axial", 0),
    Mx: numberFrom("Mx", 0),
    My: numberFrom("My", 0),
    Vx: numberFrom("Vx", 0),
    Vy: numberFrom("Vy", 0),
    connection: form.elements.connection.value,
    holes: numberFrom("holes", 0),
    holesIn: form.elements.holesIn.value,
    connectedLeg: form.elements.connectedLeg.value,
    heel: form.elements.heel.value,
    trussWeb: form.elements.trussWeb.checked,
    concentric: form.elements.concentric.checked,
    singleBolt: form.elements.singleBolt.checked,
    deflection: span > 0 && serviceLoad > 0 ? {
      span,
      load: serviceLoad,
      pattern: form.elements.pattern.value,
      support: form.elements.support.value,
      finish: form.elements.deflectionFinish.value,
    } : null,
  };
  const output = design(input);
  latestSheet = { result: output, section, input };
  const status = output.status.toLowerCase();
  const util = Number.isFinite(output.utilization) ? `${(output.utilization * 100).toFixed(0)}%` : "—";
  const rows = output.checks.map((item) => {
    const numbers = item.capacity == null ? "" : `<p class="numbers">${format(item.demand)} / ${format(item.capacity)} ${item.unit || ""}</p>`;
    const ratio = item.util == null || !Number.isFinite(item.util) ? "" : `<p class="numbers">Utilisation ${(item.util * 100).toFixed(1)}%</p>`;
    return `<article class="check-row">
      <header><h3>${item.label}</h3><span class="tag ${item.status}">${item.status === "na" ? "Not used" : item.status}</span></header>
      <p class="meta">Clause ${item.clause}</p>
      ${numbers}
      ${ratio}
      <p class="detail">${item.detail || ""}</p>
    </article>`;
  }).join("");
  results.innerHTML = `
    <div class="verdict ${status}">
      <strong>${output.status}</strong>
      <p>py = ${output.py == null ? "—" : output.py} N/mm² · class ${output.classReported ?? "—"} · peak utilisation ${util}</p>
    </div>
    <section class="panel">
      <h2>${section.name}</h2>
      <p class="detail">A = ${(section.A / 100).toFixed(1)} cm² · Ix = ${(section.Ix / 1e4).toFixed(0)} cm⁴ · Iy = ${(section.Iy / 1e4).toFixed(0)} cm⁴ · Sx = ${(section.Sx / 1000).toFixed(0)} cm³ · Zx = ${(section.Zx / 1000).toFixed(0)} cm³</p>
      ${rows}
    </section>`;
}

function format(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

fillSections("UB:305x165x40");
for (const input of form.querySelectorAll("input")) {
  if (input.type !== "checkbox") fields.noteEdit(input);
}
form.addEventListener("input", (event) => {
  if (event.target.name === "family" || event.target.name === "filter" || event.target.name === "restraint") {
    fillSections(event.target.name === "family" ? "" : sectionSelect.value);
  }
  if (event.target.tagName === "INPUT" && event.target.type !== "checkbox") fields.noteEdit(event.target);
  render();
});
form.addEventListener("change", render);
bindPdfDownload(async (mark) => {
  const { buildSectionSheet } = await import("./pdf-report.js");
  return buildSectionSheet(latestSheet.result, mark, { section: latestSheet.section, input: latestSheet.input });
});
form.addEventListener("focusout", (event) => {
  if (fields.finishEdit(event.target)) render();
});
render();

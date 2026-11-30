import { designColumn } from "./column2013.js";

const form = document.querySelector("#column-form");
const output = document.querySelector("#output");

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

function render() {
  const raw = readForm();
  for (const key of ["b", "h", "cover", "linkDia", "hagg", "fcu", "fy", "fyv", "lo", "n", "mx2", "mx1", "my2", "my1"]) {
    if (raw[key] === "" || Number.isNaN(Number(raw[key]))) {
      output.innerHTML = `<div class="alert">Enter the section, clear height, materials, axial force and both end moments. Shear may be left blank.</div>`;
      return;
    }
  }
  output.innerHTML = renderResult(designColumn(raw));
}

function renderResult(result) {
  const groups = groupSteps(result.steps || []);
  const failed = (result.checks || []).some((item) => item.pass === false);
  return `
    ${verdict(!failed && result.ok, result.ok ? "The column meets the code limits checked on this page." : "One or more items do not meet the code limits. Do not treat this result as an adequate design.")}
    ${renderSummary(result)}
    <section class="panel">
      <h2>Limit checks</h2>
      <div class="checks">${(result.checks || []).map(renderCheck).join("")}</div>
    </section>
    ${groups.length ? `<section class="panel"><h2>Calculation steps</h2>${groups.map(([name, steps]) => `<h3 class="group-label">${esc(name)}</h3><div class="steps">${steps.map(renderStep).join("")}</div>`).join("")}</section>` : ""}
    <section class="panel">
      <h2>Notes</h2>
      ${renderNotes(result.notes)}
    </section>`;
}

function renderSummary(result) {
  if (!result.steel) return "";
  const cards = [
    card("Longitudinal", `${result.steel.count}T${result.steel.diameter}`, `Asc = ${fmt(result.steel.area, 0)} mm²`),
    card("Links", `T${result.links.diameter} at ${fmt(result.links.spacing, 0)} mm`, "Closed links, clause 9.5.2"),
    card("Axial", `${fmt(result.input.nKn, 1)} kN`, `Nuz = ${fmt(result.capacity.nuz / 1000, 1)} kN`),
    card(result.capacity.axis === "x" ? "Moment about x" : "Moment about y", `${fmt(result.capacity.moment, 2)} kNm`, `Capacity ${fmt(result.capacity.m / 1e6, 2)} kNm`),
  ];
  return `<div class="bars">${cards.join("")}</div>`;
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

form.addEventListener("input", render);
form.addEventListener("change", render);
render();

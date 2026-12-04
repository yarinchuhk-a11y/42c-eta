import { designBeam } from "./cop2013.js";
import { bindPdfDownload } from "./pdf-button.js";
import { createFieldBook, keepFormDraft } from "./field-edit.js";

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
const providedInputs = [
  tensionSize, tensionCount, compressionSize, compressionCount, linkSize, linkSpacing, linkLegs,
];

function assignField(input, value) {
  fields.applyCalculated(input, value, { focused: document.activeElement === input });
}

function providedText(input) {
  const text = fields.textForCalculation(input);
  return text == null ? input.value : text;
}

function readForm() {
  const data = new FormData(form);
  const value = (name) => data.get(name);
  return {
    b: value("b"),
    h: value("h"),
    cover: value("cover"),
    linkDia: value("linkDia"),
    tensionBar: value("tensionBar"),
    compressionBar: value("compressionBar"),
    hagg: value("hagg"),
    fcu: value("fcu"),
    fy: value("fy"),
    fyv: value("fyv"),
    M: value("M"),
    V: value("V"),
    T: value("T"),
    Ms: value("Ms"),
    crackCase: value("crackCase"),
    betaB: value("betaB"),
    span: value("span"),
    support: value("support"),
    restraint: value("restraint"),
  };
}

function render() {
  const raw = readForm();
  const numeric = { ...raw };
  for (const key of ["b", "h", "cover", "linkDia", "tensionBar", "compressionBar", "hagg", "fcu", "fy", "fyv", "M", "V"]) {
    numeric[key] = raw[key] === "" ? NaN : Number(raw[key]);
  }
  if (Object.values({
    b: numeric.b, h: numeric.h, cover: numeric.cover, linkDia: numeric.linkDia,
    tensionBar: numeric.tensionBar, compressionBar: numeric.compressionBar,
    hagg: numeric.hagg, fcu: numeric.fcu, fy: numeric.fy, fyv: numeric.fyv,
    M: numeric.M, V: numeric.V,
  }).some((item) => Number.isNaN(item))) {
    summary.innerHTML = `<div class="alert">Enter the full section, materials and forces. βb, service moment, span and the clear distance between lateral restraints may be left blank. Blank torsion is taken as zero.</div>`;
    detail.innerHTML = "";
    panel.hidden = true;
    latestResult = {
      ok: false,
      status: "Incomplete",
      input: numeric,
      checks: [{ status: "incomplete", clause: "Input", detail: "Enter the full section, materials and forces before the calculation can be written." }],
      steps: [],
      notes: [],
    };
    return;
  }
  if (userProvided) numeric.provided = readProvidedFields();
  const result = designBeam(numeric);
  latestResult = result;
  const parts = renderResult(result);
  summary.innerHTML = parts.summary;
  detail.innerHTML = parts.detail;
  updatePanel(result);
}

function renderResult(result) {
  if (!result.flexure || result.flexure.As == null) {
    const failed = (result.checks || []).map(renderCheck).join("");
    return {
      summary: `${verdict(false, "The input cannot complete a rectangular-section calculation.")}${failed ? `<section class="panel"><h2>Checks</h2><div class="checks">${failed}</div></section>` : ""}`,
      detail: `<section class="panel"><h2>Not in this version</h2>${renderNotes(result.notes)}</section>`,
    };
  }
  const groups = groupSteps(result.steps || []);
  const banner = verdict(result.ok, verdictText(result));
  return {
    summary: `${banner}${renderBars(result)}`,
    detail: `
    ${renderService(result)}
    ${renderFigure(result)}
    <section class="panel">
      <h2>Limit checks</h2>
      <div class="checks">${(result.checks || []).map(renderCheck).join("")}</div>
    </section>
    <section class="panel">
      <h2>Calculation steps</h2>
      ${groups.map(([name, steps]) => `<h3 class="group-label">${esc(name)}</h3><div class="steps">${steps.map(renderStep).join("")}</div>`).join("")}
    </section>
    <section class="panel">
      <h2>Not in this version</h2>
      ${renderNotes(result.notes)}
    </section>`,
  };
}

function verdictText(result) {
  if (!userProvided) {
    return result.ok
      ? "The section meets the code limits checked in this version."
      : "One or more items do not meet the code limits. Do not treat this result as an adequate design.";
  }
  return result.ok
    ? "The provided reinforcement meets the required steel and the detailing limits checked in this version."
    : "The provided reinforcement does not meet the required steel or a detailing limit. Do not treat this result as an adequate design.";
}

function readProvidedFields() {
  const provided = {
    tension: {
      diameter: providedText(tensionSize),
      count: providedText(tensionCount),
    },
    links: {
      diameter: providedText(linkSize),
      spacing: providedText(linkSpacing),
      legs: linkLegs.value,
    },
  };
  if (!compressionBlock.hidden) {
    const diameter = fields.textForCalculation(compressionSize);
    const count = fields.textForCalculation(compressionCount);
    if (diameter != null && count != null) provided.compression = { diameter, count };
  }
  return provided;
}

function fillCount(size, count, bars) {
  const sizeFocused = document.activeElement === size;
  const countFocused = document.activeElement === count;
  const owned = fields.isEdited(size) || fields.isEdited(count) || sizeFocused || countFocused;
  if (!bars || !bars.feasible) {
    if (!owned) {
      fields.clearCalculated(size);
      fields.clearCalculated(count);
    }
    return;
  }
  assignField(size, bars.diameter);
  assignField(count, bars.countPerLayer * (bars.layers || 1));
}

function fillFromResult(result) {
  fillCount(tensionSize, tensionCount, result.tension);
  fillCount(compressionSize, compressionCount, result.compression);
  if (result.links && result.links.feasible) {
    assignField(linkSize, result.links.diameter);
    assignField(linkSpacing, result.links.spacing);
    assignField(linkLegs, result.links.legs);
  }
}

function readoutText(result) {
  const parts = [];
  if (result.tension && result.tension.text) parts.push(result.tension.feasible ? result.tension.text : "Tension bars do not fit");
  if (result.flexure && result.flexure.mode === "double") {
    parts.push(result.compression && result.compression.feasible ? result.compression.text : "Compression bars do not fit");
  }
  if (result.links && result.links.text) parts.push(result.links.feasible ? result.links.text : "Links do not fit");
  return parts.join(" · ");
}

function updatePanel(result) {
  const show = Boolean(result && (result.tension || result.links || userProvided));
  panel.hidden = !show;
  if (!show) return;
  const showCompression = Boolean(result.flexure && result.flexure.mode === "double");
  if (!userProvided) fillFromResult(result);
  compressionBlock.hidden = !showCompression;
  if (showCompression && compressionCount.value === "") {
    fillCount(compressionSize, compressionCount, result.compression);
  }
  providedReadout.textContent = readoutText(result);
  if (!userProvided) {
    providedTag.hidden = true;
    providedNote.textContent = "Automatic arrangement. Change a bar size or the number of bars, or the links, to check your own reinforcement.";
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

function renderBars(result) {
  const cards = [];
  if (result.tension && result.tension.feasible) {
    cards.push(card("Tension", result.tension.text, `As = ${fmt(result.tension.area, 0)} mm² · required ${fmt(result.flexure.As, 0)}`));
  } else {
    cards.push(card("Tension", "Cannot arrange", `required ${fmt(result.flexure.As, 0)} mm²`));
  }
  if (result.flexure.mode === "double") {
    if (result.compression && result.compression.feasible) {
      cards.push(card("Compression", result.compression.text, `As′ = ${fmt(result.compression.area, 0)} mm² · required ${fmt(result.flexure.AsPrime, 0)}`));
    } else {
      cards.push(card("Compression", "Cannot arrange", `required ${fmt(result.flexure.AsPrime, 0)} mm²`));
    }
  }
  if (result.links && result.links.feasible) {
    const over = result.shear && result.shear.v > result.shear.vmax + 1e-6;
    const torsion = result.torsion && result.torsion.active && result.links.legs >= 2
      ? ` · outer legs need ${fmt(result.torsion.asvPerS + result.shear.asvPerS * (2 / result.links.legs), 3)}`
      : "";
    const note = over ? " · v is above the limit; links cannot correct it" : torsion;
    cards.push(card("Links", result.links.text, `Asv/s = ${fmt(result.links.asvPerS, 3)} · shear ${fmt(result.shear.asvPerS, 3)} mm²/mm${note}`));
  } else {
    cards.push(card("Links", "Cannot provide links", result.shear ? `required ${fmt(result.shear.asvPerS, 3)} mm²/mm` : ""));
  }
  return `<div class="bars">${cards.join("")}</div>`;
}

function renderService(result) {
  const cards = [];
  const torsion = result.torsion;
  if (torsion && torsion.vt != null) {
    const bars = torsion.bars && torsion.bars.feasible
      ? `${torsion.bars.count}T${torsion.bars.diameter} additional`
      : (torsion.active ? "Longitudinal torsion steel" : "No torsion steel");
    cards.push(card("Torsion", `vt = ${fmt(torsion.vt, 3)}`, bars));
  }
  if (result.crack) {
    cards.push(card("Crack width", `${fmt(result.crack.width, 3)} mm`, `limit ${fmt(result.crack.limit, 1)} mm`));
  }
  if (result.deflection && result.deflection.checked && result.deflection.allowable != null) {
    cards.push(card("Deflection", `l/d = ${fmt(result.deflection.actual, 2)}`, `allowable ${fmt(result.deflection.allowable, 2)}`));
  } else if (result.deflection && result.deflection.code === "cantilever-long") {
    cards.push(card("Deflection", "Calculate", "cantilever over 10 m"));
  }
  return cards.length ? `<div class="bars">${cards.join("")}</div>` : "";
}

function card(role, title, meta) {
  return `<article class="bar-card"><div class="role">${esc(role)}</div><div><strong>${esc(title)}</strong><em>${esc(meta)}</em></div></article>`;
}

function renderFigure(result) {
  const input = result.input;
  const tension = result.tension && result.tension.feasible ? result.tension : null;
  const compression = result.compression && result.compression.feasible ? result.compression : null;
  const linkDia = result.links && result.links.feasible ? result.links.diameter : input.linkDia;
  const width = 280;
  const height = Math.max(160, Math.min(320, width * (input.h / input.b)));
  const scale = Math.min((width - 28) / input.b, (height - 28) / input.h);
  const x0 = (width - input.b * scale) / 2;
  const y0 = 16;
  const sx = (mm) => x0 + mm * scale;
  const sy = (mmFromTop) => y0 + mmFromTop * scale;
  const rect = (x, y, w, h, attrs) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(w, 0).toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" ${attrs}/>`;
  let marks = "";
  const drawLayer = (bars, fromTop) => {
    if (!bars) return;
    const xs = positions(input.b, input.cover, linkDia, bars.diameter, bars.countPerLayer);
    for (let layer = 0; layer < bars.layers; layer += 1) {
      const gap = Math.max(bars.diameter, input.hagg + 5, 20);
      const inset = input.cover + linkDia + bars.diameter / 2 + layer * (bars.diameter + gap);
      const y = fromTop ? inset : input.h - inset;
      for (const x of xs) {
        marks += `<circle cx="${sx(x).toFixed(1)}" cy="${sy(y).toFixed(1)}" r="${Math.max(2.2, (bars.diameter / 2) * scale).toFixed(1)}" fill="${fromTop ? "#1c1915" : "#8f2d2d"}"/>`;
      }
    }
  };
  drawLayer(compression, true);
  drawLayer(tension, false);
  const stirrup = rect(sx(input.cover), sy(input.cover), (input.b - 2 * input.cover) * scale, (input.h - 2 * input.cover) * scale, `fill="none" stroke="#3d4c57" stroke-width="${Math.max(1, linkDia * scale).toFixed(1)}"`);
  return `<figure class="section-fig">
    <svg viewBox="0 0 ${width} ${height + 8}" role="img" aria-label="Beam section reinforcement">
      ${rect(sx(0), sy(0), input.b * scale, input.h * scale, 'fill="#e7e1d6" stroke="#1c1915" stroke-width="1.2"')}
      ${stirrup}
      ${marks}
      <text x="${(sx(0) + (input.b * scale) / 2).toFixed(1)}" y="${(sy(input.h) + 14).toFixed(1)}" text-anchor="middle" font-size="11" fill="#5e584e">b = ${input.b}</text>
    </svg>
    <figcaption>Tension reinforcement is shown in red at the bottom. Nominal cover ${input.cover} mm. For more than one layer, d is taken to the centroid of the group.</figcaption>
  </figure>`;
}

function positions(b, cover, linkDia, phi, count) {
  if (count <= 1) return [b / 2];
  const x0 = cover + linkDia + phi / 2;
  const x1 = b - x0;
  return Array.from({ length: count }, (_, index) => x0 + ((x1 - x0) * index) / (count - 1));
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
  return value.toLocaleString("en-GB", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function isTextInput(node) {
  if (!node || node.tagName !== "INPUT") return false;
  const type = String(node.type || "text").toLowerCase();
  return type !== "button" && type !== "submit" && type !== "reset" && type !== "checkbox" && type !== "radio";
}

form.addEventListener("input", render);
keepFormDraft(form);
panel.addEventListener("input", (event) => {
  const target = event.target;
  if (isTextInput(target) || (target && target.tagName === "SELECT")) fields.noteEdit(target);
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

import { designBeam } from "./cop2013.js";

const PRESETS = {
  office: {
    label: "辦公室樑",
    values: {
      b: 300, h: 600, cover: 30, linkDia: 10, tensionBar: 25, compressionBar: 20,
      hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 250, V: 180, betaB: "",
      exposure: "1", span: "7500", support: "continuous", restraint: "",
    },
  },
  double: {
    label: "雙筋",
    values: {
      b: 300, h: 600, cover: 30, linkDia: 10, tensionBar: 25, compressionBar: 20,
      hagg: 20, fcu: 35, fy: 500, fyv: 500, M: 500, V: 220, betaB: "",
      exposure: "1", span: "7500", support: "continuous", restraint: "",
    },
  },
  shear: {
    label: "剪力超限",
    values: {
      b: 250, h: 450, cover: 30, linkDia: 10, tensionBar: 20, compressionBar: 16,
      hagg: 20, fcu: 30, fy: 500, fyv: 500, M: 100, V: 600, betaB: "",
      exposure: "1", span: "", support: "simple", restraint: "",
    },
  },
};

const form = document.querySelector("#beam-form");
const output = document.querySelector("#output");
const presetBar = document.querySelector("#presets");

presetBar.innerHTML = Object.entries(PRESETS).map(([id, preset]) =>
  `<button type="button" data-preset="${id}">${preset.label}</button>`).join("");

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
    betaB: value("betaB"),
    exposure: value("exposure"),
    span: value("span"),
    support: value("support"),
    restraint: value("restraint"),
  };
}

function applyPreset(id) {
  const preset = PRESETS[id];
  if (!preset) return;
  for (const [key, val] of Object.entries(preset.values)) {
    const field = form.elements.namedItem(key);
    if (field) field.value = val;
  }
  for (const button of presetBar.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", button.dataset.preset === id ? "true" : "false");
  }
  render();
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
    output.innerHTML = `<div class="alert">請輸入完整的截面、材料及內力。留空的只有 βb、跨度和側向約束淨距。</div>`;
    return;
  }
  const result = designBeam(numeric);
  output.innerHTML = renderResult(result);
}

function renderResult(result) {
  if (!result.flexure || result.flexure.As == null) {
    const failed = (result.checks || []).map(renderCheck).join("");
    return `${verdict(false, "輸入未能完成矩形截面計算。")}${failed ? `<section class="panel"><h2>限制</h2><div class="checks">${failed}</div></section>` : ""}<section class="panel"><h2>本版未包括</h2>${renderNotes(result.notes)}</section>`;
  }
  const groups = groupSteps(result.steps || []);
  return `
    ${verdict(result.ok, result.ok ? "截面符合本版已核對的守則限制。" : "有項目不符合守則限制，不可把這次結果當作合格設計。")}
    ${renderBars(result)}
    ${renderFigure(result)}
    <section class="panel">
      <h2>限制核對</h2>
      <div class="checks">${(result.checks || []).map(renderCheck).join("")}</div>
    </section>
    <section class="panel">
      <h2>計算步驟</h2>
      ${groups.map(([name, steps]) => `<h3 class="group-label">${esc(name)}</h3><div class="steps">${steps.map(renderStep).join("")}</div>`).join("")}
    </section>
    <section class="panel">
      <h2>本版未包括</h2>
      ${renderNotes(result.notes)}
    </section>`;
}

function verdict(ok, text) {
  return `<div class="verdict ${ok ? "pass" : "fail"}">
    <div class="copy"><strong>${ok ? "合格" : "不合格"}</strong><p>${esc(text)}</p></div>
    <div class="seal">${ok ? "合格" : "不合"}</div>
  </div>`;
}

function renderBars(result) {
  const cards = [];
  if (result.tension && result.tension.feasible) {
    cards.push(card("受拉", result.tension.text, `As = ${fmt(result.tension.area, 0)} mm²　需要 ${fmt(result.flexure.As, 0)}`));
  } else {
    cards.push(card("受拉", "未能排列", `需要 ${fmt(result.flexure.As, 0)} mm²`));
  }
  if (result.flexure.mode === "double") {
    if (result.compression && result.compression.feasible) {
      cards.push(card("受壓", result.compression.text, `As′ = ${fmt(result.compression.area, 0)} mm²　需要 ${fmt(result.flexure.AsPrime, 0)}`));
    } else {
      cards.push(card("受壓", "未能排列", `需要 ${fmt(result.flexure.AsPrime, 0)} mm²`));
    }
  }
  if (result.links && result.links.feasible) {
    const over = result.shear && result.shear.v > result.shear.vmax + 1e-6;
    const note = over ? "　v 已超過上限，箍筋不能補救" : "";
    cards.push(card("箍筋", result.links.text, `Asv/s = ${fmt(result.links.asvPerS, 3)}　需要 ${fmt(result.shear.asvPerS, 3)} mm²/mm${note}`));
  } else {
    cards.push(card("箍筋", "未能配箍", result.shear ? `需要 ${fmt(result.shear.asvPerS, 3)} mm²/mm` : ""));
  }
  return `<div class="bars">${cards.join("")}</div>`;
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
    <svg viewBox="0 0 ${width} ${height + 8}" role="img" aria-label="樑截面配筋示意">
      ${rect(sx(0), sy(0), input.b * scale, input.h * scale, 'fill="#e7e1d6" stroke="#1c1915" stroke-width="1.2"')}
      ${stirrup}
      ${marks}
      <text x="${(sx(0) + (input.b * scale) / 2).toFixed(1)}" y="${(sy(input.h) + 14).toFixed(1)}" text-anchor="middle" font-size="11" fill="#5e584e">b = ${input.b}</text>
    </svg>
    <figcaption>受拉鋼筋以赤色繪於底部。名義保護層 ${input.cover} mm。多層鋼筋的 d 取至該組形心。</figcaption>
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
    <div class="tag ${pass ? "pass" : "fail"}">${pass ? "合格" : "不合"}</div>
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
  return value.toLocaleString("zh-HK", {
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

presetBar.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) applyPreset(button.dataset.preset);
});
form.addEventListener("input", () => {
  for (const button of presetBar.querySelectorAll("button")) button.setAttribute("aria-pressed", "false");
  render();
});

const initialCase = new URLSearchParams(location.search).get("case");
applyPreset(PRESETS[initialCase] ? initialCase : "office");

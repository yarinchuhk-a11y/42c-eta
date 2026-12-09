import { EXAMPLE, designWall } from "./geoguide1.js";

const form = document.querySelector("#wall-form");
const output = document.querySelector("#output");

function field(name) {
  return form.querySelector(`[name="${name}"]`);
}

function num(name) {
  const node = field(name);
  return node ? node.value : "";
}

function checked(name) {
  return Boolean(field(name)?.checked);
}

function inputFromForm() {
  const settle = checked("settle");
  const wallType = form.elements.wallType.value;
  let deltaMode = "table14";
  if (settle) deltaMode = "zero";
  else if (wallType === "gravity") deltaMode = form.elements.deltaMode.value;
  return {
    wallType,
    H: num("H"),
    tb: num("tb"),
    ts: num("ts"),
    toe: num("toe"),
    heel: num("heel"),
    B: num("B"),
    topWidth: num("topWidth"),
    frontOffset: num("frontOffset"),
    gamma: num("gamma"),
    phi: num("phi"),
    c: num("c"),
    beta: num("beta"),
    gammaConcrete: num("gammaConcrete"),
    q: num("q"),
    phiFound: num("phiFound"),
    cFound: num("cFound"),
    gammaFound: num("gammaFound"),
    phiCv: num("phiCv"),
    deltaMode,
    delta: num("delta"),
    embedment: num("embedment"),
    trench: checked("trench"),
    usePassive: checked("usePassive"),
    betaFront: num("betaFront"),
    omega: num("omega"),
    length: num("length"),
    waterMode: form.elements.waterMode.value,
    waterDepth: num("waterDepth"),
    gammaW: num("gammaW"),
    gammaSat: num("gammaSat"),
    U1h: num("U1h"),
    U1v: num("U1v"),
    yu1: num("yu1"),
    xu1: num("xu1"),
    U2: num("U2"),
    xu2: num("xu2"),
    structural: form.elements.structural.value,
    Q1: num("Q1"),
  };
}

function showFields() {
  const gravity = form.elements.wallType.value === "gravity";
  const water = form.elements.waterMode.value;
  document.querySelectorAll(".rc-only").forEach((node) => {
    node.hidden = gravity;
  });
  document.querySelectorAll(".grav-only").forEach((node) => {
    node.hidden = !gravity;
  });
  document.querySelectorAll(".water-head").forEach((node) => {
    node.hidden = water !== "hydrostatic";
  });
  document.querySelectorAll(".water-user").forEach((node) => {
    node.hidden = water !== "components";
  });
  const deltaField = document.querySelector("#delta-field");
  deltaField.hidden = !gravity || form.elements.deltaMode.value !== "entered";
  document.querySelector("#structural-panel").hidden = gravity;
}

function fmt(value, digits = 2) {
  if (value == null || !Number.isFinite(value)) return "—";
  const text = value.toFixed(digits);
  return text === "-0.00" || text === "-0.000" ? text.slice(1) : text;
}

function tag(status) {
  const labels = {
    pass: "Pass",
    fail: "Fail",
    "not-required": "Not required",
    "not-evaluated": "Not evaluated",
    incomplete: "Incomplete",
    calculated: "Reported",
  };
  return `<span class="tag ${status}">${labels[status] || status}</span>`;
}

function sketch(result) {
  const geo = result.geometry;
  const data = result.input;
  const width = 360;
  const height = 230;
  const heelExtra = Math.max(0.8, geo.B * 0.28);
  const yTop = Math.max(geo.Hv || geo.H, geo.H, data.embedment) + 0.35;
  const xMin = -0.7;
  const xMax = geo.B + heelExtra;
  const yMin = -0.45;
  const scale = Math.min((width - 36) / (xMax - xMin), (height - 36) / (yTop - yMin));
  const X = (x) => 18 + (x - xMin) * scale;
  const Y = (y) => height - 18 - (y - yMin) * scale;
  const tanB = Math.tan((data.beta * Math.PI) / 180);
  const groundAt = (x) => {
    if (data.wallType === "rc") {
      if (x <= geo.xStemBack) return data.H;
      return data.H + (x - geo.xStemBack) * tanB;
    }
    if (x <= geo.xBackTop) return data.H;
    return data.H + (x - geo.xBackTop) * tanB;
  };

  let concrete = "";
  if (data.wallType === "rc") {
    const pts = [
      [0, 0],
      [geo.B, 0],
      [geo.B, data.tb],
      [geo.xStemBack, data.tb],
      [geo.xStemBack, data.H],
      [geo.xStemFront, data.H],
      [geo.xStemFront, data.tb],
      [0, data.tb],
    ];
    concrete = pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ");
  } else {
    concrete = geo.points.map((point) => `${X(point.x).toFixed(1)},${Y(point.y).toFixed(1)}`).join(" ");
  }

  const soilRight = geo.B + heelExtra;
  const soilStartX = data.wallType === "rc" ? geo.xStemBack : geo.xBackTop;
  const soil = [
    [soilStartX, groundAt(soilStartX)],
    [soilRight, groundAt(soilRight)],
    [soilRight, 0],
    [geo.B, 0],
  ];
  if (data.wallType === "rc") soil.push([geo.B, data.tb], [geo.xStemBack, data.tb]);
  else soil.push([geo.xBackTop, data.H]);
  const soilPoints = soil.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ");

  let front = "";
  if (data.embedment > 0) {
    front = `<polygon points="${X(-0.7).toFixed(1)},${Y(0).toFixed(1)} ${X(0).toFixed(1)},${Y(0).toFixed(1)} ${X(0).toFixed(1)},${Y(data.embedment).toFixed(1)} ${X(-0.7).toFixed(1)},${Y(data.embedment).toFixed(1)}" fill="#efe6d6" stroke="#5e584e" stroke-width="1"/>`;
  }

  let water = "";
  if (data.waterMode === "hydrostatic") {
    const elev = Math.max(0, data.H - data.waterDepth);
    if (elev > 0) {
      water = `<line x1="${X(soilStartX)}" y1="${Y(Math.min(elev, groundAt(soilStartX)))}" x2="${X(soilRight)}" y2="${Y(Math.min(elev, groundAt(soilRight)))}" stroke="#3d4c57" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    }
  }

  const virtual = data.wallType === "rc"
    ? `<line x1="${X(geo.B)}" y1="${Y(0)}" x2="${X(geo.B)}" y2="${Y(geo.Hv)}" stroke="#8f2d2d" stroke-width="1" stroke-dasharray="3 3"/>`
    : "";

  return `<figure class="section-fig">
    <svg viewBox="0 0 ${width} ${height}" role="img">
      <title>Cross-section of the retaining wall</title>
      <desc>Base width ${fmt(geo.B, 2)} m and retained height ${fmt(data.H, 2)} m. The drawing uses the current inputs.</desc>
      <polygon points="${soilPoints}" fill="#e7dcc8" stroke="#5e584e" stroke-width="1"/>
      ${front}
      <polygon points="${concrete}" fill="#faf7f1" stroke="#1c1915" stroke-width="1.6"/>
      ${virtual}
      ${water}
      <text x="${X(geo.B / 2)}" y="${Y(-0.28)}" text-anchor="middle" fill="#5e584e" font-size="11">B = ${fmt(geo.B, 2)} m</text>
      <text x="${X(-0.55)}" y="${Y(data.H / 2)}" fill="#5e584e" font-size="11">H = ${fmt(data.H, 2)} m</text>
    </svg>
    <figcaption>${data.wallType === "rc" ? "Virtual back at the heel, shown dashed." : `Figure 17 α = ${fmt(geo.alphaDeg, 1)}°. Negative α is a back batter.`} Soil is the shaded ground. Dimensions are the current inputs.</figcaption>
  </figure>`;
}

function factorLine(check) {
  if (check.id === "middle-third") {
    if (check.factor == null || !Number.isFinite(check.factor)) return "";
    return `<p>Eccentricity ${fmt(check.factor, 3)} m. Middle-third limit ${fmt(check.required, 3)} m.</p>`;
  }
  if (check.factor == null || check.required == null) return "";
  return `<p>Ratio ${fmt(check.factor, 2)}. Required ${fmt(check.required, 2)}.</p>`;
}

function pressureText(diagram) {
  if (!diagram) return "";
  if (diagram.outside) return `<p class="expr">Service resultant outside the base.</p>`;
  return `<p class="expr">Service bearing pressure ${fmt(diagram.qToe, 1)} kPa at the toe and ${fmt(diagram.qHeel, 1)} kPa at the heel.</p>`;
}

function structuralHtml(structural) {
  if (!structural) return "";
  if (structural.status === "not-evaluated") {
    return `<section class="panel"><h2>Structural actions</h2><p class="hint">${structural.summary}</p></section>`;
  }
  const stem = structural.stem;
  const incomplete = structural.status === "incomplete";
  const pressure = structural.waived
    ? "Active pressure, unfactored. Compaction omitted under Table 20 note 1."
    : structural.useCompaction
      ? "At-rest coefficient with the Figure 27 compaction envelope, unfactored, plus surcharge."
      : "At-rest pressure, unfactored. Compaction is not included, so these actions are incomplete (Table 20).";
  return `<section class="panel">
    <h2>Structural actions</h2>
    <div class="check">${tag(incomplete ? "incomplete" : "calculated")}
      <div>
        <strong>Stem, heel and toe</strong>
        <p>${pressure}</p>
        <p class="expr">Stem V = ${fmt(stem.V, 2)} kN/m, M = ${fmt(stem.M, 2)} kNm/m at the top of the base.</p>
        <p class="expr">Heel M = ${fmt(structural.heel.momentTensionTop, 2)} kNm/m (tension in the top when positive), V = ${fmt(structural.heel.shear, 2)} kN/m.</p>
        <p class="expr">Toe M = ${fmt(structural.toe.momentTensionBottom, 2)} kNm/m (tension in the bottom when positive), V = ${fmt(structural.toe.shear, 2)} kN/m.</p>
        <p class="clause">§10.2, Table 20, §4.3.5. Reinforcement is not calculated. The structural code applies its own load factors.</p>
      </div>
    </div>
  </section>`;
}

function render(result) {
  if (!result.ok) {
    output.innerHTML = `<div class="alert">${result.errors.map((item) => `<p>${item}</p>`).join("")}</div>`;
    return;
  }
  const verdictCopy = {
    pass: ["External checks passed", "Sliding, bearing and the serviceability rule pass. Overall stability is not checked."],
    fail: ["External checks failed", "At least one required check does not pass."],
    incomplete: ["Bearing not evaluated", "Figure A2 could not be applied. The other checks are listed below."],
  }[result.verdict];
  const checks = result.checks.map((check) => `<li class="check">${tag(check.status)}<div>
      <strong>${check.title}</strong>
      ${factorLine(check)}
      <p>${check.detail}</p>
      ${check.id === "middle-third" ? pressureText(result.serviceDiagram) : ""}
      <p class="clause">${check.citation}</p>
    </div></li>`).join("");
  const force = result.stability;
  const notes = [
    ...result.notes,
    ...result.warnings,
    `${force.method}. Ka = ${fmt(force.ka, 3)} at φ′ = ${fmt(force.phi, 2)}°.`,
  ];
  output.innerHTML = `
    ${sketch(result)}
    <div class="verdict ${result.verdict}">
      <div class="copy">
        <strong>${verdictCopy[0]}</strong>
        <p>${verdictCopy[1]}</p>
      </div>
      <div class="seal-mark">${result.verdict === "pass" ? "PASS" : result.verdict === "fail" ? "FAIL" : "CHECK"}</div>
    </div>
    <section class="panel">
      <h2>Checks</h2>
      <ul class="checks">${checks}</ul>
    </section>
    <section class="panel">
      <h2>Ultimate forces, per metre</h2>
      <p class="expr">Activating Fa = ${fmt(force.Fa, 2)} kN/m. Resisting Fr = ${fmt(force.Fr, 2)} kN/m.</p>
      <p class="expr">Weight W = ${fmt(force.W, 2)} kN/m at ${fmt(force.xw, 3)} m from the toe. N1 = ${fmt(force.N1, 2)} kN/m.</p>
      <p class="expr">Pah = ${fmt(force.Pah, 2)} kN/m, Pav = ${fmt(force.Pav, 2)} kN/m, passive Rp = ${fmt(force.Rp, 2)} kN/m.</p>
      <p class="clause">Figure 39. Load factors: wall, soil and water 1.0; unfavourable surcharge 1.5; favourable surcharge 0. Material factor on c′ and tan φ′ is 1.2. Service checks use 1.0, still with favourable surcharge at 0.</p>
    </section>
    ${structuralHtml(result.structural)}
    <ul class="notes">${notes.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function calculate() {
  showFields();
  render(designWall(inputFromForm()));
}

function restore() {
  const fields = { ...EXAMPLE, deltaMode: "table14" };
  for (const [key, value] of Object.entries(fields)) {
    const node = field(key);
    if (!node || node.type === "checkbox") continue;
    node.value = value == null ? "" : String(value);
  }
  field("settle").checked = false;
  field("trench").checked = false;
  field("usePassive").checked = false;
  field("wallType").value = "rc";
  field("waterMode").value = "none";
  field("structural").value = "at-rest";
  calculate();
}

form.addEventListener("input", calculate);
document.querySelector("#restore").addEventListener("click", restore);
calculate();

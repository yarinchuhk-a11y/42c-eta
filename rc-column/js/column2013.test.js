import assert from "node:assert/strict";
import test from "node:test";
import { barArea } from "../../rc-beam/js/cop2013.js";
import {
  axialCapacity,
  betaDeflection,
  betaEnd,
  biaxialBeta,
  bracedInitialMoment,
  designColumn,
  minimumEccentricity,
  sectionAtNeutralAxis,
  momentCapacity,
  tensionReinforcementArea,
} from "./column2013.js";

function close(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);
}

const EXAMPLE = {
  b: 400, h: 400, cover: 40, linkDia: 10, hagg: 20,
  fcu: 35, fy: 500, fyv: 500, lo: 3200, n: 1200,
  mx2: 60, mx1: 20, my2: 25, my1: 0,
  xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
  xCurve: "single", yCurve: "single",
};

test("axial capacity follows equation 6.50", () => {
  const asc = 4 * barArea(20);
  const anc = 300 * 300 - asc;
  close(axialCapacity(300, 300, asc, 35, 500), 0.45 * 35 * anc + 0.87 * 500 * asc, 1e-6, "Nuz");
});

test("stress block at a chosen neutral axis matches Figure 6.1", () => {
  // 300 mm square, 4T20, d′ = 50 mm, x = 250 mm.
  // Block depth 0.9x = 225 mm. Concrete stress 0.45 fcu.
  // Compression steel yields because εs′ = 0.0035 × 200/250 > 0.87 fy / Es.
  const two = 2 * barArea(20);
  const bars = [{ y: 50, area: two }, { y: 250, area: two }];
  const sigma = 0.45 * 35;
  const cc = sigma * 300 * 225;
  const compression = (0.87 * 500 - sigma) * two;
  const result = sectionAtNeutralAxis({ width: 300, depth: 300, bars, fcu: 35, fy: 500, x: 250 });
  close(result.block, 225, 1e-9, "block");
  close(result.n, cc + compression, 1e-4, "N");
  close(result.m, cc * (150 - 112.5) + compression * (150 - 50), 1e-2, "M");
  const capacity = momentCapacity({ width: 300, depth: 300, bars, fcu: 35, fy: 500 }, result.n);
  close(capacity.m, result.m, 5e4, "capacity");
});

test("effective-height and biaxial coefficients are the tabulated values", () => {
  assert.equal(betaEnd(true, 1, 1), 0.75);
  assert.equal(betaEnd(true, 2, 2), 0.85);
  assert.equal(betaEnd(true, 3, 3), 1);
  assert.equal(betaEnd(false, 1, 1), 1.2);
  assert.equal(betaEnd(false, 4, 1), 2.2);
  assert.equal(betaEnd(false, 3, 3), null);
  assert.equal(betaEnd(true, 4, 1), null);
  close(betaDeflection(6000, 300), 0.2, 1e-12, "βa at le/b = 20");
  close(betaDeflection(9000, 300), 0.45, 1e-12, "βa at le/b = 30");
  close(biaxialBeta(0), 1, 1e-12, "β at 0");
  close(biaxialBeta(0.25), 0.71, 1e-12, "β midway");
  close(biaxialBeta(0.6), 0.3, 1e-12, "β at 0.6");
  close(biaxialBeta(0.8), 0.3, 1e-12, "β above 0.6");
  assert.equal(minimumEccentricity(500), 20);
  assert.equal(minimumEccentricity(200), 10);
  close(bracedInitialMoment(-40, 100), 44, 1e-12, "Mi");
  close(bracedInitialMoment(50, 100), 80, 1e-12, "single curvature");
});

test("the worked example is a short braced column with equation 6.57", () => {
  const result = designColumn(EXAMPLE);
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.short, true);
  assert.equal(result.input.x.beta, 0.8);
  close(result.input.x.le, 2560, 1e-9, "lex");
  close(result.input.x.ratio, 6.4, 1e-9, "lex/h");
  close(result.actions.x.design, 60, 1e-9, "Mx");
  close(result.actions.y.design, 25, 1e-9, "My");
  const ratio = (1200 * 1000) / (400 * 400 * 35);
  const beta = biaxialBeta(ratio);
  close(result.capacity.moment, 60 + beta * 25, 1e-6, "Mx'");
  assert.equal(result.capacity.axis, "x");
  assert.equal(result.steel.diameter, 12);
  assert.equal(result.steel.count, 12);
  assert.ok(result.steel.rho >= 0.008 && result.steel.rho <= 0.06);
  assert.ok(result.capacity.m / 1e6 > result.capacity.moment);
  const symbols = result.steps.map((step) => `${step.group}:${step.symbol}`);
  for (const expected of ["Effective height:lex", "Biaxial:Mx′", "Axial capacity:Nuz", "Flexure:Mcap", "Links:sv"]) {
    assert.ok(symbols.includes(expected), expected);
  }
});

test("a braced slender column uses equations 6.51 to 6.53", () => {
  const result = designColumn({
    b: 300, h: 300, cover: 35, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 6000, n: 400,
    mx2: 100, mx1: 40, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 2, yTop: 2, yBottom: 2,
    xCurve: "double",
  });
  assert.equal(result.ok, true);
  assert.equal(result.short, false);
  close(result.input.x.le, 0.85 * 6000, 1e-9, "le");
  close(result.actions.x.mi, 44, 1e-9, "Mi");
  close(result.actions.x.beta, (5100 / 300) ** 2 / 2000, 1e-12, "βa");
  close(result.actions.k, 1, 1e-9, "K");
  const madd = 400 * result.actions.x.beta * 300 / 1000;
  close(result.actions.x.madd, madd, 1e-6, "Madd");
  close(result.actions.x.design, 100, 1e-6, "end moment governs");
  assert.equal(result.actions.y.design, 0);
});

test("zero end moments are not taken below the minimum eccentricity", () => {
  const result = designColumn({
    ...EXAMPLE, n: 500, mx2: 0, mx1: 0, my2: 0, my1: 0,
  });
  assert.equal(result.ok, true);
  close(result.actions.x.design, 500 * 20 / 1000, 1e-9, "emin N");
  assert.equal(result.actions.y.design, 0);
  assert.equal(result.actions.emin.raised, "x");
});

test("members outside the column rules are refused", () => {
  const wall = designColumn({ ...EXAMPLE, h: 1700, b: 400 });
  assert.equal(wall.ok, false);
  assert.equal(wall.checks.find((item) => item.id === "wall").clause, "5.2.1.1(e) / 9.5");
  const ends = designColumn({ ...EXAMPLE, xBraced: "unbraced", xTop: 3, xBottom: 3 });
  assert.equal(ends.ok, false);
  assert.equal(ends.checks.find((item) => item.id === "beta").pass, false);
  const tall = designColumn({ ...EXAMPLE, lo: 25000 });
  assert.equal(tall.ok, false);
  assert.equal(tall.checks.find((item) => item.id === "clear-height").clause, "6.2.1.1(f)");
  const grade = designColumn({ ...EXAMPLE, fcu: 70 });
  assert.equal(grade.ok, false);
  assert.equal(grade.checks[0].id, "input");
  const bracedFree = designColumn({ ...EXAMPLE, xTop: 4 });
  assert.equal(bracedFree.ok, false);
  assert.match(bracedFree.checks[0].detail, /Table 6.11/);
});

test("an unbraced slender column adds the whole additional moment at the end", () => {
  const result = designColumn({
    b: 400, h: 400, cover: 35, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 3500, n: 600,
    mx2: 30, mx1: 10, my2: 0, my1: 0,
    xBraced: "unbraced", yBraced: "unbraced", xTop: 1, xBottom: 1, yTop: 1, yBottom: 1,
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.short, false);
  assert.equal(result.input.x.beta, 1.2);
  close(result.input.x.le, 4200, 1e-9, "lex");
  close(result.input.x.ratio, 10.5, 1e-9, "lex/h");
  assert.equal(result.actions.x.mi, null);
  const beta = (4200 / 400) ** 2 / 2000;
  close(result.actions.x.beta, beta, 1e-12, "βa");
  close(result.actions.x.madd, 600 * beta * 400 / 1000, 1e-6, "Madd");
  close(result.actions.x.design, 30 + result.actions.x.madd, 1e-6, "unbraced end");
  assert.equal(result.actions.y.design, 0);
  assert.ok(result.notes.some((note) => note.clause === "6.2.1.3(g)"));
});

test("C50 and C60 keep the 0.8 stress-block factor", () => {
  const bars = [{ y: 40, area: 500 }, { y: 260, area: 500 }];
  const block = (fcu) => sectionAtNeutralAxis({ width: 300, depth: 300, bars, fcu, fy: 500, x: 200 }).block;
  close(block(45), 180, 1e-9, "fcu 45");
  close(block(46), 160, 1e-9, "fcu 46");
  close(block(50), 160, 1e-9, "fcu 50");
  close(block(60), 160, 1e-9, "fcu 60");
  for (const fcu of [50, 60]) {
    const result = designColumn({ ...EXAMPLE, fcu });
    assert.equal(result.ok, true, `C${fcu} ${JSON.stringify(result.checks.filter((item) => !item.pass))}`);
    assert.equal(result.input.fcu, fcu);
  }
});

test("clauses 6.2.1.3(d) and (e) take βa from the smaller side", () => {
  const deep = designColumn({
    b: 300, h: 500, cover: 30, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 11000, n: 400,
    mx2: 80, mx1: 20, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 3, xBottom: 3, yTop: 3, yBottom: 3,
  });
  assert.equal(deep.ok, true, JSON.stringify(deep.checks.filter((item) => !item.pass), null, 2));
  const smaller = (11000 / 300) ** 2 / 2000;
  const largerSide = (11000 / 500) ** 2 / 2000;
  close(deep.actions.x.beta, smaller, 1e-12, "βa,x");
  close(deep.actions.y.beta, smaller, 1e-12, "βa,y");
  assert.ok(Math.abs(deep.actions.x.beta - largerSide) > 0.2);
  assert.equal(deep.actions.x.betaB, 300);
  assert.ok(deep.actions.y.madd > 0);
  assert.equal(deep.input.y.m2, 0);
  assert.ok(deep.notes.some((note) => note.clause === "6.2.1.3(d)"));
  assert.ok(deep.steps.some((step) => step.symbol === "Mx′" || step.symbol === "My′"));

  const wide = designColumn({
    b: 250, h: 750, cover: 30, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 12000, n: 300,
    mx2: 50, mx1: 0, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 3, xBottom: 3, yTop: 3, yBottom: 3,
  });
  assert.equal(wide.ok, true, JSON.stringify(wide.checks.filter((item) => !item.pass), null, 2));
  close(wide.actions.x.beta, (12000 / 250) ** 2 / 2000, 1e-12, "βa for h/b = 3");
  assert.equal(wide.actions.x.betaB, 250);
  assert.ok(wide.actions.y.madd > 0);
  assert.ok(wide.notes.some((note) => note.clause === "6.2.1.3(e)"));
});

test("clause 6.2.1.3(f) uses the dimension in each plane", () => {
  const result = designColumn({
    b: 250, h: 750, cover: 30, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 12000, n: 300,
    mx2: 50, mx1: 0, my2: 20, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 3, xBottom: 3, yTop: 3, yBottom: 3,
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  close(result.actions.x.beta, (12000 / 750) ** 2 / 2000, 1e-12, "βa,x");
  close(result.actions.y.beta, (12000 / 250) ** 2 / 2000, 1e-12, "βa,y");
  assert.equal(result.actions.x.betaB, 750);
  assert.equal(result.actions.y.betaB, 250);
  assert.ok(result.notes.some((note) => note.clause === "6.2.1.3(f)"));
});

test("K is taken from equation 6.49 for the arrangement in use", () => {
  const result = designColumn({
    b: 300, h: 300, cover: 30, linkDia: 10, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 6000, n: 1200,
    mx2: 40, mx1: 10, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 2, yTop: 2, yBottom: 2,
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  const axial = 1200 * 1000;
  const expected = (result.capacity.nuz - axial) / (result.capacity.nuz - result.capacity.nbal);
  assert.ok(expected < 0.9);
  close(result.actions.k, expected, 1e-9, "K");
  const madd = 1200 * result.actions.x.beta * result.actions.k * 300 / 1000;
  close(result.actions.x.madd, madd, 1e-6, "Madd");
  close(result.actions.x.design, Math.max(40, result.actions.x.mi + madd, 10 + madd / 2, 0), 1e-6, "design");
});

test("bars beyond mid-depth that stay in compression are not As", () => {
  const bars = [
    { y: 50, area: 800 },
    { y: 230, area: 400 },
    { y: 350, area: 800 },
  ];
  const section = { width: 300, depth: 400, bars };
  const state = sectionAtNeutralAxis({ ...section, fcu: 35, fy: 500, x: 260 });
  assert.ok(state.steel[1].strain > 0);
  assert.ok(state.steel[2].strain < 0);
  close(tensionReinforcementArea(section, 35, 500, state.n), 800, 1e-6, "As");
  const column = designColumn({
    ...EXAMPLE, lo: 3000, n: 2500, mx2: 30, mx1: 0, my2: 0, my1: 0,
  });
  assert.equal(column.ok, true, JSON.stringify(column.checks.filter((item) => !item.pass), null, 2));
  assert.ok(column.steel.count >= 4);
  assert.equal(column.shear.x.as, 0);
  assert.ok(column.actions.x.design > 0);
});

test("shear is checked in both planes and links use max(v − vc′, vr)", () => {
  const links = designColumn({
    ...EXAMPLE, n: 250, mx2: 140, mx1: 0, my2: 90, my1: 0, vx: 350, vy: 500,
  });
  assert.equal(links.ok, true, JSON.stringify(links.checks.filter((item) => !item.pass), null, 2));
  assert.equal(links.capacity.axis, "x");
  assert.equal(links.shear.x.moment, links.actions.x.design);
  assert.equal(links.shear.y.moment, links.actions.y.design);
  assert.equal(links.shear.x.exempt, false);
  assert.equal(links.shear.y.exempt, false);
  close(links.shear.x.stress, links.shear.x.v - links.shear.x.vcPrime, 1e-9, "x stress");
  close(links.shear.y.stress, links.shear.y.v - links.shear.y.vcPrime, 1e-9, "y stress");
  assert.ok(links.shear.x.stress > links.shear.x.vr);
  assert.ok(links.shear.y.stress > links.shear.y.vr);
  const spacing = (plane) => (plane.legs * barArea(links.links.diameter)) / plane.asvPerS;
  assert.ok(spacing(links.shear.y) < spacing(links.shear.x));
  const detailing = Math.min(12 * links.steel.diameter, 400, 400);
  const sv = Math.floor((Math.min(detailing, spacing(links.shear.x), spacing(links.shear.y)) + 1e-9) / 5) * 5;
  assert.equal(links.shear.sv, sv);
  assert.ok(links.shear.sv < Math.floor(detailing / 5) * 5);
  assert.equal(links.shear.check.clause, "Table 6.2 / 6.2.1.4(e)");

  const minimum = designColumn({
    ...EXAMPLE, n: 200, mx2: 100, mx1: 0, my2: 0, my1: 0, vx: 180, vy: 0,
  });
  assert.equal(minimum.ok, true);
  assert.equal(minimum.shear.x.exempt, false);
  assert.equal(minimum.shear.y.exempt, true);
  assert.ok(minimum.shear.x.v > minimum.shear.x.vcPrime);
  assert.ok(minimum.shear.x.v - minimum.shear.x.vcPrime < minimum.shear.x.vr);
  close(minimum.shear.x.vr, 0.4, 1e-12, "vr");
  close(minimum.shear.x.stress, 0.4, 1e-12, "vr governs");

  const grade = designColumn({
    ...EXAMPLE, fcu: 50, n: 200, mx2: 100, mx1: 0, my2: 0, my1: 0, vx: 200, vy: 0,
  });
  assert.equal(grade.ok, true);
  const vr = 0.4 * (50 / 40) ** (2 / 3);
  close(grade.shear.x.vr, vr, 1e-12, "vr at fcu 50");
  assert.ok(grade.shear.x.v - grade.shear.x.vcPrime < vr);
  close(grade.shear.x.stress, vr, 1e-12, "note 2");

  const over = designColumn({
    ...EXAMPLE, n: 300, mx2: 80, mx1: 0, my2: 0, my1: 0, vx: 40, vy: 900,
  });
  assert.equal(over.capacity.axis, "x");
  assert.ok(over.shear.x.v < over.shear.x.vmax);
  assert.ok(over.shear.y.v > over.shear.y.vmax);
  assert.equal(over.shear.check.pass, false);
  assert.equal(over.shear.check.clause, "6.1.2.5(a)");
  assert.equal(over.ok, false);
});

test("cover is checked against the aggregate and the main bar, not Table 4.2", () => {
  const aggregate = designColumn({ ...EXAMPLE, cover: 15, hagg: 20 });
  assert.equal(aggregate.checks.find((item) => item.id === "cover-nominal").pass, false);
  assert.equal(aggregate.checks.find((item) => item.id === "cover-bar").pass, true);
  assert.equal(aggregate.ok, false);

  const bar = designColumn({ ...EXAMPLE, cover: 5, linkDia: 6, hagg: 5 });
  assert.equal(bar.checks.find((item) => item.id === "cover-nominal").pass, true);
  assert.equal(bar.checks.find((item) => item.id === "cover-bar").pass, false);
  assert.ok(bar.input.cover + bar.input.linkDia < bar.steel.diameter);
  assert.equal(bar.ok, false);

  const nominalBelowBar = designColumn({
    b: 300, h: 450, cover: 20, linkDia: 10, hagg: 10,
    fcu: 35, fy: 500, fyv: 500, lo: 3000, n: 2000,
    mx2: 400, mx1: 0, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
  });
  assert.equal(nominalBelowBar.ok, true, JSON.stringify(nominalBelowBar.checks.filter((item) => !item.pass), null, 2));
  assert.ok(nominalBelowBar.input.cover < nominalBelowBar.steel.diameter);
  assert.ok(nominalBelowBar.input.cover + nominalBelowBar.input.linkDia >= nominalBelowBar.steel.diameter);
  assert.equal(nominalBelowBar.checks.find((item) => item.id === "cover-bar").pass, true);
  assert.ok(nominalBelowBar.notes.some((note) => note.clause === "Table 4.2"));
  assert.equal(nominalBelowBar.checks.some((item) => item.clause === "Table 4.2"), false);
  assert.equal(nominalBelowBar.checks.find((item) => item.id === "link-restraint").clause, "9.5.2.2");
  assert.match(nominalBelowBar.checks.find((item) => item.id === "link-restraint").detail, /135°/);
  assert.match(nominalBelowBar.checks.find((item) => item.id === "link-restraint").detail, /April 2024/);
});

test("lapping every bar at one section is a warning and the 6% cap remains", () => {
  const result = designColumn({
    b: 300, h: 450, cover: 25, linkDia: 8, hagg: 20,
    fcu: 35, fy: 500, fyv: 500, lo: 3000, n: 2000,
    mx2: 400, mx1: 0, my2: 0, my1: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.steel.diameter, 25);
  assert.equal(result.steel.acrossB, 5);
  assert.ok(5 * 25 > 0.4 * 300);
  assert.ok(result.steel.rho <= 0.06 + 1e-12);
  const note = result.notes.find((item) => item.clause === "8.7.2 / 9.5.1");
  assert.ok(note);
  assert.match(note.text, /10%/);
  assert.equal(result.checks.find((item) => item.id === "steel-area").pass, true);
});

test("repeating the automatic column bars still passes", () => {
  const auto = designColumn(EXAMPLE);
  assert.equal(auto.ok, true);
  const again = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: auto.steel.diameter, count: auto.steel.count } },
  });
  assert.equal(again.userProvided, true);
  assert.equal(again.ok, true, JSON.stringify(again.checks.filter((item) => !item.pass), null, 2));
  assert.equal(again.steel.diameter, auto.steel.diameter);
  assert.equal(again.steel.count, auto.steel.count);
  assert.equal(again.steel.acrossB, auto.steel.acrossB);
  assert.equal(again.steel.sideExtras, auto.steel.sideExtras);
  close(again.capacity.m, auto.capacity.m, 1, "capacity");
});

test("omitting the column override keeps the automatic bars", () => {
  const auto = designColumn(EXAMPLE);
  const cleared = designColumn(EXAMPLE);
  assert.equal(cleared.userProvided, undefined);
  assert.equal(cleared.steel.count, auto.steel.count);
  assert.equal(cleared.steel.diameter, auto.steel.diameter);
  assert.equal(cleared.ok, auto.ok);
});

test("a larger bar size with the same number still passes", () => {
  const result = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: 16, count: 12 } },
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.steel.diameter, 16);
  assert.equal(result.steel.count, 12);
  assert.equal(result.steel.acrossB, 3);
  assert.equal(result.steel.sideExtras, 3);
});

test("too few bars fail the minimum steel ratio", () => {
  const result = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: 12, count: 8 } },
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "steel-area");
  assert.equal(check.pass, false);
  assert.match(check.detail, /0\.8%/);
});

test("an odd bar count cannot be arranged symmetrically", () => {
  const result = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: 20, count: 5 } },
  });
  assert.equal(result.ok, false);
  assert.equal(result.userProvided, true);
  const check = result.checks.find((item) => item.id === "bars");
  assert.equal(check.pass, false);
  assert.match(check.detail, /even number/);
});

test("bars that do not meet the 150 mm restraint spacing fail", () => {
  const result = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: 25, count: 4 } },
  });
  assert.equal(result.ok, false);
  const check = result.checks.find((item) => item.id === "bars");
  assert.equal(check.pass, false);
  assert.match(check.detail, /150 mm/);
});

test("other legal splits of a user bar count are noted and the first passing one is kept", () => {
  const result = designColumn({
    ...EXAMPLE,
    provided: { longitudinal: { diameter: 16, count: 12 } },
  });
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
  assert.equal(result.steel.acrossB, 3);
  assert.equal(result.steel.sideExtras, 3);
  const note = result.notes.find((item) => item.id === "other-splits");
  assert.equal(note.clause, "9.5.2.2");
  assert.match(note.text, /4 bars on each face across b and 2 intermediate bars/);
  assert.match(note.text, /5 bars on each face across b and 1 intermediate bar/);
});

test("a user bar count is not failed on shear when another legal split passes", () => {
  // 12T16. 3+3 is the first split that passes 150 mm, clear distance, N and M.
  // At this shear its two link legs in the x plane need a spacing below 5 mm.
  // 4+2 has three legs on that plane, and the same shear check passes.
  const result = designColumn({
    b: 480, h: 520, cover: 80, linkDia: 6, hagg: 20,
    fcu: 60, fy: 500, fyv: 250, lo: 3000, n: 50,
    mx2: 30, mx1: 0, my2: 0, my1: 0, vx: 1260, vy: 0,
    xBraced: "braced", yBraced: "braced", xTop: 2, xBottom: 1, yTop: 2, yBottom: 1,
    provided: { longitudinal: { diameter: 16, count: 12 } },
  });
  assert.equal(result.steel.acrossB, 4);
  assert.equal(result.steel.sideExtras, 2);
  assert.match(result.steel.layout, /4 bars on each face across b, 2 intermediate bars/);
  assert.equal(result.checks.find((item) => item.id === "shear").pass, true);
  assert.equal(result.links.legsX, 3);
  const note = result.notes.find((item) => item.id === "other-splits");
  assert.match(note.text, /3 bars on each face across b and 3 intermediate bars/);
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((item) => !item.pass), null, 2));
});

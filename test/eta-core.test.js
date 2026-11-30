const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../eta-core.js");

function at(iso) {
  return new Date(iso);
}

function live(iso, extra) {
  return Object.assign({
    dest: "青衣(長亨邨)",
    eta: at(iso),
    etaSeq: 1,
    remark: "",
    source: "live"
  }, extra || {});
}

test("weekday, Saturday, Sunday and a public holiday pick the GTFS service", function () {
  assert.equal(core.serviceIdForYmd("2026-11-30"), "287");
  assert.equal(core.serviceIdForYmd("2026-11-28"), "288");
  assert.equal(core.serviceIdForYmd("2026-11-29"), "448");
  assert.equal(core.serviceIdForYmd("2026-10-01"), "448");
});

test("terminus departures are the published headway, not a midpoint of a range", function () {
  const deps = core.departuresForService("2", "287");
  const morning = [7 * 60 + 30, 7 * 60 + 36, 7 * 60 + 42, 7 * 60 + 48, 7 * 60 + 54, 8 * 60, 8 * 60 + 6, 8 * 60 + 12];
  for (const m of morning) assert.ok(deps.includes(m), "missing " + m);
  assert.ok(deps.includes(8 * 60 + 18), "08:18 is the first bus of the next published window");
  assert.equal(deps.filter(function (m) { return m === 8 * 60 + 18; }).length, 1);
  assert.ok(!deps.includes(8 * 60 + 14));
  assert.ok(!deps.includes(7 * 60 + 33), "no interpolated 07:33");
  const early = core.departuresForService("2", "287").filter(function (m) {
    return m >= 7 * 60 && m <= 7 * 60 + 30;
  });
  assert.deepEqual(early, [7 * 60, 7 * 60 + 7, 7 * 60 + 15, 7 * 60 + 22, 7 * 60 + 30]);
});

test("a holiday does not reuse the weekday 6-minute grid", function () {
  assert.equal(core.serviceIdForYmd("2026-10-01"), "448");
  const deps = core.departuresForService("2", "448");
  assert.ok(deps.includes(7 * 60 + 53));
  assert.ok(!deps.includes(7 * 60 + 54));
});

test("scheduled stop arrival is terminus departure plus the journey time, exactly", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const rows = core.scheduledArrivals({ direction: "2", now: now, journeySec: 948 });
  const hit = rows.find(function (row) {
    return row.departure.getTime() === at("2026-11-30T07:54:00+08:00").getTime();
  });
  assert.ok(hit);
  assert.equal(hit.eta.getTime(), at("2026-11-30T08:09:48+08:00").getTime());
  assert.equal(hit.eta.getTime() - hit.departure.getTime(), 948 * 1000);
});

test("7:49 home: one missed live bus, then leave times that are still ahead", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const parsed = core.parseLiveRows([
    { route: "42C", dir: "I", eta: "2026-11-30T07:51:00+08:00", eta_seq: 1, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "I", eta: "2026-11-30T07:55:00+08:00", eta_seq: 2, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "I", eta: "2026-11-30T08:01:00+08:00", eta_seq: 3, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "O", eta: "2026-11-30T08:30:00+08:00", eta_seq: 1, dest_tc: "藍田站", rmk_tc: "" }
  ], { dir: "I", now: now, destFallback: "青衣(長亨邨)" });
  assert.equal(parsed.length, 3);

  const scheduled = core.scheduledArrivals({ direction: "2", now: now, journeySec: 948 });
  const board = core.buildBoard({
    live: parsed,
    scheduled: scheduled,
    now: now,
    leaveAheadMin: 13
  });

  const late = board.filter(function (card) { return card.late; });
  assert.equal(late.length, 1);
  assert.equal(late[0].source, "live");
  assert.equal(late[0].eta.getTime(), at("2026-11-30T07:51:00+08:00").getTime());

  const catchable = board.filter(function (card) { return !card.late; });
  assert.equal(catchable.length, 3);
  assert.ok(catchable.every(function (card) { return card.source === "schedule"; }));
  assert.deepEqual(catchable.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T08:09:48+08:00").toISOString(),
    at("2026-11-30T08:15:48+08:00").toISOString(),
    at("2026-11-30T08:21:48+08:00").toISOString()
  ]);
  for (const card of catchable) {
    assert.ok(core.leaveAt(card.eta, 13).getTime() > now.getTime());
    assert.equal(card.eta.getTime() - card.departure.getTime(), 948 * 1000);
  }
  assert.ok(!board.some(function (card) {
    return card.eta.getTime() === at("2026-11-30T07:55:00+08:00").getTime();
  }));
  assert.ok(!board.some(function (card) {
    return card.eta.getTime() === at("2026-11-30T08:01:00+08:00").getTime();
  }));
});

test("when the live buses are still catchable, the timetable is not added", function () {
  const now = at("2026-11-30T07:30:00+08:00");
  const parsed = [
    live("2026-11-30T07:51:00+08:00", { etaSeq: 1 }),
    live("2026-11-30T07:55:00+08:00", { etaSeq: 2 }),
    live("2026-11-30T08:01:00+08:00", { etaSeq: 3 })
  ];
  const scheduled = core.scheduledArrivals({ direction: "2", now: now, journeySec: 948 });
  const board = core.buildBoard({ live: parsed, scheduled: scheduled, now: now, leaveAheadMin: 13 });
  assert.equal(board.length, 3);
  assert.ok(board.every(function (card) { return card.source === "live" && !card.late; }));
});

test("返工 uses the 5-minute rule and the same one-missed cap", function () {
  const now = at("2026-11-30T08:10:00+08:00");
  const parsed = [
    live("2026-11-30T08:11:00+08:00", { etaSeq: 1, dest: "藍田站" }),
    live("2026-11-30T08:13:00+08:00", { etaSeq: 2, dest: "藍田站" }),
    live("2026-11-30T08:15:00+08:00", { etaSeq: 3, dest: "藍田站" })
  ];
  const scheduled = core.scheduledArrivals({ direction: "1", now: now, journeySec: 1071 });
  const board = core.buildBoard({ live: parsed, scheduled: scheduled, now: now, leaveAheadMin: 5 });
  const late = board.filter(function (card) { return card.late; });
  assert.equal(late.length, 1);
  assert.equal(late[0].eta.getTime(), at("2026-11-30T08:11:00+08:00").getTime());
  const catchable = board.filter(function (card) { return !card.late; });
  assert.equal(catchable.length, 3);
  assert.ok(catchable.every(function (card) { return card.source === "schedule"; }));
  assert.equal(catchable[0].eta.getTime(), at("2026-11-30T08:23:51+08:00").getTime());
  assert.equal(catchable[0].departure.getTime(), at("2026-11-30T08:06:00+08:00").getTime());
  for (const card of catchable) {
    assert.ok(core.leaveAt(card.eta, 5).getTime() > now.getTime());
  }
});

test("a buses that already passed is dropped, and the wrong direction is ignored", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const parsed = core.parseLiveRows([
    { route: "42C", dir: "I", eta: "2026-11-30T07:40:00+08:00", eta_seq: 1, dest_tc: "青衣(長亨邨)" },
    { route: "40", dir: "I", eta: "2026-11-30T08:00:00+08:00", eta_seq: 1, dest_tc: "其他" },
    { route: "42C", dir: "I", eta: "not-a-date", eta_seq: 2 }
  ], { dir: "I", now: now });
  assert.equal(parsed.length, 0);
});

test("after-midnight terminus time stays on the next calendar date", function () {
  const dep = core.dateFromHKClock("2026-11-30", (24 * 60 + 20) * 60);
  assert.equal(dep.toISOString(), at("2026-12-01T00:20:00+08:00").toISOString());
});

test("the page still uses 13 minutes for 放工 and 5 minutes for 返工", function () {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /leaveAheadMin:\s*13/);
  assert.match(html, /leaveAheadMin:\s*5/);
  assert.doesNotMatch(html, /leaveAheadMin:\s*1[0-24-9]/);
  assert.doesNotMatch(html, /leaveAheadMin:\s*[0-46-9]\b/);
});

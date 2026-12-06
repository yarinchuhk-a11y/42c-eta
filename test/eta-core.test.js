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

test("7:49 home: every live bus that missed the leave time stays, and catchable timetable buses still follow", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const rideSec = 1771;
  const parsed = core.parseLiveRows([
    { route: "42C", dir: "I", eta: "2026-11-30T07:51:00+08:00", eta_seq: 1, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "I", eta: "2026-11-30T07:55:00+08:00", eta_seq: 2, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "I", eta: "2026-11-30T08:01:00+08:00", eta_seq: 3, dest_tc: "青衣(長亨邨)", rmk_tc: "" },
    { route: "42C", dir: "O", eta: "2026-11-30T08:30:00+08:00", eta_seq: 1, dest_tc: "藍田站", rmk_tc: "" }
  ], { dir: "I", now: now, destFallback: "青衣(長亨邨)", pastGraceMs: rideSec * 1000 });
  assert.equal(parsed.length, 3);

  const scheduled = core.scheduledArrivals({
    direction: "2",
    now: now,
    journeySec: 948,
    lookbackMs: 50 * 60 * 1000
  });
  const board = core.buildBoard({
    live: parsed,
    scheduled: scheduled,
    now: now,
    leaveAheadMin: 13,
    rideJourneySec: rideSec
  });

  const departed = board.filter(function (card) { return card.departed; });
  const late = board.filter(function (card) { return card.late; });
  const catchable = board.filter(function (card) { return !card.late && !card.departed; });

  assert.deepEqual(late.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T07:51:00+08:00").toISOString(),
    at("2026-11-30T07:55:00+08:00").toISOString(),
    at("2026-11-30T08:01:00+08:00").toISOString()
  ]);
  assert.ok(late.every(function (card) { return card.source === "live" && !card.departed; }));
  for (const card of late) {
    assert.ok(card.eta.getTime() > now.getTime());
    assert.ok(core.leaveAt(card.eta, 13).getTime() <= now.getTime());
  }

  assert.equal(catchable.length, core.CATCHABLE_LIMIT);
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

  assert.equal(departed.length, core.DEPARTED_LIMIT);
  assert.deepEqual(departed.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T07:30:48+08:00").toISOString(),
    at("2026-11-30T07:37:48+08:00").toISOString(),
    at("2026-11-30T07:45:48+08:00").toISOString()
  ]);
  for (const card of departed) {
    assert.equal(card.source, "schedule");
    assert.equal(card.late, false);
    assert.ok(card.eta.getTime() < now.getTime() - core.PAST_GRACE_MS);
    assert.ok(card.eta.getTime() >= now.getTime() - rideSec * 1000);
    assert.equal(card.eta.getTime() - card.departure.getTime(), 948 * 1000);
  }
  const capped = at("2026-11-30T07:22:48+08:00");
  assert.ok(capped.getTime() >= now.getTime() - rideSec * 1000);
  assert.ok(scheduled.some(function (row) { return row.eta.getTime() === capped.getTime(); }));
  assert.ok(!board.some(function (card) { return card.eta.getTime() === capped.getTime(); }));
  const tooOld = at("2026-11-30T07:15:48+08:00");
  assert.ok(tooOld.getTime() < now.getTime() - rideSec * 1000);
  assert.ok(scheduled.some(function (row) { return row.eta.getTime() === tooOld.getTime(); }));
  assert.ok(!board.some(function (card) { return card.eta.getTime() === tooOld.getTime(); }));

  assert.deepEqual(board.map(function (card) {
    return card.departed ? "departed" : card.late ? "late" : "catchable";
  }), [
    "departed", "departed", "departed",
    "late", "late", "late",
    "catchable", "catchable", "catchable"
  ]);
});

test("catchable live buses stay on the board when the timetable also has late and departed trips", function () {
  const now = at("2026-11-30T07:30:00+08:00");
  const parsed = [
    live("2026-11-30T07:51:00+08:00", { etaSeq: 1 }),
    live("2026-11-30T07:55:00+08:00", { etaSeq: 2 }),
    live("2026-11-30T08:01:00+08:00", { etaSeq: 3 })
  ];
  const scheduled = core.scheduledArrivals({
    direction: "2",
    now: now,
    journeySec: 948,
    lookbackMs: 1771 * 1000
  });
  const board = core.buildBoard({
    live: parsed,
    scheduled: scheduled,
    now: now,
    leaveAheadMin: 13,
    rideJourneySec: 1771
  });
  const catchable = board.filter(function (card) { return !card.late && !card.departed; });
  assert.equal(catchable.length, 3);
  assert.deepEqual(catchable.map(function (card) { return card.eta.toISOString(); }), parsed.map(function (card) {
    return card.eta.toISOString();
  }));
  assert.ok(catchable.every(function (card) { return card.source === "live"; }));
  for (const card of catchable) {
    assert.ok(core.leaveAt(card.eta, 13).getTime() > now.getTime());
  }
  const late = board.filter(function (card) { return card.late; });
  assert.deepEqual(late.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T07:30:48+08:00").toISOString(),
    at("2026-11-30T07:37:48+08:00").toISOString()
  ]);
  assert.ok(late.every(function (card) {
    return card.source === "schedule" && card.eta.getTime() > now.getTime()
      && core.leaveAt(card.eta, 13).getTime() <= now.getTime()
      && card.eta.getTime() - card.departure.getTime() === 948 * 1000;
  }));
});

test("返工 keeps every live bus past the 5-minute leave time, then the same catchable timetable", function () {
  const now = at("2026-11-30T08:10:00+08:00");
  const parsed = [
    live("2026-11-30T08:11:00+08:00", { etaSeq: 1, dest: "藍田站" }),
    live("2026-11-30T08:13:00+08:00", { etaSeq: 2, dest: "藍田站" }),
    live("2026-11-30T08:15:00+08:00", { etaSeq: 3, dest: "藍田站" })
  ];
  const scheduled = core.scheduledArrivals({
    direction: "1",
    now: now,
    journeySec: 1071,
    lookbackMs: 50 * 60 * 1000
  });
  const board = core.buildBoard({
    live: parsed,
    scheduled: scheduled,
    now: now,
    leaveAheadMin: 5,
    rideJourneySec: 1757
  });
  const late = board.filter(function (card) { return card.late; });
  assert.deepEqual(late.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T08:11:00+08:00").toISOString(),
    at("2026-11-30T08:13:00+08:00").toISOString(),
    at("2026-11-30T08:15:00+08:00").toISOString()
  ]);
  for (const card of late) {
    assert.equal(card.source, "live");
    assert.equal(card.departed, false);
    assert.ok(core.leaveAt(card.eta, 5).getTime() <= now.getTime());
    assert.ok(card.eta.getTime() > now.getTime());
  }
  const catchable = board.filter(function (card) { return !card.late && !card.departed; });
  assert.equal(catchable.length, core.CATCHABLE_LIMIT);
  assert.ok(catchable.every(function (card) { return card.source === "schedule"; }));
  assert.equal(catchable[0].eta.getTime(), at("2026-11-30T08:23:51+08:00").getTime());
  assert.equal(catchable[0].departure.getTime(), at("2026-11-30T08:06:00+08:00").getTime());
  assert.equal(catchable[0].eta.getTime() - catchable[0].departure.getTime(), 1071 * 1000);
  for (const card of catchable) {
    assert.ok(core.leaveAt(card.eta, 5).getTime() > now.getTime());
    assert.equal(card.eta.getTime() - card.departure.getTime(), 1071 * 1000);
  }
  const departed = board.filter(function (card) { return card.departed; });
  assert.equal(departed.length, core.DEPARTED_LIMIT);
  assert.ok(departed.every(function (card) {
    return card.eta.getTime() >= now.getTime() - 1757 * 1000
      && card.eta.getTime() - card.departure.getTime() === 1071 * 1000;
  }));
});

test("a bus that already passed is dropped by the default grace, and the wrong direction is ignored", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const parsed = core.parseLiveRows([
    { route: "42C", dir: "I", eta: "2026-11-30T07:40:00+08:00", eta_seq: 1, dest_tc: "青衣(長亨邨)" },
    { route: "40", dir: "I", eta: "2026-11-30T08:00:00+08:00", eta_seq: 1, dest_tc: "其他" },
    { route: "42C", dir: "I", eta: "not-a-date", eta_seq: 2 }
  ], { dir: "I", now: now });
  assert.equal(parsed.length, 0);
});

test("a live row inside the official ride stays parseable, and one outside it does not", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const rideSec = 1771;
  const parsed = core.parseLiveRows([
    { route: "42C", dir: "I", eta: "2026-11-30T07:20:00+08:00", eta_seq: 1, dest_tc: "青衣(長亨邨)" },
    { route: "42C", dir: "I", eta: "2026-11-30T07:10:00+08:00", eta_seq: 2, dest_tc: "青衣(長亨邨)" }
  ], { dir: "I", now: now, pastGraceMs: rideSec * 1000 });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].eta.getTime(), at("2026-11-30T07:20:00+08:00").getTime());
  assert.ok(parsed[0].eta.getTime() >= now.getTime() - rideSec * 1000);
  assert.ok(at("2026-11-30T07:10:00+08:00").getTime() < now.getTime() - rideSec * 1000);
});

test("timetable trips stay listed after the leave time until the boarding stop, and recently departed ones stay inside the ride", function () {
  const now = at("2026-11-30T07:49:00+08:00");
  const rideSec = 1771;
  const scheduled = core.scheduledArrivals({
    direction: "2",
    now: now,
    journeySec: 948,
    lookbackMs: 50 * 60 * 1000
  });
  const board = core.buildBoard({
    live: [],
    scheduled: scheduled,
    now: now,
    leaveAheadMin: 13,
    rideJourneySec: rideSec
  });
  const departed = board.filter(function (card) { return card.departed; });
  const late = board.filter(function (card) { return card.late; });
  const catchable = board.filter(function (card) { return !card.late && !card.departed; });
  assert.deepEqual(departed.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T07:30:48+08:00").toISOString(),
    at("2026-11-30T07:37:48+08:00").toISOString(),
    at("2026-11-30T07:45:48+08:00").toISOString()
  ]);
  assert.deepEqual(late.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T07:51:48+08:00").toISOString(),
    at("2026-11-30T07:57:48+08:00").toISOString()
  ]);
  assert.deepEqual(catchable.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T08:03:48+08:00").toISOString(),
    at("2026-11-30T08:09:48+08:00").toISOString(),
    at("2026-11-30T08:15:48+08:00").toISOString()
  ]);
  assert.equal(catchable.length, core.CATCHABLE_LIMIT);
  for (const card of board) {
    assert.equal(card.source, "schedule");
    assert.equal(card.eta.getTime() - card.departure.getTime(), 948 * 1000);
    assert.equal(core.leaveAt(card.eta, 13).getTime(), card.eta.getTime() - 13 * 60 * 1000);
  }
  for (const card of late) {
    assert.ok(card.eta.getTime() > now.getTime());
    assert.ok(core.leaveAt(card.eta, 13).getTime() <= now.getTime());
  }
  assert.ok(!board.some(function (card) {
    return card.eta.getTime() < now.getTime() - rideSec * 1000;
  }));
});

test("a boarded live trip stays selectable for the official ride, and no longer window is invented", function () {
  const now = at("2026-11-30T18:20:00+08:00");
  const boarded = live("2026-11-30T18:05:00+08:00");
  const tooOld = live("2026-11-30T17:40:00+08:00");
  const upcoming = live("2026-11-30T18:40:00+08:00");
  const board = core.buildBoard({
    live: [tooOld, boarded, upcoming],
    scheduled: [],
    now: now,
    leaveAheadMin: 13,
    rideJourneySec: 1771
  });
  assert.equal(board.length, 2);
  assert.equal(board[0].departed, true);
  assert.equal(board[0].late, false);
  assert.equal(board[0].source, "live");
  assert.equal(board[0].eta.getTime(), boarded.eta.getTime());
  assert.equal(board[1].departed, false);
  assert.equal(board[1].late, false);
  assert.equal(board[1].eta.getTime(), upcoming.eta.getTime());
  assert.ok(core.leaveAt(upcoming.eta, 13).getTime() > now.getTime());
  assert.ok(!board.some(function (card) { return card.eta.getTime() === tooOld.eta.getTime(); }));

  const noWindow = core.buildBoard({
    live: [boarded],
    scheduled: [],
    now: now,
    leaveAheadMin: 13
  });
  assert.equal(noWindow.length, 0);
});

test("already-departed trips are capped and do not consume the catchable limit", function () {
  const now = at("2026-11-30T18:40:00+08:00");
  const departed = ["2026-11-30T18:15:00+08:00", "2026-11-30T18:22:00+08:00", "2026-11-30T18:28:00+08:00", "2026-11-30T18:35:00+08:00"].map(function (iso) {
    return live(iso);
  });
  const approaching = live("2026-11-30T18:50:00+08:00");
  const upcoming = ["2026-11-30T18:58:00+08:00", "2026-11-30T19:06:00+08:00", "2026-11-30T19:14:00+08:00", "2026-11-30T19:22:00+08:00"].map(function (iso) {
    return live(iso);
  });
  const board = core.buildBoard({
    live: departed.concat([approaching], upcoming),
    scheduled: [],
    now: now,
    leaveAheadMin: 13,
    rideJourneySec: 1771
  });
  const gone = board.filter(function (card) { return card.departed; });
  const late = board.filter(function (card) { return card.late; });
  const catchable = board.filter(function (card) { return !card.late && !card.departed; });
  assert.equal(core.DEPARTED_LIMIT, 3);
  assert.deepEqual(gone.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T18:22:00+08:00").toISOString(),
    at("2026-11-30T18:28:00+08:00").toISOString(),
    at("2026-11-30T18:35:00+08:00").toISOString()
  ]);
  assert.equal(late.length, 1);
  assert.equal(late[0].eta.getTime(), approaching.eta.getTime());
  assert.ok(core.leaveAt(approaching.eta, 13).getTime() <= now.getTime());
  assert.deepEqual(catchable.map(function (card) { return card.eta.toISOString(); }), [
    at("2026-11-30T18:58:00+08:00").toISOString(),
    at("2026-11-30T19:06:00+08:00").toISOString(),
    at("2026-11-30T19:14:00+08:00").toISOString()
  ]);
  assert.equal(catchable.length, core.CATCHABLE_LIMIT);
  assert.ok(!board.some(function (card) {
    return card.eta.getTime() === at("2026-11-30T18:15:00+08:00").getTime()
      || card.eta.getTime() === at("2026-11-30T19:22:00+08:00").getTime();
  }));
});

test("leave-ahead stays 13 minutes for 放工 and 5 minutes for 返工", function () {
  assert.equal(
    core.leaveAt(at("2026-11-30T08:00:00+08:00"), 13).getTime(),
    at("2026-11-30T07:47:00+08:00").getTime()
  );
  assert.equal(
    core.leaveAt(at("2026-11-30T08:00:00+08:00"), 5).getTime(),
    at("2026-11-30T07:55:00+08:00").getTime()
  );
});

test("after-midnight terminus time stays on the next calendar date", function () {
  const dep = core.dateFromHKClock("2026-11-30", (24 * 60 + 20) * 60);
  assert.equal(dep.toISOString(), at("2026-12-01T00:20:00+08:00").toISOString());
});

test("the page still uses 13 minutes for 放工 and 5 minutes for 返工", function () {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
  assert.match(html, /leaveAheadMin:\s*13/);
  assert.match(html, /leaveAheadMin:\s*5/);
  assert.doesNotMatch(html, /leaveAheadMin:\s*1[0-24-9]/);
  assert.doesNotMatch(html, /leaveAheadMin:\s*[0-46-9]\b/);
  assert.match(html, /label:\s*"已開出"/);
  assert.match(html, /label:\s*"趕唔切"/);
  assert.match(html, /rideJourneySec:/);
  assert.doesNotMatch(html, /最多留一班/);
  assert.match(html, /最多留最近三班/);
  assert.match(html, /版 8/);
  assert.doesNotMatch(html, /版 7/);
  assert.doesNotMatch(html, /版 6/);
  assert.doesNotMatch(html, /版 5/);
  assert.match(sw, /eta42c-v8/);
  assert.doesNotMatch(sw, /eta42c-v7/);
  assert.doesNotMatch(sw, /eta42c-v6/);
  assert.doesNotMatch(sw, /eta42c-v5/);
  assert.match(html, /\.wrap \{ max-width: 430px; margin: 0 auto; \}/);
  assert.match(html, /\.detail-inner \{ max-width: 430px; margin: 0 auto; \}/);
  assert.match(html, /@media \(orientation: landscape\)/);
  assert.match(html, /max-width: 1200px/);
  assert.match(html, /new ResizeObserver/);
  const syncAt = html.indexOf("function syncDetail");
  const sync = html.slice(syncAt, syncAt + 1400);
  assert.match(sync, /unmatched = true/);
  assert.match(sync, /Do not clear snapshot\.etaMs/);
  assert.doesNotMatch(sync, /snapshot = null/);
  assert.match(html, /boardEtaMs:\s*detail\.snapshot\.etaMs/);
});

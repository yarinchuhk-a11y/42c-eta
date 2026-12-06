const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Onboard = require("../onboard.js");
const Walk = require("../walk.js");

const home = Onboard.ROUTES.home;
const work = Onboard.ROUTES.work;
const office = { lat: Walk.OFFICE.lat, lng: Walk.OFFICE.lng };

function fixAt(point, extra) {
  return Object.assign({
    lat: point.lat,
    lng: point.lng,
    accuracy: 12,
    speed: null,
    at: 1_000_000
  }, extra || {});
}

test("both journeys use the official KMB stop that is actually on that direction", function () {
  assert.equal(home.stops[0].id, Walk.STOPS.home.id);
  assert.equal(home.stops[0].id, "52A8DA8958AFCCA6");
  assert.equal(home.stops[0].lat, 22.339246);
  assert.equal(home.stops[0].lng, 114.202191);
  assert.equal(home.boardSeq, 11);
  assert.equal(home.alightSeq, 25);
  const alight = home.stops[home.stops.length - 1];
  assert.equal(alight.id, "36880B47F043D519");
  assert.equal(alight.seq, 25);
  assert.equal(alight.kmbName, "青衣轉車站 - 長安總站");
  assert.equal(alight.name, "青衣轉車站（長安總站）");
  assert.equal(alight.lat, 22.361381);
  assert.equal(alight.lng, 114.102837);
  assert.equal(home.alightName, "青衣轉車站（長安總站）");
  assert.equal(home.journeyFallbackSec, 1771);
  assert.match(home.etaUrl, /36880B47F043D519/);
  assert.equal(home.dir, "I");

  assert.equal(work.stops[0].id, Walk.STOPS.work.id);
  assert.equal(work.stops[0].id, "28725EBEC5C8EC40");
  assert.equal(work.boardSeq, 9);
  assert.equal(work.alightSeq, 23);
  const sze = work.stops[work.stops.length - 1];
  assert.equal(sze.id, "5D1E6432755E4F5F");
  assert.equal(sze.kmbName, "新蒲崗四美街");
  assert.equal(sze.lat, 22.338682);
  assert.equal(sze.lng, 114.200734);
  assert.equal(work.journeyFallbackSec, 1757);
  assert.match(work.etaUrl, /5D1E6432755E4F5F/);
  assert.equal(work.dir, "O");
  assert.ok(work.stops.every(function (s) { return s.id !== "52A8DA8958AFCCA6"; }));
  assert.ok(home.stops.every(function (s) { return s.id !== "28725EBEC5C8EC40"; }));
  assert.match(work.alightNote, /新蒲崗四美街/);
  assert.match(work.alightNote, /萬迪廣場/);
  assert.match(work.alightNote, /唔停鑽石山站（龍翔道）/);
});

test("新蒲崗四美街 is the outbound stop next to 萬迪廣場", function () {
  const sze = work.stops[work.stops.length - 1];
  const toOffice = Onboard.haversineMeters(office, sze);
  const toDiamond = Onboard.haversineMeters(office, home.stops[0]);
  assert.ok(toOffice > 100 && toOffice < 250, toOffice);
  assert.ok(toOffice < toDiamond);
});

test("a long gap between official stops is not treated as the roadway", function () {
  const beacon = home.stops.find(function (s) { return s.kmbName === "畢架山花園"; });
  const chung = home.stops.find(function (s) { return s.kmbName === "鐘山台"; });
  const mid = { lat: (beacon.lat + chung.lat) / 2, lng: (beacon.lng + chung.lng) / 2 };
  assert.ok(Onboard.haversineMeters(beacon, chung) > 2000);
  const place = Onboard.placeOnRoute(mid, home.stops);
  assert.equal(place.onRoute, false);
  const path = Onboard.remainingPath(mid, home.stops);
  assert.equal(path.placed, false);
  assert.equal(path.coords.length, home.stops.length);
});

test("remaining path starts at the official stop the fix is actually at", function () {
  const wong = home.stops.find(function (s) { return s.kmbName === "黃大仙轉車站-黃大仙廟"; });
  const path = Onboard.remainingPath(fixAt(wong), home.stops);
  assert.equal(path.placed, true);
  assert.equal(path.atStopIndex, 1);
  assert.equal(path.coords[0][0], wong.lat);
  assert.equal(path.coords[path.coords.length - 1][0], home.stops[home.stops.length - 1].lat);
  const whole = Onboard.remainingPath(null, home.stops);
  assert.equal(whole.placed, false);
  assert.equal(whole.coords.length, home.stops.length);
});

test("boarding is automatic only at the stop around departure, or when moving on the route after that", function () {
  const eta = Date.parse("2026-11-30T18:05:00+08:00");
  const board = home.stops[0];
  const atStop = Onboard.detectBoarding({
    fix: fixAt(board, { at: eta }),
    nowMs: eta - 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(atStop.auto, true);
  assert.equal(atStop.reason, "at-stop");

  const early = Onboard.detectBoarding({
    fix: fixAt(board, { at: eta - 20 * 60 * 1000 }),
    nowMs: eta - 20 * 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(early.auto, false);
  assert.equal(early.state, "walking");

  const fuzzy = Onboard.detectBoarding({
    fix: fixAt(board, { accuracy: 60, at: eta }),
    nowMs: eta,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(fuzzy.auto, false);
  assert.equal(fuzzy.state, "uncertain");

  const coarse = Onboard.detectBoarding({
    fix: fixAt(board, { accuracy: 120, at: eta }),
    nowMs: eta,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(coarse.auto, false);
  assert.equal(coarse.reason, "accuracy");

  assert.equal(Onboard.detectBoarding({
    fix: null,
    nowMs: eta,
    etaMs: eta,
    stops: home.stops
  }).reason, "noloc");

  const wing = home.stops.find(function (s) { return s.kmbName === "永光書院"; });
  const moss = home.stops.find(function (s) { return s.kmbName === "摩士公園泳池"; });
  const moving = Onboard.detectBoarding({
    fix: fixAt(wing, { at: eta + 2 * 60 * 1000 }),
    prev: fixAt(moss, { at: eta + 2 * 60 * 1000 - 10000 }),
    nowMs: eta + 2 * 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(moving.auto, true);
  assert.equal(moving.reason, "along-route");

  const walking = Onboard.detectBoarding({
    fix: fixAt(wing, { at: eta + 2 * 60 * 1000, speed: 1.2 }),
    prev: fixAt(moss, { at: eta + 2 * 60 * 1000 - 80000 }),
    nowMs: eta + 2 * 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(walking.auto, false);
  assert.equal(walking.state, "uncertain");

  const oneFix = Onboard.detectBoarding({
    fix: fixAt(wing, { at: eta + 2 * 60 * 1000, speed: 12 }),
    nowMs: eta + 2 * 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(oneFix.auto, false);

  const atOffice = Onboard.detectBoarding({
    fix: fixAt(office, { at: eta }),
    nowMs: eta - 10 * 60 * 1000,
    etaMs: eta,
    stops: home.stops
  });
  assert.equal(atOffice.auto, false);
  assert.equal(atOffice.state, "walking");
});

test("a live destination ETA is kept only when it belongs to this trip", function () {
  const board = Date.parse("2026-11-30T18:00:00+08:00");
  const journey = 1771;
  const expected = board + journey * 1000;
  const matched = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: journey,
    rows: [{ etaMs: expected + 20 * 1000 }, { etaMs: expected + 12 * 60 * 1000 }],
    nowMs: board,
    trackedEtaMs: null,
    inProgress: false
  });
  assert.equal(matched.kind, "live");
  assert.equal(matched.etaMs, expected + 20 * 1000);

  const ambiguous = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: journey,
    rows: [{ etaMs: expected - 2 * 60 * 1000 }, { etaMs: expected + 2 * 60 * 1000 }],
    nowMs: board,
    inProgress: false
  });
  assert.equal(ambiguous.kind, "announced");
  assert.equal(ambiguous.etaMs, expected);

  const riding = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: journey,
    rows: [{ etaMs: expected - 2 * 60 * 1000 }, { etaMs: expected + 2 * 60 * 1000 }],
    nowMs: board + 5 * 60 * 1000,
    inProgress: true
  });
  assert.equal(riding.kind, "unknown");
  assert.equal(riding.etaMs, null);

  const previousBus = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: journey,
    rows: [{ etaMs: expected - 7 * 60 * 1000 }],
    nowMs: board + 5 * 60 * 1000,
    inProgress: true
  });
  assert.equal(previousBus.kind, "unknown");

  const followed = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: journey,
    rows: [{ etaMs: expected + 14 * 60 * 1000 }, { etaMs: expected + 2 * 60 * 1000 }],
    nowMs: board + 10 * 60 * 1000,
    trackedEtaMs: expected,
    inProgress: true
  });
  assert.equal(followed.kind, "live");
  assert.equal(followed.etaMs, expected + 2 * 60 * 1000);
});

test("an in-progress trip without a live ETA does not grow a clock time", function () {
  const board = Date.parse("2026-11-30T18:00:00+08:00");
  const resolved = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: 1771,
    rows: [],
    nowMs: board + 10 * 60 * 1000,
    inProgress: true
  });
  assert.equal(resolved.kind, "unknown");
  const text = Onboard.describeAlight(resolved, {
    stopName: "青衣轉車站（長安總站）",
    journeyLive: true,
    nowMs: board + 10 * 60 * 1000
  });
  assert.equal(text.showClock, false);
  assert.equal(text.headline, "未有預計落車鐘點");
  assert.match(text.sentence, /唔會自己估一個鐘點/);
  assert.match(text.sentence, /29 分 31 秒/);
  assert.doesNotMatch(text.sentence, /\d{2}:\d{2}/);

  const before = Onboard.resolveAlight({
    boardEtaMs: board,
    journeySec: 1771,
    rows: [],
    nowMs: board - 2 * 60 * 1000,
    inProgress: false
  });
  assert.equal(before.kind, "announced");
  const announced = Onboard.describeAlight(before, {
    stopName: "青衣轉車站（長安總站）",
    journeyLive: false,
    nowMs: board - 2 * 60 * 1000
  });
  assert.equal(announced.showClock, true);
  assert.match(announced.sentence, /唔係實時剩餘時間/);
  assert.match(announced.sentence, /已儲存嘅九巴數字/);

  const live = Onboard.describeAlight({
    kind: "live",
    etaMs: board + 30 * 60 * 1000,
    journeySec: 1771
  }, {
    stopName: "新蒲崗四美街",
    journeyLive: true,
    nowMs: board
  });
  assert.match(live.sentence, /實時到站/);
  assert.equal(live.badge, "實時");
});

test("stopProgressInfo counts official stops still ahead and does not invent a clock time", function () {
  const none = Onboard.stopProgressInfo(null, home.stops);
  assert.equal(none.placed, false);
  assert.equal(none.remainingStops, null);
  assert.equal(none.text, "");

  const offRoute = Onboard.stopProgressInfo(fixAt(office), home.stops);
  assert.equal(offRoute.placed, false);
  assert.equal(offRoute.atAlight, false);

  const wong = home.stops.find(function (s) { return s.kmbName === "黃大仙轉車站-黃大仙廟"; });
  const riding = Onboard.stopProgressInfo(fixAt(wong), home.stops);
  assert.equal(riding.placed, true);
  assert.equal(riding.atAlight, false);
  assert.equal(riding.remainingStops, 13);
  assert.equal(riding.nextStop, "摩士公園泳池");
  assert.equal(riding.text, "仲有 13 個站 · 下一站：摩士公園泳池");
  assert.doesNotMatch(riding.text, /\d{1,2}:\d{2}/);

  const penultimate = home.stops[home.stops.length - 2];
  const lastLeg = Onboard.stopProgressInfo(fixAt(penultimate), home.stops);
  assert.equal(lastLeg.remainingStops, 1);
  assert.equal(lastLeg.text, "下一站落車：青衣轉車站（長安總站）");

  const arrived = Onboard.stopProgressInfo(fixAt(home.stops[home.stops.length - 1]), home.stops);
  assert.equal(arrived.placed, true);
  assert.equal(arrived.atAlight, true);
  assert.equal(arrived.remainingStops, 0);
  assert.equal(arrived.text, "已經到咗落車站附近");

  const workPen = work.stops[work.stops.length - 2];
  const workLast = Onboard.stopProgressInfo(fixAt(workPen), work.stops);
  assert.equal(workLast.text, "下一站落車：新蒲崗四美街");
  assert.equal(workLast.nextStop, "新蒲崗四美街");
});

test("the page keeps the leave rules, asks for the bus button without a new location prompt, and is 版 8", function () {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const walk = fs.readFileSync(path.join(__dirname, "..", "walk.js"), "utf8");
  const onboard = fs.readFileSync(path.join(__dirname, "..", "onboard.js"), "utf8");
  assert.match(html, /leaveAheadMin:\s*13/);
  assert.match(html, /leaveAheadMin:\s*5/);
  assert.match(html, /版 8/);
  assert.doesNotMatch(html, /版 7/);
  assert.doesNotMatch(html, /版 6/);
  assert.doesNotMatch(html, /版 5/);
  assert.doesNotMatch(html, /版 3/);
  assert.match(html, /src="onboard\.js"/);
  assert.match(html, /id="boardBtn"/);
  assert.match(html, /已上車/);
  assert.match(html, /預計落車時間/);
  const clickAt = html.indexOf("boardBtn.addEventListener");
  assert.ok(clickAt > 0);
  const click = html.slice(clickAt, clickAt + 700);
  assert.match(click, /未上車/);
  assert.doesNotMatch(click, /geolocation|startGeo|getCurrentPosition|watchPosition/);
  for (const file of [html, walk, onboard]) {
    const names = file.match(/萬.廣場/g) || [];
    assert.ok(names.length > 0);
    for (const name of names) {
      assert.equal(name, "萬迪廣場");
      assert.equal(name.codePointAt(1), 0x8FEA);
    }
  }
});

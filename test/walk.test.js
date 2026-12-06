const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Walk = require("../walk.js");

const office = { lat: Walk.OFFICE.lat, lng: Walk.OFFICE.lng };
const diamond = { lat: Walk.STOPS.home.lat, lng: Walk.STOPS.home.lng };
const cheungOn = { lat: Walk.STOPS.work.lat, lng: Walk.STOPS.work.lng };

function northOf(point, meters) {
  return { lat: point.lat + meters / 111320, lng: point.lng };
}

test("official KMB stop coordinates are the ones fetched from the stop API", function () {
  assert.equal(Walk.STOPS.home.id, "52A8DA8958AFCCA6");
  assert.equal(Walk.STOPS.home.lat, 22.339246);
  assert.equal(Walk.STOPS.home.lng, 114.202191);
  assert.equal(Walk.STOPS.work.id, "28725EBEC5C8EC40");
  assert.equal(Walk.STOPS.work.lat, 22.361453);
  assert.equal(Walk.STOPS.work.lng, 114.103121);
});

test("the office address point is a short walk from Diamond Hill and far from Cheung On", function () {
  const toStop = Walk.haversineMeters(office, diamond);
  assert.ok(toStop > 250 && toStop < 450, "office to 鑽石山 was " + toStop);
  const across = Walk.haversineMeters(office, cheungOn);
  assert.ok(across > 8000, "office to 長安 was " + across);
  assert.equal(Walk.OFFICE.lat, 22.33821);
  assert.equal(Walk.OFFICE.lng, 114.19917);
  assert.equal(Walk.OFFICE.liftMinLow, 3);
  assert.equal(Walk.OFFICE.liftMinHigh, 5);
});

test("office detection stays inside the building radius and does not fire at either stop", function () {
  assert.equal(Walk.officeHint(office.lat, office.lng, 12).atOffice, true);
  assert.equal(Walk.officeHint(office.lat, office.lng, 12).uncertain, false);
  assert.equal(Walk.officeHint(office.lat, office.lng, 90).uncertain, true);
  const near = northOf(office, 50);
  assert.equal(Walk.officeHint(near.lat, near.lng, 15).atOffice, true);
  const outside = northOf(office, 100);
  assert.equal(Walk.officeHint(outside.lat, outside.lng, 15).atOffice, false);
  assert.equal(Walk.officeHint(diamond.lat, diamond.lng, 8).atOffice, false);
  assert.equal(Walk.officeHint(cheungOn.lat, cheungOn.lng, 8).atOffice, false);
});

test("a driving-speed route is not accepted as a walk", function () {
  const driving = Walk.parseOsrm({
    code: "Ok",
    routes: [{
      duration: 94.8,
      distance: 858.7,
      geometry: { type: "LineString", coordinates: [[114.199, 22.338], [114.202, 22.339]] }
    }]
  });
  assert.equal(driving, null);
});

test("the FOSSGIS foot route from the office to Diamond Hill is a walk of about seven minutes", function () {
  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/osrm-office-to-diamond-hill.json"), "utf8"));
  const route = Walk.parseOsrm(payload);
  assert.ok(route);
  assert.ok(route.durationSec > 360 && route.durationSec < 600, route.durationSec);
  assert.ok(route.distanceM > 400 && route.distanceM < 800, route.distanceM);
  assert.ok(route.coords.length > 10);
  const start = { lat: route.coords[0][0], lng: route.coords[0][1] };
  const end = { lat: route.coords[route.coords.length - 1][0], lng: route.coords[route.coords.length - 1][1] };
  assert.ok(Walk.haversineMeters(start, office) < 40);
  assert.ok(Walk.haversineMeters(end, diamond) < 40);
  assert.ok(route.distanceM / route.durationSec < Walk.MAX_WALK_MPS);
});

test("the Valhalla pedestrian fallback decodes to the same trip", function () {
  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/valhalla-office-to-diamond-hill.json"), "utf8"));
  const route = Walk.parseValhalla(payload);
  assert.ok(route);
  assert.ok(route.durationSec > 360 && route.durationSec < 600, route.durationSec);
  assert.ok(route.distanceM > 400 && route.distanceM < 800, route.distanceM);
  const start = { lat: route.coords[0][0], lng: route.coords[0][1] };
  const end = { lat: route.coords[route.coords.length - 1][0], lng: route.coords[route.coords.length - 1][1] };
  assert.ok(Walk.haversineMeters(start, office) < 80);
  assert.ok(Walk.haversineMeters(end, diamond) < 80);
});

test("polyline precision 5 still decodes the standard sample", function () {
  const coords = Walk.decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5);
  assert.equal(coords.length, 3);
  assert.ok(Math.abs(coords[0][0] - 38.5) < 0.001);
  assert.ok(Math.abs(coords[0][1] + 120.2) < 0.001);
  assert.ok(Math.abs(coords[2][0] - 43.252) < 0.001);
});

test("enough time, a one-minute margin, and a late bus stay distinct", function () {
  const now = Date.parse("2026-11-30T18:00:00+08:00");
  const walk = 7 * 60 + 4;
  const ok = Walk.verdict(now, now + 20 * 60 * 1000, walk);
  assert.equal(ok.kind, "ok");
  assert.equal(ok.bufferSec, 20 * 60 - walk);
  const okText = Walk.describeVerdict(ok);
  assert.equal(okText.headline, "趕得切");
  assert.equal(okText.walkText, "7 分 04 秒");
  assert.equal(okText.busText, "20 分鐘");
  assert.match(okText.sentence, /行路要 7 分 04 秒，巴士 20 分鐘後到，仲剩 12 分 56 秒/);

  const tight = Walk.verdict(now, now + (walk + 40) * 1000, walk);
  assert.equal(tight.kind, "tight");
  assert.equal(Walk.describeVerdict(tight).headline, "而家要行");
  assert.match(Walk.describeVerdict(tight).sentence, /趕得切，不過緩衝少過 1 分鐘/);
  assert.doesNotMatch(Walk.describeVerdict(tight).sentence, /趕唔切/);

  const late = Walk.verdict(now, now + 3 * 60 * 1000, walk);
  assert.equal(late.kind, "late");
  assert.equal(late.bufferSec, 180 - walk);
  const lateText = Walk.describeVerdict(late);
  assert.equal(lateText.headline, "趕唔切");
  assert.match(lateText.sentence, /趕唔切，差 4 分 04 秒/);
});

test("lift time is mentioned beside the walk and is not folded into it", function () {
  const now = Date.parse("2026-11-30T18:00:00+08:00");
  const walk = 429;
  const enough = Walk.verdict(now, now + 20 * 60 * 1000, walk);
  const hint = Walk.officeHint(office.lat, office.lng, 20);
  const lift = Walk.describeLift(hint, enough);
  assert.ok(lift);
  assert.match(lift.text, /未計入上面嘅行路時間/);
  assert.match(lift.text, /3 至 5 分鐘/);
  assert.equal(lift.lines.length, 2);
  assert.match(lift.lines[0], /加 3 分鐘升降機：仲剩/);
  assert.match(lift.lines[1], /加 5 分鐘升降機：仲剩/);
  assert.equal(enough.walkSeconds, walk);

  const tightWalk = Walk.verdict(now, now + 8 * 60 * 1000, walk);
  assert.equal(tightWalk.kind, "tight");
  const withLift = Walk.describeLift(hint, tightWalk);
  assert.match(withLift.lines[0], /加 3 分鐘升降機：趕唔切/);
  assert.equal(tightWalk.walkSeconds, walk);
  assert.equal(Walk.describeLift(Walk.officeHint(diamond.lat, diamond.lng, 10), enough), null);
});

test("a live ETA update within two and a half minutes stays on the same bus", function () {
  const snapshot = { source: "live", etaMs: 1_000_000 };
  const cards = [
    { source: "live", etaMs: 1_000_000 + 60_000 },
    { source: "live", etaMs: 1_000_000 + 400_000 }
  ];
  assert.equal(Walk.matchBus(snapshot, cards), 0);
  assert.equal(Walk.matchBus({ source: "live", etaMs: 1_000_000 }, [
    { source: "live", etaMs: 1_000_000 + 160_000 }
  ]), -1);
  assert.equal(Walk.matchBus(
    { source: "schedule", departureMs: 50 },
    [{ source: "schedule", departureMs: 50, etaMs: 99 }, { source: "live", etaMs: 50 }]
  ), 0);
});

test("a schedule trip stays on the closest unique live ETA within four minutes", function () {
  assert.equal(Walk.SCHEDULE_MATCH_MS, 4 * 60 * 1000);
  const dep = 1_000_000;
  const eta = dep + 20 * 60 * 1000;
  const snapshot = { source: "schedule", departureMs: dep, etaMs: eta };
  assert.equal(Walk.matchBus(snapshot, [
    { source: "live", etaMs: dep }
  ]), -1);
  assert.equal(Walk.matchBus(snapshot, [
    { source: "live", etaMs: eta + 2 * 60 * 1000 }
  ]), 0);
  assert.equal(Walk.matchBus(snapshot, [
    { source: "live", etaMs: eta + 90 * 1000 },
    { source: "live", etaMs: eta + 30 * 1000 }
  ]), 1);
  assert.equal(Walk.matchBus(snapshot, [
    { source: "live", etaMs: eta + 60 * 1000 },
    { source: "live", etaMs: eta - 60 * 1000 }
  ]), -1);
  assert.equal(Walk.matchBus(snapshot, [
    { source: "live", etaMs: eta + 5 * 60 * 1000 }
  ]), -1);
  assert.equal(Walk.matchBus(snapshot, [
    { source: "schedule", departureMs: dep, etaMs: eta },
    { source: "live", etaMs: eta }
  ]), 0);
});

test("parseHkPed keeps an official Lands Department pedestrian route", function () {
  const payload = {
    messages: [],
    routes: {
      geometryType: "esriGeometryPolyline",
      spatialReference: { wkid: 4326, latestWkid: 4326 },
      features: [{
        attributes: {
          Name: "Location 1 - Location 2",
          Total_Time: 7.25,
          Total_Length: 520.5
        },
        geometry: {
          paths: [
            [
              [114.19917, 22.33821, 7.0, 0],
              [114.2005, 22.3388],
              [114.2012, 22.3391, 8.5]
            ],
            [
              [114.2012, 22.3391],
              [114.202191, 22.339246, 10.7, 520.5]
            ]
          ]
        }
      }]
    }
  };
  const route = Walk.parseHkPed(payload);
  assert.ok(route);
  assert.equal(route.provider, "hkped");
  assert.equal(route.durationSec, 7.25 * 60);
  assert.equal(route.distanceM, 520.5);
  assert.equal(route.coords.length, 5);
  assert.deepEqual(route.coords[0], [22.33821, 114.19917]);
  assert.deepEqual(route.coords[2], [22.3391, 114.2012]);
  assert.deepEqual(route.coords[4], [22.339246, 114.202191]);
  assert.ok(route.distanceM / route.durationSec < Walk.MAX_WALK_MPS);
});

test("parseHkPed multiplies official minutes by 60 and does not round the clock", function () {
  const minutes = 9.868941719622764;
  const route = Walk.parseHkPed({
    routes: {
      features: [{
        attributes: { Total_Time: minutes, Total_Length: 592.136503177366 },
        geometry: { paths: [[[114.199055058, 22.338030845], [114.202213116, 22.339283782]]] }
      }]
    }
  });
  assert.ok(route);
  assert.equal(route.durationSec, minutes * 60);
  assert.notEqual(route.durationSec, Math.round(minutes) * 60);
  assert.notEqual(route.durationSec, Math.round(minutes * 60));
});

test("parseHkPed rejects error payloads and routes acceptWalk would refuse", function () {
  assert.equal(Walk.parseHkPed(null), null);
  assert.equal(Walk.parseHkPed({
    error: {
      code: 400,
      extendedCode: -2147024809,
      message: "Invalid or missing input parameters.",
      details: ["Invalid input coordinates [bad]."]
    }
  }), null);
  assert.equal(Walk.parseHkPed({ routes: { features: [] } }), null);
  assert.equal(Walk.parseHkPed({
    routes: { features: [{ geometry: { paths: [] } }] }
  }), null);
  assert.equal(Walk.parseHkPed({
    routes: {
      features: [{
        attributes: { Total_Time: "nope", Total_Length: 400 },
        geometry: { paths: [[[114.2, 22.34]]] }
      }]
    }
  }), null);
  assert.equal(Walk.parseHkPed({
    routes: {
      features: [{
        attributes: { Total_Time: 1, Total_Length: 5000 },
        geometry: { paths: [[[114.19917, 22.33821], [114.202191, 22.339246]]] }
      }]
    }
  }), null);
});

test("the page still leaves the 13- and 5-minute rules alone and asks for GPS only from a bus", function () {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const walk = fs.readFileSync(path.join(__dirname, "..", "walk.js"), "utf8");
  assert.match(html, /leaveAheadMin:\s*13/);
  assert.match(html, /leaveAheadMin:\s*5/);
  assert.match(html, /const APP_VERSION = 8/);
  assert.match(html, /版 8/);
  assert.doesNotMatch(html, /版 7/);
  assert.doesNotMatch(html, /版 6/);
  assert.doesNotMatch(html, /版 5/);
  assert.doesNotMatch(html, /版 3/);
  assert.doesNotMatch(html, /版 2/);
  assert.match(html, /地政總署步行路線/);
  assert.match(html, /步行路線優先採用香港地政總署 3D 行人網絡（後備用 OpenStreetMap），計行路時唔會儲存你嘅位置。/);
  const hkAt = html.indexOf("Walk.ROUTERS.hkPed");
  const osrmAt = html.indexOf("Walk.ROUTERS.osrmFoot");
  const valAt = html.indexOf("Walk.ROUTERS.valhalla");
  assert.ok(hkAt > 0 && hkAt < osrmAt && osrmAt < valAt);
  assert.match(html, /HK_PED_TIMEOUT_MS = 7 \* 1000/);
  assert.match(html, /loadRoute\(hkPed, Walk\.parseHkPed, HK_PED_TIMEOUT_MS\)/);
  assert.match(walk, /mapapi\.hkmapservice\.gov\.hk\/PedRoute\/NAServer\/route\/solve/);
  assert.match(html, /watchPosition/);
  assert.match(html, /startGeo\(\)/);
  assert.doesNotMatch(html, /loadEta\(false\);\s*\n\s*startGeo/);
  assert.doesNotMatch(walk, /leaveAhead/);
  assert.match(html, /52A8DA8958AFCCA6/);
  assert.match(html, /28725EBEC5C8EC40/);
});

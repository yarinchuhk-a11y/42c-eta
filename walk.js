/* Walking comparison for one chosen 42C arrival.

   Stop coordinates are the KMB stop API (fetched 2026-11-30):
     https://data.etabus.gov.hk/v1/transport/kmb/stop/52A8DA8958AFCCA6
       lat 22.339246  long 114.202191  鑽石山站
     https://data.etabus.gov.hk/v1/transport/kmb/stop/28725EBEC5C8EC40
       lat 22.361453  long 114.103121  青衣轉車站 - 長安總站

   The office point is only used to notice that the GPS fix is still at
   萬迪廣場 and to mention lift time separately. It is the
   Lands Department ALS address point for 大有街 3 號:
     GeoAddress 3856522127T20160405
     latitude 22.33821  longitude 114.19917
   Lift minutes are never added into the walking duration.

   Walking time prefers the Lands Department 3D Pedestrian Network
   (PedRoute solve). Total_Time on that service is minutes and is
   multiplied by 60; the official number is kept as returned.
   OpenStreetMap foot routers are used only when that route fails.
   A driving-speed result is rejected so it cannot be shown as a walk.
   This file does not know the 13-minute or 5-minute leave-ahead rules.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ETA42CWalk = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var STOPS = {
    home: {
      id: "52A8DA8958AFCCA6",
      name: "鑽石山站（龍翔道）",
      lat: 22.339246,
      lng: 114.202191
    },
    work: {
      id: "28725EBEC5C8EC40",
      name: "青衣轉車站（長安總站）",
      lat: 22.361453,
      lng: 114.103121
    }
  };

  var OFFICE = {
    name: "萬迪廣場",
    address: "大有街 3 號",
    lat: 22.33821,
    lng: 114.19917,
    radiusM: 80,
    liftMinLow: 3,
    liftMinHigh: 5
  };

  // Lands Department 3D Pedestrian Network is preferred. Its Time
  // attribute is esriNAUMinutes and its Length attribute is metres.
  // FOSSGIS hosts a real foot profile used only as a fallback.
  // router.project-osrm.org's "foot" service returns driving speeds,
  // so it is not listed here.
  var ROUTERS = {
    hkPed: "https://mapapi.hkmapservice.gov.hk/PedRoute/NAServer/route/solve",
    osrmFoot: "https://routing.openstreetmap.de/routed-foot/route/v1/foot/",
    valhalla: "https://valhalla1.openstreetmap.de/route"
  };

  var MAX_WALK_MPS = 3.4;
  var MAX_WALK_METERS = 40000;
  var MAX_WALK_SECONDS = 4 * 60 * 60;
  var LIVE_MATCH_MS = 150 * 1000;
  // A timetable row and the live ETA that replaces it are the same trip
  // when the stop arrival stays inside four minutes. This does not invent
  // a clock time; it only keeps the detail page on that official row.
  var SCHEDULE_MATCH_MS = 240 * 1000;

  function haversineMeters(a, b) {
    var R = 6371000;
    var lat1 = a.lat * Math.PI / 180;
    var lat2 = b.lat * Math.PI / 180;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function formatDuration(totalSeconds) {
    var negative = totalSeconds < 0;
    var sec = Math.round(Math.abs(Number(totalSeconds)));
    if (!Number.isFinite(sec)) sec = 0;
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    var text;
    if (m <= 0) text = s + " 秒";
    else if (s === 0) text = m + " 分鐘";
    else text = m + " 分 " + (s < 10 ? "0" : "") + s + " 秒";
    return negative ? "-" + text : text;
  }

  function acceptWalk(durationSec, distanceM, coords) {
    if (!Number.isFinite(durationSec) || !Number.isFinite(distanceM)) return null;
    if (durationSec < 0 || distanceM < 0) return null;
    if (durationSec > MAX_WALK_SECONDS || distanceM > MAX_WALK_METERS) return null;
    if (durationSec >= 1 && distanceM >= 1 && distanceM / durationSec > MAX_WALK_MPS) return null;
    var clean = [];
    if (Array.isArray(coords)) {
      for (var i = 0; i < coords.length; i++) {
        var c = coords[i];
        if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
        clean.push([c[0], c[1]]);
      }
    }
    return { durationSec: durationSec, distanceM: distanceM, coords: clean };
  }

  function parseOsrm(payload) {
    if (!payload || payload.code !== "Ok" || !Array.isArray(payload.routes) || !payload.routes[0]) return null;
    var route = payload.routes[0];
    var coords = [];
    var geometry = route.geometry;
    if (geometry && geometry.type === "LineString" && Array.isArray(geometry.coordinates)) {
      for (var i = 0; i < geometry.coordinates.length; i++) {
        var pair = geometry.coordinates[i];
        if (!pair || pair.length < 2) continue;
        coords.push([Number(pair[1]), Number(pair[0])]);
      }
    }
    return acceptWalk(Number(route.duration), Number(route.distance), coords);
  }

  function decodePolyline(str, precision) {
    var index = 0;
    var lat = 0;
    var lng = 0;
    var coordinates = [];
    var factor = Math.pow(10, precision == null ? 5 : precision);
    var text = String(str || "");
    while (index < text.length) {
      var b;
      var shift = 0;
      var result = 0;
      do {
        b = text.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      var dlat = (result & 1) ? ~(result >> 1) : (result >> 1);
      lat += dlat;
      shift = 0;
      result = 0;
      do {
        b = text.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      var dlng = (result & 1) ? ~(result >> 1) : (result >> 1);
      lng += dlng;
      coordinates.push([lat / factor, lng / factor]);
    }
    return coordinates;
  }

  function parseValhalla(payload) {
    var trip = payload && payload.trip;
    var summary = trip && trip.summary;
    if (!summary) return null;
    var legs = Array.isArray(trip.legs) ? trip.legs : [];
    var coords = [];
    if (legs[0] && typeof legs[0].shape === "string") coords = decodePolyline(legs[0].shape, 6);
    var meters = Number(summary.length) * 1000;
    return acceptWalk(Number(summary.time), meters, coords);
  }

  // routes.features[0].attributes.Total_Time is official minutes.
  // Multiply by 60 and do not round it into a clock time.
  // geometry.paths are [lng, lat, ...]; extra Z/M ordinates are ignored.
  function parseHkPed(payload) {
    if (!payload || payload.error) return null;
    var features = payload.routes && payload.routes.features;
    if (!Array.isArray(features) || !features[0]) return null;
    var feature = features[0];
    var attrs = feature.attributes;
    if (!attrs) return null;
    var coords = [];
    var paths = feature.geometry && feature.geometry.paths;
    if (Array.isArray(paths)) {
      for (var p = 0; p < paths.length; p++) {
        var path = paths[p];
        if (!Array.isArray(path)) continue;
        for (var i = 0; i < path.length; i++) {
          var pair = path[i];
          if (!pair || pair.length < 2) continue;
          coords.push([Number(pair[1]), Number(pair[0])]);
        }
      }
    }
    var accepted = acceptWalk(Number(attrs.Total_Time) * 60, Number(attrs.Total_Length), coords);
    if (!accepted) return null;
    accepted.provider = "hkped";
    return accepted;
  }

  function verdict(nowMs, etaMs, walkSeconds) {
    var remainSec = Math.round((etaMs - nowMs) / 1000);
    var hasWalk = walkSeconds != null && Number.isFinite(Number(walkSeconds));
    var walk = hasWalk ? Math.max(0, Math.round(Number(walkSeconds))) : null;
    var buffer = walk == null ? null : remainSec - walk;
    var kind;
    if (!hasWalk) kind = "nowalk";
    else if (walk <= 45 && remainSec <= 45) kind = "here";
    else if (remainSec <= 0 || buffer < 0) kind = "late";
    else if (buffer < 60) kind = "tight";
    else kind = "ok";
    return { kind: kind, remainSec: remainSec, walkSeconds: walk, bufferSec: buffer };
  }

  function describeVerdict(v) {
    var busText = v.remainSec <= 0 ? "已到" : formatDuration(v.remainSec);
    if (v.kind === "nowalk" || v.walkSeconds == null) {
      return {
        tone: "muted",
        headline: "未有行路時間",
        walkText: "—",
        busText: busText,
        bufferText: "—",
        sentence: v.remainSec <= 0
          ? "巴士已經到或者過咗。未有行路時間，未能比較。"
          : "巴士 " + busText + "後到。未有行路時間，未能比較趕唔趕得切。"
      };
    }
    var walkText = formatDuration(v.walkSeconds);
    if (v.kind === "here") {
      return {
        tone: "ok",
        headline: "你喺車站附近",
        walkText: walkText,
        busText: busText,
        bufferText: v.bufferSec < 0
          ? "差 " + formatDuration(-v.bufferSec)
          : "剩 " + formatDuration(Math.max(0, v.bufferSec)),
        sentence: "你已經喺車站附近，呢班車亦都到咗或者就到。"
      };
    }
    if (v.kind === "late") {
      var gap = formatDuration(v.bufferSec < 0 ? -v.bufferSec : 0);
      return {
        tone: "late",
        headline: "趕唔切",
        walkText: walkText,
        busText: busText,
        bufferText: "差 " + gap,
        sentence: v.remainSec <= 0
          ? "巴士已經到或者過咗，你仲要行 " + walkText + "，趕唔切。"
          : "行路要 " + walkText + "，巴士 " + busText + "後到，趕唔切，差 " + gap + "。"
      };
    }
    if (v.kind === "tight") {
      return {
        tone: "tight",
        headline: "而家要行",
        walkText: walkText,
        busText: busText,
        bufferText: "剩 " + formatDuration(v.bufferSec),
        sentence: "行路要 " + walkText + "，巴士 " + busText + "後到。趕得切，不過緩衝少過 1 分鐘，而家要行。"
      };
    }
    var near = v.walkSeconds <= 45 ? "你已經喺車站附近。" : "";
    return {
      tone: "ok",
      headline: "趕得切",
      walkText: walkText,
      busText: busText,
      bufferText: "剩 " + formatDuration(v.bufferSec),
      sentence: near + "行路要 " + walkText + "，巴士 " + busText + "後到，仲剩 " + formatDuration(v.bufferSec) + "。"
    };
  }

  function officeHint(lat, lng, accuracyM) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { atOffice: false, uncertain: false, distanceM: null, accuracyM: null };
    }
    var distanceM = haversineMeters({ lat: lat, lng: lng }, OFFICE);
    var atOffice = distanceM <= OFFICE.radiusM;
    var accuracy = Number.isFinite(accuracyM) ? accuracyM : null;
    return {
      atOffice: atOffice,
      uncertain: atOffice && accuracy != null && accuracy > 65,
      distanceM: distanceM,
      accuracyM: accuracy
    };
  }

  function describeLift(hint, v) {
    if (!hint || !hint.atOffice) return null;
    var text = "你嘅位置喺萬迪廣場（大有街 3 號）附近。如果你仲喺大廈入面，升降機大約 "
      + OFFICE.liftMinLow + " 至 " + OFFICE.liftMinHigh
      + " 分鐘，未計入上面嘅行路時間。";
    if (hint.uncertain && hint.accuracyM != null) {
      text += "定位誤差約 " + Math.round(hint.accuracyM) + " 米。";
    }
    var lines = [];
    if (v && v.bufferSec != null && Number.isFinite(v.bufferSec)) {
      [OFFICE.liftMinLow, OFFICE.liftMinHigh].forEach(function (min) {
        var buffer = v.bufferSec - min * 60;
        if (buffer < 0) lines.push("加 " + min + " 分鐘升降機：趕唔切，差 " + formatDuration(-buffer) + "。");
        else if (buffer < 60) lines.push("加 " + min + " 分鐘升降機：緩衝少過 1 分鐘，而家要行。");
        else lines.push("加 " + min + " 分鐘升降機：仲剩 " + formatDuration(buffer) + "。");
      });
    }
    return { text: text, lines: lines };
  }

  function matchBus(snapshot, cards, maxStepMs) {
    var limit = maxStepMs == null ? LIVE_MATCH_MS : maxStepMs;
    if (!snapshot || !Array.isArray(cards)) return -1;
    if (snapshot.source === "schedule" && snapshot.departureMs) {
      for (var i = 0; i < cards.length; i++) {
        if (cards[i] && cards[i].source === "schedule" && cards[i].departureMs === snapshot.departureMs) return i;
      }
      var target = Number.isFinite(snapshot.etaMs) ? snapshot.etaMs : snapshot.departureMs;
      var best = -1;
      var bestDelta = SCHEDULE_MATCH_MS + 1;
      var second = SCHEDULE_MATCH_MS + 1;
      for (var k = 0; k < cards.length; k++) {
        var live = cards[k];
        if (!live || live.source !== "live" || !Number.isFinite(live.etaMs)) continue;
        var delta = Math.abs(live.etaMs - target);
        if (delta > SCHEDULE_MATCH_MS) continue;
        if (delta < bestDelta) {
          second = bestDelta;
          bestDelta = delta;
          best = k;
        } else if (delta < second) {
          second = delta;
        }
      }
      if (best >= 0 && bestDelta < second) return best;
      return -1;
    }
    if (snapshot.source === "live" && snapshot.etaMs) {
      var best = -1;
      var bestDelta = limit + 1;
      for (var j = 0; j < cards.length; j++) {
        var card = cards[j];
        if (!card || card.source !== "live" || !card.etaMs) continue;
        var delta = Math.abs(card.etaMs - snapshot.etaMs);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = j;
        }
      }
      if (best >= 0 && bestDelta <= limit) return best;
    }
    return -1;
  }

  return {
    STOPS: STOPS,
    OFFICE: OFFICE,
    ROUTERS: ROUTERS,
    MAX_WALK_MPS: MAX_WALK_MPS,
    LIVE_MATCH_MS: LIVE_MATCH_MS,
    SCHEDULE_MATCH_MS: SCHEDULE_MATCH_MS,
    haversineMeters: haversineMeters,
    formatDuration: formatDuration,
    acceptWalk: acceptWalk,
    parseOsrm: parseOsrm,
    parseValhalla: parseValhalla,
    parseHkPed: parseHkPed,
    decodePolyline: decodePolyline,
    verdict: verdict,
    describeVerdict: describeVerdict,
    officeHint: officeHint,
    describeLift: describeLift,
    matchBus: matchBus
  };
});

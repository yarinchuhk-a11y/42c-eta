/* Onboard 42C: after the chosen bus is boarded, the map follows the
   official stop sequence and the alighting time comes from KMB.

   Stop list and coordinates are the KMB route-stop and stop APIs,
   fetched 2026-11-30:
     https://data.etabus.gov.hk/v1/transport/kmb/route-stop/42C/inbound/1
     https://data.etabus.gov.hk/v1/transport/kmb/route-stop/42C/outbound/1
     https://data.etabus.gov.hk/v1/transport/kmb/stop
   KMB does not publish a road centreline. The route drawn on the map
   is this stop sequence, joined stop to stop.

   放工 (inbound, dir I, bound 2) boards at 鑽石山站 seq 11 and alights
   at 青衣轉車站 - 長安總站 seq 25. That platform is stop
   36880B47F043D519, not the outbound 長安 stop 28725EBEC5C8EC40.

   返工 (outbound, dir O, bound 1) boards at 長安 seq 9. This direction
   does not serve 鑽石山站（龍翔道） / 52A8DA8958AFCCA6. The official
   stop nearest 萬迪廣場 is 新蒲崗四美街 seq 23, stop 5D1E6432755E4F5F
   (about 170 m from the office; 鑽石山站 is about 330 m and is only
   on the opposite direction).

   預計落車時間 uses the KMB ETA at that alighting stop when the row
   can be tied to this trip. Otherwise, before the bus has left, the
   boarding time plus KMB's published journey time (getjtbyfromtostop)
   is shown and labelled as such. Once the trip is in progress and
   KMB has no live ETA for it, no clock time is invented.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ETA42COnboard = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var AT_STOP_M = 70;
  var SURE_ACC_M = 45;
  var UNSURE_ACC_M = 80;
  var EARLY_MS = 3 * 60 * 1000;
  var LATE_AT_STOP_MS = 6 * 60 * 1000;
  var AFTER_DEP_EARLY_MS = 60 * 1000;
  var MOVE_MPS = 4.5;
  var STOP_NEAR_M = 80;
  var SHORT_SEG_M = 500;
  var CORRIDOR_M = 70;
  var PAST_BOARD_M = 40;
  var MATCH_WINDOW_MS = 5 * 60 * 1000;
  var TRACK_WINDOW_MS = 6 * 60 * 1000;
  var UNIQUE_GAP_MS = 3 * 60 * 1000;

  function stop(seq, id, kmbName, lat, lng, name) {
    return {
      seq: seq,
      id: id,
      kmbName: kmbName,
      name: name || kmbName,
      lat: lat,
      lng: lng
    };
  }

  var HOME_STOPS = [
    stop(11, "52A8DA8958AFCCA6", "鑽石山站", 22.339246, 114.202191, "鑽石山站（龍翔道）"),
    stop(12, "62A1C8EFAC876BDB", "黃大仙轉車站-黃大仙廟", 22.341470, 114.195370),
    stop(13, "E435F72ACB8438ED", "摩士公園泳池", 22.341570, 114.191604),
    stop(14, "65842E04BFE99758", "永光書院", 22.342338, 114.188530),
    stop(15, "EFED59E880B693F5", "天馬苑", 22.342418, 114.186220),
    stop(16, "29A62A8FE112766B", "豐力樓", 22.342585, 114.172991),
    stop(17, "9751EE79B103C9B8", "畢架山花園", 22.341649, 114.166733),
    stop(18, "75C0DF6C7724CEEA", "鐘山台", 22.343708, 114.139414),
    stop(19, "EBF4EB34B96BC242", "華員邨", 22.351321, 114.132856),
    stop(20, "3FE93821145B65F5", "葵涌業成街", 22.360158, 114.135190),
    stop(21, "9161A6E5DCECCF39", "葵涌屏麗徑", 22.365890, 114.134913),
    stop(22, "AB10F01039440464", "葵涌健全街", 22.370324, 114.131214),
    stop(23, "354A2C15BD189228", "大窩口轉車站-大窩口站", 22.370356, 114.124855),
    stop(24, "F3CDDD199E10AD91", "荃灣荃富街", 22.367811, 114.122103),
    stop(25, "36880B47F043D519", "青衣轉車站 - 長安總站", 22.361381, 114.102837, "青衣轉車站（長安總站）")
  ];

  var WORK_STOPS = [
    stop(9, "28725EBEC5C8EC40", "青衣轉車站 - 長安總站", 22.361453, 114.103121, "青衣轉車站（長安總站）"),
    stop(10, "FD80BB497E0791CA", "荃富街公園", 22.368853, 114.121667),
    stop(11, "C9E264A3F9D4CEB3", "大窩口轉車站 -大窩口站", 22.370561, 114.123847),
    stop(12, "094D2EBC017EE61A", "國瑞路公園", 22.371039, 114.130268),
    stop(13, "2658CCFAB79763B6", "葵涌屏麗徑", 22.367360, 114.134946),
    stop(14, "E615D61C588B8F9D", "葵涌石英徑", 22.364472, 114.135869),
    stop(15, "C3672D8D28801773", "葵涌業成街", 22.360518, 114.135930),
    stop(16, "34FBE7E973FE5EF5", "華員邨", 22.351973, 114.133190),
    stop(17, "D198122830A4FDE3", "畢架山花園", 22.341687, 114.167069),
    stop(18, "99EF4CA10B3E1F17", "豐力樓", 22.343140, 114.172841),
    stop(19, "326199D24220A42B", "天馬苑", 22.342707, 114.186638),
    stop(20, "F893C6ABC2743F64", "永光書院", 22.342344, 114.189898),
    stop(21, "9FD865B00B2D54A1", "黃大仙轉車站-黃大仙廟", 22.341855, 114.192100),
    stop(22, "A15FFC3149FB92A0", "黃大仙轉車站-沙田坳道", 22.341856, 114.195204),
    stop(23, "5D1E6432755E4F5F", "新蒲崗四美街", 22.338682, 114.200734)
  ];

  function etaUrl(stopId) {
    return "https://data.etabus.gov.hk/v1/transport/kmb/eta/" + stopId + "/42C/1";
  }

  var ROUTES = {
    home: {
      id: "home",
      dir: "I",
      bound: "2",
      boardSeq: 11,
      alightSeq: 25,
      journeyUrl: "https://search.kmb.hk/KMBWebSite/Function/FunctionRequest.ashx?action=getjtbyfromtostop&route=42C&bound=2&serviceType=1&seq1=11&seq2=25",
      journeyFallbackSec: 1771,
      etaUrl: etaUrl("36880B47F043D519"),
      alightName: "青衣轉車站（長安總站）",
      alightNote: "",
      stops: HOME_STOPS
    },
    work: {
      id: "work",
      dir: "O",
      bound: "1",
      boardSeq: 9,
      alightSeq: 23,
      journeyUrl: "https://search.kmb.hk/KMBWebSite/Function/FunctionRequest.ashx?action=getjtbyfromtostop&route=42C&bound=1&serviceType=1&seq1=9&seq2=23",
      journeyFallbackSec: 1757,
      etaUrl: etaUrl("5D1E6432755E4F5F"),
      alightName: "新蒲崗四美街",
      alightNote: "42C 往藍田經新蒲崗。落車站係新蒲崗四美街，近萬迪廣場。呢個方向唔停鑽石山站（龍翔道）。",
      stops: WORK_STOPS
    }
  };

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

  function stopProgress(stops) {
    var cum = [0];
    for (var i = 1; i < stops.length; i++) {
      cum.push(cum[i - 1] + haversineMeters(stops[i - 1], stops[i]));
    }
    return cum;
  }

  function projectSegment(point, a, b) {
    var lat0 = (a.lat + b.lat + point.lat) / 3;
    var mLat = 111320;
    var mLng = 111320 * Math.cos(lat0 * Math.PI / 180);
    function xy(p) {
      return { x: p.lng * mLng, y: p.lat * mLat };
    }
    var p = xy(point);
    var aa = xy(a);
    var bb = xy(b);
    var dx = bb.x - aa.x;
    var dy = bb.y - aa.y;
    var segLen = Math.sqrt(dx * dx + dy * dy);
    if (segLen < 1) {
      return { distanceM: haversineMeters(point, a), along: 0, segLen: segLen, lat: a.lat, lng: a.lng };
    }
    var t = ((p.x - aa.x) * dx + (p.y - aa.y) * dy) / (segLen * segLen);
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    var snap = { lat: (aa.y + t * dy) / mLat, lng: (aa.x + t * dx) / mLng };
    return {
      distanceM: haversineMeters(point, snap),
      along: t * segLen,
      segLen: segLen,
      lat: snap.lat,
      lng: snap.lng
    };
  }

  function placeOnRoute(point, stops) {
    var cum = stopProgress(stops);
    var nearestStop = 0;
    var nearestStopM = Infinity;
    for (var i = 0; i < stops.length; i++) {
      var dist = haversineMeters(point, stops[i]);
      if (dist < nearestStopM) {
        nearestStopM = dist;
        nearestStop = i;
      }
    }
    var best = {
      distanceM: Infinity,
      seg: 0,
      segLen: 0,
      alongM: 0,
      snapLat: stops[0].lat,
      snapLng: stops[0].lng
    };
    for (var s = 0; s < stops.length - 1; s++) {
      var proj = projectSegment(point, stops[s], stops[s + 1]);
      if (proj.distanceM < best.distanceM) {
        best = {
          distanceM: proj.distanceM,
          seg: s,
          segLen: proj.segLen,
          alongM: cum[s] + proj.along,
          snapLat: proj.lat,
          snapLng: proj.lng
        };
      }
    }
    var nearStop = nearestStopM <= STOP_NEAR_M;
    var onShort = best.segLen <= SHORT_SEG_M && best.distanceM <= CORRIDOR_M;
    var onRoute = nearStop || onShort;
    var progressM = nearStop ? cum[nearestStop] : best.alongM;
    return {
      onRoute: onRoute,
      pastBoard: onRoute && progressM >= PAST_BOARD_M,
      nearStop: nearStop,
      nearestStop: nearestStop,
      nearestStopM: nearestStopM,
      progressM: progressM,
      snapLat: nearStop ? stops[nearestStop].lat : best.snapLat,
      snapLng: nearStop ? stops[nearestStop].lng : best.snapLng,
      seg: best.seg,
      distanceM: nearStop ? nearestStopM : best.distanceM
    };
  }

  function remainingPath(fix, stops) {
    var full = [];
    for (var i = 0; i < stops.length; i++) full.push([stops[i].lat, stops[i].lng]);
    if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) {
      return { coords: full, placed: false, atStopIndex: 0 };
    }
    var place = placeOnRoute(fix, stops);
    if (!place.onRoute) return { coords: full, placed: false, atStopIndex: 0 };
    if (place.nearStop) {
      return { coords: full.slice(place.nearestStop), placed: true, atStopIndex: place.nearestStop };
    }
    var rest = [[place.snapLat, place.snapLng]].concat(full.slice(place.seg + 1));
    return { coords: rest, placed: true, atStopIndex: place.seg };
  }

  function detectBoarding(opts) {
    var fix = opts && opts.fix;
    var prev = opts && opts.prev;
    var nowMs = opts ? opts.nowMs : NaN;
    var etaMs = opts ? opts.etaMs : NaN;
    var stops = opts && opts.stops;
    if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng) || !stops || stops.length < 2) {
      return { state: "walking", reason: "noloc", auto: false };
    }
    if (Number.isFinite(opts.maxAgeMs) && Number.isFinite(fix.at) && nowMs - fix.at > opts.maxAgeMs) {
      return { state: "walking", reason: "stale", auto: false };
    }
    var acc = Number.isFinite(fix.accuracy) ? fix.accuracy : null;
    var place = placeOnRoute(fix, stops);
    var distBoard = haversineMeters(fix, stops[0]);
    var around = Number.isFinite(etaMs) && nowMs >= etaMs - EARLY_MS && nowMs <= etaMs + LATE_AT_STOP_MS;
    var afterDep = Number.isFinite(etaMs) && nowMs >= etaMs - AFTER_DEP_EARLY_MS;

    if (acc == null || acc > UNSURE_ACC_M) {
      return { state: "uncertain", reason: "accuracy", auto: false };
    }
    if (distBoard <= AT_STOP_M && acc <= SURE_ACC_M && around) {
      return { state: "boarded", reason: "at-stop", auto: true };
    }

    var moving = false;
    if (prev && Number.isFinite(prev.lat) && Number.isFinite(prev.lng) && Number.isFinite(prev.at) && Number.isFinite(fix.at)) {
      var prevAcc = Number.isFinite(prev.accuracy) ? prev.accuracy : null;
      if (prevAcc != null && prevAcc <= SURE_ACC_M && acc <= SURE_ACC_M) {
        var prevPlace = placeOnRoute(prev, stops);
        var dt = (fix.at - prev.at) / 1000;
        var forward = place.progressM - prevPlace.progressM;
        if (dt >= 8 && dt <= 90 && forward >= PAST_BOARD_M && forward / dt >= MOVE_MPS) moving = true;
      }
    }
    if (afterDep && place.onRoute && place.pastBoard && moving) {
      return { state: "boarded", reason: "along-route", auto: true };
    }
    if (distBoard <= AT_STOP_M && around && acc > SURE_ACC_M) {
      return { state: "uncertain", reason: "near", auto: false };
    }
    if (afterDep && place.nearStop && place.pastBoard && !moving) {
      return { state: "uncertain", reason: "near", auto: false };
    }
    return { state: "walking", reason: "walk", auto: false };
  }

  function resolveAlight(opts) {
    var nowMs = opts.nowMs;
    var rows = Array.isArray(opts.rows) ? opts.rows : [];
    var future = [];
    for (var i = 0; i < rows.length; i++) {
      var etaMs = rows[i] && rows[i].etaMs;
      if (!Number.isFinite(etaMs) || etaMs < nowMs - 5000) continue;
      future.push(etaMs);
    }
    var journeyNum = Number(opts.journeySec);
    var journeySec = Number.isFinite(journeyNum) && journeyNum > 0 ? Math.round(journeyNum) : null;
    var tracked = opts.trackedEtaMs;
    if (Number.isFinite(tracked)) {
      var best = null;
      var bestD = Infinity;
      for (var t = 0; t < future.length; t++) {
        var trackDelta = Math.abs(future[t] - tracked);
        if (trackDelta < bestD) {
          bestD = trackDelta;
          best = future[t];
        }
      }
      if (best != null && bestD <= TRACK_WINDOW_MS) {
        return { kind: "live", etaMs: best, journeySec: journeySec };
      }
    }
    var expected = null;
    if (Number.isFinite(opts.boardEtaMs) && journeySec != null) {
      expected = opts.boardEtaMs + journeySec * 1000;
    }
    if (expected != null) {
      var cands = [];
      for (var c = 0; c < future.length; c++) {
        var delta = Math.abs(future[c] - expected);
        if (delta <= MATCH_WINDOW_MS) cands.push({ etaMs: future[c], d: delta });
      }
      cands.sort(function (a, b) { return a.d - b.d; });
      if (cands.length === 1 || (cands.length > 1 && cands[1].d - cands[0].d >= UNIQUE_GAP_MS)) {
        return { kind: "live", etaMs: cands[0].etaMs, journeySec: journeySec };
      }
    }
    if (opts.inProgress !== true && expected != null && expected >= nowMs) {
      return { kind: "announced", etaMs: expected, journeySec: journeySec };
    }
    return { kind: "unknown", etaMs: null, journeySec: journeySec };
  }

  function journeyPhrase(seconds) {
    var s = Math.round(Number(seconds));
    if (!Number.isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (r === 0) return m + " 分鐘";
    return m + " 分 " + r + " 秒";
  }

  function remainPhrase(nowMs, etaMs) {
    var sec = Math.round((etaMs - nowMs) / 1000);
    if (sec <= 0) return "已到或者過咗";
    if (sec < 60) return "就到";
    return "仲有 " + Math.floor(sec / 60) + " 分鐘";
  }

  function stopProgressInfo(fix, stops) {
    var empty = { placed: false, remainingStops: null, nextStop: null, atAlight: false, text: "" };
    if (!stops || stops.length < 2) return empty;
    if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return empty;
    var place = placeOnRoute(fix, stops);
    if (!place.onRoute) return empty;
    var last = stops.length - 1;
    if (place.nearStop && place.nearestStop >= last) {
      return {
        placed: true,
        remainingStops: 0,
        nextStop: stops[last].name,
        atAlight: true,
        text: "已經到咗落車站附近"
      };
    }
    var nextIndex = place.nearStop ? place.nearestStop + 1 : place.seg + 1;
    if (nextIndex > last) nextIndex = last;
    var remaining = last - nextIndex + 1;
    var next = stops[nextIndex];
    var text = remaining <= 1
      ? "下一站落車：" + next.name
      : "仲有 " + remaining + " 個站 · 下一站：" + next.name;
    return {
      placed: true,
      remainingStops: remaining,
      nextStop: next.name,
      atAlight: false,
      text: text
    };
  }

  function describeAlight(resolved, opts) {
    var name = (opts && opts.stopName) || "落車站";
    var nowMs = opts ? opts.nowMs : 0;
    var phrase = resolved && resolved.journeySec ? journeyPhrase(resolved.journeySec) : "";
    var stored = opts && opts.journeyLive === true ? "" : (phrase ? "行車時間暫時用已儲存嘅九巴數字。" : "");
    if (resolved && resolved.kind === "live" && Number.isFinite(resolved.etaMs)) {
      return {
        tone: "ok",
        headline: "預計落車時間",
        badge: "實時",
        badgeClass: "live",
        showClock: true,
        remainText: remainPhrase(nowMs, resolved.etaMs),
        sentence: "呢個係九巴而家公布、" + name + "嘅實時到站時間。"
      };
    }
    if (resolved && resolved.kind === "announced" && Number.isFinite(resolved.etaMs)) {
      return {
        tone: "muted",
        headline: "預計落車時間",
        badge: "行車時間",
        badgeClass: "sched",
        showClock: true,
        remainText: remainPhrase(nowMs, resolved.etaMs),
        sentence: "九巴未有呢班車喺" + name + "嘅實時到站。呢個鐘點係上車站時間加九巴公布行車時間（" + phrase + "），唔係實時剩餘時間。" + stored
      };
    }
    var extra = phrase
      ? "公布由上車站去" + name + "全程行車時間係 " + phrase + "。呢個係全程，唔係而家仲剩幾耐，所以唔會自己估一個鐘點。" + stored
      : "亦未有九巴公布嘅行車時間。";
    return {
      tone: "muted",
      headline: "未有預計落車鐘點",
      badge: "未有",
      badgeClass: "sched",
      showClock: false,
      remainText: "",
      sentence: "九巴未有呢班車喺" + name + "嘅實時到站，所以未有預計落車鐘點。" + extra
    };
  }

  return {
    ROUTES: ROUTES,
    AT_STOP_M: AT_STOP_M,
    SURE_ACC_M: SURE_ACC_M,
    MATCH_WINDOW_MS: MATCH_WINDOW_MS,
    haversineMeters: haversineMeters,
    placeOnRoute: placeOnRoute,
    remainingPath: remainingPath,
    stopProgressInfo: stopProgressInfo,
    detectBoarding: detectBoarding,
    resolveAlight: resolveAlight,
    describeAlight: describeAlight,
    journeyPhrase: journeyPhrase
  };
});

/* 42C leave-time board.
   Live arrivals come from the KMB ETA API (at most three per direction).
   When those are not enough buses the user can still leave for, later
   arrivals are the official terminus departures from the Transport
   Department GTFS headway feed, plus KMB's published journey time from
   the terminus to this stop.

   A trip whose leave time has passed, but which has not reached the
   boarding stop, stays on the board from both sources. A trip that has
   already left the boarding stop also stays selectable while that
   arrival is still inside KMB's published journey time from the boarding
   stop to the alighting stop, so someone already on the bus can open it.
   Already-departed trips are capped and do not take the places of buses
   whose leave time is still ahead. Clock times are only a live ETA or a
   terminus departure plus that published journey time.

   The GTFS file does not publish a clock time at 鑽石山 or 長安.
   It publishes a single headway for each terminus window (not a range).
   Departures are that window's start, then every headway, strictly
   before the window end — the same chaining the feed uses, so the
   boundary minute is not counted twice. A headway range such as
   「6–12 分鐘」is never turned into a guessed clock time.

   Snapshot of route_id 1215 (KMB 42C) from
   https://static.data.gov.hk/td/pt-headway-tc/
   frequencies.txt, calendar.txt, calendar_dates.txt
   Last-Modified: 2026-11-18.
   Direction 1: 長亨開出（返工，經青衣轉車站－長安總站）.
   Direction 2: 藍田站開出（放工，經鑽石山站龍翔道）.
   Each window is [startMinute, endMinute, headwayMinutes], end exclusive.
   Minutes are counted from midnight of the service date; 24:00+ is after midnight.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ETA42CCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var TZ = "Asia/Hong_Kong";
  var CATCHABLE_LIMIT = 3;
  var DEPARTED_LIMIT = 3;
  var SCHEDULE_MATCH_MS = 4 * 60 * 1000;
  var PAST_GRACE_MS = 5000;
  var SCHEDULE_HORIZON_MS = 3 * 60 * 60 * 1000;
  var SCHEDULE_UPDATED = "2026-11-18";

  // Sunday = 0 … Saturday = 6. Public holidays override via ADD / REMOVE.
  var WEEKDAY_SERVICE = ["448", "287", "287", "287", "287", "287", "288"];

  var WINDOWS = {
    "1": {
      "287": [[320,331,11],[331,343,12],[343,354,11],[354,426,9],[426,496,10],[496,532,12],[532,592,10],[592,940,12],[940,960,10],[960,967,7],[967,975,8],[975,982,7],[982,990,8],[990,997,7],[997,1005,8],[1005,1012,7],[1012,1020,8],[1020,1027,7],[1027,1035,8],[1035,1042,7],[1042,1050,8],[1050,1057,7],[1057,1065,8],[1065,1185,12],[1185,1275,15],[1275,1435,20],[1435,1460,25]],
      "288": [[320,334,14],[334,349,15],[349,363,14],[363,378,15],[378,448,7],[448,520,6],[520,600,8],[600,720,10],[720,852,11],[852,936,12],[936,1055,7],[1055,1063,8],[1063,1070,7],[1070,1078,8],[1078,1085,7],[1085,1093,8],[1093,1100,7],[1100,1108,8],[1108,1115,7],[1115,1123,8],[1123,1130,7],[1130,1138,8],[1138,1186,12],[1186,1340,11],[1340,1460,15]],
      "448": [[320,420,20],[420,450,15],[450,980,10],[980,1097,9],[1097,1265,12],[1265,1340,15],[1340,1460,20]]
    },
    "2": {
      "287": [[320,360,20],[360,390,15],[390,420,10],[420,427,7],[427,435,8],[435,442,7],[442,450,8],[450,498,6],[498,538,8],[538,568,10],[568,640,12],[640,700,15],[700,892,12],[892,972,10],[972,1053,9],[1053,1085,8],[1085,1325,12],[1325,1385,15],[1385,1465,20]],
      "288": [[320,395,15],[395,407,12],[407,447,10],[447,545,7],[545,773,12],[773,982,11],[982,1006,8],[1006,1076,7],[1076,1175,9],[1175,1345,10],[1345,1465,15]],
      "448": [[320,370,25],[370,410,20],[410,425,15],[425,665,12],[665,725,10],[725,965,12],[965,1205,10],[1205,1265,12],[1265,1315,10],[1315,1405,15],[1405,1465,20]]
    }
  };

  // calendar_dates.txt exception_type 2: weekday/Saturday service does not run.
  var REMOVE = {
    "2026-01-01": ["287"],
    "2026-02-17": ["287"],
    "2026-02-18": ["287"],
    "2026-02-19": ["287"],
    "2026-04-03": ["287"],
    "2026-04-04": ["288"],
    "2026-04-06": ["287"],
    "2026-04-07": ["287"],
    "2026-05-01": ["287"],
    "2026-05-25": ["287"],
    "2026-06-19": ["287"],
    "2026-07-01": ["287"],
    "2026-09-26": ["288"],
    "2026-10-01": ["287"],
    "2026-10-19": ["287"],
    "2026-12-25": ["287"],
    "2026-12-26": ["288"],
    "2027-01-01": ["287"],
    "2027-02-06": ["288"],
    "2027-02-08": ["287"],
    "2027-02-09": ["287"],
    "2027-03-26": ["287"],
    "2027-03-27": ["288"],
    "2027-03-29": ["287"],
    "2027-04-05": ["287"],
    "2027-05-01": ["288"],
    "2027-05-13": ["287"],
    "2027-06-09": ["287"],
    "2027-07-01": ["287"],
    "2027-09-16": ["287"],
    "2027-10-01": ["287"],
    "2027-10-08": ["287"],
    "2027-12-25": ["288"],
    "2027-12-27": ["287"]
  };

  // exception_type 1: Sunday/holiday service runs that day.
  var ADD = {
    "2026-01-01": "448",
    "2026-02-17": "448",
    "2026-02-18": "448",
    "2026-02-19": "448",
    "2026-04-03": "448",
    "2026-04-04": "448",
    "2026-04-06": "448",
    "2026-04-07": "448",
    "2026-05-01": "448",
    "2026-05-25": "448",
    "2026-06-19": "448",
    "2026-07-01": "448",
    "2026-09-26": "448",
    "2026-10-01": "448",
    "2026-10-19": "448",
    "2026-12-25": "448",
    "2026-12-26": "448",
    "2027-01-01": "448",
    "2027-02-06": "448",
    "2027-02-08": "448",
    "2027-02-09": "448",
    "2027-03-26": "448",
    "2027-03-27": "448",
    "2027-03-29": "448",
    "2027-04-05": "448",
    "2027-05-01": "448",
    "2027-05-13": "448",
    "2027-06-09": "448",
    "2027-07-01": "448",
    "2027-09-16": "448",
    "2027-10-01": "448",
    "2027-10-08": "448",
    "2027-12-25": "448",
    "2027-12-27": "448"
  };

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function hkYmd(date) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    var y = "";
    var m = "";
    var d = "";
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === "year") y = parts[i].value;
      else if (parts[i].type === "month") m = parts[i].value;
      else if (parts[i].type === "day") d = parts[i].value;
    }
    return y + "-" + m + "-" + d;
  }

  function shiftYmd(ymd, days) {
    var noon = new Date(ymd + "T12:00:00+08:00");
    return hkYmd(new Date(noon.getTime() + days * 86400000));
  }

  function dateFromHKClock(ymd, totalSeconds) {
    var dayCarry = Math.floor(totalSeconds / 86400);
    var secOfDay = totalSeconds - dayCarry * 86400;
    var base = dayCarry === 0 ? ymd : shiftYmd(ymd, dayCarry);
    var hh = Math.floor(secOfDay / 3600);
    var mm = Math.floor((secOfDay % 3600) / 60);
    var ss = Math.floor(secOfDay % 60);
    return new Date(base + "T" + pad(hh) + ":" + pad(mm) + ":" + pad(ss) + "+08:00");
  }

  function serviceIdForYmd(ymd) {
    var dow = new Date(ymd + "T12:00:00+08:00").getUTCDay();
    var sid = WEEKDAY_SERVICE[dow];
    var removed = REMOVE[ymd];
    if (removed && removed.indexOf(sid) !== -1) sid = null;
    if (ADD[ymd]) sid = ADD[ymd];
    return sid;
  }

  function departuresForService(direction, serviceId) {
    var byDir = WINDOWS[String(direction)];
    var windows = byDir && byDir[String(serviceId)];
    if (!windows) return [];
    var out = [];
    for (var i = 0; i < windows.length; i++) {
      var start = windows[i][0];
      var end = windows[i][1];
      var head = windows[i][2];
      if (!head || head < 1) continue;
      for (var m = start; m < end; m += head) out.push(m);
    }
    return out;
  }

  function scheduledArrivals(opts) {
    var direction = opts.direction;
    var now = opts.now;
    var journeySec = Number(opts.journeySec);
    var horizonMs = opts.horizonMs == null ? SCHEDULE_HORIZON_MS : opts.horizonMs;
    var lookbackMs = opts.lookbackMs == null ? 30 * 60 * 1000 : opts.lookbackMs;
    if (!Number.isFinite(journeySec) || journeySec <= 0) return [];
    var today = hkYmd(now);
    var days = [shiftYmd(today, -1), today];
    var arrivals = [];
    for (var d = 0; d < days.length; d++) {
      var ymd = days[d];
      var sid = serviceIdForYmd(ymd);
      if (!sid) continue;
      var deps = departuresForService(direction, sid);
      for (var i = 0; i < deps.length; i++) {
        var dep = dateFromHKClock(ymd, deps[i] * 60);
        var eta = new Date(dep.getTime() + Math.round(journeySec) * 1000);
        if (eta.getTime() < now.getTime() - lookbackMs) continue;
        if (eta.getTime() > now.getTime() + horizonMs) continue;
        arrivals.push({
          eta: eta,
          departure: dep,
          journeySec: Math.round(journeySec),
          serviceId: sid,
          source: "schedule"
        });
      }
    }
    arrivals.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });
    return arrivals;
  }

  function leaveAt(eta, leaveAheadMin) {
    return new Date(eta.getTime() - leaveAheadMin * 60 * 1000);
  }

  function parseLiveRows(rows, opts) {
    var dir = String(opts.dir || "").toUpperCase();
    var now = opts.now;
    var grace = opts.pastGraceMs == null ? PAST_GRACE_MS : opts.pastGraceMs;
    var destFallback = opts.destFallback || "";
    var list = Array.isArray(rows) ? rows : [];
    var items = [];
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      if (!row || String(row.route) !== "42C") continue;
      if (String(row.dir || "").toUpperCase() !== dir) continue;
      if (row.eta == null || row.eta === "") continue;
      var eta = new Date(row.eta);
      if (Number.isNaN(eta.getTime())) continue;
      if (eta.getTime() < now.getTime() - grace) continue;
      items.push({
        dest: row.dest_tc || destFallback,
        eta: eta,
        etaSeq: Number(row.eta_seq) || 0,
        remark: String(row.rmk_tc || "").trim(),
        source: "live"
      });
    }
    items.sort(function (a, b) {
      var delta = a.eta.getTime() - b.eta.getTime();
      if (delta !== 0) return delta;
      return a.etaSeq - b.etaSeq;
    });
    return items;
  }

  function copyTrip(item, flags) {
    var card = {
      dest: item.dest || "",
      eta: item.eta,
      remark: item.remark || "",
      source: item.source === "schedule" ? "schedule" : "live",
      late: !!flags.late,
      departed: !!flags.departed
    };
    if (item.etaSeq != null && item.etaSeq !== "") card.etaSeq = item.etaSeq;
    if (item.departure) card.departure = item.departure;
    if (item.journeySec != null) card.journeySec = item.journeySec;
    if (item.serviceId) card.serviceId = item.serviceId;
    return card;
  }

  function clashesWith(list, etaMs, matchMs) {
    for (var i = 0; i < list.length; i++) {
      if (!list[i] || !list[i].eta) continue;
      if (Math.abs(list[i].eta.getTime() - etaMs) <= matchMs) return true;
    }
    return false;
  }

  function buildBoard(opts) {
    var nowMs = opts.now.getTime();
    var leaveAheadMin = opts.leaveAheadMin;
    var matchMs = opts.matchMs == null ? SCHEDULE_MATCH_MS : opts.matchMs;
    var limit = opts.catchableLimit == null ? CATCHABLE_LIMIT : opts.catchableLimit;
    var departedLimit = opts.departedLimit == null ? DEPARTED_LIMIT : opts.departedLimit;
    var grace = opts.pastGraceMs == null ? PAST_GRACE_MS : opts.pastGraceMs;
    var rideSec = Number(opts.rideJourneySec);
    var lookbackMs = Number.isFinite(rideSec) && rideSec > 0 ? Math.round(rideSec) * 1000 : grace;
    if (lookbackMs < grace) lookbackMs = grace;
    var windowStart = nowMs - lookbackMs;
    var goneBefore = nowMs - grace;
    var live = Array.isArray(opts.live) ? opts.live.slice() : [];
    var scheduled = Array.isArray(opts.scheduled) ? opts.scheduled.slice() : [];

    live.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });
    scheduled.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });

    function kindOf(eta) {
      var t = eta.getTime();
      if (t < windowStart) return "drop";
      if (t < goneBefore) return "departed";
      if (leaveAt(eta, leaveAheadMin).getTime() <= nowMs) return "late";
      return "catchable";
    }

    var knownLive = [];
    var departed = [];
    var late = [];
    var catchable = [];

    for (var i = 0; i < live.length; i++) {
      var item = live[i];
      if (!item || !item.eta) continue;
      var kind = kindOf(item.eta);
      if (kind === "drop") continue;
      knownLive.push(item);
      if (kind === "departed") departed.push(copyTrip(item, { departed: true }));
      else if (kind === "late") late.push(copyTrip(item, { late: true }));
      else if (catchable.length < limit) catchable.push(copyTrip(item, {}));
    }

    var lastLiveMs = knownLive.length ? knownLive[knownLive.length - 1].eta.getTime() : null;
    for (var s = 0; s < scheduled.length; s++) {
      var cand = scheduled[s];
      if (!cand || !cand.eta) continue;
      var t = cand.eta.getTime();
      if (clashesWith(knownLive, t, matchMs)) continue;
      var skind = kindOf(cand.eta);
      if (skind === "drop") continue;
      if (skind === "departed") {
        departed.push(copyTrip(cand, { departed: true }));
        continue;
      }
      if (skind === "late") {
        late.push(copyTrip(cand, { late: true }));
        continue;
      }
      if (lastLiveMs != null && t <= lastLiveMs) continue;
      if (catchable.length >= limit) continue;
      catchable.push(copyTrip(cand, {}));
    }

    departed.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });
    if (departedLimit >= 0 && departed.length > departedLimit) {
      departed = departed.slice(departed.length - departedLimit);
    }
    late.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });
    catchable.sort(function (a, b) { return a.eta.getTime() - b.eta.getTime(); });
    return departed.concat(late, catchable);
  }

  return {
    TZ: TZ,
    CATCHABLE_LIMIT: CATCHABLE_LIMIT,
    DEPARTED_LIMIT: DEPARTED_LIMIT,
    SCHEDULE_MATCH_MS: SCHEDULE_MATCH_MS,
    PAST_GRACE_MS: PAST_GRACE_MS,
    SCHEDULE_HORIZON_MS: SCHEDULE_HORIZON_MS,
    SCHEDULE_UPDATED: SCHEDULE_UPDATED,
    hkYmd: hkYmd,
    shiftYmd: shiftYmd,
    dateFromHKClock: dateFromHKClock,
    serviceIdForYmd: serviceIdForYmd,
    departuresForService: departuresForService,
    scheduledArrivals: scheduledArrivals,
    leaveAt: leaveAt,
    parseLiveRows: parseLiveRows,
    buildBoard: buildBoard
  };
});

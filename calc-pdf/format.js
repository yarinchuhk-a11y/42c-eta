/** Shared number, status and stamp helpers for the calculation sheets. */

export function formatCalc(value, digits = null) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  if (digits != null) return number.toFixed(digits);
  const abs = Math.abs(number);
  if (abs === 0) return "0";
  if (abs >= 100) return number.toFixed(2);
  if (abs >= 10) return number.toFixed(2);
  return number.toFixed(3);
}

export function formatStep(step) {
  if (!step || !Number.isFinite(Number(step.value))) return "—";
  const digits = Number.isFinite(Number(step.digits)) ? Number(step.digits) : 3;
  return Number(step.value).toFixed(digits);
}

export function citeOf(clause) {
  if (clause == null || clause === "") return "";
  const text = String(clause).trim();
  if (/^(clause|eq\.?|table|appendix|figure)\b/i.test(text)) return text;
  return `Clause ${text}`;
}

export function statusWord(check) {
  const status = check?.status;
  if (status === "incomplete") return "Incomplete";
  if (status === "fail") return "Fail";
  if (status === "na") return "Not required";
  if (status === "pass") return "O.K.";
  if (check?.pass === false) return "Fail";
  if (check?.pass === true) return "O.K.";
  return "Incomplete";
}

export function overallWord(result) {
  if (result?.status === "Pass") return "O.K.";
  if (result?.status === "Fail") return "Fail";
  if (result?.status === "Incomplete") return "Incomplete";
  if (result?.ok === true) return "O.K.";
  if (result?.ok === false) return "Fail";
  return "Incomplete";
}

export function pdfFilename(appId, designation) {
  const raw = String(designation || "calculation");
  const safe = raw
    .replace(/×/g, "x")
    .replace(/[^\w.+-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "calculation";
  return `${appId}-${safe}.pdf`;
}

/** Date d-m-yy and time HH:MM in Asia/Hong_Kong. */
export function hongKongStamp(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    day: "numeric",
    month: "numeric",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  const hour = get("hour") === "24" ? "00" : get("hour").padStart(2, "0");
  return {
    date: `${Number(get("day"))}-${Number(get("month"))}-${get("year")}`,
    time: `${hour}:${get("minute").padStart(2, "0")}`,
  };
}

export function sectionLetter(index) {
  let n = index;
  let text = "";
  do {
    text = String.fromCharCode(65 + (n % 26)) + text;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return text;
}

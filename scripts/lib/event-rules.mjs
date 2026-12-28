const ROME = "Europe/Rome";

export function romeToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ROME,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

export function normalizeRange(raw) {
  if (!raw) return null;
  const item = Array.isArray(raw) ? raw[0] : raw;
  const start = item?.value || item?.start || null;
  const end = item?.end_value || item?.end || start;
  if (!isIsoDate(start) || !isIsoDate(end)) return null;
  return { start, end: end < start ? start : end };
}

export function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function eventStatus(range, today = romeToday()) {
  if (!range) return "undated";
  if (range.start <= today && today <= range.end) return "ongoing";
  if (range.start > today) return "future";
  const ageLimit = addDays(today, -30);
  if (range.end >= ageLimit) return "recent";
  return "expired";
}

export function isPubliclyListed(status) {
  return status === "ongoing" || status === "future";
}

export function overlaps(range, from, to) {
  if (!range || !from || !to) return false;
  return range.start <= to && range.end >= from;
}

export function weekendRange(today = romeToday(), which = "this") {
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const toSaturday = (6 - weekday + 7) % 7;
  const saturdayOffset = which === "next" ? toSaturday + 7 : weekday === 0 ? -1 : toSaturday;
  const saturday = addDays(today, saturdayOffset === 0 && weekday === 6 ? 0 : saturdayOffset);
  const start = weekday === 0 && which === "this" ? today : saturday;
  const end = addDays(start, weekday === 0 && which === "this" ? 0 : 1);
  if (which === "this" && weekday === 0) return { from: today, to: today };
  if (which === "this" && weekday === 6) return { from: today, to: addDays(today, 1) };
  return { from: start, to: end };
}

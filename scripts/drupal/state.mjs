import path from "node:path";
import { ARCHIVE_ROOT, LOG_ROOT, readJson, writeJsonAtomic } from "../lib/archive-io.mjs";
import { romeToday } from "../lib/event-rules.mjs";

const STATE_FILE = path.join(ARCHIVE_ROOT, "sync-state.json");
const LOG_FILE = path.join(LOG_ROOT, "sync-log.json");

export const SCHEDULE = {
  eventsMinutes: 15,
  newsMinutes: 30,
  contentHours: 6,
  reconcileHourRome: 2,
};

export function emptyState() {
  return {
    lastSuccessAt: "",
    lastAttemptAt: "",
    lastDurationMs: 0,
    lastMode: "",
    lastResult: "",
    lastError: "",
    lastDeployAt: "",
    lastCalendarDate: "",
    groups: {},
    counts: { added: 0, updated: 0, removed: 0 },
    drupalOk: null,
  };
}

export async function loadState() {
  return { ...emptyState(), ...(await readJson(STATE_FILE, {})) };
}

export async function saveState(state) {
  await writeJsonAtomic(STATE_FILE, state, true);
}

export async function loadSyncLog() {
  return readJson(LOG_FILE, { entries: [] });
}

export async function appendSyncLog(entry) {
  const log = await loadSyncLog();
  log.entries = [{ at: new Date().toISOString(), ...entry }, ...(log.entries || [])].slice(0, 200);
  await writeJsonAtomic(LOG_FILE, log, true);
  return log;
}

export function nextRuns(state, now = new Date()) {
  const last = (group, fallbackMinutes) => {
    const stamp = state.groups?.[group]?.lastSuccessAt || state.lastSuccessAt;
    const base = stamp ? new Date(stamp) : now;
    return new Date(base.getTime() + fallbackMinutes * 60 * 1000).toISOString();
  };
  return {
    events: last("events", SCHEDULE.eventsMinutes),
    homepage: last("homepage", SCHEDULE.eventsMinutes),
    news: last("news", SCHEDULE.newsMinutes),
    content: last("content", SCHEDULE.contentHours * 60),
    hospitality: last("hospitality", SCHEDULE.contentHours * 60),
    reconcile: nextReconcileIso(now),
  };
}

function nextReconcileIso(now) {
  const rome = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const parts = Object.fromEntries(rome.map((part) => [part.type, part.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const day = hour < SCHEDULE.reconcileHourRome ? today : addRomeDay(today);
  return `${day}T0${SCHEDULE.reconcileHourRome}:00:00+01:00`;
}

function addRomeDay(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function calendarChanged(state) {
  return (state.lastCalendarDate || "") !== romeToday();
}

export { STATE_FILE, LOG_FILE };

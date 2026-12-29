import { SYNC_GROUPS } from "./fields.mjs";
import { checkDrupal, runSync } from "./engine.mjs";
import { loadState, SCHEDULE } from "./state.mjs";
import { argValue } from "./cli.mjs";

function minutesSince(iso) {
  const time = Date.parse(iso || "");
  if (Number.isNaN(time)) return Infinity;
  return (Date.now() - time) / 60000;
}

function romeHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23" }).format(now));
}

const job = argValue("--job") || "auto";
const deploy = process.env.RENDER_SYNC_DEPLOY === "true" || process.argv.includes("--deploy");
const state = await loadState();

async function runGroup(group, mode = "incremental") {
  const types = group === "homepage" ? [...new Set([...SYNC_GROUPS.homepage, ...SYNC_GROUPS.events])] : SYNC_GROUPS[group];
  return runSync({ mode, group, types, langs: ["it", "en", "fr", "de"], deploy });
}

let result;
if (job === "events" || job === "homepage") result = await runGroup("homepage");
else if (job === "news") result = await runGroup("news");
else if (job === "hospitality") result = await runGroup("hospitality");
else if (job === "content") result = await runGroup("content");
else if (job === "reconcile") result = await runSync({ mode: "reconcile", group: "reconcile", deploy });
else {
  const hour = romeHour();
  if (hour === SCHEDULE.reconcileHourRome && minutesSince(state.groups?.reconcile?.lastSuccessAt) > 20 * 60) {
    result = await runSync({ mode: "reconcile", group: "reconcile", deploy });
  } else if (minutesSince(state.groups?.content?.lastSuccessAt) >= SCHEDULE.contentHours * 60) {
    result = await runGroup("content");
  } else if (minutesSince(state.groups?.news?.lastSuccessAt) >= SCHEDULE.newsMinutes) {
    result = await runGroup("news");
  } else {
    const check = await checkDrupal({ types: SYNC_GROUPS.homepage, langs: ["it"], group: "homepage" });
    if (!check.ok) {
      console.error(JSON.stringify(check, null, 2));
      process.exit(1);
    }
    if (!check.hasChanges && minutesSince(state.groups?.homepage?.lastSuccessAt) < SCHEDULE.eventsMinutes) {
      console.log(JSON.stringify({ ok: true, skipped: true, reason: "nessuna modifica homepage/eventi" }));
      process.exit(0);
    }
    result = await runGroup("homepage");
  }
}

console.log(JSON.stringify({
  ok: result.ok,
  job,
  added: result.added,
  updated: result.updated,
  removed: result.removed,
  hasChanges: result.hasChanges,
  deploy: result.deploy,
  errors: result.errors,
}, null, 2));
if (!result.ok) process.exit(1);

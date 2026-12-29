import { CONTENT_TYPES, SYNC_GROUPS } from "./fields.mjs";
import { checkDrupal } from "./engine.mjs";
import { argValue, parseTypes } from "./cli.mjs";

const group = argValue("--group") || "all";
const types = parseTypes(argValue("--type"), SYNC_GROUPS[group] || CONTENT_TYPES);
const langs = (argValue("--lang") || "it").split(",").map((item) => item.trim()).filter(Boolean);

const report = await checkDrupal({ types, langs, group, since: argValue("--since") });
console.log(JSON.stringify({
  ok: report.ok,
  drupalOk: report.drupalOk,
  since: report.since,
  hasChanges: report.hasChanges,
  added: report.added.length,
  updated: report.updated.length,
  errors: report.errors,
  durationMs: report.durationMs,
}, null, 2));
if (!report.ok) process.exit(1);

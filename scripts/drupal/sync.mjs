import { CONTENT_TYPES, SYNC_GROUPS, SYNC_LANGS } from "./fields.mjs";
import { runSync } from "./engine.mjs";
import { argValue, hasFlag, parseTypes } from "./cli.mjs";

const group = argValue("--group") || "all";
const types = parseTypes(argValue("--type"), SYNC_GROUPS[group] || CONTENT_TYPES);
const langs = argValue("--lang") ? argValue("--lang").split(",") : SYNC_LANGS;
const mode = hasFlag("--full") ? "full" : hasFlag("--reconcile") ? "reconcile" : "incremental";

try {
  const result = await runSync({
    mode,
    group,
    types,
    langs,
    dryRun: hasFlag("--dry-run"),
    since: argValue("--since") || process.env.DRUPAL_SYNC_SINCE || "",
    deploy: hasFlag("--deploy") || process.env.RENDER_SYNC_DEPLOY === "true",
  });
  console.log(JSON.stringify({
    ok: result.ok,
    mode: result.mode,
    group: result.group,
    added: result.added,
    updated: result.updated,
    removed: result.removed,
    since: result.since || "",
    byType: result.byType || {},
    mediaRefreshed: result.mediaRefreshed,
    translations: result.translations,
    keptPrevious: result.keptPrevious,
    hasChanges: result.hasChanges,
    deploy: result.deploy,
    errors: result.errors,
    durationMs: result.durationMs,
  }, null, 2));
  if (!result.ok) process.exit(1);
} catch (error) {
  console.error(error.message);
  process.exit(error.code === "SYNC_LOCKED" ? 2 : 1);
}

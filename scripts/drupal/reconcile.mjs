import { CONTENT_TYPES, SYNC_LANGS } from "./fields.mjs";
import { runSync } from "./engine.mjs";
import { argValue, hasFlag, parseTypes } from "./cli.mjs";

const types = parseTypes(argValue("--type"), CONTENT_TYPES);
const langs = argValue("--lang") ? argValue("--lang").split(",") : SYNC_LANGS;

try {
  const result = await runSync({
    mode: "reconcile",
    group: "reconcile",
    types,
    langs,
    dryRun: hasFlag("--dry-run"),
    deploy: hasFlag("--deploy") || process.env.RENDER_SYNC_DEPLOY === "true",
  });
  console.log(JSON.stringify({
    ok: result.ok,
    added: result.added,
    updated: result.updated,
    removed: result.removed,
    keptPrevious: result.keptPrevious,
    errors: result.errors,
    durationMs: result.durationMs,
  }, null, 2));
  if (!result.ok) process.exit(1);
} catch (error) {
  console.error(error.message);
  process.exit(error.code === "SYNC_LOCKED" ? 2 : 1);
}

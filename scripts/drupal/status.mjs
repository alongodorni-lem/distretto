import { archiveStatus } from "./engine.mjs";
import { nextRuns } from "./state.mjs";

const status = await archiveStatus();
const next = nextRuns(status.state);
console.log(JSON.stringify({
  drupalOk: status.drupalOk,
  drupalError: status.drupalError,
  origin: status.origin,
  lastSuccessAt: status.state.lastSuccessAt || status.manifest.importedAt || "",
  lastAttemptAt: status.state.lastAttemptAt || "",
  lastDurationMs: status.state.lastDurationMs || 0,
  lastResult: status.state.lastResult || "",
  lastError: status.state.lastError || "",
  next,
  counts: status.counts,
  events: status.events,
  postgres: status.postgres,
  deployHookConfigured: status.deployHook,
}, null, 2));
if (!status.drupalOk) process.exit(1);

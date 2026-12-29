import { mkdir, readFile, writeFile } from "node:fs/promises";
import { eventStatus, romeToday } from "../lib/event-rules.mjs";
import { runSync } from "./engine.mjs";
import { hasFlag } from "./cli.mjs";

const skipFetch = hasFlag("--local-only");

if (!skipFetch) {
  try {
    const result = await runSync({
      mode: "incremental",
      group: "events",
      types: ["evento"],
      langs: ["it"],
      deploy: hasFlag("--deploy") || process.env.RENDER_SYNC_DEPLOY === "true",
    });
    if (!result.ok) {
      console.error("Sincronizzazione eventi incompleta: resta l'archivio precedente.");
    }
  } catch (error) {
    if (error.code === "SYNC_LOCKED") {
      console.error(error.message);
      process.exit(2);
    }
    console.error(`Drupal non aggiornato: ${error.message}. Classifico l'archivio locale.`);
  }
}

const today = romeToday();
const events = JSON.parse(await readFile("data/archive/evento.json", "utf8"));
const buckets = { ongoing: [], future: [], recent: [], expired: [], undated: [] };
for (const event of events) {
  const status = eventStatus(event.start && event.end ? { start: event.start, end: event.end } : null, today);
  buckets[status].push({ uuid: event.uuid, title: event.title, path: event.path, start: event.start, end: event.end, status });
}
await mkdir("data/logs", { recursive: true });
const summary = Object.fromEntries(Object.entries(buckets).map(([key, list]) => [key, list.length]));
await writeFile("data/logs/events.json", JSON.stringify({ today, summary, buckets }, null, 2));
console.log(JSON.stringify({ today, ...summary }));

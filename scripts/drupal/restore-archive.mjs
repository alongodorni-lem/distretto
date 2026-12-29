import { CONTENT_TYPES, SYNC_LANGS } from "./fields.mjs";
import { saveTypeArchive } from "../lib/archive-io.mjs";
import { loadRemoteArchive, loadRemoteState, postgresConfigured } from "./pg-store.mjs";
import { saveState } from "./state.mjs";

if (!postgresConfigured()) {
  console.log("DATABASE_URL assente: nessun ripristino PostgreSQL.");
  process.exit(0);
}

let restored = 0;
for (const lang of SYNC_LANGS) {
  for (const type of CONTENT_TYPES) {
    const items = await loadRemoteArchive(type, lang);
    if (Array.isArray(items) && items.length) {
      await saveTypeArchive(type, items, lang);
      restored += 1;
    }
  }
}
const state = await loadRemoteState();
if (state) await saveState(state);
console.log(`Ripristino PostgreSQL: ${restored} raccolte.`);

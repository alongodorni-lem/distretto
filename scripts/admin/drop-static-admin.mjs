import { rm } from "node:fs/promises";

if (process.env.LIVE_ADMIN_PROXY !== "true") {
  console.log("Admin statico conservato: LIVE_ADMIN_PROXY non attivo.");
  process.exit(0);
}

await rm("dist/admin", { recursive: true, force: true });
await rm("dist/admin.html", { force: true });
console.log("Admin statico rimosso da dist: /admin passa al servizio live.");

import { readFile } from "node:fs/promises";
import { PORTAL_PATHS } from "./portal-paths.mjs";

export async function loadMigratedPaths() {
  const migrated = new Set(PORTAL_PATHS);
  try {
    const archive = JSON.parse(await readFile("data/archive/urls.json", "utf8"));
    for (const item of archive) {
      if (item.path) migrated.add(item.path);
    }
  } catch {
    // L'archivio può mancare in un clone fresco: restano i percorsi del portale.
  }
  try {
    const generated = JSON.parse(await readFile("workers/migration-router/migrated-paths.json", "utf8"));
    for (const path of generated) migrated.add(path);
  } catch {
    // Il file viene generato dalla mappa di migrazione.
  }
  return migrated;
}

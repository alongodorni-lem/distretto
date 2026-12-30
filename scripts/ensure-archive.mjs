import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve("data/archive");
const required = {
  evento: 100,
  luogo: 50,
  percorso_outdoor: 10,
  struttura: 50,
  ispirazione: 1,
  ricetta: 1,
  prodotto_enogastronomico: 1,
};

function count(type) {
  const file = path.join(root, `${type}.json`);
  if (!existsSync(file)) return 0;
  try {
    const items = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(items) ? items.length : 0;
  } catch {
    return 0;
  }
}

function archiveReady() {
  return Object.entries(required).every(([type, min]) => count(type) >= min);
}

function categoriesReady() {
  const types = ["luogo", "percorso_outdoor", "ricetta", "prodotto_enogastronomico"];
  return types.every((type) => {
    const file = path.join(root, `${type}.json`);
    if (!existsSync(file)) return false;
    try {
      const items = JSON.parse(readFileSync(file, "utf8"));
      return Array.isArray(items) && items.length > 0 && items.every((item) => Object.prototype.hasOwnProperty.call(item, "drupalSubcategory"));
    } catch {
      return false;
    }
  });
}

function run(script) {
  const result = spawnSync(process.execPath, [script], { stdio: "inherit" });
  if (result.status) process.exit(result.status || 1);
}

if (process.env.DATABASE_URL) {
  const restore = spawnSync(process.execPath, ["scripts/drupal/restore-archive.mjs"], { stdio: "inherit" });
  if (restore.status) console.warn("Ripristino PostgreSQL non riuscito: proseguo con archivio locale o import.");
}

if (!archiveReady()) {
  console.log("Archivio Drupal assente o incompleto: importo i contenuti.");
  run("scripts/drupal/import.mjs");
} else if (process.env.DRUPAL_SYNC_SINCE) {
  console.log(`Archivio presente: sincronizzo i contenuti creati o modificati dal ${process.env.DRUPAL_SYNC_SINCE}.`);
  const sync = spawnSync(process.execPath, ["scripts/drupal/sync.mjs", `--since=${process.env.DRUPAL_SYNC_SINCE}`], { stdio: "inherit" });
  if (sync.status) process.exit(sync.status || 1);
} else if (!categoriesReady()) {
  console.log("Categorie Drupal assenti: riallineo luoghi, percorsi e sapori.");
  for (const type of ["categoria", "sottocategoria", "luogo", "percorso_outdoor", "ricetta", "prodotto_enogastronomico", "ispirazione"]) {
    const result = spawnSync(process.execPath, ["scripts/drupal/import.mjs", `--type=${type}`], { stdio: "inherit" });
    if (result.status) process.exit(result.status || 1);
  }
}

if (!archiveReady()) {
  const summary = Object.keys(required).map((type) => `${type}=${count(type)}`).join(", ");
  console.error(`Archivio Drupal incompleto dopo l'import: ${summary}`);
  process.exit(1);
}

const atMenuArchive = path.join(root, "amministrazione-trasparente-menu.json");
const atMenuSnapshot = path.resolve("src/data/at-menu.json");
if (!existsSync(atMenuArchive) && !existsSync(atMenuSnapshot)) {
  console.log("Menu Amministrazione trasparente assente: importo le voci da Drupal.");
  run("scripts/drupal/import-at-menu.mjs");
}

if (process.env.RENDER) {
  const bollettini = spawnSync(process.execPath, ["scripts/refresh-bollettini.mjs"], { stdio: "inherit" });
  if (bollettini.status) console.warn("Bollettini non aggiornati; resta lo snapshot in public/bollettini.json.");
}

console.log(`Archivio pronto: ${Object.keys(required).map((type) => `${type}=${count(type)}`).join(", ")}`);

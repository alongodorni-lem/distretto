import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { drupalOrigin, paginate } from "./client.mjs";
import { CONTENT_TYPES, queryFor } from "./fields.mjs";
import { indexIncluded, normalize } from "./normalize.mjs";
import { attachDrupalCategories } from "./categories.mjs";
import { mergeDrupalItem } from "./preserve.mjs";
import { loadState, saveState } from "./state.mjs";

const root = path.resolve("data/archive");
const args = new Set(process.argv.slice(2));
const sample = args.has("--sample");
const sync = args.has("--sync");
const lang = valueOf("--lang") || "it";
const onlyType = valueOf("--type");
const onlyUuid = valueOf("--uuid");
const limit = Number(valueOf("--limit") || (sample ? 8 : 0));

function valueOf(flag) {
  const hit = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : "";
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function importType(type, previous) {
  const query = queryFor(type);
  const params = new URLSearchParams();
  params.set("page[limit]", sample || limit ? String(Math.min(limit || 8, 50)) : "50");
  params.set(`fields[node--${type}]`, query.fields);
  if (query.include) params.set("include", query.include);
  params.set("filter[langcode]", lang);
  if (onlyUuid) params.set("filter[id]", onlyUuid);
  if (type === "evento" && sample) {
    params.set("filter[fine][condition][path]", "field_data_evento.end_value");
    params.set("filter[fine][condition][operator]", ">=");
    params.set("filter[fine][condition][value]", "2026-11-28");
    params.set("sort", "field_data_evento.value");
  }

  const collected = [];
  const errors = [];
  let pages = 0;
  try {
    for await (const payload of paginate(`/it/jsonapi/node/${type}?${params}`)) {
      pages += 1;
      const included = indexIncluded(payload.included);
      for (const node of payload.data || []) {
        if (node.attributes?.status === false) continue;
        collected.push(normalize(type, node, included, lang));
        if (limit && collected.length >= limit) break;
      }
      if (limit && collected.length >= limit) break;
      if (sample && pages >= 1) break;
    }
  } catch (error) {
    errors.push({ type, message: error.message });
    if (previous?.length) return { items: previous, errors, keptPrevious: true };
  }

  if (!collected.length && previous?.length && !sample && !limit && !onlyUuid) {
    errors.push({ type, message: "Raccolta vuota: archivio precedente conservato" });
    return { items: previous, errors, keptPrevious: true };
  }

  if (sync && previous?.length) {
    const byId = new Map(previous.map((item) => [item.uuid, item]));
    for (const item of collected) byId.set(item.uuid, mergeDrupalItem(byId.get(item.uuid), item));
    return { items: [...byId.values()], errors, keptPrevious: false };
  }
  if (previous?.length) {
    const previousById = new Map(previous.map((item) => [item.uuid, item]));
    return {
      items: collected.map((item) => mergeDrupalItem(previousById.get(item.uuid), item)),
      errors,
      keptPrevious: false,
    };
  }
  return { items: collected, errors, keptPrevious: false };
}

async function main() {
  await mkdir(root, { recursive: true });
  await mkdir(path.resolve("data/logs"), { recursive: true });
  const types = onlyType ? [onlyType] : CONTENT_TYPES;
  const previousManifest = await readJson(path.join(root, "manifest.json"), { types: {} });
  const manifest = {
    importedAt: new Date().toISOString(),
    lang,
    sample,
    origin: drupalOrigin(),
    types: { ...(previousManifest.types || {}) },
    errors: [],
  };

  for (const type of types) {
    const file = path.join(root, `${type}.json`);
    const previous = await readJson(file, []);
    process.stdout.write(`Import ${type}...\n`);
    const result = await importType(type, previous);
    if (!result.keptPrevious) {
      const tmp = `${file}.tmp`;
      await writeFile(tmp, JSON.stringify(result.items));
      await writeFile(file, JSON.stringify(result.items));
    }
    manifest.types[type] = {
      count: result.items.length,
      keptPrevious: result.keptPrevious,
    };
    manifest.errors.push(...result.errors);
    process.stdout.write(`  ${result.items.length} contenuti${result.errors.length ? `, errori ${result.errors.length}` : ""}\n`);
  }

  await attachDrupalCategories();

  if (!sample && (!onlyType || onlyType === "amministrazione_trasparente")) {
    const { spawnSync } = await import("node:child_process");
    const menuImport = spawnSync(process.execPath, ["scripts/drupal/import-at-menu.mjs"], { stdio: "inherit" });
    if (menuImport.status) manifest.errors.push({ type: "amministrazione_trasparente_menu", message: "Import menu non riuscito" });
  }

  const all = [];
  for (const type of CONTENT_TYPES) {
    const items = await readJson(path.join(root, `${type}.json`), []);
    all.push(...items);
  }
  const urls = all
    .filter((item) => item.path)
    .map((item) => ({ path: item.path, uuid: item.uuid, type: item.type, lang: item.lang, title: item.title }));
  await writeFile(path.join(root, "urls.json"), JSON.stringify(urls));
  await writeFile(path.join(root, "manifest.json"), JSON.stringify(manifest, null, 2));
  await writeFile(path.resolve("data/logs/last-import.json"), JSON.stringify(manifest, null, 2));
  if (!sample && !manifest.errors.length) {
    const state = await loadState();
    state.lastSuccessAt = manifest.importedAt;
    state.lastMode = "import";
    state.lastResult = "ok";
    await saveState(state);
  }
  console.log(`Totale archivio: ${all.length}`);

  if (!sample && !onlyType && !onlyUuid && !limit) {
    const required = {
      evento: 100,
      luogo: 50,
      percorso_outdoor: 10,
      struttura: 50,
      ispirazione: 1,
      ricetta: 1,
      prodotto_enogastronomico: 1,
    };
    const missing = Object.entries(required).filter(([type, min]) => (manifest.types[type]?.count || 0) < min);
    if (missing.length) {
      console.error(`Import incompleto: ${missing.map(([type]) => `${type}=${manifest.types[type]?.count || 0}`).join(", ")}`);
      process.exit(1);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { seasonsFromDrupal, territoryFromNames } from "../lib/classify.mjs";
import { eventStatus, normalizeRange, romeToday } from "../lib/event-rules.mjs";
import { drupalOrigin, paginate } from "./client.mjs";
import { CONTENT_TYPES, queryFor } from "./fields.mjs";
import { decodeHtmlEntities } from "../lib/html-entities.mjs";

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

function stripHtml(html) {
  return decodeHtmlEntities(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function absoluteUrl(url) {
  if (!url) return "";
  if (typeof url === "object") return absoluteUrl(url.uri || url.url || "");
  if (typeof url !== "string") return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return drupalOrigin() + url;
  return "";
}

function linkValue(field) {
  if (!field) return "";
  if (typeof field === "string") return absoluteUrl(field);
  if (field.uri) return field.uri.replace(/^internal:/, drupalOrigin());
  return "";
}

function publicPath(alias, langcode, nid) {
  const prefix = `/${langcode || "it"}`;
  if (alias && alias.startsWith("/")) {
    if (alias === prefix || alias.startsWith(`${prefix}/`)) return alias;
    return `${prefix}${alias}`;
  }
  return nid ? `${prefix}/node/${nid}` : "";
}

function indexIncluded(included = []) {
  const map = new Map();
  for (const item of included) map.set(item.id, item);
  return map;
}

function relatedNames(rel, included) {
  const data = rel?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list
    .map((ref) => decodeHtmlEntities(included.get(ref.id)?.attributes?.name || ""))
    .filter(Boolean);
}

function relatedLabels(rel, included) {
  const data = rel?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list
    .map((ref) => {
      const attrs = included.get(ref.id)?.attributes || {};
      return decodeHtmlEntities(attrs.name || attrs.title || "");
    })
    .filter(Boolean);
}

function relatedIds(rel) {
  const data = rel?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list.map((ref) => ref.id).filter(Boolean);
}

function relatedFiles(rel, included) {
  const data = rel?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list
    .map((ref) => {
      const file = included.get(ref.id);
      const url = absoluteUrl(file?.attributes?.uri?.url || "");
      if (!url) return null;
      return { url, alt: decodeHtmlEntities(ref.meta?.alt || file?.attributes?.filename || "") };
    })
    .filter(Boolean);
}

function metaContent(metatag, name) {
  if (!Array.isArray(metatag)) return "";
  const hit = metatag.find((tag) => tag?.attributes?.name === name || tag?.attributes?.property === name);
  return hit?.attributes?.content || "";
}

function normalize(type, node, included) {
  const attrs = node.attributes || {};
  const rels = node.relationships || {};
  const langcode = attrs.langcode || lang;
  const comuni = relatedNames(rels.field_comuni, included);
  const localita = relatedNames(rels.field_localita, included);
  const drupalCategory = relatedLabels(rels.field_categoria, included)[0] || "";
  const drupalSubcategory = relatedLabels(rels.field_sottocategoria, included)[0] || "";
  const seasonNames = relatedNames(rels.field_stagione, included);
  const categories = [
    drupalCategory,
    drupalSubcategory,
    ...relatedNames(rels.field_tipologia_luogo, included),
    ...relatedNames(rels.field_tipologia_struttura, included),
    ...seasonNames,
  ].filter(Boolean);
  const typology = relatedNames(rels.field_tipologia_struttura, included)[0] || "";
  const quality = relatedNames(rels.field_qualita_struttura, included)[0] || "";
  const services = [
    ...relatedNames(rels.field_servizi_struttura, included),
    attrs.field_disabili ? "Accesso disabili" : "",
    attrs.field_centro_benessere ? "Centro benessere" : "",
    attrs.field_piscina ? "Piscina" : "",
    attrs.field_sala_congressi ? "Sala congressi" : "",
    attrs.field_animali_ammessi ? "Animali ammessi" : "",
  ].filter(Boolean);
  const preview = relatedFiles(rels.field_preview, included)[0] || relatedFiles(rels.field_foto, included)[0] || relatedFiles(rels.field_allegati, included)[0] || null;
  const gallery = [...relatedFiles(rels.field_foto, included), ...relatedFiles(rels.field_allegati, included)];
  const remoteImage = absoluteUrl(attrs.field_remote_image || "");
  const bodyHtml = attrs.body?.processed || attrs.body?.value || "";
  const range = type === "evento" ? normalizeRange(attrs.field_data_evento) : null;
  const links = [
    linkValue(attrs.field_sito_web),
    linkValue(attrs.field_link_prenota),
  ].filter(Boolean);
  return {
    uuid: node.id,
    nid: attrs.drupal_internal__nid || null,
    type,
    lang: langcode,
    title: decodeHtmlEntities(attrs.title || ""),
    alias: attrs.path?.alias || "",
    path: publicPath(attrs.path?.alias, langcode, attrs.drupal_internal__nid),
    status: attrs.status !== false,
    changed: attrs.changed?.value || attrs.changed || "",
    summary: stripHtml(bodyHtml).slice(0, 280),
    bodyHtml,
    image: preview?.url || remoteImage || gallery[0]?.url || "",
    imageAlt: decodeHtmlEntities(preview?.alt || attrs.title || ""),
    gallery,
    start: range?.start || "",
    end: range?.end || "",
    eventStatus: type === "evento" ? eventStatus(range, romeToday()) : "",
    place: decodeHtmlEntities(attrs.field_luogo || ""),
    comuni,
    comune: comuni[0] || attrs.field_indirizzo?.locality || "",
    localita,
    territory: territoryFromNames([...localita, ...comuni]),
    categories,
    drupalCategory,
    drupalSubcategory,
    drupalSubcategories: drupalSubcategory ? [drupalSubcategory] : [],
    experienceIds: relatedIds(rels.field_esperienze),
    typology,
    quality,
    services: [...new Set(services)],
    organizer: decodeHtmlEntities(attrs.field_organizzatore || ""),
    hours: decodeHtmlEntities(attrs.field_orari || ""),
    address: attrs.field_indirizzo || null,
    geo: attrs.field_geolocation
      ? { lat: attrs.field_geolocation.lat, lng: attrs.field_geolocation.lng }
      : null,
    links,
    bookingUrl: linkValue(attrs.field_link_prenota),
    website: linkValue(attrs.field_sito_web),
    phone: attrs.field_telefono || "",
    email: Array.isArray(attrs.field_email) ? attrs.field_email[0] || "" : attrs.field_email || "",
    seoTitle: decodeHtmlEntities(metaContent(attrs.metatag, "title") || attrs.title || ""),
    seoDescription: decodeHtmlEntities(metaContent(attrs.metatag, "description") || "") || stripHtml(bodyHtml).slice(0, 160),
    interests: [],
    seasons: seasonsFromDrupal(seasonNames),
    classificationSource: "drupal",
  };
}

function aliasOf(item) {
  return item.alias || String(item.path || "").replace(/^\/it/, "") || "";
}

function categoryFromAlias(alias, categories, subcategories) {
  const subcategory = [...subcategories]
    .sort((a, b) => aliasOf(b).length - aliasOf(a).length)
    .find((item) => alias === aliasOf(item) || alias.startsWith(`${aliasOf(item)}/`));
  const category = [...categories]
    .sort((a, b) => aliasOf(b).length - aliasOf(a).length)
    .find((item) => alias === aliasOf(item) || alias.startsWith(`${aliasOf(item)}/`));
  return {
    drupalCategory: category?.title || "",
    drupalSubcategory: subcategory?.title || "",
  };
}

async function attachDrupalCategories() {
  const categories = await readJson(path.join(root, "categoria.json"), []);
  const subcategories = await readJson(path.join(root, "sottocategoria.json"), []);
  const categorizedTypes = ["luogo", "percorso_outdoor", "ricetta", "prodotto_enogastronomico"];
  const byId = new Map();

  for (const type of categorizedTypes) {
    const file = path.join(root, `${type}.json`);
    const items = await readJson(file, []);
    let changed = false;
    for (const item of items) {
      if (!item.drupalCategory || !item.drupalSubcategory) {
        const fromAlias = categoryFromAlias(aliasOf(item), categories, subcategories);
        item.drupalCategory = item.drupalCategory || fromAlias.drupalCategory;
        item.drupalSubcategory = item.drupalSubcategory || fromAlias.drupalSubcategory;
        changed = true;
      }
      item.drupalSubcategories = item.drupalSubcategory ? [item.drupalSubcategory] : [];
      item.interests = [];
      item.classificationSource = "drupal";
      byId.set(item.uuid, item);
      changed = true;
    }
    if (changed) await writeFile(file, JSON.stringify(items));
  }

  const ispirazioniFile = path.join(root, "ispirazione.json");
  const ispirazioni = await readJson(ispirazioniFile, []);
  for (const item of ispirazioni) {
    const linked = (item.experienceIds || []).map((id) => byId.get(id)).filter(Boolean);
    const cats = [...new Set(linked.map((entry) => entry.drupalCategory).filter(Boolean))];
    const counts = new Map();
    let categorized = 0;
    for (const entry of linked) {
      const sub = entry.drupalSubcategory;
      if (!sub) continue;
      categorized += 1;
      counts.set(sub, (counts.get(sub) || 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    const second = ranked[1]?.[1] || 0;
    const subs = top && top[1] > second && top[1] / categorized >= 0.5 ? [top[0]] : [];
    const seasonNames = linked.flatMap((entry) => {
      if ((entry.seasons || []).includes("all")) return ["Primavera", "Estate", "Autunno", "Inverno"];
      if ((entry.seasons || []).includes("winter") && (entry.seasons || []).includes("summer")) return ["Primavera", "Inverno"];
      if ((entry.seasons || []).includes("winter")) return ["Inverno"];
      if ((entry.seasons || []).includes("summer")) return ["Estate"];
      return [];
    });
    item.drupalCategory = cats.length === 1 ? cats[0] : "";
    item.drupalSubcategory = subs.length === 1 ? subs[0] : "";
    item.drupalSubcategories = subs;
    item.drupalCategories = cats;
    item.seasons = seasonNames.length ? seasonsFromDrupal(seasonNames) : ["all"];
    item.interests = [];
    item.classificationSource = "drupal";
  }
  if (ispirazioni.length) await writeFile(ispirazioniFile, JSON.stringify(ispirazioni));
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
        collected.push(normalize(type, node, included));
        if (limit && collected.length >= limit) break;
      }
      if (limit && collected.length >= limit) break;
      if (sample && pages >= 1) break;
    }
  } catch (error) {
    errors.push({ type, message: error.message });
    if (previous?.length) return { items: previous, errors, keptPrevious: true };
  }

  if (sync && previous?.length) {
    const byId = new Map(previous.map((item) => [item.uuid, item]));
    for (const item of collected) byId.set(item.uuid, item);
    return { items: [...byId.values()], errors, keptPrevious: false };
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

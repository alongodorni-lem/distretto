import { seasonsFromDrupal, territoryFromNames } from "../lib/classify.mjs";
import { eventStatus, normalizeRange, romeToday } from "../lib/event-rules.mjs";
import { decodeHtmlEntities } from "../lib/html-entities.mjs";
import { drupalOrigin } from "./client.mjs";

export function stripHtml(html) {
  return decodeHtmlEntities(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function absoluteUrl(url) {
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

export function publicPath(alias, langcode, nid) {
  const prefix = `/${langcode || "it"}`;
  if (alias && alias.startsWith("/")) {
    if (alias === prefix || alias.startsWith(`${prefix}/`)) return alias;
    return `${prefix}${alias}`;
  }
  return nid ? `${prefix}/node/${nid}` : "";
}

export function indexIncluded(included = []) {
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
      return {
        uuid: ref.id,
        url,
        alt: decodeHtmlEntities(ref.meta?.alt || file?.attributes?.filename || ""),
        filename: file?.attributes?.filename || "",
        changed: file?.attributes?.changed?.value || file?.attributes?.changed || "",
      };
    })
    .filter(Boolean);
}

function metaContent(metatag, name) {
  if (!Array.isArray(metatag)) return "";
  const hit = metatag.find((tag) => tag?.attributes?.name === name || tag?.attributes?.property === name);
  return hit?.attributes?.content || "";
}

export function changedValue(attrs) {
  return attrs?.changed?.value || attrs?.changed || "";
}

export function normalize(type, node, included, fallbackLang = "it") {
  const attrs = node.attributes || {};
  const rels = node.relationships || {};
  const langcode = attrs.langcode || fallbackLang;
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
    created: attrs.created || "",
    changed: changedValue(attrs),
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

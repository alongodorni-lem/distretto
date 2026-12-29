import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import bookingData from "../data/booking.json";
import { decodeHtmlEntities } from "./html";

export interface BookingInfo {
  visitUrl: string;
  bookingUrl: string;
  bookingEmail: string;
}

export interface ContentItem {
  uuid: string;
  nid: number | null;
  type: string;
  lang: string;
  title: string;
  alias: string;
  path: string;
  status: boolean;
  created?: string;
  changed: string;
  summary: string;
  bodyHtml: string;
  image: string;
  imageAlt: string;
  start: string;
  end: string;
  eventStatus: string;
  place: string;
  comuni: string[];
  comune: string;
  localita: string[];
  territory: string;
  categories: string[];
  drupalCategory?: string;
  drupalSubcategory?: string;
  drupalSubcategories?: string[];
  drupalCategories?: string[];
  experienceIds?: string[];
  typology?: string;
  quality?: string;
  services?: string[];
  organizer: string;
  hours: string;
  links: string[];
  bookingUrl: string;
  website: string;
  phone: string;
  email: string;
  address?: {
    country_code?: string | null;
    administrative_area?: string | null;
    locality?: string | null;
    postal_code?: string | null;
    address_line1?: string | null;
  } | string | null;
  seoTitle: string;
  seoDescription: string;
  interests?: string[];
  seasons: string[];
  classificationSource?: string;
  gallery?: Array<{ url: string; alt?: string } | string>;
  geo?: { lat: number; lng: number } | null;
}

export interface Socio {
  id: number;
  nome: string;
  comune: string | null;
  tipo: string;
  sito: string | null;
}

const root = path.resolve("data/archive");

const cache = new Map<string, unknown>();
const decodedTypes = new Map<string, ContentItem[]>();

function readJson<T>(file: string, fallback: T): T {
  if (cache.has(file)) return cache.get(file) as T;
  if (!existsSync(file)) return fallback;
  const value = JSON.parse(readFileSync(file, "utf8")) as T;
  cache.set(file, value);
  return value;
}

function decodeText(value: string | undefined) {
  return decodeHtmlEntities(value || "");
}

function decodeList(values: string[] | undefined) {
  return (values || []).map((value) => decodeHtmlEntities(value));
}

function decodeContentItem(item: ContentItem): ContentItem {
  return {
    ...item,
    title: decodeText(item.title),
    summary: decodeText(item.summary),
    imageAlt: decodeText(item.imageAlt),
    place: decodeText(item.place),
    comune: decodeText(item.comune),
    territory: decodeText(item.territory),
    organizer: decodeText(item.organizer),
    hours: decodeText(item.hours),
    seoTitle: decodeText(item.seoTitle),
    seoDescription: decodeText(item.seoDescription),
    typology: item.typology ? decodeText(item.typology) : item.typology,
    quality: item.quality ? decodeText(item.quality) : item.quality,
    drupalCategory: item.drupalCategory ? decodeText(item.drupalCategory) : item.drupalCategory,
    drupalSubcategory: item.drupalSubcategory ? decodeText(item.drupalSubcategory) : item.drupalSubcategory,
    comuni: decodeList(item.comuni),
    localita: decodeList(item.localita),
    categories: decodeList(item.categories),
    services: item.services ? decodeList(item.services) : item.services,
    drupalSubcategories: item.drupalSubcategories ? decodeList(item.drupalSubcategories) : item.drupalSubcategories,
    drupalCategories: item.drupalCategories ? decodeList(item.drupalCategories) : item.drupalCategories,
    gallery: item.gallery?.map((entry) => (typeof entry === "string" ? entry : { ...entry, alt: entry.alt ? decodeText(entry.alt) : entry.alt })),
  };
}

export function loadType(type: string): ContentItem[] {
  const cached = decodedTypes.get(type);
  if (cached) return cached;
  const items = readJson<ContentItem[]>(path.join(root, `${type}.json`), []).map(decodeContentItem);
  decodedTypes.set(type, items);
  return items;
}

const CONTENT_TYPES = [
  "evento",
  "luogo",
  "percorso_outdoor",
  "struttura",
  "ispirazione",
  "prodotto_enogastronomico",
  "ricetta",
  "webcam",
  "ebook",
  "article",
  "page",
  "categoria",
  "sottocategoria",
  "news_media_room",
  "foto_mediaroom",
  "video_mediaroom",
  "press_media_room",
  "monti_e_laghi_today",
  "amministrazione_trasparente",
];

export function loadAll(): ContentItem[] {
  return CONTENT_TYPES.flatMap((type) => loadType(type));
}

export function loadByPath(publicPath: string): ContentItem | undefined {
  return loadAll().find((item) => item.path === publicPath);
}

export function loadSoci(): Socio[] {
  return readJson<Socio[]>(path.resolve("data/source/soci.json"), []);
}

export function socioComune(comune: string, soci = loadSoci()) {
  const needle = comune.trim().toLowerCase();
  if (!needle) return undefined;
  return soci.find((socio) => socio.tipo === "Comune" && (socio.comune || "").toLowerCase() === needle);
}

export function comuneSocioLabel(socio?: Socio) {
  if (!socio) return "";
  return socio.nome.replace(/^Comune di\s+/i, "");
}

export function operatorSocio(socio?: Socio) {
  return socio && socio.tipo !== "Comune" ? socio : undefined;
}

export function bookingFor(uuid: string): BookingInfo | undefined {
  return (bookingData as Record<string, BookingInfo>)[uuid];
}

export function bookingPageUrl(...candidates: Array<string | undefined>) {
  for (const value of candidates) {
    const href = String(value || "").trim();
    if (/^https?:\/\//i.test(href) && !/distrettolaghi\.it/i.test(href)) return href;
  }
  return "";
}

export function siteHost(url: string) {
  const value = url.trim();
  if (!value) return "";
  try {
    const parsed = new URL(value.includes("://") ? value : `https://${value}`);
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function socioForWebsite(url: string, soci = loadSoci()) {
  const host = siteHost(url);
  if (!host) return undefined;
  return soci.find((socio) => socio.sito && siteHost(socio.sito) === host);
}

export function socioByName(nome: string, soci = loadSoci()) {
  const needle = nome.trim().toLowerCase();
  if (!needle) return undefined;
  return soci.find((socio) => socio.nome.trim().toLowerCase() === needle);
}

export function romeToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function eventBucket(item: ContentItem, today = romeToday()) {
  if (item.type !== "evento") return "";
  if (!item.start || !item.end) return "undated";
  if (item.start <= today && today <= item.end) return "ongoing";
  if (item.start > today) return "future";
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() - 30);
  const cutoff = limit.toISOString().slice(0, 10);
  if (item.end >= cutoff) return "recent";
  return "expired";
}

export function eventDurationDays(item: Pick<ContentItem, "start" | "end">) {
  if (!item.start || !item.end) return 0;
  const start = Date.parse(`${item.start}T00:00:00Z`);
  const end = Date.parse(`${item.end}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.round((end - start) / 86400000) + 1;
}

export function isLongEvent(item: Pick<ContentItem, "type" | "start" | "end">) {
  return item.type === "evento" && eventDurationDays(item) > 10;
}

export function sortEventsByDate<T extends Pick<ContentItem, "start" | "end" | "title">>(items: T[]) {
  return [...items].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title, "it"));
}

export function splitEvents<T extends Pick<ContentItem, "type" | "start" | "end" | "title">>(items: T[]) {
  const sorted = sortEventsByDate(items);
  return {
    short: sorted.filter((item) => !isLongEvent(item)),
    long: sorted.filter((item) => isLongEvent(item)),
  };
}

export function listedEvents(items = loadType("evento")) {
  return sortEventsByDate(
    items.filter((item) => {
      const bucket = eventBucket(item);
      return bucket === "ongoing" || bucket === "future";
    }),
  );
}

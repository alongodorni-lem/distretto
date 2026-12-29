import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ARCHIVE_ROOT, SOURCE_ROOT, readJson } from "../lib/archive-io.mjs";

export const PROTECTED_SOURCE_FILES = [
  path.join(SOURCE_ROOT, "soci.json"),
  path.join(SOURCE_ROOT, "segnalazioni.json"),
  path.join(SOURCE_ROOT, "tipi.json"),
  path.resolve("src/data/booking.json"),
  path.resolve("src/data/promo-soci.ts"),
];

const CUSTOM_KEYS = [
  "interests",
  "editorial",
  "highlight",
  "featured",
  "aiClassification",
  "aiValidated",
  "manualSoci",
  "metadata",
  "notes",
  "customSeasons",
];

export function isCustomClassification(item) {
  const source = String(item?.classificationSource || "");
  return Boolean(source && source !== "drupal");
}

export function mergeDrupalItem(previous, incoming) {
  if (!previous) return incoming;
  const merged = { ...incoming };
  if (isCustomClassification(previous)) {
    merged.seasons = previous.seasons;
    merged.classificationSource = previous.classificationSource;
    merged.interests = previous.interests;
    if (previous.drupalCategory && previous.classificationSource === "manuale") {
      merged.drupalCategory = previous.drupalCategory;
      merged.drupalSubcategory = previous.drupalSubcategory;
      merged.drupalSubcategories = previous.drupalSubcategories;
    }
  } else if (Array.isArray(previous.interests) && previous.interests.length && previous.classificationSource !== "drupal") {
    merged.interests = previous.interests;
  }
  for (const key of CUSTOM_KEYS) {
    if (previous[key] !== undefined && (isCustomClassification(previous) || key !== "interests")) {
      if (key === "interests" && !isCustomClassification(previous) && previous.classificationSource === "drupal") continue;
      merged[key] = previous[key];
    }
  }
  for (const [key, value] of Object.entries(previous)) {
    if (!(key in merged)) merged[key] = value;
  }
  return merged;
}

export async function loadOverrides() {
  return readJson(path.join(ARCHIVE_ROOT, "overrides.json"), { items: {}, highlights: [], seasons: {}, metadata: {} });
}

export function applyOverrides(item, overrides) {
  const extra = overrides?.items?.[item.uuid];
  if (!extra) return item;
  return mergeDrupalItem({ ...item, ...extra, classificationSource: extra.classificationSource || item.classificationSource }, item);
}

export async function hashFile(file) {
  try {
    const buf = await readFile(file);
    return createHash("sha256").update(buf).digest("hex");
  } catch {
    return "";
  }
}

export async function snapshotProtectedFiles() {
  const hashes = {};
  for (const file of PROTECTED_SOURCE_FILES) hashes[file] = await hashFile(file);
  hashes[path.join(ARCHIVE_ROOT, "overrides.json")] = await hashFile(path.join(ARCHIVE_ROOT, "overrides.json"));
  return hashes;
}

export async function assertProtectedUnchanged(before) {
  const after = await snapshotProtectedFiles();
  const changed = Object.keys(before).filter((file) => before[file] !== after[file]);
  if (changed.length) {
    throw new Error(`Sincronizzazione ha modificato file protetti: ${changed.join(", ")}`);
  }
}

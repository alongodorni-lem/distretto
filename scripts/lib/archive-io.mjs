import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

export const ARCHIVE_ROOT = path.resolve("data/archive");
export const LOG_ROOT = path.resolve("data/logs");
export const SOURCE_ROOT = path.resolve("data/source");

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

export async function writeJsonAtomic(file, value, pretty = false) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const body = pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value);
  await writeFile(tmp, body);
  await rename(tmp, file);
}

export function archiveFile(type, lang = "it") {
  if (!lang || lang === "it") return path.join(ARCHIVE_ROOT, `${type}.json`);
  return path.join(ARCHIVE_ROOT, "i18n", lang, `${type}.json`);
}

export async function loadTypeArchive(type, lang = "it") {
  return readJson(archiveFile(type, lang), []);
}

export async function saveTypeArchive(type, items, lang = "it") {
  if (!Array.isArray(items)) throw new Error(`Archivio ${type}/${lang} non è un elenco`);
  await writeJsonAtomic(archiveFile(type, lang), items);
}

export function fileExists(file) {
  return existsSync(file);
}

export async function ensureDirs() {
  await mkdir(ARCHIVE_ROOT, { recursive: true });
  await mkdir(LOG_ROOT, { recursive: true });
  await mkdir(path.join(ARCHIVE_ROOT, "i18n"), { recursive: true });
}

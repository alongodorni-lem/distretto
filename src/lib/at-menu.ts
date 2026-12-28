import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export interface AtMenuItem {
  title: string;
  href: string;
  children: AtMenuItem[];
}

interface AtMenuFile {
  items?: AtMenuItem[];
}

const candidates = [
  path.resolve("data/archive/amministrazione-trasparente-menu.json"),
  path.resolve("src/data/at-menu.json"),
];

function readMenuFile(file: string): AtMenuItem[] {
  if (!existsSync(file)) return [];
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as AtMenuFile | AtMenuItem[];
    if (Array.isArray(value)) return value;
    return Array.isArray(value.items) ? value.items : [];
  } catch {
    return [];
  }
}

export function loadAtMenu(): AtMenuItem[] {
  for (const file of candidates) {
    const items = readMenuFile(file);
    if (items.length) return items;
  }
  return [];
}

export function isAtPath(publicPath: string) {
  return publicPath === "/it/amministrazione-trasparente" || publicPath.startsWith("/it/amministrazione-trasparente/");
}

export function atMenuTrail(items: AtMenuItem[], currentPath: string): boolean {
  return items.some((item) => item.href === currentPath || atMenuTrail(item.children || [], currentPath));
}

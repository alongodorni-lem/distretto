import { open, readFile, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { ARCHIVE_ROOT, LOG_ROOT, ensureDirs } from "../lib/archive-io.mjs";

const LOCK_FILE = path.join(ARCHIVE_ROOT, "sync.lock");
const STALE_MS = 2 * 60 * 60 * 1000;

function pidAlive(pid) {
  if (!pid || !Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function readLock() {
  if (!existsSync(LOCK_FILE)) return null;
  try {
    return JSON.parse(await readFile(LOCK_FILE, "utf8"));
  } catch {
    return { stale: true };
  }
}

export async function acquireLock(owner = "sync") {
  await ensureDirs();
  const current = await readLock();
  if (current?.pid && pidAlive(current.pid) && Date.now() - Date.parse(current.startedAt || 0) < STALE_MS) {
    const error = new Error(`Sincronizzazione già in corso (${current.owner || "sync"}, pid ${current.pid})`);
    error.code = "SYNC_LOCKED";
    throw error;
  }
  if (existsSync(LOCK_FILE)) {
    try { await unlink(LOCK_FILE); } catch { /* lock residuo */ }
  }
  const payload = { pid: process.pid, owner, startedAt: new Date().toISOString() };
  const handle = await open(LOCK_FILE, "wx");
  await handle.writeFile(JSON.stringify(payload));
  await handle.close();
  await writeFile(path.join(LOG_ROOT, "sync.lock.json"), JSON.stringify(payload, null, 2));
  return payload;
}

export async function releaseLock() {
  try {
    const current = await readLock();
    if (!current || current.pid === process.pid) await unlink(LOCK_FILE);
  } catch {
    /* ignore */
  }
}

export function lockPath() {
  return LOCK_FILE;
}

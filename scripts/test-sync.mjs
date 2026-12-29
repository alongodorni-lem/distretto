import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { mergeDrupalItem } from "./drupal/preserve.mjs";
import { acquireLock, releaseLock } from "./drupal/lock.mjs";

const root = process.cwd();

async function sha(file) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

function run(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

const previous = {
  uuid: "abc",
  title: "Drupal",
  seasons: ["winter"],
  classificationSource: "validata",
  interests: ["terme"],
  editorial: true,
};
const incoming = {
  uuid: "abc",
  title: "Drupal aggiornato",
  seasons: ["summer"],
  classificationSource: "drupal",
  interests: [],
};
const merged = mergeDrupalItem(previous, incoming);
assert.equal(merged.title, "Drupal aggiornato");
assert.deepEqual(merged.seasons, ["winter"]);
assert.equal(merged.classificationSource, "validata");
assert.deepEqual(merged.interests, ["terme"]);
assert.equal(merged.editorial, true);

const sociBefore = await sha("data/source/soci.json");
const segnalazioniBefore = await sha("data/source/segnalazioni.json");
const bookingBefore = await sha("src/data/booking.json");
const eventoFile = "data/archive/evento.json";
assert.equal(existsSync(eventoFile), true);
const eventiBefore = JSON.parse(await readFile(eventoFile, "utf8"));
assert.ok(eventiBefore.length > 100);

await mkdir("data/archive", { recursive: true });
await acquireLock("test-lock");
let overlapBlocked = false;
try {
  await acquireLock("test-lock-2");
} catch (error) {
  overlapBlocked = error.code === "SYNC_LOCKED";
}
assert.equal(overlapBlocked, true);
const overlap = run(["scripts/drupal/sync.mjs", "--type=categoria", "--lang=it"]);
assert.equal(overlap.status, 2);
await releaseLock();

const failed = run(["scripts/drupal/sync.mjs", "--type=categoria", "--lang=it"], {
  DRUPAL_BASE_URL: "http://127.0.0.1:9",
  DRUPAL_ORIGIN: "http://127.0.0.1:9",
});
assert.notEqual(failed.status, 0);
const eventiAfterFail = JSON.parse(await readFile(eventoFile, "utf8"));
assert.equal(eventiAfterFail.length, eventiBefore.length);
const categoriaAfterFail = JSON.parse(await readFile("data/archive/categoria.json", "utf8"));
assert.ok(categoriaAfterFail.length > 0);

assert.equal(await sha("data/source/soci.json"), sociBefore);
assert.equal(await sha("data/source/segnalazioni.json"), segnalazioniBefore);
assert.equal(await sha("src/data/booking.json"), bookingBefore);

const admin = spawn(process.execPath, ["scripts/admin-server.mjs"], {
  cwd: root,
  env: { ...process.env, ADMIN_PASSWORD: "test-password-locale", ADMIN_PORT: "4331", ADMIN_HOST: "127.0.0.1" },
  stdio: ["ignore", "pipe", "pipe"],
});
await new Promise((resolve) => setTimeout(resolve, 4000));
const unauth = await fetch("http://127.0.0.1:4331/riservato");
assert.equal(unauth.status, 200);
const loginHtml = await unauth.text();
assert.match(loginHtml, /Password/);
assert.doesNotMatch(loginHtml, /Aggiorna adesso/);
const wrong = await fetch("http://127.0.0.1:4331/riservato", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: "password=sbagliata",
  redirect: "manual",
});
assert.equal(wrong.status, 401);
const login = await fetch("http://127.0.0.1:4331/riservato", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: "password=test-password-locale",
  redirect: "manual",
});
assert.equal(login.status, 302);
const cookie = login.headers.get("set-cookie") || "";
assert.match(cookie, /admin_session=/);
const auth = await fetch("http://127.0.0.1:4331/riservato", { headers: { cookie: cookie.split(";")[0] } });
assert.equal(auth.status, 200);
const html = await auth.text();
assert.match(html, /Stato collegamento Drupal/);
assert.match(html, /Aggiorna adesso/);
assert.match(html, /Comuni soci/);
assert.doesNotMatch(html, /RENDER_DEPLOY_HOOK/);
assert.doesNotMatch(html, /Regione Piemonte<\/td>/);
const hidden = await fetch("http://127.0.0.1:4331/api/import");
assert.equal(hidden.status, 404);
const unauthAction = await fetch("http://127.0.0.1:4331/riservato/azione", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: "azione=sync",
});
assert.equal(unauthAction.status, 401);
admin.kill();

const publicCandidates = [
  "https://distretto.onrender.com/api/import",
  "https://distretto.onrender.com/api/sync",
  "https://distretto.onrender.com/riservato/azione",
];
for (const url of publicCandidates) {
  try {
    const response = await fetch(url, { redirect: "manual" });
    assert.notEqual(response.status, 200, `${url} non deve esporre azioni di import o deploy`);
  } catch {
    // preview locale può essere spenta
  }
}

try {
  const adminOnline = await fetch("https://distretto.onrender.com/admin", { redirect: "manual" });
  if (adminOnline.status === 200) {
    const adminHtml = await adminOnline.text();
    assert.match(adminHtml, /Password/);
    assert.doesNotMatch(adminHtml, /Comuni soci/);
    assert.doesNotMatch(adminHtml, /Comune di Crodo/);
    assert.doesNotMatch(adminHtml, /Aggiorna adesso/);
  }
} catch {
  // il sito online può non essere raggiungibile in locale
}

console.log("test sync superati");

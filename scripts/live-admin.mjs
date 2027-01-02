import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { triggerDeployHook } from "./drupal/deploy-hook.mjs";
import { buildAdminReport } from "./admin/report.mjs";
import { dashboardBody, escapeHtml, formatRome, loginPage, page, syncReportHtml } from "./admin/html.mjs";

await loadEnvFile();

const port = Number(process.env.PORT || process.env.ADMIN_PORT || 4330);
const host = process.env.ADMIN_HOST || "0.0.0.0";
const password = process.env.ADMIN_PASSWORD || "";
const fallbackSince = "2026-12-25T00:00:00+01:00";
const sessions = new Map();
const SESSION_MS = 12 * 60 * 60 * 1000;
let running = false;
let job = { status: "idle", kind: "sync" };

if (!password) {
  console.error("ADMIN_PASSWORD mancante.");
  process.exit(1);
}

async function loadEnvFile() {
  try {
    const text = await readFile(".env", "utf8");
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // .env facoltativo
  }
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest();
}

function passwordOk(candidate) {
  return timingSafeEqual(sha256(candidate), sha256(password));
}

function parseCookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const eq = part.indexOf("=");
        return eq === -1 ? [part, ""] : [part.slice(0, eq), decodeURIComponent(part.slice(eq + 1))];
      }),
  );
}

function currentSession(req) {
  const id = parseCookies(req).admin_session;
  if (!id) return null;
  const session = sessions.get(id);
  if (!session || session.expires < Date.now()) {
    if (id) sessions.delete(id);
    return null;
  }
  return session;
}

function createSession() {
  const id = randomBytes(24).toString("hex");
  sessions.set(id, { expires: Date.now() + SESSION_MS });
  return id;
}

function headers(extra = {}) {
  return {
    "content-type": "text/html; charset=utf-8",
    "x-robots-tag": "noindex, nofollow",
    "cache-control": "no-store",
    ...extra,
  };
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function cookie(session) {
  const secure = process.env.RENDER ? "; Secure" : "";
  return `admin_session=${session}; HttpOnly; SameSite=Lax; Path=/;${secure}`;
}

function readJsonFile(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function lastUpdateAt() {
  const state = readJsonFile(path.join("data/archive", "sync-state.json"));
  const manifest = readJsonFile(path.join("data/archive", "manifest.json"));
  return state.lastSuccessAt || manifest.importedAt || fallbackSince;
}

function archiveReady() {
  const required = { evento: 100, luogo: 50, struttura: 50 };
  return Object.entries(required).every(([type, min]) => {
    const file = path.join("data/archive", `${type}.json`);
    if (!existsSync(file)) return false;
    try {
      const items = JSON.parse(readFileSync(file, "utf8"));
      return Array.isArray(items) && items.length >= min;
    } catch {
      return false;
    }
  });
}

function runNode(script, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (code) => resolve({ code, out }));
  });
}

function parseSyncResult(text) {
  const start = String(text || "").indexOf("{");
  const end = String(text || "").lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(String(text).slice(start, end + 1));
  } catch {
    return null;
  }
}

function json(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "x-robots-tag": "noindex, nofollow",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function wantsJson(req) {
  return String(req.headers.accept || "").includes("application/json");
}

async function runSocialUpdate() {
  running = true;
  job = { status: "running", kind: "social", startedAt: new Date().toISOString() };
  try {
    const refresh = await runNode("scripts/admin/refresh-social.mjs", ["--days=30"]);
    if (refresh.code !== 0) throw new Error(refresh.out || "Aggiornamento social non riuscito");
    const result = parseSyncResult(refresh.out) || {};
    job = {
      status: "done",
      kind: "social",
      finishedAt: new Date().toISOString(),
      message: `Contenuti social aggiornati: Facebook ${result.facebook || 0}, Instagram ${result.instagram || 0}.`,
      result,
    };
  } catch (error) {
    job = {
      status: "error",
      kind: "social",
      finishedAt: new Date().toISOString(),
      message: error.message || "Aggiornamento social non riuscito.",
    };
  } finally {
    running = false;
  }
}

async function runSocialCron() {
  if (running) return;
  await runNode("scripts/admin/cron-social.mjs");
}

async function runUpdate() {
  running = true;
  job = { status: "running", kind: "sync", startedAt: new Date().toISOString() };
  try {
    const since = lastUpdateAt();
    const sync = archiveReady()
      ? await runNode("scripts/drupal/sync.mjs", [`--since=${since}`])
      : await runNode("scripts/drupal/import.mjs");
    if (sync.code !== 0) throw new Error(sync.out || "Sincronizzazione Drupal non riuscita");
    const result = parseSyncResult(sync.out) || { byType: {}, added: 0, updated: 0, removed: 0 };
    const deploy = await triggerDeployHook({ reason: `admin-sync-since-${since}` });
    const updatedAt = lastUpdateAt();
    const report = { ...result, since: result.since || since, lastSuccessAt: updatedAt, deploy };
    job = {
      status: "done",
      kind: "sync",
      finishedAt: new Date().toISOString(),
      lastSuccessAt: updatedAt,
      lastUpdateLabel: formatRome(updatedAt),
      report,
      html: syncReportHtml(report),
    };
  } catch (error) {
    job = {
      status: "error",
      kind: "sync",
      finishedAt: new Date().toISOString(),
      message: error.message || "Importazione non riuscita.",
    };
  } finally {
    running = false;
  }
}

async function dashboardHtml() {
  const report = await buildAdminReport();
  const body = dashboardBody({
    report,
    local: false,
    live: true,
    generatedAt: new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" }),
    lastUpdateAt: lastUpdateAt(),
  });
  return page("Area riservata", body);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");

  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("ok");
    return;
  }

  if (url.pathname === "/" || url.pathname === "") {
    res.writeHead(302, { location: "/admin", "x-robots-tag": "noindex, nofollow" });
    res.end();
    return;
  }

  if (req.method === "POST" && (url.pathname === "/admin" || url.pathname === "/admin/")) {
    const body = new URLSearchParams(await readBody(req));
    if (!passwordOk(body.get("password") || "")) {
      res.writeHead(401, headers());
      res.end(loginPage({ error: "Password non valida.", action: "/admin", note: "Area riservata. Inserire la password." }));
      return;
    }
    const session = createSession();
    res.writeHead(302, headers({ location: "/admin", "set-cookie": cookie(session) }));
    res.end();
    return;
  }

  if (req.method === "POST" && url.pathname === "/admin/esci") {
    const id = parseCookies(req).admin_session;
    if (id) sessions.delete(id);
    res.writeHead(302, headers({
      location: "/admin",
      "set-cookie": "admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
    }));
    res.end();
    return;
  }

  const session = currentSession(req);
  if (!session) {
    if (req.method === "GET" && (url.pathname === "/admin" || url.pathname === "/admin/")) {
      res.writeHead(200, headers());
      res.end(loginPage({ action: "/admin", note: "Area riservata. Inserire la password per aggiornare i contenuti Drupal." }));
      return;
    }
    if (url.pathname === "/admin/stato" || url.pathname === "/admin/azione") {
      json(res, 401, { status: "error", message: "Accesso riservato." });
      return;
    }
    res.writeHead(401, headers());
    res.end(loginPage({ error: "Accesso riservato.", action: "/admin", note: "Area riservata. Inserire la password." }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/admin/stato") {
    json(res, 200, job);
    return;
  }

  if (req.method === "POST" && url.pathname === "/admin/azione") {
    const body = new URLSearchParams(await readBody(req));
    const azione = body.get("azione");
    if (azione !== "sync" && azione !== "social") {
      if (wantsJson(req)) {
        json(res, 400, { status: "error", message: "Azione non valida." });
        return;
      }
      res.writeHead(400, headers());
      res.end(page("Azione non valida", `<p class="err">Azione non valida</p><p><a href="/admin">Torna all'area riservata</a></p>`));
      return;
    }
    if (running) {
      if (wantsJson(req)) {
        json(res, 202, { status: "running", kind: job.kind || azione });
        return;
      }
      res.writeHead(200, headers());
      res.end(page("Area riservata", `<p class="sync-status">Operazione in corso, attendere...</p><p><a href="/admin">Torna all'area riservata</a></p>`));
      return;
    }
    running = true;
    job = { status: "running", kind: azione, startedAt: new Date().toISOString() };
    if (azione === "social") runSocialUpdate();
    else runUpdate();
    if (wantsJson(req)) {
      json(res, 202, { status: "running" });
      return;
    }
    res.writeHead(200, headers());
    res.end(page("Area riservata", `<p class="sync-status">Importazione in corso, attendere...</p><p><a href="/admin">Torna all'area riservata</a></p><script>setTimeout(() => location.href = "/admin", 2000)</script>`));
    return;
  }

  if (req.method === "GET" && (url.pathname === "/admin" || url.pathname === "/admin/")) {
    res.writeHead(200, headers());
    res.end(await dashboardHtml());
    return;
  }

  res.writeHead(404, headers());
  res.end("Non trovato");
});

server.listen(port, host, () => {
  console.log(`Admin live su http://${host}:${port}/admin`);
});

const SOCIAL_CRON_MS = 24 * 60 * 60 * 1000;
setTimeout(() => { runSocialCron().catch(() => {}); }, 30000);
setInterval(() => { runSocialCron().catch(() => {}); }, SOCIAL_CRON_MS);

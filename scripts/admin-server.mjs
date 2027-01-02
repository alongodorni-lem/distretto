import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { archiveStatus } from "./drupal/engine.mjs";
import { loadSyncLog, nextRuns } from "./drupal/state.mjs";
import { readLock } from "./drupal/lock.mjs";
import { buildAdminReport } from "./admin/report.mjs";
import { dashboardPage, escapeHtml, loginPage, page } from "./admin/html.mjs";

await loadEnvFile();

const port = Number(process.env.ADMIN_PORT || 4330);
const password = process.env.ADMIN_PASSWORD || "";
const host = process.env.ADMIN_HOST || "127.0.0.1";
const sessions = new Map();
const SESSION_MS = 12 * 60 * 60 * 1000;

if (!password) {
  console.error("ADMIN_PASSWORD mancante. Impostare la password locale prima di avviare la dashboard.");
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
    // .env locale facoltativo se le variabili sono già nell'ambiente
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

async function json(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; }
}

function runScript(script, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (code) => resolve({ code, out }));
  });
}

const ACTIONS = {
  sync: { script: "scripts/drupal/sync.mjs", args: ["--group=all"] },
  events: { script: "scripts/drupal/events.mjs", args: [] },
  hospitality: { script: "scripts/drupal/sync.mjs", args: ["--group=hospitality"] },
  check: { script: "scripts/drupal/check.mjs", args: ["--group=all"] },
  reconcile: { script: "scripts/drupal/reconcile.mjs", args: [] },
  social: { script: "scripts/admin/refresh-social.mjs", args: ["--days=30"] },
};

async function dashboardHtml() {
  const status = await archiveStatus();
  const next = nextRuns(status.state);
  const lastSync = await json("data/logs/last-sync.json", {});
  const lastCheck = await json("data/logs/last-check.json", {});
  const log = await loadSyncLog();
  const report = await buildAdminReport();
  return dashboardPage({ report, status, next, lastSync, lastCheck, log, local: true });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function deny(res, message = "Accesso riservato.") {
  res.writeHead(401, headers());
  res.end(loginPage({ error: message }));
}

function isReservedPath(pathname) {
  return pathname === "/riservato" || pathname.startsWith("/riservato/") || pathname === "/admin" || pathname.startsWith("/admin/");
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");

  if (url.pathname.startsWith("/api/")) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex, nofollow" });
    res.end("Non trovato");
    return;
  }

  if (url.pathname === "/" || url.pathname === "") {
    res.writeHead(302, { location: "/riservato", "x-robots-tag": "noindex, nofollow" });
    res.end();
    return;
  }

  if (url.pathname === "/admin" || url.pathname === "/admin/") {
    res.writeHead(302, { location: "/riservato", "x-robots-tag": "noindex, nofollow" });
    res.end();
    return;
  }

  if (req.method === "POST" && url.pathname === "/riservato") {
    const body = new URLSearchParams(await readBody(req));
    if (!passwordOk(body.get("password") || "")) {
      deny(res, "Password non valida.");
      return;
    }
    const session = createSession();
    res.writeHead(302, headers({
      location: "/riservato",
      "set-cookie": `admin_session=${session}; HttpOnly; SameSite=Strict; Path=/`,
    }));
    res.end();
    return;
  }

  if (req.method === "POST" && url.pathname === "/riservato/esci") {
    const id = parseCookies(req).admin_session;
    if (id) sessions.delete(id);
    res.writeHead(302, headers({
      location: "/riservato",
      "set-cookie": "admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
    }));
    res.end();
    return;
  }

  const session = currentSession(req);
  if (!session) {
    if (req.method === "GET" && url.pathname === "/riservato") {
      res.writeHead(200, headers());
      res.end(loginPage());
      return;
    }
    deny(res);
    return;
  }

  if (req.method === "POST" && (url.pathname === "/riservato/azione" || url.pathname === "/azione")) {
    const body = new URLSearchParams(await readBody(req));
    const action = ACTIONS[body.get("azione") || ""];
    if (!action) {
      res.writeHead(400, headers());
      res.end(page("Azione non valida", `<p class="err">Azione non valida</p><p><a href="/riservato">Torna all'area riservata</a></p>`));
      return;
    }
    if (body.get("azione") !== "social") {
      const lock = await readLock();
      if (lock?.pid) {
        res.writeHead(409, headers());
        res.end(page("Area riservata", `<p class="err">Sincronizzazione già in corso.</p><p><a href="/riservato">Torna all'area riservata</a></p>`));
        return;
      }
    }
    const result = await runScript(action.script, action.args);
    res.writeHead(result.code === 0 ? 200 : 500, headers());
    res.end(page("Esito operazione", `<p>Codice ${result.code}</p><pre>${escapeHtml(result.out)}</pre><p><a href="/riservato">Torna all'area riservata</a></p>`));
    return;
  }

  if (url.pathname === "/riservato/log" || url.pathname === "/log") {
    const log = await loadSyncLog();
    res.writeHead(200, headers());
    res.end(page("Registro sincronizzazioni", `<pre>${escapeHtml(JSON.stringify(log, null, 2))}</pre><p><a href="/riservato">Torna all'area riservata</a></p>`));
    return;
  }

  if (url.pathname === "/riservato") {
    const html = await dashboardHtml();
    res.writeHead(200, headers());
    res.end(html);
    return;
  }

  if (!isReservedPath(url.pathname)) {
    res.writeHead(404, headers());
    res.end("Non trovato");
    return;
  }

  res.writeHead(404, headers());
  res.end("Non trovato");
});

server.listen(port, host, () => {
  console.log(`Area riservata su http://${host}:${port}/riservato`);
});

const SOCIAL_CRON_MS = 24 * 60 * 60 * 1000;
async function runSocialCron() {
  await runScript("scripts/admin/cron-social.mjs");
}
setTimeout(() => { runSocialCron().catch(() => {}); }, 30000);
setInterval(() => { runSocialCron().catch(() => {}); }, SOCIAL_CRON_MS);

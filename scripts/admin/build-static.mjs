import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildAdminReport } from "./report.mjs";
import { dashboardBody, page } from "./html.mjs";

const ROOT = path.resolve(".");
const OUT_DIR = path.join(ROOT, "public", "admin");
const OUT_INDEX = path.join(OUT_DIR, "index.html");
const OUT_ALIAS = path.join(ROOT, "public", "admin.html");
const ITERATIONS = 210000;

await loadEnvFile();

const password = process.env.ADMIN_PASSWORD || "";
if (!password) {
  if (existsSync(OUT_INDEX) && existsSync(OUT_ALIAS)) {
    console.log("ADMIN_PASSWORD assente: resta lo snapshot cifrato già presente in public/admin.");
    process.exit(0);
  }
  console.error("ADMIN_PASSWORD mancante e nessuno snapshot /admin da pubblicare.");
  process.exit(1);
}

const report = await buildAdminReport();
const generatedAt = new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" });
const inner = dashboardBody({ report, local: false, generatedAt });
assertNoPlainSecrets(inner);

const payload = encrypt(inner, password);
const html = unlockPage(payload);
assertNoPlainSecrets(html);
if (html.includes("Comune di Crodo") || html.includes("Comuni soci") || html.includes("Aggiorna adesso")) {
  throw new Error("Lo snapshot /admin espone le tabelle in chiaro.");
}

await mkdir(OUT_DIR, { recursive: true });
await writeFile(OUT_INDEX, html);
await writeFile(OUT_ALIAS, html);
console.log(`Snapshot /admin cifrato: ${report.comuni.length} comuni, ${report.altri.length} altri soci.`);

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

function encrypt(plain, secret) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = pbkdf2Sync(secret, salt, ITERATIONS, 32, "sha256");
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iter: ITERATIONS,
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
  };
}

function unlockPage(payload) {
  const blob = JSON.stringify(payload);
  return page("Accesso riservato", `
    <div class="login" id="admin-login">
      <h1>Area riservata</h1>
      <p class="note">Pagina riservata. Inserire la password per vedere le tabelle soci. Le azioni di aggiornamento restano solo in locale.</p>
      <p class="err" id="admin-error" hidden>Password non valida.</p>
      <form id="admin-form" style="display:block">
        <label>Password<br><input type="password" id="admin-password" name="password" required autocomplete="current-password"></label>
        <button type="submit">Entra</button>
      </form>
    </div>
    <div id="admin-app" hidden></div>
    <script type="application/json" id="admin-payload">${blob}</script>
    <script>
    (() => {
      const payload = JSON.parse(document.getElementById("admin-payload").textContent);
      const login = document.getElementById("admin-login");
      const app = document.getElementById("admin-app");
      const error = document.getElementById("admin-error");
      const form = document.getElementById("admin-form");
      const input = document.getElementById("admin-password");
      const te = new TextEncoder();
      const td = new TextDecoder();

      function b64(value) {
        const bin = atob(value);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
        return out;
      }

      async function decrypt(password) {
        const keyMaterial = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveKey"]);
        const key = await crypto.subtle.deriveKey(
          { name: "PBKDF2", salt: b64(payload.salt), iterations: payload.iter, hash: "SHA-256" },
          keyMaterial,
          { name: "AES-GCM", length: 256 },
          false,
          ["decrypt"],
        );
        const data = b64(payload.data);
        const tag = b64(payload.tag);
        const packed = new Uint8Array(data.length + tag.length);
        packed.set(data, 0);
        packed.set(tag, data.length);
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, packed);
        return td.decode(plain);
      }

      function showApp(html) {
        login.hidden = true;
        app.hidden = false;
        app.innerHTML = html;
        const logout = document.getElementById("admin-logout");
        if (logout) logout.addEventListener("click", () => {
          sessionStorage.removeItem("distretto-admin-html");
          location.reload();
        });
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        try {
          const html = await decrypt(input.value);
          sessionStorage.setItem("distretto-admin-html", html);
          showApp(html);
        } catch {
          sessionStorage.removeItem("distretto-admin-html");
          error.hidden = false;
          input.value = "";
          input.focus();
        }
      });

      const saved = sessionStorage.getItem("distretto-admin-html");
      if (saved) showApp(saved);
    })();
    </script>`);
}

function assertNoPlainSecrets(text) {
  if (/RENDER_DEPLOY_HOOK|dislagpres/.test(text)) {
    throw new Error("Lo snapshot /admin contiene un segreto in chiaro.");
  }
}

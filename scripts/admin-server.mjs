import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const port = Number(process.env.ADMIN_PORT || 4330);
const token = process.env.ADMIN_TOKEN || "locale";

function page(title, body) {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>${title}</title>
  <style>body{font-family:Segoe UI,sans-serif;margin:2rem;color:#111e29} table{border-collapse:collapse;width:100%} td,th{border-bottom:1px solid #ddd;padding:.4rem;text-align:left} .note{color:#5c6b76}</style>
  </head><body><h1>${title}</h1>${body}</body></html>`;
}

async function json(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  if (url.searchParams.get("token") !== token) {
    res.writeHead(401, { "content-type": "text/plain; charset=utf-8" });
    res.end("Accesso locale: aggiungere ?token=...");
    return;
  }
  const manifest = await json("data/archive/manifest.json", {});
  const soci = await json("data/source/soci.json", []);
  const events = await json("data/logs/events.json", { summary: {} });
  const missingSites = soci.filter((socio) => !socio.sito);
  const rows = Object.entries(manifest.types || {}).map(([type, info]) => `<tr><td>${type}</td><td>${info.count}</td></tr>`).join("");
  const html = page("Redazione locale", `
    <p class="note">Dashboard di sviluppo. Non è pubblicata e non contiene statistiche reali di traffico.</p>
    <h2>Importazione Drupal</h2>
    <p>Ultimo import: ${manifest.importedAt || "non eseguito"} · lingua ${manifest.lang || "-"}</p>
    <table><thead><tr><th>Tipo</th><th>Contenuti</th></tr></thead><tbody>${rows}</tbody></table>
    <h2>Eventi</h2>
    <pre>${JSON.stringify(events.summary || {}, null, 2)}</pre>
    <h2>Soci</h2>
    <p>${soci.length} soci, ${soci.filter((s) => s.tipo === "Comune").length} Comuni, ${missingSites.length} senza sito.</p>
    <h2>Statistiche</h2>
    <p>Nessun dato reale. Staging, test e redazione sono esclusi. I conteggi dimostrativi non vengono mostrati come risultati.</p>
    <h2>Evidenze e classificazione</h2>
    <p>Le correzioni manuali andranno salvate in data/archive/overrides.json e non sovrascritte dalla sincronizzazione. Nessuna evidenza confermata è presente.</p>
  `);
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Redazione locale su http://127.0.0.1:${port}/?token=${token}`);
});

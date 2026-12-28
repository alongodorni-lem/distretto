import { createServer } from "node:http";
import { loadMigratedPaths } from "./lib/migrated-paths.mjs";
import { loadDomains } from "./lib/domains.mjs";
import { routeRequest } from "../workers/migration-router/router.mjs";

const domains = loadDomains();
const port = Number(process.env.SIM_PORT || 8787);
const renderOrigin = process.env.RENDER_ORIGIN || "http://127.0.0.1:4325";
const migrated = await loadMigratedPaths();

function requestUrl(req) {
  const host = String(req.headers.host || `127.0.0.1:${port}`).split(":")[0];
  const path = req.url || "/";
  return `http://${host}${path.startsWith("/") ? path : `/${path}`}`;
}

const server = createServer(async (req, res) => {
  try {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === "string") headers.set(key, value);
    }
    const request = new Request(requestUrl(req), { method: req.method, headers });
    const response = await routeRequest(request, {
      PUBLIC_SITE_URL: domains.publicSiteUrl,
      LEGACY_SITE_URL: domains.legacySiteUrl,
      DRUPAL_BASE_URL: domains.drupalBaseUrl,
      FUTURE_DRUPAL_ORIGIN: domains.futureDrupalOrigin,
      STAGING_URL: domains.stagingUrl,
      RENDER_ORIGIN: renderOrigin,
      CMS_READY: process.env.CMS_READY || "false",
      SIMULATION: "true",
    }, migrated);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "transfer-encoding") return;
      res.setHeader(key, value);
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    res.end(buffer);
  } catch (error) {
    res.statusCode = 502;
    res.end(String(error?.message || error));
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(JSON.stringify({
    simulator: `http://127.0.0.1:${port}`,
    hosts: ["www.lagomaggiore.local", "lagomaggiore.local", "www.distrettolaghi.it", "www.lagomaggiore.it"],
    renderOrigin,
    drupal: domains.drupalBaseUrl,
    note: "Usare l'header Host. Non modificare il file hosts e non pubblicare il Worker.",
  }, null, 2));
});

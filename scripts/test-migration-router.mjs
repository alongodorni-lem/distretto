import { classifyRequest, defaultConfig, preventLoop } from "../workers/migration-router/router.mjs";

const config = defaultConfig();
const migrated = new Set(["/it", "/it/esplora", "/it/ospitalita/il-gridone"]);
const cases = [
  ["https://distrettolaghi.it/it/esplora?x=1", "redirect", "https://www.lagomaggiore.it/it/esplora?x=1"],
  ["https://www.distrettolaghi.it/it/ospitalita/il-gridone", "redirect", "https://www.lagomaggiore.it/it/ospitalita/il-gridone"],
  ["http://www.lagomaggiore.it/it/eventi", "redirect", "https://www.lagomaggiore.it/it/eventi"],
  ["https://lagomaggiore.it/en/accomodation/il-gridone", "redirect", "https://www.lagomaggiore.it/en/accomodation/il-gridone"],
  ["https://www.lagomaggiore.it/it/ospitalita/il-gridone", "origin", config.renderOrigin],
  ["https://www.lagomaggiore.it/en/accomodation/il-gridone", "origin", config.drupalBaseUrl],
  ["https://www.lagomaggiore.it/sites/default/files/logo.png", "origin", config.drupalBaseUrl],
  ["https://www.lagomaggiore.it/it/jsonapi/node/evento", "block", ""],
  ["https://www.lagomaggiore.it/it/admin", "block", ""],
  ["https://distretto.onrender.com/it/esplora", "origin", config.renderOrigin],
];

let failed = 0;
for (const [url, action, expected] of cases) {
  const decision = preventLoop(classifyRequest(url, config, migrated), url, config);
  const actual = action === "redirect" ? decision.location : action === "origin" ? decision.origin : decision.action;
  if (decision.action !== action || (expected && actual !== expected)) {
    failed += 1;
    console.error("FAIL", url, decision, "expected", action, expected);
  }
}

const loop = preventLoop(
  { action: "redirect", status: 301, location: "https://www.distrettolaghi.it/it" },
  "https://www.lagomaggiore.it/it",
  config,
);
if (loop.action !== "origin") {
  failed += 1;
  console.error("FAIL loop prevention", loop);
}

if (failed) {
  console.error(`Router tests failed: ${failed}`);
  process.exit(1);
}
console.log(`Router tests passed: ${cases.length + 1}`);

import { mkdir, writeFile } from "node:fs/promises";
import { drupalGet, drupalOrigin } from "./client.mjs";
import { CONTENT_TYPES, queryFor } from "./fields.mjs";

const report = { origin: drupalOrigin(), checkedAt: new Date().toISOString(), types: [] };

for (const type of CONTENT_TYPES) {
  const query = queryFor(type);
  const params = new URLSearchParams({
    "page[limit]": "1",
    [`fields[node--${type}]`]: query.fields,
    "filter[langcode]": "it",
  });
  if (query.include) params.set("include", query.include);
  try {
    const payload = await drupalGet(`/it/jsonapi/node/${type}?${params}`);
    const node = payload.data?.[0];
    report.types.push({
      type,
      ok: true,
      sample: node?.attributes?.title || null,
      alias: node?.attributes?.path?.alias || null,
      next: Boolean(payload.links?.next),
    });
    console.log(type, "ok", node?.attributes?.title || "vuoto");
  } catch (error) {
    report.types.push({ type, ok: false, error: error.message });
    console.log(type, "errore", error.message);
  }
}

await mkdir("data/logs", { recursive: true });
await writeFile("data/logs/audit.json", JSON.stringify(report, null, 2));

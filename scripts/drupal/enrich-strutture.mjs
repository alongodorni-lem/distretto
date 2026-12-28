import { readFile, writeFile } from "node:fs/promises";
import { paginate } from "./client.mjs";

const file = "data/archive/struttura.json";
const items = JSON.parse(await readFile(file, "utf8"));
const byId = new Map(items.map((item) => [item.uuid, item]));

function relatedNames(rel, included) {
  const data = rel?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list.map((ref) => included.get(ref.id)?.attributes?.name).filter(Boolean);
}

const params = new URLSearchParams();
params.set("page[limit]", "50");
params.set("filter[langcode]", "it");
params.set(
  "fields[node--struttura]",
  "field_disabili,field_animali_ammessi,field_centro_benessere,field_piscina,field_sala_congressi,field_tipologia_struttura,field_qualita_struttura,field_servizi_struttura",
);
params.set("include", "field_tipologia_struttura,field_qualita_struttura,field_servizi_struttura");

let updated = 0;
for await (const payload of paginate(`/it/jsonapi/node/struttura?${params}`)) {
  const included = new Map((payload.included || []).map((entry) => [entry.id, entry]));
  for (const node of payload.data || []) {
    const item = byId.get(node.id);
    if (!item) continue;
    const attrs = node.attributes || {};
    const rels = node.relationships || {};
    const typology = relatedNames(rels.field_tipologia_struttura, included)[0] || item.categories?.[0] || "";
    const quality = relatedNames(rels.field_qualita_struttura, included)[0] || "";
    const services = [
      ...relatedNames(rels.field_servizi_struttura, included),
      attrs.field_disabili ? "Accesso disabili" : "",
      attrs.field_centro_benessere ? "Centro benessere" : "",
      attrs.field_piscina ? "Piscina" : "",
      attrs.field_sala_congressi ? "Sala congressi" : "",
      attrs.field_animali_ammessi ? "Animali ammessi" : "",
    ].filter(Boolean);
    item.typology = typology;
    item.quality = quality;
    item.services = [...new Set(services)];
    updated += 1;
  }
}

await writeFile(file, JSON.stringify(items));
console.log(JSON.stringify({ updated, total: items.length }, null, 2));

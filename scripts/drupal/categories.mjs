import path from "node:path";
import { seasonsFromDrupal } from "../lib/classify.mjs";
import { ARCHIVE_ROOT, readJson, writeJsonAtomic } from "../lib/archive-io.mjs";
import { isCustomClassification } from "./preserve.mjs";

function aliasOf(item) {
  return item.alias || String(item.path || "").replace(/^\/it/, "") || "";
}

function categoryFromAlias(alias, categories, subcategories) {
  const subcategory = [...subcategories]
    .sort((a, b) => aliasOf(b).length - aliasOf(a).length)
    .find((item) => alias === aliasOf(item) || alias.startsWith(`${aliasOf(item)}/`));
  const category = [...categories]
    .sort((a, b) => aliasOf(b).length - aliasOf(a).length)
    .find((item) => alias === aliasOf(item) || alias.startsWith(`${aliasOf(item)}/`));
  return {
    drupalCategory: category?.title || "",
    drupalSubcategory: subcategory?.title || "",
  };
}

export async function attachDrupalCategories() {
  const categories = await readJson(path.join(ARCHIVE_ROOT, "categoria.json"), []);
  const subcategories = await readJson(path.join(ARCHIVE_ROOT, "sottocategoria.json"), []);
  const categorizedTypes = ["luogo", "percorso_outdoor", "ricetta", "prodotto_enogastronomico"];
  const byId = new Map();

  for (const type of categorizedTypes) {
    const file = path.join(ARCHIVE_ROOT, `${type}.json`);
    const items = await readJson(file, []);
    for (const item of items) {
      if (!isCustomClassification(item)) {
        if (!item.drupalCategory || !item.drupalSubcategory) {
          const fromAlias = categoryFromAlias(aliasOf(item), categories, subcategories);
          item.drupalCategory = item.drupalCategory || fromAlias.drupalCategory;
          item.drupalSubcategory = item.drupalSubcategory || fromAlias.drupalSubcategory;
        }
        item.drupalSubcategories = item.drupalSubcategory ? [item.drupalSubcategory] : [];
        if (!Array.isArray(item.interests) || item.classificationSource === "drupal") item.interests = item.interests || [];
        if (!item.classificationSource) item.classificationSource = "drupal";
      }
      byId.set(item.uuid, item);
    }
    await writeJsonAtomic(file, items);
  }

  const ispirazioniFile = path.join(ARCHIVE_ROOT, "ispirazione.json");
  const ispirazioni = await readJson(ispirazioniFile, []);
  for (const item of ispirazioni) {
    if (isCustomClassification(item)) continue;
    const linked = (item.experienceIds || []).map((id) => byId.get(id)).filter(Boolean);
    const cats = [...new Set(linked.map((entry) => entry.drupalCategory).filter(Boolean))];
    const counts = new Map();
    let categorized = 0;
    for (const entry of linked) {
      const sub = entry.drupalSubcategory;
      if (!sub) continue;
      categorized += 1;
      counts.set(sub, (counts.get(sub) || 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    const second = ranked[1]?.[1] || 0;
    const subs = top && top[1] > second && top[1] / categorized >= 0.5 ? [top[0]] : [];
    const seasonNames = linked.flatMap((entry) => {
      if ((entry.seasons || []).includes("all")) return ["Primavera", "Estate", "Autunno", "Inverno"];
      if ((entry.seasons || []).includes("winter") && (entry.seasons || []).includes("summer")) return ["Primavera", "Inverno"];
      if ((entry.seasons || []).includes("winter")) return ["Inverno"];
      if ((entry.seasons || []).includes("summer")) return ["Estate"];
      return [];
    });
    item.drupalCategory = cats.length === 1 ? cats[0] : "";
    item.drupalSubcategory = subs.length === 1 ? subs[0] : "";
    item.drupalSubcategories = subs;
    item.drupalCategories = cats;
    item.seasons = seasonNames.length ? seasonsFromDrupal(seasonNames) : ["all"];
    item.interests = item.interests || [];
    item.classificationSource = item.classificationSource || "drupal";
  }
  if (ispirazioni.length) await writeJsonAtomic(ispirazioniFile, ispirazioni);
}

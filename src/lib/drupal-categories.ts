import { loadType } from "./archive";

export interface DrupalSubcategory {
  title: string;
  alias: string;
}

export interface DrupalCategoryGroup {
  title: string;
  alias: string;
  subcategories: DrupalSubcategory[];
}

const CATEGORY_ORDER = ["Outdoor & Natura", "Arte, Cultura & Fede", "Benessere", "Enogastronomia"];

function aliasOf(item: { alias?: string; path?: string }) {
  return item.alias || String(item.path || "").replace(/^\/it/, "") || "";
}

export function loadDrupalCategoryGroups(): DrupalCategoryGroup[] {
  const categories = loadType("categoria");
  const subcategories = loadType("sottocategoria");
  return [...categories]
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.title) - CATEGORY_ORDER.indexOf(b.title) || a.title.localeCompare(b.title, "it"))
    .map((category) => {
      const alias = aliasOf(category);
      return {
        title: category.title,
        alias,
        subcategories: subcategories
          .filter((item) => aliasOf(item).startsWith(`${alias}/`))
          .map((item) => ({ title: item.title, alias: aliasOf(item) })),
      };
    })
    .filter((group) => group.subcategories.length);
}

export function itemSubcategories(item: { drupalSubcategories?: string[]; drupalSubcategory?: string }) {
  if (item.drupalSubcategories?.length) return item.drupalSubcategories;
  return item.drupalSubcategory ? [item.drupalSubcategory] : [];
}

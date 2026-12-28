import type { ContentItem } from "./archive";

const WINTER_PATHS = [
  "/it/il-paradiso-degli-sport-invernali-alla-scoperta-di-neveazzurra",
  "/it/Natale_25_26_DTL",
  "/it/loutdoor-tra-laghi-e-monti-si-esalta-tra-i-colori-dellautunno",
  "/it/slow-city-ecoturismo-e-tradizioni-tra-i-borghi-deccellenza",
  "/it/slow-culture-per-famiglie-reti-e-siti-museali-tra-laghi-e-monti",
  "/it/natura-e-adrenalina-tra-lago-maggiore-lago-dorta-lago-di-mergozzo-e-valli-dellossola",
  "/it/scopri-le-vie-storiche-tra-laghi-e-monti-dellalto-piemonte",
  "/it/laxury-autenticita-ed-emozioni-sui-laghi-piemontesi",
  "/it/castelli-torri-e-mura-luoghi-dantichi-sguardi-su-laghi-e-monti",
];

const SUMMER_PATHS = [
  "/it/soul-gardens-viaggio-dei-sentimenti-tra-ville-giardini",
  "/it/natura-e-adrenalina-tra-lago-maggiore-lago-dorta-lago-di-mergozzo-e-valli-dellossola",
  "/it/slow-city-ecoturismo-e-tradizioni-tra-i-borghi-deccellenza",
  "/it/slow-culture-per-famiglie-reti-e-siti-museali-tra-laghi-e-monti",
  "/it/scopri-le-vie-storiche-tra-laghi-e-monti-dellalto-piemonte",
  "/it/laxury-autenticita-ed-emozioni-sui-laghi-piemontesi",
  "/it/castelli-torri-e-mura-luoghi-dantichi-sguardi-su-laghi-e-monti",
];

function rankOf(path: string, paths: string[]) {
  const index = paths.indexOf(path);
  return index === -1 ? 99 : index;
}

export function experienceHighlightRank(item: ContentItem) {
  if (item.type !== "ispirazione" || !item.path) return { winter: 0, summer: 0 };
  return {
    winter: rankOf(item.path, WINTER_PATHS) + 1,
    summer: rankOf(item.path, SUMMER_PATHS) + 1,
  };
}

export function isExperienceHighlight(item: ContentItem) {
  const rank = experienceHighlightRank(item);
  return (rank.winter > 0 && rank.winter < 100) || (rank.summer > 0 && rank.summer < 100);
}

export function sortExperienceItems(items: ContentItem[]) {
  return [...items].sort((a, b) => {
    const aRank = experienceHighlightRank(a);
    const bRank = experienceHighlightRank(b);
    const aBest = Math.min(aRank.winter || 999, aRank.summer || 999);
    const bBest = Math.min(bRank.winter || 999, bRank.summer || 999);
    return aBest - bBest || a.title.localeCompare(b.title, "it");
  });
}

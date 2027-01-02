import { readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(".");

function norm(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "'")
    .replace(/[^a-z0-9' @._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIAS_COMUNI = {
  6: ["lesa"],
  76: ["vogogna"],
  77: ["bognanco", "acqueterme bognanco", "terme e acque di bognanco"],
  79: ["varzo"],
  84: ["macugnaga", "macugnaga monte rosa", "macugnagamonte rosa", "pecetto di macugnaga"],
  86: ["premia"],
  87: ["baceno", "alpe devero", "alpedevero"],
  88: ["druogno"],
  94: ["domodossola"],
  154: ["pella"],
  158: ["pettenasco"],
  159: ["omegna"],
  161: ["orta san giulio", "orta s giulio", "comune ortasangiulio", "comune.ortasangiulio", "isola di san giulio", "sacro monte di orta"],
  210: ["arona", "mercurago", "dagnente"],
  211: ["baveno", "feriolo", "citta di baveno", "comune di baveno", "baveno lagomaggiore"],
  212: ["belgirate"],
  214: ["cannobio"],
  218: ["meina"],
  223: ["stresa", "citta di stresa", "comune di stresa", "comune_di_stresa", "isola bella", "isola dei pescatori", "isola superiore"],
  225: ["verbania", "pallanza", "intra", "suna", "citta di verbania", "comunediverbania", "comune di verbania"],
  247: ["formazza", "valle formazza", "riale", "formazzaski"],
  310: ["ameno"],
  334: ["montecrestese"],
};

const ALIAS_ALTRI = {
  4: ["parco nazionale val grande", "parco val grande"],
  34: ["kaleon", "terre borromeo", "terre borromee", "isola bella", "isola madre", "palazzo borromeo", "isolabella", "parco del mottarone", "parcodelmottarone", "isole borromee"],
  187: ["pro loco stresa", "stresalagomaggioreturismo", "stresa lago maggiore turismo"],
  229: ["navigazione laghi", "gestione governativa"],
  257: ["pro loco formazza"],
  346: ["san domenico ski", "san domenico feel the nature", "sandomenico feelthenature", "sandomenico_feelthenature"],
  357: ["terme di premia", "premia terme", "premia_terme"],
  358: ["navigazione lago d'orta", "navigazione lago d orta", "navigazionelagodorta"],
  368: ["domobianca", "domobianca 365", "domobianca365"],
  375: ["le pigne", "lepigne", "adventure park", "lago d'orta adventure park"],
  377: ["pro loco domodossola"],
};

function aliasesFor(socio) {
  if (socio.tipo === "Comune") {
    const base = ALIAS_COMUNI[socio.id] || [];
    const comune = norm(socio.comune);
    return [...new Set([comune, ...base.map(norm)].filter((item) => item && item.length >= 4))];
  }
  return [...new Set((ALIAS_ALTRI[socio.id] || []).map(norm).filter(Boolean))];
}

function cited(text, alias) {
  if (!alias) return false;
  if (alias.includes(" ") || alias.includes("_") || alias.includes(".") || alias.includes("'")) {
    return text.includes(alias);
  }
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`).test(text);
}

export async function loadSocialArchive() {
  try {
    return JSON.parse(await readFile(path.join(ROOT, "data/admin/contenuti-social.json"), "utf8"));
  } catch {
    return { peso: 1, posts: [], copertura: {}, fonti: {} };
  }
}

export function matchSocialPosts(soci, archive) {
  const posts = (archive.posts || []).map((post) => ({
    ...post,
    haystack: norm(post.testo),
  }));
  const bySocio = new Map();
  for (const socio of soci) {
    const aliases = aliasesFor(socio);
    let facebook = 0;
    let instagram = 0;
    for (const post of posts) {
      if (!aliases.some((alias) => cited(post.haystack, alias))) continue;
      if (post.canale === "instagram") instagram += 1;
      else facebook += 1;
    }
    bySocio.set(socio.id, {
      facebook,
      instagram,
      totale: facebook + instagram,
    });
  }
  return bySocio;
}

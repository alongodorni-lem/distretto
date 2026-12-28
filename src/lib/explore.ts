import { loadType, socioComune, type ContentItem } from "./archive";

export const EXPLORE_AREAS = [
  { id: "ossola", label: "Monti e Valli dell'Ossola" },
  { id: "maggiore", label: "Lago Maggiore" },
  { id: "mergozzo", label: "Lago di Mergozzo" },
  { id: "orta", label: "Lago d'Orta" },
  { id: "mottarone", label: "Mottarone" },
  { id: "vergante", label: "Vergante" },
] as const;

export type ExploreAreaId = (typeof EXPLORE_AREAS)[number]["id"];

export interface ExploreHighlight {
  item: ContentItem;
  title: string;
  reason: string;
}

const OSSOLA = new Set([
  "antrona schieranco", "baceno", "bannio anzino", "beura cardezza", "bognanco", "borgomezzavalle",
  "calasca castiglione", "ceppo morelli", "craveggia", "crevoladossola", "crodo", "domodossola",
  "druogno", "formazza", "macugnaga", "malesco", "masera", "montecrestese", "montescheno",
  "ornavasso", "pallanzeno", "piedimulera", "pieve vergonte", "premia", "premosello chiovenda",
  "re", "santa maria maggiore", "toceno", "trasquera", "trontano", "vanzone con san carlo",
  "varzo", "villadossola", "villette", "vogogna",
]);

const MERGOZZO = new Set(["mergozzo", "gravellona toce", "anzola d'ossola", "anzola d ossola"]);

const ORTA = new Set([
  "arola", "casale corte cerro", "cesara", "germagno", "loreglia", "madonna del sasso", "massiola",
  "nonio", "omegna", "quarna sopra", "quarna sotto", "valstrona", "ameno", "armeno",
  "bolzano novarese", "gozzano", "miasino", "orta san giulio", "pella", "pettenasco", "pogno",
  "san maurizio d'opaglio",
]);

const VERGANTE = new Set([
  "arona", "belgirate", "brovello carpugnino", "colazza", "invorio", "lesa",
  "massino visconti", "meina", "nebbiuno", "oleggio castello", "pisano",
]);

const MAGGIORE = new Set([
  "arizzano", "aurano", "baveno", "bee", "cambiasca", "cannero riviera", "cannobio", "caprezzo",
  "cossogno", "ghiffa", "gurro", "intragna", "miazzina", "oggebbio", "premeno",
  "san bernardino verbano", "stresa", "trarego viggiona", "valle cannobina", "verbania", "vignone",
  "castelletto sopra ticino", "dormelletto",
]);

const MOTTARONE_WORDS = ["mottarone", "alpinia", "alpyland", "alpino"];

function norm(value: string) {
  return value.trim().toLowerCase().replace(/[-']/g, " ").replace(/\s+/g, " ");
}

export function isTerritoryOverview(item: ContentItem) {
  return item.path.includes("/territorio/");
}

export function exploreArea(item: ContentItem): ExploreAreaId | "" {
  const blob = `${item.title} ${item.path}`.toLowerCase();
  if (MOTTARONE_WORDS.some((word) => blob.includes(word))) return "mottarone";
  const comune = norm(item.comune);
  if (comune === "gignese") return "mottarone";
  if (OSSOLA.has(comune)) return "ossola";
  if (MERGOZZO.has(comune)) return "mergozzo";
  if (ORTA.has(comune)) return "orta";
  if (VERGANTE.has(comune)) return "vergante";
  if (MAGGIORE.has(comune)) return "maggiore";
  if (item.territory === "Valli dell'Ossola") return "ossola";
  if (item.territory === "Lago di Mergozzo") return "mergozzo";
  if (item.territory === "Lago d'Orta") return "orta";
  if (item.territory === "Lago Maggiore") return "maggiore";
  return "";
}

export function exploreHighlightPaths() {
  const highlights = exploreHighlights();
  return new Set(
    [...highlights.winter, ...highlights.summer, ...highlights.blue, ...highlights.orange].map((entry) => entry.item.path),
  );
}

export function explorePlaces(items: ContentItem[]) {
  const featured = exploreHighlightPaths();
  return items
    .filter((item) => item.path && !isTerritoryOverview(item))
    .map((item) => ({
      item,
      area: exploreArea(item),
      socio: Boolean(socioComune(item.comune)),
      featured: featured.has(item.path),
    }))
    .filter((entry) => entry.area)
    .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.socio) - Number(a.socio) || a.item.title.localeCompare(b.item.title, "it"));
}

function byPath(items: ContentItem[], path: string) {
  return items.find((item) => item.path === path);
}

function highlight(item: ContentItem | undefined, title: string, reason: string): ExploreHighlight | null {
  if (!item?.path) return null;
  return { item, title, reason };
}

function latestCrodoPresepi(events: ContentItem[]) {
  return events
    .filter((item) => /crodo/i.test(item.title) && /presepi sull/i.test(item.title) && item.path)
    .sort((a, b) => b.start.localeCompare(a.start))[0];
}

export function exploreHighlights() {
  const luoghi = loadType("luogo");
  const percorsi = loadType("percorso_outdoor");
  const eventi = loadType("evento");
  const all = [...luoghi, ...percorsi, ...eventi];
  const winter = [
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/ville-e-giardini/isola-bella-palazzo-e-giardini"), "Isola Bella", "Isole di luce"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/isola-dei-pescatori-borgo-deccellenza"), "Isola dei Pescatori", "Isola di luce"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/orta-san-giulio-borgo-deccellenza"), "Orta San Giulio", "Isole di luce"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/fede/basilica-di-san-giulio"), "Isola di San Giulio", "Basilica sull'isola"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/macugnaga-borgo-deccellenza"), "Macugnaga", "Impianti e borgo walser sotto il Monte Rosa"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-riale/rifugio-maria-luisa/lago-toggia"), "Valle Formazza", "Sci di fondo, ciaspole e cammini"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-parco-naturale-veglia-devero-alpe-devero"), "Alpe Devero", "Piste e ciaspole nel parco"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-alpe-lusentino/alpe-casalavera"), "Domobianca", "Impianti e ciaspole"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-conca-di-nembro"), "San Domenico", "Ciaspole e cammini"),
    highlight(latestCrodoPresepi(eventi), "Crodo", "Presepi sull'acqua"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-san-michele/fondovalle"), "Formazza San Michele", "Piste di fondo e cammini"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-parco-naturale-alta-valle-antrona"), "Valle Antrona", "Ciaspole e cammini nel parco"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/trekking/percorso-slow-trek-lago-di-antrona"), "Lago di Antrona", "Cammini in Valle Antrona"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-alpe-campra"), "Valle Vigezzo", "Ciaspole ad Alpe Campra"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/ciaspolate/percorso-snow-trek-anello-panoramico-della-piana-di-vigezzo"), "Piana di Vigezzo", "Ciaspole e cammini"),
  ].filter((entry): entry is ExploreHighlight => Boolean(entry));

  const summer = [
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/ville-e-giardini/giardini-botanici-di-villa-taranto"), "Villa Taranto", "Giardini botanici"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/ville-e-giardini/isola-bella-palazzo-e-giardini"), "Isola Bella", "Palazzo e giardini"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/isola-dei-pescatori-borgo-deccellenza"), "Isola dei Pescatori", "Borgo sull'isola"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/ville-e-giardini/isola-madre-palazzo-e-giardini"), "Isola Madre", "Palazzo e giardini"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/mergozzo-borgo-deccellenza"), "Mergozzo", "Borgo sul lago"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/orta-san-giulio-borgo-deccellenza"), "Orta", "Borgo sul Lago d'Orta"),
  ].filter((entry): entry is ExploreHighlight => Boolean(entry));

  const blue = [
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/cannobio-borgo-deccellenza"), "Cannobio", "Bandiera blu"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/cannero-riviera-borgo-deccellenza"), "Cannero Riviera", "Bandiera blu"),
    highlight(byPath(percorsi, "/it/esperienze/outdoor-natura/trekking/percorso-for-all-sentieri-in-natura-riserva-natura-del-fondo"), "Verbania Fondotoce", "Isolino, Bandiera blu"),
    highlight(byPath(all, "/it/esperienze/outdoor-natura/bike/percorso-mtb-colline-del-basso-cusio"), "Gozzano", "Lido, Bandiera blu"),
  ].filter((entry): entry is ExploreHighlight => Boolean(entry));

  const orange = [
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/arona-borgo-deccellenza"), "Arona", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/orta-san-giulio-borgo-deccellenza"), "Orta San Giulio", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/vogogna-borgo-deccellenza"), "Vogogna", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/macugnaga-borgo-deccellenza"), "Macugnaga", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/santa-maria-maggiore-borgo-deccellenza"), "Santa Maria Maggiore", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/malesco-borgo-deccellenza"), "Malesco", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/mergozzo-borgo-deccellenza"), "Mergozzo", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/cannobio-borgo-deccellenza"), "Cannobio", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/cannero-riviera-borgo-deccellenza"), "Cannero Riviera", "Bandiera arancione"),
    highlight(byPath(luoghi, "/it/esperienze/arte-cultura-fede/borghi-deccellenza/trarego-viggiona-borgo-deccellenza"), "Trarego Viggiona", "Bandiera arancione"),
  ].filter((entry): entry is ExploreHighlight => Boolean(entry));

  return { winter, summer, blue, orange };
}

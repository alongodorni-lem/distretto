const RULES = [
  { interest: "neve", season: "winter", words: ["neve", "sci", "pista", "ciaspol", "snow", "impianti"] },
  { interest: "camminare", season: "all", words: ["cammin", "trekking", "sentier", "escursion", "passeggi"] },
  { interest: "navigare", season: "summer", words: ["navig", "battello", "traghett", "isola", "borrome"] },
  { interest: "borghi", season: "all", words: ["borgo", "borghi", "centro storico", "paese"] },
  { interest: "bambini", season: "all", words: ["bambin", "famigl", "ragazz"] },
  { interest: "natura", season: "all", words: ["natura", "parco", "riserva", "bosco", "cascata", "lago"] },
  { interest: "sapori", season: "all", words: ["vino", "sapori", "gusto", "formagg", "gastronom", "ricetta", "mercato"] },
  { interest: "relax", season: "all", words: ["terme", "benessere", "spa", "relax", "relax"] },
  { interest: "sport", season: "all", words: ["bici", "bike", "sport", "kayak", "canoa", "nuoto", "arrampic"] },
  { interest: "eventi", season: "all", words: ["evento", "concerto", "mostra", "festival", "mercatin", "natale", "sagra"] },
  { interest: "cultura", season: "all", words: ["museo", "cultura", "chiesa", "castello", "arte", "mostra"] },
  { interest: "panorami", season: "all", words: ["panoram", "vista", "belvedere"] },
  { interest: "ville", season: "summer", words: ["villa", "giardin", "fioritur"] },
  { interest: "acqua", season: "summer", words: ["spiaggia", "acqua", "lago", "nuot", "kayak"] },
];

export function classifyText(text, type) {
  const haystack = (text || "").toLowerCase();
  const interests = new Set();
  const seasons = new Set();
  for (const rule of RULES) {
    if (rule.words.some((word) => haystack.includes(word))) {
      interests.add(rule.interest);
      if (rule.season !== "all") seasons.add(rule.season);
    }
  }
  if (type === "evento") interests.add("eventi");
  if (type === "ricetta" || type === "prodotto_enogastronomico") interests.add("sapori");
  if (type === "percorso_outdoor") interests.add("camminare");
  if (type === "struttura") interests.add("relax");
  if (!seasons.size) seasons.add("all");
  return {
    interests: [...interests],
    seasons: [...seasons],
    source: "suggested",
  };
}

export function territoryFromNames(names) {
  const joined = names.join(" ").toLowerCase();
  if (joined.includes("mergozzo")) return "Lago di Mergozzo";
  if (joined.includes("orta")) return "Lago d'Orta";
  if (joined.includes("ossola") || joined.includes("vigezzo") || joined.includes("anzasca") || joined.includes("formazza")) {
    return "Valli dell'Ossola";
  }
  if (joined.includes("maggiore") || joined.includes("verbano") || joined.includes("borrome")) return "Lago Maggiore";
  return names[0] || "";
}

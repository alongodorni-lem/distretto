export function seasonsFromDrupal(names) {
  const values = (names || []).map((name) => String(name || "").toLowerCase());
  const summer = values.includes("primavera") || values.includes("estate");
  const winter = values.includes("autunno") || values.includes("inverno");
  if (summer && winter) return ["all"];
  if (winter) return ["winter"];
  if (summer) return ["summer"];
  return ["all"];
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

import { readFile } from "node:fs/promises";
import path from "node:path";
import { eventStatus, romeToday } from "../lib/event-rules.mjs";
import { loadSocialArchive, matchSocialPosts } from "./social.mjs";

const ROOT = path.resolve(".");

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]\s+/g, "'")
    .replace(/['’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normComune(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]\s+/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function stripLegal(value) {
  return norm(value)
    .replace(/\b(s r l s|s r l|s p a|s n c|s a s|srls|srl|spa|snc|sas|scrl|aps)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function host(url) {
  try {
    const parsed = new URL(String(url).includes("://") ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

function eventBucket(item, today) {
  if (!item.start || !item.end) return "undated";
  return eventStatus({ start: item.start, end: item.end }, today);
}

function emptyCounts() {
  return { attrattori: 0, eventiOnline: 0, eventiPassati: 0, strutture: 0, eventiSenzaData: 0, sociali: 0 };
}

export const PESO_CONTENUTI_SOCIAL = 1;

function presenzaPortale(counts) {
  return counts.attrattori + counts.eventiOnline + counts.eventiPassati + counts.strutture;
}

function presenza(counts) {
  return presenzaPortale(counts) + (counts.sociali || 0) * PESO_CONTENUTI_SOCIAL;
}

function addItem(counts, item, today) {
  if (item.type === "luogo") counts.attrattori += 1;
  else if (item.type === "struttura") counts.strutture += 1;
  else if (item.type === "evento") {
    const bucket = eventBucket(item, today);
    if (bucket === "ongoing" || bucket === "future") counts.eventiOnline += 1;
    else if (bucket === "recent" || bucket === "expired") counts.eventiPassati += 1;
    else counts.eventiSenzaData += 1;
  }
}

function comuniOf(item) {
  return [...new Set([item.comune, ...(item.comuni || [])].map(normComune).filter(Boolean))];
}

function skipPortalMatch(socio) {
  const name = norm(socio.nome);
  return socio.id === 2 || socio.id === 3 || name === "provincia di novara" || name === "provincia del vco";
}

const KALEON_ID = 34;
const KALEON_HOSTS = new Set(["terreborromeo.it", "isoleborromee.it", "castellodivogogna.it"]);

function itemHosts(item) {
  return [item.website, ...(item.links || [])].map(host).filter(Boolean);
}

function kaleonMatch(socio, item) {
  if (socio.id !== KALEON_ID) return "";
  if (itemHosts(item).some((name) => KALEON_HOSTS.has(name))) return "sito";
  const organizer = norm(item.organizer);
  if (organizer.includes("kaleon") || organizer.includes("terre borromeo")) return "organizzatore";
  const text = norm([item.title, item.summary, item.bodyHtml, item.organizer].join(" "));
  if (text.includes("kaleon") || text.includes("terre borromeo") || text.includes("terre borromee")) {
    return "testo";
  }
  return "";
}

function reliablePrivateMatch(socio, item, segnalazioni) {
  if (segnalazioni.some((rule) => rule.uuid === item.uuid && rule.socioId === socio.id && rule.confermato === true)) {
    return "segnalazione";
  }
  const socioName = norm(socio.nome);
  const socioLegal = stripLegal(socio.nome);
  const organizer = norm(item.organizer);
  const title = norm(item.title);
  if (organizer && organizer === socioName) return "organizzatore";
  if (title && title === socioName) return "titolo";
  if (socioLegal.length >= 12 || socioLegal.split(" ").filter(Boolean).length >= 2) {
    if (organizer && stripLegal(item.organizer) === socioLegal) return "organizzatore";
    if (title && stripLegal(item.title) === socioLegal) return "titolo";
  }
  if (socio.sito) {
    const expected = host(socio.sito);
    if (expected && itemHosts(item).some((name) => name === expected)) return "sito";
  }
  return kaleonMatch(socio, item) || domobiancaMatch(socio, item);
}

const DOMOBIANCA_ID = 368;

function hostMatches(name, expected) {
  return name === expected || name.endsWith(`.${expected}`);
}

function domobiancaMatch(socio, item) {
  if (socio.id !== DOMOBIANCA_ID) return "";
  if (itemHosts(item).some((name) => hostMatches(name, "domobianca365.it") || hostMatches(name, "san-domenico.com"))) {
    return "sito";
  }
  const text = norm([item.title, item.alias, item.path, item.organizer].join(" "));
  if (text.includes("domobianca") || text.includes("lusentino") || text.includes("san domenico")) {
    return "luogo";
  }
  return "";
}

function roundHundred(value) {
  return Math.round(value / 100) * 100;
}

function capitalIncrement(capitale, presenzaValue, totals, confronto) {
  if (confronto !== "riceve di più" || !(totals.capitale > 0) || !(totals.presenza > 0) || presenzaValue == null) {
    return { incrementoCapitale: null, incrementoCapitaleArrotondato: null };
  }
  const capitaleTarget = (presenzaValue / totals.presenza) * totals.capitale;
  const incrementoCapitale = capitaleTarget - capitale;
  if (!(incrementoCapitale > 0)) {
    return { incrementoCapitale: 0, incrementoCapitaleArrotondato: 0 };
  }
  return {
    incrementoCapitale,
    incrementoCapitaleArrotondato: roundHundred(incrementoCapitale),
  };
}

function scoreRow(capitale, counts, unmatched, totals) {
  if (unmatched) {
    return {
      presenza: null,
      punteggio: null,
      atteso: null,
      scarto: null,
      confronto: "non abbinato",
      incrementoCapitale: null,
      incrementoCapitaleArrotondato: null,
    };
  }
  const value = presenza(counts);
  const atteso = totals.capitale > 0 ? (capitale / totals.capitale) * totals.presenza : 0;
  const scarto = value - atteso;
  let confronto = "in media";
  if (scarto > 0.05) confronto = "riceve di più";
  else if (scarto < -0.05) confronto = "riceve di meno";
  return {
    presenza: value,
    punteggio: value > 0 ? capitale / value : null,
    atteso,
    scarto,
    confronto,
    ...capitalIncrement(capitale, value, totals, confronto),
  };
}

function globalBenefitRow(row, totals) {
  const valoreUnitario = totals.presenza > 0 ? totals.capitale / totals.presenza : 0;
  const valorePortale = (row.presenza || 0) * valoreUnitario;
  const iatRicevuto = row.iatPerPunteggio || 0;
  const beneficiRicevuti = valorePortale + iatRicevuto;
  const beneficiTotali = totals.capitale + totals.iat;
  const beneficiAttesi = totals.capitale > 0 ? (row.capitale / totals.capitale) * beneficiTotali : 0;
  const scartoGlobale = beneficiRicevuti - beneficiAttesi;
  let confrontoGlobale = "in media";
  if (scartoGlobale > 0.5) confrontoGlobale = "riceve di più";
  else if (scartoGlobale < -0.5) confrontoGlobale = "riceve di meno";
  const sedeIat = (row.iatQuota2026 || 0) > 0;
  return {
    valorePortale,
    iatRicevuto,
    beneficiRicevuti,
    beneficiAttesi,
    attesoGlobale: beneficiAttesi,
    scartoGlobale: sedeIat ? scartoGlobale : null,
    confrontoGlobale: sedeIat ? confrontoGlobale : "—",
    punteggioGlobale: row.capitale > 0 ? beneficiRicevuti / row.capitale : null,
    sedeIat,
  };
}

export async function buildAdminReport() {
  const today = romeToday();
  const sociJson = await readJson(path.join(ROOT, "data/source/soci.json"), []);
  const capitalePdf = await readJson(path.join(ROOT, "data/admin/soci-capitale-2026.json"), null);
  const iat = await readJson(path.join(ROOT, "data/admin/iat-2026.json"), null);
  const segnalazioni = await readJson(path.join(ROOT, "data/source/segnalazioni.json"), []);
  if (!capitalePdf?.soci?.length) throw new Error("Manca data/admin/soci-capitale-2026.json estratto dal PDF soci 2026");
  if (!iat?.uffici?.length) throw new Error("Manca data/admin/iat-2026.json estratto da iat 2025.xlsx");

  const byId = new Map(sociJson.map((socio) => [socio.id, socio]));
  const luoghi = await readJson(path.join(ROOT, "data/archive/luogo.json"), []);
  const strutture = await readJson(path.join(ROOT, "data/archive/struttura.json"), []);
  const eventi = await readJson(path.join(ROOT, "data/archive/evento.json"), []);
  const published = [...luoghi, ...strutture, ...eventi].filter((item) => item.status !== false);
  const socialArchive = await loadSocialArchive();
  const socialBySocio = matchSocialPosts(
    capitalePdf.soci.map((row) => {
      const base = byId.get(row.id) || {};
      return { id: row.id, nome: row.nome, tipo: base.tipo || "", comune: base.comune || null };
    }),
    socialArchive,
  );

  const publishedTotals = emptyCounts();
  for (const item of published) addItem(publishedTotals, item, today);

  const soci = capitalePdf.soci
    .filter((row) => row.id !== 1 && norm(row.nome) !== "regione piemonte")
    .map((row) => {
      const base = byId.get(row.id) || {};
      return {
        id: row.id,
        nome: row.nome,
        capitale: row.capitale,
        percentuale: row.percentuale,
        tipo: base.tipo || "",
        comune: base.comune || null,
        sito: base.sito || null,
      };
    });

  const comuni = soci.filter((socio) => socio.tipo === "Comune" && socio.comune);
  const altri = soci.filter((socio) => socio.tipo !== "Comune");

  const iatByComune = new Map();
  for (const ufficio of iat.uffici) {
    ufficio.comuni.forEach((comune, index) => {
      iatByComune.set(normComune(comune), {
        voce: ufficio.voce,
        quota2026: ufficio.quota2026,
        condiviso: ufficio.condiviso,
        principale: index === 0,
        capitaleFoglio: ufficio.capitaleFoglio,
      });
    });
  }

  const comuneRows = comuni.map((socio) => {
    const counts = emptyCounts();
    const needle = normComune(socio.comune);
    for (const item of published) {
      if (comuniOf(item).includes(needle)) addItem(counts, item, today);
    }
    const social = socialBySocio.get(socio.id) || { facebook: 0, instagram: 0, totale: 0 };
    counts.sociali = social.totale;
    const unmatched = !needle;
    const iatInfo = iatByComune.get(needle) || null;
    return {
      ...socio,
      counts,
      social,
      unmatched,
      iatQuota2026: iatInfo ? iatInfo.quota2026 : 0,
      iatNote: iatInfo
        ? iatInfo.condiviso
          ? `Ufficio IAT condiviso ${iatInfo.voce}`
          : iatInfo.voce === "Formazza"
            ? "Foglio IAT: C.S. 2.253,33 include Comune e Pro Loco Formazza; quota = Totale 2025 ufficio"
            : ""
        : "",
      iatPerPunteggio: iatInfo ? (iatInfo.condiviso && !iatInfo.principale ? 0 : iatInfo.quota2026) : 0,
    };
  });

  const altriRows = altri.map((socio) => {
    const counts = emptyCounts();
    const reasons = new Set();
    const skipMatch = skipPortalMatch(socio);
    if (!skipMatch) {
      for (const item of published) {
        const reason = reliablePrivateMatch(socio, item, segnalazioni);
        if (reason) {
          addItem(counts, item, today);
          reasons.add(reason);
        }
      }
    }
    const social = socialBySocio.get(socio.id) || { facebook: 0, instagram: 0, totale: 0 };
    counts.sociali = skipMatch ? 0 : social.totale;
    const hasReliableKey = !skipMatch && (Boolean(socio.sito) || reasons.size > 0 || social.totale > 0);
    const unmatched = !hasReliableKey;
    return {
      ...socio,
      counts,
      social: skipMatch ? { facebook: 0, instagram: 0, totale: 0 } : social,
      unmatched,
      matchReasons: [...reasons, ...(social.totale > 0 && !skipMatch ? ["social"] : [])],
      promozioni: [],
    };
  });

  const comuneCapitale = comuneRows.reduce((sum, row) => sum + row.capitale, 0);
  const comunePresenza = comuneRows.reduce((sum, row) => sum + presenza(row.counts), 0);
  const comuneIat = comuneRows.reduce((sum, row) => sum + row.iatPerPunteggio, 0);
  const comuneBenefici = comuneCapitale + comuneIat;
  const matchedAltri = altriRows.filter((row) => !row.unmatched);
  const altriCapitaleMatched = matchedAltri.reduce((sum, row) => sum + row.capitale, 0);
  const altriPresenza = matchedAltri.reduce((sum, row) => sum + presenza(row.counts), 0);
  const capitaleEsclusaRegione = soci.reduce((sum, row) => sum + row.capitale, 0);

  const valoreUnitarioPresenza = comunePresenza > 0 ? comuneCapitale / comunePresenza : 0;
  for (const row of comuneRows) {
    Object.assign(row, scoreRow(row.capitale, row.counts, false, { capitale: comuneCapitale, presenza: comunePresenza }));
    Object.assign(row, globalBenefitRow(row, { capitale: comuneCapitale, presenza: comunePresenza, iat: comuneIat }));
    const labels = [row.confronto, row.sedeIat ? row.confrontoGlobale : null];
    row.etichetteMiste = labels.includes("riceve di più") && labels.includes("riceve di meno");
    if (row.scarto > 0) row.extraRicevutoEuro = row.scarto * valoreUnitarioPresenza;
    else if (row.sedeIat && row.scartoGlobale > 0) row.extraRicevutoEuro = row.scartoGlobale;
    else row.extraRicevutoEuro = null;
  }

  for (const row of altriRows) {
    Object.assign(
      row,
      scoreRow(row.capitale, row.counts, row.unmatched, { capitale: altriCapitaleMatched, presenza: altriPresenza }),
    );
  }

  const unmatchedComuni = comuneRows.filter((row) => row.unmatched).map((row) => row.nome);
  const unmatchedAltri = altriRows.filter((row) => row.unmatched).map((row) => `${row.id} ${row.nome}`);

  return {
    today,
    fonti: {
      sociPdf: capitalePdf.fonte,
      iatXlsx: iat.fonte,
      totaleCapitalePdf: capitalePdf.totaleCapitale,
      totaleCapitaleEsclusaRegione: capitaleEsclusaRegione,
      capitaleRegioneEsclusa: capitalePdf.soci.find((row) => row.id === 1)?.capitale || 0,
      totaleIat2025: iat.totale2025Foglio,
      sociPdfCount: capitalePdf.soci.length,
    },
    publishedTotals,
    publishedCount: published.length,
    social: {
      peso: PESO_CONTENUTI_SOCIAL,
      posts: (socialArchive.posts || []).length,
      facebook: (socialArchive.posts || []).filter((post) => post.canale === "facebook").length,
      instagram: (socialArchive.posts || []).filter((post) => post.canale === "instagram").length,
      copertura: socialArchive.copertura || {},
      fonti: socialArchive.fonti || {},
      rilevatoIl: socialArchive.rilevatoIl || "",
    },
    comuni: comuneRows,
    altri: altriRows,
    averages: {
      comuneCapitale,
      comunePresenza,
      comuneIat,
      comuneBenefici,
      valoreUnitarioPresenza: comunePresenza > 0 ? comuneCapitale / comunePresenza : 0,
      altriCapitaleMatched,
      altriPresenza,
      incrementoCapitaleComuni: comuneRows.reduce((sum, row) => sum + (row.incrementoCapitaleArrotondato || 0), 0),
      incrementoCapitaleAltri: matchedAltri.reduce((sum, row) => sum + (row.incrementoCapitaleArrotondato || 0), 0),
    },
    unmatchedComuni,
    unmatchedAltri,
    excluded: ["Regione Piemonte"],
  };
}

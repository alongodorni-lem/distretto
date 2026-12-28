import { writeFileSync } from "node:fs";
import path from "node:path";

const RESORTS = [
  "Alpe Devero",
  "Formazza",
  "Lusentino",
  "Macugnaga",
  "Mottarone",
  "San Domenico di Varzo",
];

const ALERT_ZONES = [
  { id: "Piem-A", label: "Zona A · Toce", area: "Novara e Verbano-Cusio-Ossola" },
  { id: "Piem-I", label: "Zona I · Pianura settentrionale", area: "Novara" },
];

function decode(text) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(xml, name) {
  const match = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return match ? decode(match[1].replace(/<[^>]+>/g, " ")) : "";
}

function parseSnow(html) {
  const resorts = [];
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)].map((match) => match[1]);
  for (const name of RESORTS) {
    const row = rows.find((item) => {
      const label = item.match(/<a\b[^>]*>([^<]+)<\/a>/i);
      return label && decode(label[1]) === name;
    });
    if (!row) continue;
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell[1]);
    const status = /alt="aperto"/i.test(cells[1] || "") ? "aperto" : /alt="chiuso"/i.test(cells[1] || "") ? "chiuso" : "n.d.";
    resorts.push({
      name,
      status,
      lifts: decode(cells[2] || "").replace(/<[^>]+>/g, ""),
      slopes: decode(cells[3] || "").replace(/<[^>]+>/g, ""),
      snowMin: decode(cells[4] || "").replace(/<[^>]+>/g, ""),
      snowMax: decode(cells[5] || "").replace(/<[^>]+>/g, ""),
      updated: decode(cells[6] || "").replace(/<[^>]+>/g, ""),
    });
  }
  return {
    source: "https://www.neveitalia.it/bollettino-neve/",
    fetchedAt: new Date().toISOString(),
    resorts,
  };
}

function parseDistrict(block) {
  return {
    id: tag(block, "districtId"),
    name: tag(block, "districtName"),
    sky: tag(block.match(/<skyCondition>[\s\S]*?<\/skyCondition>/)?.[0] || "", "value"),
    min: tag(block.match(/<minimumTemperature>[\s\S]*?<\/minimumTemperature>/)?.[0] || "", "value"),
    max: tag(block.match(/<maximumTemperature>[\s\S]*?<\/maximumTemperature>/)?.[0] || "", "value"),
  };
}

function parseMeteo(xml) {
  const forecasts = [...xml.matchAll(/<forecast>([\s\S]*?)<\/forecast>/g)].map((match) => {
    const block = match[1];
    const districts = [...block.matchAll(/<district>([\s\S]*?)<\/district>/g)]
      .map((item) => parseDistrict(item[1]))
      .filter((item) => item.id === "NO" || item.id === "VB");
    return {
      from: tag(block, "initDate"),
      to: tag(block, "endDate"),
      districts,
    };
  });
  return {
    source: "https://www.arpa.piemonte.it/export/meteoxml/meteo.xml",
    identifier: tag(xml, "identifier"),
    sent: tag(xml, "sent"),
    updated: tag(xml, "updated"),
    nextUpdate: tag(xml, "nextUpdate"),
    summary: tag(xml, "text"),
    forecasts,
  };
}

function alertValue(info, name) {
  const match = info.match(new RegExp(`<valueName>${name}</valueName>\\s*<value>([^<]*)</value>`, "i"));
  return match ? decode(match[1]) : "";
}

function parseAlerts(xml) {
  const infos = [...xml.matchAll(/<info>([\s\S]*?)<\/info>/g)].map((match) => match[1]);
  const zones = ALERT_ZONES.map((zone) => {
    const info = infos.find((block) => tag(block, "areaDesc") === zone.id) || "";
    const risks = ["IDROGEOLOGICO", "IDRAULICO", "TEMPORALI", "NEVE", "VALANGHE"].map((risk) => ({
      risk,
      today: alertValue(info, `${risk}_1224`),
      tomorrow: alertValue(info, `${risk}_2436`),
    }));
    const levels = risks.flatMap((item) => [item.today, item.tomorrow]).filter(Boolean);
    const rank = { ROSSO: 4, ARANCIONE: 3, GIALLO: 2, VERDE: 1, BIANCO: 0 };
    const highest = levels.sort((a, b) => (rank[b] || 0) - (rank[a] || 0))[0] || "VERDE";
    return {
      ...zone,
      event: tag(info, "event") || highest,
      effects: alertValue(info, "EFFETTI SUL TERRITORIO") || tag(info, "value"),
      highest,
      risks,
    };
  });
  return {
    source: "https://www.arpa.piemonte.it/export/xmlcap/allerta.xml",
    identifier: tag(xml, "identifier"),
    sent: tag(xml, "sent"),
    onset: tag(infos[0] || "", "onset"),
    expires: tag(infos[0] || "", "expires"),
    zones,
  };
}

async function read(url) {
  const response = await fetch(url, { headers: { "User-Agent": "DistrettoLaghiLocal/1.0" }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.text();
}

const snowHtml = await read("https://www.neveitalia.it/bollettino-neve/");
const meteoXml = await read("https://www.arpa.piemonte.it/export/meteoxml/meteo.xml");
const alertXml = await read("https://www.arpa.piemonte.it/export/xmlcap/allerta.xml");
const payload = {
  refreshedAt: new Date().toISOString(),
  snow: parseSnow(snowHtml),
  meteo: parseMeteo(meteoXml),
  alerts: parseAlerts(alertXml),
};

if (payload.snow.resorts.length !== RESORTS.length) {
  throw new Error(`Bollettino neve incompleto: ${payload.snow.resorts.map((item) => item.name).join(", ")}`);
}

const out = path.resolve("public/bollettini.json");
writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`Bollettini aggiornati: ${payload.snow.resorts.length} località, meteo ${payload.meteo.identifier}, allerta ${payload.alerts.identifier}`);

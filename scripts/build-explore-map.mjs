import { readFileSync, writeFileSync } from "node:fs";

const NOVARA = [
  "Ameno", "Armeno", "Arona", "Bolzano Novarese", "Castelletto sopra Ticino", "Colazza",
  "Dormelletto", "Gozzano", "Lesa", "Massino Visconti", "Meina", "Miasino", "Nebbiuno",
  "Oleggio Castello", "Orta San Giulio", "Pella", "Pettenasco", "Pisano", "Pogno",
  "San Maurizio d'Opaglio",
];

const ZONES = {
  ossola: [
    "Antrona Schieranco", "Baceno", "Bannio Anzino", "Beura-Cardezza", "Bognanco", "Borgomezzavalle",
    "Calasca-Castiglione", "Ceppo Morelli", "Craveggia", "Crevoladossola", "Crodo", "Domodossola",
    "Druogno", "Formazza", "Macugnaga", "Malesco", "Masera", "Montecrestese", "Montescheno",
    "Ornavasso", "Pallanzeno", "Piedimulera", "Pieve Vergonte", "Premia", "Premosello-Chiovenda",
    "Re", "Santa Maria Maggiore", "Toceno", "Trasquera", "Trontano", "Vanzone con San Carlo",
    "Varzo", "Villadossola", "Villette", "Vogogna",
  ],
  mergozzo: ["Mergozzo", "Gravellona Toce", "Anzola d'Ossola"],
  orta: [
    "Arola", "Casale Corte Cerro", "Cesara", "Germagno", "Loreglia", "Madonna del Sasso", "Massiola",
    "Nonio", "Omegna", "Quarna Sopra", "Quarna Sotto", "Valstrona", "Ameno", "Armeno",
    "Bolzano Novarese", "Gozzano", "Miasino", "Orta San Giulio", "Pella", "Pettenasco", "Pogno",
    "San Maurizio d'Opaglio",
  ],
  mottarone: ["Gignese"],
  vergante: [
    "Belgirate", "Brovello-Carpugnino", "Arona", "Colazza", "Lesa", "Massino Visconti", "Meina",
    "Nebbiuno", "Oleggio Castello", "Pisano",
  ],
  maggiore: [
    "Arizzano", "Aurano", "Baveno", "Bee", "Cambiasca", "Cannero Riviera", "Cannobio", "Caprezzo",
    "Cossogno", "Ghiffa", "Gurro", "Intragna", "Miazzina", "Oggebbio", "Premeno",
    "San Bernardino Verbano", "Stresa", "Trarego Viggiona", "Valle Cannobina", "Verbania", "Vignone",
    "Castelletto sopra Ticino", "Dormelletto",
  ],
};

const zoneOf = new Map();
for (const [zone, names] of Object.entries(ZONES)) {
  for (const name of names) zoneOf.set(name.toLowerCase(), zone);
}

function ringsOf(geometry) {
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

function perpendicular(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = Math.hypot(dx, dy) || 1;
  return Math.abs(dy * point[0] - dx * point[1] + end[0] * start[1] - end[1] * start[0]) / length;
}

function simplify(points, tolerance) {
  if (points.length <= 4) return points;
  let max = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const distance = perpendicular(points[i], points[0], points[points.length - 1]);
    if (distance > max) {
      max = distance;
      index = i;
    }
  }
  if (max <= tolerance) return [points[0], points[points.length - 1]];
  const left = simplify(points.slice(0, index + 1), tolerance);
  const right = simplify(points.slice(index), tolerance);
  return left.slice(0, -1).concat(right);
}

function simplifyRing(points, tolerance) {
  const open = points.length > 1 && points[0][0] === points[points.length - 1][0] && points[0][1] === points[points.length - 1][1]
    ? points.slice(0, -1)
    : points;
  if (open.length < 3) return points;
  let far = 1;
  let best = 0;
  for (let i = 1; i < open.length; i += 1) {
    const distance = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]);
    if (distance > best) {
      best = distance;
      far = i;
    }
  }
  const first = simplify(open.slice(0, far + 1), tolerance);
  const second = simplify(open.slice(far).concat([open[0]]), tolerance);
  const ring = first.slice(0, -1).concat(second);
  return ring;
}

function centroid(rings) {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const ring of rings) {
    for (const point of ring) {
      x += point[0];
      y += point[1];
      n += 1;
    }
  }
  return n ? [x / n, y / n] : [0, 0];
}

const geo = JSON.parse(readFileSync("data/cache/limits_IT_municipalities.geojson", "utf8"));
const district = geo.features.filter((feature) => {
  const name = feature.properties.name;
  if (feature.properties.prov_istat_code === "103") return true;
  return feature.properties.prov_istat_code === "003" && NOVARA.includes(name);
});

const missing = [...zoneOf.keys()].filter((name) => !district.some((feature) => feature.properties.name.toLowerCase() === name));
const unassigned = district.filter((feature) => !zoneOf.has(feature.properties.name.toLowerCase())).map((feature) => feature.properties.name);
if (missing.length || unassigned.length || district.length !== 94) {
  console.error({ count: district.length, missing, unassigned });
  process.exit(1);
}

const projected = district.map((feature) => {
  const rings = ringsOf(feature.geometry).map((ring) => ring.map(([lon, lat]) => {
    const x = lon * Math.cos((46 * Math.PI) / 180);
    const y = -lat;
    return [x, y];
  }));
  return { name: feature.properties.name, zone: zoneOf.get(feature.properties.name.toLowerCase()), rings };
});

let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
for (const comune of projected) {
  for (const ring of comune.rings) {
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
}

const width = 920;
const height = 760;
const pad = 28;
const scale = Math.min((width - pad * 2) / (maxX - minX), (height - pad * 2) / (maxY - minY));
const offsetX = (width - (maxX - minX) * scale) / 2;
const offsetY = (height - (maxY - minY) * scale) / 2;

function project(point) {
  return [
    offsetX + (point[0] - minX) * scale,
    offsetY + (point[1] - minY) * scale,
  ];
}

const comuni = projected.map((comune) => {
  const paths = comune.rings.map((ring) => {
    const simplified = simplifyRing(ring.map(project), 0.8);
    return simplified.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(" ") + " Z";
  });
  const center = project(centroid(comune.rings));
  return { zone: comune.zone, d: paths.join(" "), x: Number(center[0].toFixed(1)), y: Number(center[1].toFixed(1)) };
});

const labels = Object.keys(ZONES).map((zone) => {
  const members = comuni.filter((comune) => comune.zone === zone);
  const x = members.reduce((sum, comune) => sum + comune.x, 0) / members.length;
  const y = members.reduce((sum, comune) => sum + comune.y, 0) / members.length;
  return { zone, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
});

const output = { width, height, comuni, labels };
writeFileSync("src/data/explore-map.json", JSON.stringify(output));
console.log(`comuni ${comuni.length}, paths ${comuni.reduce((sum, comune) => sum + comune.d.length, 0)} chars`);
for (const label of labels) console.log(label.zone, label.x, label.y);

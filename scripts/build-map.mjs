// Muuntaa raa'an OSM-datan pelin kartaksi: public/pori.json
// Koordinaatit ovat desimetrejä origosta: x = itä, z = etelä.
import fs from 'node:fs';

const LAT0 = 61.4745, LON0 = 21.7925;
const BB = { s: 61.443, w: 21.728, n: 61.506, e: 21.857 };
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 111412;
const X = (lon) => Math.round((lon - LON0) * KX * 10);
const Z = (lat) => Math.round(-(lat - LAT0) * KZ * 10);
const raw = (n) => JSON.parse(fs.readFileSync(`data/raw/${n}.json`, 'utf8')).elements;

let seed = 20261223;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// --- geometria (litteät taulukot [x,z,x,z,...]) ---
const flat = (geom) => {
  const o = [];
  for (const p of geom) {
    if (!p) continue;
    const x = X(p.lon), z = Z(p.lat), n = o.length;
    if (n && o[n - 2] === x && o[n - 1] === z) continue;
    o.push(x, z);
  }
  return o;
};
const open = (r) => (r.length > 4 && r[0] === r.at(-2) && r[1] === r.at(-1) ? r.slice(0, -2) : r);
const area = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 200; // m²
};
const centroid = (r) => {
  let x = 0, z = 0;
  for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; }
  return [x / (r.length / 2), z / (r.length / 2)];
};
const inside = (x, z, r) => {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
};
const inPoly = (x, z, p) => inside(x, z, p[0]) && !p.slice(1).some((h) => inside(x, z, h));
const bounds = (r) => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]);
  }
  return [a, b, c, d];
};
const nearSeg = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  const x = ax + dx * t, z = az + dz * t;
  return [Math.hypot(px - x, pz - z), x, z];
};
/** Monikulmiot elementistä: [[ulkorengas, ...reiät], ...] */
function polys(e) {
  if (e.type === 'way') {
    const r = flat(e.geometry ?? []);
    if (r.length < 8 || r[0] !== r.at(-2) || r[1] !== r.at(-1)) return [];
    return [[open(r)]];
  }
  const join = (role) => {
    const parts = (e.members ?? []).filter((m) => m.geometry && (m.role || 'outer') === role).map((m) => flat(m.geometry));
    const rings = [];
    while (parts.length) {
      let r = parts.pop();
      for (let hit = true; hit && !(r[0] === r.at(-2) && r[1] === r.at(-1)); ) {
        hit = false;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p[0] === r.at(-2) && p[1] === r.at(-1)) r = r.concat(p.slice(2));
          else if (p.at(-2) === r.at(-2) && p.at(-1) === r.at(-1)) {
            const q = [];
            for (let k = p.length - 4; k >= 0; k -= 2) q.push(p[k], p[k + 1]);
            r = r.concat(q);
          } else continue;
          parts.splice(i, 1); hit = true; break;
        }
      }
      if (r.length >= 8 && r[0] === r.at(-2) && r[1] === r.at(-1)) rings.push(open(r));
    }
    return rings;
  };
  const holes = join('inner');
  return join('outer').map((o) => [o, ...holes.filter((h) => inside(h[0], h[1], o))]);
}
class Grid {
  constructor(size = 500) { this.s = size; this.m = new Map(); }
  add(b, v) {
    for (let i = Math.floor(b[0] / this.s); i <= Math.floor(b[2] / this.s); i++)
      for (let j = Math.floor(b[1] / this.s); j <= Math.floor(b[3] / this.s); j++) {
        const k = i * 100003 + j;
        let a = this.m.get(k);
        if (!a) this.m.set(k, (a = []));
        a.push(v);
      }
  }
  at(x, z) { return this.m.get(Math.floor(x / this.s) * 100003 + Math.floor(z / this.s)) ?? []; }
  near(x, z, r) {
    const s = new Set();
    for (let i = Math.floor((x - r) / this.s); i <= Math.floor((x + r) / this.s); i++)
      for (let j = Math.floor((z - r) / this.s); j <= Math.floor((z + r) / this.s); j++)
        for (const v of this.m.get(i * 100003 + j) ?? []) s.add(v);
    return s;
  }
}

// --- alueet ---
const AREA = {
  residential: 0, garages: 0, farmland: 1, farmyard: 1, meadow: 2, grass: 2, park: 2, garden: 2, golf_course: 2, cemetery: 2,
  allotments: 2, plant_nursery: 2, flowerbed: 2, forest: 3, wood: 3, scrub: 3, wetland: 2,
  industrial: 4, commercial: 4, retail: 4, institutional: 4, education: 4, pitch: 5, track: 5, parking: 6, water: 7, riverbank: 7, beach: 8,
};
const areas = [];
for (const e of raw('areas')) {
  const t = e.tags;
  const k = AREA[t.natural] ?? AREA[t.waterway] ?? AREA[t.amenity] ?? AREA[t.leisure] ?? AREA[t.landuse];
  if (k === undefined || (t.amenity === 'parking' && ['underground', 'multi-storey', 'rooftop'].includes(t.parking))) continue;
  for (const p of polys(e)) areas.push({ k, p, b: bounds(p[0]) });
}
const areaGrid = new Grid(2000);
areas.forEach((a) => areaGrid.add(a.b, a));
const inKind = (x, z, k) => areaGrid.at(x, z).some((a) => a.k === k && x >= a.b[0] && x <= a.b[2] && z >= a.b[1] && z <= a.b[3] && inPoly(x, z, a.p));

// --- tiet ---
const W = {
  trunk: 8, primary: 8, secondary: 8, tertiary: 7, residential: 6, unclassified: 6, living_street: 5, service: 4.5, pedestrian: 5,
  trunk_link: 5, primary_link: 5, secondary_link: 5, tertiary_link: 5, track: 3, cycleway: 3, footway: 2.2, path: 1.8, bridleway: 1.8,
};
const DRIVE = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)/;
// luokka: 0 kevyt liikenne, 1 pihatie, 2 asuinkatu, 3 kokoojakatu, 4 pääväylä
const cls = (h) => (/^(trunk|primary)/.test(h) ? 4 : /^(secondary|tertiary)/.test(h) ? 3 : /^(residential|unclassified|living)/.test(h) ? 2 : h === 'service' ? 1 : 0);
const LIMIT = { trunk: 80, primary: 60, secondary: 50, tertiary: 50, residential: 40, unclassified: 40, living_street: 20, service: 20 };
const roads = [];
for (const e of raw('roads')) {
  const t = e.tags, h = t.highway;
  if (!W[h] || !e.geometry || t.area === 'yes' || (t.tunnel && t.tunnel !== 'no')) continue;
  const d = DRIVE.test(h) ? 1 : 0;
  const lanes = parseFloat(t.lanes);
  let w = d && lanes ? Math.max(W[h] === 5 ? 5 : 4.5, lanes * 3.5) : W[h];
  if (h === 'service' && t.service === 'parking_aisle') w = 5.5;
  const p = flat(e.geometry);
  if (p.length < 4) continue;
  if (t.oneway === '-1') { const q = []; for (let k = p.length - 2; k >= 0; k -= 2) q.push(p[k], p[k + 1]); p.splice(0, p.length, ...q); }
  roads.push({
    c: cls(h), d, w: Math.round(w * 10), n: t.name ?? '', v: d ? parseInt(t.maxspeed) || LIMIT[h.replace('_link', '')] : 0,
    o: d && ['yes', '-1', '1'].includes(t.oneway) || t.junction === 'roundabout' ? 1 : 0, p,
  });
}
// Vain suurin yhtenäinen ajoverkko kelpaa pysähdyspaikoiksi ja reititykseen.
const par = new Map();
const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
const key = (x, z) => x + ',' + z;
for (const r of roads) if (r.d) for (let i = 0; i < r.p.length; i += 2) {
  const k = key(r.p[i], r.p[i + 1]);
  if (!par.has(k)) par.set(k, k);
  if (i) par.set(find(k), find(key(r.p[i - 2], r.p[i - 1])));
}
const size = new Map();
for (const k of par.keys()) { const f = find(k); size.set(f, (size.get(f) ?? 0) + 1); }
const main = [...size].sort((a, b) => b[1] - a[1])[0][0];
const roadGrid = new Grid(500);
for (const r of roads) {
  r.m = r.d && find(key(r.p[0], r.p[1])) === main;
  for (let i = 0; i + 3 < r.p.length; i += 2) {
    const [a, b, c, d] = r.p.slice(i, i + 4), h = r.w / 2;
    roadGrid.add([Math.min(a, c) - h, Math.min(b, d) - h, Math.max(a, c) + h, Math.max(b, d) + h], { r, a, b, c, d });
  }
}

// --- rakennukset ---
// lajit: 0 omakotitalo, 1 kerrostalo, 2 halli/liike, 3 varasto/autotalli, 4 katos, 5 kirkko
const levels = (t) => parseFloat(t['building:levels']);
const buildings = [];
let guessed = 0;
for (const e of raw('buildings')) {
  const t = e.tags;
  if (t.building === 'no' || t.location === 'underground') continue;
  for (const p of polys(e)) {
    const a = Math.abs(area(p[0])), [cx, cz] = centroid(p[0]), b = t.building, lv = levels(t);
    if (a < 6) continue;
    const biz = inKind(cx, cz, 4);
    const centre = Math.hypot(cx - X(21.7966), cz - Z(61.4861)) / 10;
    let k;
    if (/^(roof|carport|grandstand)$/.test(b)) k = 4;
    else if (b === 'church') k = 5;
    else if (/^(garage|garages|shed|hut|kiosk|greenhouse)$/.test(b)) k = 3;
    else if (/^(house|detached|semidetached_house|terrace)$/.test(b)) k = 0;
    else if (/^(apartments|school|hospital|public|kindergarten|train_station)$/.test(b)) k = 1;
    else if (/^(commercial|industrial|retail|warehouse|hangar|service)$/.test(b)) k = a < 60 ? 3 : 2;
    else if (a < 60) k = 3;
    else if (lv >= 3) k = 1;
    else if (biz) k = 2;
    else if (a < 320) k = 0;
    else k = a > 2500 ? 2 : 1;
    let h = parseFloat(t.height);
    if (!(h > 1)) {
      if (lv) h = lv * (k === 2 ? 4.2 : 3) + 0.8;
      else {
        guessed++;
        h = [a > 90 && rnd() < 0.35 ? 5.6 : 3.4, centre < 1300 ? 10 + Math.floor(rnd() * 4) * 3 : 6.6, a > 1500 ? 7.5 : 5.5, 2.7, 3.6, 13][k];
      }
    }
    buildings.push({ k, h: Math.round(h * 10), p, a, b: bounds(p[0]) });
  }
}
const bGrid = new Grid(500);
buildings.forEach((b) => bGrid.add(b.b, b));
const inBuilding = (x, z, solid = true) => bGrid.at(x, z).find((b) => (!solid || b.k !== 4) && inPoly(x, z, b.p));
const wallDist = (x, z, r) => {
  let m = Infinity;
  for (const b of bGrid.near(x, z, r)) if (b.k !== 4) for (const q of b.p) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2)
    m = Math.min(m, nearSeg(x, z, q[j], q[j + 1], q[i], q[i + 1])[0]);
  return m;
};

// --- kaupat ja laturit ---
/** Lähin vapaa kohta ajoverkolla. */
function stop(x, z, self) {
  let best = null;
  for (const s of roadGrid.near(x, z, 2500)) {
    if (!s.r.m) continue;
    const n = Math.max(1, Math.ceil(Math.hypot(s.c - s.a, s.d - s.b) / 50));
    for (let i = 0; i <= n; i++) {
      const px = s.a + ((s.c - s.a) * i) / n, pz = s.b + ((s.d - s.b) * i) / n;
      let d = Math.hypot(px - x, pz - z);
      if (self) { d = Infinity; for (let q = self.p[0], k = 0, j = q.length - 2; k < q.length; j = k, k += 2) d = Math.min(d, nearSeg(px, pz, q[j], q[j + 1], q[k], q[k + 1])[0]); }
      d += [0, 0, 150, 400, 900][s.r.c]; // pihatie voittaa kadun
      if (best && d >= best[0]) continue;
      if (inBuilding(px, pz) || wallDist(px, pz, 300) < 28) continue;
      best = [d, Math.round(px), Math.round(pz)];
    }
  }
  return best && [best[1], best[2]];
}
const CHAIN = [[/prisma/i, 'prisma'], [/s-market|sale/i, 's'], [/abc/i, 'abc'], [/citymarket|k-super|k-market|neste/i, 'k'], [/lidl/i, 'lidl']];
const stores = [], chargers = [], trees = [];
for (const e of raw('pois')) {
  const t = e.tags, g = e.center ?? e, x = X(g.lon), z = Z(g.lat);
  if (t.natural === 'tree') { if (!inBuilding(x, z, false)) trees.push(x, z); continue; }
  if (t.shop) {
    const b = inBuilding(x, z);
    const s = stop(x, z, b);
    if (!s) { console.warn('ei pysähdyspaikkaa', t.name); continue; }
    const name = (t.name ?? t.brand ?? 'Kauppa').trim();
    if (b) { b.s = stores.length; b.k = b.k === 1 ? 1 : 2; b.h = Math.max(b.h, 55); }
    stores.push({ n: name, a: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), c: CHAIN.find((c) => c[0].test(name))?.[1] ?? 'muu', big: t.shop === 'supermarket' ? 1 : 0, x, z, s, h: b ? b.h : 50 });
  } else {
    const out = Object.entries(t).filter(([k]) => /^socket:.*:output$/.test(k)).map(([, v]) => parseFloat(v)).filter(Boolean);
    const s = stop(x, z);
    if (!s) continue;
    const name = t.name ?? t.operator ?? t.brand ?? 'Latauspiste';
    if (chargers.some((c) => Math.hypot(c.x - x, c.z - z) < 400)) continue;
    // Tehon puuttuessa arvio: huoltamo- ja pikaruokapaikat nopeita, muut 22 kW.
    chargers.push({ n: name, kw: out.length ? Math.max(...out) : /abc|mcdonald/i.test(name) ? 150 : 22, e: out.length ? 0 : 1, x, z, s });
  }
}

// --- puut ---
const box = [X(BB.w), Z(BB.n), X(BB.e), Z(BB.s)];
const free = (x, z) => {
  if (x < box[0] || x > box[2] || z < box[1] || z > box[3] || inBuilding(x, z, false) || wallDist(x, z, 30) < 25) return false;
  for (const s of roadGrid.near(x, z, 30)) if (nearSeg(x, z, s.a, s.b, s.c, s.d)[0] < s.r.w / 2 + 22) return false;
  return !inKind(x, z, 7) && !inKind(x, z, 6) && !inKind(x, z, 5);
};
const STEP = { 3: 150, 0: 330, 2: 420 };
for (const a of areas) {
  const st = STEP[a.k];
  if (!st) continue;
  for (let x = Math.max(a.b[0], box[0]); x < Math.min(a.b[2], box[2]); x += st)
    for (let z = Math.max(a.b[1], box[1]); z < Math.min(a.b[3], box[3]); z += st) {
      const px = Math.round(x + rnd() * st), pz = Math.round(z + rnd() * st);
      if ((a.k === 3 || rnd() < 0.6) && inPoly(px, pz, a.p) && free(px, pz)) trees.push(px, pz);
    }
}

const rail = raw('rail').filter((e) => e.geometry && !e.tags.tunnel).map((e) => flat(e.geometry));
const out = {
  box, areas: areas.map((a) => [a.k, ...a.p]), roads: roads.map((r) => [r.c, r.d, r.w, r.v, r.o, r.m ? 1 : 0, r.n, r.p]),
  buildings: buildings.map((b) => [b.k, b.h, b.s ?? -1, ...b.p]), stores, chargers, trees, rail,
};
fs.writeFileSync('public/pori.json', JSON.stringify(out));
console.log({ areas: areas.length, roads: roads.length, buildings: buildings.length, guessedHeights: guessed, trees: trees.length / 2, box, MB: (fs.statSync('public/pori.json').size / 1e6).toFixed(1) });
for (const s of stores) console.log(s.n, '|', s.a, '|', s.c, 'pysähdys', Math.round(Math.hypot(s.x - s.s[0], s.z - s.s[1]) / 10) + ' m');
for (const c of chargers) console.log('⚡', c.n, c.kw + ' kW' + (c.e ? ' (arvio)' : ''));

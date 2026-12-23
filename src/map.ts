/** Kartta-aineisto, törmäykset, tienhaku ja reititys. Yksikkö: metri, x = itä, z = etelä. */

export interface Road { cls: number; drive: boolean; w: number; limit: number; oneway: boolean; main: boolean; name: string; p: number[] }
export interface Building { kind: number; h: number; store: number; rings: number[][] }
export interface Area { kind: number; rings: number[][] }
export interface Store { name: string; addr: string; chain: string; big: boolean; x: number; z: number; sx: number; sz: number; h: number }
export interface Charger { name: string; kw: number; guess: boolean; x: number; z: number; sx: number; sz: number }
export interface Seg { road: Road; ax: number; az: number; bx: number; bz: number; a: number; b: number }
/** Suunnattu kaari ajoverkossa; dx/dz on yksikkövektori. */
export interface Edge { a: number; b: number; ax: number; az: number; bx: number; bz: number; dx: number; dz: number; len: number; road: Road }
export interface RoadHit { seg: Seg; d: number; x: number; z: number }

export const AREA = { INDUSTRIAL: 4, PARKING: 6, WATER: 7 };

class Grid<T> {
  private m = new Map<number, T[]>();
  constructor(private s: number) {}
  private k(i: number, j: number) { return i * 100003 + j; }
  add(x0: number, z0: number, x1: number, z1: number, v: T) {
    for (let i = Math.floor(x0 / this.s); i <= Math.floor(x1 / this.s); i++)
      for (let j = Math.floor(z0 / this.s); j <= Math.floor(z1 / this.s); j++) {
        const a = this.m.get(this.k(i, j));
        if (a) a.push(v); else this.m.set(this.k(i, j), [v]);
      }
  }
  near(x: number, z: number, r: number): T[] {
    const o: T[] = [];
    for (let i = Math.floor((x - r) / this.s); i <= Math.floor((x + r) / this.s); i++)
      for (let j = Math.floor((z - r) / this.s); j <= Math.floor((z + r) / this.s); j++) {
        const a = this.m.get(this.k(i, j));
        if (a) for (const v of a) o.push(v);
      }
    return o;
  }
}

function closest(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number, number] {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  const x = ax + dx * t, z = az + dz * t;
  return [Math.hypot(px - x, pz - z), x, z];
}
function inRing(x: number, z: number, r: number[]) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
}

export class CityMap {
  box!: number[];
  areas: Area[] = [];
  roads: Road[] = [];
  buildings: Building[] = [];
  stores: Store[] = [];
  chargers: Charger[] = [];
  trees: number[] = [];
  rail: number[][] = [];

  edges: Edge[] = [];
  /** Solmusta lähtevien kaarien indeksit. */
  out: number[][] = [];
  /** Solmut, joissa vähintään kolme katua kohtaa. */
  junctions = new Set<number>();
  private segs = new Grid<Seg>(50);
  private walls = new Grid<number[]>(20);
  private treeGrid = new Grid<number>(20);
  private areaGrid = new Grid<Area>(200);
  private nodeX: number[] = [];
  private nodeZ: number[] = [];
  /** Käänteinen verkko: rev[solmu] = [edellinen, sekunnit, ...] */
  private rev: number[][] = [];
  private next = new Int32Array(0);
  private cost = new Float64Array(0);
  private goal = { x: 0, z: 0, seg: null as Seg | null };

  static async load(url: string) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Karttaa ei voitu ladata (${res.status})`);
    return new CityMap(await res.json());
  }

  constructor(j: any) {
    const m = (a: number[]) => a.map((v) => v / 10);
    this.box = m(j.box);
    this.areas = j.areas.map(([kind, ...r]: any) => ({ kind, rings: r.map(m) }));
    this.roads = j.roads.map(([cls, d, w, limit, o, main, name, p]: any) => ({ cls, drive: !!d, w: w / 10, limit, oneway: !!o, main: !!main, name, p: m(p) }));
    this.buildings = j.buildings.map(([kind, h, store, ...r]: any) => ({ kind, h: h / 10, store, rings: r.map(m) }));
    this.stores = j.stores.map((s: any) => ({ name: s.n, addr: s.a, chain: s.c, big: !!s.big, x: s.x / 10, z: s.z / 10, sx: s.s[0] / 10, sz: s.s[1] / 10, h: s.h / 10 }));
    this.chargers = j.chargers.map((c: any) => ({ name: c.n, kw: c.kw, guess: !!c.e, x: c.x / 10, z: c.z / 10, sx: c.s[0] / 10, sz: c.s[1] / 10 }));
    this.trees = m(j.trees);
    this.rail = j.rail.map(m);
    this.index();
  }

  private index() {
    const ids = new Map<string, number>();
    const node = (x: number, z: number) => {
      const k = x + ',' + z;
      let i = ids.get(k);
      if (i === undefined) { i = this.nodeX.length; ids.set(k, i); this.nodeX.push(x); this.nodeZ.push(z); this.rev.push([]); this.out.push([]); }
      return i;
    };
    for (const road of this.roads) {
      const p = road.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
        const a = road.main ? node(ax, az) : -1, b = road.main ? node(bx, bz) : -1;
        const h = road.w / 2;
        this.segs.add(Math.min(ax, bx) - h, Math.min(az, bz) - h, Math.max(ax, bx) + h, Math.max(az, bz) + h, { road, ax, az, bx, bz, a, b });
        if (road.main) {
          const t = Math.hypot(bx - ax, bz - az) / (road.limit / 3.6) + (road.cls === 1 ? 0.5 : 0);
          this.rev[b].push(a, t);
          if (!road.oneway) this.rev[a].push(b, t);
          const len = Math.hypot(bx - ax, bz - az);
          if (len > 0) for (const f of road.oneway ? [1] : [1, -1]) {
            const [p0, q0, p1, q1] = f > 0 ? [ax, az, bx, bz] : [bx, bz, ax, az];
            this.out[f > 0 ? a : b].push(this.edges.length);
            this.edges.push({ a: f > 0 ? a : b, b: f > 0 ? b : a, ax: p0, az: q0, bx: p1, bz: q1, dx: (p1 - p0) / len, dz: (q1 - q0) / len, len, road });
          }
        }
      }
    }
    const nb = new Map<number, Set<number>>();
    for (const e of this.edges) if (e.road.cls >= 2) for (const [n, m] of [[e.a, e.b], [e.b, e.a]]) { const s = nb.get(n); if (s) s.add(m); else nb.set(n, new Set([m])); }
    for (const [n, s] of nb) if (s.size > 2) this.junctions.add(n);
    for (const b of this.buildings) {
      if (b.kind === 4) continue;
      for (const r of b.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        this.walls.add(Math.min(r[i], r[j]), Math.min(r[i + 1], r[j + 1]), Math.max(r[i], r[j]), Math.max(r[i + 1], r[j + 1]), [r[j], r[j + 1], r[i], r[i + 1]]);
    }
    for (let i = 0; i < this.trees.length; i += 2) this.treeGrid.add(this.trees[i], this.trees[i + 1], this.trees[i], this.trees[i + 1], i);
    for (const a of this.areas) {
      if (a.kind !== AREA.WATER && a.kind !== AREA.PARKING && a.kind !== AREA.INDUSTRIAL) continue;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      const r = a.rings[0], [bx0, bz0, bx1, bz1] = this.box;
      for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      this.areaGrid.add(Math.max(x0, bx0 - 400), Math.max(z0, bz0 - 400), Math.min(x1, bx1 + 400), Math.min(z1, bz1 + 400), a);
    }
  }

  inArea(x: number, z: number, kind: number) {
    return this.areaGrid.near(x, z, 0).some((a) => a.kind === kind && inRing(x, z, a.rings[0]) && !a.rings.slice(1).some((h) => inRing(x, z, h)));
  }

  /** Lähin tie; hx/hz (kulkusuunta) suosii samansuuntaista tietä risteyksissä. */
  nearestRoad(x: number, z: number, r: number, opt: { drive?: boolean; main?: boolean; hx?: number; hz?: number } = {}): RoadHit | null {
    let best: RoadHit | null = null, score = Infinity;
    for (const seg of this.segs.near(x, z, r)) {
      if ((opt.drive && !seg.road.drive) || (opt.main && !seg.road.main)) continue;
      const [d, px, pz] = closest(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      if (d > r) continue;
      let s = d;
      if (opt.hx !== undefined && opt.hz !== undefined) {
        const l = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az) || 1;
        const dot = ((seg.bx - seg.ax) * opt.hx + (seg.bz - seg.az) * opt.hz) / l;
        s += (1 - (seg.road.oneway ? Math.max(0, dot) : Math.abs(dot))) * 6;
      }
      if (s < score) { score = s; best = { seg, d, x: px, z: pz }; }
    }
    return best;
  }

  /** Työntää ympyrän ulos seinistä ja puista. Palauttaa siirron tai null. */
  pushOut(x: number, z: number, r: number): { x: number; z: number } | null {
    let dx = 0, dz = 0, hit = false;
    const fix = (px: number, pz: number, rad: number) => {
      const cx = x + dx, cz = z + dz, d = Math.hypot(cx - px, cz - pz);
      if (d >= rad || d < 1e-6) return;
      dx += ((cx - px) / d) * (rad - d); dz += ((cz - pz) / d) * (rad - d); hit = true;
    };
    for (const w of this.walls.near(x, z, r)) {
      const c = closest(x + dx, z + dz, w[0], w[1], w[2], w[3]);
      fix(c[1], c[2], r);
    }
    for (const i of this.treeGrid.near(x, z, r + 0.3)) fix(this.trees[i], this.trees[i + 1], r + 0.25);
    return hit ? { x: dx, z: dz } : null;
  }

  /** Ylittääkö siirtymä jonkin seinän? Estää nopeaa autoa hyppäämästä seinän läpi. */
  crossesWall(x0: number, z0: number, x1: number, z1: number) {
    const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
    return this.walls.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 0.1).some(([ax, az, bx, bz]) =>
      side(ax, az, bx, bz, x0, z0) > 0 !== side(ax, az, bx, bz, x1, z1) > 0 && side(x0, z0, x1, z1, ax, az) > 0 !== side(x0, z0, x1, z1, bx, bz) > 0);
  }

  /** Latauspaikka: tolppa ja auton paikka sen vieressä, poissa ajoradalta. */
  bay(c: Charger) {
    const d = Math.hypot(c.x - c.sx, c.z - c.sz) || 1, ux = (c.x - c.sx) / d, uz = (c.z - c.sz) / d;
    const at = (r: number) => ({ x: c.sx + ux * r, z: c.sz + uz * r });
    let r = Math.min(d, 4.5);
    for (; r < d; r += 0.25) { const p = at(r - 1.6), n = this.nearestRoad(p.x, p.z, 25, { main: true }); if (!n || n.d - n.seg.road.w / 2 > 1) break; }
    return { post: at(r), car: at(r - 1.6), yaw: Math.atan2(-uz, ux) };
  }

  // --- reititys: Dijkstra maalista taaksepäin, joten uudelleenreititys on ilmainen ---
  setGoal(x: number, z: number) {
    const n = this.nodeX.length;
    this.next = new Int32Array(n).fill(-1);
    this.cost = new Float64Array(n).fill(Infinity);
    const hit = this.nearestRoad(x, z, 60, { main: true });
    this.goal = { x, z, seg: hit?.seg ?? null };
    if (!hit) return;
    const heap: [number, number][] = [];
    const push = (c: number, v: number) => {
      let i = heap.push([c, v]) - 1;
      while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let s = i; const l = 2 * i + 1;
          if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[s][0]) s = l + 1;
          if (s === i) break;
          [heap[s], heap[i]] = [heap[i], heap[s]]; i = s;
        }
      }
      return top;
    };
    const s = hit.seg, sp = s.road.limit / 3.6;
    const seed = (v: number) => { this.cost[v] = Math.hypot(this.nodeX[v] - x, this.nodeZ[v] - z) / sp; push(this.cost[v], v); };
    seed(s.a);
    if (!s.road.oneway) seed(s.b);
    while (heap.length) {
      const [c, v] = pop();
      if (c > this.cost[v]) continue;
      const e = this.rev[v];
      for (let i = 0; i < e.length; i += 2) if (c + e[i + 1] < this.cost[e[i]]) { this.cost[e[i]] = c + e[i + 1]; this.next[e[i]] = v; push(c + e[i + 1], e[i]); }
    }
  }

  /** Reitti maaliin pistelistana [x,z,...] ja sen pituus metreinä. */
  route(x: number, z: number, hx: number, hz: number): { p: number[]; len: number } | null {
    const hit = this.nearestRoad(x, z, 120, { main: true, hx, hz });
    if (!hit || !this.goal.seg) return null;
    const p = [hit.x, hit.z];
    const s = hit.seg;
    const straight = s === this.goal.seg || (s.a === this.goal.seg.a && s.b === this.goal.seg.b);
    if (!straight) {
      const pick = (v: number) => {
        const dx = this.nodeX[v] - hit.x, dz = this.nodeZ[v] - hit.z, d = Math.hypot(dx, dz);
        return this.cost[v] + d / (s.road.limit / 3.6) + (dx * hx + dz * hz < 0 && d > 3 ? 10 : 0);
      };
      const ca = s.road.oneway ? Infinity : pick(s.a), cb = pick(s.b);
      let v = ca < cb ? s.a : s.b;
      if (!isFinite(Math.min(ca, cb))) return null;
      for (let n = 0; v >= 0 && n < 4000; n++) { p.push(this.nodeX[v], this.nodeZ[v]); v = this.next[v]; }
    }
    p.push(this.goal.x, this.goal.z);
    let len = 0;
    for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return { p, len };
  }
}

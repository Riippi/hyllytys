/** Muu liikenne: autot kulkevat tieverkon kaaria pitkin pelaajan ympärillä. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityMap, Edge } from './map';
import type { Car } from './car';

const SPAWN_MAX = 380, DESPAWN = 450, CAP = 90;
const ACC = 2.6, DEC = 4;

interface Kind { len: number; half: number; share: number; speed: number; colors: number[]; body: THREE.BufferGeometry; detail: THREE.BufferGeometry }
export interface Vehicle {
  kind: number; color: THREE.Color; prev: Edge | null; path: Edge[]; s: number; v: number; factor: number;
  x: number; z: number; yaw: number; hold: number; stuck: number; ghost: number; blockedByPlayer: number; odo: number;
  held: { node: number; passed: number }[]; kx: number; kz: number; dead: boolean;
  /** Pysäköity laturille: ei aja, mutta siihen voi törmätä. */
  parked?: boolean;
}
export interface Crash { severity: number; v: Vehicle }

const paint = (g: THREE.BufferGeometry, c: number) => {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, col = new THREE.Color(c), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.deleteAttribute('uv');
  return o;
};
/** Sivuprofiili [z, y] -> kappale; nokka on -z-suunnassa. */
const side = (p: number[][], width: number, c: number) => {
  const s = new THREE.Shape(); p.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  return paint(new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(-Math.PI / 2), c);
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
function details(len: number, w: number, axle: number, y: number, extra: THREE.BufferGeometry[]) {
  const p = [...extra];
  for (const s of [-1, 1]) {
    for (const z of [-axle, axle]) p.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12).rotateZ(Math.PI / 2).translate(s * (w / 2 - 0.09), 0.34, z), 0x17181a));
    p.push(box(0.34, 0.14, 0.06, s * (w / 2 - 0.26), y, -len / 2, 0xfff8e0), box(0.3, 0.16, 0.06, s * (w / 2 - 0.24), y + 0.05, len / 2, 0xc81422));
  }
  return mergeGeometries(p);
}
const PAINT = [0xf2f2ef, 0x1c1e21, 0x8d9398, 0x9e1b22, 0x274b7a, 0xc7ccd0, 0x4a5a48, 0x5d2230, 0xb9a88a];
const W = 0xffffff, GLASS = 0x1b222a;
const KINDS: Kind[] = [
  { len: 4.1, half: 0.88, share: 0.42, speed: 1, colors: PAINT, // pikkuauto
    body: mergeGeometries([side([[-2.05, 0.28], [2.05, 0.28], [2.03, 0.92], [-1.0, 0.98], [-2.0, 0.78]], 1.76, W), box(1.44, 0.07, 1.7, 0, 1.47, 0.55, W)]),
    detail: details(4.1, 1.76, 1.28, 0.66, [side([[-1.15, 0.94], [-0.4, 1.44], [1.5, 1.44], [1.98, 0.92]], 1.52, GLASS)]) },
  { len: 4.7, half: 0.9, share: 0.36, speed: 1.05, colors: PAINT, // farmari
    body: mergeGeometries([side([[-2.35, 0.28], [2.35, 0.28], [2.33, 0.95], [-1.05, 0.98], [-2.28, 0.76]], 1.82, W), box(1.5, 0.07, 2.5, 0, 1.48, 0.95, W)]),
    detail: details(4.7, 1.82, 1.42, 0.66, [side([[-1.25, 0.94], [-0.4, 1.45], [2.15, 1.45], [2.3, 0.94]], 1.56, GLASS)]) },
  { len: 5.3, half: 0.98, share: 0.15, speed: 0.95, colors: [0xf4f4f2, 0xf4f4f2, 0xd8dadb, 0xe0a21a, 0x2b5b8f], // pakettiauto
    body: mergeGeometries([side([[-2.65, 0.3], [2.65, 0.3], [2.65, 2.25], [-1.2, 2.25], [-1.9, 1.35], [-2.6, 1.1]], 1.96, W)]),
    detail: details(5.3, 1.96, 1.65, 0.8, [box(1.98, 0.55, 0.85, 0, 1.68, -1.05, GLASS), side([[-1.96, 1.33], [-1.88, 1.36], [-1.26, 2.12], [-1.34, 2.12]], 1.7, GLASS)]) },
  { len: 7.4, half: 1.15, share: 0.07, speed: 0.85, colors: [0x0b4ea2, 0xe8e8e4, 0xa02026], // juoma-auto
    body: mergeGeometries([box(2.3, 2.5, 5.2, 0, 2.05, 1.1, W), box(2.2, 1.9, 1.7, 0, 1.45, -2.75, 0xf0f0ee)]),
    detail: details(7.4, 2.3, 2.45, 0.75, [box(2.0, 0.75, 0.06, 0, 1.85, -3.62, GLASS), box(2.22, 0.6, 0.8, 0, 1.85, -2.95, GLASS), box(2.1, 0.35, 7, 0, 0.62, 0, 0x2a2c2f)]) },
];

const smooth = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Traffic {
  readonly group = new THREE.Group();
  list: Vehicle[] = [];
  /** Törmäys pelaajaan ja tukitun auton töötti. */
  onCrash: (c: Crash) => void = () => {};
  onHonk: (v: Vehicle) => void = () => {};
  private meshes: [THREE.InstancedMesh, THREE.InstancedMesh][];
  private junction = new Map<number, Vehicle>();
  private px = NaN; private pz = NaN;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private Y = new THREE.Vector3(0, 1, 0);
  private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1);

  constructor(private map: CityMap) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = KINDS.map((k) => [k.body, k.detail].map((g, i) => {
      const m = new THREE.InstancedMesh(g, mat, CAP); m.castShadow = true; m.frustumCulled = false; m.count = 0;
      if (!i) m.setColorAt(0, new THREE.Color(1, 1, 1));
      this.group.add(m); return m;
    }) as unknown as [THREE.InstancedMesh, THREE.InstancedMesh]);
  }
  static length(v: Vehicle) { return KINDS[v.kind].len; }
  reset() { this.list = []; this.junction.clear(); this.px = NaN; }

  /** Poistaa autot tappelupaikalta; kolariauto jää. */
  clear(x: number, z: number, r: number, keep: Vehicle | null = null) {
    for (const v of this.list) if (v !== keep && !v.parked && Math.hypot(v.x - x, v.z - z) < r) v.dead = true;
    for (const [n, v] of this.junction) if (v.dead) this.junction.delete(n);
    this.list = this.list.filter((v) => !v.dead); this.draw();
  }
  park(x: number, z: number, yaw: number) {
    const v: Vehicle = { kind: 1, color: new THREE.Color(PAINT[Math.floor(Math.random() * PAINT.length)]), prev: null, path: [], s: 0, v: 0, factor: 1, x, z, yaw, hold: 0, stuck: 0, ghost: 0, blockedByPlayer: 0, odo: 0, held: [], kx: 0, kz: 0, dead: false, parked: true };
    this.list.push(v); return v;
  }
  /** Pisteet auton keskilinjalla. */
  static spine(v: Vehicle) { const h = KINDS[v.kind].len / 2 - 0.6; return [-h, 0, h].map((k) => ({ x: v.x - Math.sin(v.yaw) * k, z: v.z - Math.cos(v.yaw) * k })); }

  /** Aamulla ja iltapäivällä on ruuhkaa. */
  private wanted(clock: number) { const h = clock / 60; return Math.round(34 + 22 * Math.exp(-((h - 8.2) ** 2) / 0.6) + 24 * Math.exp(-((h - 15.6) ** 2) / 0.8)); }

  private offset(e: Edge) { const w = e.road.w; return e.road.oneway ? (w > 6.5 ? w / 4 : 0) : Math.max(1.25, w / 4); }
  /** Kaistan siirtymä kaaren päässä: naapurikaarien normaalien keskiarvo, jotta ajolinja on yhtenäinen. */
  private joint(a: Edge | null, b: Edge | null): [number, number] {
    const p = (a ?? b)!, q = (b ?? a)!;
    let nx = -(p.dz + q.dz), nz = p.dx + q.dx; const l = Math.hypot(nx, nz);
    if (l < 0.3) return [-q.dz * this.offset(q), q.dx * this.offset(q)];
    nx /= l; nz /= l;
    const m = ((this.offset(p) + this.offset(q)) / 2) / Math.max(0.65, nx * -q.dz + nz * q.dx);
    return [nx * m, nz * m];
  }
  /** Piste ajolinjalla matkan d päässä edessä. */
  private at(v: Vehicle, d: number): [number, number] {
    let s = v.s + d, i = 0;
    while (s > v.path[i].len && i < v.path.length - 1) { s -= v.path[i].len; i++; }
    const e = v.path[i], k = Math.min(1, s / e.len);
    const a = this.joint(i ? v.path[i - 1] : v.prev, e), b = this.joint(e, v.path[i + 1] ?? null);
    return [e.ax + a[0] + (e.bx + b[0] - e.ax - a[0]) * k, e.az + a[1] + (e.bz + b[1] - e.az - a[1]) * k];
  }

  private extend(v: Vehicle) {
    let len = -v.s; for (const e of v.path) len += e.len;
    while (len < 75) {
      const e = v.path[v.path.length - 1];
      let best: Edge | null = null, score = -1;
      for (const i of this.map.out[e.b]) {
        const n = this.map.edges[i];
        if (n.b === e.a || n.road.cls < 2) continue;
        const dot = e.dx * n.dx + e.dz * n.dz;
        if (dot < -0.75) continue;
        const s = Math.random() * (0.5 + Math.max(0, dot) * 1.6) * (1 + n.road.cls * 0.25);
        if (s > score) { score = s; best = n; }
      }
      if (!best) return;
      v.path.push(best); len += best.len;
    }
  }

  private spawn(x: number, z: number, min: number) {
    for (let t = 0; t < 14; t++) {
      const a = Math.random() * 6.283, r = min + Math.random() * (SPAWN_MAX - min);
      const hit = this.map.nearestRoad(x + Math.cos(a) * r, z + Math.sin(a) * r, 45, { main: true });
      if (!hit || hit.seg.road.cls < 2 || Math.random() > [0, 0, 0.3, 0.85, 1][hit.seg.road.cls]) continue;
      const opts = [...this.map.out[hit.seg.a], ...this.map.out[hit.seg.b]].map((i) => this.map.edges[i]).filter((e) => e.road === hit.seg.road && (e.a === hit.seg.a ? e.b === hit.seg.b : e.a === hit.seg.b && e.b === hit.seg.a));
      if (!opts.length) continue;
      const e = opts[Math.floor(Math.random() * opts.length)];
      let q = Math.random(), kind = 0; while (q > KINDS[kind].share && kind < KINDS.length - 1) q -= KINDS[kind++].share;
      const v: Vehicle = { kind, color: new THREE.Color(KINDS[kind].colors[Math.floor(Math.random() * KINDS[kind].colors.length)]), prev: null, path: [e], s: Math.random() * e.len, v: 0,
        factor: (0.88 + Math.random() * 0.2) * KINDS[kind].speed, x: 0, z: 0, yaw: 0, hold: 0, stuck: 0, ghost: 0, blockedByPlayer: 0, odo: 0, held: [], kx: 0, kz: 0, dead: false };
      this.extend(v);
      [v.x, v.z] = this.at(v, 0);
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < min || d > DESPAWN || this.list.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < 16)) continue;
      const f = this.at(v, 3); v.yaw = Math.atan2(-(f[0] - v.x), -(f[1] - v.z)); v.v = (e.road.limit / 3.6) * 0.7;
      this.list.push(v); return;
    }
  }

  update(dt: number, player: Car, clock: number) {
    const jump = !(Math.hypot(player.x - this.px, player.z - this.pz) < 30);
    this.px = player.x; this.pz = player.z;
    if (jump) for (const v of this.list) if (!v.parked && Math.hypot(v.x - player.x, v.z - player.z) < 22) v.dead = true;
    for (const v of this.list) if (!v.parked && Math.hypot(v.x - player.x, v.z - player.z) > DESPAWN) v.dead = true;
    if (this.list.some((v) => v.dead)) {
      for (const [n, v] of this.junction) if (v.dead) this.junction.delete(n);
      this.list = this.list.filter((v) => !v.dead);
    }
    const want = this.wanted(clock);
    if (jump) for (let i = 0; i < want * 2 && this.list.length < want; i++) this.spawn(player.x, player.z, 40);
    else if (this.list.length < want) this.spawn(player.x, player.z, 230);
    for (const v of this.list) this.drive(v, dt, player);
    this.collide(player);
    this.draw();
  }

  private drive(v: Vehicle, dt: number, player: Car) {
    v.kx *= Math.exp(-dt * 1.2); v.kz *= Math.exp(-dt * 1.2);
    if (v.parked) { v.v = v.hold = 0; return; }
    if (v.hold > 0) { v.hold -= dt; v.v = 0; return; }
    v.ghost = Math.max(0, v.ghost - dt);
    const e = v.path[0], L = KINDS[v.kind].len, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    let allow = (e.road.limit / 3.6) * v.factor;
    const cap = (s2: number) => { allow = Math.min(allow, Math.sqrt(Math.max(0, s2))); };

    // Mutkat ja risteykset ajolinjalla edessä
    let D = -v.s;
    for (let i = 0; i < v.path.length && D < 60; i++) {
      const a = v.path[i], b = v.path[i + 1]; D += a.len;
      if (!b) { if (D < 45) cap(9 + 2 * DEC * Math.max(0, D)); break; }
      const ang = Math.acos(Math.max(-1, Math.min(1, a.dx * b.dx + a.dz * b.dz)));
      if (ang > 0.15) { const n = Math.max(3.5, 10 - ang * 4); cap(n * n + 2 * 2.5 * Math.max(0, D - 3)); }
      const nb = (b.road.limit / 3.6) * v.factor; if (nb < allow) cap(nb * nb + 2 * 2.5 * Math.max(0, D));
      if (this.map.junctions.has(a.b) && !v.ghost) {
        const owner = this.junction.get(a.b);
        if (owner === v) continue;
        if (!owner) { if (D < (a.road.cls >= 3 ? 28 : 13)) { this.junction.set(a.b, v); v.held.push({ node: a.b, passed: -1 }); } }
        else if (D < 45) cap(2 * DEC * (D - L / 2 - 5));
      }
    }
    // Muut autot ja pelaaja edessä
    const see = (x: number, z: number, len: number, lat: number, hx: number, hz: number, speed: number) => {
      const dx = x - v.x, dz = z - v.z, ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > 50 || Math.abs(dx * fz - dz * fx) > lat) return false;
      const along = Math.max(0, (hx * fx + hz * fz) * speed), gap = ahead - (L + len) / 2 - 2;
      const lim = along * along + 2 * DEC * gap; const hit = Math.sqrt(Math.max(0, lim)) < allow; cap(lim); return hit;
    };
    if (!v.ghost) for (const o of this.list) {
      if (o === v || Math.abs(o.x - v.x) > 50 || Math.abs(o.z - v.z) > 50) continue;
      const hx = -Math.sin(o.yaw), hz = -Math.cos(o.yaw);
      if (hx * fx + hz * fz > -0.5) see(o.x, o.z, KINDS[o.kind].len, 1.5, hx, hz, o.v);
    }
    const byPlayer = see(player.x, player.z, 4.6, 1.95, player.fx, player.fz, Math.max(0, player.speed));

    v.v = Math.max(0, v.v < allow ? Math.min(allow, v.v + ACC * dt) : Math.max(allow, v.v - (byPlayer ? 20 : 8) * dt)); // pelaaja jarruttaa rajusti, joten perässä tulevan pitää pystyä samaan
    if (v.v < 0.4) {
      v.stuck += dt;
      if (byPlayer) { v.blockedByPlayer += dt; if (v.blockedByPlayer > 2.2) { v.blockedByPlayer = -2 - Math.random() * 3; this.onHonk(v); } }
      else if (v.stuck > 5) { v.ghost = 3; v.stuck = 0; }
    } else { v.stuck = 0; if (v.v > 2) v.blockedByPlayer = 0; }

    v.s += v.v * dt; v.odo += v.v * dt;
    while (v.s >= v.path[0].len) {
      if (v.path.length < 2) { v.dead = true; v.s = v.path[0].len; break; }
      v.s -= v.path[0].len; v.prev = v.path.shift()!;
      for (const h of v.held) if (h.node === v.prev.b) h.passed = v.odo;
    }
    v.held = v.held.filter((h) => { const go = (h.passed >= 0 && v.odo - h.passed > L / 2 + 4) || this.junction.get(h.node) !== v; if (go && this.junction.get(h.node) === v) this.junction.delete(h.node); return !go; });
    this.extend(v);
    [v.x, v.z] = this.at(v, 0);
    const f = this.at(v, 3.2), dx = f[0] - v.x, dz = f[1] - v.z;
    if (Math.hypot(dx, dz) > 0.5) v.yaw = smooth(v.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 9));
    v.x += v.kx; v.z += v.kz;
  }

  private collide(p: Car) {
    for (const v of this.list) {
      const k = KINDS[v.kind];
      if (Math.hypot(v.x - p.x, v.z - p.z) > 4 + k.len / 2) continue;
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), end = k.len / 2 - k.half, n = Math.ceil((end * 2) / 1.3);
      let deep = 0, nx = 0, nz = 0;
      for (let i = 0; i <= n; i++) for (const o of [1.35, 0, -1.35]) {
        const t = -end + (2 * end * i) / n, dx = p.x + p.fx * o - v.x - fx * t, dz = p.z + p.fz * o - v.z - fz * t, d = Math.hypot(dx, dz), ov = 0.93 + k.half - d;
        if (ov > deep && d > 1e-4) { deep = ov; nx = dx / d; nz = dz / d; }
      }
      if (!deep) continue;
      const rel = (p.vx - fx * v.v) * nx + (p.vz - fz * v.v) * nz;
      p.shove(nx * deep, nz * deep);
      if (rel < 0) {
        p.vx -= nx * rel * 1.15; p.vz -= nz * rel * 1.15;
        const push = Math.min(1.2, -rel * 0.07); v.kx -= nx * push; v.kz -= nz * push;
        if (rel < -3) { if (v.hold <= 0) this.onCrash({ severity: -rel, v }); v.hold = 5; }
      }
      v.v = 0; v.hold = Math.max(v.hold, 0.6);
    }
  }

  private draw() {
    const n = KINDS.map(() => 0);
    for (const v of this.list) {
      const i = n[v.kind]++; if (i >= CAP) continue;
      this.M.compose(this.P.set(v.x, 0, v.z), this.Q.setFromAxisAngle(this.Y, v.yaw), this.S);
      const [b, d] = this.meshes[v.kind]; b.setMatrixAt(i, this.M); d.setMatrixAt(i, this.M); b.setColorAt(i, v.color);
    }
    this.meshes.forEach(([b, d], k) => { b.count = d.count = Math.min(CAP, n[k]); b.instanceMatrix.needsUpdate = d.instanceMatrix.needsUpdate = true; if (b.instanceColor) b.instanceColor.needsUpdate = true; });
  }
}

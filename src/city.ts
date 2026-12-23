/** Kaupungin 3D-geometria kartta-aineistosta. */
import * as THREE from 'three';
import type { CityMap, Road, Store } from './map';

export const CHAIN: Record<string, { bg: string; fg: string }> = {
  prisma: { bg: '#00813f', fg: '#ffffff' }, s: { bg: '#00a651', fg: '#ffffff' }, abc: { bg: '#0b4ea2', fg: '#ffffff' },
  k: { bg: '#ff6900', fg: '#ffffff' }, lidl: { bg: '#0050aa', fg: '#ffe600' }, muu: { bg: '#b3282d', fg: '#ffffff' },
};
const CHUNK = 500;

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = [];
  /** Kolmio; kääntää kiertosuunnan annettua ulkonormaalia vastaavaksi. */
  tri(a: number[], b: number[], c: number[], n: number[], col: THREE.Color, ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (d < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; }
    this.pos.push(...a, ...b, ...c); this.uv.push(...ua, ...ub, ...uc);
    for (let i = 0; i < 3; i++) { this.nor.push(n[0], n[1], n[2]); this.col.push(col.r, col.g, col.b); }
  }
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], col: THREE.Color, u = [[0, 0], [0, 0], [0, 0], [0, 0]]) {
    this.tri(a, b, c, n, col, u[0], u[1], u[2]); this.tri(a, c, d, n, col, u[0], u[2], u[3]);
  }
  flat(rings: number[][], y: number, col: THREE.Color) {
    const v = rings.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; });
    const all = v.flat();
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)))
      this.tri([all[a].x, y, all[a].y], [all[b].x, y, all[b].y], [all[c].x, y, all[c].y], UP, col);
  }
  ribbon(p: number[], w: number, col: THREE.Color, y = 0, off = 0) {
    const n = p.length / 2; let L: number[] | null = null, R: number[] | null = null;
    for (let i = 0; i < n; i++) {
      const x = p[2 * i], z = p[2 * i + 1];
      const d = (a: number, b: number) => { const dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
      const a = i ? d(i - 1, i) : d(0, 1), b = i < n - 1 ? d(i, i + 1) : a;
      let nx = -(a[1] + b[1]), nz = a[0] + b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const m = 1 / Math.max(0.5, nx * -b[1] + nz * b[0]), h = w / 2;
      const l2 = [x + nx * (off - h) * m, y, z + nz * (off - h) * m], r2 = [x + nx * (off + h) * m, y, z + nz * (off + h) * m];
      if (L && R) this.quad(L, R, r2, l2, UP, col);
      L = l2; R = r2;
    }
  }
  disc(x: number, z: number, r: number, col: THREE.Color) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2;
      this.tri([x, 0, z], [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], [x + Math.cos(b) * r, 0, z + Math.sin(b) * r], UP, col);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
const UP = [0, 1, 0];
const C = (h: number | string) => new THREE.Color(h);

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export { canvasTex };

function windowTexture() {
  const t = canvasTex(128, 128, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#f4f4f0'; c.fillRect(32, 30, 64, 62);
    c.fillStyle = '#3b4a59'; c.fillRect(37, 35, 54, 52);
    c.fillStyle = '#6f8799'; c.beginPath(); c.moveTo(37, 35); c.lineTo(72, 35); c.lineTo(37, 75); c.fill();
    c.fillStyle = '#f4f4f0'; c.fillRect(62, 35, 4, 52);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const HOUSE = [0xd9b45f, 0x9c3b2e, 0xe9e4d6, 0xc9cfd1, 0xa9bcc4, 0xb5714f, 0xe2d2a2, 0x8c9a83].map(C);
const BLOCK = [0xdcd5c4, 0xe8e6df, 0xb87a5c, 0xdcc48e, 0xc8c9c6, 0xa8654c].map(C);
const HALL = [0xb9bec1, 0xcfcdc6, 0x9aa5ad, 0xa87560, 0xd8d6cf].map(C);
const SHED = [0x8f3a2d, 0xb9b2a2, 0x9d9484].map(C);
const ROOF = [0x3d3f43, 0x6e3a30, 0x4e4640, 0x2f3338, 0x7a4336].map(C);
const FLATROOF = [0x55585c, 0x63625f, 0x484b4f].map(C);

function addBuilding(plain: Builder, win: Builder, b: { kind: number; h: number; store: number; rings: number[][] }, store?: Store) {
  const wall = store ? C(0xdad9d4) : pick([HOUSE, BLOCK, HALL, SHED, HALL, [C(0xe6e0d0)]][b.kind]);
  const outer = b.rings[0], y0 = b.kind === 4 ? b.h - 0.4 : 0;
  const windows = !store && (b.kind === 0 || b.kind === 1);
  const floors = Math.max(1, Math.round(b.h / 3));
  b.rings.forEach((r, ri) => {
    let a = 0;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
    const s = (a > 0 ? 1 : -1) * (ri ? -1 : 1);
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      const n = [(dz / l) * s, 0, (-dx / l) * s];
      const q = (lo: number, hi: number, o: number) => [[r[j] + n[0] * o, lo, r[j + 1] + n[2] * o], [r[i] + n[0] * o, lo, r[i + 1] + n[2] * o], [r[i] + n[0] * o, hi, r[i + 1] + n[2] * o], [r[j] + n[0] * o, hi, r[j + 1] + n[2] * o]] as number[][];
      const [p0, p1, p2, p3] = q(y0, b.h, 0);
      const u = Math.floor(l / 2.6);
      if (windows && u > 0) win.quad(p0, p1, p2, p3, n, wall, [[0, 0], [u, 0], [u, floors], [0, floors]]);
      else plain.quad(p0, p1, p2, p3, n, wall);
      if (store && !ri) { const [a0, a1, a2, a3] = q(b.h - 1.3, b.h + 0.4, 0.12); plain.quad(a0, a1, a2, a3, n, C(CHAIN[store.chain].bg)); }
    }
  });
  if (b.kind !== 0) {
    plain.flat(b.rings, b.h, pick(FLATROOF));
    if (b.kind === 5) { // kirkolle torni
      let x = 0, z = 0; for (let i = 0; i < outer.length; i += 2) { x += outer[i]; z += outer[i + 1]; }
      x /= outer.length / 2; z /= outer.length / 2;
      const c = [[-3, -3], [3, -3], [3, 3], [-3, 3]];
      c.forEach((p, i) => {
        const q = c[(i + 1) % 4], n = [(p[0] + q[0]) / 6, 0, (p[1] + q[1]) / 6];
        const A = [x + p[0], b.h, z + p[1]], B = [x + q[0], b.h, z + q[1]];
        plain.quad(A, B, [B[0], b.h + 14, B[2]], [A[0], b.h + 14, A[2]], n, wall);
        plain.tri([A[0], b.h + 14, A[2]], [B[0], b.h + 14, B[2]], [x, b.h + 32, z], [n[0], 0.3, n[2]], C(0x3f5f55));
      });
    }
    return;
  }
  const roof = pick(ROOF);
  const face = (a: number[], b2: number[], c: number[], col: THREE.Color, d?: number[]) => {
    const u = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1, s = n[1] < 0 ? -1 : 1; n = n.map((k) => (k / l) * s);
    if (d) plain.quad(a, b2, c, d, n, col); else plain.tri(a, b2, c, n, col);
  };
  const P = (i: number, y = b.h) => { const k = ((i % (outer.length / 2)) + outer.length / 2) % (outer.length / 2); return [outer[2 * k], y, outer[2 * k + 1]]; };
  const mid = (a: number[], c: number[], y: number) => [(a[0] + c[0]) / 2, y, (a[2] + c[2]) / 2];
  const len = (a: number[], c: number[]) => Math.hypot(a[0] - c[0], a[2] - c[2]);
  if (outer.length === 8 && b.rings.length === 1) { // harjakatto pitkän sivun suuntaan
    const o = len(P(0), P(1)) < len(P(1), P(2)) ? 0 : 1;
    const top = b.h + Math.min(4, len(P(o), P(o + 1)) * 0.32);
    const m1 = mid(P(o), P(o + 1), top), m2 = mid(P(o + 2), P(o + 3), top);
    face(P(o + 1), P(o + 2), m2, roof, m1); face(P(o + 3), P(o), m1, roof, m2);
    for (const [a, c, m, q] of [[P(o), P(o + 1), m1, m2], [P(o + 2), P(o + 3), m2, m1]]) {
      const l = len(m, q) || 1; plain.tri(a, c, m, [(m[0] - q[0]) / l, 0, (m[2] - q[2]) / l], wall);
    }
    return;
  }
  let cx = 0, cz = 0; const n = outer.length / 2;
  for (let i = 0; i < n; i++) { cx += outer[2 * i] / n; cz += outer[2 * i + 1] / n; }
  const top = b.h + 1.8, inner: number[] = [];
  for (let i = 0; i < n; i++) inner.push(cx + (outer[2 * i] - cx) * 0.4, cz + (outer[2 * i + 1] - cz) * 0.4);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; face(P(i), P(k), [inner[2 * k], top, inner[2 * k + 1]], roof, [inner[2 * i], top, inner[2 * i + 1]]); }
  plain.flat([inner], top, roof);
}

function treeGeometry(conifer: boolean) {
  const b = new Builder();
  const cone = (y0: number, y1: number, r0: number, r1: number, col: THREE.Color, n = 6) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, c = ((i + 1) / n) * 6.2832, m = (a + c) / 2, nr = [Math.cos(m), (r0 - r1) / (y1 - y0), Math.sin(m)];
      const l = Math.hypot(...nr); const N = nr.map((v) => v / l);
      const p = (t: number, r: number, y: number) => [Math.cos(t) * r, y, Math.sin(t) * r];
      if (r1 > 0) b.quad(p(a, r0, y0), p(c, r0, y0), p(c, r1, y1), p(a, r1, y1), N, col); else b.tri(p(a, r0, y0), p(c, r0, y0), [0, y1, 0], N, col);
    }
  };
  if (conifer) { cone(0, 1.6, 0.2, 0.16, C(0x5b4330), 5); cone(1.2, 5.5, 2, 0.7, C(0x2f5636)); cone(4.6, 9.5, 1.4, 0, C(0x386341)); }
  else { cone(0, 2.6, 0.17, 0.12, C(0xe4e2da), 5); cone(2, 4.2, 0.7, 2.2, C(0x5d8a3e)); cone(4.2, 6.6, 2.2, 1.5, C(0x6f9d49)); cone(6.6, 8, 1.5, 0, C(0x7dab54)); }
  return b.build();
}

const AREA_COL = [0x8fa56c, 0xb9ae6a, 0x7ea653, 0x557a45, 0x9b9a90, 0x5f9c58, 0x5a5d61, 0x3f7598, 0xd9c99a];
const ROAD_COL = [0x8d8780, 0x62656a, 0x54575c, 0x4a4d52, 0x43464b];

export interface City { group: THREE.Group; update(x: number, z: number): void }

export function buildCity(map: CityMap): City {
  const group = new THREE.Group();
  const far: { o: THREE.Object3D; x: number; z: number; r: number }[] = [];

  // Maanpinnan kerrokset piirretään järjestyksessä ilman syvyystestiä: ei välkkymistä.
  let order = -100;
  const layer = (fill: (b: Builder) => void) => {
    const b = new Builder(); fill(b);
    const m = new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true, depthTest: false, depthWrite: false }));
    m.renderOrder = order++; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    group.add(m);
  };
  const E = 9000;
  layer((b) => b.flat([[-E, -E, E, -E, E, E, -E, E]], 0, C(0x86a35c)));
  for (const k of [0, 4, 1, 2, 3, 8, 7, 5, 6]) layer((b) => map.areas.forEach((a) => { if (a.kind === k) b.flat(a.rings, 0, C(AREA_COL[k])); }));
  layer((b) => map.rail.forEach((r) => b.ribbon(r, 3.4, C(0x7b6f63))));
  layer((b) => map.rail.forEach((r) => { b.ribbon(r, 0.14, C(0xb5b2ac), 0, -0.76); b.ribbon(r, 0.14, C(0xb5b2ac), 0, 0.76); }));
  const by = (f: (r: Road) => boolean) => map.roads.filter(f);
  const road = (b: Builder, r: Road, extra: number, col: THREE.Color) => {
    b.ribbon(r.p, r.w + extra, col);
    b.disc(r.p[0], r.p[1], (r.w + extra) / 2, col); b.disc(r.p[r.p.length - 2], r.p[r.p.length - 1], (r.w + extra) / 2, col);
  };
  layer((b) => by((r) => r.cls === 0).forEach((r) => road(b, r, 0, C(ROAD_COL[0]))));
  layer((b) => by((r) => r.cls >= 2).forEach((r) => road(b, r, 1, C(0xa5a39c))));
  for (const c of [1, 2, 3, 4]) layer((b) => by((r) => r.cls === c).forEach((r) => road(b, r, 0, C(ROAD_COL[c]))));
  layer((b) => by((r) => r.cls >= 3 && r.w >= 6.9).forEach((r) => {
    const white = C(0xe8e8e4); let left = 3;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az, bx, bz] = r.p.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az);
      for (let s = left; s < l; s += 9) { const e = Math.min(l, s + 3); b.ribbon([ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l, ax + ((bx - ax) * e) / l, az + ((bz - az) * e) / l], 0.14, white); }
      left = l < left ? left - l : (9 - ((l - left) % 9)) % 9;
    }
    if (r.limit >= 70) { b.ribbon(r.p, 0.14, white, 0, r.w / 2 - 0.4); b.ribbon(r.p, 0.14, white, 0, 0.4 - r.w / 2); }
  }));

  // Rakennukset paloina
  const plainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const winMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTexture() });
  const chunks = new Map<string, { p: Builder; w: Builder; x: number; z: number }>();
  for (const b of map.buildings) {
    const i = Math.floor(b.rings[0][0] / CHUNK), j = Math.floor(b.rings[0][1] / CHUNK), k = i + ',' + j;
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { p: new Builder(), w: new Builder(), x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK }));
    addBuilding(c.p, c.w, b, map.stores[b.store]);
  }
  for (const c of chunks.values()) for (const [b, m] of [[c.p, plainMat], [c.w, winMat]] as const) {
    if (!b.pos.length) continue;
    const mesh = new THREE.Mesh(b.build(), m);
    mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    group.add(mesh); far.push({ o: mesh, x: c.x, z: c.z, r: 1500 });
  }

  // Puut
  const geo = [treeGeometry(true), treeGeometry(false)];
  const tc = new Map<string, number[]>();
  for (let i = 0; i < map.trees.length; i += 2) {
    const k = Math.floor(map.trees[i] / CHUNK) + ',' + Math.floor(map.trees[i + 1] / CHUNK) + ',' + (rnd() < 0.45 ? 0 : 1);
    const a = tc.get(k); if (a) a.push(i); else tc.set(k, [i]);
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const [k, list] of tc) {
    const [i, j, t] = k.split(',').map(Number);
    const im = new THREE.InstancedMesh(geo[t], plainMat, list.length);
    list.forEach((n, q) => {
      const s = 0.7 + rnd() * 0.7;
      im.setMatrixAt(q, M.compose(new THREE.Vector3(map.trees[n], 0, map.trees[n + 1]), Q.setFromAxisAngle(Y, rnd() * 6.28), new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s)));
    });
    im.castShadow = true; im.computeBoundingSphere();
    group.add(im); far.push({ o: im, x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK, r: 1000 });
  }

  // Kauppojen kyltit ja laturit
  for (const s of map.stores) {
    const { bg, fg } = CHAIN[s.chain];
    const tex = canvasTex(512, 128, (c) => {
      c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, 504, 120, 18); c.fill();
      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      let px = 72; do c.font = `800 ${px}px "Overpass Variable", sans-serif`; while (c.measureText(s.name).width > 470 && (px -= 4) > 20);
      c.fillText(s.name, 256, 70);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    const k = s.big ? 1 : 0.6;
    sp.scale.set(16 * k, 4 * k, 1); sp.position.set(s.x, s.h + 3.5 + 2 * k, s.z);
    group.add(sp); far.push({ o: sp, x: s.x, z: s.z, r: 900 });
  }
  const post = new THREE.BoxGeometry(0.7, 2.1, 0.45), postMat = new THREE.MeshLambertMaterial({ color: 0xf2f4f5 });
  const lit = new THREE.BoxGeometry(0.5, 0.35, 0.47), litMat = new THREE.MeshBasicMaterial({ color: 0x35d07f });
  for (const c of map.chargers) {
    const g = new THREE.Group();
    const a = new THREE.Mesh(post, postMat), b = new THREE.Mesh(lit, litMat);
    a.position.y = 1.05; b.position.y = 1.6; a.castShadow = true; g.add(a, b);
    const d = Math.hypot(c.x - c.sx, c.z - c.sz) || 1, r = Math.min(d, 4.5);
    g.position.set(c.sx + ((c.x - c.sx) / d) * r, 0, c.sz + ((c.z - c.sz) / d) * r);
    group.add(g); far.push({ o: g, x: c.sx, z: c.sz, r: 500 });
  }

  return {
    group,
    update(x, z) { for (const f of far) f.o.visible = Math.hypot(f.x - x, f.z - z) < f.r + CHUNK * 0.7; },
  };
}

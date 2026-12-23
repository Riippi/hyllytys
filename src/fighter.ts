/** Nivelletty hahmo ja asennot. Hahmo katsoo +x-suuntaan, oikea kylki (+z) on katsojaan päin. */
import * as THREE from 'three';
import { canvasTex } from './city';

/** [heilautus eteen, suuntakulma sivulle, koukistus] radiaaneina */
export type Limb = [number, number, number];
export interface Pose { x: number; y: number; yaw: number; twist: number; lean: number; head: number; fall: number; aL: Limb; aR: Limb; lL: Limb; lR: Limb }
export type Part = Partial<Pose>;

/**
 * Muay thai -otteluasento: pysty ryhti, paino takajalalla, kevyt etujalka,
 * kädet korkealla otsan tasolla ja kyynärpäät kylkien suojana.
 */
export const THAI: Pose = { x: 0, y: 0, yaw: -0.45, twist: -0.6, lean: -0.05, head: 0.05, fall: 0, aL: [1.2, -0.05, 1.75], aR: [1.0, 0.1, 2.12], lL: [0.42, 0, 0.32], lR: [-0.3, -0.25, 0.26] };
/** Kadunmiehen asento: kädet matalalla ja etunoja. */
export const BRAWL: Pose = { x: 0, y: 0, yaw: -0.3, twist: -0.4, lean: -0.2, head: 0.1, fall: 0, aL: [0.95, -0.1, 1.45], aR: [0.55, 0.15, 1.75], lL: [0.42, 0, 0.42], lR: [-0.34, -0.2, 0.42] };

export const pose = (base: Pose, p: Part): Pose => ({ ...base, ...p });
const mixL = (a: Limb, b: Limb, k: number): Limb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export function mix(a: Pose, b: Pose, k: number): Pose {
  const n = (x: number, y: number) => x + (y - x) * k;
  return { x: n(a.x, b.x), y: n(a.y, b.y), yaw: n(a.yaw, b.yaw), twist: n(a.twist, b.twist), lean: n(a.lean, b.lean), head: n(a.head, b.head), fall: n(a.fall, b.fall),
    aL: mixL(a.aL, b.aL, k), aR: mixL(a.aR, b.aR, k), lL: mixL(a.lL, b.lL, k), lR: mixL(a.lR, b.lR, k) };
}

export interface Look { skin: number; top: number; legs: number; shoes: number | null; hair: number; thai?: boolean; vest?: boolean; cap?: number; beard?: boolean; belly: number; tall: number }

const THIGH = 0.43, SHIN = 0.42, FOOT = 0.075, UPPER = 0.29, FORE = 0.27, SHOULDER = 0.47;
const lam = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, Math.max(0.01, l - r), 4, 10);

export class Rig {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  private blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  private body = new THREE.Group();
  private pelvis = new THREE.Group();
  private spine = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private arms: { s: THREE.Group; e: THREE.Group }[] = [];
  private legs: { h: THREE.Group; k: THREE.Group; f: THREE.Group }[] = [];

  constructor(look: Look, facing: 1 | -1) {
    const skin = lam(look.skin), top = lam(look.top), legs = lam(look.legs), gold = lam(0xe8b93a), white = lam(0xf3f3ee), red = lam(0xc3202b);
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    this.root.scale.set(facing * look.tall, look.tall, look.tall);
    this.blob.position.y = 0.06; this.blob.scale.z = 0.55; this.blob.renderOrder = 50;
    this.root.add(this.blob, this.body); this.body.add(this.pelvis, this.spine); this.spine.add(this.chest);

    add(this.pelvis, new THREE.SphereGeometry(0.165, 14, 10), legs, 0, 0.03).scale.set(0.95 + look.belly * 0.3, 0.85, 1.1);
    if (look.thai) add(this.pelvis, new THREE.CylinderGeometry(0.163, 0.17, 0.07, 16), gold, 0, 0.12).scale.set(0.95, 1, 1.08);
    const t = add(this.chest, new THREE.CapsuleGeometry(0.16, 0.27, 6, 14), top, 0, 0.32); t.scale.set(0.86, 1, 1.22);
    if (look.belly) add(this.chest, new THREE.SphereGeometry(0.17, 14, 10), top, 0.05 + look.belly * 0.05, 0.19).scale.set(0.8 + look.belly, 0.85 + look.belly * 0.3, 1.05 + look.belly * 0.3);
    if (look.vest) for (const y of [0.18, 0.34]) add(this.chest, new THREE.CylinderGeometry(0.17, 0.172, 0.045, 18), lam(0xe9edf0), 0.02, y).scale.set(0.92 + look.belly * 0.55, 1, 1.24);
    if (look.thai) {
      const d = add(this.chest, new THREE.PlaneGeometry(0.27, 0.075), new THREE.MeshStandardMaterial({ map: canvasTex(512, 142, (c) => { c.fillStyle = '#0b4ea2'; c.fillRect(0, 0, 512, 142); c.fillStyle = '#fff'; c.font = '900 92px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Hartwall', 256, 78); }), roughness: 0.8 }), 0.142, 0.37, 0);
      d.rotation.y = Math.PI / 2; d.castShadow = false;
    }
    add(this.chest, new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), skin, 0.01, 0.545);
    this.head.position.set(0.015, 0.68, 0); this.chest.add(this.head);
    add(this.head, new THREE.SphereGeometry(0.115, 18, 14), skin).scale.set(1, 1.18, 0.92);
    const hair = lam(look.hair), black = lam(0x15171a);
    add(this.head, new THREE.SphereGeometry(0.12, 16, 10, 0, 6.3, 0, 1.45), hair, -0.012, 0.022).scale.set(1.02, 1.12, 0.97);
    add(this.head, new THREE.SphereGeometry(0.022, 8, 6), skin, 0.118, -0.012);
    for (const z of [-0.042, 0.042]) { add(this.head, new THREE.SphereGeometry(0.014, 8, 6), black, 0.103, 0.022, z); add(this.head, new THREE.BoxGeometry(0.014, 0.012, 0.045), hair, 0.108, 0.05, z); }
    if (look.beard) add(this.head, new THREE.SphereGeometry(0.1, 12, 8, 0, 6.3, 1.75, 1.4), hair, 0.024, -0.015).scale.set(1.02, 1.2, 0.9);
    else add(this.head, new THREE.BoxGeometry(0.01, 0.01, 0.05), lam(0x8e4a42), 0.105, -0.058);
    if (look.cap !== undefined) { const m = lam(look.cap); add(this.head, new THREE.SphereGeometry(0.128, 16, 8, 0, 6.3, 0, 1.4), m, -0.005, 0.035).scale.set(1.02, 1.05, 0.98); add(this.head, new THREE.CylinderGeometry(0.09, 0.09, 0.014, 16), m, 0.11, 0.055); }
    if (look.thai) { // mongkhon-päänauha
      const r = add(this.head, new THREE.TorusGeometry(0.118, 0.016, 8, 22), red, 0, 0.062); r.rotation.x = Math.PI / 2; r.rotation.y = -0.12;
      add(this.head, new THREE.CapsuleGeometry(0.011, 0.16, 3, 6), gold, -0.15, 0.03).rotation.z = -0.7;
    }
    for (const s of [0, 1]) {
      const z = s ? 1 : -1;
      const sh = new THREE.Group(), el = new THREE.Group(); sh.rotation.order = 'YZX'; sh.position.set(0, SHOULDER, z * 0.205); this.chest.add(sh); sh.add(el); el.position.y = -UPPER;
      add(sh, new THREE.SphereGeometry(0.068, 10, 8), top); add(sh, cap(0.052, UPPER), skin, 0, -UPPER / 2); add(sh, cap(0.063, look.thai ? 0.15 : UPPER), top, 0, look.thai ? -0.07 : -UPPER / 2);
      if (look.thai) add(sh, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), red, 0, -0.205); // prajioud
      add(el, cap(0.044, FORE), look.thai ? skin : top, 0, -FORE / 2);
      if (look.thai) add(el, cap(0.047, 0.12), white, 0, -FORE + 0.05); // käsisiteet
      add(el, new THREE.SphereGeometry(0.056, 10, 8), look.thai ? white : skin, 0, -FORE - 0.03).scale.set(1.05, 1.1, 0.9);
      if (s) { this.hand.position.y = -FORE - 0.05; el.add(this.hand); }
      this.arms.push({ s: sh, e: el });

      const h = new THREE.Group(), k = new THREE.Group(), f = new THREE.Group(); h.rotation.order = 'YZX'; h.position.z = z * 0.092; this.pelvis.add(h); h.add(k); k.position.y = -THIGH; k.add(f); f.position.y = -SHIN;
      add(h, cap(0.078, THIGH), look.thai ? skin : legs, 0, -THIGH / 2);
      if (look.thai) { add(h, new THREE.CylinderGeometry(0.105, 0.138, 0.26, 14), legs, 0, -0.12); add(h, new THREE.CylinderGeometry(0.139, 0.142, 0.028, 14), gold, 0, -0.245); }
      add(k, cap(0.057, SHIN), look.thai ? skin : legs, 0, -SHIN / 2); add(k, new THREE.SphereGeometry(0.063, 10, 8), look.thai ? skin : legs);
      const shoe = look.shoes === null ? skin : lam(look.shoes);
      add(f, new THREE.CapsuleGeometry(0.043, 0.13, 4, 8).rotateZ(Math.PI / 2), shoe, 0.055, -0.03).scale.set(1, 0.85, 1.05);
      this.legs.push({ h, k, f });
    }
  }

  apply(p: Pose) {
    const L = [p.lL, p.lR], ext = L.map((l) => THIGH * Math.cos(l[0]) + SHIN * Math.cos(l[0] - l[2]) + FOOT), stand = Math.max(...ext);
    const lying = Math.min(1, Math.abs(p.fall) / 1.5), hip = stand * (1 - lying) + 0.16 * lying + p.y;
    this.blob.position.x = p.x + lying * Math.sign(-p.fall) * 0.4; this.blob.scale.x = 1 + lying * 1.1;
    this.body.position.set(p.x, hip, 0); this.body.rotation.z = p.fall;
    this.pelvis.rotation.y = p.yaw; this.spine.position.y = 0.07; this.spine.rotation.z = p.lean; this.chest.rotation.y = p.twist;
    this.head.rotation.set(0, -p.twist * 0.8, p.head - p.lean * 0.7, 'YZX');
    [p.aL, p.aR].forEach((a, i) => { this.arms[i].s.rotation.set(0, a[1] - p.twist, a[0]); this.arms[i].e.rotation.z = a[2]; });
    L.forEach((l, i) => {
      const g = this.legs[i]; g.h.rotation.set(0, l[1] - p.yaw, l[0]); g.k.rotation.z = -l[2];
      g.f.rotation.z = stand - ext[i] < 0.07 && lying < 0.3 ? -(l[0] - l[2]) : -0.15;
    });
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}

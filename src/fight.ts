/** Tappelupeli kolaripaikalla: muay thai -ottelija vastaan suuttunut kuski. */
import * as THREE from 'three';
import type { CityMap } from './map';
import { byInput, isTouch } from './touch';
import { BRAWL, mix, pose, Rig, THAI, type Look, type Part, type Pose } from './fighter';

interface Hit { t: number; reach: number; dmg: number; push: number; stun: number; y: number; heavy?: boolean; unblockable?: boolean }
interface Move { name: string; dur: number; step: number; hits: Hit[]; keys: [number, Part][]; jump?: number; special?: boolean }
export type FightSound = 'whoosh' | 'punch' | 'kick' | 'block' | 'bell' | 'fall' | 'open' | 'win' | 'lose';
export interface FightResult { won: boolean; friend: boolean; declined: boolean }

/** Kiertopotku: lantio kääntyy, sääri tulee kaaressa sivulta ja samanpuoleinen käsi heilahtaa alas vastapainoksi. */
const round = (swing: number, lean: number): [number, Part][] => [
  [0.12, { yaw: -0.2, twist: -0.8, lR: [0.35, -1.1, 1.3], lL: [0.12, 0, 0.12], aR: [0.9, -0.2, 1.7] }],
  [0.25, { yaw: 1.15, twist: 0.75, lean, lR: [swing, 0.05, 0.06], lL: [-0.12, 0, 0.1], aL: [1.15, 0, 2.2], aR: [-0.75, -0.2, 0.35] }],
  [0.33, { yaw: 1.3, twist: 0.85, lean, lR: [swing - 0.08, 0.35, 0.2], lL: [-0.12, 0, 0.1], aL: [1.15, 0, 2.2], aR: [-0.8, -0.2, 0.35] }],
  [0.46, { yaw: 0.1, twist: -0.2, lR: [0.4, -0.3, 1.2], lL: [0.1, 0, 0.15] }],
];
const kneeUp: Part = { yaw: 0.7, twist: 0.35, lean: 0.24, lR: [1.85, 0, 2.25], lL: [-0.16, 0, 0.06], aL: [1.35, 0, 0.75], aR: [0.95, 0, 0.8] };
const grab: Part = { yaw: -0.2, twist: 0, lean: -0.1, aL: [1.75, 0.05, 0.75], aR: [1.75, -0.05, 0.75], lR: [-0.4, -0.1, 0.4], lL: [0.3, 0, 0.3] };

export const MOVES: Record<string, Move> = {
  jab: { name: 'Mat yaep · etusuora', dur: 0.3, step: 0.1, hits: [{ t: 0.1, reach: 1.02, dmg: 4, push: 0.5, stun: 0.26, y: 1.5 }], keys: [[0.1, { twist: -1.05, lean: -0.1, aL: [1.6, 0, 0.04], x: 0.1 }], [0.15, { twist: -1.05, lean: -0.1, aL: [1.58, 0, 0.06], x: 0.1 }]] },
  cross: { name: 'Mat trong · takasuora', dur: 0.4, step: 0.16, hits: [{ t: 0.15, reach: 1.08, dmg: 7, push: 0.9, stun: 0.32, y: 1.5 }], keys: [[0.15, { yaw: 0.45, twist: 0.75, lean: -0.16, aR: [1.62, 0, 0.03], aL: [1.15, 0, 2.15], lR: [-0.52, 0, 0.22], x: 0.12 }], [0.21, { yaw: 0.45, twist: 0.75, lean: -0.16, aR: [1.6, 0, 0.05], aL: [1.15, 0, 2.15], lR: [-0.52, 0, 0.22], x: 0.12 }]] },
  elbow: { name: 'Sok tad · kyynärpää', dur: 0.42, step: 0.2, hits: [{ t: 0.16, reach: 0.86, dmg: 11, push: 0.8, stun: 0.4, y: 1.52, heavy: true }], keys: [[0.07, { twist: -0.8, aR: [1.5, -0.9, 2.4] }], [0.16, { yaw: 0.5, twist: 0.95, lean: -0.14, aR: [1.68, 0.15, 2.5], aL: [1.15, 0, 2.2], x: 0.2 }], [0.23, { yaw: 0.55, twist: 1.15, lean: -0.14, aR: [1.66, 0.5, 2.5], aL: [1.15, 0, 2.2], x: 0.2 }]] },
  body: { name: 'Tae tad · kiertopotku', dur: 0.68, step: 0.12, hits: [{ t: 0.25, reach: 1.2, dmg: 9, push: 0.9, stun: 0.4, y: 1.12, heavy: true }], keys: round(1.74, 0.42) },
  low: { name: 'Tae kha · reisipotku', dur: 0.55, step: 0.1, hits: [{ t: 0.25, reach: 1.16, dmg: 7, push: 0.5, stun: 0.42, y: 0.6 }], keys: round(0.95, 0.1) },
  high: { name: 'Tae kan kor · yläpotku', dur: 0.72, step: 0.2, hits: [{ t: 0.25, reach: 1.08, dmg: 15, push: 2, stun: 0.55, y: 1.55, heavy: true }], keys: round(2.42, 0.78) },
  teep: { name: 'Teep · etupotku', dur: 0.5, step: 0.08, hits: [{ t: 0.2, reach: 1.36, dmg: 6, push: 3.4, stun: 0.36, y: 1.1 }], keys: [[0.09, { lean: 0.12, lL: [1.75, 0, 1.95], lR: [-0.1, 0, 0.12] }], [0.2, { yaw: -0.55, lean: 0.4, lL: [1.6, 0, 0.05], lR: [-0.22, 0, 0.06], x: 0.1 }], [0.28, { yaw: -0.55, lean: 0.4, lL: [1.58, 0, 0.08], lR: [-0.22, 0, 0.06], x: 0.1 }], [0.38, { lean: 0.1, lL: [1.4, 0, 1.6] }]] },
  knee: { name: 'Khao trong · polvi', dur: 0.48, step: 0.32, hits: [{ t: 0.2, reach: 0.94, dmg: 10, push: 1.2, stun: 0.42, y: 1.05, heavy: true }], keys: [[0.08, { lean: -0.12, aL: [1.7, 0, 0.5], aR: [1.7, 0, 0.6], lR: [-0.5, 0, 0.4] }], [0.2, kneeUp], [0.27, kneeUp]] },
  clinch: { name: 'Plam · clinch ja polvet', dur: 1.35, step: 0.12, hits: [{ t: 0.32, reach: 0.86, dmg: 5, push: 0, stun: 0.55, y: 1.05, unblockable: true }, { t: 0.66, reach: 0.98, dmg: 6, push: 0, stun: 0.55, y: 1.05, heavy: true, unblockable: true }, { t: 1.0, reach: 1.05, dmg: 8, push: 2.6, stun: 0.5, y: 1.1, heavy: true, unblockable: true }],
    keys: [[0.14, grab], [0.32, { ...kneeUp, aL: [1.65, 0, 0.9], aR: [1.65, 0, 0.9] }], [0.48, grab], [0.66, { ...kneeUp, aL: [1.65, 0, 0.9], aR: [1.65, 0, 0.9] }], [0.82, grab], [1.0, { ...kneeUp, aL: [1.5, 0, 0.9], aR: [1.5, 0, 0.9] }], [1.1, kneeUp]] },
  fly: { name: 'Khao loi · lentävä polvi', dur: 0.85, step: 1.15, jump: 0.62, special: true, hits: [{ t: 0.36, reach: 1.12, dmg: 25, push: 4, stun: 0.8, y: 1.4, heavy: true, unblockable: true }], keys: [[0.12, { y: -0.02, lean: -0.3, lL: [0.8, 0, 1.2], lR: [-0.1, 0, 1.0], aL: [0.4, 0, 0.8], aR: [0.4, 0, 0.8] }], [0.34, { ...kneeUp, lL: [-0.55, 0, 0.9], lean: 0.1 }], [0.46, { ...kneeUp, lL: [-0.5, 0, 0.8], lean: 0.1 }], [0.64, { lL: [0.5, 0, 0.8], lR: [-0.2, 0, 0.8], lean: -0.15 }]] },
  // Kuskin repertuaari: isoja, luettavia lyöntejä
  hay: { name: 'Heijari', dur: 0.8, step: 0.35, hits: [{ t: 0.42, reach: 1.02, dmg: 11, push: 1.6, stun: 0.42, y: 1.45, heavy: true }], keys: [[0.28, { twist: -1.2, lean: 0.12, aR: [1.2, -1.9, 1.0], aL: [1.2, 0, 1.2] }], [0.42, { yaw: 0.4, twist: 0.8, lean: -0.3, aR: [1.6, 0.1, 0.5], x: 0.15 }], [0.52, { yaw: 0.5, twist: 1.1, lean: -0.34, aR: [1.45, 0.8, 0.6], x: 0.15 }]] },
  poke: { name: 'Tökkäys', dur: 0.42, step: 0.14, hits: [{ t: 0.17, reach: 0.98, dmg: 5, push: 0.6, stun: 0.26, y: 1.45 }], keys: [[0.17, { twist: -0.95, lean: -0.24, aL: [1.6, 0, 0.1], x: 0.1 }], [0.23, { twist: -0.95, lean: -0.24, aL: [1.55, 0, 0.15], x: 0.1 }]] },
  punt: { name: 'Pallopotku', dur: 0.75, step: 0.15, hits: [{ t: 0.36, reach: 1.16, dmg: 8, push: 1.5, stun: 0.36, y: 0.85 }], keys: [[0.22, { lean: -0.1, lR: [-0.9, 0, 1.3], lL: [0.1, 0, 0.15], aL: [1.3, 0, 0.5] }], [0.36, { yaw: 0.3, lean: 0.3, lR: [1.25, 0, 0.1], lL: [-0.1, 0, 0.1], aR: [-0.4, 0, 0.6] }], [0.46, { yaw: 0.3, lean: 0.3, lR: [1.2, 0, 0.2], lL: [-0.1, 0, 0.1] }]] },
  butt: { name: 'Pusku', dur: 0.7, step: 0.5, hits: [{ t: 0.36, reach: 0.84, dmg: 10, push: 2, stun: 0.45, y: 1.5, heavy: true }], keys: [[0.22, { lean: 0.35, head: 0.4, aL: [0.8, 0, 1.6], aR: [0.8, 0, 1.6] }], [0.36, { lean: -0.6, head: -0.5, x: 0.15 }], [0.44, { lean: -0.6, head: -0.5, x: 0.15 }]] },
};
/** Torjunta: korkea suojaus ja etujalan sääritorjunta. */
const THAI_BLOCK = pose(THAI, { lean: 0.06, twist: -0.35, aL: [1.42, 0, 2.3], aR: [1.38, 0, 2.35], lL: [1.35, 0, 1.75], lR: [-0.08, -0.1, 0.12] });
const BRAWL_BLOCK = pose(BRAWL, { lean: 0.05, aL: [1.5, 0, 2.2], aR: [1.45, 0, 2.2] });
const HURT: Part = { lean: 0.42, head: 0.35, aL: [0.7, -0.2, 1.1], aR: [0.4, -0.3, 1.0], lL: [0.5, 0, 0.5], lR: [-0.35, -0.2, 0.55] };
const DOWN: Part = { fall: 1.5, lean: 0, head: 0, twist: -0.2, aL: [-0.6, -0.9, 0.3], aR: [0.9, -1.2, 0.4], lL: [0.3, 0, 0.5], lR: [0.05, -0.2, 0.15] };
/** Wai: kämmenet yhteen ja kumarrus. */
const WAI: Part = { yaw: -0.3, twist: -0.35, lean: -0.36, head: -0.2, aL: [1.05, -0.62, 1.75], aR: [1.05, 0.62, 1.75], lL: [0.03, 0, 0.03], lR: [-0.03, 0, 0.03] };
const ARMS_UP: Part = { yaw: -0.8, twist: -0.8, lean: 0.05, aL: [2.8, 0.3, 0.2], aR: [2.8, -0.3, 0.2], lL: [0.1, 0, 0.05], lR: [-0.1, 0, 0.05] };
const OFFER: Part = { lean: -0.1, twist: 0.3, yaw: 0.2, aR: [1.45, 0, 0.15], aL: [0.2, 0, 0.3], lL: [0.15, 0, 0.1], lR: [-0.15, 0, 0.1] };
const DRINK: Part = { lean: 0.22, head: 0.45, twist: -0.3, aR: [1.55, 0, 2.05], aL: [0.1, 0, 0.3], lL: [0.12, 0, 0.1], lR: [-0.12, 0, 0.1] };

interface Rival { name: string; line: string; look: Look; hp: number; power: number; block: number; pace: number }
const RIVALS: Rival[][] = [
  [{ name: 'Hatsi-Hannu', line: 'Mun auto oli just pesty!', look: { skin: 0xe7b892, top: 0x7a2f3a, legs: 0x39465a, shoes: 0xe9e9e4, hair: 0x6a4a2c, belly: 0.1, tall: 0.98 }, hp: 90, power: 1, block: 0.26, pace: 0.95 },
    { name: 'Kortti-Keijo', line: 'Saitko kortin muropaketista?', look: { skin: 0xd9a681, top: 0x3d6b52, legs: 0x2d3138, shoes: 0x4a3526, hair: 0x9a9a98, belly: 0.25, tall: 0.96, beard: true }, hp: 95, power: 1.05, block: 0.28, pace: 1 }],
  [{ name: 'Farmari-Pertti', line: 'Takakontissa oli mummon posliinit!', look: { skin: 0xe2ad88, top: 0x8a7a4c, legs: 0x4a5568, shoes: 0x33261c, hair: 0x4b3a2a, cap: 0x9e1b22, belly: 0.3, tall: 1.0 }, hp: 105, power: 1.25, block: 0.33, pace: 1 }],
  [{ name: 'Paku-Pasi', line: 'Mulla on asennuskeikka viiden minuutin päästä!', look: { skin: 0xdca57d, top: 0xe8a21a, legs: 0x2c3947, shoes: 0x2a211a, hair: 0x2b211a, vest: true, beard: true, cap: 0x23282e, belly: 0.2, tall: 1.04 }, hp: 118, power: 1.45, block: 0.36, pace: 1.05 }],
  [{ name: 'Rekka-Reijo', line: 'Nyt kaatui muuten kuorma!', look: { skin: 0xd79c74, top: 0xb9d43a, legs: 0x333a42, shoes: 0x1f1915, hair: 0x7c7770, vest: true, beard: true, belly: 0.55, tall: 1.1 }, hp: 138, power: 1.75, block: 0.3, pace: 0.88 }],
];
const HERO: Look = { skin: 0xe3b18b, top: 0x0b4ea2, legs: 0x123f8c, shoes: null, hair: 0x4a3523, thai: true, belly: 0, tall: 1 };

type State = 'idle' | 'move' | 'hurt' | 'block' | 'dizzy' | 'down' | 'pose';
class Fighter {
  hp = 100; max = 100; x = 0; vx = 0; state: State = 'idle'; t = 0; stun = 0; meter = 0;
  move: Move | null = null; done = 0; landed = false; moved = 0; walk = 0; cur: Pose; from: Pose; hold: Part = {}; guard = 0;
  /** Osumia putkeen, panssari (osuma ei keskeytä) ja jo arvioitu vastustajan liike. */
  taken = 0; armor = 0; read: Move | null = null; seen: Move[] = [];
  constructor(readonly rig: Rig, readonly base: Pose, readonly blockPose: Pose, readonly dir: 1 | -1) { this.cur = { ...base }; this.from = this.cur; }
  get free() { return this.state === 'idle' || this.state === 'block'; }
  start(m: Move) { this.state = 'move'; this.move = m; this.t = 0; this.done = 0; this.moved = 0; this.landed = false; this.from = this.cur; }
  set(s: State, hold: Part = {}) { this.state = s; this.t = 0; this.move = null; this.from = this.cur; this.hold = hold; }
}

export class Fight {
  readonly group = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 2600);
  /** Täytevalo kameran suunnasta; aina näkymässä, jotta varjostimia ei käännetä kesken pelin. */
  readonly fill = new THREE.DirectionalLight(0xfff4e2, 0);
  active = false;
  phase: 'challenge' | 'intro' | 'fight' | 'finish' | 'end' = 'challenge';
  me!: Fighter; foe!: Fighter;
  onDone: (r: FightResult) => void = () => {};
  onSound: (k: FightSound, amount?: number) => void = () => {};
  /** Testejä varten: satunnaisuus voidaan korvata. */
  rnd = Math.random;

  private el: HTMLElement;
  private rival!: Rival;
  private clock = 60; private pt = 0; private stop = 0; private shake = 0; private think = 0; private plan: 'near' | 'away' | 'wait' = 'near';
  private buf: { k: string; t: number } | null = null;
  private held: Set<string> = new Set();
  private result: FightResult = { won: false, friend: false, declined: false };
  private sparks: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  private bottle: THREE.Group;
  private capT = 0; private combo = 0; private comboT = 0; private cx = 0; private cz = 6; private last: Record<string, string> = {};

  constructor(private map: CityMap, parent: HTMLElement) {
    this.group.visible = false;
    this.bottle = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xff7a00, roughness: 0.25 })), n = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.08, 10), b.material), c = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0x1f7a3a }));
    n.position.y = 0.12; c.position.y = 0.165; this.bottle.add(b, n, c); this.bottle.rotation.z = Math.PI;
    this.el = document.createElement('div'); this.el.id = 'fight'; this.el.hidden = true; parent.append(this.el);
    this.el.innerHTML = `
      <div class="bars"><div class="bar me"><div class="row"><b>Myynninedistäjä</b></div><i><u></u><s></s></i><em><s></s></em></div><div class="time"></div><div class="bar foe"><div class="row"><b></b></div><i><u></u><s></s></i></div></div>
      <div class="cap"></div><div class="combo"></div><div class="big"></div>
      <div class="keys"><span><kbd>A</kbd><kbd>D</kbd> liiku</span><span><kbd>S</kbd> torju</span><span><kbd>J</kbd> etusuora</span><span><kbd>K</kbd> takasuora, lähellä kyynärpää</span><span><kbd>L</kbd> kiertopotku</span><span><kbd>W</kbd>+<kbd>L</kbd> yläpotku</span><span><kbd>S</kbd>+<kbd>L</kbd> reisipotku</span><span><kbd>U</kbd> teep</span><span><kbd>I</kbd> polvi, lähellä clinch</span><span class="sp"><kbd>O</kbd> lentävä polvi</span></div>
      <div class="card" hidden><h1></h1><p class="line"></p><p>Kolarin toinen osapuoli haastaa sinut tappeluun. Häviö maksaa 20 minuuttia.</p><div class="btns"><button data-a="fight">Ota haaste vastaan</button><button data-a="sorry" class="alt">Pahoittele ja täytä vahinkoilmoitus (10 min)</button></div></div>`;
    this.el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { b.blur(); if (b.dataset.a === 'fight') this.begin(); else this.finish({ won: false, friend: false, declined: true }); }));
  }
  private q(s: string) { return this.el.querySelector(s) as HTMLElement; }
  private text(s: string, t: string) { if (this.last[s] !== t) { this.last[s] = t; this.q(s).textContent = t; } }

  /** Valitsee kolaripaikalta suunnan, jossa ottelijoille ja kameralle on tilaa. */
  private stage(x: number, z: number, dirs: [number, number][], cars: { x: number; z: number }[]) {
    const cam = 8;
    const ok = ([dx, dz]: [number, number], back: number) => {
      const ax = x - dx * back, az = z - dz * back, ex = ax - dx * cam, ez = az - dz * cam;
      const sx = -dz * 3, sz = dx * 3;
      return !this.map.crossesWall(x, z, ex, ez) && !this.map.crossesWall(ax - sx, az - sz, ax + sx, az + sz) && [-1, 0, 1].every((k) => !this.map.crossesWall(ax + sx * k, az + sz * k, ex, ez))
        && [0, 0.35, 0.7, 1].every((k) => !this.map.pushOut(ax + (ex - ax) * k, az + (ez - az) * k, 1.3)) && !this.map.inArea(ax, az, 7)
        && cars.every((c) => [-2.5, -1.2, 0, 1.2, 2.5].every((k) => Math.hypot(ax - dz * k - c.x, az + dx * k - c.z) > 2) && [0.3, 0.6, 0.9].every((k) => Math.hypot(ax - dx * cam * k - c.x, az - dz * cam * k - c.z) > 2));
    };
    let d = dirs[0], back = 5.4, found = false;
    for (const b of [5.4, 7, 9, 12]) { const f = dirs.find((q) => ok(q, b)); if (f) { d = f; back = b; found = true; break; } }
    this.group.position.set(x - d[0] * back, 0, z - d[1] * back);
    this.group.rotation.y = Math.atan2(-d[0], -d[1]);
    return { x: this.group.position.x, z: this.group.position.z, dx: d[0], dz: d[1], found };
  }

  /** Aloittaa haasteen. mid = kolaripaikka, dirs = suositut katselusuunnat. */
  challenge(kind: number, mid: { x: number; z: number }, dirs: [number, number][], cars: { x: number; z: number }[]) {
    this.me?.rig.dispose(); this.foe?.rig.dispose(); for (const s of this.sparks) s.m.removeFromParent(); this.sparks = [];
    const set = RIVALS[Math.min(kind, RIVALS.length - 1)]; this.rival = set[Math.floor(this.rnd() * set.length)];
    const place = this.stage(mid.x, mid.z, dirs, cars); this.held.clear();
    this.me = new Fighter(new Rig(HERO, 1), THAI, THAI_BLOCK, 1); this.foe = new Fighter(new Rig(this.rival.look, -1), BRAWL, BRAWL_BLOCK, -1);
    this.foe.hp = this.foe.max = this.rival.hp; this.me.x = -1.15; this.foe.x = 1.15;
    this.group.add(this.me.rig.root, this.foe.rig.root); this.group.visible = true; this.fill.intensity = 1.9;
    this.active = true; this.phase = 'challenge'; this.pt = 0; this.clock = 60; this.stop = this.shake = 0; this.buf = null; this.combo = 0; this.cx = 0; this.cz = 4.6; this.bottle.removeFromParent(); this.last = {};
    this.el.hidden = false; this.el.className = 'pre'; this.q('.card').hidden = false; this.q('.card h1').textContent = `${this.rival.name} on raivoissaan!`; this.q('.card .line').textContent = `”${this.rival.line}”`;
    this.q('.foe b').textContent = this.rival.name; this.text('.big', ''); this.text('.cap', ''); this.text('.combo', '');
    this.foe.set('pose', { aR: [1.5, 0, 0.1], aL: [0.6, 0, 1.5], lean: -0.22 }); this.me.set('pose', { aL: [0.5, -0.6, 1.9], aR: [0.5, -0.6, 1.9], lean: 0.05, lL: [0.1, 0, 0.05], lR: [-0.1, 0, 0.05] });
    (this.q('.card button') as HTMLButtonElement).focus(); this.resize();
    return place;
  }
  private begin() { if (this.phase !== 'challenge') return; this.phase = 'intro'; this.pt = 0; this.q('.card').hidden = true; this.el.className = ''; this.me.set('pose', WAI); this.foe.set('idle'); }
  private finish(r: FightResult) { if (!this.active) return; this.abort(); this.onDone(r); }
  abort() { this.active = false; this.fill.intensity = 0; this.group.visible = false; this.el.hidden = true; }

  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  key(code: string, down: boolean) {
    if (!down) { this.held.delete(code); return; }
    this.held.add(code);
    if (this.phase === 'fight' || this.phase === 'finish') this.buf = { k: code, t: 0.22 };
    else if (this.phase === 'end' && this.pt > 1.2 && /^(Enter|Space|KeyE)$/.test(code)) this.finish(this.result);
  }
  release() { this.held.clear(); }
  private h(...c: string[]) { return c.some((k) => this.held.has(k)); }

  private pick(): Move | null {
    const k = this.buf?.k, d = this.foe.x - this.me.x, M = MOVES;
    switch (k) {
      case 'KeyJ': return M.jab;
      case 'KeyK': return d < 0.82 ? M.elbow : M.cross;
      case 'KeyL': return this.h('KeyW', 'ArrowUp') ? M.high : this.h('KeyS', 'ArrowDown') ? M.low : M.body;
      case 'KeyU': return M.teep;
      case 'KeyI': return d < 0.8 ? M.clinch : M.knee;
      case 'KeyO': return this.me.meter >= 100 ? M.fly : null;
    }
    return null;
  }

  private strike(a: Fighter, b: Fighter, hit: Hit, m: Move) {
    if (b.state === 'down' || this.phase === 'end') return;
    const mine = a === this.me, d = this.foe.x - this.me.x;
    if (d > hit.reach) return;
    const px = b.x - b.dir * -0.14, blocked = b.state === 'block' && !hit.unblockable;
    // Saman tekniikan toisto laimenee, joten vaihtelu kannattaa
    const same = mine ? a.seen.filter((q) => q === m).length - 1 : 0;
    let dmg = hit.dmg * (mine ? 1 - Math.max(0, same) * 0.16 : this.rival.power);
    if (blocked) {
      dmg *= 0.15; b.vx = -b.dir * hit.push * 0.6; b.guard = 0.2; if (hit.heavy) a.guard = 0.22; this.burst(px, hit.y, 0x9fd0ff, 5); this.onSound('block'); this.stop = 0.04;
      if (!mine) b.meter = Math.min(100, b.meter + 6); else if (this.rnd() < 0.6) { this.think = 0.12; this.counter = true; }
    } else {
      a.landed = true; b.taken++;
      this.burst(px, hit.y, hit.heavy ? 0xffc02e : 0xffffff, hit.heavy ? 14 : 8);
      this.onSound(hit.y < 1.3 || hit.heavy ? 'kick' : 'punch', hit.heavy ? 1 : 0.65); this.stop = hit.heavy ? 0.11 : 0.055; this.shake = hit.heavy ? 0.09 : 0.035;
      // Kuski ei jää loputtomaan osumaputkeen, ja isot lyönnit menevät kevyiden osumien läpi
      const tough = !mine ? false : b.armor > 0 || (b.state === 'move' && !!b.move!.hits[0].heavy && !hit.heavy);
      if (mine && b.taken >= 3 && !hit.unblockable) { b.taken = 0; b.armor = 0.9; b.vx = -b.dir * 3.2; this.think = 0.1; this.counter = true; }
      if (tough) { dmg *= 0.6; b.vx = -b.dir * hit.push * 0.3; } else { b.vx = -b.dir * hit.push; b.set('hurt', hit.y < 0.7 ? { lean: -0.25, lL: [0.7, 0, 1.0], lR: [-0.2, 0, 0.7] } : hit.y < 1.3 ? { lean: -0.45, head: -0.2, aL: [0.6, 0, 1.6], aR: [0.5, 0, 1.6], lL: [0.5, 0, 0.6], lR: [-0.3, 0, 0.6] } : HURT); b.stun = hit.stun; }
      if (mine) { this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 1.1; if (this.combo > 1) this.text('.combo', `${this.combo} osuman sarja`); }
    }
    if (mine) { this.text('.cap', m.name); this.capT = 1.1; }
    if (!m.special) a.meter = Math.min(100, a.meter + dmg * 1.7); b.meter = Math.min(100, b.meter + dmg * 0.9);
    if (this.phase === 'finish') { this.ko(b); return; }
    b.hp = Math.max(0, b.hp - dmg);
    if (b.hp <= 0) {
      if (mine) { b.set('dizzy'); this.phase = 'finish'; this.pt = 0; this.text('.big', 'Virkistä hänet!'); this.q('.big').className = 'big go'; this.text('.cap', byInput('E = tarjoa kylmä Jaffa', 'Tai lyö vielä kerran')); this.capT = 99; this.buf = null; }
      else this.ko(b);
    }
  }
  private ko(b: Fighter) {
    b.set('down', DOWN); b.vx = -b.dir * 2.4; this.onSound('fall'); this.shake = 0.12; this.stop = 0.18;
    const won = b === this.foe; this.end({ won, friend: false, declined: false }, won ? 'K.O.' : 'Tappio', won ? 'Asia on sovittu. Kuluu 5 minuuttia.' : 'Heräät tien laidasta. Kuluu 20 minuuttia.');
  }
  private end(r: FightResult, big: string, cap: string) {
    this.result = r; this.phase = 'end'; this.pt = 0; this.text('.big', big); this.q('.big').className = 'big go'; this.text('.cap', cap); this.capT = 99; this.text('.combo', '');
    this.onSound(r.won ? 'win' : 'lose');
  }
  private offer() {
    this.me.set('pose', OFFER); this.foe.set('pose', { lean: 0, aR: [0.6, 0, 1.0], aL: [0.2, 0, 0.4], lL: [0.1, 0, 0.1], lR: [-0.1, 0, 0.1] }); this.me.rig.hand.add(this.bottle); this.onSound('open');
    this.end({ won: true, friend: true, declined: false }, 'Virkistys!', `${this.rival.name} leppyi. Aikaa ei kulunut yhtään.`);
  }

  private burst(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.03 + Math.random() * 0.035), new THREE.MeshBasicMaterial({ color, fog: false }));
      m.position.set(x, y, 0.12); this.group.add(m);
      const a = Math.random() * 6.28, v = 1.2 + Math.random() * 2.6; this.sparks.push({ m, v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v + 0.6, Math.random()), t: 0.32 });
    }
  }

  private counter = false;
  private ai(dt: number) {
    const f = this.foe, p = this.me, d = f.x - p.x, r = this.rival;
    f.armor -= dt; if (f.state !== 'hurt' && this.comboT < 0.5) f.taken = 0;
    if (f.guard > 0) { f.guard -= dt; return; }
    this.think -= dt;
    if (f.state === 'block' && this.think <= 0) f.set('idle');
    if (f.state !== 'idle') return;
    // Reagoi pelaajan hyökkäykseen kerran liikkeen alussa; toistuvan tekniikan oppii lukemaan
    if (p.state !== 'move') p.read = null;
    const fresh = p.state === 'move' && p.move !== p.read && p.t > 0.03;
    if (fresh) { p.read = p.move; p.seen = [...p.seen.slice(-3), p.move!]; }
    if (fresh && d < 1.5 && !this.counter && this.rnd() < r.block + (p.seen.filter((m) => m === p.move).length - 1) * 0.19) { f.set('block'); this.think = 0.35 + this.rnd() * 0.3; return; }
    if (this.think <= 0) {
      this.think = (0.12 + this.rnd() * 0.3) / r.pace;
      const angry = f.hp < f.max * 0.35 ? 0.14 : 0, q = this.rnd();
      const hit = this.counter || q < 0.62 + angry; this.counter = false;
      if (d < 1.25 && hit) { const o = d < 0.85 ? ['poke', 'butt', 'hay'] : ['poke', 'hay', 'punt', 'poke']; f.start(MOVES[o[Math.floor(this.rnd() * o.length)]]); this.onSound('whoosh'); this.think = 0.12 + this.rnd() * 0.35; return; }
      this.plan = d > 1.15 ? (q < 0.82 ? 'near' : 'wait') : q > 0.82 ? 'away' : 'wait';
    }
    f.walk = this.plan === 'near' && d > 0.8 ? 1 : this.plan === 'away' ? -1 : 0;
  }

  private control(dt: number) {
    const p = this.me; if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null;
    if (this.phase === 'finish' && this.buf?.k === 'KeyE') { this.buf = null; this.offer(); return; }
    const chain = p.state === 'move' && p.landed && p.move && !p.move.special && p.done >= p.move.hits.length && p.t > p.move.hits[p.move.hits.length - 1].t + 0.07;
    if (this.buf && (p.free || chain) && p.guard <= 0) {
      const m = this.pick();
      if (m && !(chain && m === p.move && m !== MOVES.jab)) { this.buf = null; if (m.special) p.meter = 0; p.start(m); this.onSound('whoosh'); return; }
    }
    p.guard = Math.max(0, p.guard - dt);
    if (!p.free) return;
    const block = this.h('KeyS', 'ArrowDown');
    if (block !== (p.state === 'block') && p.guard <= 0) p.set(block ? 'block' : 'idle');
    p.walk = p.state === 'idle' ? Number(this.h('KeyD', 'ArrowRight')) - Number(this.h('KeyA', 'ArrowLeft')) : 0;
  }

  private animate(f: Fighter, dt: number, time: number) {
    f.t += dt; let target: Pose = f.base, k = 1 - Math.exp(-dt * 16);
    const ease = (x: number) => x * x * (3 - 2 * x);
    if (f.state === 'move' && f.move) {
      const m = f.move, keys: [number, Pose][] = [[0, f.from], ...m.keys.map(([t, p]): [number, Pose] => [t, pose(f.base, p)]), [m.dur, f.base]];
      let i = 1; while (i < keys.length - 1 && keys[i][0] < f.t) i++;
      const [t0, a] = keys[i - 1], [t1, b] = keys[i]; target = mix(a, b, ease(Math.min(1, Math.max(0, (f.t - t0) / (t1 - t0))))); k = 1;
      if (m.jump) target = { ...target, y: target.y + Math.sin(Math.min(1, f.t / (m.dur * 0.82)) * Math.PI) * m.jump };
      const T = m.hits[0].t, want = m.step * Math.min(1, f.t / T); f.x += (want - f.moved) * f.dir; f.moved = want;
      while (f.done < m.hits.length && f.t >= m.hits[f.done].t) { const h = m.hits[f.done++]; if (f.done > 1) this.onSound('whoosh'); this.strike(f, f === this.me ? this.foe : this.me, h, m); if (f.state !== 'move') return; }
      if (f.t >= m.dur) f.set('idle');
    } else if (f.state === 'idle') {
      // Rytmikäs paino jalalta toiselle; thaiottelijan etujalka nousee koskettamaan tahtia
      const b = Math.sin(time * 7), up = Math.max(0, Math.sin(time * 3.5)) ** 6, w = f.walk * Math.sin(time * 13) * 0.22, thai = f === this.me;
      target = pose(f.base, { lean: f.base.lean + b * 0.02, aL: [f.base.aL[0] + b * 0.05, f.base.aL[1], f.base.aL[2]], aR: [f.base.aR[0] - b * 0.04, f.base.aR[1], f.base.aR[2]],
        lL: [f.base.lL[0] + w + (thai && !f.walk ? up * 0.35 : 0), 0, f.base.lL[2] + Math.abs(w) + (thai && !f.walk ? up * 0.6 : 0) + b * 0.03], lR: [f.base.lR[0] - w, f.base.lR[1], f.base.lR[2] + b * 0.03 + Math.abs(w) * 0.6] });
      f.x += f.walk * f.dir * (f === this.me ? 1.75 : 1.25 * this.rival.pace) * (f.walk < 0 ? 0.8 : 1) * dt;
    } else if (f.state === 'block') target = f.blockPose;
    else if (f.state === 'hurt') { target = pose(f.base, f.hold); k = 1 - Math.exp(-dt * 26); if (f.t > f.stun) f.set('idle'); }
    else if (f.state === 'dizzy') target = pose(f.base, { lean: Math.sin(time * 3) * 0.16 + 0.04, head: Math.cos(time * 3) * 0.3, aL: [0.15, 0, 0.25], aR: [0.1, 0, 0.2], twist: Math.sin(time * 2) * 0.3 - 0.3 });
    else if (f.state === 'down') { target = pose(f.base, f.hold); k = 1 - Math.exp(-dt * 7); }
    else target = pose(f.base, f.hold);
    f.cur = mix(f.cur, target, k);
    f.x += f.vx * dt; f.vx *= Math.exp(-dt * 7);
  }

  private time = 0;
  update(dt: number) {
    if (!this.active) return;
    this.pt += dt; this.time += dt;
    let sim = dt; if (this.stop > 0) { this.stop -= dt; sim = 0; }
    const p = this.me, f = this.foe;
    if (this.phase === 'intro') {
      if (this.pt > 1.0 && p.state === 'pose') { p.set('idle'); this.text('.big', 'Tappele!'); this.q('.big').className = 'big go'; this.onSound('bell'); }
      if (this.pt > 1.7) { this.phase = 'fight'; this.pt = 0; this.text('.big', ''); this.think = 0.5; this.counter = false; }
    }
    if (sim && this.phase === 'fight') {
      this.clock -= sim; this.control(sim); this.ai(sim);
      if (this.clock <= 0) { const won = p.hp / p.max >= f.hp / f.max; p.set('pose', won ? ARMS_UP : HURT); f.set('pose', won ? HURT : ARMS_UP); this.end({ won, friend: false, declined: false }, 'Aika loppui', won ? 'Voitit pisteillä. Kuluu 5 minuuttia.' : 'Hävisit pisteillä. Kuluu 20 minuuttia.'); }
    } else if (sim && this.phase === 'finish') {
      this.control(sim);
      if ((this.phase as string) === 'finish' && this.pt > 5) this.ko(f);
    } else if (this.phase === 'end') {
      const w = this.result.won ? p : f;
      if (!this.result.friend && this.pt > 0.8 && w.state !== 'pose') w.set('pose', this.result.won ? WAI : ARMS_UP);
      if (this.result.friend) {
        const near = 0.98; if (f.x - p.x > near) p.x += Math.min(f.x - p.x - near, dt * 2);
        if (this.pt > 1.1 && this.bottle.parent === p.rig.hand) { f.rig.hand.add(this.bottle); f.set('pose', DRINK); p.set('pose', WAI); }
      }
      if (this.pt > (this.result.friend ? 4.2 : 3.4)) { this.finish(this.result); return; }
    }
    if (sim) { this.animate(p, sim, this.time); this.animate(f, sim, this.time + 0.4); }
    // Etäisyys ja areenan reunat
    const lim = 2.5; p.x = Math.max(-lim, Math.min(lim - 0.6, p.x)); f.x = Math.min(lim, Math.max(-lim + 0.6, f.x));
    const gap = f.x - p.x, min = 0.62; if (gap < min && f.state !== 'down' && p.state !== 'down') { const m = (min - gap) / 2; p.x -= m; f.x += m; }
    for (const o of [p, f]) { o.rig.root.position.x = o.x; o.rig.apply(o.cur); }
    for (const s of this.sparks) { s.t -= dt; s.v.y -= dt * 7; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 14; s.m.scale.setScalar(Math.max(0.01, s.t / 0.32)); if (s.t <= 0) { s.m.removeFromParent(); s.m.geometry.dispose(); (s.m.material as THREE.Material).dispose(); } }
    this.sparks = this.sparks.filter((s) => s.t > 0);
    this.capT -= dt; if (this.capT <= 0) this.text('.cap', ''); this.comboT -= dt; if (this.comboT <= 0) this.text('.combo', '');
    this.view(dt); this.bars();
  }

  private view(dt: number) {
    const mid = (this.me.x + this.foe.x) / 2, wide = Math.max(1, 1.5 / this.camera.aspect), z = (4.3 + Math.max(0, this.foe.x - this.me.x - 1) * 0.75) * wide, k = 1 - Math.exp(-dt * 5);
    this.cx += (mid - this.cx) * k; this.cz += (z - this.cz) * k; this.shake *= Math.exp(-dt * 9);
    const pre = this.phase === 'challenge', s = () => (Math.random() - 0.5) * this.shake;
    const pos = new THREE.Vector3(this.cx + (pre ? Math.sin(this.time * 0.4) * 0.5 : 0) + s(), 1.3 + s(), this.cz + (pre ? 0.6 : 0)), look = new THREE.Vector3(this.cx, 1.08, 0);
    this.group.updateMatrixWorld(); this.camera.position.copy(this.group.localToWorld(pos)); this.camera.lookAt(this.group.localToWorld(look));
    this.fill.position.copy(this.group.localToWorld(new THREE.Vector3(-4, 7, 9))); this.fill.target.position.copy(this.group.position); this.fill.target.updateMatrixWorld();
    // Haastekortti on vasemmalla, joten ottelijat siirretään oikealle
    if (pre && (innerWidth > 900 || isTouch())) this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.22, 0, innerWidth, innerHeight); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }
  private bars() {
    for (const [c, f] of [['.me', this.me], ['.foe', this.foe]] as const) { const w = `${(f.hp / f.max) * 100}%`; this.q(`${c} i s`).style.width = w; this.q(`${c} i u`).style.width = w; }
    this.q('.me em s').style.width = `${this.me.meter}%`; this.q('.sp').classList.toggle('ready', this.me.meter >= 100);
    this.text('.time', String(Math.max(0, Math.ceil(this.clock))));
  }
}

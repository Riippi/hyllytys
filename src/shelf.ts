/** Hyllytyspeli: yksi juomahylly, joka laitetaan kuntoon kellon käydessä. */
import * as THREE from 'three';
import { canvasTex, CHAIN } from './city';
import type { Store } from './map';
import { customerLook, customerPose, question, type Question } from './customer';
import { Rig } from './fighter';
import { both, byInput, isTouch } from './touch';

interface Product { id: string; lines: string[]; bg: string; fg: string; band: string; kind: 'can' | 'bottle'; price: string; liquid?: string; cap?: string }
/** Etiketit ovat omia pelkistettyjä piirroksia, eivät oikeita tuotekuvia. */
export const PRODUCTS: Product[] = [
  { id: 'ED', lines: ['ED'], bg: '#15171a', fg: '#b8f000', band: '#b8f000', kind: 'can', price: '1,79' },
  { id: 'Pommac', lines: ['Pommac'], bg: '#efe0b4', fg: '#6b3f12', band: '#b98a2c', kind: 'can', price: '1,49' },
  { id: 'Long Drink', lines: ['Original', 'Long', 'Drink'], bg: '#dfe6ec', fg: '#1b4f9c', band: '#1b4f9c', kind: 'can', price: '2,89' },
  { id: 'Karjala', lines: ['Karjala'], bg: '#b3181f', fg: '#ffe08a', band: '#1b1b1b', kind: 'can', price: '1,95' },
  { id: 'Lapin Kulta', lines: ['Lapin', 'Kulta'], bg: '#e2ad24', fg: '#17263f', band: '#17263f', kind: 'can', price: '1,89' },
  { id: 'Aura', lines: ['Aura'], bg: '#2f7fc4', fg: '#ffffff', band: '#ffffff', kind: 'can', price: '1,85' },
  { id: 'Jaffa', lines: ['Jaffa'], bg: '#ff7a00', fg: '#ffffff', band: '#1f7a3a', kind: 'bottle', price: '2,45', liquid: '#ff8d1a', cap: '#1f7a3a' },
  { id: 'Novelle', lines: ['Novelle'], bg: '#e9fbf6', fg: '#0b8a78', band: '#4cc7b4', kind: 'bottle', price: '1,69', liquid: '#a9e4dc', cap: '#0b8a78' },
  { id: 'Vichy', lines: ['Vichy', 'Original'], bg: '#ffffff', fg: '#18306b', band: '#c8202f', kind: 'bottle', price: '1,59', liquid: '#b9d3ea', cap: '#18306b' },
];
const TODAY = '12.6.';
const EXPIRED = ['28.5.', '2.6.', '5.6.', '8.6.', '9.6.', '10.6.', '11.6.'];
const FRESH = ['14.6.', '17.6.', '21.6.', '30.6.', '2.7.', '9.7.', '1.8.'];
const JUNK = ['kola', 'banaani', 'sinappi'] as const;

type Kind = 'rival' | 'ok' | 'empty' | 'turned' | 'wrong' | 'expired' | 'fresh';
interface Slot { row: number; col: number; want: number; kind: Kind; x: number; y: number; item: THREE.Group | null }
interface Anim { o: THREE.Object3D; t: number; dur: number; f: (k: number) => void; end?: () => void }

const ROW_Y = [4.25, 2.6, 0.3], ROW_H = [1.65, 1.65, 2.3], TOP = 6.4, CAN_H = 1.05, BOTTLE_H = 1.78;
/** Puhelimen näytöllä päiväyslaput ovat suurempia ja hylly täyttää koko korkeuden. */
const SMALL = () => isTouch() && innerHeight < 560;
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const mats = new Map<string, THREE.Material>();
const mat = (k: string, make: () => THREE.Material) => { let m = mats.get(k); if (!m) mats.set(k, (m = make())); return m; };
const lathe = (p: number[][]) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 28);
const GEO = {
  can: new THREE.CylinderGeometry(0.33, 0.33, 0.86, 28, 1, true).rotateY(Math.PI).translate(0, 0.51, 0),
  canEnds: lathe([[0, 0.03], [0.24, 0.03], [0.27, 0], [0.33, 0.08], [0.33, 0.94], [0.27, 1.03], [0.27, CAN_H], [0.25, 1.02], [0, 1.02]]),
  bottle: lathe([[0, 0.02], [0.26, 0], [0.34, 0.08], [0.34, 1.05], [0.3, 1.25], [0.13, 1.52], [0.12, 1.66]]),
  label: new THREE.CylinderGeometry(0.347, 0.347, 0.62, 28, 1, true).rotateY(Math.PI).translate(0, 0.68, 0),
  cap: new THREE.CylinderGeometry(0.145, 0.145, 0.14, 16).translate(0, BOTTLE_H - 0.07, 0),
  tag: new THREE.PlaneGeometry(0.66, 0.27),
  banana: new THREE.TorusGeometry(0.42, 0.11, 8, 16, 2.1),
};

function label(p: { lines: string[]; bg: string; fg: string; band: string }) {
  return canvasTex(1024, 420, (c) => {
    c.fillStyle = p.bg; c.fillRect(0, 0, 1024, 420);
    c.fillStyle = p.band; c.fillRect(0, 0, 1024, 34); c.fillRect(0, 386, 1024, 34);
    c.fillStyle = p.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    const n = p.lines.length; let px = n > 1 ? 104 : 150;
    do c.font = `900 ${px}px "Overpass Variable", sans-serif`; while (p.lines.some((l) => c.measureText(l).width > 300) && (px -= 4) > 30);
    p.lines.forEach((l, i) => c.fillText(l, 512, 216 + (i - (n - 1) / 2) * px * 0.95));
    // Takapuoli: tuoteseloste ja viivakoodi, jotta väärin päin oleva tuote erottuu
    for (const x of [0, 1024]) {
      c.fillStyle = '#f5f5f2'; c.fillRect(x - 170, 70, 340, 280);
      c.fillStyle = '#222'; for (let i = 0; i < 7; i++) c.fillRect(x - 145, 92 + i * 17, 290 - (i % 3) * 45, 6);
      for (let i = 0; i < 30; i++) c.fillRect(x - 145 + i * 9.8, 230, 2 + ((i * 7) % 5), 95);
    }
  });
}
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const metal = () => mat('metal', () => std({ color: 0xc4c9cd, metalness: 0.35, roughness: 0.35 }));

function productMesh(i: number) {
  const p = PRODUCTS[i], g = new THREE.Group();
  const lab = mat('l' + p.id, () => std({ map: label(p), roughness: 0.4 }));
  if (p.kind === 'can') g.add(new THREE.Mesh(GEO.canEnds, metal()), new THREE.Mesh(GEO.can.clone().scale(1.01, 1, 1.01), lab));
  else g.add(
    new THREE.Mesh(GEO.bottle, mat('b' + p.id, () => std({ color: p.liquid, roughness: 0.12, metalness: 0.05 }))), new THREE.Mesh(GEO.label, lab),
    new THREE.Mesh(GEO.cap, mat('c' + p.id, () => std({ color: p.cap, roughness: 0.5 }))));
  g.traverse((o) => { o.castShadow = true; });
  return g;
}
function junkMesh(k: (typeof JUNK)[number]) {
  const g = new THREE.Group();
  if (k === 'banaani') {
    const b = new THREE.Mesh(GEO.banana, mat('banaani', () => std({ color: 0xf4cf2b, roughness: 0.6 }))); b.position.set(0, 0.55, 0.1); b.rotation.z = Math.PI + 0.5; g.add(b);
  } else {
    const d = k === 'kola' ? { lines: ['KOLA'], bg: '#3a1020', fg: '#ffffff', band: '#8d99a6' } : { lines: ['Sinappi'], bg: '#ffd83a', fg: '#7a1d12', band: '#7a1d12' };
    g.add(new THREE.Mesh(GEO.canEnds, k === 'kola' ? metal() : mat('sin', () => std({ color: 0xe8b800 }))), new THREE.Mesh(GEO.can.clone().scale(1.01, 1, 1.01), mat('j' + k, () => std({ map: label(d), roughness: 0.4 }))));
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}
function dateTag(text: string) {
  const m = mat('d' + text, () => new THREE.MeshBasicMaterial({ map: canvasTex(256, 104, (c) => {
    c.fillStyle = '#fffbe0'; c.fillRect(0, 0, 256, 104); c.strokeStyle = '#333'; c.lineWidth = 6; c.strokeRect(3, 3, 250, 98);
    c.fillStyle = '#111'; c.font = '800 76px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 58);
  }) }));
  return new THREE.Mesh(GEO.tag, m);
}

export interface Saved { want: number; kind: Kind }
export interface ShelfOptions {
  /** Tuote, jonka kaikki paikat ovat tyhjiä. */
  gone?: number;
  /** Tuote puuttuu rullakosta, kunnes left minuuttia on kulunut. */
  late?: { product: number; left: number; at: string };
  /** Kilpailija on vallannut yhden hyllyrivin. */
  rival?: boolean;
  ask?: boolean;
  /** Aiemman käynnin jäljiltä jäänyt hylly. */
  saved?: Saved[];
}
export interface ShelfResult { quality: number; minutes: number; missing: number; rivals: number | null; asked: boolean | null; saved: Saved[] }

export class ShelfGame {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  active = false;
  paused = false;
  slots: Slot[] = [];
  hand = 0;
  minutes = 0;
  onDone: (r: ShelfResult) => void = () => {};
  /** Virheestä menee peliminuutteja. */
  onPenalty: (min: number) => void = () => {};
  onSound: (k: 'can' | 'bottle' | 'turn' | 'remove' | 'error' | 'done' | 'click' | 'ask' | 'truck') => void = () => {};

  private root = new THREE.Group();
  private anims: Anim[] = [];
  private hover: THREE.Mesh;
  private cursor = -1;
  private drag: Kind | false = false;
  private opt: ShelfOptions = {};
  private asking: { t: number; q: Question; rig: Rig; order: string[]; open: boolean; gone: number } | null = null;
  private asked: boolean | null = null;
  private cols = 9;
  /** Hylly väistyy vasemmalle, kun asiakkaan kysymys on auki: vastaus voi lukea hyllyssä. */
  private aside = 0; private asideMax = 0;
  private seenIntro = false;
  private el: HTMLElement;
  private msgT = 0;
  private ray = new THREE.Raycaster();

  constructor(private view: HTMLCanvasElement, parent: HTMLElement) {
    this.scene.background = new THREE.Color(0xcfd3d1);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-3, 11, 12); key.target.position.set(0, 3, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 30 });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb5b0a6, 2), key, key.target, this.root);
    this.hover = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.45, depthWrite: false }));
    this.scene.add(this.hover);

    this.el = document.createElement('div'); this.el.id = 'shop'; this.el.hidden = true; parent.append(this.el);
    this.el.innerHTML = `
      <section id="shopbar" class="sign"><div><h2></h2><p>Tänään on <b>${TODAY}</b></p></div><div id="cond"><div class="row"><span>Hyllyn kunto</span><b></b></div><i><s></s></i></div><ul></ul></section>
      <div id="shopmsg"></div><section id="ask" class="sign" hidden><h2></h2><div></div></section>
      <div id="crates"></div>
      <div id="intro" class="sign" hidden><h2>Laita hylly kuntoon</h2><ol>
        <li><b>Täytä tyhjät paikat.</b> Valitse tuote alhaalta ja ${both('klikkaa tai vedä', 'napauta paikkaa tai vedä')}. Hintalappu kertoo, mikä tuote kuuluu mihin.</li>
        <li><b>Käännä etiketit eteenpäin</b> ${both('klikkaamalla', 'napauttamalla')}.</li>
        <li><b>Poista väärät ja vanhentuneet</b> ${both('klikkaamalla', 'napauttamalla')}. Tarkista päiväyslaput: tänään on ${TODAY}</li></ol>
        <p>Kello käy koko ajan. Voit lähteä milloin vain, mutta hyllyn kunto ratkaisee tähdet.</p><button>Aloita hyllytys</button></div>`;
    this.q('#intro button').addEventListener('click', () => this.dismissIntro());
    this.q('#crates').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return;
      b.blur(); if (b.dataset.i) { this.select(Number(b.dataset.i)); this.onSound('click'); } else this.finish();
    });
    this.q('#ask').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) this.answer(Number(b.dataset.a)); });
    view.addEventListener('pointerdown', (e) => { if (!this.active || this.paused || e.button) return; this.cursor = this.pick(e); this.drag = this.slots[this.cursor]?.kind ?? 'ok'; if (this.cursor >= 0) this.act(this.cursor); });
    view.addEventListener('pointermove', (e) => {
      if (!this.active || this.paused) return;
      this.cursor = this.pick(e);
      const s = this.slots[this.cursor];
      if (this.drag === 'rival' ? s?.kind === 'rival' : this.drag && s?.kind === 'empty' && s.want === this.hand) this.act(this.cursor);
    });
    addEventListener('pointerup', (e) => { this.drag = false; if (e.pointerType === 'touch') this.cursor = -1; });
    addEventListener('pointercancel', () => { this.drag = false; });
  }
  private q<T extends HTMLElement = HTMLElement>(s: string) { return this.el.querySelector(s) as T; }

  /** condition 0–1: osuus paikoista, jotka ovat valmiiksi kunnossa. */
  start(store: Store, condition: number, opt: ShelfOptions = {}) {
    this.opt = opt; this.asked = null; this.aside = 0; this.dropCustomer();
    this.active = true; this.minutes = 0; this.anims = []; this.cursor = -1; this.drag = false;
    this.root.clear(); this.q('#shopmsg').className = '';
    this.cols = store.big && /prisma|citymarket/i.test(store.name) ? 10 : 8;
    this.build(store);
    let bad = shuffle(this.slots.map((_, i) => i));
    let left = Math.round(this.slots.length * (1 - condition));
    const claim = (kind: Kind, on: (s: Slot) => boolean) => { bad = bad.filter((i) => { const s = this.slots[i]; if (!on(s)) return true; s.kind = kind; left--; return false; }); };
    if (opt.saved) { opt.saved.forEach((v, i) => { this.slots[i].kind = v.kind; }); bad = []; left = 0; }
    else {
      if (opt.gone !== undefined) claim('empty', (s) => s.want === opt.gone);
      if (opt.rival) { const row = rnd(3); claim('rival', (s) => s.row === row); }
      left = Math.max(4, left);
    }
    const take = (n: number, k: Kind) => { for (; n > 0 && left > 0; n--) { const i = bad.pop(); if (i === undefined) return; this.slots[i].kind = k; left--; } };
    const total = left;
    if (!opt.saved) take(Math.max(1, Math.round(total * 0.2)), 'turned'); take(Math.max(1, Math.round(total * 0.16)), 'wrong'); take(Math.max(1, Math.round(total * 0.14)), 'expired');
    // Tyhjät paikat vierekkäin, kuten oikeasti loppuun myydyllä tuotteella
    while (left > 0 && bad.length) {
      const i = bad.pop()!; this.slots[i].kind = 'empty'; left--;
      const n = bad.indexOf(i + 1);
      if (left > 0 && n >= 0 && this.slots[i + 1].want === this.slots[i].want) { bad.splice(n, 1); this.slots[i + 1].kind = 'empty'; left--; }
    }
    for (let i = 0; i < 3 && bad.length; i++) this.slots[bad.pop()!].kind = 'fresh';
    for (const s of this.slots) this.fill(s);
    this.q('h2').textContent = store.name;
    this.q('#crates').innerHTML = PRODUCTS.map((p, i) => `<button data-i="${i}" style="--c:${p.bg};--t:${p.fg}"><kbd>${i + 1}</kbd><em></em>${p.id}</button>`).join('') + '<button class="done"><kbd>E</kbd><div>Valmis<span>, jatka matkaa</span></div></button>';
    this.select(this.slots.find((s) => s.kind === 'empty' && s.want !== opt.late?.product)?.want ?? 0); this.crate();
    if (opt.ask) this.asking = { t: -(3 + Math.random() * 4), q: null as unknown as Question, rig: null as unknown as Rig, order: [], open: false, gone: 0 };
    this.el.hidden = false; this.paused = !this.seenIntro; this.q('#intro').hidden = this.seenIntro;
    if (this.paused) this.q('#intro button').focus();
    this.resize(); this.refresh(); if (!this.paused) this.greet();
  }
  /** Kertoo heti, jos hyllyssä on jotain poikkeavaa. */
  private greet() {
    if (this.opt.rival) this.say(`Kilpailija on vallannut hyllyrivin! ${byInput('Klikkaa', 'Napauta')} tai vedä Kolat pois.`, true);
    else if (this.late) this.say(`${PRODUCTS[this.late.product].id} puuttuu rullakosta. Kuorma tulee klo ${this.late.at}.`, true);
  }
  /** Vielä saapumaton kuorma. */
  private get late() { const l = this.opt.late; return l && this.minutes < l.left ? l : null; }
  private crate() {
    const l = this.opt.late; if (!l) return;
    const b = this.q(`#crates [data-i="${l.product}"]`), off = !!this.late, id = PRODUCTS[l.product].id;
    b.classList.toggle('off', off); b.lastChild!.textContent = off ? `${id} klo ${l.at}` : id;
  }
  private dismissIntro() { this.seenIntro = true; this.paused = false; this.q('#intro').hidden = true; (document.activeElement as HTMLElement)?.blur(); this.greet(); }
  stop() { this.active = false; this.dropCustomer(); this.el.hidden = true; }
  finish() { if (!this.active || this.paused) return; 
    // Kesken jäänyt kysymys jättää asiakkaan ihmettelemään
    if (this.asking?.open) this.asked = false;
    const r: ShelfResult = { quality: this.quality, minutes: this.minutes, rivals: this.opt.rival ? this.count('rival') : null, asked: this.asked, saved: this.slots.map((s) => ({ want: s.want, kind: s.kind })),
      missing: this.slots.filter((s) => s.want === this.opt.gone && s.kind === 'empty').length };
    this.stop(); this.onDone(r); }

  get quality() { return this.slots.filter((s) => s.kind === 'ok' || s.kind === 'fresh').length / this.slots.length; }
  count(k: Kind) { return this.slots.filter((s) => s.kind === k).length; }

  private build(store: Store) {
    const W = this.cols, r = this.root;
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = o.castShadow = true; r.add(o); return o; };
    const white = mat('white', () => std({ color: 0xe9ebea, roughness: 0.6 })), back = mat('back', () => std({ color: 0x8c9296, roughness: 0.9 }));
    box(60, 0.1, 30, mat('floor', () => std({ color: 0xb9b2a4, roughness: 0.5 })), 0, -0.05, 10);
    box(W + 0.3, TOP - 0.7, 0.1, back, 0, (TOP - 0.7) / 2, -0.95);
    for (const s of [-1, 1]) box(0.14, TOP - 0.6, 1.6, white, s * (W / 2 + 0.12), (TOP - 0.6) / 2, -0.15);
    box(W + 0.4, 0.75, 0.2, std({ color: CHAIN[store.chain].bg }), 0, TOP - 0.36, 0.45);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, 0.75), new THREE.MeshBasicMaterial({ map: canvasTex(2048, 128, (c) => {
      const { bg, fg } = CHAIN[store.chain]; c.fillStyle = bg; c.fillRect(0, 0, 2048, 128); c.fillStyle = fg; c.font = '900 84px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.setTransform(2048 / ((W + 0.4) * 128 / 0.75), 0, 0, 1, 1024, 0); c.fillText('Juomat', 0, 70);
    }) }));
    sign.position.set(0, TOP - 0.36, 0.56); r.add(sign);
    // Naapurihyllyt taustalle
    const colors = [0xc9574a, 0x4f86b5, 0xe0b04a, 0x6ea06a, 0xd9d4c8, 0x9a6fa8].map((c) => mat('n' + c, () => std({ color: c, roughness: 0.8 })));
    const nb = new THREE.BoxGeometry(0.55, 0.9, 0.5);
    for (const s of [-1, 1]) {
      const x0 = s * (W / 2 + 4.4);
      box(8, TOP - 1, 0.1, back, x0, (TOP - 1) / 2, -0.95);
      for (let y = 0; y < 4; y++) {
        box(8, 0.1, 1.3, white, x0, 0.2 + y * 1.4, -0.3);
        for (let i = 0; i < 12; i++) if (Math.random() < 0.9) { const m = new THREE.Mesh(nb, colors[(i >> 1) * 5 % 6 ^ (y & 1)]); m.position.set(x0 - 3.7 + i * 0.67, 0.71 + y * 1.4, -0.25); m.receiveShadow = true; r.add(m); }
      }
    }
    this.slots = [];
    for (let row = 0; row < 3; row++) {
      const y = ROW_Y[row];
      box(W + 0.1, 0.09, 1.5, white, 0, y - 0.045, -0.2);
      const old = this.opt.saved?.slice(row * W, (row + 1) * W).map((s) => s.want);
      const order = old ? [...new Set(old)] : shuffle([0, 1, 2].map((i) => i + row * 3)), size = [0, 1, 2].map((i) => Math.floor(W / 3) + (i < W % 3 ? 1 : 0));
      let col = 0;
      order.forEach((want, k) => {
        const n = size[k], p = PRODUCTS[want], cx = -W / 2 + col + n / 2;
        const t = new THREE.Mesh(new THREE.PlaneGeometry(n - 0.08, 0.31), new THREE.MeshBasicMaterial({ map: canvasTex(n * 200, 62, (c) => {
          c.fillStyle = '#fff'; c.fillRect(0, 0, n * 200, 62); c.fillStyle = p.bg; c.fillRect(0, 0, 26, 62); c.fillStyle = '#111'; c.textBaseline = 'middle';
          c.font = '800 42px "Overpass Variable", sans-serif'; c.fillText(p.id, 40, 34); c.textAlign = 'right'; c.fillText(p.price, n * 200 - 12, 34);
        }) }));
        t.position.set(cx, y - 0.16, 0.57); r.add(t);
        for (let i = 0; i < n; i++, col++) this.slots.push({ row, col, want, kind: 'ok', x: -W / 2 + col + 0.5, y, item: null });
      });
    }
  }

  private fill(s: Slot, slide = false) {
    s.item?.removeFromParent(); s.item = null;
    if (s.kind === 'empty') return;
    const g = new THREE.Group();
    let shown = s.want;
    if (s.kind === 'rival') {
      g.add(junkMesh('kola')); const b = junkMesh('kola'); b.position.z = -0.72; g.add(b);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.31), mat('kolalappu', () => new THREE.MeshBasicMaterial({ map: canvasTex(188, 62, (c) => { c.fillStyle = '#d3122a'; c.fillRect(0, 0, 188, 62); c.fillStyle = '#ffe600'; c.font = '900 40px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KOLA!', 94, 34); }) })));
      f.position.set(0, -0.16, 0.54); g.add(f);
    } else if (s.kind === 'wrong') {
      const other = rnd(2) ? -1 : (Math.floor(s.want / 3) * 3 + ((s.want % 3) + 1 + rnd(2)) % 3);
      g.add(other < 0 ? junkMesh(JUNK[rnd(3)]) : productMesh(other)); shown = other;
    } else g.add(productMesh(s.want));
    if (s.kind === 'turned') g.rotation.y = Math.PI + (Math.random() - 0.5) * 0.7;
    if (s.kind === 'expired' || s.kind === 'fresh') {
      const t = dateTag(s.kind === 'expired' ? EXPIRED[rnd(EXPIRED.length)] : FRESH[rnd(FRESH.length)]);
      const k = SMALL() ? 1.4 : 1; t.scale.setScalar(k); t.position.set(0, 0.2 * k, 0.42); g.add(t);
    }
    if (s.kind !== 'wrong' && s.kind !== 'rival') { const b = productMesh(shown); b.position.z = -0.72; if (s.kind !== 'turned') g.add(b); }
    g.position.set(s.x, s.y, 0.05); s.item = g; this.root.add(g);
    if (slide) this.anims.push({ o: g, t: 0, dur: 0.16, f: (k) => { g.position.z = 0.05 + (1 - k) * 1.6; g.position.y = s.y + (1 - k) * 0.3; } });
  }

  private pick(e: PointerEvent) {
    const b = this.view.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera);
    const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.35), new THREE.Vector3());
    return p ? this.slots.findIndex((s) => Math.abs(p.x - s.x) < 0.5 && p.y > s.y - 0.32 && p.y < s.y + ROW_H[s.row] - 0.34) : -1;
  }

  select(i: number) {
    if (!PRODUCTS[i]) return;
    this.hand = i;
    this.el.querySelectorAll('#crates button').forEach((b, k) => b.classList.toggle('on', k === i));
  }

  key(code: string) {
    if (!this.active) return;
    if (this.paused) { if (code === 'KeyE') this.dismissIntro(); return; }
    if (this.asking?.open && /^Key[ABC]$/.test(code)) this.answer(code.charCodeAt(3) - 65);
    else if (/^Digit[1-9]$/.test(code)) this.select(Number(code[5]) - 1);
    else if (code === 'KeyE') this.finish();
    else if (code === 'Space') { if (this.cursor >= 0) this.act(this.cursor); }
    else if (code.startsWith('Arrow')) {
      const n = this.slots.length, c = this.cursor < 0 ? 0 : this.cursor + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -this.cols, ArrowDown: this.cols }[code] ?? 0);
      if (c >= 0 && c < n) this.cursor = c;
    }
  }

  act(i: number) {
    const s = this.slots[i];
    if (!s) return;
    const it = s.item, was = s.kind;
    if (s.kind === 'empty') {
      if (this.late?.product === s.want) this.say(`${PRODUCTS[s.want].id} tulee vasta klo ${this.late.at}. Täytä muut paikat ensin.`);
      else if (s.want === this.hand) { s.kind = 'ok'; this.fill(s, true); this.onSound(PRODUCTS[s.want].kind); }
      else this.fail(`Tähän kuuluu ${PRODUCTS[s.want].id}, kädessä on ${PRODUCTS[this.hand].id}.`);
    } else if (s.kind === 'turned' && it) {
      this.onSound('turn'); s.kind = 'ok'; const r0 = it.rotation.y;
      const b = productMesh(s.want); b.position.z = -0.72;
      this.anims.push({ o: it, t: 0, dur: 0.22, f: (k) => { it.rotation.y = r0 * (1 - k); }, end: () => it.add(b) });
    } else if (s.kind !== 'ok' && it) {
      if (s.kind === 'fresh') this.fail('Tuo olisi vielä kelvannut. Hyvää tavaraa hukkaan.'); else this.onSound('remove');
      s.kind = 'empty'; s.item = null; const d = s.x < 0 ? -1 : 1;
      this.anims.push({ o: it, t: 0, dur: 0.35, f: (k) => { it.position.set(s.x + d * k * 2.5, s.y + Math.sin(k * 2.6) * 0.9 - k * k * 3, 0.05 + k * 4); it.rotation.z = -d * k * 2.5; }, end: () => it.removeFromParent() });
    } else if (it) this.anims.push({ o: it, t: 0, dur: 0.25, f: (k) => { it.rotation.z = Math.sin(k * 12) * 0.06 * (1 - k); } });
    this.refresh();
    if (this.quality === 1 && s.kind !== 'empty' && s.kind !== was) this.onSound('done');
    if (this.quality === 1) this.say(`Hylly on täydessä kunnossa! ${byInput('Paina E', 'Napauta Valmis')}, niin matka jatkuu.`);
  }

  // --- asiakas ---
  private dropCustomer() { if (this.asking?.rig) this.asking.rig.dispose(); this.asking = null; this.q('#ask').hidden = true; }
  private customer(dt: number) {
    const a = this.asking; if (!a || this.paused) return;
    a.t += dt; if (a.t < 0) return;
    const stand = this.cols / 2 + 1.15;
    if (!a.rig) { a.rig = new Rig(customerLook(), -1); a.rig.root.scale.multiplyScalar(2.9); this.scene.add(a.rig.root); a.t = 0; }
    const walk = a.gone ? Math.max(0, a.t - a.gone) * 3.4 : Math.max(0, 5 - a.t * 3.4), moving = a.gone > 0 || walk > 0;
    a.rig.root.position.set(stand + walk, 0, 1.6); a.rig.root.rotation.y = a.gone ? Math.PI : moving ? 0 : 0.7; a.rig.apply(customerPose(a.t, moving));
    if (!moving && !a.open && !a.q) {
      const shelf = PRODUCTS.map((p, i) => ({ id: p.id, price: p.price, row: Math.floor(i / 3) }));
      a.q = question(shelf, TODAY, EXPIRED[rnd(EXPIRED.length)], FRESH[rnd(FRESH.length)]); a.order = shuffle([a.q.right, ...a.q.wrong]); a.open = true; this.onSound('ask');
      this.q('#ask h2').textContent = `”${a.q.q}”`; this.q('#ask div').innerHTML = a.order.map((o, i) => `<button data-a="${i}"><kbd>${'ABC'[i]}</kbd>${o}</button>`).join(''); this.q('#ask').hidden = false;
    }
    if (a.open && a.t > 22) this.reply(false, 'Asiakas kyllästyi odottamaan.');
    if (a.gone && a.t - a.gone > 3) this.dropCustomer();
  }
  private answer(i: number) { const a = this.asking; if (!a?.open || !a.order[i]) return; const ok = a.order[i] === a.q.right; this.reply(ok, ok ? a.q.good : a.q.bad); }
  private reply(ok: boolean, text: string) {
    const a = this.asking!; a.open = false; a.gone = a.t; this.asked = ok; this.q('#ask').hidden = true;
    if (ok) { this.onSound('done'); this.say(`${text} Kauppias kuuli ja hymyilee.`); }
    else { this.onSound('error'); this.minutes += 3; this.onPenalty(3); this.say(`${text} −3 min`, true); }
  }
  private fail(t: string) { this.onSound('error'); this.minutes += 1; this.onPenalty(1); this.say(t + ' −1 min', true); }
  private say(t: string, bad = false) {
    const m = this.q('#shopmsg'); m.textContent = t; m.className = bad ? 'on bad' : 'on';
    clearTimeout(this.msgT); this.msgT = window.setTimeout(() => { m.className = ''; }, 2600);
  }

  private refresh() {
    const q = Math.round(this.quality * 100);
    this.q('#cond b').textContent = `${q} %`; this.q('#cond s').style.width = `${q}%`;
    this.q('ul').innerHTML = ([['Tyhjiä', 'empty'], ['Väärin päin', 'turned'], ['Vääriä', 'wrong'], ['Vanhentuneita', 'expired'], ...(this.opt.rival ? [['Kilpailijan', 'rival'] as const] : [])] as const)
      .map(([t, k]) => { const n = this.count(k); return `<li class="${n ? '' : 'done'}"><b>${n || '✓'}</b>${t}</li>`; }).join('');
    this.q('#crates .done').classList.toggle('ready', q === 100);
  }

  resize() {
    const small = SMALL(), H = small ? TOP - 0.72 : TOP, w = innerWidth, h = innerHeight, top = this.q('#shopbar').offsetHeight + (small ? 14 : 34), bottom = h - this.q('#crates').getBoundingClientRect().top + (small ? 4 : 10);
    const avail = Math.max(120, h - top - bottom), t = Math.tan((this.camera.fov * Math.PI) / 360);
    const visH = Math.max((H + 0.15) * (h / avail), ((this.cols + 0.7) * h) / w);
    const dist = visH / 2 / t;
    this.q('#shopmsg').style.bottom = this.q('#ask').style.bottom = `${bottom + 14}px`;
    this.camera.aspect = w / h;
    // Siirto riittää juuri kysymyspaneelin vasemmalle puolelle, mutta hylly ei mene reunan yli
    const u = h / visH, half = (this.cols / 2 + 0.25) * u, m = this.q('#shopbar').offsetLeft, panel = w - m - (small ? 232 : isTouch() ? 250 : 310) - 8;
    this.asideMax = Math.max(0, Math.min(w / 2 + half - panel, w / 2 - half - m / 2)) / u;
    this.camera.position.set(this.aside * this.asideMax, H / 2 + (((top + avail / 2) / h) - 0.5) * visH, dist + 0.4);
    this.camera.rotation.set(0, 0, 0); this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    this.customer(dt);
    const open = this.asking?.open ? 1 : 0;
    if (this.aside !== open) { this.aside += (open - this.aside) * (1 - Math.exp(-dt * 9)); if (Math.abs(open - this.aside) < 0.004) this.aside = open; this.camera.position.x = this.aside * this.asideMax; }
    if (this.opt.late && !this.late) { this.say(`Kuorma saapui! ${PRODUCTS[this.opt.late.product].id} on nyt rullakossa.`); this.onSound('truck'); const l = this.opt.late; this.opt.late = { ...l, left: -1 }; this.crate(); this.opt = { ...this.opt, late: undefined }; }
    for (const a of this.anims) { a.t += dt; const k = Math.min(1, a.t / a.dur); a.f(k); if (k >= 1) a.end?.(); }
    this.anims = this.anims.filter((a) => a.t < a.dur);
    const s = this.slots[this.cursor];
    this.hover.visible = !!s && !this.paused;
    if (s) {
      const h = ROW_H[s.row] - 0.4; this.hover.scale.set(0.96, h, 1); this.hover.position.set(s.x, s.y + h / 2, -0.6);
      (this.hover.material as THREE.MeshBasicMaterial).color.set(s.kind === 'empty' ? (s.want === this.hand ? 0x6be08f : 0xff7a6b) : 0xffe600);
    }
    this.view.style.cursor = s && !this.paused ? 'pointer' : '';
  }
}

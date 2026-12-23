import '@fontsource-variable/overpass';
import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CityMap, type Charger } from './map';
import { buildCity } from './city';
import { BATTERY_KWH, Car, carModel, type Input } from './car';
import { Sound } from './audio';
import { DaySurprises, time, type Surprise } from './surprises';
import { Traffic, type Vehicle } from './traffic';
import { Fight, type FightResult } from './fight';
import { ShelfGame } from './shelf';
import { drawMapImage, Hud, type Task, type View } from './hud';
import { byInput, isTouch, LIGHT, Touch } from './touch';

/** Peliminuuttia per oikea sekunti: 8 h työpäivä on 32 min pelkkää ajoa, kauppakäynnit kuluvat nopeammin. */
const RATE = 1 / 4;
const START = 8 * 60, END = 16 * 60, CHARGE_SPEEDUP = 8;
/** Peliminuuttia sekunnissa hyllyttäessä. */
const SHELF_RATE = 0.75;
/** Hyllyn kunto aamulla ja kuluminen tunnissa: isoissa kaupoissa menekki on kovempi. */
const wear = (t: Task, clock: number) => { const big = /prisma|citymarket/i.test(t.store.name); return Math.max(0.2, (big ? 0.6 : 0.66) - ((clock - START) / 60) * (big ? 0.045 : 0.03)); };

const hudRoot = document.getElementById('ui')!;
hudRoot.innerHTML = '<div id="screen"><div class="card"><h1>Hyllyt kuntoon, Pori!</h1><p>Rakennetaan kaupunkia…</p></div></div>';
start().catch((e) => { console.error(e); hudRoot.innerHTML = `<div id="screen"><div class="card"><h1>Peli ei käynnistynyt</h1><p>${String(e.message ?? e)}</p></div></div>`; });

async function start() {
  await document.fonts.load('800 40px "Overpass Variable"').catch(() => {});
  const map = await CityMap.load(`${import.meta.env.BASE_URL}pori.json`);

  // --- näkymä ---
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance' });
  /** Kosketuslaitteella tarkkuus laskee portaittain, jos ruutuja tulee liian harvoin. Hylly on kevyt, joten se piirretään tarkasti. */
  let sharp = Math.min(devicePixelRatio, LIGHT ? 1.5 : 1.75), slow = 0, frames = 0;
  const detail = (shop = false) => renderer.setPixelRatio(LIGHT && shop ? Math.min(devicePixelRatio, 2) : sharp);
  detail();
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const haze = new THREE.Color(0xc3d6e2);
  scene.fog = new THREE.Fog(haze, 350, 1500);
  scene.background = canvasSky();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600);
  const hemi = new THREE.HemisphereLight(0xdcecff, 0x7d8560, 2.0);
  const sun = new THREE.DirectionalLight(0xfff1d8, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(LIGHT ? 1024 : 2048, LIGHT ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 420 });
  scene.add(hemi, sun, sun.target);
  const city = buildCity(map);
  scene.add(city.group);
  const pm = new THREE.PMREMGenerator(renderer);
  const model = carModel(pm.fromScene(new RoomEnvironment(), 0.04).texture);
  scene.add(model.group);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (shelf?.active) shelf.resize(); brawl?.resize(); };
  let shelf: ShelfGame | null = null, brawl: Fight | null = null;
  addEventListener('resize', resize); resize();

  // Reittiviiva ja maalimerkki
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x2f8bff, transparent: true, opacity: 0.75, depthTest: true, depthWrite: false });
  const line = new THREE.Mesh(new THREE.BufferGeometry(), lineMat); line.frustumCulled = false; scene.add(line);
  const beacon = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 6.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, depthWrite: false })); ring.position.y = 0.06;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 90, 16, 1, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  beacon.add(ring, beam); scene.add(beacon);

  // --- pelin tila ---
  const hud = new Hud(map, drawMapImage(map));
  const car = new Car(map);
  const shop = (shelf = new ShelfGame(renderer.domElement, hudRoot));
  const fight = (brawl = new Fight(map, hudRoot)); scene.add(fight.group, fight.fill);
  hudRoot.append(document.getElementById('screen')!); // aloitus- ja raporttiruutu päällimmäiseksi
  const sound = new Sound();
  shop.onSound = (k) => sound.fx(k);
  hud.onSound = () => hud.sound(sound.toggle()); hud.sound(sound.level);
  const traffic = new Traffic(map); scene.add(traffic.group);
  /** Kolarin jälkeen hetken rauhaa, ettei samasta autosta synny uutta haastetta. */
  let crashT = 0, crash: { v: Vehicle; t: number } | null = null, fights = 0, wins = 0;
  fight.onSound = (k, a) => sound.fx(k, a);
  const panOf = (x: number, z: number) => { const dx = x - car.x, dz = z - car.z, d = Math.hypot(dx, dz) || 1; return ((dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)) / d) * Math.min(1, d / 6); };
  traffic.onHonk = (v) => sound.horn(Math.hypot(v.x - car.x, v.z - car.z), panOf(v.x, v.z), v.kind === 3);
  traffic.onCrash = ({ severity, v }) => {
    sound.fx('crash', Math.min(1, severity / 14)); shake = Math.min(1, severity / 15); car.bumps++;
    if (crashT > 0 || crash || mode !== 'drive') return;
    crash = { v, t: 0.8 };
  };
  function startFight(v: Vehicle) {
    const [rx, rz] = [car.fz, -car.fx], a = Math.SQRT1_2;
    const dirs: [number, number][] = ([[1, 0], [-1, 0], [a, a], [a, -a], [-a, a], [-a, -a], [0, 1], [0, -1]] as const).map(([s, f]) => [rx * s + car.fx * f, rz * s + car.fz * f]);
    rammed = v; hud.call(null); mode = 'fight'; car.vx = car.vz = 0; car.slip = 0; big = false; hud.bigmap(null); hud.fight(true); fights++;
    const s = fight.challenge(v.kind, { x: (car.x + v.x) / 2, z: (car.z + v.z) / 2 }, dirs, [...Traffic.spine(v), ...[-1.8, 0, 1.8].map((k) => ({ x: car.x + car.fx * k, z: car.z + car.fz * k }))]);
    traffic.clear(s.x - s.dx * 4, s.z - s.dz * 4, 12, v);
  }
  let rammed: Vehicle | null = null;
  fight.onDone = (r: FightResult) => {
    if (day.busy && rammed === day.busy.car && r.won) day.freeCharger('Kuski väistyi ottelun jälkeen');
    const min = r.declined ? 10 : r.friend ? 0 : r.won ? 5 : 20;
    mode = 'drive'; hud.fight(false); clock += min; crashT = 25; snap = true; traffic.clear(car.x, car.z, 32); if (r.won) wins++;
    hud.toast(r.declined ? 'Vahinkoilmoitus täytetty, 10 min meni.' : r.friend ? 'Jaffa sovitti riidan. Aikaa ei kulunut.' : r.won ? 'Voitto! Kättely ja yhteystiedot, 5 min meni.' : 'Tuli turpaan. Toipuminen vei 20 min.', 4500);
  };
  shop.onPenalty = (m) => { clock += m; };
  shop.onDone = (res) => {
    const { quality, minutes } = res, t = tasks[target]; day.leave(t, res, clock); t.done = true; t.cond = quality; t.saved = res.saved; mode = 'drive'; hud.shop(false); detail(); renderer.domElement.style.cursor = '';
    const nx = tasks.findIndex((t) => !t.done);
    if (nx < 0) {
      const back = tasks.findIndex((t) => t.again);
      if (back < 0) return report();
      hud.toast(`Kaikki kaupat kierretty. Kuorma tulee vielä kauppaan ${tasks[back].store.name} klo ${time(day.load!.until)}.`, 6000); setTarget(back); snap = true; return;
    }
    const mood = quality === 1 ? 'Kauppias kiittää!' : quality > 0.8 ? 'Kauppias nyökkää.' : 'Kauppias kohottaa kulmiaan.';
    hud.toast(`Hylly ${Math.round(quality * 100)} %, aikaa meni ${Math.round(minutes)} min. ${mood}`, 4500); setTarget(nx); snap = true;
  };
  const find = (name: string, chain: string, addr: string) => {
    const s = map.stores.find((s) => s.chain === chain && s.addr.startsWith(addr));
    if (!s) throw new Error(`Kauppa puuttuu kartalta: ${name}`);
    return { ...s, name };
  };
  const route = [
    find('S-market Itätulli', 's', 'Isolinnankatu'), find('K-Citymarket Puuvilla', 'k', 'Siltapuistokatu 14'), find('Lidl Herralahti', 'lidl', 'Paanakedonkatu'),
    find('Prisma Mikkola', 'prisma', 'Itäkeskuksenkaari'), find('Prisma Länsi-Pori', 'prisma', 'Eteläväylä'),
  ];
  let tasks: Task[] = [], target = 0, toCharger: Charger | null = null;
  let clock = START, mode: 'title' | 'drive' | 'visit' | 'charge' | 'wait' | 'fight' | 'report' = 'title';
  let day = new DaySurprises([]), force: Surprise[] | undefined;
  /** Odottaminen: varattu laturi tai myöhästynyt kuorma. */
  let wait: { title: string; text: string; from: number; until: number; then: () => void } | null = null;
  let charger: Charger | null = null, charged = 0, big = false, cam = 0, warned = 1;
  const startPos = { x: 219, z: -1293 }; // Porin kauppatori

  const goal = () => (toCharger ? { x: toCharger.sx, z: toCharger.sz, name: `⚡ ${toCharger.name}, ${toCharger.kw} kW` } : { x: tasks[target].store.sx, z: tasks[target].store.sz, name: tasks[target].store.name });
  const setTarget = (i: number) => { if (!tasks[i] || (tasks[i].done && !tasks[i].again)) return; target = i; toCharger = null; hud.list(false); applyGoal(); };
  const applyGoal = () => { const g = goal(); map.setGoal(g.x, g.z); beacon.position.set(g.x, 0, g.z); routeT = 0; };
  /** Pikalaturit ensin, lähin edellä. */
  const chargers = () => { const key = (c: Charger) => (c.kw >= 50 ? 0 : 1e6) + Math.hypot(c.sx - car.x, c.sz - car.z); return [...map.chargers].sort((a, b) => key(a) - key(b)); };
  hud.onPick = setTarget;

  function newDay() {
    tasks = route.map((store) => ({ store, done: false, cond: 0.6 }));
    target = 0; toCharger = null; clock = START; warned = 1; charged = 0;
    car.kwh = BATTERY_KWH * 0.38; car.km = 0; car.bumps = 0; crash = null; crashT = 0; day = new DaySurprises(force); wait = null; rammed = null; hud.call(null); fights = wins = 0;
    car.place(startPos.x, startPos.z); snap = true; traffic.reset(); sound.start();
    applyGoal(); mode = 'drive'; hud.screen(null); hud.show(true);
    hud.toast('Akussa on 38 %. Kaikkiin kauppoihin ei ehkä pääse ilman latausta.', 5000);
  }
  function report() {
    mode = 'report'; sound.fx('fanfare'); shop.stop(); fight.abort(); hud.fight(false); hud.shop(false); hud.show(false); detail();
    const done = tasks.filter((t) => t.done).length, over = Math.max(0, Math.round(clock - END));
    if (day.busy) day.freeCharger('Ajoit muualle');
    const mood = tasks.reduce((a, t) => a + (t.mood ?? 0), 0);
    const shelfAvg = tasks.reduce((a, t) => a + (t.done ? t.cond : 0), 0) / tasks.length;
    const stars = Math.max(1, Math.min(5, Math.floor(shelfAvg * 5 + 0.25 + mood) - (over > 30 ? 1 : 0) - (car.bumps > 5 ? 1 : 0)));
    hud.screen(`<div class="card report"><h1>${done === tasks.length ? 'Pori on virkistetty!' : 'Päivä loppui kesken'}</h1><p>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</p><dl>
      <dt>Kaupat hoidettu</dt><dd>${done} / ${tasks.length}</dd><dt>Hyllyjen kunto</dt><dd>${Math.round(shelfAvg * 100)} %</dd><dt>Kello</dt><dd>${time(clock)}</dd><dt>Ylityö</dt><dd>${over} min</dd>
      <dt>Ajettu</dt><dd>${car.km.toFixed(1).replace('.', ',')} km</dd><dt>Ladattu</dt><dd>${Math.round(charged)} kWh</dd><dt>Kolhut</dt><dd>${car.bumps}</dd>${fights ? `<dt>Tappelut voitettu</dt><dd>${wins} / ${fights}</dd>` : ''}${day.log.map((l) => `<dt>${l.title}</dt><dd>${l.result}</dd>`).join('')}</dl><button>Uusi työpäivä</button></div>`);
    bindStart();
  }
  const bindStart = () => { const b = document.querySelector<HTMLButtonElement>('#screen button')!; b.onclick = () => { b.blur(); if (isTouch()) fullscreen(); newDay(); }; b.focus(); };

  hud.screen(`<div class="card"><h1>Hyllyt kuntoon, Pori!</h1>
    <p>Olet Hartwallin myynninedistäjä. Viisi kauppaa odottaa, kello käy ja akku on vajaa. Ehditkö kiertää kaikki ennen neljää?</p>
    <dl class="tp"><dt><b>Vasen peukalo</b></dt><dd>Ohjaa: vedä sivulle</dd><dt><b>Oikea peukalo</b></dt><dd>Kaasu ja jarru. Jarru myös peruuttaa.</dd><dt><b>Keltainen nappi</b></dt><dd>Hoida kauppa tai lataa</dd><dt><b>Kartta</b></dt><dd>Suurenna napauttamalla</dd></dl>
    <dl class="kb"><dt><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dt><dd>Aja (myös nuolinäppäimet)</dd><dt><kbd>Väli</kbd></dt><dd>Käsijarru</dd><dt><kbd>E</kbd></dt><dd>Hoida kauppa tai lataa</dd>
    <dt><kbd>1</kbd>–<kbd>5</kbd>, <kbd>L</kbd></dt><dd>Navigoi kauppaan tai pikalaturille (L uudelleen: seuraava)</dd><dt><kbd>M</kbd>, <kbd>C</kbd>, <kbd>R</kbd>, <kbd>N</kbd></dt><dd>Kartta, kamera, palauta tielle, äänet</dd></dl><button>Aloita työpäivä</button><p class="fine">Epävirallinen huumoripeli. Ei Hartwallin, Volkswagenin eikä kauppaketjujen tuote.</p></div>`);
  bindStart();

  // --- ohjaus ---
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (mode === 'fight' && fight.phase === 'challenge') { if (e.repeat) e.preventDefault(); if (e.code !== 'KeyN') return; }
    if (/^(Arrow|Space|Tab)/.test(e.code) && mode !== 'title' && mode !== 'report') e.preventDefault();
    if (e.repeat) return;
    press(e.code);
  });
  const press = (code: string) => {
    keys.add(code);
    if (mode === 'title' || mode === 'report') return;
    if (code === 'KeyN') { hud.onSound(); return; }
    if (mode === 'visit') { shop.key(code); return; }
    if (mode === 'fight') { fight.key(code, true); return; }
    if (/^Digit[1-5]$/.test(code)) setTarget(Number(code[5]) - 1);
    if (code === 'KeyL') { const l = chargers(); toCharger = l[toCharger ? (l.indexOf(toCharger) + 1) % l.length : 0]; applyGoal(); }
    if (code === 'KeyC') cam = (cam + 1) % 3;
    if (code === 'KeyM') { big = !big; if (!big) hud.bigmap(null); }
    if (code === 'KeyR' && mode === 'drive') { car.rescue(); clock += 2; snap = true; hud.toast('Takaisin tielle, 2 min meni.'); }
    if (code === 'KeyE') action();
    if (code === 'Enter' && mode === 'drive' && allDone()) report();
  };
  const release = (code: string) => { keys.delete(code); fight.key(code, false); };
  addEventListener('keyup', (e) => release(e.code));
  const touch = new Touch(hudRoot, press, release, () => resize());
  touch.onList = () => hud.list(); hud.onKey = (c) => { press(c); release(c); };
  addEventListener('blur', () => { touch.clear(); keys.clear(); fight.release(); });
  /** Android-puhelimessa koko näyttö ja vaakalukitus; Applen laitteissa sama saadaan Koti-valikon kautta. */
  const fullscreen = () => { if (!/iPhone|iPad|Macintosh/.test(navigator.userAgent) && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {}); };
  const held = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);

  /** Kaupat on kierretty, mutta kuormaa voi vielä palata täyttämään. */
  const allDone = () => tasks.every((t) => t.done);
  const storeHere = () => tasks.findIndex((t) => (!t.done || t.again) && Math.hypot(t.store.sx - car.x, t.store.sz - car.z) < 14);
  const chargerHere = () => map.chargers.find((c) => Math.hypot(c.sx - car.x, c.sz - car.z) < 14);
  function enter(i: number) {
    const t = tasks[i], cond = day.condition(t, wear(t, clock)), saved = t.again ? t.saved : undefined;
    target = i; toCharger = null; mode = 'visit'; detail(true); big = false; hud.list(false); hud.bigmap(null); hud.call(null); hud.shop(true);
    shop.start(t.store, cond, { ...day.enter(t, clock), saved });
  }
  function charge(c: Charger) { charger = c; mode = 'charge'; sound.fx('plug'); }
  function action() {
    if (mode === 'wait') { mode = 'drive'; wait = null; return; }
    if (mode === 'charge') { mode = 'drive'; hud.toast(`Lataus lopetettu, akussa ${Math.round(car.soc * 100)} %.`); if (toCharger === charger) { toCharger = null; applyGoal(); } return; }
    if (mode !== 'drive' || Math.abs(car.speed) > 1) return;
    const i = storeHere();
    if (i >= 0) {
      if (tasks[i].again && day.load && clock < day.load.until) { mode = 'wait'; wait = { title: 'Odotat kuormaa', text: `Auto tulee klo ${time(day.load.until)}.`, from: clock, until: day.load.until, then: () => { sound.fx('truck'); enter(i); } }; return; }
      enter(i); return;
    }
    const c = chargerHere();
    if (c && day.busy?.charger === c) { mode = 'wait'; hud.call(null); wait = { title: 'Jonotat laturille', text: `Vapautuu klo ${time(day.busy.until)}.`, from: clock, until: day.busy.until, then: () => { day.freeCharger('Odotit vuoroasi'); charge(c); } }; return; }
    if (c) charge(c);
  }

  // --- silmukka ---
  let last = performance.now(), snap = true, routeT = 0, cur: { p: number[]; len: number } | null = null, shake = 0;
  let street = '', limit = 0;
  const camPos = new THREE.Vector3(), look = new THREE.Vector3();

  const stopTip = () => byInput(' Lopeta painamalla E.', '');
  function tick(dt: number) {
    const inp: Input = { throttle: 0, brake: 0, steer: 0, hand: false };
    if (mode === 'drive') {
      inp.throttle = held('KeyW', 'ArrowUp'); inp.brake = held('KeyS', 'ArrowDown'); inp.hand = !!held('Space');
      inp.steer = held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight') - touch.steer;
    } else inp.hand = true;
    if (mode === 'title' || mode === 'report') return;
    if (mode === 'fight') { fight.update(dt); return; } // kello ja liikenne seisovat ottelun ajan
    if (crash) { inp.throttle = inp.brake = inp.steer = 0; inp.hand = true; }
    const n = Math.ceil(dt / 0.008);
    for (let i = 0; i < n; i++) car.step(dt / n, inp);
    if (car.impact) { shake = car.impact; sound.fx('thud', 0.4 + car.impact * 0.6); car.impact = 0; hud.toast('Kolhu! Toivottavasti kukaan asiakas ei nähnyt.'); }

    crashT -= dt;
    if (mode !== 'visit') traffic.update(dt, car, clock);
    if (crash && (crash.t -= dt) <= 0) { const v = crash.v; crash = null; if (!v.dead && mode === 'drive') { startFight(v); return; } }
    if (mode === 'visit') {
      if (!shop.paused) { shop.minutes += SHELF_RATE * dt; clock += SHELF_RATE * dt; }
    } else if (mode === 'charge' && charger) {
      // ID.4 lataa vaihtovirralla enintään 11 kW ja tasavirralla noin 135 kW; yli 80 % hidastuu.
      const min = RATE * CHARGE_SPEEDUP * dt, kw = (charger.kw <= 22 ? 11 : Math.min(135, charger.kw)) * (car.soc > 0.8 && charger.kw > 22 ? 0.35 : 1);
      const add = Math.min(BATTERY_KWH - car.kwh, (kw * min) / 60); car.kwh += add; charged += add; clock += min;
      hud.work({ title: `⚡ ${charger.name}`, text: `${Math.round(kw)} kW, akussa ${Math.round(car.soc * 100)} %.${stopTip()}`, f: car.soc });
      if (car.soc > 0.999) action();
    } else if (mode === 'wait' && wait) {
      clock = Math.min(wait.until, clock + RATE * CHARGE_SPEEDUP * dt);
      hud.work({ title: wait.title, text: wait.text + stopTip(), f: (clock - wait.from) / Math.max(1, wait.until - wait.from) });
      if (clock >= wait.until) { const w = wait; wait = null; mode = 'drive'; w.then(); }
    } else clock += RATE * dt;
    if (mode !== 'charge' && mode !== 'wait') hud.work(null);
    if (mode === 'drive') surprise();
    if (clock >= 18 * 60) return report();

    if (car.surface === 'water') { sound.fx('splash'); car.rescue(); clock += 10; snap = true; hud.toast('Vesi on tuotteissa, ei moottoritilassa. Nosto vei 10 min.'); }
    const [x0, z0, x1, z1] = map.box;
    if (car.x < x0 || car.x > x1 || car.z < z0 || car.z > z1) { car.rescue(true); snap = true; hud.toast('Tuo on jo toisen edustajan aluetta.'); }
    if (car.kwh <= 0) {
      const c = chargers()[0]; car.place(c.sx, c.sz); car.kwh = 8; warned = 0.1; clock += 60; snap = true;
      hud.toast('Akku loppui. Hinausauto vei laturille, 60 min meni.', 5000);
    }
    for (const lim of [0.2, 0.1]) if (car.soc < lim && warned > lim) { warned = lim; sound.fx('low'); hud.toast(`Akkua ${Math.round(lim * 100)} %. ${byInput('Paina L', 'Napauta Laturi')}, niin navigoin pikalaturille.`, 4500); }
    if (car.soc > 0.25) warned = 1;
  }

  function surprise() {
    const c = day.update(clock, tasks, target, car.x, car.z);
    if (c) { sound.fx('ring'); hud.call(c); }
    if (day.busy && clock >= day.busy.until) { const n = day.busy.charger.name; day.freeCharger('Vapautui itsestään'); hud.toast(`Laturi vapautui: ${n}.`); }
    if (day.kinds.has('busy') && car.soc < 0.75) {
      // Pikalaturi, jolle ollaan menossa tai jolle pysähdytään
      const ch = map.chargers.find((c) => c.kw >= 50 && Math.hypot(c.sx - car.x, c.sz - car.z) < (toCharger === c ? 260 : Math.abs(car.speed) < 1 ? 14 : 0));
      if (ch) {
        const p = map.bay(ch), b = day.occupy(ch, clock, traffic.park(p.car.x, p.car.z, p.yaw));
        sound.fx('ring'); hud.call({ who: 'Lataussovellus', text: `${ch.name} on varattu. Arvio: vapautuu klo ${time(b.until)}. ${byInput('L', 'Laturi-nappi')} näyttää seuraavan laturin.`, go: -1 });
      }
    }
  }

  function render(dt: number) {
    const v = car.speed;
    model.group.position.set(car.x, 0, car.z); model.group.rotation.set(0, car.yaw, 0);
    for (const w of model.wheels) { w.spin.rotation.x -= (v * dt) / 0.37; if (w.front) w.steer.rotation.y = car.steer; }
    model.tail.emissiveIntensity = car.braking ? 2.6 : 1;

    // Kamera
    const idle = mode === 'title' || mode === 'report', t = performance.now() / 1000;
    const [back, up0, ahead, lh] = [[7.6, 2.9, 5, 1.1], [15, 8, 7, 0.5], [-0.1, 1.42, 20, 1.1]][idle ? 0 : cam];
    // Perässä roikkuva auto ei saa peittää näkymää: kamera nousee sen yli
    const tail = !idle && cam === 0 && traffic.list.some((o) => { const dx = o.x - car.x, dz = o.z - car.z, b = -(dx * car.fx + dz * car.fz); return b > 2 && b < 12 && Math.abs(dx * car.fz - dz * car.fx) < 2.4; });
    const up = up0 + (tail ? 3 : 0);
    if (idle) { camPos.set(car.x + Math.sin(t * 0.12 + 0.5) * 8, 2.6, car.z + Math.cos(t * 0.12 + 0.5) * 8); look.set(car.x, 0.9, car.z); }
    else {
      const px = car.x - car.fx * back, pz = car.z - car.fz * back, k = snap || cam === 2 ? 1 : 1 - Math.exp(-dt * 7);
      camPos.x += (px - camPos.x) * k; camPos.z += (pz - camPos.z) * k; camPos.y += (up - camPos.y) * k;
      const lk = snap || cam === 2 ? 1 : 1 - Math.exp(-dt * 12);
      look.x += (car.x + car.fx * ahead - look.x) * lk; look.z += (car.z + car.fz * ahead - look.z) * lk; look.y += (lh - look.y) * lk;
      snap = false;
    }
    model.group.visible = idle || cam !== 2 || mode === 'fight';
    // Aloitus- ja raporttiruudussa auto siirtyy kortin oikealle puolelle
    if (idle && (innerWidth > 900 || isTouch())) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.24, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
    camera.position.copy(camPos);
    if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-dt * 6); }
    camera.lookAt(look);
    const fov = 58 + Math.min(16, Math.abs(v) * 0.4);
    if (Math.abs(fov - camera.fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }

    // Aurinko kiertää idästä lounaaseen
    const sunT = (clock - START) / (END - START), az = (100 + sunT * 135) * (Math.PI / 180), el = 0.45 + Math.sin(Math.min(1, sunT) * Math.PI) * 0.4;
    sun.position.set(car.x + Math.sin(az) * Math.cos(el) * 200, Math.sin(el) * 200, car.z - Math.cos(az) * Math.cos(el) * 200);
    sun.target.position.set(car.x, 0, car.z);
    city.update(car.x, car.z);
    ring.scale.setScalar(1 + Math.sin(t * 3) * 0.08);

    for (const t of tasks) if (!t.done) t.cond = day.condition(t, wear(t, clock));
    routeT -= dt;
    if (!idle && routeT <= 0) {
      routeT = 0.4; cur = map.route(car.x, car.z, car.fx, car.fz); drawLine(cur?.p ?? null);
      const r = map.nearestRoad(car.x, car.z, 25, { drive: true, hx: car.fx, hz: car.fz });
      street = r?.seg.road.name ?? ''; limit = r && r.d < r.seg.road.w / 2 + 1 ? r.seg.road.limit : 0;
    }
    if (!idle) {
      const view: View = { x: car.x, z: car.z, yaw: car.yaw, kmh: Math.abs(v) * 3.6, soc: car.soc, kw: car.power, clock, street, limit, route: cur?.p ?? null, left: cur?.len ?? 0, goal: goal(), tasks, target: toCharger ? -1 : target };
      hud.update(view); if (big) hud.bigmap(view);
      const i = storeHere(), c = chargerHere();
      hud.prompt(mode !== 'drive' ? null : i >= 0 ? (Math.abs(v) > 1 ? 'Pysäköi tähän' : tasks[i].again ? (clock < (day.load?.until ?? 0) ? '<kbd>E</kbd> Odota kuormaa' : '<kbd>E</kbd> Täytä kuorma hyllyyn') : '<kbd>E</kbd> Laita hylly kuntoon') : allDone() ? '<kbd>Enter</kbd> Lopeta työpäivä' : c && day.busy?.charger === c ? (Math.abs(v) > 1 ? 'Laturi varattu' : `<kbd>E</kbd> Jonota klo ${time(day.busy.until)} asti`) : c ? (Math.abs(v) > 1 ? 'Pysähdy laturille' : `<kbd>E</kbd> Lataa (${c.kw <= 22 ? 11 : Math.min(135, c.kw)} kW)`) : null);
    }
    beacon.visible = line.visible = traffic.group.visible = !idle;
    const near = traffic.list.map((o) => ({ d: Math.hypot(o.x - car.x, o.z - car.z), pan: panOf(o.x, o.z), v: o.v, big: o.kind === 3 })).filter((o) => o.d < 60).sort((a, b) => a.d - b.d);
    sound.frame(mode === 'drive' || mode === 'charge' || mode === 'wait' ? { speed: v, power: car.power, slip: car.slip, soft: car.surface === 'soft' } : null, near, mode === 'charge', mode === 'visit' && !shop.paused ? 'shop' : mode === 'fight' && fight.phase !== 'challenge' ? 'fight' : null);
    if (document.body.dataset.mode !== mode) document.body.dataset.mode = mode;
    touch.show(mode === 'drive' ? 'drive' : mode !== 'fight' || !fight.active ? '' : fight.phase === 'fight' ? 'fight' : fight.phase === 'finish' || fight.phase === 'end' ? fight.phase : '');
    if (mode === 'fight') touch.ready(fight.me.meter >= 100);
    if (mode === 'fight') { beacon.visible = line.visible = false; renderer.render(scene, fight.camera); }
    else if (mode === 'visit') { shop.update(dt); renderer.render(shop.scene, shop.camera); } else renderer.render(scene, camera);
  }

  function drawLine(p: number[] | null) {
    const pos: number[] = [], W = 0.7; let total = 0;
    if (p) for (let i = 0; i + 3 < p.length && total < 700; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      if (l < 0.01) continue;
      total += l; const nx = (-dz / l) * W, nz = (dx / l) * W, y = 0.05;
      const a = [p[i] - nx, y, p[i + 1] - nz], b = [p[i] + nx, y, p[i + 1] + nz], c = [p[i + 2] + nx, y, p[i + 3] + nz], d = [p[i + 2] - nx, y, p[i + 3] - nz];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    line.geometry.dispose(); line.geometry = new THREE.BufferGeometry();
    line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lineMat.side = THREE.DoubleSide;
  }

  /** Mittaa ajon aikana 90 ruudun jaksoja ja keventää kuvaa, kun ruutu vie yli 26 ms. Tauolla, kun musiikkia lasketaan taustalla. */
  function tune(ms: number) {
    if (!LIGHT || mode !== 'drive' || ms > 250 || sound.band?.loading) return;
    slow += ms; if (++frames < 90) return;
    if (slow / frames > 26) { if (sharp > 1.2) sharp = 1.15; else if (sharp > 0.9) sharp = 0.85; else sun.castShadow = false; detail(); }
    slow = frames = 0;
  }
  car.place(startPos.x, startPos.z);
  renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); tune(now - last); last = now; if (touch.blocked) { sound.frame(null, [], false, null); return; } tick(dt); render(dt); });
  if (import.meta.env.DEV) Object.assign(window, { game: { touch, tune, shop, fight, traffic, sound, car, map, keys, renderer, tick, render, city, get state() { return { mode, clock, target, tasks, cur, charger, toCharger, day, wait }; }, set surprises(s: Surprise[] | undefined) { force = s; }, set clock(c: number) { clock = c; } } });
}

function canvasSky() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 512;
  const c = cv.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#4f8fc7'); g.addColorStop(0.36, '#9cc3de'); g.addColorStop(0.5, '#cfdfe8'); g.addColorStop(1, '#c3d6e2');
  c.fillStyle = g; c.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

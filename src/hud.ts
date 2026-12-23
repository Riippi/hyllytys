import { CHAIN } from './city';
import type { Saved } from './shelf';
import type { Level } from './audio';
import { AREA, type CityMap, type Store } from './map';
import { both, ICON } from './touch';

const SCALE = 0.3; // karttakuvan pikseliä / metri
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;

export function drawMapImage(map: CityMap) {
  const [x0, z0, x1, z1] = map.box;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((x1 - x0) * SCALE); cv.height = Math.ceil((z1 - z0) * SCALE);
  const c = cv.getContext('2d')!;
  c.fillStyle = '#dfe5d3'; c.fillRect(0, 0, cv.width, cv.height);
  c.scale(SCALE, SCALE); c.translate(-x0, -z0);
  const path = (r: number[]) => { c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); };
  for (const [k, col] of [[3, '#b9cfa6'], [AREA.INDUSTRIAL, '#d6d6cf'], [AREA.WATER, '#8fc0de']] as const) {
    c.fillStyle = col;
    for (const a of map.areas) if (a.kind === k) { c.beginPath(); for (const r of a.rings) { path(r); c.closePath(); } c.fill('evenodd'); }
  }
  c.fillStyle = '#b9b7ad'; c.beginPath();
  for (const b of map.buildings) if (b.rings[0].length) { path(b.rings[0]); c.closePath(); }
  c.fill();
  c.lineCap = c.lineJoin = 'round';
  for (const [cls, w, col] of [[1, 5, '#fff'], [2, 9, '#fff'], [3, 14, '#ffe9a8'], [4, 18, '#f7b267']] as const) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (const r of map.roads) if (r.cls === cls) path(r.p);
    c.stroke();
  }
  return cv;
}

/** cond: hyllyn kunto 0–1 nyt, käynnin jälkeen saavutettu kunto. */
export interface Task {
  store: Store; done: boolean; cond: number;
  note?: { text: string; bad?: boolean };
  /** Kauppiaan mieliala tähtinä. */
  mood?: number;
  /** Hoidettu, mutta puuttuva kuorma kannattaa käydä täyttämässä. */
  again?: boolean;
  saved?: Saved[];
}
export interface View {
  x: number; z: number; yaw: number; kmh: number; soc: number; kw: number; clock: number; street: string; limit: number;
  route: number[] | null; left: number; goal: { x: number; z: number; name: string }; tasks: Task[]; target: number;
}

export class Hud {
  private mini: CanvasRenderingContext2D;
  private toastT = 0;
  private listKey = '';
  onPick: (i: number) => void = () => {};
  onSound: () => void = () => {};
  /** Napautettu kehote vastaa näppäintä. */
  onKey: (code: string) => void = () => {};

  constructor(private map: CityMap, private img: HTMLCanvasElement) {
    $('#ui').innerHTML = `
      <div id="hud" hidden>
        <section id="tasks" class="sign"><h2>Päivän kierros <small>hyllyn kunto</small></h2><ol></ol><p class="hint">${both('<kbd>1</kbd>–<kbd>5</kbd> kohde, <kbd>L</kbd> pikalaturi', 'Valitse kohde napauttamalla')}</p></section>
        <section id="clock" class="sign"><b></b><i><s></s></i><span></span></section>
        <button id="snd"></button><section id="call" hidden><h2></h2><p></p><span></span></section>
        <section id="nav" class="sign"><b></b><span></span></section>
        <canvas id="mini" width="440" height="440"></canvas>
        <section id="dash"><div id="limit"></div><div id="speed"><b>0</b><span>km/h</span></div>
          <div id="bat"><div class="row"><b></b><span></span></div><i><s></s></i></div><div id="street"></div></section>
        <div id="prompt" hidden></div><div id="toast"></div>
        <div id="work" class="sign" hidden><h2></h2><p></p><i><s></s></i><button class="tp">Lopeta</button></div>
      </div>
      <canvas id="bigmap" hidden></canvas>
      <div id="screen"></div>
      <a id="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Kartta © OpenStreetMapin tekijät</a>`;
    this.mini = $<HTMLCanvasElement>('#mini').getContext('2d')!;
    $('#snd').addEventListener('click', () => { $('#snd').blur(); this.onSound(); });
    $('#tasks ol').addEventListener('click', (e) => { const li = (e.target as HTMLElement).closest('li'); if (li) this.onPick(Number(li.dataset.i)); });
    $('#prompt').addEventListener('click', () => { const k = $('#prompt kbd')?.textContent; if (k) this.onKey(k === 'E' ? 'KeyE' : k); });
    $('#work button').addEventListener('click', () => this.onKey('KeyE'));
    $('#call').addEventListener('click', () => { if (this.callGo >= 0) this.onPick(this.callGo); $('#call').hidden = true; });
    for (const m of ['#mini', '#bigmap']) $(m).addEventListener('click', () => this.onKey('KeyM'));
  }

  sound(l: Level) { $('#snd').innerHTML = both(`<kbd>N</kbd> ${{ all: 'Äänet ja musiikki', fx: 'Vain äänet', off: 'Äänet pois' }[l]}`, `${{ all: ICON.music, fx: ICON.snd, off: ICON.mute }[l]}${{ all: 'Musiikki', fx: 'Äänet', off: 'Pois' }[l]}`); $('#snd').setAttribute('aria-label', { all: 'Äänet ja musiikki päällä', fx: 'Vain äänet päällä', off: 'Äänet pois' }[l]); }
  /** Kauppalista on puhelimessa piilossa napin takana. */
  list(on?: boolean) { $('#hud').classList.toggle('list', on); }
  fight(on: boolean) { $('#hud').classList.toggle('fight', on); $('#toast').classList.remove('on'); }
  shop(on: boolean) { $('#hud').classList.toggle('shop', on); $('#toast').classList.remove('on'); }
  show(on: boolean) { $('#hud').hidden = !on; }
  screen(html: string | null) { const s = $('#screen'); s.innerHTML = html ?? ''; s.hidden = html === null; }
  toast(t: string, ms = 3200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => e.classList.remove('on'), ms); }
  private callT = 0; private callGo = -1;
  call(c: { who: string; text: string; go: number } | null) {
    const e = $('#call'); clearTimeout(this.callT); e.hidden = !c; this.callGo = c?.go ?? -1; if (!c) return;
    $('#call h2').textContent = c.who; $('#call p').textContent = c.text; $('#call span').innerHTML = c.go >= 0 ? `<kbd>${c.go + 1}</kbd> Navigoi sinne` : '';
    e.classList.remove('ring'); void e.offsetWidth; e.classList.add('ring'); this.callT = window.setTimeout(() => { e.hidden = true; }, 12000);
  }
  prompt(html: string | null) { const p = $('#prompt'); p.hidden = html === null; if (html !== null && p.innerHTML !== html) p.innerHTML = html; }
  work(w: { title: string; text: string; f: number } | null) {
    $('#work').hidden = !w;
    if (w) { $('#work h2').textContent = w.title; $('#work p').textContent = w.text; $('#work s').style.width = `${w.f * 100}%`; }
  }

  update(v: View) {
    const h = Math.floor(v.clock / 60), m = Math.floor(v.clock % 60), late = v.clock >= 960;
    $('#clock b').textContent = `${h}.${String(m).padStart(2, '0')}`;
    $('#clock span').textContent = late ? `Ylityötä ${Math.floor(v.clock - 960)} min` : 'Työpäivä päättyy 16.00';
    $('#clock').classList.toggle('late', late);
    $('#clock s').style.width = `${Math.min(100, ((v.clock - 480) / 480) * 100)}%`;
    $('#speed b').textContent = String(Math.round(v.kmh));
    $('#speed').classList.toggle('over', v.limit > 0 && v.kmh > v.limit + 5);
    $('#limit').textContent = v.limit ? String(v.limit) : ''; $('#limit').hidden = !v.limit;
    $('#bat b').textContent = `${Math.round(v.soc * 100)} %`;
    $('#bat span').textContent = v.kw < -1 ? 'lataa' : `${Math.round(Math.max(0, v.kw))} kW`;
    $('#bat s').style.width = `${v.soc * 100}%`;
    $('#bat').className = v.soc < 0.1 ? 'crit' : v.soc < 0.2 ? 'low' : '';
    $('#street').textContent = v.street;
    $('#nav b').textContent = v.goal.name;
    $('#nav span').textContent = v.left ? (v.left > 950 ? `${(v.left / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(v.left / 10) * 10} m`) : '';
    const key = v.target + v.tasks.map((t) => +t.done + ':' + Math.round(t.cond * 20) + (t.note?.text ?? '')).join();
    if (key !== this.listKey) {
      this.listKey = key;
      $('#tasks ol').innerHTML = v.tasks.map((t, i) => `<li data-i="${i}" class="${t.done && !t.again ? 'done' : ''} ${i === v.target ? 'on' : ''}"><em style="background:${CHAIN[t.store.chain].bg}">${t.done ? '✓' : i + 1}</em><div>${t.store.name}<small class="${t.note ? (t.note.bad ? 'note bad' : 'note') : ''}">${t.note?.text ?? t.store.addr}</small></div><span class="${t.cond < 0.4 ? 'bad' : ''}">${Math.round(t.cond * 20) * 5} %</span></li>`).join('');
    }
    if (++this.frame % 3 === 0) this.drawMini(v);
  }
  private frame = 0;

  private marks(c: CanvasRenderingContext2D, v: View, k: number) {
    if (v.route) {
      c.strokeStyle = '#1267d6'; c.lineWidth = 5 * k; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(v.route[0], v.route[1]);
      for (let i = 2; i < v.route.length; i += 2) c.lineTo(v.route[i], v.route[i + 1]);
      c.stroke();
    }
    const dot = (x: number, z: number, r: number, col: string, t: string) => {
      c.save(); c.translate(x, z); c.rotate(-this.rot); c.scale(k, k);
      c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = `800 ${r * 1.25}px "Overpass Variable", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 1); c.restore();
    };
    for (const h of this.map.chargers) dot(h.sx, h.sz, 9, '#1d9a5b', '⚡');
    v.tasks.forEach((t, i) => dot(t.store.sx, t.store.sz, i === v.target ? 15 : 12, t.done ? '#7b8794' : CHAIN[t.store.chain].bg, t.done ? '✓' : String(i + 1)));
    c.save(); c.translate(v.x, v.z); c.rotate(-v.yaw); c.scale(k, k);
    c.fillStyle = '#14248f'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  private rot = 0;

  private drawMini(v: View) {
    const c = this.mini, S = 440, z = 0.62 - Math.min(0.27, v.kmh / 400);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#dfe5d3'; c.fillRect(0, 0, S, S);
    c.translate(S / 2, S * 0.62); c.rotate(v.yaw); c.scale(z, z); c.translate(-v.x, -v.z);
    c.drawImage(this.img, this.map.box[0], this.map.box[1], this.map.box[2] - this.map.box[0], this.map.box[3] - this.map.box[1]);
    this.rot = v.yaw; this.marks(c, v, 1 / z);
  }

  /** Koko kaupungin kartta; palauttaa näkyykö. */
  bigmap(v: View | null) {
    const cv = $<HTMLCanvasElement>('#bigmap'); cv.hidden = !v;
    if (!v) return;
    const [x0, z0, x1, z1] = this.map.box, d = Math.min(2, devicePixelRatio);
    const s = Math.min((innerWidth * 0.94) / (x1 - x0), (innerHeight * 0.94) / (z1 - z0)), k = s * d;
    const w = (x1 - x0) * s, h = (z1 - z0) * s;
    cv.width = w * d; cv.height = h * d; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    const c = cv.getContext('2d')!;
    c.scale(k, k); c.translate(-x0, -z0); c.drawImage(this.img, x0, z0, x1 - x0, z1 - z0);
    this.rot = 0; this.marks(c, v, d / k);
  }
}

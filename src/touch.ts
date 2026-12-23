/** Kosketusohjaus: painikkeet lähettävät samoja näppäinkoodeja kuin näppäimistö, ohjaus on portaaton. */
const coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !/Windows|CrOS/.test(navigator.userAgent));
/** Puhelin tai tabletti: kevyempi grafiikka. Päätetään kerran käynnistyksessä. */
export const LIGHT = coarse;
let on = false;
export const isTouch = () => on;
/** Ohjeteksti sen mukaan, pelataanko näppäimillä vai koskettamalla. */
export const byInput = (keys: string, touch: string) => (on ? touch : keys);
/** Sama HTML:nä: vaihtuu itsestään, kun ohjaustapa vaihtuu. */
export const both = (keys: string, touch: string) => `<span class="kb">${keys}</span><span class="tp">${touch}</span>`;

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  list: svg('<path d="M9 6h12M9 12h12M9 18h12M3.5 6h1M3.5 12h1M3.5 18h1"/>'),
  bolt: svg('<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>'),
  cam: svg('<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>'),
  road: svg('<path d="M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v3"/>'),
  snd: svg('<path d="M4 9h4l5-5v16l-5-5H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>'),
  music: svg('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  mute: svg('<path d="M4 9h4l5-5v16l-5-5H4zM17 9.5l5 5M22 9.5l-5 5"/>'),
};

type Mode = '' | 'drive' | 'fight' | 'finish' | 'end';
const R = 62;

export class Touch {
  /** Portaaton ohjaus −1 (vasen) … 1 (oikea). */
  steer = 0;
  onList: () => void = () => {};
  private el = document.createElement('div');
  private mode: Mode = '';
  private stick: { id: number; x: number; y: number } | null = null;
  private dirs = new Set<string>();
  private fingers = new Map<number, HTMLElement>();
  private puck: HTMLElement; private knob: HTMLElement;

  constructor(parent: HTMLElement, private press: (code: string) => void, private release: (code: string) => void, private changed: () => void) {
    const b = (k: string, t: string, c = '') => `<div class="tb ${c}" data-k="${k}"><b>${t}</b></div>`;
    this.el.id = 'touch';
    this.el.innerHTML = `
      <div class="zone"><div class="puck"><i></i></div></div>
      <div class="pads drive">${b('Space', 'Käsi&shy;jarru', 'hand')}${b('KeyS', 'Jarru', 'brake')}${b('KeyW', 'Kaasu', 'gas')}</div>
      <div class="pads fight">${b('KeyO', 'Lentävä', 'fly')}${b('KeyJ', 'Suora')}${b('KeyK', 'Taka&shy;suora')}${b('KeyI', 'Polvi')}${b('KeyU', 'Teep')}${b('KeyL', 'Potku', 'main')}</div>
      <div id="tools"><button data-t="list">${ICON.list}Kaupat</button><button data-t="KeyL">${ICON.bolt}Laturi</button><button data-t="KeyC">${ICON.cam}Kamera</button><button data-t="KeyR">${ICON.road}Tielle</button></div>
      <button class="mid" data-t="KeyE">Tarjoa kylmä Jaffa</button><button class="mid" data-t="Enter">Jatka</button>`;
    parent.prepend(this.el);
    const turn = document.createElement('div'); turn.id = 'turn'; turn.innerHTML = '<div><i></i><b>Käännä laite vaakasuuntaan</b></div>'; parent.append(turn);
    this.puck = this.el.querySelector('.puck')!; this.knob = this.puck.querySelector('i')!;

    const zone = this.el.querySelector<HTMLElement>('.zone')!;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stick) return;
      zone.setPointerCapture(e.pointerId); this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const r = zone.getBoundingClientRect(); this.puck.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;bottom:auto`; this.puck.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick?.id) this.move(e.clientX - this.stick.x, e.clientY - this.stick.y); });
    const up = (e: PointerEvent) => { if (e.pointerId === this.stick?.id) this.dropStick(); };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);

    for (const pad of this.el.querySelectorAll<HTMLElement>('.pads')) {
      // Peukalo voi liukua painikkeelta toiselle nostamatta
      const at = (e: PointerEvent) => { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.tb'); return t && pad.contains(t) ? t : null; };
      pad.addEventListener('pointerdown', (e) => { const t = at(e); if (t) { pad.setPointerCapture(e.pointerId); this.hold(e.pointerId, t); } });
      pad.addEventListener('pointermove', (e) => { const now = this.fingers.get(e.pointerId), t = now && at(e); if (t && t !== now) this.hold(e.pointerId, t); });
      const end = (e: PointerEvent) => this.hold(e.pointerId, null);
      pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    }
    // iOS: ei suurennuslasia, zoomausta eikä takaisin-pyyhkäisyä ohjainten päällä
    for (const e of [zone, ...this.el.querySelectorAll('.pads')]) e.addEventListener('touchstart', (v) => v.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    this.el.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t; if (!k) return;
      if (k === 'list') this.onList(); else { this.press(k); this.release(k); }
    });
    // Ohjaustapa vaihtuu sen mukaan, mitä viimeksi käytettiin
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.use(true); }, true);
    addEventListener('keydown', (e) => { if (e.isTrusted && !e.metaKey && !e.ctrlKey && !e.altKey) this.use(false); }, true);
    this.use(coarse);
  }

  /** Pystyasennossa peli odottaa kääntämistä. */
  get blocked() { return on && innerHeight > innerWidth; }

  private use(v: boolean) { if (on === v && document.body.classList.contains('touch') === v) return; on = v; document.body.classList.toggle('touch', v); this.clear(); this.changed(); }

  show(m: Mode) { if (m === this.mode) return; const swap = m && this.mode && m !== 'drive' && this.mode !== 'drive'; this.mode = m; this.el.dataset.mode = m; if (!swap) this.clear(); }
  ready(fly: boolean) { this.el.classList.toggle('ready', fly); }

  clear() { this.dropStick(); for (const id of [...this.fingers.keys()]) this.hold(id, null); }

  private hold(id: number, t: HTMLElement | null) {
    const old = this.fingers.get(id); if (old === t) return;
    this.fingers.delete(id);
    if (old && ![...this.fingers.values()].includes(old)) { old.classList.remove('on'); this.release(old.dataset.k!); }
    if (t) { const fresh = ![...this.fingers.values()].includes(t); this.fingers.set(id, t); t.classList.add('on'); if (fresh) this.press(t.dataset.k!); }
  }

  private dropStick() { this.stick = null; this.steer = 0; this.setDirs([]); this.puck.classList.remove('on'); this.puck.style.cssText = ''; this.knob.style.transform = ''; }
  private move(dx: number, dy: number) {
    const drive = this.mode === 'drive', l = drive ? Math.abs(dx) : Math.hypot(dx, dy), k = Math.min(1, R / (l || 1));
    this.knob.style.transform = `translate(${dx * k}px, ${drive ? 0 : dy * k}px)`;
    if (drive) { const a = Math.max(0, Math.min(1, (Math.abs(dx) - 5) / (R - 5))); this.steer = Math.sign(dx) * a ** 1.35; return; }
    const ax = Math.abs(dx), ay = Math.abs(dy), d: string[] = [];
    if (ax > 16 && ax > ay * 0.5) d.push(dx > 0 ? 'KeyD' : 'KeyA');
    if (ay > 18 && ay > ax * 0.5) d.push(dy > 0 ? 'KeyS' : 'KeyW');
    this.setDirs(d);
  }
  private setDirs(d: string[]) {
    for (const k of [...this.dirs]) if (!d.includes(k)) { this.dirs.delete(k); this.release(k); }
    for (const k of d) if (!this.dirs.has(k)) { this.dirs.add(k); this.press(k); }
  }
}

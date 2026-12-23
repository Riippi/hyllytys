/** Päivän yllätykset: joka päivä arvotaan 2–3 viidestä. */
import type { Charger } from './map';
import type { Vehicle } from './traffic';
import type { Task } from './hud';
import { PRODUCTS } from './shelf';

export type Surprise = 'call' | 'late' | 'rival' | 'busy' | 'ask';
export const SURPRISES: Surprise[] = ['call', 'late', 'rival', 'busy', 'ask'];
/** Vaikutus päivän tähtiin kauppiasta kohti. */
export const HAPPY = 0.25, ANGRY = -0.5;

export const time = (c: number) => `${Math.floor(c / 60)}.${String(Math.floor(c % 60)).padStart(2, '0')}`;
const five = (c: number) => Math.ceil(c / 5) * 5;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** Yhdysmerkki sanaliiton perään: Jaffa-kuorma, Long Drink -kuorma. */
const load = (id: string) => `${id}${id.includes(' ') ? ' ' : ''}-kuorma`;

export interface Rush { task: Task; product: number; until: number; missed: boolean; met: boolean }
export interface Load { task: Task; product: number; until: number; told: boolean }
export interface Busy { charger: Charger; until: number; car: Vehicle }

export class DaySurprises {
  readonly kinds: Set<Surprise>;
  readonly log: { title: string; result: string }[] = [];
  rush: Rush | null = null;
  load: Load | null = null;
  busy: Busy | null = null;
  private callAt = 520 + Math.random() * 90;
  private loadAt = 484 + Math.random() * 8;
  private visits = 0;
  private rivalVisit = 2 + Math.floor(Math.random() * 2);
  private askVisit = 2 + Math.floor(Math.random() * 3);

  constructor(force?: Surprise[]) {
    const all = SURPRISES.map((k) => ({ k, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.k);
    this.kinds = new Set(force ?? all.slice(0, Math.random() < 0.5 ? 2 : 3));
    if (this.askVisit === this.rivalVisit) this.askVisit++;
  }

  private note(title: string, result: string) { const o = this.log.find((l) => l.title === title); if (o) o.result = result; else this.log.push({ title, result }); }

  /** Ajon aikana; palauttaa puhelun, jos joku soittaa. */
  update(clock: number, tasks: Task[], target: number, x: number, z: number): { who: string; text: string; go: number } | null {
    const free = tasks.map((t, i) => ({ t, i })).filter(({ t, i }) => !t.done && !t.note && i !== target);
    if (this.kinds.has('late') && clock >= this.loadAt) {
      this.kinds.delete('late');
      const c = free[0]; // seuraavaksi vuorossa oleva kauppa, jotta reitti menee uusiksi
      if (c) {
        const product = pick([0, 2, 3, 6, 7]), until = five(660 + Math.random() * 90);
        this.load = { task: c.t, product, until, told: true }; c.t.note = { text: `Kuorma tulee klo ${time(until)}` };
        this.note('Myöhästynyt kuorma', 'Hylly jäi vajaaksi');
        return { who: 'Varasto', text: `${load(PRODUCTS[product].id)} on myöhässä. Se on kaupassa ${c.t.store.name} vasta klo ${time(until)}.`, go: c.i };
      }
    }
    if (this.kinds.has('call') && clock >= this.callAt) {
      this.kinds.delete('call');
      const c = free.length ? pick(free) : null;
      if (c) {
        const product = pick([0, 2, 3, 4, 6]), km = Math.hypot(c.t.store.sx - x, c.t.store.sz - z) / 1000;
        const until = five(clock + 45 + km * 38); // noin 35 km/h linnuntietä pidemmällä reitillä ja vähän varaa
        this.rush = { task: c.t, product, until, missed: false, met: false }; c.t.note = { text: `${PRODUCTS[product].id} loppu! Ehdi klo ${time(until)}`, bad: true };
        this.note('Kauppiaan hätäpuhelu', 'Et ehtinyt ajoissa');
        return { who: `Kauppias, ${c.t.store.name}`, text: `”${PRODUCTS[product].id} loppu, tuu äkkiä! Odotan klo ${time(until)} asti.”`, go: c.i };
      }
    }
    const r = this.rush;
    if (r && !r.met && !r.missed && clock > r.until) {
      r.missed = true; r.task.mood = (r.task.mood ?? 0) + ANGRY; r.task.note = { text: 'Kauppias on vihainen', bad: true };
      return { who: `Kauppias, ${r.task.store.name}`, text: '”Turha enää kiirehtiä. Asiakkaat veivät loputkin.”', go: -1 };
    }
    return null;
  }

  /** Hyllyn kunto: kauppiaan soiton jälkeen hylly on romahtanut. */
  condition(t: Task, normal: number) { const r = this.rush; return r?.task === t ? Math.min(normal, r.missed ? 0.2 : 0.4) : normal; }

  /** Kutsutaan kerran, kun kauppaan mennään sisään. */
  enter(t: Task, clock: number) {
    if (!t.done) this.visits++;
    const o: { gone?: number; late?: { product: number; left: number; at: string }; rival?: boolean; ask?: boolean } = {};
    const r = this.rush, l = this.load;
    if (r?.task === t) {
      o.gone = r.product;
      if (!r.missed && !r.met) { r.met = true; t.mood = (t.mood ?? 0) + HAPPY; this.note('Kauppiaan hätäpuhelu', 'Ehdit ajoissa'); }
    }
    if (l?.task === t) { o.gone = l.product; if (clock < l.until) o.late = { product: l.product, left: l.until - clock, at: time(l.until) }; }
    if (!t.done && this.kinds.has('rival') && this.visits >= this.rivalVisit && o.gone === undefined) { this.kinds.delete('rival'); o.rival = true; }
    if (this.kinds.has('ask') && this.visits >= this.askVisit && !o.rival) { this.kinds.delete('ask'); o.ask = true; }
    return o;
  }

  /** Kaupasta lähtiessä. missing = puuttuvan tuotteen tyhjät paikat, rivals = kilpailijan tuotteita jäljellä. */
  leave(t: Task, r: { missing: number; rivals: number | null; asked: boolean | null }, clock: number) {
    if (this.load?.task === t) {
      const here = clock >= this.load.until;
      t.again = r.missing > 0 && !here;
      if (t.again) t.note = { text: `Palaa, kuorma klo ${time(this.load.until)}` };
      else { this.load = null; t.note = undefined; if (!r.missing) { t.mood = (t.mood ?? 0) + HAPPY; this.note('Myöhästynyt kuorma', 'Hylly täytetty'); } }
    }
    if (this.rush?.task === t) t.note = undefined;
    if (r.rivals !== null) {
      if (r.rivals) t.mood = (t.mood ?? 0) + ANGRY;
      this.note('Kilpailijan isku', r.rivals ? 'Kola jäi hyllyyn' : 'Hylly vallattu takaisin');
    }
    if (r.asked !== null) { if (r.asked) t.mood = (t.mood ?? 0) + HAPPY; this.note('Asiakkaan kysymys', r.asked ? 'Oikea vastaus' : 'Asiakas jäi ihmettelemään'); }
  }

  occupy(charger: Charger, clock: number, car: Vehicle) { this.kinds.delete('busy'); this.busy = { charger, until: five(clock + 22 + Math.random() * 16), car }; this.note('Varattu laturi', 'Ajoit muualle'); return this.busy; }
  freeCharger(result: string) { if (this.busy) this.busy.car.dead = true; this.busy = null; this.note('Varattu laturi', result); }
}


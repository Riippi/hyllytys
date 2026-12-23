/** Kaikki äänet syntetisoidaan Web Audiolla; äänitiedostoja ei ole. */
import { Band } from './music';

type Fx = 'can' | 'bottle' | 'turn' | 'remove' | 'error' | 'done' | 'thud' | 'crash' | 'plug' | 'low' | 'splash' | 'fanfare' | 'click' | 'whoosh' | 'punch' | 'kick' | 'block' | 'bell' | 'fall' | 'open' | 'win' | 'lose' | 'ring' | 'ask' | 'truck';
export type Music = 'shop' | 'fight' | null;
/** Äänipainikkeen tilat: kaikki, pelkät äänitehosteet, hiljaisuus. */
export type Level = 'all' | 'fx' | 'off';
export interface DriveSound { speed: number; power: number; slip: number; soft: boolean }
export interface Passing { d: number; pan: number; v: number; big: boolean }

const KEY = 'pori-aanet';
/** Musiikin voimakkuus äänitehosteisiin nähden. */
const MUSIC = 0.28;
/** Tärkeät merkkiäänet, joiden ajaksi musiikki vaimenee (sekuntia). */
const DUCK: Partial<Record<Fx, number>> = { ring: 1.4, low: 0.8, ask: 0.6, fanfare: 1.2, win: 1, lose: 1.2 };
const CHORDS = [[48, 55, 59, 64], [45, 55, 60, 64], [50, 57, 60, 65], [43, 53, 59, 62]]; // Cmaj7 Am7 Dm7 G7
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  level: Level = 'all';
  band: Band | null = null;
  private mus!: GainNode;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private motor!: { a: OscillatorNode; b: OscillatorNode; g: GainNode };
  private road!: { f: BiquadFilterNode; g: GainNode };
  private squeal!: GainNode;
  private charger!: GainNode;
  private fridge!: GainNode;
  private pass: { o: OscillatorNode; g: GainNode; p: StereoPannerNode }[] = [];
  private music: Music = null; private beat = 0; private nextBeat = 0;
  analyser: AnalyserNode | null = null;

  constructor() { try { const s = localStorage.getItem(KEY); this.level = s === '0' ? 'off' : s === 'fx' ? 'fx' : 'all'; } catch { /* ei tallennustilaa */ } }

  /** Kutsutaan käyttäjän klikkauksesta: selain ei salli ääntä ennen sitä. */
  start() {
    if (this.ctx) { if (!document.hidden) void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = this.level === 'off' ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048;
    this.master.connect(comp).connect(this.analyser).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const mus = (this.mus = c.createGain()); mus.gain.value = MUSIC; mus.connect(this.master); this.band = new Band(c, mus);
    const osc = (type: OscillatorType, f: number, to: AudioNode) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const silent = (to: AudioNode = this.master) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const loop = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(to); s.start(); return b; };
    const mg = silent(); this.motor = { g: mg, a: osc('sine', 110, mg), b: osc('triangle', 221, mg) };
    const rg = silent(); this.road = { g: rg, f: loop('lowpass', 200, 0.5, rg) };
    this.squeal = silent(); loop('bandpass', 1350, 9, this.squeal); loop('bandpass', 2100, 12, this.squeal);
    this.charger = silent(); osc('sine', 100, this.charger); osc('triangle', 200.7, this.charger);
    this.fridge = silent(); osc('sine', 100, this.fridge); loop('lowpass', 260, 0.4, this.fridge);
    for (let i = 0; i < 3; i++) {
      const p = c.createStereoPanner(); p.connect(this.master); const g = silent(p), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(g);
      loop('lowpass', 700, 0.4, g); this.pass.push({ o: osc('sawtooth', 60, lp), g, p });
    }
    document.addEventListener('visibilitychange', () => { void (document.hidden ? c.suspend() : c.resume()); });
  }

  toggle() {
    this.level = this.level === 'all' ? 'fx' : this.level === 'fx' ? 'off' : 'all'; try { localStorage.setItem(KEY, { all: '1', fx: 'fx', off: '0' }[this.level]); } catch { /* ei tallennustilaa */ }
    if (this.ctx) this.master.gain.setTargetAtTime(this.level === 'off' ? 0 : 0.8, this.ctx.currentTime, 0.03);
    return this.level;
  }
  private to(p: AudioParam, v: number, t = 0.06) { p.setTargetAtTime(v, this.ctx!.currentTime, t); }

  /** Jatkuvat äänet joka ruudulla; null hiljentää ajon. */
  frame(d: DriveSound | null, cars: Passing[], charging: boolean, music: Music) {
    if (!this.ctx) return;
    const v = d ? Math.abs(d.speed) : 0, pw = d ? Math.min(1, Math.abs(d.power) / 300) : 0;
    this.to(this.motor.a.frequency, 105 + v * 15); this.to(this.motor.b.frequency, 211 + v * 30.2);
    this.to(this.motor.g.gain, d && v > 0.2 ? 0.018 + pw * 0.06 : 0);
    this.to(this.road.f.frequency, d?.soft ? 170 + v * 12 : 180 + v * 32); this.to(this.road.g.gain, d ? Math.min(0.3, v * (d.soft ? 0.02 : 0.0075)) : 0);
    this.to(this.squeal.gain, d && !d.soft ? Math.min(0.5, Math.max(0, d.slip - 0.15) * 0.7) : 0, 0.04);
    this.to(this.charger.gain, charging ? 0.035 : 0, 0.2);
    this.pass.forEach((p, i) => {
      const c = cars[i];
      this.to(p.g.gain, c && d ? Math.min(0.16, (0.16 * 5) / (5 + c.d * c.d * 0.05)) * (c.big ? 1.4 : 1) * (0.35 + Math.min(1, c.v / 14) * 0.65) : 0, 0.1);
      if (c) { this.to(p.o.frequency, (c.big ? 38 : 52) + c.v * 3.2, 0.1); this.to(p.p.pan, Math.max(-1, Math.min(1, c.pan)), 0.08); }
    });
    this.to(this.fridge.gain, music === 'shop' ? 0.02 : 0, 0.2);
    // Ajossa ja tappelussa soi bändi, laturilla puhdas kitara ja kaupassa hissimusiikki
    this.band!.play(this.level !== 'all' ? null : music === 'fight' ? 'fight' : charging ? 'calm' : d ? 'drive' : null);
    if (this.level !== 'all') music = null;
    if (music && (music !== this.music || this.nextBeat < this.ctx.currentTime - 0.5)) { this.nextBeat = this.ctx.currentTime + 0.2; this.beat = 0; }
    this.music = music;
    while (music === 'shop' && this.nextBeat < this.ctx.currentTime + 0.25) {
      this.muzak(this.beat++, this.nextBeat); this.nextBeat += 0.3;
    }
  }

  /** Hissimusiikkia: neljä sointua, basso ja satunnainen sävelkulku. */
  private muzak(i: number, t: number) {
    const ch = CHORDS[(i >> 3) % 4], s = i % 8;
    if (s === 0 || s === 3 || s === 6) this.note(hz(ch[0] - (s === 6 ? 5 : 0)), t, 0.5, 0.05, 'triangle');
    if (s === 1 || s === 4 || s === 7) for (const n of ch.slice(1)) this.note(hz(n), t, 0.35, 0.013, 'triangle');
    if (Math.random() < 0.42) this.note(hz(ch[1 + Math.floor(Math.random() * 3)] + 12), t, 0.7, 0.028, 'sine');
  }

  private note(f: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: AudioNode, slide = 1) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to ?? this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  private burst(t: number, dur: number, vol: number, type: BiquadFilterType, f: number, f2 = f, q = 1) {
    const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  fx(k: Fx, amount = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, r = 0.96 + Math.random() * 0.08, duck = DUCK[k];
    if (duck) { const g = this.mus.gain; g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC * 0.3, t, 0.04); g.setTargetAtTime(MUSIC, t + duck, 0.25); }
    switch (k) {
      case 'can': this.note(1850 * r, t, 0.12, 0.07); this.note(2930 * r, t, 0.09, 0.05); this.burst(t, 0.05, 0.16, 'bandpass', 2400); break;
      case 'bottle': this.note(310 * r, t, 0.13, 0.16, 'sine', undefined, 0.7); this.burst(t, 0.07, 0.14, 'lowpass', 900); break;
      case 'turn': this.burst(t, 0.14, 0.12, 'bandpass', 900, 2200, 1.5); break;
      case 'remove': this.burst(t, 0.22, 0.16, 'bandpass', 1500, 350, 1); break;
      case 'error': this.note(185, t, 0.16, 0.09, 'square'); this.note(139, t + 0.13, 0.24, 0.09, 'square'); break;
      case 'done': [72, 76, 79].forEach((n, i) => this.note(hz(n), t + i * 0.09, 0.4, 0.09, 'triangle')); break;
      case 'fanfare': [67, 72, 76, 79, 84].forEach((n, i) => this.note(hz(n), t + i * 0.12, i === 4 ? 1.1 : 0.35, 0.1, 'triangle')); break;
      case 'thud': this.note(95, t, 0.25, 0.4 * amount, 'sine', undefined, 0.45); this.burst(t, 0.16, 0.4 * amount, 'lowpass', 700, 200); break;
      case 'crash': this.note(80, t, 0.4, 0.5 * amount, 'sine', undefined, 0.4); this.burst(t, 0.5, 0.55 * amount, 'lowpass', 3800, 300); this.burst(t + 0.05, 0.6, 0.2 * amount, 'highpass', 3500); break;
      case 'plug': this.note(520, t, 0.12, 0.09, 'triangle'); this.note(780, t + 0.12, 0.22, 0.09, 'triangle'); break;
      case 'low': for (let i = 0; i < 3; i++) this.note(880, t + i * 0.2, 0.12, 0.08, 'sine'); break;
      case 'splash': this.burst(t, 0.9, 0.5, 'lowpass', 2600, 250); break;
      case 'whoosh': this.burst(t, 0.16, 0.09, 'bandpass', 700, 1900, 1.4); break;
      case 'punch': this.note(170 * r, t, 0.12, 0.3 * amount, 'sine', undefined, 0.5); this.burst(t, 0.08, 0.42 * amount, 'bandpass', 1500, 500, 0.8); break;
      case 'kick': this.note(110 * r, t, 0.2, 0.42 * amount, 'sine', undefined, 0.45); this.burst(t, 0.13, 0.55 * amount, 'bandpass', 1050, 280, 0.7); break;
      case 'block': this.note(210 * r, t, 0.09, 0.14, 'triangle', undefined, 0.7); this.burst(t, 0.06, 0.2, 'lowpass', 900); break;
      case 'bell': for (const s of [0, 0.22]) for (const m of [1, 2.76, 5.4]) this.note(620 * m, t + s, 0.9 / m, 0.1 / m); break;
      case 'fall': this.note(75, t, 0.35, 0.5, 'sine', undefined, 0.5); this.burst(t, 0.3, 0.45, 'lowpass', 600, 120); break;
      case 'open': this.burst(t, 0.7, 0.2, 'highpass', 3200, 6500); this.note(900, t, 0.05, 0.09, 'triangle', undefined, 1.6); break;
      case 'win': [67, 71, 74, 79].forEach((n, i) => this.note(hz(n), t + 0.25 + i * 0.11, i === 3 ? 0.9 : 0.3, 0.09, 'triangle')); break;
      case 'lose': [62, 58, 55, 50].forEach((n, i) => this.note(hz(n), t + 0.3 + i * 0.2, i === 3 ? 0.9 : 0.35, 0.09, 'triangle')); break;
      case 'ring': for (let i = 0; i < 12; i++) this.note(i % 2 ? 1050 : 840, t + i * 0.055 + (i > 5 ? 0.35 : 0), 0.07, 0.07, 'triangle'); break;
      case 'ask': this.note(420, t, 0.12, 0.09, 'triangle'); this.note(560, t + 0.12, 0.2, 0.09, 'triangle', undefined, 1.25); break;
      case 'truck': for (const m of [1, 1.26]) this.note(230 * m, t, 0.5, 0.05, 'sawtooth'); break;
      case 'click': this.note(640, t, 0.05, 0.05, 'triangle'); break;
    }
  }
  horn(d: number, pan: number, big: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(this.master);
    const vol = 0.11 / (1 + d / 25), f = big ? 230 : 415;
    for (const s of Math.random() < 0.5 ? [0] : [0, 0.28]) for (const m of [1, 1.26]) this.note(f * m, t + s, s || Math.random() < 0.5 ? 0.5 : 0.24, vol, 'sawtooth', p);
  }
}

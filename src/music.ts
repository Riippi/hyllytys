/**
 * Pelin oma metallibändi. Sävellykset ovat omia, eikä äänitiedostoja ole: kielet mallinnetaan
 * (Karplus–Strong), ajetaan särön ja kaapin läpi ja renderöidään taustalla valmiiksi silmukaksi.
 */
export type Track = 'drive' | 'fight' | 'calm';

/**
 * Riffien merkintä: tahti on 16 kuudestoistaosaa, nuotti on `<sävel><tapa><pituus>`.
 * Komppi: puolisävelaskelia matalasta E:stä; m = vaimennettu, p = soiva kvinttisointu.
 * Soolo: puolisävelaskelia E4:stä; n = tavallinen, v = vibrato, b = venytys ylös kokoaskeleen alta. r = tauko.
 */
const RIFF = {
  main: ['0m1 0m1 3p2 0m1 0m1 5p2 0m1 0m1 3p1 0m1 1p4', '0m1 0m1 3p2 0m1 0m1 5p2 0m1 0m1 7p2 6p2 3p2', '0m1 0m1 3p2 0m1 0m1 5p2 0m1 0m1 3p1 0m1 1p4', '0m1 0m1 8p2 0m1 0m1 7p2 0m1 0m1 5p2 3p2 1p2'],
  gallop: ['0m2 0m1 0m1 0m2 0m1 0m1 3p2 0m1 0m1 5p4', '0m2 0m1 0m1 0m2 0m1 0m1 8p2 0m1 0m1 7p4', '0m2 0m1 0m1 0m2 0m1 0m1 3p2 0m1 0m1 5p4', '0m2 0m1 0m1 1p2 0m1 0m1 3p2 2p2 1p2 0p2'],
  chorus: ['8p3 8p3 8p2 8p4 8p4', '3p3 3p3 3p2 3p4 2p4', '10p3 10p3 10p2 10p4 10p4', '0p3 0p3 0p2 0m1 0m1 2p2 3p2 7p2'],
  under: ['0p6 0m1 0m1 0p4 0m2 0m2', '8p6 8m1 8m1 8p4 8m2 8m2', '10p6 10m1 10m1 10p4 10m2 10m2', '0p6 0m1 0m1 3p4 2p4', '0p6 0m1 0m1 0p4 0m2 0m2', '8p6 8m1 8m1 8p4 8m2 8m2', '10p6 10m1 10m1 10p4 10m2 10m2', '7p6 7m1 7m1 7p4 7p4'],
  thrash: ['0m1 0m1 0m1 0m1 1p2 0m1 0m1 0m1 0m1 3p2 0m1 0m1 2p2', '0m1 0m1 0m1 0m1 6p2 0m1 0m1 5p2 3p2 1p2 0p2'],
  stomp: ['0p4 r2 0m1 0m1 1p4 0m2 0m2', '0p4 r2 0m1 0m1 4p4 1p4'],
};
const LEAD = {
  sing: ['12n3 10n3 7v6 r2 7n2', '10n3 7n3 3v10', '5n3 7n3 10v6 12n2 10n2', '12b4 15n2 12n2 7v8', '12n3 10n3 7v6 r2 7n2', '10n3 7n3 3v10', '5n3 7n3 10v6 12n2 14n2', '12b4 15n2 17n2 19v8'],
  solo: ['19b6 17n2 15n2 17v6', '22n1 19n1 17n1 15n1 19n1 17n1 15n1 12n1 17n1 15n1 12n1 10n1 15n1 12n1 10n1 7n1', '12b4 12n2 14n2 10n2 9n2 5v4', '0n1 3n1 5n1 7n1 3n1 5n1 7n1 10n1 5n1 7n1 10n1 12n1 7n1 10n1 12n1 15n1',
    '15n1 12n1 12n1 15n1 12n1 12n1 15n1 12n1 17n1 12n1 12n1 17n1 12n1 12n1 19n1 12n1', '20n1 19n1 17n1 15n1 19n1 17n1 15n1 14n1 17n1 15n1 14n1 12n1 15n1 14n1 12n1 11n1', '10v8 14n2 15n2 17n4', '19b4 19v12'],
  rage: ['19b2 19b2 19b2 17n2 15n4 12v4', '13n1 12n1 13n1 15n1 13n1 12n1 13n1 15n1 17n1 15n1 13n1 12n1 13n1 12n1 10n1 8n1', '7n1 12n1 15n1 12n1 7n1 12n1 15n1 12n1 8n1 12n1 15n1 12n1 8n1 12n1 15n1 12n1', '19b4 22v12'],
  /** Thainyrkkeilyn pillin tapaan kiemurteleva sävel. */
  pipe: ['12n2 13n1 12n1 10n2 12v6 8n2 10n2', '7n2 8n1 7n1 4n2 7v10', '12n2 13n1 12n1 16n2 13n2 12v8', '10n1 12n1 10n1 8n1 7n2 8n2 4v8'],
};
/** Rummut kuudestoistaosina: k basso, s virveli, h haitsu, r ride, c crash, t tomit. */
const BEAT: Record<string, Record<string, string>> = {
  main: { k: 'x.x.x.x.x.x.x...', s: '....x.......x...', h: 'x...x...x...x...' },
  rock: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  gallop: { k: 'x.xxx.xxx.xxx.xx', s: '....x.......x...', r: 'x.x.x.x.x.x.x.x.' },
  double: { k: 'xxxxxxxxxxxxxxxx', s: '....x.......x...', r: 'x...x...x...x...' },
  thrash: { k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' },
  half: { k: 'x.....xx..x...x.', s: '........x.......', r: 'x...x...x...x...' },
  fill: { k: 'x...x...x...x...', s: 'x.xxx.xx........', t: '........xxxxxxxx' },
};
export type Part = { riff: string[]; bars: number; beat: string; lead?: string[]; twin?: boolean; pipe?: boolean };
export const SONG: Record<'drive' | 'fight', { bpm: number; parts: Part[] }> = {
  drive: { bpm: 140, parts: [
    { riff: RIFF.main, bars: 8, beat: 'main' }, { riff: RIFF.gallop, bars: 8, beat: 'gallop' }, { riff: RIFF.chorus, bars: 8, beat: 'rock', lead: LEAD.sing },
    { riff: RIFF.main, bars: 4, beat: 'main' }, { riff: RIFF.under, bars: 8, beat: 'double', lead: LEAD.solo }, { riff: RIFF.chorus, bars: 8, beat: 'rock', lead: LEAD.sing, twin: true }] },
  fight: { bpm: 184, parts: [
    { riff: RIFF.thrash, bars: 8, beat: 'thrash' }, { riff: RIFF.stomp, bars: 8, beat: 'half', lead: LEAD.pipe, pipe: true }, { riff: RIFF.thrash, bars: 4, beat: 'double' }, { riff: RIFF.thrash, bars: 4, beat: 'double', lead: LEAD.rage }] },
};
/** Latauksen ajaksi puhdas kitara: Em, C, Am, H7. */
const ARP = [[40, 52, 59, 64, 66, 67, 66, 64], [36, 48, 55, 64, 67, 71, 67, 64], [45, 57, 60, 64, 71, 64, 60, 57], [47, 57, 63, 66, 69, 66, 63, 57]];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const parse = (bar: string) => { let at = 0; return bar.split(' ').map((w) => { const m = /^(\d*)([a-z])(\d+)$/.exec(w)!, o = { at, n: Number(m[1]), how: m[2], len: Number(m[3]) }; at += o.len; return o; }); };
/** Terssiä ylempi ääni e-mollissa. */
const third = (n: number) => { const o = Math.floor(n / 12), i = MINOR.indexOf(n - o * 12); return i < 0 ? n + 3 : MINOR[(i + 2) % 7] + 12 * (o + (i > 4 ? 1 : 0)); };

/** Yksi soittokerta: hermostuttavan tasaisuuden välttämiseksi kohina on siemennetty. */
export class Kit {
  private cache = new Map<string, AudioBuffer>();
  private seed = 7;
  constructor(private rate: number) {}
  private rnd = () => { this.seed = (this.seed * 48271) % 2147483647; return (this.seed / 2147483647) * 2 - 1; };
  private make(key: string, dur: number, f: (d: Float32Array, sr: number) => void) {
    let b = this.cache.get(key);
    if (!b) { b = new AudioBuffer({ numberOfChannels: 1, length: Math.ceil(dur * this.rate), sampleRate: this.rate }); f(b.getChannelData(0), b.sampleRate); this.cache.set(key, b); }
    return b;
  }
  /** Näpätty kieli. damp 0–0.5 tummentaa, decay on vaimennus kierrosta kohti. */
  string(m: number, take: number, dur: number, damp: number, half: number) {
    return this.make(`g${m}/${take}/${dur}/${damp}/${half}`, dur, (d, sr) => {
      const N = sr / hz(m), D = N - damp, i0 = Math.floor(D), fr = D - i0, dec = 0.5 ** (N / (half * sr)), n = Math.ceil(N), pick = Math.max(1, Math.round(N * 0.14)), e = new Float32Array(n);
      let lp = 0; for (let i = 0; i < n; i++) { lp += (this.rnd() - lp) * 0.65; e[i] = lp; }
      const at = (i: number) => (i < 0 ? 0 : d[i]);
      for (let i = 0; i < d.length; i++) {
        const a = at(i - i0) * (1 - fr) + at(i - i0 - 1) * fr, b = at(i - i0 - 1) * (1 - fr) + at(i - i0 - 2) * fr;
        d[i] = (i < n ? e[i] - (i >= pick ? e[i - pick] : 0) : 0) + dec * (a * (1 - damp) + b * damp);
      }
    });
  }
  drum(k: string) {
    const noise = (d: Float32Array, sr: number, fn: (t: number, hp: number, lp: number) => number, cut = 0.5) => { let lp = 0; for (let i = 0; i < d.length; i++) { const w = this.rnd(); lp += (w - lp) * cut; d[i] = fn(i / sr, w - lp, lp); } };
    const ring = (t: number) => [2137, 3011, 4229, 5333, 6361].reduce((a, f) => a + Math.sign(Math.sin(6.2832 * f * t)), 0) / 5;
    switch (k[0]) {
      case 'k': return this.make('k', 0.3, (d, sr) => { let ph = 0; noise(d, sr, (t, hp) => { ph += (6.2832 * (50 + 130 * Math.exp(-t * 45))) / sr; return Math.sin(ph) * Math.exp(-t * 13) + hp * 0.7 * Math.exp(-t * 320) + Math.sin(6.2832 * 3400 * t) * 0.25 * Math.exp(-t * 260); }); });
      case 's': return this.make('s', 0.34, (d, sr) => noise(d, sr, (t, hp, lp) => Math.sin(6.2832 * (188 + 70 * Math.exp(-t * 60)) * t) * 0.65 * Math.exp(-t * 24) + (hp * 0.75 + lp * 0.5) * (0.8 * Math.exp(-t * 19) + 0.25 * Math.exp(-t * 9))));
      case 't': { const f = Number(k.slice(1)); return this.make(k, 0.42, (d, sr) => { let ph = 0; noise(d, sr, (t, hp) => { ph += (6.2832 * f * (1 + 0.6 * Math.exp(-t * 28))) / sr; return Math.sin(ph) * Math.exp(-t * 9) + hp * 0.3 * Math.exp(-t * 90); }); }); }
      case 'h': return this.make('h', 0.09, (d, sr) => noise(d, sr, (t, hp) => (hp * 0.8 + ring(t) * 0.12) * Math.exp(-t * 60), 0.8));
      case 'r': return this.make('r', 0.7, (d, sr) => noise(d, sr, (t, hp) => hp * (0.6 * Math.exp(-t * 40) + 0.16 * Math.exp(-t * 6)) + ring(t) * 0.13 * Math.exp(-t * 7), 0.8));
      default: return this.make('c', 2, (d, sr) => noise(d, sr, (t, hp) => (hp * 0.9 + ring(t) * 0.08) * (0.6 * Math.exp(-t * 7) + 0.4 * Math.exp(-t * 2.2)), 0.7));
    }
  }
}

const curve = (drive: number, bias = 0) => { const n = 2049, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * drive + bias) - Math.tanh(bias); return a; };

/** Päästää pelin väliin, kun työtä on tehty 3 ms, jottei kuva nyi musiikin valmistuessa. */
let mark = 0;
const breathe = async () => { if (performance.now() - mark > 3) { await new Promise((r) => setTimeout(r)); mark = performance.now(); } };
const TAIL = 2.5, LEAD_IN = 0.02, CHUNK = 40000;
/** Soittaa yhden osan (tai puhtaan kitaran, jos osaa ei anneta) OfflineAudioContextiin; loppuun jää soiva häntä. */
export async function take(part: Part | null, bpm: number, kit: Kit, rate: number): Promise<AudioBuffer> {
  const step = 60 / bpm / 4, bars = part?.bars ?? 8, lead0 = LEAD_IN;
  const c = new OfflineAudioContext(2, Math.ceil((bars * 16 * step + TAIL) * rate), rate);
  const gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const eq = (type: BiquadFilterType, f: number, to: AudioNode, q = 0.7, db = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; b.connect(to); return b; };
  const pan = (p: number, to: AudioNode) => { const s = c.createStereoPanner(); s.pan.value = p; s.connect(to); return s; };
  const out = gain(1, c.destination);
  // Huone: lyhyt kohinainen jälkikaiku virvelille, soololle ja puhtaalle kitaralle
  const ir = c.createBuffer(2, Math.ceil(c.sampleRate * 1.3), c.sampleRate);
  for (const ch of [0, 1]) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.45; d[i] = lp * Math.exp((-i / c.sampleRate) * 4.6); } }
  const conv = c.createConvolver(); conv.buffer = ir; conv.connect(eq('highpass', 220, out)); const room = gain(0.5, conv);
  const amp = (drive: number, to: AudioNode, bright = 0) => {
    const cab = eq('highpass', 85, eq('peaking', 125, eq('peaking', 480, eq('peaking', 2500, eq('lowpass', 5000 + bright, eq('lowpass', 6000 + bright, to, 0.6), 0.8), 0.9, 4), 0.9, -6), 0.9, 3));
    const sh = c.createWaveShaper(); sh.curve = curve(drive, 0.12); sh.oversample = '2x'; sh.connect(cab); return eq('highpass', 130, sh, 0.5);
  };
  const play = (b: AudioBuffer, t: number, dur: number, vol: number, to: AudioNode, bend?: (p: AudioParam) => void) => {
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; const t0 = Math.max(0, t + lead0), rel = 0.018;
    g.gain.setValueAtTime(vol, t0); g.gain.setValueAtTime(vol, t0 + Math.max(0.01, dur - rel)); g.gain.linearRampToValueAtTime(0, t0 + dur); bend?.(s.playbackRate); s.connect(g).connect(to); s.start(t0); s.stop(t0 + dur + 0.01);
  };

  if (!part) {
    const wet = gain(0.55, room), clean = [-0.45, 0.45].map((p) => pan(p, out)); clean.forEach((x) => x.connect(wet));
    for (let bar = 0; bar < bars; bar++) { await breathe(); ARP[bar % 4].forEach((m, i) => { const t = (bar * 16 + i * 2) * step; play(kit.string(m, i % 2, 2.4, 0.32, 0.55), t, i ? 1.5 : 2.3, i ? 0.34 : 0.42, clean[i % 2]); if (bar >= 4 && !(i % 4)) play(kit.drum('h'), t, 0.09, 0.07, out); }); }
    const sing = pan(0.1, out); sing.connect(wet); const lead = gain(0.16, amp(3, sing));
    ['r4 7v12', '3n4 0v12', '5n4 7n4 8v8', '7v8 11n8'].forEach((b, i) => { for (const o of parse(b)) if (o.how !== 'r') play(kit.string(64 + o.n, 9, 3, 0.12, 1.4), ((i + 4) * 16 + o.at) * step, o.len * step, 1, lead); });
  } else {
    const guitars = [-0.85, 0.85].map((p, i) => gain(0.6, amp(i ? 13 : 15, gain(0.33, pan(p, out)), i * 300)));
    const bassOut = gain(0.62, out), bs = c.createWaveShaper(); bs.curve = curve(2.6); bs.connect(eq('lowpass', 2200, bassOut)); const bass = gain(0.75, eq('peaking', 90, bs, 0.8, 4));
    const drums = gain(0.95, out), snare = gain(1, drums); snare.connect(gain(0.5, room));
    const solo = [-0.18, 0.3].map((p) => { const s = pan(p, out), d = c.createDelay(1), fb = gain(0.28, d); d.delayTime.value = step * 3; d.connect(fb); const send = gain(0.22, d); s.connect(send); d.connect(pan(-p * 2, out)); s.connect(gain(0.35, room)); return gain(0.8, amp(9, gain(part.twin ? 0.58 : 0.72, s), 600)); });
    const pipe = gain(0.36, eq('bandpass', 1500, out, 0.6)); pipe.connect(gain(0.8, room));
    let wob = 3;
    const human = () => { wob = (wob * 16807) % 2147483647; return (wob / 2147483647 - 0.5) * 0.007; };
    {
      for (let b = 0; b < part.bars; b++) {
        const T = b * 16 * step;
        for (const o of parse(part.riff[b % part.riff.length])) {
          if (o.how === 'r') continue;
          await breathe();
          const t = T + o.at * step, mute = o.how === 'm', dur = o.len * step * (mute ? 0.92 : 0.98), root = 40 + o.n;
          guitars.forEach((g, side) => { const tt = t + human(); for (const [k, up] of (mute ? [0, 7] : [0, 7, 12]).entries()) play(kit.string(root + up, side, mute ? 0.4 : 1.4, mute ? 0.48 : 0.2, mute ? 0.07 : 0.9), tt + k * 0.0015, dur, mute ? 0.85 : 0.6, g); });
          play(kit.string(root - 12, 5, 1.2, 0.4, mute ? 0.22 : 0.8), t, dur, 0.9, bass);
        }
        const last = b === part.bars - 1, beat = BEAT[last ? 'fill' : part.beat];
        for (const [k, pat] of Object.entries(beat)) for (let i = 0; i < 16; i++) if (pat[i] === 'x') {
          await breathe();
          const t = T + i * step, name = k === 't' ? `t${i < 11 ? 170 : i < 14 ? 125 : 88}` : k, fast = part.beat === 'double' && k === 'k' && i % 2;
          play(kit.drum(name), t + (k === 'k' ? 0 : human() * 0.5), kit.drum(name).duration, { k: fast ? 0.62 : 0.85, s: 0.8, t: 0.75, h: i % 4 ? 0.16 : 0.24, r: 0.24, c: 0.4 }[k]!, k === 's' || k === 't' ? snare : drums);
        }
        if (b % 4 === 0) play(kit.drum('c'), T, 2, 0.36, drums);
        if (part.lead) for (const o of parse(part.lead[b % part.lead.length])) {
          if (o.how === 'r') continue;
          await breathe();
          const t = T + o.at * step, dur = o.len * step;
          if (part.pipe) {
            const s = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(), f = hz(76 + o.n), t0 = t + lead0; s.type = 'sawtooth'; s.frequency.setValueAtTime(f * 0.94, t0); s.frequency.exponentialRampToValueAtTime(f, t0 + 0.05);
            v.frequency.value = 6.5; vg.gain.value = o.how === 'v' ? f * 0.022 : 0; v.connect(vg).connect(s.frequency); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + 0.02); g.gain.setValueAtTime(1, t0 + dur - 0.03); g.gain.linearRampToValueAtTime(0, t0 + dur);
            s.connect(g).connect(pipe); s.start(t0); v.start(t0); s.stop(t0 + dur); v.stop(t0 + dur); continue;
          }
          const bend = (p: AudioParam) => {
            const t0 = t + lead0; if (o.how === 'b') { p.setValueAtTime(2 ** (-2 / 12), t0); p.linearRampToValueAtTime(1, t0 + Math.min(0.16, dur * 0.5)); }
            if (o.how === 'v') for (let q = 0; q * 0.02 < dur; q++) p.setValueAtTime(1 + Math.sin(q * 0.02 * 37) * 0.011 * Math.min(1, q * 0.09), t0 + q * 0.02);
          };
          [o.n, ...(part.twin ? [third(o.n)] : [])].forEach((n, k) => play(kit.string(64 + n, 8 + k, 2.2, 0.06, 2.4), t + k * 0.004, dur, part.twin ? 0.8 : 1, solo[k], bend));
        }
      }
    }
  }
  return c.startRendering();
}

/** Koko kappale osa kerrallaan saumattomaksi silmukaksi. */
export async function record(track: Track, rate: number): Promise<AudioBuffer> {
  // 32 kHz riittää säröiselle äänelle ja puolittaa työn; vanha Safari vaatii laitteen oman taajuuden
  let sr = 32000; try { new OfflineAudioContext(1, 1, sr); } catch { sr = rate; }
  const bpm = track === 'calm' ? 96 : SONG[track].bpm, parts: (Part | null)[] = track === 'calm' ? [null] : SONG[track].parts, bar = (240 / bpm) * sr, kit = new Kit(sr);
  const n = Math.round(parts.reduce((a, p) => a + (p?.bars ?? 8), 0) * bar), loop = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr }), skip = Math.round(LEAD_IN * sr);
  let bar0 = 0, sum = 0;
  for (const p of parts) {
    const raw = await take(p, bpm, kit, sr), off = Math.round(bar0 * bar);
    // Osan soiva häntä jatkuu seuraavan osan päälle ja viimeisen osan häntä kappaleen alkuun
    for (const ch of [0, 1]) { const a = raw.getChannelData(ch), d = loop.getChannelData(ch); for (let i0 = skip; i0 < a.length; i0 += CHUNK) { await breathe(); for (let i = i0, e = Math.min(a.length, i0 + CHUNK); i < e; i++) d[(off + i - skip) % n] += a[i]; } }
    bar0 += p?.bars ?? 8;
  }
  for (const ch of [0, 1]) { const d = loop.getChannelData(ch); for (let i0 = 0; i0 < n; i0 += CHUNK) { await breathe(); for (let i = i0, e = Math.min(n, i0 + CHUNK); i < e; i++) sum += d[i] * d[i]; } }
  // Kaikki kappaleet samalle voimakkuudelle, huiput pehmeästi pyöristäen
  const k = (track === 'calm' ? 0.1 : 0.17) / Math.sqrt(sum / (2 * n));
  for (const ch of [0, 1]) { const d = loop.getChannelData(ch); for (let i0 = 0; i0 < n; i0 += CHUNK) { await breathe(); for (let i = i0, e = Math.min(n, i0 + CHUNK); i < e; i++) d[i] = Math.tanh(d[i] * k * 1.1) / 1.1; } }
  return loop;
}

/** Vaihtaa kappaletta pehmeästi. Ajomusiikki jatkuu siitä, mihin se jäi. */
export class Band {
  readonly tapes = new Map<Track, AudioBuffer>();
  now: Track | null = null;
  private busy: Track | null = null;
  private live: { track: Track; s: AudioBufferSourceNode; g: GainNode; t0: number } | null = null;
  private left = new Map<Track, number>();
  private failed = false;
  constructor(private c: AudioContext, private to: AudioNode) {}
  /** Kappaletta valmistellaan parhaillaan. */
  get loading() { return this.busy !== null; }

  play(want: Track | null) {
    this.now = want;
    if (want && !this.busy && !this.failed) { const next = [want, 'drive', 'calm', 'fight'].find((t) => !this.tapes.has(t as Track)) as Track | undefined; if (next) this.load(next); }
    if ((this.live?.track ?? null) === want) return;
    const t = this.c.currentTime;
    if (this.live) {
      const { track, s, g, t0 } = this.live, d = s.buffer!.duration; if (track === 'drive') this.left.set(track, (((t - t0) % d) + d) % d);
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.09); s.stop(t + 0.7); this.live = null;
    }
    const tape = want && this.tapes.get(want); if (!want || !tape) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(), at = this.left.get(want) ?? 0; s.buffer = tape; s.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (want === 'fight' ? 0.03 : 0.5)); s.connect(g).connect(this.to); s.start(t, at); this.live = { track: want, s, g, t0: t - at };
  }
  private load(track: Track) {
    this.busy = track;
    record(track, this.c.sampleRate).then((b) => { this.tapes.set(track, b); }, (e) => { this.failed = true; console.warn('Musiikkia ei voitu tehdä', e); }).finally(() => { this.busy = null; });
  }
}

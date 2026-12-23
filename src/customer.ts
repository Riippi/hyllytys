/** Asiakas, joka tulee kysymään kesken hyllytyksen. */
import type { Look, Pose } from './fighter';
import { BRAWL, pose } from './fighter';

export interface Question { q: string; right: string; wrong: string[]; good: string; bad: string }
interface Info { id: string; price: string; row: number }

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const ROWS = ['Ylimmällä', 'Keskimmäisellä', 'Alimmalla'];

/** Hinnan ja paikan näkee hyllystä, loput ovat yleissivistystä. */
export function question(shelf: Info[], today: string, expired: string, fresh: string): Question {
  const p = pick(shelf), old = Math.random() < 0.5, prices = [...new Set(shelf.map((s) => s.price))].filter((x) => x !== p.price).sort(() => Math.random() - 0.5);
  return pick<() => Question>([
    () => ({ q: `Paljonko ${p.id} maksaa?`, right: `${p.price} €`, wrong: prices.slice(0, 2).map((x) => `${x} €`), good: 'Kiitos, otan kaksi!', bad: 'Kassalla selvisi eri hinta.' }),
    () => ({ q: `Millä hyllyllä on ${p.id}?`, right: `${ROWS[p.row]} hyllyllä`, wrong: ROWS.filter((_, i) => i !== p.row).map((r) => `${r} hyllyllä`), good: 'Siinähän se, nenän edessä!', bad: 'Eihän se siellä ole.' }),
    () => ({ q: 'Missä on maito?', right: 'Maitokaapissa, seuraa kylmää ilmaa', wrong: ['Tässä, sen nimi on Vichy', 'Maito lopetettiin, ota Jaffaa'], good: 'Kiitos, löytyi!', bad: 'Asiakas maistoi ja palasi.' }),
    () => ({ q: `Tässä lukee ${old ? expired : fresh} Kelpaako tämä vielä?`, right: old ? 'Ei enää, otan sen pois' : 'Kelpaa hyvin', wrong: old ? ['Kelpaa hyvin', 'Raaputa päiväys pois'] : ['Ei enää, otan sen pois', 'Vain, jos juot sen heti'], good: 'Hyvä, että kysyin.', bad: `Tänään on ${today} Asiakas osasi laskea.` }),
    () => ({ q: 'Paljonko tölkistä saa panttia?', right: '15 senttiä', wrong: ['40 senttiä', 'Euron'], good: 'Sillähän rikastuu!', bad: 'Pulloautomaatti oli eri mieltä.' }),
    () => ({ q: 'Voinko maksaa nämä sinulle?', right: 'Kassat ovat oven luona', wrong: ['Voit, vain käteinen käy', 'Otan maksun Jaffana'], good: 'Ai, luulin sinua myyjäksi.', bad: 'Vartija tuli juttelemaan.' }),
  ])();
}

const LOOKS: Look[] = [
  { skin: 0xe6b896, top: 0x7b4b8a, legs: 0x3b3f52, shoes: 0x4a3526, hair: 0xd8d6d0, belly: 0.15, tall: 0.94 },
  { skin: 0xc98f68, top: 0x2f7d6b, legs: 0x4a5568, shoes: 0xe9e9e4, hair: 0x20180f, belly: 0, tall: 1 },
  { skin: 0xe2ad88, top: 0xc9574a, legs: 0x2f3a4a, shoes: 0x33261c, hair: 0x8a5a2c, cap: 0x23282e, beard: true, belly: 0.35, tall: 1.02 },
];
export const customerLook = () => pick(LOOKS);

/** Kävely sisään ja kysyvä käsi. */
export function customerPose(t: number, walking: boolean): Pose {
  const w = walking ? Math.sin(t * 9) * 0.45 : 0;
  return pose(BRAWL, { yaw: 0, twist: 0, lean: 0, head: walking ? 0 : Math.sin(t * 2) * 0.06, aL: [-w * 0.7, -0.1, 0.25], aR: walking ? [w * 0.7, 0.1, 0.25] : [0.75, 0.15, 1.1 + Math.sin(t * 4) * 0.15], lL: [w, 0, Math.max(0, -w) + 0.05], lR: [-w, 0, Math.max(0, w) + 0.05] });
}

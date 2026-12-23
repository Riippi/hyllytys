/** Sähköauto: 3D-malli ja ajofysiikka. Malli katsoo -z-suuntaan. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREA, type CityMap } from './map';
import { canvasTex } from './city';

const L = 2.29, AXLE = 1.385, WHEEL_R = 0.37;

/** Sivuprofiili (z, y) -> kappale, jota kavennetaan keulaa, perää ja kattoa kohti. */
function loft(s: THREE.Shape, width: number, bevel: number, nose: number, tail: number, tumble: (y: number) => number) {
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, steps: 1, curveSegments: 10, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - (p.getZ(i) < 0 ? nose : tail) * Math.abs(p.getZ(i) / L) ** 4) * tumble(p.getY(i)));
  return toCreasedNormals(g, 0.6);
}

export function carModel(env: THREE.Texture) {
  const car = new THREE.Group();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ envMap: env, ...o });
  const blue = std({ color: 0x101f7d, metalness: 0.5, roughness: 0.3, envMapIntensity: 0.75 });
  const glass = std({ color: 0x0a0c10, metalness: 0.2, roughness: 0.12, envMapIntensity: 0.45 });
  const black = std({ color: 0x16181b, metalness: 0, roughness: 0.75, envMapIntensity: 0.4 });
  const roofM = std({ color: 0x08090b, metalness: 0.2, roughness: 0.25, envMapIntensity: 0.4 });
  const silver = std({ color: 0xc9ccd0, metalness: 0.9, roughness: 0.3 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x4a0008, emissive: 0xd80014, emissiveIntensity: 1 });
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 1.6 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; car.add(o); return o;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  const body = new THREE.Shape();
  body.moveTo(-2.12, 0.27);
  for (const c of [-AXLE, AXLE]) { body.lineTo(c - 0.45, 0.27); body.absarc(c, 0.36, 0.46, Math.PI + 0.2, -0.2, true); }
  body.lineTo(2.1, 0.3); body.lineTo(2.26, 0.48); body.lineTo(2.29, 0.78); body.lineTo(2.2, 1.0); body.lineTo(2.27, 1.13);
  body.lineTo(2.1, 1.15); body.lineTo(1.5, 1.09); body.lineTo(-0.9, 1.04); body.quadraticCurveTo(-1.75, 0.98, -2.12, 0.8);
  body.quadraticCurveTo(-2.3, 0.66, -2.27, 0.45); body.closePath();
  add(loft(body, 1.87, 0.08, 0.12, 0.035, (y) => 1 - Math.max(0, y - 0.75) * 0.12), blue);

  const cabin = new THREE.Shape();
  cabin.moveTo(-1.12, 1.02); cabin.quadraticCurveTo(-0.55, 1.42, -0.15, 1.53); cabin.quadraticCurveTo(0.35, 1.64, 0.95, 1.56);
  cabin.quadraticCurveTo(1.55, 1.44, 2.12, 1.14); cabin.lineTo(2.0, 1.02); cabin.closePath();
  const tum = (y: number) => 1 - Math.max(0, y - 1.0) * 0.36;
  add(loft(cabin, 1.74, 0.05, 0.06, 0.1, tum), glass);
  const roof = new THREE.Shape();
  roof.moveTo(-0.3, 1.5); roof.quadraticCurveTo(0.35, 1.68, 1.0, 1.575); roof.lineTo(1.0, 1.52); roof.quadraticCurveTo(0.35, 1.58, -0.3, 1.46); roof.closePath();
  add(loft(roof, 1.68, 0.02, 0.04, 0.04, tum), roofM);
  for (const s of [-1, 1]) { // hopeinen kattolista, peilit, helmat, ikkunoiden pilarit
    const curve = new THREE.CatmullRomCurve3([[-0.95, 1.14], [-0.2, 1.51], [0.4, 1.59], [1.05, 1.52], [1.95, 1.2]].map(([z, y]) => new THREE.Vector3(s * 0.87 * tum(y), y, z)));
    add(new THREE.TubeGeometry(curve, 20, 0.022, 5), silver);
    add(box(0.2, 0.13, 0.12), blue, s * 0.98, 1.1, -0.72);
    add(box(0.05, 0.14, 1.9), black, s * 0.905, 0.32, 0);
    add(box(0.03, 0.42, 0.07), black, s * 0.8, 1.25, 0.32).rotation.z = s * 0.3;
  }

  const arch = new THREE.TorusGeometry(0.455, 0.05, 6, 24, Math.PI + 0.5).rotateZ(-0.25).rotateY(Math.PI / 2), liner = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 20).rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) for (const z of [-AXLE, AXLE]) { add(arch, black, s * 0.895, 0.36, z); add(liner, black, s * 0.6, 0.4, z); }

  // Perä: valokaista, merkki, puskuri, kilpi
  const taillight = add(box(1.62, 0.035, 0.04), tail, 0, 0.93, 2.235);
  for (const s of [-1, 1]) {
    add(box(0.3, 0.09, 0.06), tail, s * 0.71, 0.905, 2.215, s * 0.14);
    add(box(0.07, 0.14, 0.03), tail, s * 0.72, 0.55, 2.3);
    add(box(0.42, 0.06, 0.05), head, s * 0.62, 0.76, -2.12, -s * 0.28);
  }
  add(box(1.6, 0.34, 0.1), black, 0, 0.47, 2.25);
  add(box(1.44, 0.035, 0.2), roofM, 0, 1.165, 2.19);
  add(box(1.5, 0.26, 0.1), black, 0, 0.42, -2.24);
  add(box(1.0, 0.02, 0.05), head, 0, 0.79, -2.17);
  const decal = (w: number, h: number, t: THREE.Texture, y: number, z: number, ry = 0) => {
    const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5 }), 0, y, z, ry); m.castShadow = false;
  };
  const badge = canvasTex(128, 128, (c) => {
    c.strokeStyle = '#eef1f4'; c.fillStyle = '#10141c'; c.lineWidth = 9; c.lineJoin = 'miter';
    c.beginPath(); c.arc(64, 64, 57, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(42, 14); c.lineTo(64, 58); c.lineTo(86, 14); c.stroke();
    c.beginPath(); c.moveTo(17, 40); c.lineTo(43, 104); c.lineTo(64, 66); c.lineTo(85, 104); c.lineTo(111, 40); c.stroke();
  });
  decal(0.2, 0.2, badge, 0.92, 2.27); decal(0.17, 0.17, badge, 0.8, -2.215, Math.PI);
  decal(0.3, 0.075, canvasTex(256, 64, (c) => { c.fillStyle = '#05070c'; c.font = 'italic 900 58px sans-serif'; c.textAlign = 'center'; c.fillText('GTX', 128, 54); }), 0.76, 2.305);
  const plate = canvasTex(512, 116, (c) => {
    c.fillStyle = '#f7f7f3'; c.fillRect(0, 0, 512, 116); c.fillStyle = '#1c4fb0'; c.fillRect(0, 0, 52, 116);
    c.fillStyle = '#fff'; c.font = '700 26px sans-serif'; c.fillText('FIN', 5, 100);
    c.fillStyle = '#111'; c.font = '700 92px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.fillText('JAF-836', 282, 92);
  });
  decal(0.52, 0.118, plate, 0.52, 2.305); decal(0.52, 0.118, plate, 0.42, -2.295, Math.PI);

  // Pyörät
  const tyre = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.25, 24).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.265, 0.265, 0.255, 20).rotateZ(Math.PI / 2);
  const spoke = box(0.262, 0.05, 0.48);
  const tyreM = std({ color: 0x101112, roughness: 0.9 });
  const wheels = [[-1, -AXLE], [1, -AXLE], [-1, AXLE], [1, AXLE]].map(([s, z]) => {
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(s * 0.79, WHEEL_R, z);
    const t = new THREE.Mesh(tyre, tyreM); t.castShadow = true;
    spin.add(t, new THREE.Mesh(rim, black));
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(spoke, silver); m.rotation.x = (i * Math.PI) / 5; spin.add(m); }
    steer.add(spin); car.add(steer);
    return { steer, spin, front: z < 0 };
  });
  return { group: car, wheels, tail, taillight };
}

export interface Input { throttle: number; brake: number; steer: number; hand: boolean }

/** Ajotuntuma (m/s² ja 1/s): tarkoituksella oikeaa autoa terävämpi. */
const ACCEL = 9.5, BRAKE = 27, HANDBRAKE = 12, GRIP = 17, STEER_RATE = 13, MAX_STEER = 0.68;
const MASS = 2230, POWER = 420_000;
export const BATTERY_KWH = 77;
/** Kulutuksen pelikerroin: oikealla kulutuksella akku ei ehtisi tyhjentyä kaupungissa. */
const DRAIN = 3.2;

export class Car {
  x = 0; z = 0; yaw = 0; vx = 0; vz = 0; steer = 0;
  kwh = BATTERY_KWH * 0.38;
  km = 0; bumps = 0; impact = 0;
  braking = false; power = 0;
  /** Renkaiden luisto 0–1 ääntä varten. */
  slip = 0;
  surface: 'road' | 'soft' | 'water' = 'road';
  private safe = { x: 0, z: 0, yaw: 0 };

  constructor(private map: CityMap) {}
  get fx() { return -Math.sin(this.yaw); }
  get fz() { return -Math.cos(this.yaw); }
  /** Nopeus eteenpäin, m/s (peruuttaessa negatiivinen). */
  get speed() { return this.vx * this.fx + this.vz * this.fz; }
  get soc() { return this.kwh / BATTERY_KWH; }

  place(x: number, z: number, yaw?: number) {
    const h = this.map.nearestRoad(x, z, 300, { main: true });
    if (h) {
      x = h.x; z = h.z;
      const s = h.seg, along = Math.atan2(-(s.bx - s.ax), -(s.bz - s.az));
      yaw = yaw !== undefined && !s.road.oneway && Math.cos(yaw - along) < 0 ? along + Math.PI : along;
      const off = s.road.oneway || s.road.w < 5.5 ? 0 : s.road.w / 4; // oikealle kaistalle
      x += Math.cos(yaw) * off; z -= Math.sin(yaw) * off;
    }
    this.x = x; this.z = z; this.yaw = yaw ?? 0; this.vx = this.vz = this.steer = 0;
    this.safe = { x, z, yaw: this.yaw };
  }
  /** Takaisin viimeiseen kohtaan tiellä; turn kääntää auton ympäri. */
  rescue(turn = false) { this.place(this.safe.x, this.safe.z, this.safe.yaw + (turn ? Math.PI : 0)); }

  /** Toinen auto työntää pelaajaa, mutta ei seinän läpi. */
  shove(dx: number, dz: number) { if (!this.map.crossesWall(this.x, this.z, this.x + dx, this.z + dz)) { this.x += dx; this.z += dz; } }

  step(dt: number, inp: Input) {
    const map = this.map;
    const road = map.nearestRoad(this.x, this.z, 12);
    if (road && road.d < road.seg.road.w / 2 + 0.8) {
      this.surface = 'road';
      const [bx0, bz0, bx1, bz1] = map.box, m = 25;
      if (road.seg.road.main && this.x > bx0 + m && this.x < bx1 - m && this.z > bz0 + m && this.z < bz1 - m) this.safe = { x: this.x, z: this.z, yaw: this.yaw };
    } else if (map.inArea(this.x, this.z, AREA.WATER)) this.surface = 'water';
    else this.surface = map.inArea(this.x, this.z, AREA.PARKING) || map.inArea(this.x, this.z, AREA.INDUSTRIAL) ? 'road' : 'soft';
    const soft = this.surface !== 'road';

    let f = this.speed, side = this.vx * Math.cos(this.yaw) - this.vz * Math.sin(this.yaw);
    const v = Math.abs(f);
    // Voimat (m/s²)
    let drive = 0, brake = 0;
    if (inp.throttle > 0) { if (f < -0.5) brake = BRAKE; else drive = inp.throttle * Math.min(ACCEL, POWER / (MASS * Math.max(v, 5))); }
    if (inp.brake > 0) { if (f > 0.5) brake = BRAKE * inp.brake; else if (f > -8) drive = -3 * inp.brake; }
    if (soft) drive *= 0.6;
    if (f > 50 && drive > 0) drive = 0;
    const coast = !inp.throttle && !inp.brake && v > 0.3;
    const roll = 0.11 + (0.42 * v * v) / MASS + (soft ? 0.35 * v * 0.4 : 0);
    const regen = coast ? 1.5 : 0;
    this.braking = brake > 0 || inp.hand;
    let slow = (v > 0.02 ? roll : 0) + brake + regen + (inp.hand ? HANDBRAKE : 0);
    f += drive * dt;
    f = Math.abs(f) <= slow * dt && !drive ? 0 : f - Math.sign(f) * slow * dt;

    // Energia: vetoteho + rengas- ja ilmanvastus jo mukana nopeudessa; jarrutus palauttaa 65 %
    const out = (Math.abs(drive) * MASS * v) / 0.88 / 1000;
    const back = (brake * 0.18 + regen) * MASS * v * 0.65 / 1000;
    this.power = out - back;
    this.kwh = Math.min(BATTERY_KWH, Math.max(0, this.kwh - (this.power * DRAIN * dt) / 3600));

    // Ohjaus: kääntökulma rajataan sivuttaiskiihtyvyyden mukaan
    const grip = soft ? GRIP * 0.55 : GRIP, max = Math.min(MAX_STEER, Math.atan((grip * 2.77) / Math.max(v * v, 1)) * 1.05);
    this.steer += (inp.steer * max - this.steer) * Math.min(1, dt * STEER_RATE);
    this.yaw += ((f / 2.77) * Math.tan(this.steer) * (inp.hand && v > 5 ? 1.5 : 1)) * dt;
    const target = Math.min(1, Math.abs(side) / 6 + (this.braking && v > 9 ? 0.45 : 0) + (v > 15 ? Math.max(0, Math.abs(inp.steer) - 0.5) * 0.7 : 0));
    this.slip += (target - this.slip) * Math.min(1, dt * 12);
    side *= Math.exp(-(inp.hand ? 1.8 : soft ? 7 : 14) * dt);
    // Säilytä liikemäärän suunta käännöksessä: osa nopeudesta muuttuu sivuluisuksi
    if (inp.hand && v > 5) side += f * Math.tan(this.steer) * 0.9 * dt * 2;
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    this.vx = -sn * f + cs * side; this.vz = -cs * f - sn * side;
    const x0 = this.x, z0 = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.km += (Math.hypot(this.vx, this.vz) * dt) / 1000;

    // Törmäykset: kolme ympyrää auton pituudella
    for (const o of [1.35, 0, -1.35]) {
      const p = map.pushOut(this.x + this.fx * o, this.z + this.fz * o, 0.95);
      if (!p) continue;
      const l = Math.hypot(p.x, p.z);
      if (l < 1e-5) continue;
      this.x += p.x; this.z += p.z;
      const nx = p.x / l, nz = p.z / l, into = this.vx * nx + this.vz * nz;
      this.yaw += Math.sign(o) * (nx * cs - nz * sn) * -0.02 * Math.min(1, v / 5);
      if (into < 0) {
        this.vx -= nx * into * 1.25; this.vz -= nz * into * 1.25;
        if (into < -4) { this.bumps++; this.impact = Math.min(1, -into / 15); }
      }
    }
    if (map.crossesWall(x0, z0, this.x, this.z)) { this.x = x0; this.z = z0; this.vx *= -0.2; this.vz *= -0.2; }
  }
}

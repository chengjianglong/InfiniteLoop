import * as THREE from 'three';
import { ITEMS, N_ITEMS, TASKS } from '../catalog';
import { FLEET } from '../config';
import type { Fleet } from '../sim/fleet';
import { workSeconds } from '../sim/outcome';
import type { Thing } from '../sim/station';
import { box, lathe, merge, tint } from './geo';
import {
  BALL_RADIUS, BOTTLE_HEIGHT, BOX_HEIGHT, chops, CUBE_SIZE, DIM, endSlot, floorSpot, glassSlot, GRIP, GRIP_FLAT, GRIP_RACK,
  KIT, openness, rackSlide, SHAFT_LENGTH, startSlot, usesKnife, VARIANT,
} from './pose';

const N = FLEET.size;
const Y = DIM.counterY;
const FLAT = new THREE.Quaternion();
const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
/** Plates and bowls stand on edge in the rack; glasses and cups go upside down. */
const RACKED = [euler(0, 0, Math.PI / 2 - 0.16), euler(0, 0, Math.PI / 2 + 0.35), euler(Math.PI, 0, 0.08), euler(Math.PI, 0, 0.1)];
/** Lift from the slot so a rotated dish rests on the wires instead of passing through them. */
const RACK_LIFT = [0.105, 0.08, 0.13, 0.085];
const RINSE = euler(0.55, 0, -0.35);
const TIPPED = euler(0.5, 0.4, 0.55);
const POURING = euler(0, 0, 1.85);
const LEANING = euler(0.25, 0, 0.3);
const WHITE = new THREE.Color(1, 1, 1);
const SOILED = new THREE.Color('#8a6f50');
const SPOILED = new THREE.Color(0.55, 0.45, 0.4);

const sphere = (r: number, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(r, 14, 10).translate(x, y, z);
const can = (r: number, h: number, y = 0, sides = 16) => new THREE.CylinderGeometry(r, r, h, sides).translate(0, y + h / 2, 0);

/** A puzzle cube with nine stickers a side, solved or scrambled. */
function cube(size: number, n: number, solved: boolean): THREE.BufferGeometry {
  const colors = [0xc62828, 0xe8782a, 0xf5f5f5, 0xf2c81e, 0x1f7a3f, 0x1d4fb8];
  const parts = [tint(box(size, size, size, 0, size / 2, 0), 0x111315)];
  const cell = size / n;
  let k = 5;
  for (let face = 0; face < 6; face++)
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        k = (k * 73 + 41) % 1009;
        const u = (a - (n - 1) / 2) * cell, v = (b - (n - 1) / 2) * cell, e = (size / 2 + 0.0006) * (face % 2 ? -1 : 1), s = cell * 0.86;
        const g = face < 2 ? box(0.001, s, s, e, u, v) : face < 4 ? box(s, 0.001, s, u, e, v) : box(s, s, 0.001, u, v, e);
        parts.push(tint(g.translate(0, size / 2, 0), colors[solved ? face : k % 6]));
      }
  return merge(parts);
}
function gear(r: number, h: number, teeth: number, color: number): THREE.BufferGeometry {
  return merge([tint(can(r * 0.86, h, 0, 24), color), tint(can(r * 0.35, h * 1.5, 0), 0x6b737a),
    ...Array.from({ length: teeth }, (_, k) => tint(box(r * 0.22, h, r * 0.2, r * 0.9, h / 2, 0).rotateY((k / teeth) * Math.PI * 2), color))]);
}
const pieces = (color: number, inside: number, r: number) => merge(Array.from({ length: 7 }, (_, k) => {
  const a = k * 2.4, d = 0.016 * Math.sqrt(k);
  return tint(new THREE.CylinderGeometry(r, r, 0.009, 10).rotateX(0.4 * Math.sin(k * 3)).translate(Math.cos(a) * d * 1.6, 0.008 + (k % 3) * 0.006, Math.sin(a) * d * 1.6), k % 2 ? color : inside);
}));
const bottle = (glass: number, label: number) => merge([
  tint(lathe([[0, 0], [0.032, 0], [0.034, 0.01], [0.034, 0.125], [0.013, 0.17], [0.013, BOTTLE_HEIGHT], [0, BOTTLE_HEIGHT]], 16), glass),
  tint(can(0.0348, 0.06, 0.04), label)]);
const carton = (color: number) => merge([tint(box(0.065, 0.16, 0.065, 0, 0.08, 0), color), tint(box(0.066, 0.05, 0.066, 0, 0.08, 0), 0xffffff), tint(box(0.065, 0.03, 0.02, 0, 0.175, 0), color), tint(can(0.012, 0.04, 0.19), 0xffffff)]);
const crate = (w: number, h: number, d: number, color: number) => merge([tint(box(w, h, d, 0, h / 2, 0), color), tint(box(0.03, h + 0.001, d + 0.001, 0, h / 2, 0), 0xe6d3ae), tint(box(0.05, 0.04, 0.001, w * 0.27, h * 0.6, d / 2 + 0.001), 0xffffff)]);
const garment = (color: number, trim: number) => merge([tint(box(0.21, 0.034, 0.19, 0, 0.018, 0), color), tint(box(0.07, 0.036, 0.03, 0, 0.018, -0.08), trim), tint(box(0.212, 0.004, 0.192, 0, 0.018, 0), trim)]);
const pen = (body: number, tip: number, r: number) => merge([tint(can(r, 0.13, 0.025, 10), body), tint(new THREE.ConeGeometry(r, 0.025, 10).rotateX(Math.PI).translate(0, 0.0125, 0), tip)]);
/** A vessel with liquid in it. */
const vessel = (profile: [number, number][], level: [number, number][], liquid: number) => merge([tint(lathe(profile, 16), 0xe3eef2), tint(lathe(level, 16), liquid)]);

interface Look {
  shape: THREE.BufferGeometry;
  /** Shape once the work is done, if it changes. */
  worked?: THREE.BufferGeometry;
}

/** One entry per item in the catalogue, in the same order. */
function looks(): Look[] {
  const c = (g: THREE.BufferGeometry, color: number): Look => ({ shape: tint(g, color) });
  const weld = (g: THREE.BufferGeometry, seam: THREE.BufferGeometry): Look => ({ shape: g, worked: merge([g.clone(), tint(seam, 0xd9791c)]) });
  const beaker: [number, number][] = [[0, 0], [0.034, 0], [0.036, 0.09], [0.034, 0.09], [0.032, 0.004]];
  const flask: [number, number][] = [[0, 0], [0.042, 0], [0.044, 0.01], [0.014, 0.09], [0.014, 0.135], [0.012, 0.135], [0.012, 0.09]];
  const tubeShape: [number, number][] = [[0, 0], [0.008, 0.003], [0.011, 0.012], [0.011, 0.13], [0.0095, 0.13], [0.0095, 0.02]];
  const chem = (p: [number, number][], l: [number, number][], a: number, b: number): Look => ({ shape: vessel(p, l, a), worked: vessel(p, l, b) });
  const list: Look[] = [
    c(lathe([[0, 0.004], [0.06, 0.004], [0.072, 0.012], [0.104, 0.02], [0.105, 0.024], [0.07, 0.017], [0, 0.009]], 24), 0xf4f3ef),
    c(lathe([[0, 0.003], [0.035, 0.003], [0.062, 0.03], [0.077, 0.07], [0.073, 0.07], [0.057, 0.033], [0, 0.01]], 20), 0x8fa0b3),
    c(lathe([[0, 0.004], [0.028, 0.004], [0.036, 0.125], [0.033, 0.125], [0.026, 0.012], [0, 0.012]], 14), 0xd8e8ee),
    c(merge([lathe([[0, 0.003], [0.026, 0.003], [0.038, 0.03], [0.041, 0.075], [0.038, 0.075], [0.033, 0.03], [0, 0.01]], 16), new THREE.TorusGeometry(0.02, 0.005, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.039, 0.042, 0)]), 0xece4d6),
    // Toys: block, bear, car.
    { shape: merge([tint(box(0.055, 0.055, 0.055, 0, 0.0275, 0), 0xd9413a), tint(box(0.04, 0.04, 0.057, 0, 0.0275, 0), 0xf6c945)]) },
    { shape: merge([tint(sphere(0.038, 0, 0.036, 0), 0x9a6a3f), tint(sphere(0.028, 0, 0.09, 0), 0x9a6a3f), ...[-1, 1].map((k) => tint(sphere(0.011, k * 0.022, 0.114, 0), 0x7a4f2c)), tint(sphere(0.012, 0, 0.085, 0.022), 0xe2c39c)]) },
    { shape: merge([tint(box(0.1, 0.028, 0.05, 0, 0.026, 0), 0x2b7bd0), tint(box(0.05, 0.022, 0.044, -0.006, 0.05, 0), 0xcfe4f5), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => tint(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 12).rotateX(Math.PI / 2).translate(x * 0.03, 0.013, z * 0.026), 0x15171a))]) },
    // Shelved goods.
    { shape: crate(0.15, BOX_HEIGHT[0], 0.13, 0xc49a63) },
    { shape: crate(ITEMS[8].width, BOX_HEIGHT[1], 0.14, 0xb18350) },
    { shape: merge([tint(can(0.055, BOX_HEIGHT[2], 0, 22), 0xc9ced2), tint(can(0.0555, BOX_HEIGHT[2] * 0.7, BOX_HEIGHT[2] * 0.15, 22), 0x2f8f5b)]) },
    // Gearbox parts: shaft, gear, cover, nut.
    { shape: merge([tint(can(0.012, SHAFT_LENGTH), 0xc3c9ce), tint(can(0.017, 0.02, 0.02), 0x8f979e)]) },
    { shape: gear(0.05, 0.028, 14, 0xd2a03c) },
    { shape: merge([tint(box(0.39, 0.022, 0.19, 0, 0.011, 0), 0x6d7a86), tint(can(0.03, 0.03, 0.02), 0x55616b)]) },
    { shape: tint(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 6).translate(0, 0.011, 0), 0xe0b84a) },
  ];
  // The rest are found by name, so their order does not matter.
  const named: Record<string, Look> = {
    shirt: { shape: garment(0x5b8fd1, 0xffffff) },
    towel: { shape: garment(0xe9d9b8, 0xc98f5a) },
    jumper: { shape: garment(0xb4483f, 0x7d2d27) },
    'pocket cube': { shape: cube(CUBE_SIZE[0], 2, false), worked: cube(CUBE_SIZE[0], 2, true) },
    'classic cube': { shape: cube(CUBE_SIZE[1], 3, false), worked: cube(CUBE_SIZE[1], 3, true) },
    'large cube': { shape: cube(CUBE_SIZE[2], 4, false), worked: cube(CUBE_SIZE[2], 4, true) },
    melody: { shape: merge([tint(sphere(0.013, 0, 0.012, 0).scale(1.25, 1, 0.8), 0xffffff), tint(box(0.004, 0.05, 0.004, 0.013, 0.036, 0), 0xffffff)]) },
    chords: { shape: merge([tint(sphere(0.013, 0, 0.012, 0).scale(1.25, 1, 0.8), 0xffffff), tint(box(0.004, 0.05, 0.004, 0.013, 0.036, 0), 0xffffff), tint(sphere(0.013, 0, 0.034, 0).scale(1.25, 1, 0.8), 0xffffff)]) },
    scale: { shape: merge([tint(sphere(0.013, 0, 0.012, 0).scale(1.25, 1, 0.8), 0xffffff), tint(box(0.004, 0.05, 0.004, 0.013, 0.036, 0), 0xffffff), tint(box(0.018, 0.006, 0.004, 0.021, 0.058, 0), 0xffffff)]) },
    ...Object.fromEntries(['slow serve', 'fast serve', 'spin serve'].map((n) => [n, { shape: tint(sphere(0.021), 0xffffff) }])),
    pencil: { shape: pen(0xe8b52c, 0x33302c, 0.006) },
    marker: { shape: pen(0x1d4fb8, 0x10254f, 0.01) },
    brush: { shape: pen(0x7a4a2a, 0xc8452f, 0.007) },
    bracket: weld(merge([tint(box(0.1, 0.012, 0.06, 0, 0.006, 0), 0x8a9299), tint(box(0.012, 0.1, 0.06, -0.044, 0.05, 0), 0x8a9299)]), box(0.014, 0.014, 0.062, -0.034, 0.016, 0)),
    'pipe joint': weld(merge([tint(can(0.024, 0.12), 0x9aa2a8), tint(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 14).rotateZ(Math.PI / 2).translate(0.045, 0.06, 0), 0x9aa2a8)]), new THREE.TorusGeometry(0.021, 0.005, 6, 16).rotateY(Math.PI / 2).translate(0.025, 0.06, 0)),
    'steel plate': weld(merge([tint(box(0.06, 0.01, 0.12, -0.031, 0.03, 0), 0x7f888f), tint(box(0.06, 0.01, 0.12, 0.031, 0.03, 0), 0x7f888f)]), box(0.012, 0.014, 0.12, 0, 0.031, 0)),
    beaker: chem(beaker, [[0, 0.004], [0.032, 0.004], [0.0335, 0.055], [0, 0.055]], 0x4d9be0, 0x8c52c9),
    flask: chem(flask, [[0, 0.003], [0.0425, 0.011], [0.029, 0.05], [0, 0.05]], 0xe4b93a, 0x3aa86b),
    'test tube': chem(tubeShape, [[0, 0.004], [0.0113, 0.012], [0.0113, 0.075], [0, 0.075]], 0xe05a5a, 0xf08a2c),
    chip: { shape: merge([tint(box(0.045, 0.012, 0.045, 0, 0.01, 0), 0x17191c), tint(box(0.056, 0.003, 0.036, 0, 0.005, 0), 0xc9ced2), tint(can(0.004, 0.001, 0.016).translate(-0.015, 0, -0.015), 0xffffff)]) },
    capacitor: { shape: merge([tint(can(0.014, 0.04), 0x2458a8), tint(can(0.0135, 0.002, 0.04), 0xd5dade)]) },
    'heat sink': { shape: merge([tint(box(0.06, 0.008, 0.06, 0, 0.004, 0), 0xaeb6bc), ...Array.from({ length: 6 }, (_, k) => tint(box(0.004, 0.034, 0.06, -0.025 + k * 0.01, 0.024, 0), 0xaeb6bc))]) },
    carrot: { shape: merge([tint(new THREE.ConeGeometry(0.018, 0.15, 12).rotateX(Math.PI / 2).translate(0, 0.02, 0), 0xe9792b), tint(sphere(0.014, 0, 0.022, -0.08), 0x4f9a3d)]), worked: pieces(0xe9792b, 0xf4a259, 0.016) },
    cucumber: { shape: tint(new THREE.CapsuleGeometry(0.022, 0.12, 6, 12).rotateX(Math.PI / 2).translate(0, 0.024, 0), 0x3d8443), worked: pieces(0x3d8443, 0xcfe8b4, 0.02) },
    apple: { shape: merge([tint(sphere(0.038, 0, 0.037, 0), 0xc8322f), tint(can(0.003, 0.02, 0.07, 6), 0x5a3b22)]), worked: pieces(0xc8322f, 0xf6edc8, 0.021) },
    orange: { shape: tint(sphere(0.04, 0, 0.04, 0), 0xf0922b), worked: pieces(0xf0922b, 0xffc36b, 0.023) },
    pepper: { shape: merge([tint(sphere(0.036, 0, 0.036, 0).scale(1, 1.08, 1), 0xd8342c), tint(can(0.006, 0.018, 0.074, 8), 0x4c8a3a)]), worked: pieces(0xd8342c, 0xf08a52, 0.017) },
    'oil bottle': { shape: bottle(0xb9a02e, 0xf2ead0) },
    'wooden spoon': { shape: merge([tint(can(0.006, 0.2, 0.04, 8), 0xb98d5c), tint(sphere(0.022, 0, 0.022, 0).scale(1, 1.2, 0.45), 0xb98d5c)]) },
    'salt pot': { shape: merge([tint(can(0.02, 0.07), 0xf4f4f2), tint(can(0.0205, 0.014, 0.07), 0x9aa0a5)]) },
    'dinner plate': { shape: tint(lathe([[0, 0.003], [0.05, 0.003], [0.082, 0.014], [0.083, 0.018], [0.055, 0.01], [0, 0.007]], 24), 0xf7f6f2) },
    herbs: { shape: merge(Array.from({ length: 5 }, (_, k) => tint(sphere(0.012, Math.cos(k * 1.3) * 0.014, 0.014 + (k % 2) * 0.012, Math.sin(k * 1.3) * 0.014), k % 2 ? 0x3f8f3c : 0x5cae4a))) },
  };
  const spare: Partial<Record<number, (v: number) => Look>> = {
    4: (v) => ({ shape: [bottle(0x3f7f4c, 0xf3f1e6), carton(0x2f7fc4), bottle(0x9c4a22, 0xf2d28a)][v] }),
    5: (v) => ({ shape: ball(BALL_RADIUS[v], [0xd0692c, 0xe0a03a, 0x2f66b8][v]) }),
  };
  return ITEMS.map((item, i) => {
    const look = named[item.name] ?? spare[item.task]?.(VARIANT[i]) ?? list[i];
    if (!look) throw new Error(`no shape for ${item.name}`);
    return look;
  });
}
function ball(r: number, color: number): THREE.BufferGeometry {
  const seam = () => new THREE.TorusGeometry(r, r * 0.022, 5, 28);
  return merge([tint(new THREE.SphereGeometry(r, 22, 16), color), ...[seam(), seam().rotateX(Math.PI / 2), seam().rotateY(Math.PI / 2)].map((g) => tint(g, 0x1a1714))]);
}

/** Ink segments that make up one finished drawing: the project's loop. */
const INK = 48;
const INK_COLORS = ['#3a3a3a', '#1d4fb8', '#c8452f'].map((c) => new THREE.Color(c));

/** Every loose object. Each kind is one instanced mesh, repacked every frame. */
export class Things {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  /** Mesh for each item before and after the work. */
  private raw: number[] = [];
  private worked: number[] = [];
  private extra: Record<'glass' | 'drink' | 'ink' | 'spark' | 'knife' | 'key' | 'paddle', number>;
  private count: number[] = [];
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private v = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  constructor(private fleet: Fleet) {
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
    const perTask = TASKS.map((_, t) => fleet.stations.filter((s) => s.task === t).length * FLEET.batch);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cap: number) => {
      const mesh = new THREE.InstancedMesh(g, m, cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, WHITE);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return this.meshes.push(mesh) - 1;
    };
    looks().forEach((l, i) => {
      this.raw[i] = add(l.shape, solid, perTask[ITEMS[i].task] * (ITEMS[i].task === 15 ? 2 : 1));
      this.worked[i] = l.worked ? add(l.worked, solid, perTask[ITEMS[i].task]) : this.raw[i];
    });
    if (this.raw.length !== N_ITEMS) throw new Error('every item needs a shape');
    const clear = new THREE.MeshStandardMaterial({ color: 0xdceaf0, roughness: 0.08, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    this.extra = {
      drink: add(can(0.029, 1), new THREE.MeshStandardMaterial({ roughness: 0.2 }), perTask[4]),
      glass: add(lathe([[0, 0.003], [0.027, 0.003], [0.034, 0.115], [0.0325, 0.115], [0.026, 0.01], [0, 0.01]], 16), clear, perTask[4]),
      ink: add(box(0.0062, 0.001, 0.0034), new THREE.MeshBasicMaterial(), perTask[8] * (INK / FLEET.batch)),
      spark: add(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.2, 3) }), perTask[9]),
      knife: add(merge([tint(box(0.003, 0.035, 0.15, 0, -0.03, -0.04), 0xd5dadd), tint(box(0.016, 0.022, 0.09, 0, -0.01, 0.07), 0x1c1e21)]), solid, perTask[12] + perTask[13]),
      key: add(box(KIT.piano.key - 0.001, 0.004, 0.13), new THREE.MeshBasicMaterial(), perTask[14]),
      paddle: add(merge([
        tint(new THREE.CylinderGeometry(0.078, 0.078, 0.008, 28).rotateX(Math.PI / 2).translate(0, 0.115, -0.005), 0xc8322f),
        tint(new THREE.CylinderGeometry(0.079, 0.079, 0.005, 28).rotateX(Math.PI / 2).translate(0, 0.115, 0.002), 0x1a1c1f),
        tint(box(0.026, 0.1, 0.02, 0, 0, 0), 0xb98d5c)]), solid, perTask[15]),
    };
  }

  setFleet(fleet: Fleet): void {
    this.fleet = fleet;
  }

  private put(mesh: number, x: number, z: number, scale: number, color: THREE.Color, sx = 1, sy = 1, sz = 1): void {
    this.p.x += x;
    this.p.z += z;
    const n = this.count[mesh]++;
    this.meshes[mesh].setMatrixAt(n, this.m.compose(this.p, this.q, this.s.set(sx * scale, sy * scale, sz * scale)));
    this.meshes[mesh].setColorAt(n, color);
  }

  update(remainder: number, grip: Float32Array, left: Float32Array): void {
    this.count = this.meshes.map(() => 0);
    for (let i = 0; i < N; i++) {
      const r = this.fleet.robots[i], st = this.fleet.stations[i];
      const u = Math.min(1, Math.max(0, (r.elapsed + remainder) / r.duration));
      for (let d = 0; d < st.things.length; d++) {
        if (st.task === 0) this.dish(i, d, u, grip);
        else if (st.task === 14) this.score(i, d, u, 0.075, KIT.piano.top + 0.206, KIT.piano.desk);
        else if (st.task === 15) this.score(i, d, u, 0.055, Y + 0.232, KIT.table.machine - 0.04);
        else this.thing(i, d, u, grip, left);
      }
      if (st.task === 4) this.glasses(i, u);
      else if (st.task === 14) this.keys(i, grip, left);
      else if (st.task === 15) this.rally(i, u, remainder, grip);
      else if (st.task === 8) this.drawing(i, u);
      else if (st.task === 9 && r.phase === 'work' && r.attempt?.outcome !== 'dropped') {
        const t = r.elapsed + remainder;
        this.p.set(KIT.torch.x, KIT.torch.y - 0.075, KIT.torch.z + 0.025);
        this.q.copy(FLAT);
        this.put(this.extra.spark, st.x, st.z, 0.009 + 0.007 * Math.abs(Math.sin(t * 31) * Math.sin(t * 17)), WHITE);
      } else if (st.task === 12 || st.task === 13) this.knife(i, left);
    }
    this.meshes.forEach((mesh, t) => {
      mesh.count = this.count[t];
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    });
  }

  /** Falls from the hand to where it stays on the floor. */
  private fall(from: readonly number[], i: number, d: number, u: number): boolean {
    this.p.fromArray(floorSpot(i, d));
    this.q.copy(TIPPED);
    const r = this.fleet.robots[i];
    if (r.phase !== 'drop' || d !== r.index || u >= 0.35) return false;
    const f = u / 0.35, { p } = this;
    p.set(from[0] + (p.x - from[0]) * f, from[1] + 0.15 * Math.sin(f * Math.PI) + (p.y - from[1]) * f * f, from[2] + (p.z - from[2]) * f);
    this.q.setFromEuler(new THREE.Euler(f * 5, 0, f * 3));
    return true;
  }

  /** Objects at every station except dishwashing. */
  private thing(i: number, d: number, u: number, grip: Float32Array, left: Float32Array): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], { task } = st;
    const thing: Thing = st.things[d], { item, jitter } = thing;
    const { p, q } = this, v = VARIANT[item], g = GRIP[item];
    const pours = task === 4 || (task === 13 && (v === 1 || v === 3));
    const color = this.c.copy(WHITE);
    let mesh = this.raw[item];
    let scale = 1, sx = 1, sy = 1, sz = 1;
    const start = startSlot(task, d, item);
    q.copy(FLAT);
    switch (thing.state) {
      case 'waiting':
        p.fromArray(start);
        if (task === 6) {
          q.setFromEuler(new THREE.Euler(0.15 * (jitter - 0.5), jitter * 3, 0.15));
          sx = sz = 0.95;
        } else if (task === 1 || task === 7) q.setFromEuler(new THREE.Euler(0, (jitter - 0.5) * 1.2, 0));
        if (r.phase === 'open') scale = Math.min(1, Math.max(0, u * 2.5 - jitter));
        else if (r.phase === 'reach' && d === r.index && r.tries > 0) scale = Math.min(1, u * 3); // brought in for another try
        break;
      case 'held': {
        const after = r.phase === 'turn' || r.phase === 'place';
        const done = r.attempt?.outcome !== 'unfinished';
        if (after ? done : r.phase === 'work' && done && u > 0.85) mesh = this.worked[item];
        if (chops(item) && r.phase === 'work' && u > 0.5) mesh = this.worked[item];
        if (pours) {
          const tilt = r.phase === 'carry' ? Math.max(0, u * 2 - 1) : r.phase === 'work' ? 1 : r.phase === 'turn' ? Math.max(0, 1 - u * 3) : 0;
          q.slerp(POURING, tilt);
        } else if (task === 7 && r.phase === 'work') q.setFromEuler(new THREE.Euler(Math.floor(u * 10) * 0.5 * Math.PI, 0, 0));
        else if (task === 8) q.slerp(LEANING, r.phase === 'carry' ? u : r.phase === 'work' ? 1 : r.phase === 'turn' ? 1 - u : 0);
        else if (task === 6) {
          // Spread out on the mat, then folded back to a neat square.
          const open = r.phase === 'carry' ? u : r.phase === 'work' ? 1 - u : 0;
          sx = 1 + open * 0.55;
          sz = 1 + open * 0.5;
          sy = 1 - open * 0.7;
        }
        p.fromArray(grip, i * 3);
        if (TASKS[task].twoHands) p.set((p.x + left[i * 3]) / 2, (p.y + left[i * 3 + 1]) / 2, (p.z + left[i * 3 + 2]) / 2);
        p.sub(this.v.set(0, g, 0).applyQuaternion(q));
        break;
      }
      case 'done':
      case 'unfinished':
      case 'misplaced': {
        if (thing.state !== 'unfinished') mesh = this.worked[item];
        else color.copy(SPOILED);
        const end = endSlot(task, d, item);
        p.fromArray(end);
        if (task === 5) this.shot(i, d, u, end, thing.state === 'done');
        else if (thing.state === 'misplaced') {
          q.setFromEuler(new THREE.Euler(0.12, jitter - 0.5, task === 3 || task === 11 ? 0.35 : 0.22));
          p.x += (jitter - 0.5) * 0.05;
          p.y += 0.02;
        }
        // Once the plate is down, the food goes onto it.
        if (task === 13 && v === 0 && st.things[6].state === 'done') {
          p.set(KIT.serving.x + (d - 1) * 0.022, Y + 0.022 + d * 0.004, KIT.serving.z + (d === 1 ? 0.02 : -0.012));
        }
        if (r.phase === 'reset') scale = Math.min(1, Math.max(0, (1 - u) * 3 - 1));
        break;
      }
      case 'floor':
        if (!this.fall([start[0], start[1] + g, start[2]], i, d, u)) {
          p.y += task === 5 ? BALL_RADIUS[v] : 0.03;
        }
        if (r.phase === 'reset') scale = Math.min(1, (1 - u) * 4);
        break;
    }
    // Leftovers from an unfinished job are cleared away too.
    if (r.phase === 'reset' && thing.state === 'waiting') scale = Math.min(1, Math.max(0, (1 - u) * 3 - 1));
    if (scale > 0) this.put(mesh, st.x, st.z, scale, color, sx, sy, sz);
  }

  /** The ball's flight, during the moment after it is let go. */
  private shot(i: number, d: number, u: number, end: readonly number[], scored: boolean): void {
    const r = this.fleet.robots[i], { hoop } = KIT, { p } = this;
    if (!scored) p.fromArray(floorSpot(i, d)).setY(0.11);
    if (r.phase !== 'return' || d !== r.index) return;
    const f = Math.min(1, u * 1.15), from = [0, 1.68, 0.2];
    const rim = [scored ? 0 : hoop.r * 1.1, hoop.y + (scored ? 0 : 0.06), hoop.z + (scored ? 0 : 0.06)];
    if (f < 0.5) {
      const t = f / 0.5;
      p.set(from[0] + (rim[0] - from[0]) * t, from[1] + (rim[1] - from[1]) * t + 0.55 * 4 * t * (1 - t) * 0.6, from[2] + (rim[2] - from[2]) * t);
    } else {
      const t = (f - 0.5) / 0.5;
      const to = scored ? end : [p.x, p.y, p.z];
      p.set(rim[0] + (to[0] - rim[0]) * t, rim[1] + (to[1] - rim[1]) * t * t, rim[2] + (to[2] - rim[2]) * t);
    }
    this.q.setFromEuler(new THREE.Euler(-f * 7, 0, 0));
  }

  private glasses(i: number, u: number): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i];
    st.things.forEach((t, d) => {
      const now = d === r.index && t.state === 'held';
      const share = r.attempt?.outcome === 'unfinished' ? 0.35 : 1;
      const full = t.state === 'done' || t.state === 'misplaced' ? 1 : t.state === 'unfinished' ? 0.35
        : now ? (r.phase === 'work' ? Math.min(1, u * 1.1) * share : r.phase === 'turn' || r.phase === 'place' ? share : 0) : 0;
      const scale = r.phase === 'reset' ? Math.max(0, 1 - u * 2) : r.phase === 'open' ? u : 1;
      if (scale <= 0) return;
      this.q.copy(FLAT);
      this.p.fromArray(glassSlot(d));
      this.put(this.extra.glass, st.x, st.z, scale, WHITE);
      if (full <= 0) return;
      this.p.fromArray(glassSlot(d));
      this.p.y += 0.01;
      this.put(this.extra.drink, st.x, st.z, scale, this.c.set([0xb7332f, 0xf6f1e4, 0xd98a1f][VARIANT[t.item]]), 1, 0.085 * full, 1);
    });
  }

  /** Each of the eight strokes adds an eighth of the loop. */
  private drawing(i: number, u: number): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], per = INK / FLEET.batch;
    if (r.phase === 'reset' && u > 0.4) return;
    for (let k = 0; k < INK; k++) {
      const d = Math.floor(k / per), t = st.things[d], part = (k % per) / per;
      let shown = t.state === 'done' || t.state === 'misplaced' ? 1 : t.state === 'unfinished' ? 0.5 : 0;
      if (t.state === 'held' && d === r.index) {
        const share = r.attempt?.outcome === 'unfinished' ? 0.5 : 1;
        shown = r.phase === 'work' ? u * share : r.phase === 'turn' || r.phase === 'place' ? share : 0;
      }
      if (part >= shown) continue;
      const a = (k / INK) * Math.PI * 2, slip = t.state === 'misplaced' ? 0.014 : 0;
      const length = Math.hypot(Math.sin(a), Math.cos(2 * a)) * 0.09 * ((Math.PI * 2) / INK);
      this.p.set(KIT.paper.x + Math.cos(a) * 0.09, Y + 0.0212, KIT.paper.z + Math.sin(a) * Math.cos(a) * 0.09 + slip);
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), Math.atan2(-Math.cos(2 * a), -Math.sin(a)));
      this.put(this.extra.ink, st.x, st.z, 1, INK_COLORS[VARIANT[t.item]], (length / 0.0062) * 1.25, 1, 1);
    }
  }

  /** A row of markers, one for each phrase or rally: yellow now, blue when it went well, coral when not. */
  private score(i: number, d: number, u: number, gap: number, y: number, z: number): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], t = st.things[d];
    const now = d === r.index && t.state !== 'floor' && t.state !== 'done' && ['reach', 'grasp', 'carry', 'work', 'turn', 'place'].includes(r.phase);
    const color = t.state === 'waiting' && !now ? 0x9aa3ac : t.state === 'waiting' || t.state === 'held' ? 0xf2c81e : t.state === 'done' ? 0x1d5fd0 : 0xe8503c;
    const scale = r.phase === 'reset' ? 1 - u : r.phase === 'open' ? u : now ? 1.35 : 1;
    if (scale <= 0) return;
    this.q.copy(FLAT);
    this.p.set((d - 3.5) * gap, y, z);
    this.put(this.raw[t.item], st.x, st.z, scale, this.c.set(color));
  }

  /** The paddle, and the ball going back and forth in time with the swings. */
  private rally(i: number, u: number, remainder: number, grip: Float32Array): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], { table } = KIT, { p } = this;
    p.fromArray(grip, i * 3);
    this.q.setFromEuler(new THREE.Euler(-0.15, 0, 0));
    this.put(this.extra.paddle, st.x, st.z, 1, WHITE);
    const mesh = this.raw[st.things[Math.min(r.index, FLEET.batch - 1)].item];
    const hit = [grip[i * 3], grip[i * 3 + 1] + 0.11, grip[i * 3 + 2] - 0.03];
    const outcome = r.attempt?.outcome;
    this.q.copy(FLAT);
    const beat = Math.PI * 2, start = (i / beat) % 1;
    // Where the ball is in its exchange: whole numbers at the paddle, halves at the machine.
    let f: number;
    const worked = r.attempt ? (workSeconds(r.attempt.action) * 5.2 + i) / beat : 0;
    if (r.phase === 'grasp') f = 0.5 + u / 2;
    else if (r.phase === 'carry') f = u * (1 + start);
    else if (r.phase === 'work') f = ((r.elapsed + remainder) * 5.2 + i) / beat;
    else if (r.phase === 'turn') f = worked + u * (Math.ceil(worked) + 1 - worked);
    else if (r.phase === 'place') f = u / 2;
    else if (r.phase === 'drop' && u < 0.35) {
      this.fall(hit, i, r.index, u);
      return this.put(mesh, st.x, st.z, 1, WHITE);
    } else return;
    if (outcome === 'unfinished' && (r.phase === 'turn' || r.phase === 'place')) {
      // The ball got past the paddle.
      if (r.phase === 'place') return;
      p.set(hit[0] - 0.25, Math.max(0.03, hit[1] - u * u * 1.4), hit[2] + u * 0.9);
      return this.put(mesh, st.x, st.z, 1, WHITE);
    }
    f -= Math.floor(f);
    const away = f < 0.5, s = away ? f * 2 : f * 2 - 1;
    const far = [0, Y + 0.17, table.machine + 0.08];
    const [a, b] = away ? [hit, far] : [far, hit];
    const top = Y + 0.03, bounce = 0.72;
    let y: number;
    if (s < bounce) {
      const t = s / bounce;
      y = a[1] + (top - a[1]) * t + 0.42 * t * (1 - t);
    } else y = top + (b[1] - top) * Math.sin(((s - bounce) / (1 - bounce)) * (Math.PI / 2));
    p.set(a[0] + (b[0] - a[0]) * s, y, a[2] + (b[2] - a[2]) * s);
    if (r.phase === 'place' && outcome === 'misplaced' && p.z < table.net + 0.025) p.set(p.x, Math.max(top, Y + 0.09 - (s - 0.4) * 0.3), table.net + 0.025);
    this.put(mesh, st.x, st.z, 1, WHITE);
  }

  /** Lights the key under each hand while it is pressed. */
  private keys(i: number, grip: Float32Array, left: Float32Array): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], { piano } = KIT;
    if (!['grasp', 'work', 'place'].includes(r.phase)) return;
    for (const hand of [grip, left]) {
      if (hand[i * 3 + 1] > piano.top + 0.034) continue;
      const k = Math.round(hand[i * 3] / piano.key - 0.5) + 0.5;
      this.q.copy(FLAT);
      this.p.set(k * piano.key, piano.top, piano.z1 - 0.075);
      this.put(this.extra.key, st.x, st.z, 1, this.c.set(0x2f7df0));
    }
  }

  private knife(i: number, left: Float32Array): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i];
    const { item } = st.things[Math.min(r.index, FLEET.batch - 1)];
    this.q.copy(FLAT);
    if (usesKnife(r.phase, item) && (r.phase === 'work' || r.elapsed > r.duration * 0.6)) this.p.fromArray(left, i * 3);
    else {
      this.p.set(KIT.cutting.x - 0.11, Y + KIT.cutting.h + 0.008, KIT.cutting.z);
      this.q.setFromAxisAngle(this.v.set(0, 0, 1), Math.PI / 2);
    }
    this.put(this.extra.knife, st.x, st.z, 1, WHITE);
  }

  private dish(i: number, d: number, u: number, grip: Float32Array): void {
    const r = this.fleet.robots[i], st = this.fleet.stations[i], thing = st.things[d];
    const t = VARIANT[thing.item], { p, q } = this;
    const open = openness(r.phase, u);
    let scale = 1, soil = 0;
    switch (thing.state) {
      case 'waiting':
        p.fromArray(startSlot(0, d, thing.item));
        q.copy(FLAT);
        soil = 0.12 + 0.22 * thing.jitter;
        // A fresh load appears while the door opens.
        if (r.phase === 'open') scale = Math.min(1, Math.max(0, u * 2.5 - thing.jitter));
        break;
      case 'held': {
        const turned = r.phase === 'turn' ? u : r.phase === 'place' ? 1 : 0;
        const washed = r.phase === 'carry' ? 0 : r.phase === 'work' ? u : 1;
        const g = GRIP_FLAT[t] + (GRIP_RACK[t] - RACK_LIFT[t] - GRIP_FLAT[t]) * turned;
        p.set(grip[i * 3], grip[i * 3 + 1] - g, grip[i * 3 + 2]);
        if (turned > 0) q.slerpQuaternions(RINSE, RACKED[t], turned);
        else q.slerpQuaternions(FLAT, RINSE, r.phase === 'carry' ? u : 1);
        soil = 0.25 * (1 - washed);
        if (r.attempt?.outcome === 'unfinished') soil = 0.25 + 0.55 * washed;
        break;
      }
      case 'done':
      case 'unfinished':
      case 'misplaced':
        if (open === 0) return; // out of sight behind the door
        p.fromArray(endSlot(0, d, thing.item));
        p.y += RACK_LIFT[t];
        p.z += rackSlide(open);
        q.copy(RACKED[t]);
        if (thing.state === 'unfinished') soil = 0.8;
        if (thing.state === 'misplaced') {
          q.premultiply(TIPPED);
          p.y += 0.05;
        }
        break;
      case 'floor':
        soil = 0.4;
        if (!this.fall(startSlot(0, d, thing.item), i, d, u)) {
          if (t === 0) q.slerp(FLAT, 0.8);
          else p.y += 0.035;
        }
        if (r.phase === 'reset') scale = Math.min(1, (1 - u) * 4);
        break;
    }
    if (scale > 0) this.put(this.raw[thing.item], st.x, st.z, scale, this.c.copy(WHITE).lerp(SOILED, soil));
  }
}

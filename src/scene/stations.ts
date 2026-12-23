import * as THREE from 'three';
import { FLEET, LAYOUT } from '../config';
import type { Fleet } from '../sim/fleet';
import { bar, blobTexture, box, merge, span, tube } from './geo';
import { kits } from './kits';
import { DIM, doorAngle, openness, rackSlide } from './pose';

const N = FLEET.size;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** Benches, equipment, docking stands and power boxes for every station. */
export class Stations {
  readonly group = new THREE.Group();
  private door: THREE.InstancedMesh;
  private rack: THREE.InstancedMesh;
  private water: THREE.InstancedMesh;
  private lamp: THREE.InstancedMesh;
  private lastOpen = new Float32Array(N).fill(-1);
  private m = new THREE.Matrix4();
  private color = new THREE.Color();
  /** Dishwashing stations. */
  private dish: number[];

  constructor(private fleet: Fleet) {
    this.dish = fleet.stations.flatMap((s, i) => (s.task === 0 ? [i] : []));
    const bench = fleet.stations.flatMap((s, i) => (s.task === 0 ? [] : [i]));
    const { halfWidth: W, halfDepth: D, counterY: Y, sink: S, washer: A } = DIM;
    const top = Y - 0.045;
    const sx0 = S.x - S.w / 2, sx1 = S.x + S.w / 2, sz0 = S.z - S.d / 2, sz1 = S.z + S.d / 2;

    const cabinet = merge([
      span(-W + 0.02, -W + 0.05, 0, top, -D, D),
      span(-W + 0.05, A.x0 - 0.02, 0.08, top, D - 0.03, D), // front, facing the robot
      span(-W + 0.05, W - 0.05, 0, top, -D, -D + 0.03), // back panel
      span(A.x0 - 0.03, A.x0, 0, top, -D, D),
      span(A.x1, W - 0.02, 0, top, -D, D),
    ]);
    const worktop = merge([
      span(-W, sx0, top, Y, -D - 0.02, D + 0.02),
      span(sx1, W, top, Y, -D - 0.02, D + 0.02),
      span(sx0, sx1, top, Y, -D - 0.02, sz0),
      span(sx0, sx1, top, Y, sz1, D + 0.02),
    ]);
    const t = 0.012;
    const depth = Y - 0.2;
    const steel = merge([
      span(sx0, sx1, depth, depth + t, sz0, sz1),
      span(sx0, sx0 + t, depth, Y + 0.004, sz0, sz1),
      span(sx1 - t, sx1, depth, Y + 0.004, sz0, sz1),
      span(sx0, sx1, depth, Y + 0.004, sz0, sz0 + t),
      span(sx0, sx1, depth, Y + 0.004, sz1 - t, sz1),
      new THREE.CylinderGeometry(0.035, 0.035, 0.006, 16).translate(S.x, depth + t, S.z),
      // Rim and tap.
      span(sx0 - 0.015, sx1 + 0.015, Y, Y + 0.005, sz0 - 0.015, sz0),
      span(sx0 - 0.015, sx1 + 0.015, Y, Y + 0.005, sz1, sz1 + 0.015),
      bar([S.x, Y, -0.27], [S.x, Y + 0.1, -0.27], 0.022, 10),
      bar([S.x + 0.02, Y + 0.06, -0.27], [S.x + 0.09, Y + 0.075, -0.27], 0.008, 6),
      tube([[S.x, Y + 0.08, -0.27], [S.x, Y + 0.34, -0.27], [S.x, Y + 0.43, -0.2], [S.x, Y + 0.43, -0.1], [S.x, Y + 0.35, -0.04], [S.x, Y + 0.28, -0.03]], 0.0135, 22, 8),
    ]);
    const washerBody = merge([
      span(A.x0, A.x1, A.y0 - 0.06, A.y0, -D + 0.03, D),
      span(A.x0, A.x1, A.y1 - 0.01, A.y1, -D + 0.03, D),
      span(A.x0, A.x0 + 0.01, A.y0, A.y1, -D + 0.03, D),
      span(A.x1 - 0.01, A.x1, A.y0, A.y1, -D + 0.03, D),
      span(A.x0, A.x1, A.y0, A.y1, -D + 0.03, -D + 0.05),
    ]);
    const upperRack = wireRack().translate(0, 0.27, 0);

    const pitch = LAYOUT.columnPitch;
    const px = pitch / 2; // stand sits in the gap to the right
    const black = merge([
      // Docking stand: base, post and forked cradle.
      box(0.42, 0.04, 0.5, px, 0.02, 0.75),
      box(0.07, 1.0, 0.07, px, 0.52, 0.62),
      box(0.3, 0.05, 0.05, px, 1.03, 0.64),
      box(0.045, 0.14, 0.16, px - 0.14, 1.09, 0.7),
      box(0.045, 0.14, 0.16, px + 0.14, 1.09, 0.7),
      // Power box.
      box(0.16, 0.36, 0.34, -W - 0.16, 0.18, 0.3),
      // Low cable barrier running behind each row.
      box(pitch, 0.26, 0.05, 0, 0.3, -0.85),
      box(0.06, 0.2, 0.05, -pitch / 2 + 0.03, 0.1, -0.85),
    ]);

    const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    this.fixed(cabinet, M({ color: 0xf1f2f2, roughness: 0.6 }), this.dish);
    this.fixed(worktop, M({ color: 0xbdb1a0, roughness: 0.6 }), this.dish);
    this.fixed(merge([
      span(-W + 0.02, W - 0.02, 0.08, top, D - 0.03, D),
      span(-W + 0.02, W - 0.02, 0, top, -D, -D + 0.03),
      span(-W + 0.02, -W + 0.05, 0, top, -D, D),
      span(W - 0.05, W - 0.02, 0, top, -D, D),
    ]), M({ color: 0xf1f2f2, roughness: 0.6 }), bench);
    this.fixed(span(-W, W, top, Y, -D - 0.02, D + 0.02), M({ color: 0xcfc8bd, roughness: 0.6 }), bench);
    const painted = M({ vertexColors: true, roughness: 0.5 });
    kits().forEach((g, task) => {
      if (g) this.fixed(g, painted, fleet.stations.flatMap((s, i) => (s.task === task ? [i] : [])));
    });
    const metal = M({ color: 0xb9bdc0, roughness: 0.28, metalness: 0.85 });
    this.fixed(steel, metal, this.dish);
    this.fixed(washerBody, M({ color: 0x4d5154, roughness: 0.5, metalness: 0.5 }), this.dish);
    this.fixed(black, M({ color: 0x141618, roughness: 0.6 }));
    const wire = M({ color: 0x8b9094, roughness: 0.4, metalness: 0.5 });
    this.fixed(upperRack, wire, this.dish);

    const shadow = this.fixed(
      new THREE.PlaneGeometry(2.7, 1.55).rotateX(-Math.PI / 2).translate(0, 0.006, 0.04),
      new THREE.MeshBasicMaterial({ map: blobTexture(4), transparent: true, opacity: 0.8, depthWrite: false }));
    shadow.renderOrder = 1;

    this.rack = this.moving(wireRack(), wire, this.dish.length);
    this.door = this.moving(
      merge([box(A.x1 - A.x0, A.doorH, 0.045, 0, A.doorH / 2, 0), box(0.4, 0.02, 0.03, 0, A.doorH - 0.07, 0.04)]),
      M({ color: 0x7d8286, roughness: 0.35, metalness: 0.7 }), this.dish.length);
    this.water = this.moving(new THREE.CylinderGeometry(0.007, 0.01, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false }), this.dish.length);
    this.lamp = this.moving(box(0.07, 0.01, 0.025), new THREE.MeshBasicMaterial());
    fleet.stations.forEach((s, i) => {
      this.lamp.setMatrixAt(i, this.m.makeTranslation(s.x - W - 0.16, 0.366, s.z + 0.42));
      this.lamp.setColorAt(i, this.color.set(0x000000));
    });
  }

  setFleet(fleet: Fleet): void {
    this.fleet = fleet;
    this.lastOpen.fill(-1);
  }

  update(remainder: number): void {
    const { washer: A, sink: S } = DIM;
    let moved = false;
    let dish = 0;
    for (let i = 0; i < N; i++) {
      const r = this.fleet.robots[i];
      const s = this.fleet.stations[i];
      const d = s.task === 0 ? dish++ : -1;
      if (d >= 0) {
        const u = Math.min(1, Math.max(0, (r.elapsed + remainder) / r.duration));
        const open = openness(r.phase, u);
        if (open !== this.lastOpen[i]) {
          this.lastOpen[i] = open;
          moved = true;
          this.m.makeRotationX(doorAngle(open)).setPosition(s.x + (A.x0 + A.x1) / 2, A.y0, s.z + A.hingeZ);
          this.door.setMatrixAt(d, this.m);
          this.rack.setMatrixAt(d, this.m.makeTranslation(s.x, 0, s.z + rackSlide(open)));
        }
        this.water.setMatrixAt(d, r.phase === 'work' ? this.m.makeTranslation(s.x + S.x, DIM.counterY + 0.08, s.z - 0.03) : HIDDEN);
      }
      // Green while working, dim while the station resets.
      this.lamp.setColorAt(i, r.phase === 'reset' ? this.color.setRGB(0.1, 0.1, 0.1) : this.color.setRGB(0.1, 0.9, 0.35));
    }
    if (moved) this.door.instanceMatrix.needsUpdate = this.rack.instanceMatrix.needsUpdate = true;
    this.water.instanceMatrix.needsUpdate = true;
    this.lamp.instanceColor!.needsUpdate = true;
  }

  private moving(g: THREE.BufferGeometry, m: THREE.Material, count = N): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(g, m, count);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  /** Something that never moves, at the given stations or at all of them. */
  private fixed(g: THREE.BufferGeometry, m: THREE.Material, at?: number[]): THREE.InstancedMesh {
    const ids = at ?? this.fleet.stations.map((_, i) => i);
    const mesh = this.moving(g, m, ids.length);
    ids.forEach((id, k) => mesh.setMatrixAt(k, this.m.makeTranslation(this.fleet.stations[id].x, 0, this.fleet.stations[id].z)));
    return mesh;
  }
}

/** Open wire basket in its pushed-in position. */
function wireRack(): THREE.BufferGeometry {
  const { x0, x1 } = DIM.washer;
  const [a, b, y0, y1, z0, z1] = [x0 + 0.03, x1 - 0.03, DIM.rackY, DIM.rackY + 0.13, -0.24, 0.3];
  const r = 0.0035;
  const parts: THREE.BufferGeometry[] = [];
  const rod = (p: THREE.Vector3Tuple, q: THREE.Vector3Tuple, w = r) =>
    parts.push(span(Math.min(p[0], q[0]) - w, Math.max(p[0], q[0]) + w, Math.min(p[1], q[1]) - w, Math.max(p[1], q[1]) + w, Math.min(p[2], q[2]) - w, Math.max(p[2], q[2]) + w));
  for (const y of [y0, y1]) {
    rod([a, y, z0], [b, y, z0], 0.005);
    rod([a, y, z1], [b, y, z1], 0.005);
    rod([a, y, z0], [a, y, z1], 0.005);
    rod([b, y, z0], [b, y, z1], 0.005);
  }
  for (let k = 0; k <= 8; k++) {
    const x = a + ((b - a) * k) / 8;
    rod([x, y0, z0], [x, y0, z1]);
    rod([x, y0, z1], [x, y1, z1]);
    rod([x, y0, z0], [x, y1, z0]);
  }
  for (let k = 1; k < 7; k++) {
    const z = z0 + ((z1 - z0) * k) / 7;
    rod([a, y0, z], [a, y1, z]);
    rod([b, y0, z], [b, y1, z]);
  }
  return merge(parts);
}

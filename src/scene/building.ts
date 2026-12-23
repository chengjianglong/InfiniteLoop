import * as THREE from 'three';
import logoUrl from '../assets/logo.png';
import { FLEET, LAYOUT } from '../config';
import { stationPosition } from '../sim/station';
import { bar, box, merge } from './geo';

/** Height over width of logo.png. */
const LOGO_ASPECT = 1014 / 1600;

export const HALL = { halfX: 28, halfZ: 49, height: 9 };

/** Warehouse shell: floor, walls, trusses, pillars, light tubes and the update pulse. */
export class Building {
  /** Floor positions of pillars and light tubes, which can block the view. */
  readonly uprights: (readonly [number, number])[];
  readonly group = new THREE.Group();
  private pulse: THREE.ShaderMaterial;
  private pulseMesh: THREE.Mesh;

  constructor() {
    const { halfX, halfZ, height } = HALL;
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      return mesh;
    };

    const floorMap = concrete();
    floorMap.repeat.set(halfX / 6, halfZ / 6);
    add(new THREE.PlaneGeometry(halfX * 2, halfZ * 2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.5, metalness: 0 }));

    const white = new THREE.MeshStandardMaterial({ color: 0xd6d9db, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.8 });
    const wall = (w: number, x: number, z: number, ry: number) =>
      new THREE.PlaneGeometry(w, height + 1).rotateY(ry).translate(x, (height + 1) / 2, z);
    add(merge([
      wall(halfZ * 2, -halfX, 0, Math.PI / 2),
      wall(halfZ * 2, halfX, 0, -Math.PI / 2),
      wall(halfX * 2, 0, -halfZ, 0),
      new THREE.PlaneGeometry(halfX * 2, halfZ * 2).rotateX(Math.PI / 2).translate(0, height + 1, 0),
    ]), white);
    add(wall(halfX * 2, 0, halfZ, Math.PI), dark);
    // The logo on a light board, narrow enough to be seen between the light tubes.
    const logo = new THREE.TextureLoader().load(logoUrl);
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.anisotropy = 8;
    const board = new THREE.MeshBasicMaterial({ color: 0xfafafa });
    const print = new THREE.MeshBasicMaterial({ map: logo, transparent: true });
    for (const [z, ry] of [[halfZ - 0.1, Math.PI], [-halfZ + 0.1, 0]]) {
      const inward = z > 0 ? -0.06 : 0.06;
      add(new THREE.PlaneGeometry(8, 5.3).rotateY(ry).translate(0, 5.3, z), board);
      add(new THREE.PlaneGeometry(6.4, 6.4 * LOGO_ASPECT).rotateY(ry).translate(0, 5.3, z + inward), print);
    }

    // Ceiling joists: two chords and a zigzag, repeated down the hall.
    const parts = [box(halfX * 2, 0.07, 0.07, 0, 0.7, 0), box(halfX * 2, 0.06, 0.06, 0, 0, 0)];
    for (let x = -halfX; x < halfX; x += 1.4) {
      parts.push(bar([x, 0, 0], [x + 0.7, 0.7, 0], 0.018, 4), bar([x + 0.7, 0.7, 0], [x + 1.4, 0, 0], 0.018, 4));
    }
    const joistZ = range(-halfZ + 1.5, halfZ - 1, 2.4);
    const steel = new THREE.MeshStandardMaterial({ color: 0x8d9194, roughness: 0.7, metalness: 0.2 });
    this.place(merge(parts), steel, joistZ.map((z) => [0, height, z]));

    // Pillars and girders.
    const girderX = [-3.25, -1.25, 1.25, 3.25].map((k) => k * LAYOUT.columnPitch * 2);
    const pillars: THREE.Vector3Tuple[] = [];
    for (const x of girderX) for (const r of [2.5, 8.5, 14.5, 20.5]) pillars.push([gapX(x), 0, rowZ(r)]);
    this.place(box(0.26, height, 0.26, 0, height / 2, 0), dark, pillars);
    this.place(box(0.22, 0.45, halfZ * 2, 0, height - 0.2, 0), dark, girderX.map((x) => [gapX(x), 0, 0]));

    // Vertical light tubes standing in the gaps between columns.
    const tubes: THREE.Vector3Tuple[] = [];
    for (let c = 1; c < FLEET.columns; c += 2) {
      for (let r = 0.5 + (c % 4 === 1 ? 0 : 1); r < FLEET.rows - 1; r += 2) {
        const a = stationPosition(0, c - 1).x;
        const b = stationPosition(0, c).x;
        const x = (a + b) / 2;
        if (!pillars.some((p) => Math.abs(p[0] - x) < 0.4 && Math.abs(p[2] - rowZ(r)) < 0.4)) tubes.push([x, 0, rowZ(r)]);
      }
    }
    this.place(new THREE.CylinderGeometry(0.035, 0.035, height - 0.1, 8).translate(0, height / 2, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.4), fog: false }), tubes);

    this.uprights = [...pillars, ...tubes].map(([x, , z]) => [x, z] as const);
    this.pulse = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { front: { value: 0 }, strength: { value: 0 } },
      vertexShader: `varying vec3 w; void main(){ w = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 w; uniform float front, strength;
        void main(){
          float d = front - w.z;
          float edge = smoothstep(-.35, 0., d) * exp(-max(d,0.)*.42);
          gl_FragColor = vec4(vec3(.145,.49,.88), edge*strength*.75);
        }`,
    });
    this.pulseMesh = add(new THREE.PlaneGeometry(halfX * 2, halfZ * 2).rotateX(-Math.PI / 2).translate(0, 0.012, 0), this.pulse);
    this.pulseMesh.renderOrder = 2;
    this.pulseMesh.visible = false;
  }

  /** Moves the update pulse across the floor in step with the simulated wave. */
  update(progress: number | null): void {
    this.pulseMesh.visible = progress !== null;
    if (progress === null) return;
    this.pulse.uniforms.front.value = rowZ(0) + progress * FLEET.rows * LAYOUT.rowPitch;
    this.pulse.uniforms.strength.value = Math.min(1, (1 - progress) * 5);
  }

  private place(g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3Tuple[]): void {
    const mesh = new THREE.InstancedMesh(g, m, at.length);
    const mat = new THREE.Matrix4();
    at.forEach((p, i) => mesh.setMatrixAt(i, mat.makeTranslation(...p)));
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }
}

const rowZ = (row: number) => stationPosition(row, 0).z;

/** Nearest gap between two columns, so pillars never stand on a station. */
function gapX(x: number): number {
  let best = 0;
  for (let c = 1; c < FLEET.columns; c++) {
    const g = (stationPosition(0, c - 1).x + stationPosition(0, c).x) / 2;
    if (Math.abs(g - x) < Math.abs(best - x) && g !== 0) best = g;
  }
  return best;
}

function range(a: number, b: number, step: number): number[] {
  const out: number[] = [];
  for (let v = a; v <= b; v += step) out.push(v);
  return out;
}

/** Pale, faintly mottled concrete with saw-cut joints. */
function concrete(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const img = g.createImageData(512, 512);
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Smooth noise at a few scales, wrapping at the edges, plus fine grain that also hides banding.
  const layers = [4, 9, 23].map((n) => ({ n, v: Float32Array.from({ length: n * n }, rnd) }));
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      let h = (rnd() - 0.5) * 5;
      for (const { n, v } of layers) {
        const fx = (x / 512) * n, fy = (y / 512) * n;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = (fx - x0) ** 2 * (3 - 2 * (fx - x0)), ty = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
        const at = (i: number, j: number) => v[(j % n) * n + (i % n)];
        h += (at(x0, y0) * (1 - tx) * (1 - ty) + at(x0 + 1, y0) * tx * (1 - ty) + at(x0, y0 + 1) * (1 - tx) * ty + at(x0 + 1, y0 + 1) * tx * ty - 0.5) * 9;
      }
      img.data.set([163 + h, 166 + h, 168 + h, 255], (y * 512 + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(70,74,78,0.35)';
  g.fillRect(0, 0, 512, 1);
  g.fillRect(0, 0, 1, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

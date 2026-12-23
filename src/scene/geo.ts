import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/** Box given by its corners. */
export function span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry {
  return box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** Thin round bar between two points. */
export function bar(a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, r: number, sides = 5): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return new THREE.CylinderGeometry(r, r, len, sides).translate(0, len / 2, 0).applyQuaternion(q).translate(...a);
}

export function tube(points: THREE.Vector3Tuple[], r: number, segments: number, sides = 6): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, sides);
}

/** Surface of revolution from [radius, y] pairs. */
export function lathe(profile: [number, number][], sides = 14): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  return mergeGeometries(plain)!;
}

/** Soft dark blob used as a contact shadow. */
export function blobTexture(squareness: number): THREE.CanvasTexture {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = Math.abs((x + 0.5) / n - 0.5) * 2;
      const v = Math.abs((y + 0.5) / n - 0.5) * 2;
      const d = (u ** squareness + v ** squareness) ** (1 / squareness);
      const a = Math.max(0, 1 - d);
      img.data[(y * n + x) * 4 + 3] = 255 * Math.min(1, a * a * (3 - 2 * a) * 1.15);
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Gives a shape one colour, stored in its vertices so differently coloured shapes can be merged. */
export function tint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

// Shrinks the exported robot meshes and packs everything the browser needs.
// Usage: node tools/pack_robots.mjs <dir written by solve_robots.py> <out dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { remesh } from './remesh.mjs';

await S.ready;
const [dir, out] = process.argv.slice(2);
/** Triangles for a whole robot: far away, and close up. */
const DETAIL = [5200, 26000];
const robots = [];
const chunks = [];
let offset = 0;
const put = (a) => {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
  const at = offset;
  chunks.push(b);
  offset += b.length;
  return at;
};
const load = (f, T) => { const b = readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** Drops triangles that welding has flattened or doubled. */
const clean = (from) => {
  const seen = new Set(), out = [];
  for (let i = 0; i < from.length; i += 3) {
    const t = [from[i], from[i + 1], from[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const id = [...t].sort((a, b) => a - b).join();
    if (!seen.has(id)) { seen.add(id); out.push(...t); }
  }
  return Uint32Array.from(out);
};

for (const name of ['g1', 'h1', 'apollo', 't1']) {
  const info = JSON.parse(readFileSync(`${dir}/${name}.json`));
  const V = load(`${dir}/${name}.verts`, Float32Array), F = load(`${dir}/${name}.faces`, Uint32Array);
  // Weld each part, and measure its surface so small fittings get few triangles.
  const parts = info.parts.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(V.slice(p.v[0] * 3, (p.v[0] + p.v[1]) * 3), 3));
    g.setIndex(new THREE.BufferAttribute(F.slice(p.f[0] * 3, (p.f[0] + p.f[1]) * 3), 1));
    // Apollo's shells are stored as hundreds of loose scraps, so they are rebuilt. The others only need welding.
    const welds = name === 'apollo' ? [remesh(g.attributes.position.array, g.index.array)] : [2e-4, 1e-3, 2.5e-3, 5e-3].map((tolerance) => {
      const w = mergeVertices(g, tolerance);
      return { pos: w.attributes.position.array, idx: clean(w.index.array) };
    });
    const m = mergeVertices(g, 1e-4);
    const pos = m.attributes.position.array, idx = Uint32Array.from(m.index.array);
    let area = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < idx.length; i += 3) {
      a.fromArray(pos, idx[i] * 3); b.fromArray(pos, idx[i + 1] * 3).sub(a); c.fromArray(pos, idx[i + 2] * 3).sub(a);
      area += b.cross(c).length() / 2;
    }
    m.computeBoundingBox();
    const s = m.boundingBox.getSize(new THREE.Vector3());
    // Surface of the bounding box: a fair guide even when a part has a lot of hidden detail inside.
    return { ...p, welds, area: 2 * (s.x * s.y + s.y * s.z + s.z * s.x) };
  });
  const total = parts.reduce((a, p) => a + p.area, 0);
  const counts = [];
  const levels = DETAIL.map((budget) => {
    const links = new Map();
    for (const p of parts) {
      const want = Math.max(12, Math.round((budget * p.area) / total)) * 3;
      // Never move the surface by more than a small share of the part's size, even if that costs triangles.
      const limit = budget > 9000 ? 0.012 : 0.05;
      let best = null;
      for (const { pos, idx: all } of p.welds) {
        const [idx] = all.length > want ? S.simplify(all, pos, 3, want, limit, ['Prune']) : [all];
        if (idx.length && (!best || idx.length < best.idx.length * 0.8)) best = { idx, pos };
        if (best && best.idx.length <= want * 1.3) break;
      }
      if (!best) continue; // too small to see
      if (!links.has(p.link)) links.set(p.link, []);
      links.get(p.link).push({ ...best, color: p.color });
    }
    let tris = 0;
    const packed = [...links].map(([link, list]) => {
      const pos = [], nor = [], col = [];
      for (const { idx, pos: from, color } of list) {
        const g = new THREE.BufferGeometry();
        const flat = new Float32Array(idx.length * 3);
        idx.forEach((v, i) => flat.set(from.subarray(v * 3, v * 3 + 3), i * 3));
        g.setAttribute('position', new THREE.BufferAttribute(flat, 3));
        const smooth = toCreasedNormals(g, budget > 9000 ? 0.7 : 1);
        for (const v of smooth.attributes.position.array) pos.push(v);
        for (const v of smooth.attributes.normal.array) nor.push(v);
        for (let i = 0; i < idx.length; i++) col.push(...color);
      }
      const all = new THREE.BufferGeometry();
      // Rounded first, so that welding finds every shared corner. Positions are in 1/20000 m.
      all.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos, (v) => Math.round(v * 20000)), 3));
      all.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor, (v) => Math.round((Number.isFinite(v) ? v : 0) * 127)), 3));
      all.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col, (v) => Math.round(v * 255)), 3));
      const m = mergeVertices(all, 0.5);
      const n = m.attributes.position.count;
      if (n > 65535) throw new Error('too many vertices');
      tris += m.index.count / 3;
      return { link, vertices: n, indices: m.index.count,
        position: put(Int16Array.from(m.attributes.position.array)), normal: put(Int8Array.from(m.attributes.normal.array)),
        color: put(Uint8Array.from(m.attributes.color.array)), index: put(Uint16Array.from(m.index.array)) };
    });
    counts.push(tris);
    return packed;
  });
  const poses = load(`${dir}/${name}.pose`, Int16Array);
  robots.push({ name, columns: info.columns, footZ: info.footZ, links: info.links, hands: info.hands, feet: info.feet, poses: put(poses), rows: poses.length / info.columns, levels });
  console.log(name, 'from', F.length / 3, 'to', counts.join(' and '), 'triangles');
}
writeFileSync(`${out}/robots.bin`, Buffer.concat(chunks));
writeFileSync(`${out}/robots.json`, JSON.stringify(robots));
console.log((offset / 1e6).toFixed(2), 'MB');

// Rebuilds a torn or cluttered shell as one clean closed surface.
// The shape is filled in on a fine grid, cracks are closed, and a smooth skin
// is drawn around it. Anything hidden inside disappears.
export function remesh(V, F) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < V.length; i++) { lo[i % 3] = Math.min(lo[i % 3], V[i]); hi[i % 3] = Math.max(hi[i % 3], V[i]); }
  const h = Math.min(0.0035, Math.max(0.0012, Math.max(...hi.map((v, k) => v - lo[k])) / 120));
  const pad = 5, n = hi.map((v, k) => Math.ceil((v - lo[k]) / h) + 2 * pad + 1), [nx, ny, nz] = n;
  const sy = nx, sz = nx * ny, size = sz * nz;
  let solid = new Uint8Array(size);
  const mark = (x, y, z) => { solid[Math.round((x - lo[0]) / h + pad) + sy * Math.round((y - lo[1]) / h + pad) + sz * Math.round((z - lo[2]) / h + pad)] = 1; };
  for (let t = 0; t < F.length; t += 3) {
    const [a, b, c] = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3];
    const len = (p, q) => Math.hypot(V[p] - V[q], V[p + 1] - V[q + 1], V[p + 2] - V[q + 2]);
    const steps = Math.max(1, Math.ceil(Math.max(len(a, b), len(b, c), len(a, c)) / (h * 0.7)));
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const u = i / steps, v = j / steps, w = 1 - u - v;
      mark(V[a] * w + V[b] * u + V[c] * v, V[a + 1] * w + V[b + 1] * u + V[c + 1] * v, V[a + 2] * w + V[b + 2] * u + V[c + 2] * v);
    }
  }
  const near = [1, -1, sy, -sy, sz, -sz];
  const grow = (from) => { const to = from.slice(); for (let i = sz; i < size - sz; i++) if (!from[i] && near.some((d) => from[i + d])) to[i] = 1; return to; };
  // Close cracks: thicken, fill everything the outside cannot reach, thin again.
  const CLOSE = 2;
  for (let k = 0; k < CLOSE; k++) solid = grow(solid);
  let outside = new Uint8Array(size);
  const stack = [0]; outside[0] = 1;
  while (stack.length) {
    const i = stack.pop();
    for (const d of near) { const j = i + d; if (j >= 0 && j < size && !outside[j] && !solid[j]) { outside[j] = 1; stack.push(j); } }
  }
  for (let k = 0; k < CLOSE; k++) outside = grow(outside);
  let f = Float32Array.from(outside, (v) => 1 - v);
  for (let pass = 0; pass < 2; pass++) for (const d of [1, sy, sz]) {
    const g = f.slice();
    for (let i = d; i < size - d; i++) g[i] = f[i] * 0.5 + (f[i - d] + f[i + d]) * 0.25;
    f = g;
  }
  // Surface nets: one vertex in every cell the skin passes through.
  const ISO = 0.42, id = new Int32Array(size).fill(-1), pos = [], idx = [];
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = x + sy * y + sz * z;
    let s = 0;
    for (let c = 0; c < 8; c++) if (f[i + corner[c]] > ISO) s |= 1 << c;
    if (s === 0 || s === 255) continue;
    let px = 0, py = 0, pz = 0, m = 0;
    for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
      if (c & bit) continue;
      const a = f[i + corner[c]], b = f[i + corner[c | bit]];
      if (a > ISO === b > ISO) continue;
      const t = (ISO - a) / (b - a);
      px += (c & 1) + (bit === 1 ? t : 0); py += ((c >> 1) & 1) + (bit === 2 ? t : 0); pz += ((c >> 2) & 1) + (bit === 4 ? t : 0); m++;
    }
    id[i] = pos.length / 3;
    pos.push(lo[0] + (x + px / m - pad) * h, lo[1] + (y + py / m - pad) * h, lo[2] + (z + pz / m - pad) * h);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + sy * y + sz * z, a = f[i] > ISO;
    for (const [d, u, v] of [[1, sy, sz], [sy, sz, 1], [sz, 1, sy]]) {
      const b = f[i + d] > ISO;
      if (a === b) continue;
      const q = [id[i], id[i - u], id[i - u - v], id[i - v]];
      if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

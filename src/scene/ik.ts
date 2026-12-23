/** Plain [x, y, z] maths so the solver can be tested without Three.js. */
export type V3 = [number, number, number];

/**
 * Two-bone IK. Writes the middle joint and the end of the chain. Bone lengths
 * are always kept: if the target is out of reach the chain points at it.
 * `pole` is the direction the middle joint should bend towards.
 */
export function solveTwoBone(root: V3, target: V3, pole: V3, l1: number, l2: number, outMid: V3, outEnd: V3): void {
  let dx = target[0] - root[0];
  let dy = target[1] - root[1];
  let dz = target[2] - root[2];
  const raw = Math.hypot(dx, dy, dz);
  if (raw < 1e-6) {
    dx = 0;
    dy = -1;
    dz = 0;
  } else {
    dx /= raw;
    dy /= raw;
    dz /= raw;
  }
  const d = Math.min((l1 + l2) * 0.9995, Math.max(Math.abs(l1 - l2) + 1e-4, raw));

  // Part of the pole at right angles to the chain.
  const along = pole[0] * dx + pole[1] * dy + pole[2] * dz;
  let px = pole[0] - along * dx;
  let py = pole[1] - along * dy;
  let pz = pole[2] - along * dz;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-5) {
    // The pole is parallel to the chain: any perpendicular will do.
    if (Math.abs(dx) < 0.9) [px, py, pz] = [0, dz, -dy];
    else [px, py, pz] = [-dz, 0, dx];
    pl = Math.hypot(px, py, pz);
  }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a)) / pl;
  outMid[0] = root[0] + dx * a + px * h;
  outMid[1] = root[1] + dy * a + py * h;
  outMid[2] = root[2] + dz * a + pz * h;
  outEnd[0] = root[0] + dx * d;
  outEnd[1] = root[1] + dy * d;
  outEnd[2] = root[2] + dz * d;
}

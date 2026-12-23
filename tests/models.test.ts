// @ts-expect-error Node's types are not installed; only this test reads a file.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import specs from '../src/assets/robots/robots.json';
import { TASKS } from '../src/catalog';
import { KEY_POSES, keyTarget } from '../src/scene/keys';
import { usesKnife } from '../src/scene/pose';

const file = readFileSync('src/assets/robots/robots.bin');
const data: ArrayBuffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

/** Follows the joints from the base to a hand and returns the grip point in station space. */
function gripAt(spec: (typeof specs)[number], q: number[], side: number): number[] {
  const chain: number[] = [];
  for (let i = spec.hands[side].link; i >= 0; i = spec.links[i].parent) chain.unshift(i);
  const at = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  chain.forEach((i, depth) => {
    const l = spec.links[i];
    if (depth === 0) {
      at.compose(new THREE.Vector3(q[0], q[1], q[2]), new THREE.Quaternion(q[4], q[5], q[6], q[3]).normalize(), one);
      return;
    }
    const [w, x, y, z] = l.quat;
    at.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(l.pos as [number, number, number])), new THREE.Quaternion(x, y, z, w), one));
    if (l.joint >= 0) at.multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...(l.axis as [number, number, number])), q[l.joint]));
  });
  const p = new THREE.Vector3(...(spec.hands[side].grip as [number, number, number])).applyMatrix4(at);
  return [-p.y, p.z, -p.x];
}

describe('solved poses of the real robots', () => {
  it.each(specs.map((s) => [s.name, s] as const))('%s puts its hands on every target', (_, spec) => {
    // Fails if poses changed without running the tools again.
    expect(spec.rows).toBe(KEY_POSES.length);
    const table = new Int16Array(data, spec.poses, spec.rows * spec.columns);
    let far = 0;
    KEY_POSES.forEach((k, row) => {
      const q = Array.from(table.subarray(row * spec.columns, (row + 1) * spec.columns), (v) => v / 8000);
      const want = keyTarget(k);
      for (const side of TASKS[k.task].twoHands || usesKnife(k.phase, k.item) ? [0, 1] : [0]) {
        const miss = Math.hypot(...gripAt(spec, q, side).map((v, j) => v - want[side * 3 + j]));
        expect(miss).toBeLessThan(0.05);
        if (miss > 0.005) far++;
      }
    });
    expect(far).toBeLessThan(KEY_POSES.length * 0.02);
  });
});

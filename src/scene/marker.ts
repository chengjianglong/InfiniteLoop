import * as THREE from 'three';
import type { Station } from '../sim/station';

/** Points out one robot: a pin above its head and a ring on the floor. */
export class Marker {
  readonly group = new THREE.Group();
  private pin: THREE.Mesh;

  constructor(color: number, opacity: number) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
    this.pin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 24), material);
    this.pin.rotation.x = Math.PI;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.418, 96), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.renderOrder = 2;
    this.group.add(this.pin, ring);
    this.group.visible = false;
  }

  update(station: Station | null, camera: THREE.Vector3): void {
    this.group.visible = station !== null;
    if (!station) return;
    this.group.position.set(station.x, 0, station.z + 0.67);
    // Grows with distance so it stays easy to find across the hall.
    const size = Math.max(1, this.group.position.distanceTo(camera) / 11);
    this.pin.scale.setScalar(size);
    this.pin.position.y = 1.86 + 0.1 * size;
  }
}

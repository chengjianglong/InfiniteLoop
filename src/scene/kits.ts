import * as THREE from 'three';
import { bar, box, lathe, merge, span, tint, tube } from './geo';
import { DIM, KIT } from './pose';

const Y = DIM.counterY;
const DARK = 0x2a2e33, STEEL = 0x9aa0a5, WOOD = 0xb98d5c, WHITE = 0xf4f4f2, BLUE = 0x0047ab;

/** An open box: four walls and a floor. */
function bin(x: number, z: number, w: number, d: number, h: number, color: number, y = Y): THREE.BufferGeometry[] {
  const t = 0.008, a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
  return [span(a, b, y, y + t, c, e), span(a, a + t, y, y + h, c, e), span(b - t, b, y, y + h, c, e), span(a, b, y, y + h, c, c + t), span(a, b, y, y + h, e - t, e)].map((g) => tint(g, color));
}
const disc = (x: number, y: number, z: number, r: number, h: number, color: number) => tint(new THREE.CylinderGeometry(r, r, h, 24).translate(x, y + h / 2, z), color);
/** Low tray under the eight starting places. */
const startTray = (color = DARK) => tint(span(-0.61, -0.08, Y, Y + 0.01, -0.07, 0.24), color);
const endTray = (color = DARK) => tint(span(0.11, 0.62, Y, Y + 0.015, -0.07, 0.24), color);

/** The fixed equipment on each bench, by task. Dishwashing is built in stations.ts. */
export function kits(): (THREE.BufferGeometry | null)[] {
  const { bins, camera, shelf, scanner, gearbox: g, tray, hoop, basket, mat, paper, torch, stirrer, circuit, cutting, bowl, pan, serving, piano, table } = KIT;
  const post = (x: number, z: number, y: number) => tint(bar([x, Y, z], [x, y, z], 0.013, 8), DARK);
  return [
    null,
    // Toy sorting: a bin for each kind, and a camera to recognise them.
    merge([
      ...bins.x.flatMap((x, k) => bin(x, bins.z, bins.w, bins.d, bins.h, [0x2f6fc9, 0xe0a526, 0x3f9b63][k])),
      post(camera.x, camera.z, camera.y), tint(box(0.1, 0.06, 0.09, camera.x, camera.y, camera.z + 0.04), DARK),
      tint(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12).rotateX(Math.PI / 2).translate(camera.x, camera.y, camera.z + 0.1), 0x4a90d9),
    ]),
    // Shelf restocking.
    merge([
      ...shelf.levels.map((y) => tint(span(shelf.x0, shelf.x1, y - 0.02, y, shelf.z0, shelf.z1), WHITE)),
      // An open frame, so the robot can be seen from both sides.
      ...[shelf.x0, shelf.x1].flatMap((x) => [shelf.z0, shelf.z1].map((z) => tint(bar([x, Y, z], [x, shelf.levels[1] + 0.2, z], 0.009, 6), STEEL))),
      post(scanner.x, scanner.z, scanner.y), tint(box(0.12, 0.05, 0.1, scanner.x, scanner.y, scanner.z + 0.05), DARK), tint(box(0.09, 0.012, 0.01, scanner.x, scanner.y, scanner.z + 0.103), 0xd8412f),
    ]),
    // Gearbox assembly: the housing, cut away at the front.
    merge([
      startTray(), ...bin(g.x, g.z, g.w, g.d, g.h, 0x7d8a96).slice(0, 4),
      tint(span(g.x - g.w / 2, g.x + g.w / 2, Y, Y + 0.035, g.z + g.d / 2 - 0.01, g.z + g.d / 2), 0x7d8a96),
      ...[-1, 0, 1].map((k) => disc(g.x + k * 0.11, Y + 0.008, g.z, 0.026, 0.02, STEEL)),
    ]),
    // Drink pouring.
    merge([tint(span(-0.7, -0.18, Y, Y + 0.006, -0.06, 0.24), WOOD), tint(span(tray.x0, tray.x1, Y, Y + 0.012, tray.z0, tray.z1), WOOD)]),
    // Basketball: rails for the balls, the backboard and rim.
    merge([
      ...[-0.13, 0.03, 0.14, 0.3].map((z) => tint(bar([-0.52, Y + 0.012, z - 0.03], [0.52, Y + 0.012, z - 0.03], 0.012, 8), DARK)),
      tint(bar([0, 0, hoop.board - 0.05], [0, hoop.y + 0.1, hoop.board - 0.05], 0.03, 10), DARK),
      tint(box(0.9, 0.62, 0.025, 0, hoop.y + 0.24, hoop.board), WHITE),
      ...[[0.3, 0.012, 0, 0.1], [0.3, 0.012, 0, 0.3], [0.012, 0.2, -0.15, 0.2], [0.012, 0.2, 0.15, 0.2]].map(([w, h, x, y]) => tint(box(w, h, 0.005, x, hoop.y + y, hoop.board + 0.016), 0xd8582a)),
      tint(new THREE.TorusGeometry(hoop.r, 0.01, 8, 28).rotateX(Math.PI / 2).translate(0, hoop.y, hoop.z), 0xd8582a),
      tint(bar([0, hoop.y, hoop.z - hoop.r], [0, hoop.y, hoop.board], 0.014, 6), 0xd8582a),
      ...Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2, b = a + 0.26;
        return tint(bar([Math.cos(a) * hoop.r, hoop.y, hoop.z + Math.sin(a) * hoop.r], [Math.cos(b) * hoop.r * 0.62, hoop.y - 0.28, hoop.z + Math.sin(b) * hoop.r * 0.62], 0.003, 4), 0xffffff);
      }),
    ]),
    // Clothes folding: basket and folding mat.
    merge([...bin(basket.x, basket.z, basket.w, basket.d, 0.12, 0xcbb79a), tint(span(mat.x - mat.w / 2 + 0.05, mat.x + mat.w / 2 - 0.05, Y, Y + 0.006, mat.z - mat.d / 2, mat.z + mat.d / 2), 0x8fa7c4)]),
    // Cube solving.
    merge([startTray(), endTray(BLUE)]),
    // Writing and drawing: a sheet on a board, with pen trays.
    merge([startTray(0x5b6470), endTray(0x5b6470), tint(span(paper.x - 0.2, paper.x + 0.2, Y, Y + 0.018, paper.z - 0.15, paper.z + 0.15), WOOD), tint(span(paper.x - paper.w / 2, paper.x + paper.w / 2, Y + 0.018, Y + 0.02, paper.z - paper.d / 2, paper.z + paper.d / 2), 0xffffff)]),
    // Welding: torch on an arm.
    merge([
      startTray(), endTray(STEEL), tint(span(torch.x - 0.12, torch.x + 0.12, Y, Y + 0.02, torch.z - 0.12, torch.z + 0.12), 0x4b5157),
      tint(tube([[torch.x, Y, -0.3], [torch.x, Y + 0.42, -0.3], [torch.x, torch.y + 0.16, torch.z - 0.1], [torch.x, torch.y, torch.z - 0.02]], 0.014, 24, 8), 0xe08a1e),
      tint(bar([torch.x, torch.y, torch.z - 0.02], [torch.x, torch.y - 0.07, torch.z + 0.02], 0.009, 8), STEEL),
    ]),
    // Chemistry: two racks and a stirrer.
    merge([startTray(0xdfe6ea), endTray(0xdfe6ea), tint(box(0.17, stirrer.h, 0.19, stirrer.x, Y + stirrer.h / 2, stirrer.z), WHITE), disc(stirrer.x, Y + stirrer.h, stirrer.z, 0.065, 0.006, 0xc9d2d8), tint(box(0.05, 0.02, 0.006, stirrer.x, Y + 0.035, stirrer.z + 0.097), BLUE)]),
    // Circuit boards.
    merge([
      startTray(), tint(span(circuit.x0, circuit.x1, Y, Y + circuit.h, circuit.z0, circuit.z1), 0x1f7a4d),
      ...Array.from({ length: 7 }, (_, k) => tint(span(circuit.x0 + 0.02, circuit.x1 - 0.02, Y + circuit.h, Y + circuit.h + 0.001, circuit.z0 + 0.03 + k * 0.04, circuit.z0 + 0.033 + k * 0.04), 0xd6b25e)),
    ]),
    // Chopping.
    merge([startTray(0xe9e4da), tint(box(cutting.w, cutting.h, cutting.d, cutting.x, Y + cutting.h / 2, cutting.z), WOOD), tint(lathe([[0, 0.004], [0.07, 0.004], [bowl.r, bowl.h], [bowl.r - 0.008, bowl.h], [0.066, 0.014], [0, 0.014]], 28).translate(bowl.x, Y, bowl.z), 0x7fa3c7)]),
    // Cooking.
    merge([
      startTray(0xe9e4da), tint(box(cutting.w, cutting.h, cutting.d, cutting.x, Y + cutting.h / 2, cutting.z), WOOD),
      tint(span(0.18, 0.48, Y, Y + 0.012, -0.05, 0.22), 0x17191b),
      tint(lathe([[0, 0.014], [0.1, 0.014], [pan.r, pan.h], [pan.r - 0.006, pan.h], [0.096, 0.02], [0, 0.02]], 28).translate(pan.x, Y, pan.z), 0x3b4046),
      tint(bar([pan.x + 0.05, Y + 0.05, pan.z - 0.11], [pan.x + 0.1, Y + 0.075, pan.z - 0.27], 0.011, 8), DARK),
      tint(box(0.22, 0.004, 0.22, serving.x + 0.01, Y + 0.002, serving.z), 0xb5c4d6),
    ]),
    // Piano: 48 white keys, and black keys in their groups of two and three.
    merge([
      tint(span(-piano.x - 0.04, piano.x + 0.04, Y, piano.top - 0.012, piano.z0 - 0.1, piano.z1), 0x15171a),
      tint(span(-piano.x - 0.04, piano.x + 0.04, piano.top - 0.012, piano.top + 0.035, piano.z0 - 0.1, piano.z0), 0x15171a),
      ...[-1, 1].map((k) => tint(box(0.04, 0.03, piano.z1 - piano.z0, k * (piano.x + 0.02), piano.top, (piano.z0 + piano.z1) / 2), 0x15171a)),
      ...Array.from({ length: 48 }, (_, k) => tint(box(piano.key - 0.0015, 0.012, piano.z1 - piano.z0 - 0.01, (k - 23.5) * piano.key, piano.top - 0.006, (piano.z0 + piano.z1) / 2), 0xf6f5f0)),
      ...Array.from({ length: 47 }, (_, k) => k).filter((k) => ![2, 6].includes(k % 7)).map((k) => tint(box(0.012, 0.012, 0.15, (k - 23) * piano.key, piano.top + 0.005, piano.z0 + 0.075), 0x101113)),
      // Music stand.
      tint(box(0.62, 0.17, 0.008, 0, piano.top + 0.12, piano.desk), 0x24282d),
      tint(box(0.5, 0.13, 0.001, 0, piano.top + 0.12, piano.desk + 0.005), 0xffffff),
      ...[0, 1].flatMap((row) => Array.from({ length: 5 }, (_, k) => tint(box(0.46, 0.0012, 0.001, 0, piano.top + 0.09 + row * 0.055 + k * 0.006, piano.desk + 0.006), 0x4a4f55))),
    ]),
    // Ping pong: table, net and ball machine.
    merge([
      tint(span(-0.93, 0.93, Y, Y + 0.008, table.z0, table.z1), 0x1f5f8f),
      tint(span(-0.93, 0.93, Y - 0.03, Y, table.z0, -DIM.halfDepth - 0.02), 0x1b4f78),
      ...[[-0.93, -0.915], [0.915, 0.93], [-0.005, 0.005]].map(([a, b]) => tint(span(a, b, Y + 0.008, Y + 0.009, table.z0, table.z1), 0xffffff)),
      ...[[table.z0, table.z0 + 0.015], [table.z1 - 0.015, table.z1]].map(([a, b]) => tint(span(-0.93, 0.93, Y + 0.008, Y + 0.009, a, b), 0xffffff)),
      // Net, open enough to see through.
      ...Array.from({ length: 7 }, (_, k) => tint(span(-0.95, 0.95, Y + 0.012 + k * 0.012, Y + 0.0135 + k * 0.012, table.net - 0.001, table.net + 0.001), 0x30363c)),
      ...Array.from({ length: 64 }, (_, k) => tint(span(-0.95 + k * 0.0301, -0.9485 + k * 0.0301, Y + 0.008, Y + 0.092, table.net - 0.001, table.net + 0.001), 0x30363c)),
      tint(span(-0.96, 0.96, Y + 0.09, Y + 0.102, table.net - 0.003, table.net + 0.003), 0xffffff),
      ...[-0.96, 0.96].map((x) => tint(bar([x, Y - 0.02, table.net], [x, Y + 0.105, table.net], 0.008, 8), DARK)),
      tint(box(0.2, 0.2, 0.12, 0, Y + 0.11, table.machine - 0.04), DARK),
      tint(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 16).rotateX(Math.PI / 2).translate(0, Y + 0.16, table.machine + 0.04), 0xe08a1e),
    ]),
  ];
}

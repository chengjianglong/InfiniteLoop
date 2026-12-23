import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DEFAULT_SPEED, FLEET } from './config';
import { Building } from './scene/building';
import { CameraRig } from './scene/cameras';
import { Dishes } from './scene/dishes';
import { Robots } from './scene/robots';
import { Stations } from './scene/stations';
import { Clock } from './sim/clock';
import { Fleet } from './sim/fleet';
import { LearningChart } from './ui/chart';
import { Hud } from './ui/hud';
import { Inspector } from './ui/inspector';
import './ui/style.css';

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
/** Add ?seed=123 to the address to repeat a run exactly. */
const urlSeed = new URLSearchParams(location.search).get('seed');
let fleet = new Fleet({ seed: urlSeed === null ? newSeed() : Number(urlSeed) >>> 0 });
const clock = new Clock(DEFAULT_SPEED);

// Renderer and scene
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.9;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe2e4);
scene.fog = new THREE.Fog(0xcfd3d6, 45, 260);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
scene.add(new THREE.HemisphereLight(0xffffff, 0x85898d, 0.75));
const key = new THREE.DirectionalLight(0xffffff, 1.35);
key.position.set(-6, 12, 4);
scene.add(key);

const building = new Building();
const stations = new Stations(fleet);
const robots = new Robots(fleet);
const dishes = new Dishes(fleet);
scene.add(building.group, stations.group, robots.group, dishes.group);

const rig = new CameraRig(canvas);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  samples: 4,
  depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType),
}));
composer.addPass(new RenderPass(scene, rig.camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.35, 1.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize(): void {
  const w = innerWidth, h = innerHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  rig.resize(w, h);
}
addEventListener('resize', resize);
resize();

// Interface
let selected: number | null = null;
let shownCycles = -1;
const chart = new LearningChart();
const inspector = new Inspector(() => select(null));
const hud = new Hud({
  speed: (s) => (clock.speed = s),
  camera: (p) => {
    if (p === 'station') select(selected ?? middleRobot());
    else rig.goTo(p);
  },
  color: (m) => {
    robots.colorMode = m;
    robots.recolor();
  },
  reset: () => {
    fleet = new Fleet({ seed: newSeed() });
    clock.remainder = 0;
    shownCycles = -1;
    for (const part of [stations, robots, dishes]) part.setFleet(fleet);
    refreshUi();
  },
});
document.querySelector('#ui')!.append(hud.top, inspector.root, chart.root, hud.bar, hud.about);

const middleRobot = () => Math.floor(FLEET.rows / 2) * FLEET.columns + FLEET.columns / 2;

function select(id: number | null): void {
  selected = id;
  inspector.update(fleet, id);
  if (id !== null) rig.goToStation(fleet.stations[id].x, fleet.stations[id].z);
}

function refreshUi(): void {
  hud.update(fleet);
  inspector.update(fleet, selected);
  if (fleet.history.length !== shownCycles) {
    shownCycles = fleet.history.length;
    chart.update(fleet.history);
  }
}

// Click, but not drag, picks the nearest robot under the pointer.
let down: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  const id = pick(e.clientX, e.clientY);
  if (id !== null) select(id);
});

const raycaster = new THREE.Raycaster();
function pick(x: number, y: number): number | null {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), rig.camera);
  const body = new THREE.Box3();
  const hit = new THREE.Vector3();
  let best: number | null = null;
  let bestDist = Infinity;
  fleet.stations.forEach((s, i) => {
    body.min.set(s.x - 0.4, 0, s.z + 0.3);
    body.max.set(s.x + 0.4, 1.72, s.z + 1.05);
    if (!raycaster.ray.intersectBox(body, hit)) return;
    const d = hit.distanceTo(raycaster.ray.origin);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return best;
}

// After a mouse click, let go of the button so Space pauses instead of pressing it again.
document.querySelector('#ui')!.addEventListener('click', (e) => {
  if ((e as MouseEvent).detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
});

let speedBeforePause = DEFAULT_SPEED;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !hud.about.open) select(null);
  if (e.key === ' ' && !(e.target instanceof HTMLButtonElement) && !hud.about.open) {
    e.preventDefault();
    if (clock.speed > 0) speedBeforePause = clock.speed;
    hud.setSpeed(clock.speed > 0 ? 0 : speedBeforePause);
  }
});

// Main loop
let last = performance.now();
let nextUi = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const steps = clock.advance(dt);
  for (let i = 0; i < steps; i++) fleet.step();

  rig.update(dt);
  building.update(fleet.waveProgress);
  stations.update(clock.remainder);
  robots.update(clock.remainder, rig.camera.position, now / 1000);
  dishes.update(clock.remainder, robots.grip);
  if (now >= nextUi) {
    nextUi = now + 150;
    refreshUi();
    if (robots.colorMode !== 'none') robots.recolor();
  }
  composer.render();
}
refreshUi();
renderer.setAnimationLoop(frame);

if (import.meta.env.DEV) Object.assign(window, { infiniteLoop: { get fleet() { return fleet; }, clock, rig, renderer, select, frame } });

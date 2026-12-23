import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ROBOTS, TASKS } from './catalog';
import { DEFAULT_SPEED, FLEET } from './config';
import { Building } from './scene/building';
import { CameraRig } from './scene/cameras';
import { loadRobots } from './scene/models';
import { Marker } from './scene/marker';
import { Robots } from './scene/robots';
import { Stations } from './scene/stations';
import { Things } from './scene/things';
import { Clock } from './sim/clock';
import { Fleet } from './sim/fleet';
import { LearningChart } from './ui/chart';
import { Hud } from './ui/hud';
import { Inspector } from './ui/inspector';
import { LoopPanel } from './ui/loop';
import { FleetMap } from './ui/map';
import { el, pct } from './ui/dom';
import { recentRate } from './sim/robot';
import './ui/style.css';

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
/** Add ?seed=123 to the address to repeat a run exactly. */
const urlSeed = new URLSearchParams(location.search).get('seed');
let fleet = new Fleet({ seed: urlSeed === null ? newSeed() : Number(urlSeed) >>> 0 });
const clock = new Clock(DEFAULT_SPEED);

// Renderer and scene
/** The area beside the side panel that holds the 3D view. */
const stage = document.querySelector<HTMLElement>('#stage')!;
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
const robots = new Robots(fleet, await loadRobots());
const things = new Things(fleet);
const selectedMarker = new Marker(0xf4553d, 1);
const hoverMarker = new Marker(0x14202e, 0.75);
scene.add(building.group, stations.group, robots.group, things.group, selectedMarker.group, hoverMarker.group);

const rig = new CameraRig(canvas, building.uprights);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  samples: 4,
  depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType),
}));
composer.addPass(new RenderPass(scene, rig.camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.35, 1.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());
document.querySelector('#loading')?.remove();

function resize(): void {
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  const ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  rig.resize(w, h);
}
new ResizeObserver(resize).observe(stage);
resize();

// Interface
let selected: number | null = null;
let hovered: number | null = null;
let lastShown = -1;
let shownCycles = -1;
const chart = new LearningChart((task) => {
  // Prefer a robot type other than the one last shown, so repeated clicks tour them.
  const at = fleet.robots.filter((r) => fleet.stations[r.id].task === task);
  const after = at.findIndex((r) => r.id > (selected ?? lastShown));
  select(at[Math.max(0, after)].id);
});
const loop = new LoopPanel();
const inspector = new Inspector(() => select(null), (by) => select(((selected ?? 0) + by + FLEET.size) % FLEET.size));
const map = new FleetMap(select, (id) => (hovered = id));
map.onKey((key) => {
  const id = selected === null ? (key.startsWith('Arrow') ? middleRobot() : null) : FleetMap.neighbour(selected, key);
  if (id !== null) select(id);
  return key.startsWith('Arrow');
});
const label = el('div', { class: 'label', hidden: '' });
const hud = new Hud({
  speed: (s) => (clock.speed = s),
  camera: (p) => {
    if (p === 'station') select(selected ?? middleRobot());
    else {
      rig.goTo(p);
      hud.setView(p);
    }
  },
  color: (m) => {
    robots.colorMode = m;
    robots.recolor();
  },
  panel: () => !document.querySelector('#app')!.classList.toggle('wide'),
  reset: () => {
    fleet = new Fleet({ seed: newSeed() });
    clock.remainder = 0;
    shownCycles = -1;
    for (const part of [stations, robots, things]) part.setFleet(fleet);
    refreshUi();
  },
});
hud.setView('wide');
rig.onManual = () => hud.setView(null);
const side = document.querySelector<HTMLElement>('#side')!;
side.append(hud.summary, inspector.root, loop.root, chart.root, map.root);
document.querySelector('#app')!.prepend(hud.top);
document.querySelector('#app')!.append(hud.about);
stage.append(label, hud.tools);

const middleRobot = () => Math.floor(FLEET.rows / 2) * FLEET.columns + FLEET.columns / 2;

function select(id: number | null): void {
  selected = id;
  inspector.update(fleet, id);
  // A selected robot takes the place of the loop and chart, so the headline and map stay in view.
  loop.root.hidden = chart.root.hidden = id !== null;
  map.update(fleet, robots.colorMode, selected, hovered);
  if (id === null) return;
  lastShown = id;
  side.scrollTop = 0;
  rig.goToStation(fleet.stations[id].x, fleet.stations[id].z, fleet.stations[id].task);
  hud.setView('station');
}

function refreshUi(): void {
  hud.update(fleet);
  loop.update(fleet);
  inspector.update(fleet, selected);
  map.update(fleet, robots.colorMode, selected, hovered);
  if (fleet.history.length !== shownCycles) {
    shownCycles = fleet.history.length;
    chart.update(fleet.history);
  }
}

// Name the robot under the mouse, so it is clear that robots can be selected.
let mouse: { x: number; y: number } | null = null;
canvas.addEventListener('pointermove', (e) => (mouse = e.pointerType === 'mouse' && e.buttons === 0 ? { x: e.clientX, y: e.clientY } : null));
canvas.addEventListener('pointerleave', () => {
  mouse = null;
  hovered = null;
});
function showHover(): void {
  if (mouse) hovered = pick(mouse.x, mouse.y);
  else if (down) hovered = null;
  canvas.style.cursor = mouse && hovered !== null ? 'pointer' : '';
  hoverMarker.update(hovered === null || hovered === selected ? null : fleet.stations[hovered], rig.camera.position);
  selectedMarker.update(selected === null ? null : fleet.stations[selected], rig.camera.position);
  label.hidden = hovered === null;
  if (hovered === null) return;
  const s = fleet.stations[hovered];
  const at = new THREE.Vector3(s.x, 1.95, s.z + 0.67).project(rig.camera);
  // A robot pointed at on the map may be out of view.
  if (at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1) label.hidden = true;
  const r = fleet.robots[hovered];
  const rate = recentRate(r);
  label.textContent = `${ROBOTS[r.kind].name}, ${TASKS[s.task].name.toLowerCase()}${rate === null ? '' : ` · ${pct(rate)} success`}`;
  const x = ((at.x + 1) / 2) * stage.clientWidth;
  const y = Math.max(44, ((1 - at.y) / 2) * stage.clientHeight - 24);
  label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}

// Click, but not drag, picks the nearest robot under the pointer.
let down: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  const from = down;
  down = null;
  if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) return;
  const id = pick(e.clientX, e.clientY);
  if (id !== null) select(id);
});

const raycaster = new THREE.Raycaster();
function pick(x: number, y: number): number | null {
  const box = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), rig.camera);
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
document.querySelector('#app')!.addEventListener('click', (e) => {
  if ((e as MouseEvent).detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
});

addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'h' && !e.metaKey && !e.ctrlKey && !e.altKey && !hud.about.open) hud.togglePanel();
  if (e.key === 'Escape' && !hud.about.open) select(null);
  if (e.key === ' ' && !(e.target instanceof HTMLButtonElement) && !hud.about.open) {
    e.preventDefault();
    hud.togglePause();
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
  things.update(clock.remainder, robots.grip, robots.left);
  showHover();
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

// Shared 3D viewer + cinematic step controller for the tool walkthroughs.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function createViewer(container, { fov = 32, bg = 0x070b14 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(window.innerWidth, window.innerHeight);
  labels.domElement.className = 'label-layer';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.Fog(bg, 160, 420);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0x9fb8ff, 0x0b1020, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(40, 90, 50);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 260 });
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5fd3ff, 0.35);
  rim.position.set(-60, 40, -70);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, 0.1, 800);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    labels.setSize(window.innerWidth, window.innerHeight);
  });

  // Smooth camera moves between steps (ease in-out), interrupted by the user grabbing the view.
  let tween = null;
  controls.addEventListener('start', () => { tween = null; });
  function flyTo(pos, target, seconds = 1.8) {
    // portrait screens see less sideways: back the camera off along its view line
    if (camera.aspect < 1) {
      const k = Math.min(2.4, 1 / camera.aspect ** 0.85);
      pos = pos.map((v, i) => target[i] + (v - target[i]) * k);
    }
    tween = {
      start: performance.now(), dur: seconds,
      p0: camera.position.clone(), p1: new THREE.Vector3(...pos),
      q0: controls.target.clone(), q1: new THREE.Vector3(...target),
    };
  }
  function update(dt) {
    if (tween) {
      // wall-clock progress, so slow frames (or a background tab) do not stretch the move
      tween.t = Math.min(1, (performance.now() - tween.start) / 1000 / tween.dur);
      const e = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.q0, tween.q1, e);
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }

  return { THREE, renderer, scene, camera, controls, labels, flyTo, update, key };
}

/** Load a Blender GLB. Returns the scene root and a map of its G_<group> empties. */
export async function loadModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  const groups = {};
  root.traverse((o) => {
    if (o.name.startsWith('G_')) groups[o.name.slice(2)] = o;
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  // Blender is Z-up; the glTF exporter already converts to Y-up.
  return { root, groups };
}

/**
 * Apply JS-tuned materials. `rules` is a list of [prefix, params]; the first prefix that matches
 * the mesh name wins. Only the baked AO map is kept from the GLB.
 */
export function applyMaterials(root, rules, aoIntensity = 1) {
  const made = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const rule = rules.find(([p]) => o.name.startsWith(p));
    if (!rule) return;
    const ao = o.material?.aoMap ?? null;
    const params = { ...rule[1] };
    const physical = params.physical;
    delete params.physical;
    const mat = physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
    if (ao && !params.transparent) { mat.aoMap = ao; mat.aoMapIntensity = aoIntensity; }
    o.material = mat;
    if (params.transparent) o.castShadow = false;
    if (!made.has(rule[0])) made.set(rule[0], []);
    made.get(rule[0]).push(mat);
  });
  return made;   // prefix -> materials, so the page can change them live
}

export function label(text, cls = '') {
  const el = document.createElement('div');
  el.className = `part-label ${cls}`;
  el.textContent = text;
  return new CSS2DObject(el);
}

/**
 * Step controller. steps: [{ chapter, title, sub, prompt, cam: [pos, target], enter() }]
 * Renders into #story-title, #tracker and #prompt.
 */
export function createStory(steps, { flyTo, onChange } = {}) {
  const $ = (id) => document.getElementById(id);
  let i = 0;
  const ol = $('tracker').querySelector('ol');
  // keep the prompt just above the control bar, whatever its height
  const bar = document.querySelector('.controls');
  if (bar) new ResizeObserver(() => document.documentElement.style.setProperty('--controls-h', `${bar.offsetHeight}px`)).observe(bar);
  // phone layout: a Data button opens the readout panel as a sheet
  const nav = $('tracker').querySelector('.nav');
  const dataBtn = document.createElement('button');
  dataBtn.className = 'data';
  dataBtn.textContent = 'Data';
  dataBtn.addEventListener('click', () => { document.body.classList.toggle('show-data'); dataBtn.classList.toggle('on'); });
  nav.prepend(dataBtn);
  ol.innerHTML = steps.map((s, k) => `<li><button data-k="${k}"><span class="n">${k + 1}</span><span class="lbl">${s.short}</span></button></li>`).join('');
  ol.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(+b.dataset.k); });
  $('tracker').querySelector('.next').addEventListener('click', () => go(i + 1));
  $('tracker').querySelector('.back').addEventListener('click', () => go(i - 1));
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') go(i + 1);
    if (e.key === 'ArrowLeft') go(i - 1);
  });

  // on phones the tracker sits right under the title, whose height depends on the step
  function placeTracker() {
    const tr = $('tracker');
    if (!matchMedia('(max-width: 720px)').matches) { tr.style.top = ''; return; }
    tr.style.top = `${Math.round(document.querySelector('.story-title').getBoundingClientRect().bottom + 8)}px`;
  }
  window.addEventListener('resize', placeTracker);

  function go(k, instant = false) {
    i = Math.max(0, Math.min(steps.length - 1, k));
    document.body.dataset.step = i;
    // panels tagged data-step="0 2" show only on those steps
    document.querySelectorAll('[data-step]').forEach((el) => { if (el !== document.body) el.style.display = el.dataset.step.split(' ').includes(String(i)) ? '' : 'none'; });
    const secs = [...document.querySelectorAll('.readout section')];
    secs.forEach((el) => el.classList.remove('first-visible'));
    secs.find((el) => el.style.display !== 'none')?.classList.add('first-visible');
    const s = steps[i];
    $('chapter').textContent = s.chapter;
    $('step-title').textContent = s.title;
    $('step-sub').innerHTML = s.sub;
    $('prompt').innerHTML = s.prompt;
    [...ol.children].forEach((li, k2) => { li.className = k2 === i ? 'on' : k2 < i ? 'done' : ''; });
    $('tracker').querySelector('.next').disabled = i === steps.length - 1;
    $('tracker').querySelector('.back').disabled = i === 0;
    placeTracker();
    if (flyTo && s.cam) flyTo(s.cam[0], s.cam[1], instant ? 0.001 : 1.8);
    s.enter?.();
    onChange?.(i, s);
  }
  return { go, get index() { return i; }, setPrompt: (html) => { $('prompt').innerHTML = html; } };
}

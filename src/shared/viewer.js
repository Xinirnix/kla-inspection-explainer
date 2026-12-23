// Shared 3D viewer + cinematic step controller for the tool walkthroughs.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const isCompact = () => matchMedia('(max-width: 900px)').matches;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A colour brighter than white, so it glows through the bloom pass. Use for lasers, LEDs, sparks. */
export const glow = (hex, k = 5) => new THREE.Color(hex).multiplyScalar(k);

/** Backdrop: a large sphere around the camera, faintly lit at the horizon, so nothing floats in black. */
function makeBackdrop(bg) {
  const geo = new THREE.SphereGeometry(400, 32, 48);
  const low = new THREE.Color(bg).multiplyScalar(0.8), horizon = new THREE.Color(0x1b2a40), high = new THREE.Color(bg);
  const col = new Float32Array(geo.attributes.position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < col.length / 3; i++) {
    const y = geo.attributes.position.getY(i) / 400;               // -1 .. 1
    const k = Math.exp(-((y - 0.02) ** 2) / 0.06);
    c.copy(y > 0 ? high : low).lerp(horizon, k * 0.75).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, dithering: true }));
  m.renderOrder = -10;
  m.frustumCulled = false;
  m.name = 'backdrop';
  return m;
}

/** Clean-room floor: soft pool of light with tile joints, fading out into the backdrop. */
function makeFloor(y) {
  const N = 1024, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const pool = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  pool.addColorStop(0, 'rgba(38,46,60,1)'); pool.addColorStop(0.45, 'rgba(26,33,46,0.8)'); pool.addColorStop(1, 'rgba(20,30,46,0)');
  g.fillStyle = pool; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = 'rgba(8,13,22,0.6)'; g.lineWidth = 1.5;
  for (let i = 0; i <= 26; i++) { const v = (i / 26) * N; g.beginPath(); g.moveTo(v, 0); g.lineTo(v, N); g.moveTo(0, v); g.lineTo(N, v); g.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.CircleGeometry(260, 64), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, metalness: 0.2, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  m.renderOrder = -5;
  m.name = 'floor';
  return m;
}

/**
 * Full-screen 3D view shared by every walkthrough.
 * floor: 'auto' puts a clean-room floor under the model, a number sets its height, false leaves it out.
 * Quality adapts to the device: bloom on desktops, dropped (then resolution) when frames get slow.
 * ?q=high or ?q=low in the URL pins it.
 */
export function createViewer(container, { fov = 32, bg = 0x070b14, floor = 'auto', bloom = 0.45 } = {}) {
  const loader = document.createElement('div');
  loader.className = 'stage-loader';
  loader.setAttribute('role', 'status');
  loader.innerHTML = '<span></span><p>Loading the 3D model…</p>';
  document.body.appendChild(loader);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    loader.classList.add('failed');
    loader.querySelector('p').textContent = 'This page needs WebGL, which this browser or device has switched off.';
    throw e;
  }
  let W = window.innerWidth, H = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(W, H);
  labels.domElement.className = 'label-layer';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.Fog(0x0e1826, 160, 420);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const backdrop = makeBackdrop(bg);
  scene.add(backdrop);

  const hemi = new THREE.HemisphereLight(0xa9c2ff, 0x1a2438, 0.45);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e6, 1.45);
  key.position.set(40, 90, 50);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 260 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  key.shadow.intensity = 0.8;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5fd3ff, 0.5);
  rim.position.set(-60, 40, -70);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fa8d8, 0.25);
  fill.position.set(-70, 30, 60);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(fov, W / H, 0.1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  // ---- glow (bloom), only where the device can afford it ----
  const q = new URLSearchParams(location.search).get('q');
  let composer = null;
  if (q === 'high' || (q !== 'low' && !matchMedia('(pointer: coarse)').matches)) {
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), bloom, 0.45, 2.0));
    composer.addPass(new OutputPass());
  }
  function dropBloom() { composer.passes.forEach((p) => p.dispose?.()); composer.dispose(); composer = null; }
  // watch the frame time: first drop the bloom, then the resolution
  let slow = 0, seen = 0;
  function watchQuality(ms) {
    if (q || document.hidden || ms > 1000 || ++seen < 30) return;    // skip start-up and background-tab gaps
    slow = Math.max(0, slow + (ms > 30 ? 1 : -1));
    if (slow < 45) return;
    slow = 0;
    if (composer) dropBloom();
    else if (renderer.getPixelRatio() > 1) renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.75));
  }

  // ---- framing: the subject sits in the middle of the part of the screen the panels leave free ----
  const hud = { free: { l: 0, t: 0, r: W, b: H }, rects: [] };
  function measureHud() {
    const rect = (sel) => { const el = document.querySelector(sel); const r = el?.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; };
    const controlsR = rect('.controls'), promptR = rect('.prompt'), trackerR = rect('.tracker'), readoutR = rect('.readout');
    const compact = isCompact();
    hud.free = compact
      ? { l: 0, r: W, t: trackerR ? trackerR.bottom : 0, b: promptR?.top ?? controlsR?.top ?? H }
      : { l: 0, r: readoutR ? readoutR.left : W, t: 0, b: controlsR?.top ?? H };
    hud.rects = [rect('.story-title'), trackerR, readoutR, promptR, controlsR, ...[...document.querySelectorAll('[data-hud]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0)].filter(Boolean);
  }
  const off = { x: 0, y: 0, set: false };
  function applyOffset(dt) {
    const f = hud.free;
    const tx = (f.l + f.r) / 2 - W / 2, ty = (f.t + f.b) / 2 - H / 2;
    const k = off.set ? 1 - Math.exp(-dt * 5) : 1;
    off.x += (tx - off.x) * k; off.y += (ty - off.y) * k; off.set = true;
    camera.setViewOffset(W, H, -off.x, -off.y, W, H);
  }

  window.addEventListener('resize', () => {
    W = window.innerWidth; H = window.innerHeight;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H);
    composer?.setSize(W, H);
    labels.setSize(W, H);
    off.set = false;
    measureHud();
    if (last && !userMoved) flyTo(last[0], last[1], 0.001);
  });

  // Smooth camera moves between steps (ease in-out), interrupted by the user grabbing the view.
  let tween = null, last = null, userMoved = false;
  const reset = document.createElement('button');
  reset.className = 'reset-view';
  reset.textContent = '⟲ Reset view';
  reset.addEventListener('click', () => flyTo(last[0], last[1], 0.9));
  document.body.appendChild(reset);
  controls.addEventListener('start', () => { tween = null; userMoved = true; if (last) reset.classList.add('on'); });
  // portrait screens see less sideways: back the camera off along its view line, and the fog with it
  const backOff = () => (camera.aspect < 1 ? Math.min(2.4, 1 / camera.aspect ** 0.85) : 1);
  function flyTo(pos, target, seconds = 1.8) {
    last = [pos, target];
    userMoved = false;
    reset.classList.remove('on');
    const k = backOff();
    if (k > 1) pos = pos.map((v, i) => target[i] + (v - target[i]) * k);
    tween = {
      start: performance.now(), dur: reducedMotion() ? 0.001 : seconds,
      p0: camera.position.clone(), p1: new THREE.Vector3(...pos),
      q0: controls.target.clone(), q1: new THREE.Vector3(...target),
    };
  }

  // ---- labels: keep them on screen, off the panels and off each other ----
  const P = new THREE.Vector3();
  function placeLabels() {
    const f = hud.free, placed = [];
    scene.traverse((o) => {
      if (!o.isCSS2DObject) return;
      const el = o.element;
      if (el.parentNode === null || el.style.display === 'none' || el.style.opacity === '0') { el.classList.remove('off'); return; }
      o.getWorldPosition(P).project(camera);
      const x = (P.x * 0.5 + 0.5) * W, y = (-P.y * 0.5 + 0.5) * H;
      const key2 = el.textContent;
      if (o.userData.txt !== key2) { o.userData.txt = key2; o.userData.w = el.offsetWidth; o.userData.h = el.offsetHeight; }
      const w = o.userData.w / 2, h = o.userData.h / 2;
      // the point itself is out of view: no label
      if (x < f.l - 10 || x > f.r + 10 || y < f.t - 10 || y > f.b + 10) { el.classList.add('off'); return; }
      const nx = Math.max(f.l + w + 6, Math.min(f.r - w - 6, x));
      const ny0 = Math.max(f.t + h + 6, Math.min(f.b - h - 6, y));
      const hits = (yy) => hud.rects.some((r) => nx + w > r.left && nx - w < r.right && yy + h > r.top && yy - h < r.bottom)
        || placed.some((r) => nx + w + 4 > r.l && nx - w - 4 < r.r && yy + h + 2 > r.t && yy - h - 2 < r.b);
      const ny = [0, -1, 1, -2, 2].map((k) => ny0 + k * (2 * h + 4)).find((yy) => !hits(yy));
      if (ny === undefined) { el.classList.add('off'); return; }
      el.classList.remove('off');
      el.style.translate = `${(nx - x).toFixed(1)}px ${(ny - y).toFixed(1)}px`;
      placed.push({ l: nx - w, r: nx + w, t: ny - h, b: ny + h });
    });
  }

  // first frame: the model is in, so put the floor under it and lift the curtain
  let ready = false, fogBase = null;
  function start() {
    ready = true;
    fogBase = [scene.fog.near, scene.fog.far];
    if (floor !== false) {
      let y = floor;
      if (floor === 'auto') {
        const model = scene.children.find((o) => o.userData.isModel);
        y = model ? new THREE.Box3().setFromObject(model).min.y - 0.05 : null;
      }
      if (y !== null) scene.add(makeFloor(y));
    }
    loader.classList.add('done');
    setTimeout(() => loader.remove(), 700);
  }

  let n = 0, prev = 0;
  function update(dt) {
    if (!ready) start();
    const now = performance.now();
    if (prev) watchQuality(now - prev);
    prev = now;
    if (n++ % 12 === 0) measureHud();
    if (tween) {
      // wall-clock progress, so slow frames (or a background tab) do not stretch the move
      tween.t = Math.min(1, (now - tween.start) / 1000 / tween.dur);
      const e = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.q0, tween.q1, e);
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    const k = backOff();
    scene.fog.near = fogBase[0] * k; scene.fog.far = fogBase[1] * k;
    backdrop.position.copy(camera.position);
    applyOffset(dt);
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    labels.render(scene, camera);
    placeLabels();
  }

  return { THREE, renderer, scene, camera, controls, labels, flyTo, update, key, fill, rim, hemi };
}

/** Load a Blender GLB. Returns the scene root and a map of its G_<group> empties. */
export async function loadModel(url) {
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(url);
  } catch (e) {
    const l = document.querySelector('.stage-loader');
    if (l) { l.classList.add('failed'); l.querySelector('p').textContent = 'The 3D model did not load. Check your connection and reload the page.'; }
    throw e;
  }
  const root = gltf.scene;
  root.userData.isModel = true;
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
    // no surface is brighter than light grey paint: pure white blows out under the lamps
    const top = Math.max(mat.color.r, mat.color.g, mat.color.b);
    if (top > 0.52 && !params.map) mat.color.multiplyScalar(0.52 / top);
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

const METAS = import.meta.glob('../*/meta.js', { eager: true, import: 'default' });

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
  nav.querySelector('.back').innerHTML = '←<span class="w"> Back</span>';
  $('prompt').setAttribute('aria-live', 'polite');
  // phone layout: the explanation is cut to two lines, a tap opens it
  $('step-sub').addEventListener('click', () => { if (isCompact()) { $('step-sub').classList.toggle('open'); placeTracker(); } });
  // the source note folds away, so the panel shows the live numbers first
  document.querySelectorAll('.readout .fine').forEach((p) => {
    const d = document.createElement('details');
    d.className = 'sources';
    d.innerHTML = '<summary>What KLA states, what is assumed</summary>';
    p.replaceWith(d);
    d.appendChild(p);
  });
  // after the last step, Next leads on to the next explainer
  const here = location.pathname.replace(/\/(index\.html)?$/, '').split('/').pop();
  const order = Object.entries(METAS).map(([path, m]) => ({ slug: path.split('/')[1], ...m })).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  const following = order[order.findIndex((p) => p.slug === here) + 1];
  ol.innerHTML = steps.map((s, k) => `<li><button data-k="${k}"><span class="n">${k + 1}</span><span class="lbl">${s.short}</span></button></li>`).join('');
  ol.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(+b.dataset.k); });
  $('tracker').querySelector('.next').addEventListener('click', () => { if (i < steps.length - 1) go(i + 1); else if (following) location.href = `../${following.slug}/`; });
  $('tracker').querySelector('.back').addEventListener('click', () => go(i - 1));
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') go(i + 1);
    if (e.key === 'ArrowLeft') go(i - 1);
  });

  // on phones the tracker sits right under the title, whose height depends on the step
  function placeTracker() {
    const tr = $('tracker');
    if (!isCompact()) { tr.style.top = ''; return; }
    tr.style.top = `${Math.round(document.querySelector('.story-title').getBoundingClientRect().bottom + 8)}px`;
    document.documentElement.style.setProperty('--tracker-b', `${Math.round(tr.getBoundingClientRect().bottom + 8)}px`);
  }
  window.addEventListener('resize', placeTracker);

  // #step-3 in the address opens that step, so a step can be shared as a link
  let started = false;
  const fromHash = () => { const m = /^#step-(\d+)$/.exec(location.hash); return m ? +m[1] - 1 : null; };
  window.addEventListener('hashchange', () => { const k = fromHash(); if (k !== null && k !== i) go(k); });

  function go(k, instant = false) {
    if (!started) { started = true; k = fromHash() ?? k; } else history.replaceState(null, '', `#step-${Math.max(0, Math.min(steps.length - 1, k)) + 1}`);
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
    [...ol.children].forEach((li, k2) => { if (k2 === i) li.firstChild.setAttribute('aria-current', 'step'); else li.firstChild.removeAttribute('aria-current'); });
    $('step-sub').classList.remove('open');
    const next = $('tracker').querySelector('.next'), end = i === steps.length - 1;
    next.disabled = end && !following;
    next.textContent = end && following ? 'Next tool →' : 'Next →';
    next.title = end && following ? following.title : '';
    $('tracker').querySelector('.back').disabled = i === 0;
    placeTracker();
    if (flyTo && s.cam) flyTo(s.cam[0], s.cam[1], instant ? 0.001 : 1.8);
    s.enter?.();
    onChange?.(i, s);
  }
  return { go, get index() { return i; }, setPrompt: (html) => { $('prompt').innerHTML = html; } };
}

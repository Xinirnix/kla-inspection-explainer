// Look of a patterned wafer and of the operator console, shared by the bbp, voyager and esl10 pages.
import * as THREE from 'three';
import { glow } from '../shared/viewer.js';

export const N_DIE = 15;          // dies across the wafer in every map and texture [assumed]

/** One die as seen from above: memory arrays, logic, I/O ring and scribe lines. Drawn near-neutral; the page tints it. */
export function dieTexture(px = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  const u = px / 64;
  let s = 21;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x * u, y * u, w * u, h * u); };
  rect(0, 0, 64, 64, '#5a5f6b');                              // scribe line
  for (let k = 0; k < 9; k++) { rect(4 + k * 6.6, 0.4, 1.6, 0.8, '#a9afbb'); rect(0.4, 4 + k * 6.6, 0.8, 1.6, '#a9afbb'); }   // test pads in it
  rect(1.8, 1.8, 60.4, 60.4, '#8e95a6');
  for (let k = 0; k < 28; k++) for (const [x, y] of [[3.6 + k * 2.06, 2.6], [3.6 + k * 2.06, 60.2], [2.6, 3.6 + k * 2.06], [60.2, 3.6 + k * 2.06]]) rect(x, y, 1.2, 1.2, '#d6dbe4');
  const array = (x, y, w, h, a, b, step) => {
    rect(x, y, w, h, a);
    for (let q = 0; q < w; q += step) rect(x + q, y, step * 0.42, h, b);
    for (let q = 0; q < h; q += h / 4) rect(x, y + q, w, 0.35, '#565c69');
  };
  array(5.5, 5.5, 25, 17, '#9aa6c4', '#b9c4dc', 0.5);
  array(33.5, 5.5, 25, 17, '#9aa6c4', '#b9c4dc', 0.5);
  array(5.5, 42, 15, 16.5, '#a59cc0', '#c4bcd8', 0.7);
  array(43.5, 42, 15, 16.5, '#a59cc0', '#c4bcd8', 0.7);
  rect(5.5, 24.5, 53, 15.5, '#7d8597');
  for (let k = 0; k < 520; k++) {                             // standard-cell logic
    const v = 120 + rnd() * 90;
    rect(6 + rnd() * 50.5, 24.8 + Math.floor(rnd() * 24) * 0.62, 0.4 + rnd() * 2, 0.42, `rgb(${v * 0.96 | 0},${v | 0},${v * 1.08 | 0})`);
  }
  rect(23, 42, 18, 16.5, '#8790a3');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rect(23.8 + i * 4.3, 42.8 + j * 4, 3.6, 3.3, ['#aab4c8', '#9aa3b7', '#b7b0c9', '#9fb1bd'][(i + j * 3) % 4]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

/** Planar UVs so a canvas lies on a disc of the given radius, seen from above. */
export function planarUV(mesh, half) {
  const geo = mesh.geometry, pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / (2 * half) + 0.5; uv[2 * i + 1] = 0.5 - pos.getZ(i) / (2 * half); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Patterned-wafer material: status canvas x repeated die pattern, plus the rainbow a chip pattern
 * throws because it is a diffraction grating: wavelength = pitch * (sin in + sin out) / order.
 */
export function patternedWafer(mesh, R, statusCanvas, lightDir) {
  planarUV(mesh, R);
  const tex = new THREE.CanvasTexture(statusCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const u = { uDie: { value: dieTexture() }, uTint: { value: new THREE.Color(1, 1, 1) }, uL: { value: lightDir.clone().normalize() }, uRainbow: { value: 0.55 } };
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.24, metalness: 0.75, iridescence: 0.35, iridescenceThicknessRange: [280, 420] });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTx; varying vec3 vTz;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvTx = normalMatrix * vec3(1.,0.,0.); vTz = normalMatrix * vec3(0.,0.,1.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTx; varying vec3 vTz;
      uniform sampler2D uDie; uniform vec3 uTint; uniform vec3 uL; uniform float uRainbow;
      vec3 bump3(vec3 x) { return max(vec3(0.), 1. - x * x); }
      vec3 spectrum(float w) { return bump3(vec3(4. * (w - .75), 4. * (w - .5), 4. * (w - .22))); }
      vec3 grating(float s) {
        vec3 c = vec3(0.);
        for (int m = 1; m <= 3; m++) c += spectrum((1500. * abs(s) / float(m) - 400.) / 300.) / float(m);
        return c;
      }`)
      .replace('#include <map_fragment>', `vec4 status = texture2D(map, vMapUv);
      vec3 die = texture2D(uDie, vMapUv * ${N_DIE.toFixed(1)}).rgb;
      diffuseColor.rgb *= status.rgb * die * uTint;`)
      .replace('#include <opaque_fragment>', `vec3 Hs = normalize(vViewPosition) + (viewMatrix * vec4(uL, 0.)).xyz;
      float gx = dot(Hs, normalize(vTx)), gz = dot(Hs, normalize(vTz));
      outgoingLight += uRainbow * die * status.rgb * (grating(gx) * exp(-.9 * gz * gz) + grating(gz) * exp(-.9 * gx * gx));
      #include <opaque_fragment>`);
  };
  mesh.material = mat;
  return { mat, tex, tint: u.uTint.value, rainbow: u.uRainbow };
}

/** Die rows of a serpentine scan. t = 0..1 over the wafer; x, z = spot position in wafer radii. */
export function serpentine(t) {
  const q = Math.min(0.99999, Math.max(0, t)) * N_DIE;
  const row = Math.floor(q), dir = row % 2 ? -1 : 1;
  const z = ((row + 0.5) / N_DIE) * 2 - 1;
  const half = Math.sqrt(Math.max(0, 1 - z * z));
  return { row, dir, x: dir * ((q - row) * 2 - 1) * half, z };
}

/** Status canvas multiplied over the die pattern: scanned dies bright, the rest dim. */
export function drawStatus(canvas, scan) {
  const N = canvas.width, g = canvas.getContext('2d'), d = N / N_DIE;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, N, N);
  if (!scan) return;
  g.fillStyle = '#a3acbf';
  for (let j = scan.row; j < N_DIE; j++) for (let i = 0; i < N_DIE; i++) {
    const x = ((i + 0.5) / N_DIE) * 2 - 1;
    const done = j === scan.row && (scan.dir > 0 ? x <= scan.x : x >= scan.x);
    if (!done) g.fillRect(i * d, j * d, d, d);
  }
}
/** Changes only when another die is done, so the texture is not uploaded every frame. */
export const scanKey = (s) => (s ? s.row * 100 + Math.floor((s.x + 1) * 0.5 * N_DIE) : -1);

// ---------- light ----------
/** Glowing light volume along y from an [r, y] outline. */
export function lightShape(points, color, opacity, k = 3) {
  const m = new THREE.Mesh(
    new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 48),
    new THREE.MeshBasicMaterial({ color: glow(color, k), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 2;
  return m;
}

/** Soft round halo that always faces the viewer. */
export function halo(color, size, opacity = 0.8, k = 2) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.5)'); r.addColorStop(0.5, 'rgba(255,255,255,0.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: glow(color, k), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  s.renderOrder = 3;
  return s;
}

/** Materials every one of these machines shares: section faces, glass, coils, console. */
export const COMMON_MATERIALS = [
  ['cut_coil', { color: 0xe08a3c, roughness: 0.45, metalness: 0.55, emissive: 0x4a2206, side: THREE.DoubleSide }],
  ['cut_mirror', { color: 0x9fb2c8, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }],
  ['cut_', { color: 0xb5614a, roughness: 0.75, metalness: 0.05, emissive: 0x1c0a05, side: THREE.DoubleSide }],     // section faces, as in a technical cutaway
  ['glass_', { physical: true, color: 0x9fdcff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1, emissive: 0x0a2a3c }],
  ['coil_', { color: 0xb8702c, roughness: 0.4, metalness: 0.75, side: THREE.DoubleSide }],
  ['console_keys', { color: 0x46505f, roughness: 0.6, metalness: 0.1 }],
  ['console_vents', { color: 0x07090d, roughness: 0.8, metalness: 0.1 }],
  ['console_', { color: 0x232a35, roughness: 0.45, metalness: 0.45 }],
];

// ---------- console ----------
export const SCREEN = [1280, 800];
/** Live canvas on the monitor. Unlit, so no reflection washes out the numbers. */
export function screenOn(G, canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.flipY = false;                   // glTF UV convention
  G.console.traverse((o) => { if (o.isMesh && o.name.startsWith('console_screen')) { o.material = new THREE.MeshBasicMaterial({ map: tex }); o.castShadow = o.receiveShadow = false; } });
  return tex;
}
export function screenCanvas() {
  const c = document.createElement('canvas');
  [c.width, c.height] = SCREEN;       // fixed size before the texture is first uploaded
  return c;
}

/** Title bar and a column of big numbers on the right. rows: [name, value, colour]. */
export function drawConsole(canvas, title, rows, note = '') {
  const [W, H] = SCREEN, g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.textAlign = 'left';
  g.fillStyle = '#081019'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#0f1c2b'; g.fillRect(0, 0, W, 84);
  g.fillStyle = '#5fd3ff'; g.fillRect(0, 82, W, 3);
  g.font = '600 38px "IBM Plex Mono", monospace';
  g.fillText(title, 36, 55);
  if (note) { g.font = '500 26px "IBM Plex Mono", monospace'; g.fillStyle = '#aab3c0'; g.textAlign = 'right'; g.fillText(note, W - 36, 53); g.textAlign = 'left'; }
  const h = (H - 120) / rows.length;
  rows.forEach(([k, v, col = '#f1f4f8'], i) => {
    const y = 104 + i * h;
    g.fillStyle = '#0d1826'; g.fillRect(836, y, 412, h - 12);
    g.font = '500 25px "IBM Plex Mono", monospace'; g.fillStyle = '#93a0b2'; g.fillText(k, 858, y + 36);
    g.fillStyle = col;
    let px = Math.min(58, h * 0.46);
    do { g.font = `600 ${px}px "IBM Plex Mono", monospace`; px -= 3; } while (g.measureText(v).width > 372 && px > 20);
    g.fillText(v, 858, y + h - 30);
  });
  return g;
}

/** Camera straight in front of the console screen, slightly off axis so it still reads as an object. */
export function screenCam(G, { dist = 50, side = 0.16, up = 1.8 } = {}) {
  let mesh;
  G.console.traverse((o) => { if (o.name.startsWith('console_screen')) mesh = o; });
  mesh.updateWorldMatrix(true, false);
  const box = new THREE.Box3().setFromObject(mesh), c = box.getCenter(new THREE.Vector3());
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(G.console.getWorldQuaternion(new THREE.Quaternion()));
  n.y = 0.213;                         // the screen leans back 12 degrees
  const r = new THREE.Vector3(n.z, 0, -n.x);
  const p = c.clone().addScaledVector(n.normalize(), dist).addScaledVector(r, dist * side);
  return [p.toArray(), [c.x, c.y + up, c.z]];
}

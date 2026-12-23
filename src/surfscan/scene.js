// 3D scene for the unpatterned-wafer inspector: GLB parts from Blender, materials tuned here,
// plus the parts that are pure light (laser beams, the spot, scattered rays, defect markers).
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import { COMMON_MATERIALS, lightShape, halo, screenOn } from '../bbp/wafer.js';
import glbUrl from './surfscan.glb?url';
import { INCIDENCE_DEG } from './model.js';

export const WZ = 4.6;          // wafer surface height (scene units, 1 unit = 10 mm)
export const R = 15;            // wafer radius in scene units
const UNITS_PER_M = 100;

const BEAM = 0x9b6bff;          // DUV is invisible: drawn violet so you can see it
const PORTS = [[35, 30], [90, 30], [145, 30], [30, 62], [90, 62], [150, 62]];   // same as in the Blender script

export const MATERIALS = [
  ['base_slab', { color: 0x1d2330, roughness: 0.8, metalness: 0.05 }],          // granite
  ['base_frame', { color: 0x141923, roughness: 0.6, metalness: 0.4 }],
  ['base_foot', { color: 0x2a303b, roughness: 0.5, metalness: 0.6 }],
  ['base_tower', { color: 0x6d7887, roughness: 0.5, metalness: 0.3 }],
  ['base_cable', { color: 0x12151b, roughness: 0.7, metalness: 0.1 }],
  ['base_motor', { color: 0x8a6a35, roughness: 0.4, metalness: 0.7 }],
  ['base_', { color: 0xa7b0bd, roughness: 0.45, metalness: 0.9 }],                 // rails
  ['enclosure_', { color: 0xc9d3e0, roughness: 0.15, metalness: 0.0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }],
  ['stage_cable', { color: 0x12151b, roughness: 0.7, metalness: 0.1 }],
  ['stage_', { color: 0x4b5564, roughness: 0.4, metalness: 0.7 }],
  ['spindle_motor', { color: 0x39414e, roughness: 0.35, metalness: 0.75 }],
  ['spindle_grip', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.2, emissive: 0x0b3140 }],
  ['spindle_', { color: 0xb8c0cc, roughness: 0.25, metalness: 0.9 }],
  ['wafer_disc', { physical: true, color: 0x9aa3b4, roughness: 0.06, metalness: 0.95, iridescence: 0, iridescenceIOR: 1.46 }],
  ['collector_dome', { color: 0x9fabb9, roughness: 0.2, metalness: 1.0, side: THREE.DoubleSide }],
  ['collector_', { color: 0x8c96a5, roughness: 0.3, metalness: 0.85 }],
  ['lit_ring', { color: 0x0c2a20, roughness: 0.4, emissive: 0x000000 }],
  ['detectors_', { color: 0x2c333f, roughness: 0.35, metalness: 0.6 }],
  ['laser_', { color: 0xaab3c0, roughness: 0.4, metalness: 0.4 }],
  ...COMMON_MATERIALS,
];

// How the wafer looks for each surface KLA lists (bare Si, smooth film, rough film, resist).
// mirror = share of the sharp reflection on top of the surface's own colour.
export const SURFACE_LOOK = {
  bare:   { color: 0xb4bdcb, roughness: 0.04, metalness: 1.0, iridescence: 0, mirror: 0.42 },
  smooth: { color: 0x3b4fa8, roughness: 0.1, metalness: 0.7, iridescence: 1, iridescenceThicknessRange: [250, 420], mirror: 0.32 },
  rough:  { color: 0x7d746e, roughness: 0.6, metalness: 0.5, iridescence: 0, mirror: 0 },
  resist: { color: 0xb87a26, roughness: 0.2, metalness: 0.35, iridescence: 0.6, iridescenceThicknessRange: [300, 500], mirror: 0.16 },
};

const MIRROR_SHADER = {
  name: 'WaferMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uShare: { value: 0.5 } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv4; void main() { vUv4 = textureMatrix * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uShare; varying vec4 vUv4;
    void main() { gl_FragColor = vec4(texture2DProj(tDiffuse, vUv4).rgb * color, uShare);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
};

export async function buildScene(scene, screenCanvas) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS, 1.0);
  mats.get('wafer_disc')[0].envMapIntensity = 2.4;
  mats.get('collector_dome')[0].envMapIntensity = 1.6;

  const screenTex = screenOn(G, screenCanvas);     // the live wafer map

  // polished silicon is a real mirror: the optics above it show in it
  const mirror = new Reflector(new THREE.CircleGeometry(R - 0.12, 96), { textureWidth: 1024, textureHeight: 1024, shader: MIRROR_SHADER, color: 0xe6edf7 });
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.012;
  mirror.renderOrder = 1;
  G.wafer.add(mirror);

  // ---- beams and spot (world space; the optics never move) ----
  const a = THREE.MathUtils.degToRad(INCIDENCE_DEG);
  const spot = new THREE.Vector3(0, WZ + 0.02, 0);
  const oblTip = new THREE.Vector3(-Math.sin(a) * 11.1, WZ + Math.cos(a) * 11.1, 0);   // front lens of the oblique laser
  const niTip = new THREE.Vector3(0, WZ + 10.1, 0);
  // a beam is a hot core inside a soft sleeve
  const beam = (from, to, r, color = BEAM, k = 4) => {
    const len = from.distanceTo(to), g = new THREE.Group();
    const core = lightShape([[r * 0.45, -len / 2], [r * 0.45, len / 2]], color, 0.9, k);
    const sleeve = lightShape([[r * 1.7, -len / 2], [r * 1.7, len / 2]], color, 0.16, 1.6);
    g.add(core, sleeve);
    g.position.copy(from).add(to).multiplyScalar(0.5);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    g.userData.set = (o) => { core.material.opacity = 0.9 * o; sleeve.material.opacity = 0.16 * o; g.visible = o > 0.01; };
    scene.add(g);
    return g;
  };
  const beamObl = beam(oblTip, spot, 0.13);
  const beamNi = beam(niTip, spot, 0.13);
  // specular reflection of the oblique beam leaves at the mirror angle and hits a beam dump
  const reflEnd = new THREE.Vector3(Math.sin(a) * 12, WZ + Math.cos(a) * 12, 0);
  const beamRefl = beam(spot, reflEnd, 0.12);
  beamRefl.userData.set(0.55);

  // spot: a grazing beam is stretched by 1/cos(θ) along the plane of incidence
  const spotMesh = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshBasicMaterial({ color: glow(0xe6dcff, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  spotMesh.rotation.x = -Math.PI / 2;
  spotMesh.position.copy(spot);
  spotMesh.renderOrder = 3;
  scene.add(spotMesh);
  const glowS = halo(BEAM, 2.2, 0.5, 1.6);
  glowS.position.copy(spot).add(new THREE.Vector3(0, 0.15, 0));
  scene.add(glowS);

  // ---- scattered rays from the spot to the six detector ports ----
  const rays = PORTS.map(([az, el]) => {
    const A = THREE.MathUtils.degToRad(az), E = THREE.MathUtils.degToRad(el), d = 8.4;
    // Blender (x, y, z) -> three (x, z, -y)
    const p = new THREE.Vector3(d * Math.cos(E) * Math.cos(A), WZ + 0.9 + d * Math.sin(E), -d * Math.cos(E) * Math.sin(A));
    return beam(spot, p, 0.1, 0x4dffa0, 3);
  });

  // ---- defect markers live on the wafer, so they spin and translate with it ----
  const markers = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(), 400);
  markers.count = 0;
  markers.frustumCulled = false;
  G.wafer.add(markers);

  // the highlighted "probe" defect the sliders describe, at a fixed spot on the wafer
  const probe = new THREE.Group();
  const probeRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.53, 40), new THREE.MeshBasicMaterial({ color: 0xffb35c, side: THREE.DoubleSide, transparent: true }));
  probeRing.rotation.x = -Math.PI / 2;
  const probeDot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb35c }));
  probe.add(probeRing, probeDot);
  G.wafer.add(probe);

  // ---- labels ----
  const L = {
    wafer: label('300 mm wafer'), spindle: label('spindle + edge grip'), stage: label('radial stage'),
    obl: label('oblique laser'), ni: label('normal-incidence laser (NI)'), coll: label('collector mirror (cut open)'),
    det: label('detectors'), probe: label('probe defect'), refl: label('mirror beam → dump'),
  };
  L.wafer.position.set(-9, WZ + 0.6, 9); scene.add(L.wafer);
  L.spindle.position.set(8, 4.8, -8); G.stage.add(L.spindle);
  L.stage.position.set(3, 1.5, 7); G.stage.add(L.stage);
  L.obl.position.copy(oblTip).add(new THREE.Vector3(-1.5, 2.6, 0)); scene.add(L.obl);
  L.ni.position.set(3.4, WZ + 11.4, 0); scene.add(L.ni);
  L.coll.position.set(5.5, WZ + 6.8, -3); scene.add(L.coll);
  L.det.position.set(-6.4, WZ + 9.6, -4); scene.add(L.det);
  L.probe.position.set(0, 1.1, 0); probe.add(L.probe);
  L.refl.position.copy(reflEnd).add(new THREE.Vector3(-1, 1.2, 0)); scene.add(L.refl);

  return {
    root, G, mats, screenTex, spot, beams: { obl: beamObl, ni: beamNi, refl: beamRefl }, spotMesh, glow: glowS, mirror,
    rays, markers, probe, probeDot, probeRing, L, UNITS_PER_M,
  };
}

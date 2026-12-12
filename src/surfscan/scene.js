// 3D scene for the unpatterned-wafer inspector: GLB parts from Blender, materials tuned here,
// plus the parts that are pure light (laser beams, the spot, scattered rays, defect markers).
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './surfscan.glb?url';
import { INCIDENCE_DEG } from './model.js';

export const WZ = 4.6;          // wafer surface height (scene units, 1 unit = 10 mm)
export const R = 15;            // wafer radius in scene units
const UNITS_PER_M = 100;

const BEAM = 0x9b7bff;          // DUV is invisible: drawn violet so you can see it

export const MATERIALS = [
  ['base_slab', { color: 0x1d2330, roughness: 0.85, metalness: 0.05 }],          // granite
  ['base_foot', { color: 0x2a303b, roughness: 0.5, metalness: 0.6 }],
  ['base_', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],                 // rails, screw
  ['enclosure_ffu', { color: 0xd6dbe2, roughness: 0.6, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }],
  ['enclosure_', { color: 0xc9d3e0, roughness: 0.15, metalness: 0.0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.7 }],
  ['spindle_motor', { color: 0x2b313c, roughness: 0.4, metalness: 0.75 }],
  ['spindle_grip', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.2, emissive: 0x0b3140 }],
  ['spindle_', { color: 0xb8c0cc, roughness: 0.22, metalness: 0.9 }],
  ['wafer_disc', { physical: true, color: 0x9aa3b4, roughness: 0.06, metalness: 0.95, iridescence: 0, iridescenceIOR: 1.46 }],
  ['collector_dome', { color: 0xdfe5ec, roughness: 0.12, metalness: 1.0, transparent: true, opacity: 1, side: THREE.DoubleSide }],
  ['collector_', { color: 0x8c96a5, roughness: 0.3, metalness: 0.85 }],
  ['detectors_', { color: 0x262c36, roughness: 0.35, metalness: 0.6, emissive: 0x000000 }],
  ['laser_', { color: 0xb9c0cb, roughness: 0.45, metalness: 0.35 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

// How the wafer looks for each surface KLA lists (bare Si, smooth film, rough film, resist)
export const SURFACE_LOOK = {
  bare:   { color: 0x9aa3b4, roughness: 0.05, metalness: 0.95, iridescence: 0 },
  smooth: { color: 0x3b4fa8, roughness: 0.08, metalness: 0.5, iridescence: 1, iridescenceThicknessRange: [250, 420] },
  rough:  { color: 0x8a7f78, roughness: 0.55, metalness: 0.6, iridescence: 0 },
  resist: { color: 0xc8892e, roughness: 0.2, metalness: 0.2, iridescence: 0.6, iridescenceThicknessRange: [300, 500] },
};

export async function buildScene(scene, screenCanvas) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS, 1.0);

  // Console screen shows the live wafer map canvas
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.flipY = false;   // glTF UV convention
  for (const m of mats.get('console_screen')) { m.emissiveMap = screenTex; m.map = null; }

  // ---- beams and spot (world space; the optics never move) ----
  const a = THREE.MathUtils.degToRad(INCIDENCE_DEG);
  const spot = new THREE.Vector3(0, WZ + 0.01, 0);
  const oblTip = new THREE.Vector3(-Math.sin(a) * 11.1, WZ + Math.cos(a) * 11.1, 0);   // end of laser_oblique_tip
  const niTip = new THREE.Vector3(0, WZ + 10.1, 0);
  const beamMat = () => new THREE.MeshBasicMaterial({ color: BEAM, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const beam = (from, to, r) => {
    const len = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16, 1, true), beamMat());
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    scene.add(m);
    return m;
  };
  const beamObl = beam(oblTip, spot, 0.07);
  const beamNi = beam(niTip, spot, 0.07);
  // specular reflection of the oblique beam leaves at the mirror angle and hits a beam dump
  const reflEnd = new THREE.Vector3(Math.sin(a) * 6.8, WZ + Math.cos(a) * 6.8, 0);
  const beamRefl = beam(spot, reflEnd, 0.07);
  beamRefl.material.opacity = 0.35;

  // spot: a grazing beam is stretched by 1/cos(θ) along the plane of incidence
  const spotMesh = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshBasicMaterial({ color: 0xd9ccff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  spotMesh.rotation.x = -Math.PI / 2;
  spotMesh.position.copy(spot);
  scene.add(spotMesh);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: BEAM, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.copy(spot).add(new THREE.Vector3(0, 0.15, 0));
  glow.scale.setScalar(2.2);
  scene.add(glow);

  // ---- scattered rays from the spot to the six detector ports ----
  const ports = [[0, 30], [120, 30], [240, 30], [60, 62], [180, 62], [300, 62]].map(([az, el]) => {
    const A = THREE.MathUtils.degToRad(az), E = THREE.MathUtils.degToRad(el), d = 7.4;
    // Blender (x, y, z) -> three (x, z, -y)
    return new THREE.Vector3(d * Math.cos(E) * Math.cos(A), WZ + 0.9 + d * Math.sin(E), -d * Math.cos(E) * Math.sin(A));
  });
  const rays = ports.map((p) => {
    const m = beam(spot, p, 0.05);
    m.material.color.set(0x6dffb0);
    m.material.opacity = 0;
    return m;
  });

  // ---- defect markers live on the wafer, so they spin and translate with it ----
  const markerGeo = new THREE.SphereGeometry(1, 12, 8);
  const markerMat = new THREE.MeshBasicMaterial({ vertexColors: false });
  const markers = new THREE.InstancedMesh(markerGeo, markerMat, 400);
  markers.count = 0;
  markers.frustumCulled = false;
  G.wafer.add(markers);

  // the highlighted "probe" defect the sliders describe, at a fixed spot on the wafer
  const probe = new THREE.Group();
  const probeRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: 0xffb35c, side: THREE.DoubleSide, transparent: true }));
  probeRing.rotation.x = -Math.PI / 2;
  const probeDot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb35c }));
  probe.add(probeRing, probeDot);
  G.wafer.add(probe);

  // ---- labels ----
  const L = {
    wafer: label('300 mm wafer'), spindle: label('spindle + edge grip'), stage: label('radial stage'),
    obl: label('oblique laser'), ni: label('normal-incidence laser (NI)'), coll: label('collector mirror'),
    det: label('detectors'), console: label('operator console'), refl: label('specular beam → dump'),
  };
  L.wafer.position.set(-9, WZ + 0.6, 9); scene.add(L.wafer);
  L.spindle.position.set(8, 4.8, -8); G.stage.add(L.spindle);
  L.stage.position.set(-6, 1.5, 7); G.stage.add(L.stage);
  L.obl.position.copy(oblTip).add(new THREE.Vector3(-6, 3.5, 0)); scene.add(L.obl);
  L.ni.position.set(0, WZ + 21.5, 0); scene.add(L.ni);
  L.coll.position.set(5.5, WZ + 6.5, 4); scene.add(L.coll);
  L.det.position.set(-5, WZ + 10.5, -5); scene.add(L.det);
  L.console.position.set(50, 20, 22); scene.add(L.console);
  L.refl.position.copy(reflEnd).add(new THREE.Vector3(1.5, 0.5, 0)); scene.add(L.refl);

  return {
    root, G, mats, screenTex, spot, beams: { obl: beamObl, ni: beamNi, refl: beamRefl }, spotMesh, glow,
    rays, markers, probe, probeDot, probeRing, L, UNITS_PER_M,
  };
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

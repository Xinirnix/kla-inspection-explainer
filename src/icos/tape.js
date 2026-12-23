// Carrier tape for the tape output (T7 and F260): it lies under the place point, runs past the
// cover-tape sealer and climbs onto the reel. The pages index it pocket by pocket.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PLACE_X = 36;                  // where parts are placed (tools/blender/icos.py, f260.py)
export const TAPE_FLOOR = 0.92;      // pocket floor height
export const TAPE_PITCH = 2.4;       // [assumed]
export const TAPE_START = -6;        // path position where the empty tape enters (0 = place point)
const REEL = { x: 60, y: 17.3, r: 9.0 };
// Carrier tape path from the place point: flat past the sealer, then up in a line to the reel.
const PATH = (() => {
  const phi = 25 * Math.PI / 180;
  const ex = REEL.x + REEL.r * Math.sin(phi), ey = REEL.y - REEL.r * Math.cos(phi);
  const y0 = TAPE_FLOOR, bx = ex - (ey - y0) / Math.tan(phi);
  const c = new THREE.CurvePath();
  const v = (x, y) => new THREE.Vector3(x, y, 0);
  c.add(new THREE.LineCurve3(v(PLACE_X + TAPE_START, y0), v(bx - 2.2, y0)));
  c.add(new THREE.QuadraticBezierCurve3(v(bx - 2.2, y0), v(bx, y0), v(bx + 2 * Math.cos(phi), y0 + 2 * Math.sin(phi))));
  c.add(new THREE.LineCurve3(v(bx + 2 * Math.cos(phi), y0 + 2 * Math.sin(phi)), v(ex, ey)));
  return c;
})();
export const TAPE_LEN = PATH.getLength() + TAPE_START;      // place point to reel
/** Matrix that puts something on the tape at s units past the place point. */
export function onTape(m4, s, lift = 0) {
  const u = Math.max(0, Math.min(1, (s - TAPE_START) / PATH.getLength()));
  const p = PATH.getPointAt(u), t = PATH.getTangentAt(u);
  const a = Math.atan2(t.y, t.x);
  return m4.makeRotationZ(a).setPosition(p.x - Math.sin(a) * lift, p.y + Math.cos(a) * lift, 0);
}

/** Build the tape into the G_tape group. index(pos, fit) shows it after pos units of travel, pockets scaled by fit. */
export function buildTape(tapeGroup) {
  // ---- carrier tape: a strip with pockets and sprocket holes that moves when the tape indexes ----
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.45, side: THREE.DoubleSide });
  const stripGeo = new THREE.PlaneGeometry(1, 2.7, 80, 1);
  {
    const p = stripGeo.attributes.position, L4 = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const s = TAPE_START + (p.getX(i) + 0.5) * (TAPE_LEN - TAPE_START);
      v.set(0, -0.02, p.getY(i)).applyMatrix4(onTape(L4, s));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    stripGeo.computeVertexNormals();
  }
  const strip = new THREE.Mesh(stripGeo, black);
  strip.receiveShadow = true;
  const wall = (w, d, x, z) => new THREE.BoxGeometry(w, 0.16, d).translate(x, 0.06, z);
  const pocketGeo = mergeGeometries([wall(0.1, 1.8, -0.86, 0), wall(0.1, 1.8, 0.86, 0), wall(1.8, 0.1, 0, -0.86), wall(1.8, 0.1, 0, 0.86)]);
  const nPocket = Math.ceil((TAPE_LEN - TAPE_START) / TAPE_PITCH) + 1;
  const pockets = new THREE.InstancedMesh(pocketGeo, new THREE.MeshStandardMaterial({ color: 0x3a4352, roughness: 0.4 }), nPocket);
  const holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 12).rotateX(-Math.PI / 2).translate(0, 0.01, -1.15), new THREE.MeshBasicMaterial({ color: 0x8d99aa }), nPocket * 4);
  pockets.frustumCulled = holes.frustumCulled = false;
  // cover film: comes off its own reel and is sealed onto the pockets under the shoe
  const film = new THREE.MeshStandardMaterial({ color: 0xbfe4f5, transparent: true, opacity: 0.35, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false });
  const drop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.9), film);
  {
    const a = [PLACE_X + 6.7, 9.2], b = [PLACE_X + 7.6, 1.5], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    drop.scale.x = len;
    drop.rotation.order = 'ZXY';
    drop.rotation.set(-Math.PI / 2, 0, Math.atan2(b[1] - a[1], b[0] - a[0]));
    drop.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
  }
  const sealGeo = new THREE.PlaneGeometry(1, 1.9, 60, 1);
  {
    const p = sealGeo.attributes.position, L4 = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.set(0, 0.2, p.getY(i)).applyMatrix4(onTape(L4, 8.4 + (p.getX(i) + 0.5) * (TAPE_LEN - 8.4)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    sealGeo.computeVertexNormals();
  }
  tapeGroup.add(strip, pockets, holes, drop, new THREE.Mesh(sealGeo, film));
  const m4 = new THREE.Matrix4(), sc = new THREE.Matrix4();
  const index = (pos, fit = 1) => {
    const phase = pos % TAPE_PITCH;
    sc.makeScale(fit, 1, fit);
    for (let i = 0; i < nPocket; i++) {
      const s = TAPE_START + 1.2 + phase + i * TAPE_PITCH;
      pockets.setMatrixAt(i, onTape(m4, Math.min(s, TAPE_LEN), s > TAPE_LEN ? -5 : 0).multiply(sc));
      for (let h = 0; h < 4; h++) holes.setMatrixAt(i * 4 + h, onTape(m4, Math.min(s + (h - 1.5) * 0.6, TAPE_LEN)));
    }
    pockets.instanceMatrix.needsUpdate = holes.instanceMatrix.needsUpdate = true;
  };
  return { index };
}

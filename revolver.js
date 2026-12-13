import * as THREE from 'three';
import { toCreasedNormals } from './vendor/BufferGeometryUtils.js';

/* A double-action revolver with a 4 inch barrel, built from real proportions (meters).
   Local axes: the barrel points along -Z, up is +Y, the grip hangs below.
   The origin sits at the back of the frame, just above the grip. */

const cm = 0.01;

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#5a3418'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * 256, h = 1 + Math.random() * 4;
    x.fillStyle = 'rgba(' + (30 + Math.random() * 40) + ',' + (14 + Math.random() * 20) + ',6,' + (0.12 + Math.random() * 0.3) + ')';
    x.fillRect(0, y, 256, h);
  }
  x.strokeStyle = 'rgba(20,8,2,.18)'; x.lineWidth = 1;
  for (let i = -256; i < 256; i += 7) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke(); x.beginPath(); x.moveTo(i + 256, 0); x.lineTo(i, 256); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* A side profile (u forward, v up, in cm) extruded across the gun's width. */
function profile(points, depthCm, holes, bevel = 0.12, smooth = false) {
  let pts = points.map(p => new THREE.Vector2(p[0] * cm, p[1] * cm));
  if (smooth) pts = new THREE.SplineCurve([...pts, pts[0]]).getPoints(points.length * 6).slice(0, -1);   // rounds the outline
  const sh = new THREE.Shape(pts);
  (holes || []).forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0] * cm, p[1] * cm)))));
  let g = new THREE.ExtrudeGeometry(sh, { depth: depthCm * cm, bevelEnabled: true, bevelSize: bevel * cm, bevelThickness: bevel * cm, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -depthCm * cm / 2);
  g.rotateY(Math.PI / 2);    // shape x (forward) becomes -Z, extrusion becomes X
  return toCreasedNormals(g, 0.7);
}

export function createRevolver(envMap) {
  const root = new THREE.Group();      // place and aim this
  const model = new THREE.Group();     // kicks back on recoil
  root.add(model);

  const steel = new THREE.MeshStandardMaterial({ color: '#1c2027', metalness: 1, roughness: 0.34, envMap, envMapIntensity: 1.5 });
  const steelLight = new THREE.MeshStandardMaterial({ color: '#2f353f', metalness: 1, roughness: 0.22, envMap, envMapIntensity: 1.6 });
  const black = new THREE.MeshStandardMaterial({ color: '#050505', metalness: 0.3, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: '#c9a23a', metalness: 1, roughness: 0.28, envMap, envMapIntensity: 1.4 });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.5, metalness: 0, envMap, envMapIntensity: 0.4 });
  const add = (geo, mat, parent = model) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };

  /* frame, with a window the cylinder shows through */
  add(profile(
    [[-4.9, 2.6], [-3.7, 3.9], [9.4, 3.9], [9.9, 3.3], [9.9, -0.7], [8.4, -1.9], [4.4, -2.1], [2.6, -2.3], [0.6, -2.7], [-1.0, -3.4], [-3.8, -3.3], [-5.0, -1.4]],
    3.0,
    [[[-2.4, -0.7], [2.4, -0.7], [2.4, 2.9], [-2.4, 2.9]]]
  ), steel);
  /* side plate screws and the thumb latch */
  for (const sx of [-1, 1]) {
    for (const [u, v] of [[6.5, 2.2], [-3.6, -1.2], [5.6, -0.6]]) {
      const s = add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 10), steelLight);
      s.rotation.z = Math.PI / 2; s.position.set(sx * 0.0157, v * cm, -u * cm);
    }
    const latch = add(new THREE.BoxGeometry(0.003, 0.012, 0.022), steelLight);
    latch.position.set(sx * 0.0158, 0.8 * cm, 2.9 * cm);
  }

  /* barrel with top rib, front sight and the ejector rod underneath */
  const barrel = add(new THREE.CylinderGeometry(0.0098, 0.0108, 0.108, 28).rotateX(Math.PI / 2), steel);
  barrel.position.set(0, 2.5 * cm, -(9.4 + 5.4) * cm);
  const rib = add(new THREE.BoxGeometry(0.0075, 0.0034, 0.108), steel);
  rib.position.set(0, (2.5 + 1.05) * cm, -(9.4 + 5.4) * cm);
  const muzzle = add(new THREE.RingGeometry(0.0038, 0.0108, 24), steelLight);
  muzzle.position.set(0, 2.5 * cm, -20.21 * cm); muzzle.rotation.y = Math.PI;
  const bore = add(new THREE.CircleGeometry(0.0038, 20), black);
  bore.position.set(0, 2.5 * cm, -20.205 * cm); bore.rotation.y = Math.PI;
  const sight = add(new THREE.BoxGeometry(0.0034, 0.0075, 0.012), steel);
  sight.position.set(0, (2.5 + 1.5) * cm, -18.6 * cm);
  const rearSight = add(new THREE.BoxGeometry(0.0095, 0.004, 0.009), steel);
  rearSight.position.set(0, 4.25 * cm, -2.4 * cm);
  const shroud = add(new THREE.CylinderGeometry(0.0072, 0.0072, 0.07, 18).rotateX(Math.PI / 2), steel);
  shroud.position.set(0, -0.05 * cm, -(9.8 + 3.5) * cm);
  const rod = add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.078, 12).rotateX(Math.PI / 2), steelLight);
  rod.position.set(0, -0.2 * cm, -(9.8 + 3.9) * cm);
  const lug = add(new THREE.BoxGeometry(0.014, 0.012, 0.062), steel);
  lug.position.set(0, 0.7 * cm, -(9.8 + 3.1) * cm);

  /* cylinder: fluted, six chambers, brass rims at the back when loaded */
  const cylGroup = new THREE.Group();
  cylGroup.position.set(0, 1.0 * cm, -0.0 * cm);
  model.add(cylGroup);
  const cyl = add(new THREE.CylinderGeometry(0.0172, 0.0172, 0.046, 36).rotateX(Math.PI / 2), steelLight, cylGroup);
  const rims = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const cx = Math.sin(a) * 0.0108, cy = Math.cos(a) * 0.0108;
    const hole = add(new THREE.CircleGeometry(0.0046, 16), black, cylGroup);
    hole.position.set(cx, cy, -0.0232); hole.rotation.y = Math.PI;
    const rim = add(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0018, 16).rotateX(Math.PI / 2), brass, cylGroup);
    rim.position.set(cx, cy, 0.0228);
    const cap = add(new THREE.CircleGeometry(0.0016, 10), steelLight, cylGroup);
    cap.position.set(cx, cy, 0.0238);
    rims.push([rim, cap]);
    const fa = a + Math.PI / 6;                     // flutes between chambers
    const flute = add(new THREE.BoxGeometry(0.0055, 0.0022, 0.028), steel, cylGroup);
    flute.position.set(Math.sin(fa) * 0.0172, Math.cos(fa) * 0.0172, -0.003);
    flute.rotation.z = -fa;
  }
  const ratchet = add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 18).rotateX(Math.PI / 2), steel, cylGroup);
  ratchet.position.z = 0.0245;

  /* trigger guard and trigger */
  const guard = add(new THREE.TorusGeometry(2.0 * cm, 0.28 * cm, 10, 28, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), steel);
  guard.position.set(0, -2.1 * cm, -0.8 * cm);
  const trigger = new THREE.Group(); trigger.position.set(0, -1.6 * cm, -0.1 * cm); model.add(trigger);
  const tb = add(new THREE.BoxGeometry(0.0068, 0.026, 0.0085), steelLight, trigger);
  tb.position.set(0, -1.1 * cm, 0.1 * cm); tb.rotation.x = 0.25;

  /* hammer with a checkered spur */
  const hammer = new THREE.Group(); hammer.position.set(0, 2.4 * cm, 3.6 * cm); model.add(hammer);
  const hb = add(new THREE.BoxGeometry(0.0072, 0.025, 0.011), steelLight, hammer);
  hb.position.set(0, 1.0 * cm, 0.3 * cm); hb.rotation.x = 0.35;
  const spur = add(new THREE.BoxGeometry(0.0074, 0.0045, 0.0125), steel, hammer);
  spur.position.set(0, 2.2 * cm, 0.95 * cm); spur.rotation.x = 0.35;
  for (let i = 0; i < 4; i++) {
    const ridge = add(new THREE.BoxGeometry(0.0076, 0.0008, 0.0126), black, spur);
    ridge.position.z = -0.0045 + i * 0.003;
  }

  /* walnut grip with a brass medallion */
  const grip = add(profile(
    [[-0.6, -2.2], [-1.2, -4.4], [-2.2, -7.0], [-3.4, -9.6], [-4.8, -11.2], [-6.8, -11.6], [-8.0, -10.2], [-7.8, -7.4], [-7.2, -4.8], [-6.2, -2.4], [-5.0, -1.4], [-2.5, -1.4]],
    3.3, null, 0.3, true
  ), wood);
  const medal = add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.002, 20), brass);
  const medal2 = medal.clone(); model.add(medal2);
  for (const [m, sx] of [[medal, 1], [medal2, -1]]) { m.rotation.z = Math.PI / 2; m.position.set(sx * 0.0176, -6.0 * cm, 4.4 * cm); }
  const butt = add(new THREE.BoxGeometry(0.0335, 0.004, 0.044), steel);
  butt.position.set(0, -11.55 * cm, 5.8 * cm); butt.rotation.x = -0.16;

  /* muzzle flash */
  const flash = new THREE.Group(); flash.position.set(0, 2.5 * cm, -20.6 * cm); flash.visible = false; model.add(flash);
  const fm = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const fm2 = new THREE.MeshBasicMaterial({ color: '#fff3c2', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  const cone = add(new THREE.ConeGeometry(0.03, 0.14, 12).rotateX(-Math.PI / 2), fm, flash);
  cone.position.z = -0.07;
  const core = add(new THREE.SphereGeometry(0.03, 10, 8), fm2, flash);
  for (let i = 0; i < 6; i++) {
    const spike = add(new THREE.ConeGeometry(0.008, 0.1, 6), fm, flash);
    spike.rotation.z = Math.PI / 2; spike.rotation.y = i * Math.PI / 3; spike.position.z = -0.01;
    spike.rotation.set(0, 0, 0); spike.lookAt(Math.cos(i * 1.05) * 1, Math.sin(i * 1.05) * 1, -0.6);
  }
  const light = new THREE.PointLight('#ffb35a', 0, 9, 1.6);
  light.position.set(0, 0, -0.1); flash.add(light);

  /* ----- state and animation ----- */
  const g = {
    root, model, light, loaded: [true, false, true, false, true, false],
    spinning: 0, spinSpeed: 0, cylAngle: 0, cock: 0, pull: 0, kick: 0, flashT: 0,
    muzzleLocal: new THREE.Vector3(0, 2.5 * cm, -20.4 * cm),
    muzzleWorld(out) { return root.localToWorld(out.copy(this.muzzleLocal)); }
  };
  function showRims() { rims.forEach(([r, c], i) => { r.visible = g.loaded[i]; c.visible = g.loaded[i]; }); }
  showRims();

  /* Shuffle three rounds into the six chambers and stop with the given state at the top. */
  g.arrange = fire => {
    const idx = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    g.loaded = [false, false, false, false, false, false];
    for (let i = 0; i < 3; i++) g.loaded[idx[i]] = true;
    const pool = idx.filter(i => g.loaded[i] === fire);
    g.top = pool[(Math.random() * pool.length) | 0];
    showRims();
    return g.top;
  };
  g.startSpin = dur => { g.spinning = dur; g.spinTotal = dur; g.spinSpeed = 28; };
  g.setPull = v => { g.pull = v; };
  g.fireFlash = () => { g.flashT = 0.07; g.kick = 1; };
  g.update = dt => {
    if (g.spinning > 0) {
      g.spinning -= dt;
      const k = Math.max(0, g.spinning / g.spinTotal);
      g.cylAngle += g.spinSpeed * k * dt;
      if (g.spinning <= 0 && g.top !== undefined) g.cylAngle = -g.top * Math.PI / 3 + Math.round(g.cylAngle / (Math.PI * 2)) * Math.PI * 2;
    } else if (g.top !== undefined) {
      g.cylAngle += (-g.top * Math.PI / 3 + Math.round((g.cylAngle + g.top * Math.PI / 3) / (Math.PI * 2)) * Math.PI * 2 - g.cylAngle) * Math.min(1, dt * 18);
    }
    cylGroup.rotation.z = g.cylAngle;
    hammer.rotation.x = 0.55 * Math.min(1, g.pull * 1.4) * (g.flashT > 0 || g.kick > 0.5 ? 0 : 1);
    trigger.rotation.x = -0.4 * g.pull;
    if (g.flashT > 0) {
      g.flashT -= dt; flash.visible = g.flashT > 0;
      const s = 0.8 + Math.random() * 0.6; flash.scale.set(s, s, 0.8 + Math.random() * 0.6);
      flash.rotation.z = Math.random() * 6.28;
      light.intensity = 9 * Math.max(0, g.flashT / 0.07);
    } else { flash.visible = false; light.intensity = 0; }
    g.kick = Math.max(0, g.kick - dt * 5);
    model.position.z = g.kick * 0.035; model.rotation.x = g.kick * 0.28;
  };
  return g;
}

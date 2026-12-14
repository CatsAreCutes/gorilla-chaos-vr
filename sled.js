/* Sledding hill: five runs, each taller and steeper than the last. Level 5 is the biggest drop and has a ramp.
   You sit on the sled and steer with your hands, like holding the rope: move both hands left or right, or push one
   hand forward and pull the other back (a handlebar turn). Hold a grip or trigger to brake. */
import * as THREE from 'three';
import { audio } from './audio.js';
import { createSky } from './sky.js';

export const LEVELS = [
  { name: 'Bunny hill', D: 10, A: 10 },
  { name: 'Family run', D: 20, A: 16 },
  { name: 'Black diamond', D: 34, A: 22 },
  { name: 'Cliffside', D: 50, A: 28 },
  { name: 'Mount Chaos', D: 75, A: 36, ramp: true }
];
const HW = 13;            // half width of the course
const EDGE = HW + 9;      // you cannot go past this
const DS = 0.5;
const G = -9.8;
const clamp = THREE.MathUtils.clamp;
const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function createSledHill({ ui }) {
  const group = new THREE.Group(); group.visible = false;
  const world = new THREE.Group(); group.add(world);
  const sky = createSky({ aurora: 1.2, top: '#040918', bottom: '#1b3a78' });
  group.add(sky.mesh);
  const API = { group, solids: [], active: false, level: 1, state: 'idle', pos: new THREE.Vector3(), heading: 0 };

  /* ---------- the course for one level ---------- */
  let prof = null, cfg = null, rocks = [], levelObjs = [];
  function buildProfile(L) {
    const tanA = Math.tan(L.A * Math.PI / 180);
    const Lc = Math.max(5, L.D / tanA - 17.5);
    const run = L.ramp ? 240 : 110;
    const total = 20 + 10 + Lc + 25 + run;
    const n = Math.ceil(total / DS) + 1, y = new Float32Array(n);
    const slope = s => -tanA * sstep((s - 20) / 10) * (1 - sstep((s - (30 + Lc)) / 25)) - 0.03 * sstep((s - (30 + Lc)) / 25);
    let acc = 0; const raw = new Float32Array(n);
    for (let i = 1; i < n; i++) { acc += -slope(i * DS) * DS; raw[i] = acc; }
    const k = L.D / raw[n - 1];
    for (let i = 0; i < n; i++) y[i] = L.D - raw[i] * k;
    const slopeEnd = 30 + Lc + 25;
    return { y, n, total, slopeEnd, sRamp: slopeEnd + 45, sFin: total - 25, ramp: !!L.ramp };
  }
  const RAMP_LEN = 9, RAMP_H = 4.5;
  function H(x, z) {
    const p = prof; if (!p) return 0;
    const f = clamp(z / DS, 0, p.n - 1.001), i = Math.floor(f), t = f - i;
    let y = p.y[i] * (1 - t) + p.y[i + 1] * t;
    const ax = Math.abs(x);
    if (ax > HW) y += Math.min(40, 0.5 * (ax - HW) * (ax - HW));
    if (p.ramp && z >= p.sRamp && z <= p.sRamp + RAMP_LEN && ax < 5) y += RAMP_H * (z - p.sRamp) / RAMP_LEN * (1 - sstep(ax - 4));
    return y;
  }
  const _n = new THREE.Vector3();
  function normal(x, z, out) {
    const e = 0.3;
    return out.set(-(H(x + e, z) - H(x - e, z)) / (2 * e), 1, -(H(x, z) - H(x, z - e)) / e).normalize();   // looking back along the run, so the lip of the ramp is not a wall
  }

  function clearLevel() {
    for (const o of levelObjs) { world.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
    levelObjs = []; rocks = [];
  }
  const add = o => { world.add(o); levelObjs.push(o); return o; };
  const std = o => new THREE.MeshStandardMaterial(o);

  function buildLevel(lv) {
    clearLevel();
    cfg = LEVELS[lv - 1]; prof = buildProfile(cfg);
    const R = rng(100 + lv * 7);
    /* the snow itself */
    const NX = 2 * EDGE + 1, NZ = prof.n, pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), idx = [];
    const c1 = new THREE.Color('#f4f9ff'), c2 = new THREE.Color('#cfe0f5'), c = new THREE.Color();
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const x = ix - EDGE, z = iz * DS, v = (iz * NX + ix) * 3;
      pos[v] = x; pos[v + 1] = H(x, z); pos[v + 2] = z;
      c.copy(c1).lerp(c2, Math.min(1, (Math.abs(x) > HW ? 0.4 : 0) + (((ix + iz * 0.5) | 0) % 7 === 0 ? 0.12 : 0) + (Math.abs(x) < 0.7 ? 0.1 : 0)));
      col[v] = c.r; col[v + 1] = c.g; col[v + 2] = c.b;
    }
    for (let iz = 0; iz < NZ - 1; iz++) for (let ix = 0; ix < NX - 1; ix++) { const a = iz * NX + ix, b = a + 1, d = a + NX, e = d + 1; idx.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(new THREE.Mesh(g, std({ vertexColors: true, roughness: 0.95, emissive: '#7d93b8', emissiveIntensity: 0.4, side: THREE.DoubleSide })));

    /* start gate and finish arch */
    const label = (text, w, h, col) => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const x = cv.getContext('2d');
      x.fillStyle = '#1a0f0a'; x.fillRect(0, 0, 512, 128); x.strokeStyle = col; x.lineWidth = 8; x.strokeRect(6, 6, 500, 116);
      x.fillStyle = col; x.font = '900 52px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 68, 480);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    };
    const arch = (s, text, color) => {
      const g2 = new THREE.Group(); const y0 = H(0, s);
      for (const sx of [-5, 5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5, 10), std({ color: '#d6151f', roughness: 0.5 })); p.position.set(sx, H(sx, s) + 2.5, s); g2.add(p); }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.3, 0.3), std({ color: '#ffffff', emissive: color, emissiveIntensity: 0.6 })); bar.position.set(0, y0 + 5, s); g2.add(bar);
      const sign = label(text, 5, 1.25, color); sign.position.set(0, y0 + 5.9, s); g2.add(sign);
      return g2;
    };
    add(arch(8, 'START  LEVEL ' + lv + '  ' + cfg.name.toUpperCase(), '#7fd6ff'));
    add(arch(prof.sFin, 'FINISH', '#ffd23f'));
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), std({ color: '#d9b44a', roughness: 1 })); const x = (i - 5.5) * 2.1; b.position.set(x, H(x, prof.total - 3) + 0.4, prof.total - 3); add(b); }

    /* lamps along both sides, with colored bulbs */
    const lampN = Math.floor(prof.total / 20), bulbMat = ['#ff3d3d', '#ffd23f', '#3dff7a', '#4da3ff'].map(cc => new THREE.MeshBasicMaterial({ color: cc }));
    for (let i = 1; i < lampN; i++) for (const sx of [-1, 1]) {
      const x = sx * (HW - 0.5), z = i * 20;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), std({ color: '#3a2a20' })); pole.position.set(x, H(x, z) + 1.2, z); add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bulbMat[(i + (sx > 0 ? 1 : 0)) % 4]); bulb.position.set(x, H(x, z) + 2.5, z); add(bulb);
    }
    /* trees on the banks */
    const trees = [];
    for (let z = 5; z < prof.total; z += 5 + R() * 5) for (const sx of [-1, 1]) { const x = sx * (HW + 10 + R() * 14); trees.push({ x, z: z + R() * 3, s: 1.3 + R() * 1.4 }); }
    const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.6, 9), std({ color: '#1f6b3a', roughness: 0.9 }), trees.length * 3);
    const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.1, 9), std({ color: '#f4f8ff', roughness: 1 }), trees.length * 3);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3();
    trees.forEach((t, i) => { const y = H(t.x, t.z); for (let l = 0; l < 3; l++) { const rad = (1.4 - l * 0.38) * t.s, yy = y + (1.0 + l * 0.9) * t.s + 0.8 * t.s;
      cones.setMatrixAt(i * 3 + l, m.compose(pp.set(t.x, yy, t.z), q, sc.set(rad, t.s, rad))); caps.setMatrixAt(i * 3 + l, m.compose(pp.set(t.x, yy + 0.25 * t.s, t.z), q, sc.set(rad * 0.78, t.s * 0.8, rad * 0.78))); } });
    cones.frustumCulled = caps.frustumCulled = false; add(cones); add(caps);

    /* rocks to dodge from level 3 up */
    if (lv >= 3) {
      const nRock = 5 + (lv - 3) * 3;
      for (let i = 0; i < nRock; i++) {
        const z = 50 + R() * (prof.slopeEnd - 70), x = (R() * 2 - 1) * (HW - 3), r = 0.8 + R() * 0.5;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), std({ color: '#5b5f6a', roughness: 1 })); rock.position.set(x, H(x, z) + r * 0.5, z); rock.rotation.set(R() * 3, R() * 3, 0); add(rock);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.7, 8, 6), std({ color: '#f4f8ff', roughness: 1 })); cap.position.set(x, H(x, z) + r * 0.95, z); cap.scale.y = 0.4; add(cap);
        rocks.push({ x, z, r });
      }
    }
    /* the ramp: striped lip and flags */
    if (prof.ramp) {
      for (const sx of [-5.5, 5.5]) {
        const z = prof.sRamp + RAMP_LEN, x = sx;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 8), std({ color: '#ffffff' })); pole.position.set(x, H(x, z - 1) + 3, z); add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), new THREE.MeshBasicMaterial({ color: '#ff2d95', side: THREE.DoubleSide })); flag.position.set(x + (sx > 0 ? -0.9 : 0.9), H(x, z - 1) + 5.4, z); flag.rotation.y = Math.PI / 2; flag.userData.flag = true; add(flag);
      }
      const lip = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 0.5), std({ color: '#ffd23f', emissive: '#ffb800', emissiveIntensity: 0.8 })); lip.position.set(0, H(0, prof.sRamp + RAMP_LEN - 0.4) + 0.05, prof.sRamp + RAMP_LEN - 0.25); lip.rotation.x = Math.atan(RAMP_H / RAMP_LEN); add(lip);
      const sign = label('BIG JUMP', 5, 1.25, '#ff2d95'); sign.position.set(0, H(0, prof.sRamp - 12) + 4.2, prof.sRamp - 12); add(sign);
    }
  }

  /* ---------- the sled ---------- */
  const sled = new THREE.Group(); group.add(sled);
  {
    const wood = std({ color: '#8a5a2b', roughness: 0.7 }), steel = std({ color: '#c8d0d8', metalness: 0.8, roughness: 0.3 }), rope = std({ color: '#d6151f', roughness: 0.8 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 1.25), wood); deck.position.y = 0.17; sled.add(deck);
    for (let i = 0; i < 5; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.04), std({ color: '#5a3a1c' })); sl.position.set(0, 0.215, -0.5 + i * 0.25); sled.add(sl); }
    for (const sx of [-0.27, 0.27]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.3), steel); r.position.set(sx, 0.05, 0.02); sled.add(r);
      const curl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.28), steel); curl.position.set(sx, 0.1, -0.7); curl.rotation.x = 0.45; sled.add(curl);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), steel); post.position.set(sx, 0.11, 0.2); sled.add(post); const post2 = post.clone(); post2.position.z = -0.35; sled.add(post2);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), wood); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.2, -0.55); sled.add(bar);
    for (const sx of [-0.28, 0.28]) { const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), rope); rp.rotation.x = Math.PI / 2; rp.position.set(sx, 0.2, -0.82); sled.add(rp); }
  }

  /* ---------- state ---------- */
  const P = API.pos, V = new THREE.Vector3(), N = new THREE.Vector3(), Ft = new THREE.Vector3(), Rt = new THREE.Vector3(), Fh = new THREE.Vector3();
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), Xb = new THREE.Vector3(), Zb = new THREE.Vector3();
  let psi = 0, psiVis = 0, grounded = true, t = 0, count = 0, runT = 0, top = 0, crashes = 0, crashT = 0, doneT = 0, steer = 0, hudT = 0, rumbleT = 0, lastAir = 0, result = null;
  const head = new THREE.Vector3();

  function resetRun(cd = 3.2) {
    P.set(0, 0, 10); P.y = H(0, 10); V.set(0, 0, 0); psi = 0; psiVis = 0; steer = 0; grounded = true;
    API.state = 'ready'; count = cd; V.set(0, 0, 0); runT = 0; top = 0; lastAir = 0; sled.visible = true;
    place();
  }
  API.start = (lv = 1) => {
    API.active = true; API.level = clamp(lv | 0, 1, 5); crashes = 0; result = null;
    buildLevel(API.level); resetRun(3.2);
    ui.banner('Level ' + API.level + ': ' + cfg.name, cfg.D + ' m drop, ' + cfg.A + ' degree slope' + (cfg.ramp ? ', and a big ramp' : '') + '. Steer with your hands, grip brakes', '#7fd6ff', 4);
  };
  API.stop = () => { API.active = false; group.visible = false; clearLevel(); };
  API.onSelect = () => { if (API.state === 'finish' && doneT > 0.8) API.start(Math.min(5, API.level + (result && result.ok ? 1 : 0))); };
  API.onSqueeze = () => { if (API.state === 'finish' && doneT > 0.8) API.start(API.level); };
  API.chase = cam => {                                  // desktop preview camera
    Fh.set(Math.sin(psiVis), 0, Math.cos(psiVis));
    const cx = P.x - Fh.x * 7, cz = P.z - Fh.z * 7;
    cam.position.set(cx, Math.max(P.y + 3.2, H(cx, cz) + 2.2), cz); cam.lookAt(P.x + Fh.x * 6, P.y + 0.5, P.z + Fh.z * 6);
  };

  function steerInput() {
    if (ui._steerOverride) return ui._steerOverride();
    const a = ui.hand(0), b = ui.hand(1), hl = ui.headLocal();
    const L = a.side === 'right' ? b : a, R = a.side === 'right' ? a : b;
    const dz = (v, d) => Math.abs(v) < d ? 0 : v - Math.sign(v) * d;
    if (L.tracked && R.tracked) {
      const off = (L.local.x + R.local.x) / 2 - hl.x, line = R.local.z - L.local.z;
      return clamp(dz(off, 0.04) / 0.2 * 0.7 + dz(line, 0.03) / 0.22 * 0.7, -1, 1);
    }
    const one = L.tracked ? L : R.tracked ? R : null;
    return one ? clamp(dz(one.local.x - hl.x, 0.05) / 0.3, -1, 1) : 0;
  }

  function physics(dt) {
    const want = steerInput(); steer += (want - steer) * (1 - Math.exp(-10 * dt));
    const brake = ui.brake();
    normal(P.x, P.z, N);
    if (grounded) {
      V.addScaledVector(N, -V.dot(N));                                  // stay on the surface
      const gn = G * N.y;                                               // gravity along the slope
      V.x += -gn * N.x * dt; V.y += (G - gn * N.y) * dt; V.z += -gn * N.z * dt;
      Fh.set(Math.sin(psi), 0, Math.cos(psi));
      Ft.copy(Fh).addScaledVector(N, -Fh.dot(N)).normalize();
      Rt.crossVectors(Ft, N).normalize();
      let vf = V.dot(Ft), vs = V.dot(Rt);
      vs *= Math.exp(-(brake ? 7 : 3.2) * dt);                          // runners bite sideways
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), 0.2 * dt);           // runner friction
      vf -= 0.0028 * vf * Math.abs(vf) * dt;                            // air drag
      if (brake) vf *= Math.exp(-1.9 * dt);
      V.copy(Ft).multiplyScalar(vf).addScaledVector(Rt, vs);
      const sp = V.length();
      psi -= steer * (1.5 / (1 + sp / 22)) * dt;                        // steering gets calmer at speed
      psi = clamp(psi, -1.2, 1.2);                                      // the runners keep you pointed mostly downhill
      /* slowly turn the sled toward where it is really going, so a slide straightens out */
      if (sp > 3 && vf > 0) { const ang = Math.atan2(V.x, V.z); let d = ang - psi; d = Math.atan2(Math.sin(d), Math.cos(d)); psi += d * Math.min(1, 0.6 * dt); }
      P.addScaledVector(V, dt);
    } else {
      V.y += G * dt; P.addScaledVector(V, dt); lastAir += dt;
      psi -= steer * 0.3 * dt;
    }
    /* edges of the course */
    if (Math.abs(P.x) > EDGE) { P.x = Math.sign(P.x) * EDGE; V.x = 0; }
    if (P.z < 1) { P.z = 1; if (V.z < 0) V.z = 0; }
    const gy = H(P.x, P.z);
    if (P.y <= gy + 0.04) {
      if (!grounded && lastAir > 0.35) { audio.thud(); ui.haptic(0, 0.7, 120); ui.haptic(1, 0.7, 120); }
      if (!grounded) lastAir = 0;
      grounded = true; P.y = gy;
    } else if (grounded && P.y > gy + 0.12) { grounded = false; lastAir = 0; }
    else if (grounded) P.y = gy;
    top = Math.max(top, V.length());
    /* rocks */
    if (grounded) for (const r of rocks) if (Math.hypot(P.x - r.x, P.z - r.z) < r.r + 0.5 && V.length() > 1) { crash(); return; }
    if (P.z >= prof.sFin && API.state === 'run') finish();
    if (P.z > prof.total - 2) { P.z = prof.total - 2; V.set(0, 0, 0); }
  }
  function crash() {
    API.state = 'crash'; crashT = 1.6; crashes++; audio.thud(); audio.splat && audio.splat(); ui.flash(); ui.haptic(0, 1, 250); ui.haptic(1, 1, 250);
    ui.banner('Wipeout!', 'Back to the top. Crashes: ' + crashes, '#ff3d3d', 1.6); V.set(0, 0, 0);
  }
  function finish() {
    API.state = 'finish'; doneT = 0; result = { ok: true, time: runT, top, crashes };
    audio.bell();
    const kmh = Math.round(top * 3.6), last = API.level >= 5;
    ui.banner(last ? 'All five hills done!' : 'Level ' + API.level + ' complete', runT.toFixed(1) + ' s, top speed ' + kmh + ' km/h. Trigger: ' + (last ? 'play level 5 again' : 'next level') + '. Grip: retry', '#ffd23f', 1e9);
  }

  /* put you on the sled: the rig follows it, facing the way it points */
  function place() {
    ui.place(P, psiVis);
    sled.position.copy(P);
    normal(P.x, P.z, N);
    if (!grounded) { N.lerp(_n.set(0, 1, 0), 0.7).normalize(); }
    Fh.set(Math.sin(psiVis), 0, Math.cos(psiVis));
    Ft.copy(Fh).addScaledVector(N, -Fh.dot(N)).normalize();
    Zb.copy(Ft).multiplyScalar(-1);
    Xb.crossVectors(N, Zb).normalize(); Zb.crossVectors(Xb, N);
    tmpM.makeBasis(Xb, N, Zb); sled.quaternion.setFromRotationMatrix(tmpM);
    API.heading = psiVis;
  }

  API.update = (dt, time) => {
    if (!API.active) return;
    ui.head(head); sky.update(time, head);
    world.children.forEach(o => { if (o.userData && o.userData.flag) o.rotation.z = Math.sin(time * 6) * 0.15; });
    if (API.state === 'ready') {
      const before = Math.ceil(count); count -= dt; const now = Math.ceil(count);
      if (count <= 0) { API.state = 'run'; runT = 0; V.set(0, 0, 3.8); ui.banner('GO!', 'Steer with your hands', '#3dff7a', 0.9); audio.bell(); }
      else if (now !== before && now > 0 && now <= 3) { ui.banner(String(now), cfg.name, '#ffd23f', 0.9); audio.cock(); }
    } else if (API.state === 'run') {
      runT += dt;
      physics(dt * 0.5); if (API.state === 'run') physics(dt * 0.5);
      rumbleT -= dt; if (rumbleT <= 0 && grounded) { rumbleT = 0.1; const v = Math.min(0.35, V.length() / 80); ui.haptic(0, v, 40); ui.haptic(1, v, 40); }
    } else if (API.state === 'crash') {
      crashT -= dt; if (crashT <= 0) resetRun(2.2);
    } else if (API.state === 'finish') {
      doneT += dt; V.multiplyScalar(Math.exp(-1.5 * dt)); P.addScaledVector(V, dt); P.z = Math.min(P.z, prof.total - 2);
      P.y = H(P.x, P.z); grounded = true;
    }
    psiVis += (psi - psiVis) * (1 - Math.exp(-10 * dt));
    if (API.state !== 'crash') place();
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.15; ui.setHud('Lv ' + API.level + '  ' + Math.round(V.length() * 3.6) + ' km/h', API.state === 'run' || API.state === 'finish' ? runT.toFixed(1) + ' s' : cfg.name); }
  };
  API.debug = () => ({ psi, state: API.state, pos: P.clone(), speed: V.length(), top, runT, grounded, crashes, steer, total: prof && prof.total, sFin: prof && prof.sFin, sRamp: prof && prof.sRamp, lastAir });
  API.heightAt = H;
  API.rocks = () => rocks;
  API.setInput = fn => { ui._steerOverride = fn; };
  return API;
}

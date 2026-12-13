/* Snow yard: an outdoor Christmas snowball fight.
   Grip to scoop snow or pick up any snowball, including the biggest ones. Release to throw.
   Roll snowballs to grow them, then stack big, medium and small for a decorated snowman.
   Gorilla bots in Santa hats throw snowballs back. */
import * as THREE from 'three';
import { audio } from './audio.js';
import { createSky } from './sky.js';

export const S = { half: 16 };
const G = -9.8;
const MAXB = 32, MAXSHOT = 24, MAXP = 140;
const UP = new THREE.Vector3(0, 1, 0);

function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function createSnowYard({ ui, botCount = 8 }) {
  const group = new THREE.Group(); group.visible = false;
  const solids = [];
  const addSolid = (a, b) => solids.push({ min: new THREE.Vector3(...a), max: new THREE.Vector3(...b), tag: 'snow' });
  const W = S.half + 1;
  addSolid([-90, -3, -90], [90, 0, 90]);
  addSolid([-W - 2, 0, -W - 2], [-W, 8, W + 2]); addSolid([W, 0, -W - 2], [W + 2, 8, W + 2]);
  addSolid([-W - 2, 0, -W - 2], [W + 2, 8, -W]); addSolid([-W - 2, 0, W], [W + 2, 8, W + 2]);

  const std = o => new THREE.MeshStandardMaterial(o);
  const snowMat = std({ color: '#ffffff', emissive: '#9fb2d0', emissiveIntensity: 0.35, roughness: 1 });
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

  /* ---------- ground, hills, trees ---------- */
  const ground = mesh(new THREE.CircleGeometry(70, 64), std({ color: '#f1f6ff', emissive: '#aebfd8', emissiveIntensity: 0.55, roughness: 1 }), 0, 0, 0); ground.rotation.x = -Math.PI / 2;
  const R = rng(11);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + R() * 0.2, r = 38 + R() * 8, s = 8 + R() * 8;
    const h = mesh(new THREE.SphereGeometry(1, 20, 12), std({ color: '#f7faff', roughness: 1 }), Math.cos(a) * r, -s * 0.35, Math.sin(a) * r);
    h.scale.set(s * 1.4, s * 0.8, s * 1.4);
  }
  const exitPos = new THREE.Vector3(-9, 0, 10), spawn = new THREE.Vector3(0, 0, 11);
  const trees = [], obstacles = [];
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + R() * 0.3, r = S.half + 2 + R() * 6; trees.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: 1.3 + R() * 1.3, solid: false }); }
  for (let i = 0; i < 9; i++) {
    for (let k = 0; k < 20; k++) {
      const a = R() * Math.PI * 2, r = 4 + R() * 10, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - spawn.x, z - spawn.z) < 5 || Math.hypot(x - exitPos.x, z - exitPos.z) < 4) continue;
      trees.push({ x, z, s: 0.9 + R() * 0.6, solid: true }); break;
    }
  }
  for (const t of trees) if (t.solid) obstacles.push({ x: t.x, z: t.z, r: 0.5 * t.s + 0.25 });
  const green = std({ color: '#1f6b3a', roughness: 0.9 }), cap = std({ color: '#f4f8ff', roughness: 1 }), bark = std({ color: '#4a2a14', roughness: 1 });
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.5, 10), green, trees.length * 3);
  const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.1, 10), cap, trees.length * 3);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1, 7), bark, trees.length);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  trees.forEach((t, i) => {
    trunks.setMatrixAt(i, _m.compose(_p.set(t.x, 0.5 * t.s, t.z), _q.identity(), _s.set(t.s, t.s, t.s)));
    for (let l = 0; l < 3; l++) {
      const rad = (1.35 - l * 0.36) * t.s, y = (1.2 + l * 0.85) * t.s;
      cones.setMatrixAt(i * 3 + l, _m.compose(_p.set(t.x, y + 0.75 * t.s, t.z), _q.identity(), _s.set(rad, t.s, rad)));
      caps.setMatrixAt(i * 3 + l, _m.compose(_p.set(t.x, y + 0.98 * t.s, t.z), _q.identity(), _s.set(rad * 0.78, t.s * 0.8, rad * 0.78)));
    }
  });
  for (const m of [cones, caps, trunks]) { m.frustumCulled = false; group.add(m); }

  /* a few lit lamp posts so the yard has colour */
  const lampCols = ['#ff3d3d', '#ffd23f', '#3dff7a', '#4da3ff'];
  const lamps = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.3, x = Math.cos(a) * (S.half - 0.8), z = Math.sin(a) * (S.half - 0.8);
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), std({ color: '#3a2a20' }), x, 1.1, z);
    const bulb = mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshBasicMaterial({ color: lampCols[i % 4] }), x, 2.3, z);
    lamps.push(bulb);
  }

  /* ---------- night sky with aurora and a moon ---------- */
  const sky = createSky({ aurora: 1.1, top: '#040918', bottom: '#1b3a78' });
  group.add(sky.mesh);

  /* ---------- bonfire ---------- */
  const fire = new THREE.Group(); fire.position.set(-6.5, 0, -5); group.add(fire);
  const logMat = std({ color: '#4a2a14', roughness: 1 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, l = mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.1, 7), logMat, Math.cos(a) * 0.32, 0.28, Math.sin(a) * 0.32, fire); l.rotation.z = Math.cos(a) * 0.9; l.rotation.x = -Math.sin(a) * 0.9; }
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; mesh(new THREE.DodecahedronGeometry(0.17, 0), std({ color: '#6b6f78', roughness: 1 }), Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85, fire); }
  const flames = [['#ff3d00', 0.38, 1.1], ['#ff8a00', 0.28, 0.9], ['#ffd23f', 0.17, 0.65]].map(([c, r, h], i) => {
    const m = mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 }), 0, 0.3 + h / 2, 0, fire); m.userData.ph = i * 2; m.userData.h = h; return m;
  });
  const fireLight = new THREE.PointLight('#ff8a3a', 12, 20, 1.5); fireLight.position.set(0, 1.0, 0); fire.add(fireLight);
  const NE = 70, ep = new Float32Array(NE * 3), ev = new Float32Array(NE);
  for (let i = 0; i < NE; i++) { ep[i * 3] = (Math.random() - 0.5) * 0.5; ep[i * 3 + 1] = Math.random() * 3; ep[i * 3 + 2] = (Math.random() - 0.5) * 0.5; ev[i] = 0.8 + Math.random() * 1.2; }
  const emberGeo = new THREE.BufferGeometry(); emberGeo.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: '#ffb02e', size: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); embers.frustumCulled = false; fire.add(embers);

  /* ---------- igloo ---------- */
  const igloo = new THREE.Group(); igloo.position.set(9, 0, -8); igloo.rotation.y = Math.atan2(-9, 8) ; group.add(igloo);
  const iceMat = std({ color: '#e8f3ff', emissive: '#7fb2e8', emissiveIntensity: 0.35, roughness: 0.6 });
  mesh(new THREE.SphereGeometry(2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), iceMat, 0, 0, 0, igloo);
  const tun = mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.6, 16, 1, false, 0, Math.PI), iceMat, 0, 0, 2.0, igloo); tun.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  mesh(new THREE.CircleGeometry(0.62, 16), new THREE.MeshBasicMaterial({ color: '#ffb35c' }), 0, 0.5, 2.82, igloo);
  const iglooLight = new THREE.PointLight('#ffb35c', 5, 10, 1.6); iglooLight.position.set(0, 1.0, 2.6); igloo.add(iglooLight);
  for (let i = 1; i < 5; i++) { const ring = mesh(new THREE.TorusGeometry(Math.sqrt(4 - (i * 0.4) ** 2), 0.02, 4, 32), std({ color: '#9bbbe0' }), 0, i * 0.4, 0, igloo); ring.rotation.x = Math.PI / 2; }
  obstacles.push({ x: 9, z: -8, r: 2.3 });
  obstacles.push({ x: -6.5, z: -5, r: 1.1 });

  /* ---------- giant candy canes ---------- */
  const cane = (() => {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 256); x.fillStyle = '#d6151f';
    for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(0, i * 40); x.lineTo(64, i * 40 - 30); x.lineTo(64, i * 40); x.lineTo(0, i * 40 + 30); x.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); return std({ map: t, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.12 });
  })();
  for (let i = 0; i < 10; i++) {
    const a = (i + 0.5) / 10 * Math.PI * 2, r = S.half - 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - exitPos.x, z - exitPos.z) < 3) continue;
    mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 10), cane, x, 1.3, z);
    const hook = mesh(new THREE.TorusGeometry(0.4, 0.11, 8, 16, Math.PI), cane, x + Math.cos(a + Math.PI / 2) * 0.4, 2.6, z + Math.sin(a + Math.PI / 2) * 0.4);
    hook.rotation.y = -(a + Math.PI / 2); hook.rotation.z = 0;
  }

  /* ---------- floating magic lights ---------- */
  const NM = 90, mp = new Float32Array(NM * 3), mcol = new Float32Array(NM * 3), mph = new Float32Array(NM);
  const mc = new THREE.Color();
  for (let i = 0; i < NM; i++) { mp[i * 3] = (R() * 2 - 1) * 15; mp[i * 3 + 1] = 0.4 + R() * 3.5; mp[i * 3 + 2] = (R() * 2 - 1) * 15; mph[i] = R() * 6; mc.setHSL(R(), 1, 0.65); mcol.set([mc.r, mc.g, mc.b], i * 3); }
  const magicGeo = new THREE.BufferGeometry(); magicGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3)); magicGeo.setAttribute('color', new THREE.BufferAttribute(mcol, 3));
  const magic = new THREE.Points(magicGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); magic.frustumCulled = false; group.add(magic);

  /* ---------- falling snow ---------- */
  const NS = 700, sp = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) { sp[i * 3] = (R() * 2 - 1) * 24; sp[i * 3 + 1] = R() * 14; sp[i * 3 + 2] = (R() * 2 - 1) * 24; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const flakes = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.07, transparent: true, opacity: 0.9, depthWrite: false }));
  flakes.frustumCulled = false; group.add(flakes);

  /* ---------- the way back to the lodge ---------- */
  const portal = new THREE.Group(); portal.position.copy(exitPos); portal.rotation.y = Math.atan2(-exitPos.x, -exitPos.z); group.add(portal);
  {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const x = cv.getContext('2d'); x.fillStyle = '#1a0f0a'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#3dff7a'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 116);
    x.fillStyle = '#3dff7a'; x.font = '900 72px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LODGE', 256, 68);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: t }), 0, 2.45, 0.02, portal);
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), new THREE.MeshBasicMaterial({ color: '#3dff7a', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    swirl.position.set(0, 1.15, 0); portal.add(swirl);
    mesh(new THREE.TorusGeometry(1.05, 0.09, 8, 36), std({ color: '#d6151f', emissive: '#d6151f', emissiveIntensity: 0.4 }), 0, 1.15, 0, portal);
    portal.userData.swirl = swirl;
  }
  portal.updateMatrixWorld(true);
  const _lp = new THREE.Vector3();

  /* ---------- snow particles ---------- */
  const pMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 5, 4), snowMat, MAXP);
  pMesh.frustumCulled = false; group.add(pMesh);
  const parts = Array.from({ length: MAXP }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0.03 }));
  let pi = 0;
  function splat(pos, n, power = 3, size = 0.035) {
    for (let i = 0; i < n; i++) {
      const q = parts[pi++ % MAXP];
      q.p.copy(pos); q.v.set((Math.random() - 0.5) * power, Math.random() * power * 0.8, (Math.random() - 0.5) * power);
      q.life = 0.5 + Math.random() * 0.5; q.s = size * (0.6 + Math.random() * 0.8);
    }
  }

  /* ---------- snowballs you roll and throw ---------- */
  const ballGeo = new THREE.SphereGeometry(1, 24, 16);
  const balls = Array.from({ length: MAXB }, () => {
    const m = new THREE.Mesh(ballGeo, snowMat); m.visible = false; group.add(m);
    return { m, alive: false, pos: m.position, vel: new THREE.Vector3(), r: 0.1, held: -1, thrown: false, under: null, over: null, deco: null, age: 0 };
  });
  function newBall(pos, r) {
    let b = balls.find(x => !x.alive);
    if (!b) {                                   // recycle the oldest ball that is loose
      const loose = balls.filter(x => x.held < 0 && !x.under && !x.over);
      loose.sort((a, c) => c.age - a.age); b = loose[0] || balls[0];
      killBall(b, true);
    }
    b.alive = true; b.m.visible = true; b.pos.copy(pos); b.vel.set(0, 0, 0); b.r = r; b.held = -1; b.thrown = false; b.under = b.over = null; b.deco = null; b.age = 0;
    b.m.scale.setScalar(r);
    return b;
  }
  function killBall(b, quiet) {
    if (b.under || b.over) collapse(b.under ? b : b.over);
    if (b.deco) removeDeco(b);
    b.alive = false; b.m.visible = false; b.held = -1;
    if (!quiet) splat(b.pos, 5);
  }

  /* ---------- snowman decoration ---------- */
  const decoMats = { coal: std({ color: '#111111', roughness: 0.6 }), carrot: std({ color: '#ff7a1a', roughness: 0.6 }), hat: std({ color: '#161616', roughness: 0.5 }), scarf: std({ color: '#d6151f', roughness: 0.8 }), twig: std({ color: '#5a3a1c', roughness: 1 }) };
  const decoGeo = {
    nose: new THREE.ConeGeometry(0.17, 0.9, 8), eye: new THREE.SphereGeometry(0.1, 8, 6), brim: new THREE.CylinderGeometry(1.0, 1.0, 0.08, 18),
    top: new THREE.CylinderGeometry(0.62, 0.62, 0.9, 18), scarf: new THREE.TorusGeometry(0.85, 0.17, 8, 24), twig: new THREE.CylinderGeometry(0.035, 0.05, 2.2, 5), button: new THREE.SphereGeometry(0.09, 8, 6)
  };
  let built = 0;
  function decorate(head, mid, px, pz) {
    const d = new THREE.Group(); group.add(d);
    d.position.copy(head.pos); d.scale.setScalar(head.r); d.rotation.y = Math.atan2(px - head.pos.x, pz - head.pos.z);
    const nose = mesh(decoGeo.nose, decoMats.carrot, 0, -0.02, 1.4, d); nose.rotation.x = Math.PI / 2;
    mesh(decoGeo.eye, decoMats.coal, -0.33, 0.28, 0.9, d); mesh(decoGeo.eye, decoMats.coal, 0.33, 0.28, 0.9, d);
    // Five little coal pieces make a curved smile under the carrot nose.
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.14, y = -0.13 - (1 - Math.abs(i) / 2) * 0.08;
      const smile = mesh(decoGeo.button, decoMats.coal, x, y, 0.92, d);
      smile.scale.setScalar(0.72);
    }
    mesh(decoGeo.brim, decoMats.hat, 0, 0.82, 0, d); mesh(decoGeo.top, decoMats.hat, 0, 1.3, 0, d);
    const sc = mesh(decoGeo.scarf, decoMats.scarf, 0, -0.82, 0, d); sc.rotation.x = Math.PI / 2;
    const k = mid.r / head.r, dy = (mid.pos.y - head.pos.y) / head.r;
    for (let i = -1; i <= 1; i++) mesh(decoGeo.button, decoMats.coal, 0, dy + i * 0.34 * k, Math.sqrt(Math.max(0.01, 1 - (i * 0.34) ** 2)) * k, d);
    for (const sx of [-1, 1]) { const tw = mesh(decoGeo.twig, decoMats.twig, sx * (k * 1.6), dy + 0.1 * k, 0, d); tw.rotation.z = sx * 1.1; }
    head.deco = d;
  }
  function removeDeco(b) { if (b.deco) { group.remove(b.deco); b.deco.traverse(() => { }); b.deco = null; } }

  /* ---------- stacking ---------- */
  function collapse(b) {                         // b and everything above it fall off
    if (b.under) { b.under.over = null; b.under = null; }
    let c = b;
    while (c) {
      const next = c.over;
      c.over = null; c.under = null; if (c.deco) removeDeco(c);
      c.vel.set((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3);
      c = next;
    }
  }
  const baseOf = b => { while (b.under) b = b.under; return b; };
  const chainOf = b => { const a = [b]; while (b.over) { b = b.over; a.push(b); } return a; };
  function tryStack(b, px, pz) {
    if (b.vel.length() > 8) return false;
    for (const t of balls) {
      if (!t.alive || t === b || t.held >= 0 || t.over || t.r < b.r * 1.08) continue;
      if (chainOf(baseOf(t)).length >= 3) continue;
      const dx = b.pos.x - t.pos.x, dz = b.pos.z - t.pos.z, dy = b.pos.y - t.pos.y;
      if (Math.hypot(dx, dz) < t.r * 0.85 && dy > t.r * 0.3 && Math.hypot(dx, dy, dz) < t.r + b.r * 1.05) {
        b.under = t; t.over = b; b.vel.set(0, 0, 0); b.thrown = false;
        b.pos.set(t.pos.x, t.pos.y + t.r + b.r * 0.72, t.pos.z);
        audio.thud();
        const ch = chainOf(baseOf(t));
        if (ch.length === 3 && !ch[2].deco) {
          decorate(ch[2], ch[1], px, pz); built++; audio.bell();
          ui.banner('Snowman!', 'You built ' + built + (built === 1 ? ' snowman' : ' snowmen'), '#7fd6ff', 2.2);
        }
        return true;
      }
    }
    return false;
  }

  /* ---------- bots ---------- */
  const furCols = ['#3b2b24', '#2e2a2a', '#4a3a30', '#26222b', '#5a4636', '#3a3a3a'];
  const botGeo = {
    body: new THREE.SphereGeometry(0.4, 14, 10), head: new THREE.SphereGeometry(0.23, 14, 10), muzzle: new THREE.SphereGeometry(0.13, 10, 8), eye: new THREE.SphereGeometry(0.035, 6, 5),
    arm: new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8), leg: new THREE.CylinderGeometry(0.1, 0.11, 0.5, 8), hat: new THREE.ConeGeometry(0.22, 0.42, 12), pom: new THREE.SphereGeometry(0.07, 8, 6), band: new THREE.TorusGeometry(0.21, 0.05, 6, 16)
  };
  const redM = std({ color: '#d6151f', roughness: 0.7 }), whiteM = std({ color: '#ffffff', roughness: 0.9 }), blackM = new THREE.MeshBasicMaterial({ color: '#000' });
  function makeBot(i) {
    const fur = std({ color: furCols[i % furCols.length], roughness: 0.95 }), skin = std({ color: '#8a7060', roughness: 0.9 });
    /* no legs: a big gorilla torso that moves on its long swinging arms */
    const g = new THREE.Group(), body = mesh(botGeo.body, fur, 0, 0.7, 0, g); body.scale.set(1.15, 1.2, 0.95);
    const head = mesh(botGeo.head, fur, 0, 1.3, 0.1, g);
    mesh(botGeo.muzzle, skin, 0, 1.25, 0.28, g); mesh(botGeo.eye, blackM, -0.08, 1.35, 0.29, g); mesh(botGeo.eye, blackM, 0.08, 1.35, 0.29, g);
    const hat = mesh(botGeo.hat, redM, 0, 1.63, 0.06, g); hat.rotation.x = -0.25;
    mesh(botGeo.band, whiteM, 0, 1.47, 0.09, g).rotation.x = Math.PI / 2; mesh(botGeo.pom, whiteM, 0, 1.82, -0.03, g);
    const arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * 0.52, 0.98, 0); mesh(botGeo.arm, fur, 0, -0.42, 0, a); g.add(a); return a; });
    group.add(g);
    return { g, arms, angry: false, head, x: 0, z: 0, tx: 0, tz: 0, hp: 3, down: 0, throwT: 0, kvx: 0, kvz: 0, flash: 0, ph: Math.random() * 6, windup: 0, retarget: 0 };
  }
  const bots = Array.from({ length: Math.max(0, Math.min(20, botCount)) }, (_, i) => makeBot(i));
  let activeBotCount = bots.length;
  function placeBot(b) {
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 7;
      b.x = Math.cos(a) * r; b.z = Math.sin(a) * r;
      if (Math.hypot(b.x - spawn.x, b.z - spawn.z) > 7) break;
    }
    b.tx = b.x; b.tz = b.z; b.hp = 3; b.angry = false; b.down = 0; b.flash = 0; b.kvx = b.kvz = 0; b.throwT = 1.5 + Math.random() * 3; b.g.rotation.z = 0;
  }

  /* ---------- bot snowballs ---------- */
  const shotGeo = new THREE.SphereGeometry(1, 10, 8), shotMat = std({ color: '#dff0ff', roughness: 1 });
  const shots = Array.from({ length: MAXSHOT }, () => { const m = new THREE.Mesh(shotGeo, shotMat); m.scale.setScalar(0.12); m.visible = false; group.add(m); return { m, alive: false, v: new THREE.Vector3() }; });
  function botThrow(b, head) {
    const s = shots.find(x => !x.alive); if (!s) return;
    s.alive = true; s.m.visible = true; s.m.position.set(b.x, 1.2, b.z);
    const dx = head.x - b.x, dz = head.z - b.z, d = Math.hypot(dx, dz), sp = 11 + Math.min(4, d * 0.15), T = d / sp;
    const err = 0.2 + d * 0.035;
    s.v.set(dx / T + (Math.random() - 0.5) * err * 2.2, 0, dz / T + (Math.random() - 0.5) * err * 2.2);
    s.v.y = (head.y - 0.3 - 1.2 + 0.5 * -G * T * T) / T + (Math.random() - 0.5) * err;
    b.windup = 0.35;
  }

  /* ---------- state ---------- */
  const API = { group, solids, spawn, active: false, ko: 0, hits: 0 };
  API.setBotCount = count => { activeBotCount = Math.max(0, Math.min(bots.length, Math.floor(Number(count) || 0))); bots.forEach((b,i) => { b.g.visible = i < activeBotCount; if (i < activeBotCount) placeBot(b); else b.hp = 0; }); };
  const head = new THREE.Vector3(), chest = new THREE.Vector3(), prevHead = new THREE.Vector3(), headV = new THREE.Vector3();
  const hs = [0, 1].map(() => ({ held: false, ball: null, prev: new THREE.Vector3(), v: new THREE.Vector3(), has: false, tracked: false, pos: new THREE.Vector3() }));
  let t0 = 0, portalCool = 0, hudKey = '', _hd = new THREE.Vector3(), _ho = new THREE.Vector3();

  API.bound = (p, radius = 0.5) => {                 // keep a person inside the fence and out of the trees
    const lim = S.half - 0.4;
    p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
    for (const o of obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + radius * 0.5;
      if (d < m && d > 1e-4) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; }
    }
  };
  API.start = () => {
    API.active = true; API.ko = 0; API.hits = 0; built = 0; hudKey = ''; portalCool = 1.5; t0 = 0;
    for (const b of balls) { if (b.alive) { b.alive = false; b.m.visible = false; } removeDeco(b); b.under = b.over = null; b.held = -1; }
    for (const s of shots) { s.alive = false; s.m.visible = false; }
    for (const h of hs) { h.held = false; h.ball = null; h.has = false; }
    bots.slice(0, activeBotCount).forEach(placeBot);
    const starterSizes = [0.38, 0.27, 0.17]; // big base, medium middle, small head
    for (let i = 0; i < 3; i++) newBall(_p.set(spawn.x + (i - 1) * 1.05, starterSizes[i], spawn.z - 1.5), starterSizes[i]);
    ui.banner('Snow yard', 'Grip to pick up any snowball. Stack big, medium and small, then admire your coal smile!', '#7fd6ff', 6);
  };
  API.stop = () => {
    API.active = false; group.visible = false;
    for (const h of hs) { h.held = false; h.ball = null; }
  };

  function pushers(dt) {                         // hands and body shove loose snowballs around
    const list = [[head, 0.2, headV], [chest, 0.28, headV]];
    for (const h of hs) if (h.tracked && !h.ball) list.push([h.pos, 0.11, h.v]);
    for (const [p, pr, pv] of list) {
      for (const b of balls) {
        if (!b.alive || b.held >= 0) continue;
        const dx = b.pos.x - p.x, dy = b.pos.y - p.y, dz = b.pos.z - p.z, d = Math.hypot(dx, dy, dz), min = b.r + pr;
        if (d >= min || d < 1e-4) continue;
        const hz = Math.hypot(dx, dz); if (hz < 1e-4) continue;
        const nx = dx / hz, nz = dz / hz, relv = pv.x * nx + pv.z * nz;
        if (b.under || b.over) { if (pv.length() > 2.6 && (b.under || b.over)) { collapse(b.under ? b : b.over); } continue; }
        const over = min - d;
        b.pos.x += nx * over; b.pos.z += nz * over;
        if (relv > 0) { const f = THREE.MathUtils.clamp(1.25 - b.r * 1.3, 0.4, 1); b.vel.x += nx * relv * f; b.vel.z += nz * relv * f; }
        const sp = Math.hypot(b.vel.x, b.vel.z); if (sp > 6) { b.vel.x *= 6 / sp; b.vel.z *= 6 / sp; }
      }
    }
  }

  function updateBalls(dt, px, pz) {
    for (const b of balls) {
      if (!b.alive) continue;
      b.age += dt;
      if (b.held >= 0) {
        const h = hs[b.held];
        b.pos.copy(h.pos); b.pos.y += b.r * 0.4; b.vel.set(0, 0, 0); b.m.scale.setScalar(b.r); continue;
      }
      if (b.under) { b.pos.set(b.under.pos.x, b.under.pos.y + b.under.r + b.r * 0.72, b.under.pos.z); b.m.scale.setScalar(b.r); continue; }
      if (b.over && b.over.under !== b) b.over = null;
      b.vel.y += G * dt;
      b.pos.addScaledVector(b.vel, dt);
      let ground = false;
      if (b.pos.y < b.r) {
        b.pos.y = b.r; ground = true;
        if (b.thrown && b.r < 0.14) { splat(b.pos, 7, 3.5); audio.thud(); b.alive = false; b.m.visible = false; continue; }
        if (b.vel.y < -1.5) b.vel.y *= -0.12; else b.vel.y = 0;
        b.thrown = false;
      }
      if (ground) {
        const sp = Math.hypot(b.vel.x, b.vel.z);
        const f = Math.exp(-1.4 * dt); b.vel.x *= f; b.vel.z *= f;
        if (sp > 0.06 && !b.over) {                      // rolling picks up snow
          const nr = Math.min(0.7, b.r + sp * dt * 0.05);
          b.r = nr; b.pos.y = nr; b.m.scale.setScalar(nr);
        }
      }
      const lim = S.half - b.r;
      if (Math.abs(b.pos.x) > lim) { b.pos.x = Math.sign(b.pos.x) * lim; b.vel.x *= -0.4; if (b.thrown) { b.thrown = false; } }
      if (Math.abs(b.pos.z) > lim) { b.pos.z = Math.sign(b.pos.z) * lim; b.vel.z *= -0.4; if (b.thrown) { b.thrown = false; } }
      for (const o of obstacles) {
        const dx = b.pos.x - o.x, dz = b.pos.z - o.z, d = Math.hypot(dx, dz), m = o.r + b.r;
        if (d < m && d > 1e-4) { b.pos.x = o.x + dx / d * m; b.pos.z = o.z + dz / d * m; b.vel.x *= 0.5; b.vel.z *= 0.5; }
      }
      /* a thrown ball hits bots, and knocks stacked snowmen apart */
      if (b.thrown && b.vel.length() > 3) {
        let hit = false;
        for (const bot of bots) {
          if (bot.hp <= 0) continue;
          if (b.pos.y < 1.8 && Math.hypot(b.pos.x - bot.x, b.pos.z - bot.z) < 0.42 + b.r) {
            bot.hp--; bot.flash = 0.3; if (bot.hp > 0 && !bot.angry) { bot.angry = true; bot.throwT = 0.8 + Math.random(); ui.banner('Oh no', 'That gorilla is throwing back', '#ff7a3d', 1.4); } bot.kvx = b.vel.x * 0.3; bot.kvz = b.vel.z * 0.3;
            splat(b.pos, 10, 4); audio.thud(); hit = true;
            ui.haptic(0, 0.25, 40); ui.haptic(1, 0.25, 40);
            if (bot.hp <= 0) { bot.down = 4; API.ko++; audio.bell(); }
            break;
          }
        }
        if (!hit) for (const t of balls) {
          if (!t.alive || t === b || t.held >= 0 || !(t.under || t.over)) continue;
          if (b.pos.distanceTo(t.pos) < b.r + t.r) { collapse(t.under ? t : t.over); splat(b.pos, 8, 4); hit = true; audio.thud(); break; }
        }
        if (hit) { b.alive = false; b.m.visible = false; continue; }
      }
      if (!b.thrown && b.vel.length() < 8) tryStack(b, px, pz);
    }
  }

  API.update = (dt, time) => {
    if (!API.active) return;
    t0 += dt;
    ui.head(head); chest.copy(head); chest.y -= 0.3;
    if (t0 < dt * 1.5) prevHead.copy(head);
    headV.copy(head).sub(prevHead).divideScalar(Math.max(dt, 1e-3)); prevHead.copy(head);
    if (headV.length() > 8) headV.setLength(8);

    /* hands: scoop, pick up, throw */
    hs.forEach((h, i) => {
      const s = ui.hand(i);
      h.tracked = s.tracked;
      if (!s.tracked) { if (h.ball) { h.ball.held = -1; h.ball = null; } h.held = false; h.has = false; return; }
      h.pos.copy(s.pos);
      if (!h.has) { h.prev.copy(h.pos); h.has = true; h.v.set(0, 0, 0); }
      const nv = _hd.copy(h.pos).sub(h.prev).divideScalar(Math.max(dt, 1e-3)); h.prev.copy(h.pos);
      h.v.lerp(nv, 1 - Math.exp(-18 * dt));
      if (s.held && !h.held) {                       // grip pressed
        let near = null, nd = 1e9;
        for (const b of balls) if (b.alive && b.held < 0) { const d = b.pos.distanceTo(h.pos) - b.r; const reach = Math.max(0.32, Math.min(0.62, b.r * 0.75)); if (d < reach && d < nd) { near = b; nd = d; } }
        if (near) { if (near.under || near.over) collapse(near); near.held = i; near.thrown = false; h.ball = near; audio.cock(); ui.haptic(i, 0.3, 40); }
        else if (h.pos.y < 0.3) { const b = newBall(h.pos, 0.09); b.held = i; h.ball = b; audio.cock(); ui.haptic(i, 0.5, 60); splat(h.pos, 4, 1.2, 0.02); }
      } else if (!s.held && h.held && h.ball) {      // grip released: throw
        const b = h.ball; b.held = -1; h.ball = null;
        b.vel.copy(h.v).multiplyScalar(1.3).clampLength(0, 22);
        b.thrown = b.vel.length() > 2.5; b.age = 0;
        if (b.thrown) ui.haptic(i, 0.2, 30);
      }
      h.held = s.held;
    });

    pushers(dt);
    updateBalls(dt, head.x, head.z);

    /* bots */
    bots.slice(0, activeBotCount).forEach((b, i) => {
      if (b.hp <= 0) {
        b.down -= dt; b.g.rotation.z = THREE.MathUtils.damp(b.g.rotation.z, 1.45, 8, dt); b.g.position.set(b.x, 0.25, b.z);
        if (b.down <= 0) placeBot(b);
        return;
      }
      b.flash = Math.max(0, b.flash - dt); b.windup = Math.max(0, b.windup - dt);
      const dxp = head.x - b.x, dzp = head.z - b.z, dp = Math.hypot(dxp, dzp);
      b.retarget -= dt;
      if (b.retarget <= 0 || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.5) {
        b.retarget = 2.5 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 10;
        b.tx = Math.cos(a) * r; b.tz = Math.sin(a) * r;
        if (Math.hypot(b.tx - head.x, b.tz - head.z) < 5) { b.tx = b.x - dxp; b.tz = b.z - dzp; }
      }
      const mx = b.tx - b.x, mz = b.tz - b.z, md = Math.hypot(mx, mz) || 1;
      const sp = 1.7;
      b.x += mx / md * sp * dt + b.kvx * dt; b.z += mz / md * sp * dt + b.kvz * dt;
      b.kvx *= Math.exp(-6 * dt); b.kvz *= Math.exp(-6 * dt);
      _p.set(b.x, 0, b.z); API.bound(_p, 0.6); b.x = _p.x; b.z = _p.z;
      b.ph += dt * sp * 3.2;
      b.g.position.set(b.x, Math.abs(Math.sin(b.ph)) * 0.07, b.z);
      b.g.rotation.y = Math.atan2(dxp, dzp);
      const sw = Math.sin(b.ph) * 0.9, wu = b.windup > 0 ? -2.4 * (b.windup / 0.35) : 0;   // arms swing as it knuckle-walks
      b.arms[0].rotation.x = sw; b.arms[1].rotation.x = wu || -sw;
      b.g.rotation.x = Math.sin(b.ph) * 0.04;
      b.throwT -= dt;
      if (b.angry && b.throwT <= 0 && dp < 22) { botThrow(b, head); b.throwT = 1.8 + Math.random() * 2.4; }
      b.g.scale.setScalar(1);
      b.g.traverse(o => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setScalar(b.flash > 0 ? 0.6 : 0); });
    });

    /* bot snowballs */
    for (const s of shots) {
      if (!s.alive) continue;
      s.v.y += G * dt; s.m.position.addScaledVector(s.v, dt);
      const p = s.m.position;
      if (p.distanceTo(head) < 0.32 || p.distanceTo(chest) < 0.4) {
        API.hits++; splat(p, 10, 4); audio.thud(); s.alive = false; s.m.visible = false; ui.flash(); ui.haptic(0, 0.8, 120); ui.haptic(1, 0.8, 120); continue;
      }
      if (p.y < 0.1 || Math.abs(p.x) > S.half + 1 || Math.abs(p.z) > S.half + 1) { splat(p, 6, 3); s.alive = false; s.m.visible = false; }
    }

    /* snow particles */
    for (let i = 0; i < MAXP; i++) {
      const q = parts[i];
      if (q.life > 0) { q.life -= dt; q.v.y += G * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.02) { q.p.y = 0.02; q.v.set(0, 0, 0); } }
      pMesh.setMatrixAt(i, _m.compose(q.p, _q.identity(), _s.setScalar(q.life > 0 ? q.s : 0.0001)));
    }
    pMesh.instanceMatrix.needsUpdate = true;

    /* falling flakes */
    const a = snowGeo.attributes.position.array;
    for (let i = 0; i < NS; i++) { a[i * 3 + 1] -= dt * (0.7 + (i % 5) * 0.15); a[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.25; if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 14; }
    snowGeo.attributes.position.needsUpdate = true;
    sky.update(time, head);
    flames.forEach(f => { const k = 0.8 + 0.35 * Math.sin(time * 11 + f.userData.ph) + 0.15 * Math.sin(time * 27 + f.userData.ph * 3); f.scale.set(1 - (k - 1) * 0.3, k, 1 - (k - 1) * 0.3); f.position.y = 0.3 + f.userData.h * k / 2; });
    fireLight.intensity = 12 + 3.5 * Math.sin(time * 13) + 2 * Math.sin(time * 31);
    const ea = emberGeo.attributes.position.array;
    for (let i = 0; i < NE; i++) { ea[i * 3 + 1] += ev[i] * dt; ea[i * 3] += Math.sin(time * 2 + i) * dt * 0.3; if (ea[i * 3 + 1] > 4) { ea[i * 3 + 1] = 0.3; ea[i * 3] = (Math.random() - 0.5) * 0.4; ea[i * 3 + 2] = (Math.random() - 0.5) * 0.4; } }
    emberGeo.attributes.position.needsUpdate = true;
    const ma = magicGeo.attributes.position.array;
    for (let i = 0; i < NM; i++) { ma[i * 3] += Math.sin(time * 0.7 + mph[i]) * dt * 0.4; ma[i * 3 + 1] += Math.cos(time * 0.9 + mph[i]) * dt * 0.25; ma[i * 3 + 2] += Math.cos(time * 0.5 + mph[i]) * dt * 0.4; }
    magicGeo.attributes.position.needsUpdate = true;
    lamps.forEach((l, i) => l.material.color.set(lampCols[(i + Math.floor(time * 2)) % 4]));
    portal.userData.swirl.rotation.z = time;

    /* the door back to the lodge */
    portalCool = Math.max(0, portalCool - dt);
    if (portalCool <= 0) {
      const pts = [head]; for (const h of hs) if (h.tracked) pts.push(h.pos);
      for (const p of pts) {
        _lp.copy(p); portal.worldToLocal(_lp);
        if (_lp.x * _lp.x + (_lp.y - 1.15) ** 2 < 1.0 && Math.abs(_lp.z) < 0.5) { portalCool = 3; audio.bell(); ui.exit(); return; }
      }
    }

    const key = API.ko + '|' + API.hits + '|' + built;
    if (key !== hudKey) { hudKey = key; ui.setHud('KOs ' + API.ko, 'Hit ' + API.hits + '  Snowmen ' + built); }
  };
  API.state = () => ({ balls: balls.filter(b => b.alive).length, bots: bots.slice(0, activeBotCount).map(b => ({ hp: b.hp, x: b.x, z: b.z })), built, shots: shots.filter(s => s.alive).length });
  API._balls = balls; API._bots = bots; API.newBall = newBall;
  return API;
}

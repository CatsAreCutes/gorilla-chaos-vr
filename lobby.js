import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { audio } from './audio.js';

/* The Christmas lodge: a wooden hall with a tree, fireplace, string lights, a round table with chairs
   for Russian roulette, a control panel, and a portal to the chaos arena. */
export const L = { half: 13, height: 7, tableR: 2.2, tableTop: 0.95 };
const PAL = ['#ff2d3a', '#2dff6a', '#ffd23f', '#3d9bff', '#ffffff'];

function tex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
}
const rr = (x, px, py, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h); };

export function buildLobby(handlers) {
  const group = new THREE.Group();
  const solids = [];
  const addSolid = (cx, cy, cz, sx, sy, sz, tag) => {
    const s = { min: new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2), max: new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2), tag };
    solids.push(s); return s;
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const H = L.half, HT = L.height;

  /* ---------- room shell ---------- */
  const plankTex = (base, rx, ry) => tex(512, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.2 + ')'; x.fillRect(i * 64, 0, 64, h);
      for (let k = 0; k < 18; k++) { x.fillStyle = 'rgba(20,8,0,' + Math.random() * 0.22 + ')'; x.fillRect(i * 64 + Math.random() * 62, 0, 1 + Math.random() * 2, h); }
      x.fillStyle = 'rgba(10,4,0,.7)'; x.fillRect(i * 64, 0, 2, h);
    }
  }, rx, ry);
  const floorMat = std({ map: plankTex('#8a5a32', 6.5, 6.5), roughness: 0.55 });
  const floor = mesh(new THREE.PlaneGeometry(H * 2, H * 2), floorMat, 0, 0, 0); floor.rotation.x = -Math.PI / 2;
  const wallMat = std({ map: plankTex('#6e4224', 13, 2.2), roughness: 0.8 });
  const walls = [[0, -H, 0], [0, H, Math.PI], [-H, 0, Math.PI / 2], [H, 0, -Math.PI / 2]];
  for (const [x, z, ry] of walls) { const w = mesh(new THREE.PlaneGeometry(H * 2, HT), wallMat, x, HT / 2, z); w.rotation.y = ry; }
  const ceil = mesh(new THREE.PlaneGeometry(H * 2, H * 2), std({ color: '#3b2314', roughness: 0.9 }), 0, HT, 0); ceil.rotation.x = Math.PI / 2;
  for (let i = -3; i <= 3; i++) mesh(new THREE.BoxGeometry(H * 2, 0.3, 0.35), std({ color: '#2a170b', roughness: 0.8 }), 0, HT - 0.15, i * 3.6);
  addSolid(0, -0.5, 0, H * 2 + 2, 1, H * 2 + 2, 'floor');
  addSolid(0, HT + 0.5, 0, H * 2 + 2, 1, H * 2 + 2, 'ceiling');
  addSolid(-H - 0.5, HT / 2, 0, 1, HT, H * 2 + 2, 'wall'); addSolid(H + 0.5, HT / 2, 0, 1, HT, H * 2 + 2, 'wall');
  addSolid(0, HT / 2, -H - 0.5, H * 2 + 2, HT, 1, 'wall'); addSolid(0, HT / 2, H + 0.5, H * 2 + 2, HT, 1, 'wall');

  /* windows: a snowy night outside */
  const winTex = tex(256, 320, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1740'); g.addColorStop(1, '#2d4f8a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.3 + Math.random() * 0.7) + ')'; x.fillRect(Math.random() * w, Math.random() * h * 0.6, 2, 2); }
    x.fillStyle = '#f4f1da'; x.beginPath(); x.arc(190, 70, 24, 0, 7); x.fill();
    x.fillStyle = '#e9f1ff'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h - 60); x.quadraticCurveTo(w / 2, h - 110, w, h - 50); x.lineTo(w, h); x.fill();
    x.fillStyle = '#0b2a22';
    for (const px of [30, 80, 170, 220]) { x.beginPath(); x.moveTo(px - 28, h - 55); x.lineTo(px, h - 150 - (px % 40)); x.lineTo(px + 28, h - 55); x.fill(); }
    for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 0, 7); x.fill(); }
  });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex });
  const frameMat = std({ color: '#f1ead8', roughness: 0.6 });
  for (const sx of [-1, 1]) for (const z of [-7.5, -1.5, 8]) {
    const g = new THREE.Group(); g.position.set(sx * (H - 0.02), 3.3, z); g.rotation.y = -sx * Math.PI / 2; group.add(g);
    mesh(new THREE.PlaneGeometry(2.1, 2.7), winMat, 0, 0, 0, g);
    for (const [w, h, x, y] of [[2.3, 0.14, 0, 1.4], [2.3, 0.14, 0, -1.4], [0.14, 2.8, -1.1, 0], [0.14, 2.8, 1.1, 0], [0.08, 2.7, 0, 0], [2.1, 0.08, 0, 0.2]]) mesh(new THREE.BoxGeometry(w, h, 0.12), frameMat, x, y, 0.04, g);
    mesh(new THREE.BoxGeometry(2.5, 0.12, 0.3), frameMat, 0, -1.5, 0.1, g);
  }

  /* ---------- lights ---------- */
  const lights = [];
  const addLight = (color, intensity, dist, x, y, z) => { const l = new THREE.PointLight(color, intensity, dist, 1.6); l.position.set(x, y, z); group.add(l); lights.push(l); return l; };
  const fireLight = addLight('#ff7b2e', 9, 16, 0, 1.2, -H + 1.6);
  addLight('#ffe2b0', 7, 20, 0, 4.4, 0);
  addLight('#ffd9a0', 4, 14, -8.4, 3.2, -8.4);

  /* ---------- rug, table, chairs ---------- */
  const rugTex = tex(512, 512, (x, w, h) => {
    x.fillStyle = '#7c0f1c'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#d9b44a'; x.lineWidth = 8; x.beginPath(); x.arc(256, 256, 238, 0, 7); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.arc(256, 256, 214, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 4;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(256 + Math.cos(a) * 140, 256 + Math.sin(a) * 140); x.lineTo(256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200); x.stroke(); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26; x.fillStyle = '#e9f3ff'; x.beginPath(); x.arc(256 + Math.cos(a) * 170, 256 + Math.sin(a) * 170, 7, 0, 7); x.fill(); }
  });
  const rug = mesh(new THREE.CircleGeometry(5.2, 64), std({ map: rugTex, roughness: 1 }), 0, 0.012, 0); rug.rotation.x = -Math.PI / 2;

  const darkWood = std({ color: '#3a1f10', roughness: 0.45 });
  mesh(new THREE.CylinderGeometry(L.tableR, L.tableR, 0.12, 64), darkWood, 0, L.tableTop - 0.06, 0);
  const felt = mesh(new THREE.CylinderGeometry(L.tableR - 0.28, L.tableR - 0.28, 0.01, 64), std({ color: '#14502e', roughness: 1 }), 0, L.tableTop + 0.001, 0);
  const goldRing = mesh(new THREE.TorusGeometry(L.tableR - 0.28, 0.018, 8, 64), std({ color: '#d9b44a', metalness: 0.8, roughness: 0.3 }), 0, L.tableTop + 0.008, 0); goldRing.rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.4, 0.55, L.tableTop - 0.12, 20), darkWood, 0, (L.tableTop - 0.12) / 2, 0);
  mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.08, 32), darkWood, 0, 0.04, 0);
  const pad = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.012, 32), std({ color: '#5a0a14', roughness: 1 }), 0, L.tableTop + 0.012, 0);
  const padRing = mesh(new THREE.TorusGeometry(0.26, 0.012, 6, 32), std({ color: '#d9b44a', metalness: 0.8, roughness: 0.3 }), 0, L.tableTop + 0.02, 0); padRing.rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) {               // the round table as a stack of strips, so hands and body can touch it
    const z0 = (i - 4) * 0.5, far = Math.abs(z0) + 0.25;
    if (far < L.tableR) addSolid(0, L.tableTop - 0.06, z0, 2 * Math.sqrt(L.tableR * L.tableR - far * far), 0.12, 0.5, 'table');
  }
  addSolid(0, 0.42, 0, 0.8, 0.84, 0.8, 'table');

  const chairGeo = (() => {
    const parts = [];
    const add = (w, h, d, x, y, z, col) => {
      const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z);
      const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
    };
    const wood = '#4a2a14', red = '#a3121f';
    add(0.5, 0.06, 0.5, 0, 0.46, 0, wood); add(0.46, 0.07, 0.46, 0, 0.52, 0, red);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(0.05, 0.44, 0.05, sx * 0.21, 0.22, sz * 0.21, wood);
    add(0.5, 0.62, 0.05, 0, 0.85, 0.235, wood); add(0.42, 0.5, 0.03, 0, 0.86, 0.205, red);
    return mergeGeometries(parts);
  })();
  const chairs = new THREE.InstancedMesh(chairGeo, std({ vertexColors: true, roughness: 0.6 }), 21);
  chairs.frustumCulled = false; group.add(chairs);

  const lobby = { group, solids, spawn: new THREE.Vector3(0, 0.02, 8.6), bots: 8, gore: true, rouletteActive: false, flames: [], twinkle: [] };
  lobby.layout = total => {
    const r = Math.max(3.0, 0.9 * total / (Math.PI * 2));
    const seats = [];
    for (let i = 0; i < total; i++) {
      const a = Math.PI / 2 + i * Math.PI * 2 / total;
      seats.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, a, yaw: Math.PI / 2 - a });
    }
    return { r, seats };
  };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _s1 = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
  lobby.setSeats = total => {
    const { r, seats } = lobby.layout(total);
    lobby.seatR = r; lobby.seats = seats;
    chairs.count = total;
    seats.forEach((s, i) => { _q.setFromAxisAngle(_y, s.yaw); chairs.setMatrixAt(i, _m.compose(_p.set(s.x, 0, s.z), _q, _s1)); });
    chairs.instanceMatrix.needsUpdate = true;
    for (let i = solids.length - 1; i >= 0; i--) if (solids[i].tag === 'chair') solids.splice(i, 1);
    seats.forEach(s => addSolid(s.x, 0.47, s.z, 0.68, 0.1, 0.68, 'chair'));
    rug.scale.setScalar((r + 1.6) / 5.2);
  };

  /* ---------- fireplace ---------- */
  const stoneTex = tex(256, 256, (x, w, h) => {
    x.fillStyle = '#6d6a66'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const ox = (r % 2) * 32, g = 90 + Math.random() * 50;
      x.fillStyle = 'rgb(' + g + ',' + (g - 4) + ',' + (g - 10) + ')'; x.fillRect(c * 64 + ox + 2, r * 32 + 2, 60, 28);
    }
  }, 2, 2);
  const stone = std({ map: stoneTex, roughness: 0.9 });
  const fp = new THREE.Group(); fp.position.set(0, 0, -H); group.add(fp);
  mesh(new THREE.BoxGeometry(5.0, 3.4, 1.0), stone, 0, 1.7, 0.5, fp);
  mesh(new THREE.BoxGeometry(2.8, 3.6, 0.8), stone, 0, 5.2, 0.4, fp);
  mesh(new THREE.BoxGeometry(5.6, 0.2, 1.4), std({ color: '#4a2a14', roughness: 0.5 }), 0, 3.5, 0.7, fp);
  mesh(new THREE.BoxGeometry(5.4, 0.12, 1.8), stone, 0, 0.06, 0.9, fp);
  mesh(new THREE.PlaneGeometry(2.1, 1.6), new THREE.MeshBasicMaterial({ color: '#0a0503' }), 0, 0.95, 1.005, fp);
  for (const [x, z, h] of [[-0.5, 0.45, 0.36], [0.4, 0.5, 0.3]]) { const lg = mesh(new THREE.CylinderGeometry(0.1, 0.11, 1.2, 10), std({ color: '#2a170b' }), x, 0.2, z, fp); lg.rotation.z = Math.PI / 2; lg.rotation.y = h; }
  const flameMats = ['#ff4a12', '#ff9a1c', '#ffd24a'].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92 }));
  for (let i = 0; i < 6; i++) {
    const f = mesh(new THREE.ConeGeometry(0.2 - i * 0.012, 0.8 + (i % 3) * 0.2, 8), flameMats[i % 3], -0.7 + i * 0.28, 0.65, 0.5 + (i % 2) * 0.1, fp);
    f.userData.base = f.scale.clone(); f.userData.ph = i * 1.7; lobby.flames.push(f);
  }
  addSolid(0, 1.7, -H + 0.6, 5.0, 3.4, 1.2, 'fireplace');
  for (let i = 0; i < 4; i++) {                       // stockings
    const g = new THREE.Group(); g.position.set(-1.8 + i * 1.2, 3.1, 1.38); fp.add(g);
    mesh(new THREE.BoxGeometry(0.22, 0.5, 0.1), std({ color: i % 2 ? '#1c8a3a' : '#c4141f', roughness: 0.9 }), 0, -0.1, 0, g);
    mesh(new THREE.BoxGeometry(0.34, 0.14, 0.13), std({ color: '#f6f6f6', roughness: 1 }), 0, 0.2, 0, g);
    const toe = mesh(new THREE.BoxGeometry(0.3, 0.14, 0.1), std({ color: i % 2 ? '#1c8a3a' : '#c4141f', roughness: 0.9 }), 0.08, -0.4, 0, g);
  }
  const bannerTex = tex(1024, 200, (x, w, h) => {
    x.fillStyle = '#7c0f1c'; rr(x, 0, 0, w, h, 24); x.fill();
    x.strokeStyle = '#d9b44a'; x.lineWidth = 8; rr(x, 8, 8, w - 16, h - 16, 18); x.stroke();
    x.fillStyle = '#fff3d1'; x.font = '900 86px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('MERRY CHRISTMAS', w / 2, h / 2 + 4);
  });
  mesh(new THREE.PlaneGeometry(4.2, 0.82), new THREE.MeshBasicMaterial({ map: bannerTex }), 0, 4.2, 0.82, fp);

  /* ---------- the tree ---------- */
  const tree = new THREE.Group(); tree.position.set(-8.4, 0, -8.4); group.add(tree);
  const needle = std({ color: '#0f6a30', emissive: '#04210f', emissiveIntensity: 0.6, roughness: 0.9 });
  mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.4, 12), std({ color: '#4a2a14' }), 0, 0.7, 0, tree);
  const layers = [[2.2, 2.3, 1.7], [1.8, 2.1, 3.0], [1.4, 1.9, 4.2], [1.0, 1.6, 5.2]];
  for (const [r, h, y] of layers) mesh(new THREE.ConeGeometry(r, h, 28), needle, 0, y, 0, tree);
  addSolid(-8.4, 3, -8.4, 1.0, 6, 1.0, 'tree');
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.14 : 0.32; (i ? starShape.lineTo : starShape.moveTo).call(starShape, Math.cos(a) * r, Math.sin(a) * r); }
  const star = mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: '#ffd23f' }), 0, 6.15, -0.04, tree);
  lobby.star = star;
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 10), std({ color: '#ffffff', metalness: 0.6, roughness: 0.2 }), 90);
  const rndc = () => new THREE.Color(['#d6151f', '#f2c230', '#2d7cff', '#e8e8f4', '#b43cff'][(Math.random() * 5) | 0]);
  for (let i = 0; i < 90; i++) {
    const [r, h, y] = layers[(Math.random() * 4) | 0], t = 0.12 + Math.random() * 0.7, a = Math.random() * 6.283, rad = r * (1 - t) * 1.04;
    orn.setMatrixAt(i, _m.makeTranslation(Math.cos(a) * rad, y - h / 2 + t * h, Math.sin(a) * rad)); orn.setColorAt(i, rndc());
  }
  tree.add(orn);
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6), bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const tBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, 120);
  for (let k = 0; k < 120; k++) {
    const t = k / 120, y = 1.0 + t * 4.7, rad = Math.max(0.12, 2.15 * (1 - (y - 0.9) / 5.3)) * 1.02, a = t * 30;
    tBulbs.setMatrixAt(k, _m.makeTranslation(Math.cos(a) * rad, y, Math.sin(a) * rad)); tBulbs.setColorAt(k, new THREE.Color('#ffffff'));
  }
  tree.add(tBulbs); lobby.twinkle.push(tBulbs);
  const giftBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ roughness: 0.6 }), 10);
  const rib1 = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: '#f2c230', metalness: 0.5, roughness: 0.4 }), 10);
  const rib2 = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: '#f2c230', metalness: 0.5, roughness: 0.4 }), 10);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.65 + 0.3, d = 2.0 + Math.random() * 1.3, w = 0.4 + Math.random() * 0.45, h = 0.35 + Math.random() * 0.4, dd = 0.4 + Math.random() * 0.4;
    _q.setFromAxisAngle(_y, Math.random() * 3);
    const px = Math.cos(a) * d, pz = Math.sin(a) * d;
    giftBody.setMatrixAt(i, _m.compose(_p.set(px, h / 2, pz), _q, new THREE.Vector3(w, h, dd)));
    rib1.setMatrixAt(i, _m.compose(_p.set(px, h / 2, pz), _q, new THREE.Vector3(w * 1.03, h * 1.03, 0.09)));
    rib2.setMatrixAt(i, _m.compose(_p.set(px, h / 2, pz), _q, new THREE.Vector3(0.09, h * 1.03, dd * 1.03)));
    giftBody.setColorAt(i, new THREE.Color(['#c4141f', '#1c8a3a', '#2d5bd9', '#f4f4f4', '#7a2cff'][i % 5]));
  }
  tree.add(giftBody, rib1, rib2);

  /* ---------- garland swags and string lights ---------- */
  const SW = 8, PER_B = 6, PER_G = 9;
  const gar = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), std({ color: '#0f6a30', emissive: '#04210f', emissiveIntensity: 0.6, roughness: 0.9 }), 4 * SW * PER_G);
  const wBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, 4 * SW * PER_B);
  const bows = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), std({ color: '#d6151f', roughness: 0.6 }), 4 * (SW + 1));
  let gi = 0, bi = 0, wi = 0;
  const corners = [[-H, -H], [H, -H], [H, H], [-H, H]];
  for (let s = 0; s < 4; s++) {
    const [ax, az] = corners[s], [bx, bz] = corners[(s + 1) % 4];
    for (let k = 0; k < SW; k++) {
      const t0 = k / SW, t1 = (k + 1) / SW;
      const inx = s === 0 ? 0.1 : s === 2 ? -0.1 : 0, inz = s === 1 ? 0.1 : s === 3 ? -0.1 : 0;
      const sx = -Math.sign(bz - az) * 0, px0 = ax + (bx - ax) * t0, pz0 = az + (bz - az) * t0;
      bows.setMatrixAt(s * (SW + 1) + k, _m.makeTranslation(px0 - (s === 1 ? 0.1 : s === 3 ? -0.1 : 0), 5.9, pz0 + (s === 0 ? 0.1 : s === 2 ? -0.1 : 0)));
      const swag = u => { const t = t0 + (t1 - t0) * u; return new THREE.Vector3(ax + (bx - ax) * t + (s === 3 ? 0.1 : s === 1 ? -0.1 : 0), 5.9 - Math.sin(u * Math.PI) * 0.65, az + (bz - az) * t + (s === 0 ? 0.1 : s === 2 ? -0.1 : 0)); };
      for (let j = 0; j < PER_G; j++) gar.setMatrixAt(gi++, _m.makeTranslation(...swag((j + 0.5) / PER_G).toArray()));
      for (let j = 0; j < PER_B; j++) { const p = swag((j + 0.5) / PER_B); p.y -= 0.12; wBulbs.setMatrixAt(wi, _m.makeTranslation(p.x, p.y, p.z)); wBulbs.setColorAt(wi, new THREE.Color('#ffffff')); wi++; }
    }
    bows.setMatrixAt(s * (SW + 1) + SW, _m.makeTranslation(bx, 5.9, bz));
  }
  group.add(gar, wBulbs, bows); lobby.twinkle.push(wBulbs);
  for (const [x, z, ry] of [[-H + 0.06, -4.5, Math.PI / 2], [H - 0.06, -4.5, -Math.PI / 2], [-6.5, H - 0.06, Math.PI], [6.5, H - 0.06, Math.PI]]) {   // wreaths
    const w = new THREE.Group(); w.position.set(x, 3.7, z); w.rotation.y = ry; group.add(w);
    mesh(new THREE.TorusGeometry(0.55, 0.14, 8, 28), needle, 0, 0, 0.05, w);
    mesh(new THREE.BoxGeometry(0.4, 0.2, 0.06), std({ color: '#d6151f' }), 0, -0.55, 0.15, w);
    for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.05, 6, 5), std({ color: '#d6151f' }), Math.cos(i * 1.05) * 0.55, Math.sin(i * 1.05) * 0.55, 0.2, w);
  }

  /* ---------- chandelier ---------- */
  const chand = new THREE.Group(); chand.position.set(0, 4.7, 0); group.add(chand);
  const brass = std({ color: '#c9a23a', metalness: 0.9, roughness: 0.3 });
  const ring = mesh(new THREE.TorusGeometry(1.1, 0.05, 8, 40), brass, 0, 0, 0, chand); ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.4, 6), brass, Math.cos(a) * 0.8, 1.2, Math.sin(a) * 0.8, chand); }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8), std({ color: '#f6f0dc' }), Math.cos(a) * 1.1, 0.14, Math.sin(a) * 1.1, chand);
    mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a' }), Math.cos(a) * 1.1, 0.3, Math.sin(a) * 1.1, chand);
  }

  /* ---------- neon sign ---------- */
  const signTex = tex(1024, 220, (x, w, h) => {
    x.fillStyle = '#140808'; rr(x, 0, 0, w, h, 26); x.fill();
    x.shadowColor = '#ff2a2a'; x.shadowBlur = 30; x.fillStyle = '#ff6a6a'; x.font = '900 100px "Arial Black",Impact,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('RUSSIAN ROULETTE', w / 2, h / 2 + 4); x.fillText('RUSSIAN ROULETTE', w / 2, h / 2 + 4);
  });
  mesh(new THREE.PlaneGeometry(4.6, 0.99), new THREE.MeshBasicMaterial({ map: signTex }), 7.2, 3.6, -H + 0.04);

  /* ---------- control panel (west wall) ---------- */
  const panel = new THREE.Group(); panel.position.set(-H + 0.06, 1.7, 3.5); panel.rotation.y = Math.PI / 2; group.add(panel);
  mesh(new THREE.BoxGeometry(2.6, 3.0, 0.1), std({ color: '#3a1f10', roughness: 0.5 }), 0, 0, -0.02, panel);
  const titleTex = tex(512, 90, (x, w, h) => { x.fillStyle = '#d9b44a'; x.font = '900 52px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LODGE MENU', w / 2, h / 2); });
  mesh(new THREE.PlaneGeometry(2.3, 0.4), new THREE.MeshBasicMaterial({ map: titleTex, transparent: true }), 0, 0.92, 0.04, panel);
  const buttons = [];
  function button(label, w, h, x, y, color, onPress, pressable = true) {
    const g = new THREE.Group(); g.position.set(x, y, 0.05); panel.add(g);
    const body = mesh(new THREE.BoxGeometry(w, h, 0.07), std({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.25 }), 0, 0, 0.02, g);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const face = mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.9), new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, 0, 0.06, g);
    const b = { g, body, w, h, onPress, pressable, flash: 0, cool: 0, label: '' };
    b.setLabel = text => {
      b.label = text; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      c.fillStyle = '#fff6df'; c.textAlign = 'center'; c.textBaseline = 'middle';
      let size = Math.round(cv.height * 0.5); c.font = '900 ' + size + 'px "Arial Black",Impact,sans-serif';
      while (c.measureText(text).width > cv.width * 0.92 && size > 12) { size -= 4; c.font = '900 ' + size + 'px "Arial Black",Impact,sans-serif'; }
      c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 6; c.fillText(text, cv.width / 2, cv.height / 2 + 3); t.needsUpdate = true;
    };
    b.setLabel(label); buttons.push(b); return b;
  }
  lobby.btnStart = button('START ROULETTE', 2.2, 0.5, 0, 0.45, '#b3121f', () => handlers.onRoulette());
  const botsMinus = button('-', 0.5, 0.45, -0.85, -0.2, '#1d4f9a', () => handlers.onBots(-1));
  lobby.btnBots = button('BOTS: 8', 1.0, 0.45, 0, -0.2, '#35302c', null, false);
  const botsPlus = button('+', 0.5, 0.45, 0.85, -0.2, '#1d4f9a', () => handlers.onBots(1));
  lobby.btnGore = button('GORE: ON', 2.2, 0.45, 0, -0.78, '#6b1a2c', () => handlers.onGore());
  lobby.btnMusic = button('MUSIC: ON', 2.2, 0.4, 0, 1.05, '#1f6b3a', () => handlers.onMusic && handlers.onMusic());
  lobby.btnSnow = button('SNOW YARD', 2.2, 0.42, 0, -1.28, '#1d6fa5', () => handlers.onSnow && handlers.onSnow());
  panel.updateMatrixWorld(true);

  /* ---------- physical multiplayer computer ---------- */
  const computer = new THREE.Group(); computer.position.set(0, 0, -9.4); group.add(computer);
  mesh(new THREE.BoxGeometry(3.5, 0.16, 1.8), darkWood, 0, 0.86, 0.35, computer);
  mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), darkWood, 0, 0.32, 0.72, computer);
  mesh(new THREE.BoxGeometry(0.8, 0.12, 0.65), darkWood, 0, 0.08, 0.72, computer);
  const screenFrame = mesh(new THREE.BoxGeometry(3.25, 2.05, 0.16), darkWood, 0, 2.15, -0.12, computer);
  const computerCone = mesh(new THREE.ConeGeometry(0.16,0.34,8), std({color:'#d9b44a',metalness:0.35,roughness:0.45}), 1.42,1.08,0.48,computer);
  mesh(new THREE.BoxGeometry(0.34,0.06,0.28), std({color:'#b3121f',roughness:0.65}),1.42,0.91,0.48,computer);

  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 800; screenCanvas.height = 500;
  const screenCtx = screenCanvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenFace = mesh(new THREE.PlaneGeometry(3.05, 1.85), new THREE.MeshBasicMaterial({ map:screenTex }), 0, 2.15, -0.025, computer);
  const neonTrim=std({color:'#19eaff',emissive:'#00bde8',emissiveIntensity:1.8,metalness:0.45,roughness:0.25});
  mesh(new THREE.BoxGeometry(3.18,0.035,0.035),neonTrim,0,3.16,-0.025,computer);
  mesh(new THREE.BoxGeometry(3.18,0.035,0.035),neonTrim,0,1.14,-0.025,computer);
  mesh(new THREE.BoxGeometry(0.035,2.02,0.035),neonTrim,-1.59,2.15,-0.025,computer);
  mesh(new THREE.BoxGeometry(0.035,2.02,0.035),neonTrim,1.59,2.15,-0.025,computer);
  // Two chunky speaker pods with glowing rings flank the display.
  for(const sx of [-1.78,1.78]){
    mesh(new THREE.BoxGeometry(0.25,1.25,0.24),std({color:'#18242b',metalness:0.45,roughness:0.35}),sx,2.15,-0.01,computer);
    for(const yy of [1.82,2.18,2.52]){
      const sp=mesh(new THREE.CylinderGeometry(0.075,0.075,0.035,20),std({color:'#263c48',metalness:0.65,roughness:0.3}),sx,yy,0.13,computer);sp.rotation.x=Math.PI/2;
      const ring=mesh(new THREE.TorusGeometry(0.078,0.012,6,24),std({color:'#00eaff',emissive:'#00bde8',emissiveIntensity:1.2}),sx,yy,0.155,computer);
    }
  }
  for(let i=0;i<5;i++)mesh(new THREE.SphereGeometry(0.035,10,8),new THREE.MeshBasicMaterial({color:['#ff3d7f','#ffe600','#00eaff','#7cff3a','#b44bff'][i]}),-0.55+i*0.28,0.91,0.42,computer);
  const namePlate=mesh(new THREE.BoxGeometry(1.25,0.18,0.04),std({color:'#111a24',metalness:0.5,roughness:0.35}),0,0.72,0.42,computer);

  let computerTab = 'rooms', computerCode = '', computerStatus = 'Connecting to Gorilla Chaos...', computerRooms = [], selectedRoom = '';
  let computerCool = 0;
  const drawComputer = () => {
    const c = screenCtx; c.clearRect(0,0,800,500); c.fillStyle = '#10251e'; c.fillRect(0,0,800,500);
    c.fillStyle = '#3dff7a'; c.font = '900 36px Arial'; c.fillText('GORILLA CHAOS COMPUTER', 28, 48);
    c.fillStyle = '#d7ffe4'; c.font = '22px Arial'; c.fillText(computerTab === 'rooms' ? 'ROOMS' : 'SETTINGS', 30, 88);
    c.fillStyle = '#193b2d'; c.fillRect(24,105,752,52);
    c.fillStyle = '#ffffff'; c.font = '24px Arial'; c.fillText('ROOM CODE: ' + (computerCode || '------'), 40, 140);
    if (computerTab === 'rooms') {
      c.font = 'bold 20px Arial'; c.fillStyle = '#ffe36e'; c.fillText('PUBLIC ROOMS  (touch a room to join)', 30, 194);
      c.font = '18px Arial'; c.fillStyle = '#e9fff0';
      if (!computerRooms.length) c.fillText('No public rooms found. Touch REFRESH to search.', 36, 232);
      computerRooms.slice(0,3).forEach((r,i) => {
        const y = 232 + i*58; c.fillStyle = selectedRoom === r.code ? '#315c45' : '#1b3329'; c.fillRect(28,y-28,744,48);
        c.fillStyle = '#ffffff'; c.fillText(r.code + '   ' + r.players + '/' + r.capacity + ' players   ' + r.mode.toUpperCase() + '   ' + r.openSeats + ' open', 42,y+3);
      });
      c.fillStyle = '#9affb4'; c.font = '17px Arial'; c.fillText('Touch a listed room to select it. Use the keyboard for private codes.', 30, 438);
    } else {
      c.fillStyle = '#ffffff'; c.font = '21px Arial';
      c.fillText('Public rooms appear in the browser.', 34, 190);
      c.fillText('Private rooms only join with their room code.', 34, 230);
      c.fillText('Rooms support up to 8 players.', 34, 270);
      c.fillText('Players can join while a game is running', 34, 310);
      c.fillText('if there is an open seat.', 34, 342);
      c.fillStyle='#276b45'; c.fillRect(105,365,220,38); c.fillStyle='#fff'; c.fillText('SOLO MODE',145,391);
      c.fillStyle='#31547a'; c.fillRect(445,365,220,38); c.fillStyle='#fff'; c.fillText('MULTIPLAYER',475,391);
    }
    const labels = [['ROOMS',30,160, '#276b45'],['SETTINGS',190,160,'#31547a'],['REFRESH',520,160,'#31547a'],['CREATE PUBLIC',30,430,'#276b45'],['CREATE PRIVATE',297,430,'#31547a'],['JOIN',592,430,'#276b45'],['LEAVE',330,485,'#7a3040']];
    for (const [label,x,y,col] of labels) { c.fillStyle=col; c.fillRect(x,y-26,label==='CREATE PUBLIC'||label==='CREATE PRIVATE'?205:140,34); c.fillStyle='#ffffff'; c.font='bold 16px Arial'; c.fillText(label,x+8,y-3); }
    c.fillStyle = '#ffe36e'; c.font = '18px Arial'; c.fillText(computerStatus.slice(0,76), 30, 478);
    screenTex.needsUpdate = true;
  };
  const keyboard = new THREE.Group(); keyboard.position.set(0,0.97,0.92); computer.add(keyboard);
  mesh(new THREE.BoxGeometry(3.0,0.12,1.55), std({color:'#252a2a',roughness:0.7}), 0,0,0,keyboard);
  const keyRows = ['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM<'];
  const keyMeshes = [];
  keyRows.forEach((row,ri) => [...row].forEach((ch,ci) => {
    const x = (ci-(row.length-1)/2)*0.285, z = (ri-1.5)*0.32;
    const key = mesh(new THREE.BoxGeometry(0.24,0.07,0.26), std({color:['#59615d','#355c75','#72518e','#47734c'][(ri+ci)%4],roughness:0.45,metalness:0.12}), x,0.09,z,keyboard);
    const cv = document.createElement('canvas'); cv.width=128; cv.height=128;
    const cx=cv.getContext('2d'); cx.fillStyle='#ffffff'; cx.font='bold 70px Arial'; cx.textAlign='center'; cx.textBaseline='middle'; cx.fillText(ch==='<'?'⌫':ch,64,66);
    const tx=new THREE.CanvasTexture(cv); tx.colorSpace=THREE.SRGBColorSpace;
    mesh(new THREE.PlaneGeometry(0.19,0.19),new THREE.MeshBasicMaterial({map:tx}),x,0.128,z,keyboard);
    keyMeshes.push({x,z,ch,key,homeY:0.09,flash:0});
  }));
  const screenButtons = [
    {x:-1.15,y:0.33,w:0.7,h:0.25,action:'rooms'},
    {x:-0.35,y:0.33,w:0.9,h:0.25,action:'settings'},
    {x:0.65,y:0.33,w:0.85,h:0.25,action:'refresh'},
    {x:-1.0,y:-0.63,w:0.9,h:0.25,action:'public'},
    {x:0,y:-0.63,w:0.9,h:0.25,action:'private'},
    {x:1.0,y:-0.63,w:0.9,h:0.25,action:'join'},
    {x:-0.55,y:-0.42,w:0.85,h:0.22,action:'solo'},
    {x:0.65,y:-0.42,w:0.95,h:0.22,action:'multiplayer'},
    {x:0,y:-0.88,w:0.9,h:0.18,action:'leave'}
  ];
  // Compact the entire physical computer while keeping its controls in local coordinates.
  computer.scale.setScalar(0.62);
  // Solid collision boxes for the desk, monitor, and keyboard.
  addSolid(0, 0.533, -9.183, 2.17, 0.10, 1.12, 'computer-desk');
  addSolid(0, 1.333, -9.474, 2.02, 1.27, 0.10, 'computer-monitor');
  addSolid(0, 0.601, -8.829, 1.86, 0.10, 0.60, 'computer-keyboard');

  // Small 3D square keys/buttons sit in front of the display. Each has its own press animation.
  const buttonNames = ['ROOMS','SETTINGS','REFRESH','CREATE PUBLIC','CREATE PRIVATE','JOIN','SOLO','MULTIPLAYER','LEAVE'];
  const physicalButtons = screenButtons.map((b, i) => {
    const x = b.x, y = 2.15 + b.y;
    const color = ['#286b48','#31547a','#31547a','#286b48','#31547a','#286b48','#286b48','#31547a','#7a3040'][i];
    const base = mesh(new THREE.BoxGeometry(b.w, b.h, 0.055), std({color:'#101a20',roughness:0.7}), x,y,0.095,computer);
    const cap = mesh(new THREE.BoxGeometry(Math.max(0.12,b.w-0.035),Math.max(0.10,b.h-0.035),0.07), std({color,roughness:0.32,metalness:0.18,emissive:color,emissiveIntensity:0.18}), x,y,0.145,computer);
    const cv=document.createElement('canvas');cv.width=256;cv.height=128;
    const cx=cv.getContext('2d');cx.fillStyle='#ffffff';cx.font='900 30px Arial';cx.textAlign='center';cx.textBaseline='middle';cx.shadowColor='#ffffff';cx.shadowBlur=8;
    cx.fillText(buttonNames[i],128,64);
    const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;
    mesh(new THREE.PlaneGeometry(Math.max(0.10,b.w-0.09),Math.max(0.08,b.h-0.075)),new THREE.MeshBasicMaterial({map:tx,transparent:true}),x,y,0.182,computer);
    cap.userData.homeZ=0.145; cap.userData.action=b.action;
    return {def:b,base,cap,pressed:0};
  });
  const _screenPoint = new THREE.Vector3(), _keyPoint = new THREE.Vector3();
  function computerAction(action) {
    if (action === 'rooms' || action === 'settings') computerTab = action;
    else if (action === 'refresh') { computerStatus='Searching public rooms...'; handlers.onNetwork?.('refresh'); }
    else if (action === 'public') { computerStatus='Creating public room...'; handlers.onNetwork?.('create-public'); }
    else if (action === 'private') { computerStatus='Creating private room...'; handlers.onNetwork?.('create-private'); }
    else if (action === 'join') { if (computerCode.length === 6) { computerStatus='Joining '+computerCode+'...'; handlers.onNetwork?.('join',computerCode); } else computerStatus='Enter a 6-character room code first.'; }
    else if (action === 'leave') { handlers.onNetwork?.('leave'); computerStatus='Leaving room...'; }
    else if (action === 'solo' || action === 'multiplayer') { handlers.onNetwork?.(action); computerStatus=action==='solo'?'Solo mode selected.':'Multiplayer selected. Create or join a room.'; }
    drawComputer();
  }
  drawComputer();
  lobby.setMultiplayerStatus = status => { computerStatus=status; drawComputer(); };
  lobby.setRooms = rooms => { computerRooms=rooms; computerStatus=rooms.length+' public room(s) found'; drawComputer(); };
  lobby.touchComputer = (points,dt) => {
    computerCool=Math.max(0,computerCool-dt);
    for (const p of points) {
      _screenPoint.copy(p); computer.worldToLocal(_screenPoint);
      if (computerCool<=0 && Math.abs(_screenPoint.z-0.145)<0.20 && Math.abs(_screenPoint.x)<1.55 && Math.abs(_screenPoint.y-2.15)<0.94) {
        const sx=_screenPoint.x, sy=_screenPoint.y-2.15;
        let hit=false;
        for (const pb of physicalButtons) {
          const b=pb.def;
          if (Math.abs(sx-b.x)<b.w/2 && Math.abs(sy-b.y)<b.h/2 && Math.abs(_screenPoint.z-0.145)<0.20) {
            pb.pressed=0.14; pb.cap.position.z=0.105; computerAction(b.action); hit=true; break;
          }
        }
        if (!hit && computerTab==='rooms' && sy<0.15 && sy>-0.55) {
          const row=Math.max(0,Math.min(2,Math.floor((0.15-sy)/0.23)));
          if (computerRooms[row]) { selectedRoom=computerRooms[row].code; computerCode=selectedRoom; computerStatus='Selected '+selectedRoom+' - touch JOIN'; drawComputer(); }
        } else if (!hit && sy<0.48 && sy>0.08 && sx>-1.45 && sx<1.45) {
          computerStatus='Use the physical keyboard below to enter the code.'; drawComputer();
        }
        if (hit || (sy<0.48 && sy>-0.55)) computerCool=0.35;
      }
      _keyPoint.copy(p); keyboard.worldToLocal(_keyPoint);
      if (computerCool<=0 && Math.abs(_keyPoint.y-0.16)<0.18 && Math.abs(_keyPoint.x)<1.55 && Math.abs(_keyPoint.z)<0.75) {
        const k=keyMeshes.find(v=>Math.abs(_keyPoint.x-v.x)<0.14 && Math.abs(_keyPoint.z-v.z)<0.15);
        if (k) { k.flash=0.12; k.key.position.y=0.055; if (k.ch==='<') computerCode=computerCode.slice(0,-1); else if (computerCode.length<6) computerCode+=k.ch; computerStatus='Room code: '+(computerCode||'------'); drawComputer(); computerCool=0.22; }
      }
    }
  };

  /* ---------- chaos portal (east wall) ---------- */
  const portal = new THREE.Group(); portal.position.set(H - 0.1, 1.7, 3.5); portal.rotation.y = -Math.PI / 2; group.add(portal);
  const swirl = tex(512, 512, (x, w, h) => {
    const cols = ['#ff2d6f', '#ffe600', '#00e5ff', '#7cff3a', '#b44bff', '#ff7a00'];
    for (let i = 0; i < 6; i++) { x.fillStyle = cols[i]; x.beginPath(); x.moveTo(256, 256); x.arc(256, 256, 256, i * Math.PI / 3, (i + 1) * Math.PI / 3); x.fill(); }
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(0,0,0,.2)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const disc = mesh(new THREE.CircleGeometry(1.35, 48), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.92, side: THREE.DoubleSide }), 0, 0, 0.02, portal);
  const pring = mesh(new THREE.TorusGeometry(1.42, 0.13, 12, 48), std({ color: '#ffe600', emissive: '#ffe600', emissiveIntensity: 0.8 }), 0, 0, 0.02, portal);
  const ptex = tex(768, 170, (x, w, h) => {
    x.fillStyle = '#1a0f0a'; rr(x, 0, 0, w, h, 26); x.fill(); x.strokeStyle = '#ffe600'; x.lineWidth = 8; rr(x, 8, 8, w - 16, h - 16, 20); x.stroke();
    x.fillStyle = '#ffe600'; x.font = '900 78px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CHAOS ARENA', w / 2, h / 2 + 4);
  });
  mesh(new THREE.PlaneGeometry(3.0, 0.66), new THREE.MeshBasicMaterial({ map: ptex }), 0, 1.95, 0.04, portal);
  const stripe = tex(64, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#d6151f'; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64 - 32); x.lineTo(w, i * 64 + 0); x.lineTo(0, i * 64 + 32); x.fill(); } }, 1, 3);
  for (const sx of [-1.9, 1.9]) { mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 12), std({ map: stripe, roughness: 0.4 }), sx, -0.35, 0.05, portal); const hk = mesh(new THREE.TorusGeometry(0.2, 0.1, 8, 14, Math.PI), std({ color: '#d6151f' }), sx - 0.2 * Math.sign(sx) * -1 * 0, 0.95, 0.05, portal); }
  const portalLight = new THREE.PointLight('#ff5ad8', 2.5, 9, 1.6); portalLight.position.set(-0.9, 0, 0); portal.add(portalLight);
  portal.updateMatrixWorld(true);

  /* ---------- floating snow dust ---------- */
  const NS = 260, sp = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) { sp[i * 3] = (Math.random() * 2 - 1) * (H - 1); sp[i * 3 + 1] = Math.random() * HT; sp[i * 3 + 2] = (Math.random() * 2 - 1) * (H - 1); }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.05, transparent: true, opacity: 0.8, depthWrite: false }));
  snow.frustumCulled = false; group.add(snow);

  /* ---------- state, buttons, update ---------- */
  lobby.setBots = n => { lobby.bots = Math.max(1, Math.min(20, n)); lobby.btnBots.setLabel('BOTS: ' + lobby.bots); lobby.setSeats(lobby.bots + 1); };
  lobby.setMusic = on => lobby.btnMusic.setLabel('MUSIC: ' + (on ? 'ON' : 'OFF'));
  lobby.setGore = on => { lobby.gore = on; lobby.btnGore.setLabel('GORE: ' + (on ? 'ON' : 'OFF')); };
  lobby.setRouletteActive = on => { lobby.rouletteActive = on; lobby.btnStart.setLabel(on ? 'STOP ROULETTE' : 'START ROULETTE'); };
  lobby.setBots(8);

  let tw = 0, portalCool = 0;
  const _lp = new THREE.Vector3();
  lobby.touch = (points, dt, computerPoints = points) => {
    portalCool = Math.max(0, portalCool - dt);
    for (const b of buttons) { b.cool = Math.max(0, b.cool - dt); b.flash = Math.max(0, b.flash - dt); b.g.position.z = 0.05 - (b.flash > 0 ? 0.03 : 0); b.body.material.emissiveIntensity = 0.25 + b.flash * 2; }
    for (const p of points) {
      _lp.copy(p); panel.worldToLocal(_lp);
      if (Math.abs(_lp.z) < 0.22 && Math.abs(_lp.x) < 1.3 && Math.abs(_lp.y) < 1.55) {
        for (const b of buttons) {
          if (!b.pressable || b.cool > 0) continue;
          const bx = b.g.position.x, by = b.g.position.y;
          if (Math.abs(_lp.x - bx) < b.w / 2 + 0.05 && Math.abs(_lp.y - by) < b.h / 2 + 0.05) { b.cool = 0.7; b.flash = 0.25; audio.cock(); b.onPress(); }
        }
      }
      _lp.copy(p); portal.worldToLocal(_lp);
      if (portalCool <= 0 && _lp.x * _lp.x + _lp.y * _lp.y < 1.5 * 1.5 && Math.abs(_lp.z) < 0.5) { portalCool = 2; audio.bell(); handlers.onChaos(); }
    }
    lobby.touchComputer(computerPoints, dt);
  };
  /* ---------- toy train circling the room ---------- */
  const trainG = new THREE.Group(); group.add(trainG);
  const TR = 6.6;
  { const track = mesh(new THREE.TorusGeometry(TR, 0.07, 6, 96), std({ color: '#3a3a40', metalness: 0.7, roughness: 0.4 }), 0, 0.04, 0); track.rotation.x = Math.PI / 2;
    const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.04, 0.1), std({ color: '#4a2a14' }), 120), _tm = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _ty = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; ties.setMatrixAt(i, _tm.compose(new THREE.Vector3(Math.cos(a) * TR, 0.02, Math.sin(a) * TR), _tq.setFromAxisAngle(_ty, -a), new THREE.Vector3(1, 1, 1))); }
    group.add(ties); }
  const trainCars = [];
  [['#d6151f', 'loco'], ['#1f6b3a'], ['#ffd23f'], ['#1d4f9a'], ['#b44bff']].forEach(([col, kind], i) => {
    const car = new THREE.Group(); trainG.add(car);
    mesh(new THREE.BoxGeometry(0.9, 0.32, 0.42), std({ color: col, roughness: 0.4 }), 0, 0.3, 0, car);
    mesh(new THREE.BoxGeometry(0.96, 0.05, 0.46), std({ color: '#222' }), 0, 0.12, 0, car);
    for (const sx of [-0.3, 0.3]) for (const sz of [-0.22, 0.22]) mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), std({ color: '#111' }), sx, 0.1, sz, car).rotation.x = Math.PI / 2;
    if (kind === 'loco') {
      mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 14), std({ color: '#222', metalness: 0.5 }), 0.3, 0.58, 0, car).rotation.z = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 10), std({ color: '#111' }), 0.5, 0.82, 0, car);
      mesh(new THREE.BoxGeometry(0.34, 0.34, 0.4), std({ color: '#a8101a' }), -0.25, 0.62, 0, car);
      mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3b0' }), 0.62, 0.55, 0, car);
    } else mesh(new THREE.BoxGeometry(0.7, 0.2, 0.36), std({ color: '#fff', emissive: col, emissiveIntensity: 0.4 }), 0, 0.52, 0, car);
    trainCars.push(car);
  });
  let trainA = 0;

  lobby.update = (dt, time) => {
    trainA += dt * 0.55;
    trainCars.forEach((c, i) => { const ang = -(trainA - i * 0.16); c.position.set(Math.cos(ang) * TR, 0, Math.sin(ang) * TR); c.rotation.y = Math.PI / 2 - ang; });
    for (const f of lobby.flames) { const k = 0.8 + 0.4 * Math.sin(time * 9 + f.userData.ph) + 0.15 * Math.sin(time * 23 + f.userData.ph * 2); f.scale.set(1 + 0.15 * Math.sin(time * 7 + f.userData.ph), k, 1); }
    for (const pb of physicalButtons) {
      pb.pressed=Math.max(0,pb.pressed-dt);
      pb.cap.position.z=pb.cap.userData.homeZ-(pb.pressed>0?0.045:0);
    }
    for(const k of keyMeshes){k.flash=Math.max(0,k.flash-dt);k.key.position.y=k.homeY-(k.flash>0?0.035:0);}
    fireLight.intensity = 8 + 2.5 * Math.sin(time * 11) + 1.5 * Math.sin(time * 27);
    tw -= dt;
    if (tw <= 0) {
      tw = 0.14;
      const step = Math.floor(time * 3);
      for (const m of lobby.twinkle) { for (let i = 0; i < m.count; i++) m.setColorAt(i, _col.set(PAL[(i * 7 + step + (i % 3 === 0 ? 1 : 0)) % PAL.length])); m.instanceColor.needsUpdate = true; }
    }
    star.rotation.y = time * 0.8;
    disc.rotation.z = -time * 1.4; pring.material.color.setHSL((time * 0.2) % 1, 1, 0.55); pring.material.emissive.copy(pring.material.color);
    portalLight.color.setHSL((time * 0.2 + 0.5) % 1, 1, 0.6);
    const a = snowGeo.attributes.position.array;
    for (let i = 0; i < NS; i++) { a[i * 3 + 1] -= dt * (0.25 + (i % 5) * 0.06); a[i * 3] += Math.sin(time * 0.6 + i) * dt * 0.1; if (a[i * 3 + 1] < 0) a[i * 3 + 1] = HT; }
    snowGeo.attributes.position.needsUpdate = true;
  };
  const _col = new THREE.Color();
  lobby.gunRest = new THREE.Vector3(0, L.tableTop + 0.05, 0);
  return lobby;
}

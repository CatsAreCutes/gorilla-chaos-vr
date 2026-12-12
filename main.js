import * as THREE from 'three';
import { VRButton } from './vendor/VRButton.js';

/* ------------------------------------------------------------------
   Gorilla Chaos VR
   Movement: your hands are spheres. When a hand is pushed out of a
   wall, floor or platform, your whole body is moved by that same
   amount, so pulling against a surface moves you. Let go and you keep
   the speed of the swing.
------------------------------------------------------------------- */

const INK = 0x231815;
const PAL = ['#ff9d5c', '#3d8bd9', '#d9548c', '#5cc98a', '#ffd23f', '#e8e0c8'];

const HAND_R = 0.1;     // size of your hands
const SKIN = 0.03;      // a hand within this distance of a surface counts as touching it
const HEAD_R = 0.18;
const CHEST_R = 0.22;
const CHEST_DROP = 0.3; // the body hangs close under your head so your hands can reach the ground
const LAUNCH = 1.25;
const MAX_SPEED = 11;
const MAX_PUSH = 0.6;
const BASE_G = -9.8;
const ARENA = 30;
const CEIL = 18;
const LAVA_TOP = 0.25;
const PAD_TOP = 1.2;
const SPAWN = new THREE.Vector3(0, PAD_TOP + 0.3, 0);

const clamp = THREE.MathUtils.clamp;

/* ---------- renderer, scene, rig ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const bgCur = new THREE.Color('#78c8a0');
scene.background = bgCur;
scene.fog = new THREE.Fog(bgCur.clone(), 28, 90);

const rig = new THREE.Group();
scene.add(rig);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 220);
rig.add(camera);

const hemi = new THREE.HemisphereLight(0xffffff, 0x556677, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(10, 22, 6);
scene.add(sun);

/* ---------- level ---------- */
const solids = [];
const lineMat = new THREE.LineBasicMaterial({ color: INK });

function addBox(cx, cy, cz, sx, sy, sz, color, opts = {}) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const mat = opts.material || new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, cy, cz);
  scene.add(mesh);
  if (!opts.noEdges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat));
  if (opts.solid !== false) {
    solids.push({
      min: new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2),
      max: new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2)
    });
  }
  return mesh;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#d4d4d4'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(15, 15);
  t.anisotropy = 4;
  return t;
}
const floorMat = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.9 });
addBox(0, -0.5, 0, ARENA * 2, 1, ARENA * 2, 0xffffff, { material: floorMat, noEdges: true });

const wallColor = '#3a3350';
addBox(-ARENA - 0.5, CEIL / 2, 0, 1, CEIL, ARENA * 2 + 2, wallColor);
addBox(ARENA + 0.5, CEIL / 2, 0, 1, CEIL, ARENA * 2 + 2, wallColor);
addBox(0, CEIL / 2, -ARENA - 0.5, ARENA * 2 + 2, CEIL, 1, wallColor);
addBox(0, CEIL / 2, ARENA + 0.5, ARENA * 2 + 2, CEIL, 1, wallColor);
addBox(0, CEIL + 0.5, 0, ARENA * 2 + 2, 1, ARENA * 2 + 2, '#2a2540');

// start pad
addBox(0, PAD_TOP / 2, 0, 5, PAD_TOP, 5, '#ffd23f');

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(11);
for (let i = 0; i < 16; i++) {
  const x = (rnd() * 2 - 1) * 24, z = (rnd() * 2 - 1) * 24;
  const sx = 1.5 + rnd() * 2.5, sz = 1.5 + rnd() * 2.5, sy = 1.2 + rnd() * 6;
  if (Math.hypot(x, z) < 6) continue;
  addBox(x, sy / 2, z, sx, sy, sz, PAL[i % PAL.length]);
}
for (let i = 0; i < 14; i++) {
  const x = (rnd() * 2 - 1) * 24, z = (rnd() * 2 - 1) * 24, y = 5 + rnd() * 8;
  const sx = 2 + rnd() * 2.5, sz = 2 + rnd() * 2.5;
  addBox(x, y, z, sx, 0.5, sz, PAL[(i + 2) % PAL.length]);
}

function insideSolid(x, y, z, pad) {
  for (const b of solids) {
    if (x > b.min.x - pad && x < b.max.x + pad && y > b.min.y - pad && y < b.max.y + pad && z > b.min.z - pad && z < b.max.z + pad) return true;
  }
  return false;
}

/* lava slab (not a solid; it only hurts) */
const lavaMat = new THREE.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0 });
const lava = new THREE.Mesh(new THREE.BoxGeometry(ARENA * 2, LAVA_TOP, ARENA * 2), lavaMat);
lava.position.set(0, LAVA_TOP / 2 + 0.01, 0);
lava.visible = false;
scene.add(lava);

/* ---------- bananas ---------- */
const banGeo = new THREE.TorusGeometry(0.2, 0.07, 10, 18, Math.PI * 1.15);
const banMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#7a5a00', roughness: 0.5 });
const bananas = [];
function placeBanana(m) {
  let x = 0, y = 2, z = 0;
  for (let k = 0; k < 25; k++) {
    x = (Math.random() * 2 - 1) * 26; z = (Math.random() * 2 - 1) * 26; y = 1.2 + Math.random() * 13;
    if (!insideSolid(x, y, z, 0.6)) break;
  }
  m.position.set(x, y, z);
  m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
}
for (let i = 0; i < 16; i++) {
  const m = new THREE.Mesh(banGeo, banMat);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(banGeo, 40), lineMat));
  scene.add(m); placeBanana(m); bananas.push(m);
}

/* ---------- hands ---------- */
const handMat = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: '#5a4136', roughness: 0.8 }));
const hands = [0, 1].map(i => {
  // Works with controllers and with bare-hand tracking.
  const grip = renderer.xr.getControllerGrip(i);
  rig.add(grip);
  const ctrl = renderer.xr.getController(i);
  rig.add(ctrl);
  const hand = renderer.xr.getHand(i);
  rig.add(hand);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(HAND_R * 0.85, 18, 14), handMat[i]);
  ball.visible = false;
  rig.add(ball);
  const h = {
    grip, ctrl, hand, ball,
    local: new THREE.Vector3(), prev: new THREE.Vector3(), world: new THREE.Vector3(),
    has: false, tracked: false, touching: false, src: null
  };
  const connect = e => { h.src = e.data; h.has = false; };
  const disconnect = () => { h.src = null; h.has = false; };
  grip.addEventListener('connected', connect);
  ctrl.addEventListener('connected', connect);
  hand.addEventListener('connected', connect);
  grip.addEventListener('disconnected', disconnect);
  ctrl.addEventListener('disconnected', disconnect);
  hand.addEventListener('disconnected', disconnect);
  ctrl.addEventListener('selectstart', onSelect);
  return h;
});

/* Where a hand is, in rig space. Returns false when the hand is not tracked right now. */
function handLocal(h, out) {
  if (h.src && h.src.hand) {
    const j = h.hand.joints;
    const w = j['wrist'];
    if (!w || !w.visible) return false;
    out.copy(w.position);
    const m = j['middle-finger-metacarpal'];
    if (m && m.visible) out.lerp(m.position, 0.5);   // about the middle of your palm
    return true;
  }
  if (h.grip.visible) { out.copy(h.grip.position); return true; }
  return false;
}

function pulse(h, v, ms) {
  try {
    const gp = h.src && h.src.gamepad;
    if (!gp) return;
    if (gp.hapticActuators && gp.hapticActuators[0]) gp.hapticActuators[0].pulse(v, ms);
    else if (gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: v, weakMagnitude: v });
  } catch (e) { /* haptics are optional */ }
}

/* ---------- sound ---------- */
let AC = null;
function beep(f, dur, type, vol, slide) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t); o.stop(t + dur);
  } catch (e) { /* audio is optional */ }
}
const sfx = {
  grab: () => beep(140, 0.06, 'square', 0.03, -40),
  banana: () => beep(620, 0.08, 'triangle', 0.07, 260),
  rule: () => { beep(300, 0.1, 'square', 0.05, 300); setTimeout(() => beep(520, 0.12, 'square', 0.05, 200), 90); },
  hurt: () => beep(130, 0.35, 'sawtooth', 0.09, -80),
  over: () => { beep(330, 0.2, 'sawtooth', 0.07, -120); setTimeout(() => beep(220, 0.35, 'sawtooth', 0.07, -110), 180); }
};

/* ---------- chaos rules ---------- */
const NONE = { id: 'none', name: 'Warm-up', desc: 'Reach down and push off the ground', bg: '#78c8a0', accent: '#ffd23f', g: BASE_G, launch: 1, scale: 1, dark: false };
const RULES = [
  { id: 'low', name: 'Low gravity', desc: 'You are basically floating', bg: '#5fb4e6', accent: '#ffd23f', g: -2.5, launch: 1, scale: 1 },
  { id: 'heavy', name: 'Heavy gravity', desc: 'Every launch is a short one', bg: '#6b5a8a', accent: '#ffb36b', g: -24, launch: 1, scale: 1 },
  { id: 'flip', name: 'Gravity flip', desc: 'Up is down. Find the ceiling', bg: '#c4487a', accent: '#ffe27a', g: 5, launch: 1, scale: 1 },
  { id: 'super', name: 'Super launch', desc: 'Every push goes twice as far', bg: '#ff9d4a', accent: '#231815', g: BASE_G, launch: 2, scale: 1 },
  { id: 'wind', name: 'Hurricane', desc: 'Something is shoving you sideways', bg: '#7ec8c8', accent: '#231815', g: BASE_G, launch: 1, scale: 1 },
  { id: 'lava', name: 'Floor is lava', desc: 'Get up high before it lights up', bg: '#8a3030', accent: '#ff8a4a', g: BASE_G, launch: 1, scale: 1 },
  { id: 'giant', name: 'Giant mode', desc: 'You are huge. Everything is small', bg: '#6ea030', accent: '#c6f26b', g: BASE_G, launch: 1, scale: 2.2 },
  { id: 'tiny', name: 'Tiny mode', desc: 'You are tiny. The room is huge', bg: '#e8c050', accent: '#231815', g: BASE_G, launch: 1, scale: 0.5 },
  { id: 'dark', name: 'Lights out', desc: 'You can only see what is close', bg: '#121826', accent: '#9fb4ff', g: BASE_G, launch: 1, scale: 1, dark: true }
];
const LAVA_WARN = 3;

let rule = NONE, ruleT = 0, ruleDur = 6;
const wind = new THREE.Vector3();
let gameState = 'preview';  // preview | play | over
let time = 0, playT = 0, score = 0, lives = 3, best = 0, invuln = 0, bestShown = false;
try { best = parseInt(localStorage.getItem('gorillaChaosVRBest') || '0', 10) || 0; } catch (e) { /* storage is optional */ }

function setRule(r) {
  rule = r; ruleT = 0;
  ruleDur = r === NONE ? 6 : Math.max(8, 12 - 4 * Math.min(1, playT / 90));
  if (r.id === 'wind') {
    const a = Math.random() * Math.PI * 2;
    wind.set(Math.cos(a) * 6, 0, Math.sin(a) * 6);
  } else wind.set(0, 0, 0);
  if (r === NONE) showBanner(gameState === 'preview' ? 'Gorilla Chaos' : 'Get ready', NONE.desc, NONE.accent, 3);
  else showBanner(r.id === 'lava' ? 'Floor is lava soon' : r.name, r.desc, r.accent, 2.6);
  if (gameState === 'play') sfx.rule();
}
function pickRule() {
  let r;
  do { r = RULES[(Math.random() * RULES.length) | 0]; } while (r === rule);
  setRule(r);
}
const lavaWarn = () => rule.id === 'lava' && ruleT < LAVA_WARN;
const lavaLive = () => rule.id === 'lava' && ruleT >= LAVA_WARN;

/* ---------- in-view panels (HUD and banner) ---------- */
function makePanel(w, h, pw, ph) {
  const c = document.createElement('canvas');
  c.width = pw; c.height = ph;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.renderOrder = 999;
  return { c, x: c.getContext('2d'), tex, mat, mesh, key: '' };
}
function rrect(x, px, py, w, h, r, fill, stroke, lw) {
  x.beginPath();
  if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h);
  if (fill) { x.fillStyle = fill; x.fill(); }
  if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); }
}
const hud = makePanel(0.56, 0.14, 560, 140);
hud.mesh.position.set(0, -0.32, -1);
camera.add(hud.mesh);
const banner = makePanel(1.5, 0.38, 1200, 304);
banner.mesh.position.set(0, 0.12, -1.25);
banner.mesh.visible = false;
camera.add(banner.mesh);
let bannerT = 0;

function showBanner(title, desc, accent, secs) {
  const x = banner.x;
  x.clearRect(0, 0, 1200, 304);
  rrect(x, 8, 8, 1184, 288, 36, 'rgba(35,24,21,.9)', accent, 10);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = accent; x.font = '900 104px "Arial Black",Impact,system-ui,sans-serif';
  x.fillText(title.toUpperCase(), 600, 110, 1100);
  x.fillStyle = '#fff3d1'; x.font = '500 46px system-ui,sans-serif';
  x.fillText(desc, 600, 220, 1100);
  banner.tex.needsUpdate = true;
  bannerT = secs;
}
function drawHud() {
  const secs = Math.max(0, Math.ceil(ruleDur - ruleT));
  const key = [rule.name, secs, Math.floor(score), lives, gameState].join('|');
  if (key === hud.key) return;
  hud.key = key;
  const x = hud.x;
  x.clearRect(0, 0, 560, 140);
  rrect(x, 4, 4, 552, 132, 22, 'rgba(35,24,21,.82)');
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  x.fillStyle = rule.accent === '#231815' ? '#fff3d1' : rule.accent;
  x.font = '700 34px system-ui,sans-serif';
  x.fillText(rule.name, 24, 40, 330);
  x.fillStyle = 'rgba(255,243,209,.2)'; x.fillRect(24, 72, 300, 10);
  x.fillStyle = rule.accent === '#231815' ? '#fff3d1' : rule.accent;
  x.fillRect(24, 72, 300 * clamp(1 - ruleT / ruleDur, 0, 1), 10);
  x.fillStyle = '#fff3d1'; x.font = '500 24px system-ui,sans-serif';
  x.fillText(secs + 's', 24, 108);
  x.textAlign = 'right';
  x.font = '700 44px system-ui,sans-serif';
  x.fillText(String(Math.floor(score)), 536, 44);
  x.font = '34px system-ui,sans-serif';
  for (let i = 0; i < 3; i++) {
    x.fillStyle = i < lives ? '#ff3d7f' : 'rgba(255,243,209,.25)';
    x.fillText('♥', 536 - (2 - i) * 38, 100);
  }
  hud.tex.needsUpdate = true;
}

/* ---------- game flow ---------- */
function respawn() {
  rig.position.copy(SPAWN);
  vel.set(0, 0, 0); launchVel.set(0, 0, 0); wasTouching = false;
}
function startGame() {
  score = 0; lives = 3; playT = 0; invuln = 0; bestShown = false;
  gameState = 'play';
  bananas.forEach(placeBanana);
  respawn();
  hud.key = '';
  setRule(NONE);
}
function endGame() {
  gameState = 'over';
  if (Math.floor(score) > best) {
    best = Math.floor(score); bestShown = true;
    try { localStorage.setItem('gorillaChaosVRBest', String(best)); } catch (e) { /* storage is optional */ }
  }
  sfx.over();
  rule = NONE; ruleT = 0; wind.set(0, 0, 0);
  showBanner('Game over', 'Score ' + Math.floor(score) + (bestShown ? ' (new best!)' : '  Best ' + best) + '. Squeeze a trigger to go again', '#ff3d7f', 1e9);
}
function hurt() {
  if (invuln > 0 || gameState !== 'play') return;
  lives--; invuln = 2;
  sfx.hurt();
  hands.forEach(h => pulse(h, 1, 300));
  respawn();
  if (lives <= 0) endGame(); else showBanner('Burned', lives + (lives === 1 ? ' life left' : ' lives left'), '#ff3d7f', 1.6);
}
function onSelect() {
  if (gameState === 'over') startGame();
}
renderer.xr.addEventListener('sessionstart', () => {
  const card = document.getElementById('card');
  if (card) card.style.display = 'none';
  startGame();
});
renderer.xr.addEventListener('sessionend', () => {
  const card = document.getElementById('card');
  if (card) card.style.display = '';
  gameState = 'preview';
  rig.position.set(0, 0, 0); rig.scale.setScalar(1);
  setRule(NONE);
});

/* ---------- physics ---------- */
const vel = new THREE.Vector3(), launchVel = new THREE.Vector3();
let wasTouching = false;
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _push = new THREE.Vector3(), _hp = new THREE.Vector3(), _rv = new THREE.Vector3(), _dl = new THREE.Vector3(), _n = new THREE.Vector3();
const _head = new THREE.Vector3(), _chest = new THREE.Vector3();

/* Moves a sphere out of every solid. Returns true if it had to move; the total move goes in out. */
function resolveSphere(center, r, out) {
  out.set(0, 0, 0);
  _p.copy(center);
  for (const b of solids) {
    if (_p.x + r < b.min.x || _p.x - r > b.max.x || _p.y + r < b.min.y || _p.y - r > b.max.y || _p.z + r < b.min.z || _p.z - r > b.max.z) continue;
    _c.set(clamp(_p.x, b.min.x, b.max.x), clamp(_p.y, b.min.y, b.max.y), clamp(_p.z, b.min.z, b.max.z));
    _d.copy(_p).sub(_c);
    const d2 = _d.lengthSq();
    if (d2 > 1e-10) {
      if (d2 < r * r) {
        const dist = Math.sqrt(d2);
        _d.multiplyScalar((r - dist) / dist);
        _p.add(_d); out.add(_d);
      }
    } else {
      const opts = [[_p.x - b.min.x, 0, -1], [b.max.x - _p.x, 0, 1], [_p.y - b.min.y, 1, -1], [b.max.y - _p.y, 1, 1], [_p.z - b.min.z, 2, -1], [b.max.z - _p.z, 2, 1]];
      let best = Infinity, ax = 0, sign = 1;
      for (const o of opts) if (o[0] < best) { best = o[0]; ax = o[1]; sign = o[2]; }
      _d.set(0, 0, 0); _d.setComponent(ax, sign * (best + r));
      _p.add(_d); out.add(_d);
    }
  }
  return out.lengthSq() > 1e-10;
}

/* True if a sphere is touching or inside a solid. The direction pointing out of the closest surface goes in outN. */
function contactNormal(c, r, outN) {
  let bestD2 = r * r, found = false;
  for (const b of solids) {
    const dx = c.x - clamp(c.x, b.min.x, b.max.x);
    const dy = c.y - clamp(c.y, b.min.y, b.max.y);
    const dz = c.z - clamp(c.z, b.min.z, b.max.z);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= bestD2 && found) continue;
    if (d2 < r * r) {
      if (d2 > 1e-10) { outN.set(dx, dy, dz).normalize(); }
      else {
        // centre is inside the box: leave through the nearest face
        const opts = [[c.x - b.min.x, -1, 0, 0], [b.max.x - c.x, 1, 0, 0], [c.y - b.min.y, 0, -1, 0], [b.max.y - c.y, 0, 1, 0], [c.z - b.min.z, 0, 0, -1], [b.max.z - c.z, 0, 0, 1]];
        let m = Infinity, o = opts[0];
        for (const q of opts) if (q[0] < m) { m = q[0]; o = q; }
        outN.set(o[1], o[2], o[3]);
      }
      bestD2 = d2; found = true;
    }
  }
  return found;
}
const _push2 = new THREE.Vector3(), _cn = new THREE.Vector3();

function setHandTouch(h, i, touching) {
  if (touching && !h.touching) { sfx.grab(); pulse(h, 0.35, 40); }
  h.touching = touching;
  handMat[i].color.set(touching ? '#ffd23f' : '#5a4136');
}

function stepVR(dt) {
  const s = rig.scale.x;
  let touchN = 0;
  _hp.set(0, 0, 0); _rv.set(0, 0, 0);

  /* A hand that touches a surface sticks to it: the body moves the opposite way the hand moves. */
  hands.forEach((h, i) => {
    h.tracked = handLocal(h, h.local);
    if (!h.tracked) {
      h.has = false; h.ball.visible = false;
      setHandTouch(h, i, false);
      return;
    }
    h.ball.visible = true;
    h.ball.position.copy(h.local);
    if (!h.has) { h.prev.copy(h.local); h.has = true; }
    _dl.copy(h.local).sub(h.prev);
    h.prev.copy(h.local);
    h.world.copy(h.local).multiplyScalar(s).add(rig.position);
    const near = contactNormal(h.world, (HAND_R + SKIN) * s, _cn);
    const touching = near && _dl.dot(_cn) < 0.003;   // moving away from the surface means you let go
    if (touching) {
      _hp.addScaledVector(_dl, -s);
      _rv.addScaledVector(_dl, -s / dt);
      touchN++;
    }
    setHandTouch(h, i, touching);
  });

  if (touchN > 0) {
    _hp.multiplyScalar(1 / touchN);
    if (_hp.length() > MAX_PUSH * s) _hp.setLength(MAX_PUSH * s);
    rig.position.add(_hp);
    _rv.multiplyScalar(LAUNCH * rule.launch / touchN);
    launchVel.lerp(_rv, 1 - Math.exp(-14 * dt));
    vel.set(0, 0, 0);
    wasTouching = true;
  } else {
    if (wasTouching) {
      vel.copy(launchVel).clampLength(0, MAX_SPEED * Math.max(1, rule.launch * 0.8));
      launchVel.set(0, 0, 0);
      wasTouching = false;
    }
    vel.y += rule.g * dt;
    vel.addScaledVector(wind, dt);
    rig.position.addScaledVector(vel, dt);
  }

  /* hands never end up inside a surface */
  let pn = 0;
  _push2.set(0, 0, 0);
  for (const h of hands) {
    if (!h.tracked) continue;
    h.world.copy(h.local).multiplyScalar(s).add(rig.position);
    if (resolveSphere(h.world, HAND_R * s, _push)) { _push2.add(_push); pn++; }
  }
  if (pn > 0) {
    _push2.multiplyScalar(1 / pn);
    rig.position.add(_push2);
    const L = _push2.length();
    if (L > 1e-6) {
      _dl.copy(_push2).divideScalar(L);
      const vn = vel.dot(_dl);
      if (vn < 0) vel.addScaledVector(_dl, -vn);   // a hand resting on a surface stops you falling through it
    }
  }
  for (const h of hands) if (h.tracked) h.world.copy(h.local).multiplyScalar(s).add(rig.position);

  /* body: a head sphere and a chest sphere under it */
  _head.copy(camera.position).multiplyScalar(s).add(rig.position);
  if (resolveSphere(_head, HEAD_R * s, _push)) bodyHit();
  _head.copy(camera.position).multiplyScalar(s).add(rig.position);
  _chest.copy(_head).y -= CHEST_DROP * s;
  if (resolveSphere(_chest, CHEST_R * s, _push)) bodyHit();

  if (!Number.isFinite(rig.position.x + rig.position.y + rig.position.z) || rig.position.y < -10 || Math.abs(rig.position.x) > ARENA + 3 || Math.abs(rig.position.z) > ARENA + 3) respawn();

  if (gameState === 'play') {
    for (const h of hands) if (h.tracked) h.world.copy(h.local).multiplyScalar(s).add(rig.position);
    /* lava: any hand, the head or the chest low enough */
    if (lavaLive()) {
      _head.copy(camera.position).multiplyScalar(s).add(rig.position);
      const chestBottom = _head.y - CHEST_DROP * s - CHEST_R * s;
      let handLow = Infinity;
      for (const h of hands) if (h.tracked) handLow = Math.min(handLow, h.world.y - HAND_R * s);
      if (chestBottom < LAVA_TOP || handLow < LAVA_TOP) hurt();
    }
    /* bananas */
    _head.copy(camera.position).multiplyScalar(s).add(rig.position);
    for (const m of bananas) {
      const r = 0.55 * s;
      let got = m.position.distanceTo(_head) < r + 0.2;
      for (const h of hands) if (!got && h.tracked && m.position.distanceTo(h.world) < r) got = true;
      if (got) {
        score += 10; sfx.banana(); hands.forEach(h => pulse(h, 0.5, 60));
        placeBanana(m);
      }
    }
  }
}
function bodyHit() {
  rig.position.add(_push);
  _n.copy(_push).normalize();
  const vn = vel.dot(_n);
  if (vn < 0) vel.addScaledVector(_n, -vn);
  const ln = launchVel.dot(_n);
  if (ln < 0) launchVel.addScaledVector(_n, -ln);
}

/* ---------- per frame ---------- */
const white = new THREE.Color('#ffffff');
const bgTarget = new THREE.Color();
function visuals(dt) {
  const k = 1 - Math.exp(-3 * dt);
  bgTarget.set(rule.bg);
  bgCur.lerp(bgTarget, k);
  scene.fog.color.copy(bgCur);
  scene.fog.near += ((rule.dark ? 0.5 : 28) - scene.fog.near) * k;
  scene.fog.far += ((rule.dark ? 9 : 90) - scene.fog.far) * k;
  floorMat.color.copy(bgCur).lerp(white, 0.6);
  hemi.intensity += ((rule.dark ? 0.35 : 1.2) - hemi.intensity) * k;
  sun.intensity += ((rule.dark ? 0.2 : 1.5) - sun.intensity) * k;

  if (rule.id === 'lava') {
    lava.visible = true;
    if (lavaWarn()) {
      lavaMat.opacity = 0.2 + 0.15 * Math.sin(time * 12);
      lavaMat.color.set('#ff8a4a');
    } else {
      lavaMat.opacity += (0.92 - lavaMat.opacity) * k * 3;
      lavaMat.color.set('#ff5a1f').lerp(new THREE.Color('#ffb02e'), 0.5 + 0.5 * Math.sin(time * 6));
    }
  } else if (lava.visible) {
    lavaMat.opacity -= dt * 2;
    if (lavaMat.opacity <= 0.02) { lavaMat.opacity = 0; lava.visible = false; }
  }

  bananas.forEach((m, i) => { m.rotation.y += dt * 2; m.position.y += Math.sin(time * 2 + i) * dt * 0.15; });

  if (bannerT > 0) {
    bannerT -= dt;
    banner.mesh.visible = true;
    banner.mat.opacity = clamp(bannerT / 0.5, 0, 1);
  } else banner.mesh.visible = false;
}

function preview(dt) {
  rig.position.set(0, 0, 0); rig.scale.setScalar(1);
  const a = time * 0.12;
  camera.position.set(Math.cos(a) * 22, 10 + Math.sin(time * 0.2) * 2, Math.sin(a) * 22);
  camera.lookAt(0, 5, 0);
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;
  const presenting = renderer.xr.isPresenting;

  if (gameState !== 'over') {
    ruleT += dt;
    if (gameState === 'play') { playT += dt; score += dt * 2; }
    if (ruleT >= ruleDur) pickRule();
  }
  if (invuln > 0) invuln -= dt;

  const targetScale = gameState === 'play' ? rule.scale : 1;
  const s = rig.scale.x;
  if (Math.abs(s - targetScale) > 0.001) rig.scale.setScalar(THREE.MathUtils.damp(s, targetScale, 2.2, dt));

  if (presenting) stepVR(dt); else preview(dt);
  visuals(dt);
  drawHud();
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

setRule(NONE);

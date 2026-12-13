import * as THREE from 'three';
import { VRButton } from './vendor/VRButton.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { buildLobby, L } from './lobby.js';
import { createGore } from './gore.js';
import { createRoulette } from './roulette.js';
import { music } from './music.js';
import { audio } from './audio.js';
import { createSky } from './sky.js';
import { createSnowYard, S as SNOW } from './snow.js';
import { createSledHill } from './sled.js';
import { Multiplayer } from './multiplayer.js';

/* ------------------------------------------------------------------
   Gorilla Chaos VR
   Movement: a hand that touches a surface sticks to it, and your body
   moves the opposite way the hand moves. Let go and you keep the speed
   of the swing. Thumbstick turns you smoothly.
------------------------------------------------------------------- */

const INK = 0x231815;
const NEON = ['#ff2d6f', '#00e5ff', '#ffe600', '#7cff3a', '#ff7a00', '#b44bff', '#00ff9d', '#3d5bff'];

const HAND_R = 0.1;     // size of your hands
const SKIN = 0.03;      // a hand within this distance of a surface counts as touching it
const HEAD_R = 0.18;
const CHEST_R = 0.22;
const CHEST_DROP = 0.3; // the body hangs close under your head so your hands can reach the ground
const LAUNCH = 1.25;
const MAX_SPEED = 12;
const MAX_PUSH = 0.6;
const BASE_G = -9.8;
const ARENA = 24;
const CEIL = 15;
const LAVA_BASE = 0.25;
const LAVA_RISE = 5.5;
const LAVA_WARN = 3;
const PAD_TOP = 1.2;
const REFUGE_TOP = 7.0;
const SPAWN = new THREE.Vector3(0, PAD_TOP + 0.3, 0);
const SPAWN_HI = new THREE.Vector3(0, REFUGE_TOP + 0.3, 0);
const TURN_SPEED = 2.0; // radians per second at full stick (about 115 degrees)
const BANANAS = 45;
const COCONUTS = 16;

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
const multiplayer = new Multiplayer();
let multiplayerPreference = 'solo';
multiplayer.connect();
const remotePlayers = new Map();
const remotePalette = [0xff3d7f, 0x00d9ff, 0xffd23f, 0x70e04b, 0xb56bff, 0xff8a32];
function makeRemotePlayer(player) {
  const root = new THREE.Group();
  const color = remotePalette[remotePlayers.size % remotePalette.length];
  const fur = new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x33231d, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), fur); body.position.y = -0.35; root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), fur); head.position.y = 0.05; root.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), dark); face.position.set(0, 0.02, -0.17); root.add(face);
  const hands = [-1, 1].map(side => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), dark); root.add(h); return h; });
  scene.add(root);
  return { root, hands, name: player.name || 'Player' };
}
function removeRemotePlayer(id) { const p = remotePlayers.get(id); if (p) { scene.remove(p.root); remotePlayers.delete(id); } }
function updateRemotePlayers() {
  for (const [id, data] of multiplayer.players) {
    if (!data.state?.position) continue;
    let avatar = remotePlayers.get(id);
    if (!avatar) { avatar = makeRemotePlayer(data); remotePlayers.set(id, avatar); }
    const s = data.state, pos = s.position;
    avatar.root.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
    avatar.root.rotation.y = Number(s.rotation) || 0;
    for (let i = 0; i < 2; i++) {
      const hp = s.hands?.[i];
      avatar.hands[i].visible = !!hp;
      if (hp) avatar.hands[i].position.set(hp[0] - pos[0], hp[1] - pos[1], hp[2] - pos[2]);
    }
  }
  for (const id of [...remotePlayers.keys()]) if (!multiplayer.players.has(id)) removeRemotePlayer(id);
}
multiplayer.on('player-left', msg => removeRemotePlayer(msg.playerId));
multiplayer.on('joined', msg => {
  multiplayerPreference = 'multiplayer';
  showBanner('Room joined', 'You are connected to the lodge', '#3dff7a', 3);
  const m = msg.room?.mode;
  if (m === 'chaos') startChaos(false); else if (m === 'snow') startSnow(false); else if (m === 'sled') startSled(false); else enterLobby(true, false);
  if (lobby.setMultiplayerStatus) lobby.setMultiplayerStatus('Connected: ' + msg.room.code);
});
multiplayer.on('disconnected', () => { if (lobby.setMultiplayerStatus) lobby.setMultiplayerStatus('Disconnected - reconnecting is available'); });
multiplayer.on('rooms', msg => { if (lobby.setRooms) lobby.setRooms(msg.rooms || []); });
multiplayer.on('error', msg => showBanner('Multiplayer', msg.message || 'Something went wrong', '#ff3d7f', 3));
multiplayer.on('room-updated', msg => {
  const m = msg.room?.mode;
  if (m === 'chaos' && mode !== 'chaos') startChaos(false);
  else if (m === 'snow' && mode !== 'snow') startSnow(false);
  else if (m === 'sled' && mode !== 'sled') startSled(false);
  else if (m === 'lobby' && mode !== 'lobby') enterLobby(true, false);
});
const bgCur = new THREE.Color('#35e0a1');
scene.background = bgCur;
scene.fog = new THREE.Fog(bgCur.clone(), 28, 90);

const rig = new THREE.Group();
scene.add(rig);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 220);
rig.add(camera);

const hemi = new THREE.HemisphereLight(0xffffff, 0x8866aa, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(10, 22, 6);
scene.add(sun);

/* rig-space to world-space (the rig can be scaled and turned) */
function toWorld(local, out) {
  return out.copy(local).multiplyScalar(rig.scale.x).applyQuaternion(rig.quaternion).add(rig.position);
}

/* ---------- level (the chaos arena; the lobby is built at the bottom) ---------- */
const arena = new THREE.Group();
scene.add(arena);
let solids = [];   // whichever world you are in right now
const arenaSolids = solids;
const anchors = [];   // platforms bananas can sit above
const rainbow = [];   // platforms that shift color over time
const lineMat = new THREE.LineBasicMaterial({ color: INK });

function addBox(cx, cy, cz, sx, sy, sz, color, opts = {}) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const mat = opts.material || new THREE.MeshStandardMaterial({
    color, roughness: 0.7, metalness: 0, emissive: color, emissiveIntensity: opts.glow ?? 0.3
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, cy, cz);
  arena.add(mesh);
  if (!opts.noEdges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat));
  const solid = {
    min: new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2),
    max: new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2),
    mesh
  };
  solids.push(solid);
  if (opts.anchor) anchors.push(solid);
  if (opts.rainbow) rainbow.push({ mat, h: Math.random() });
  return solid;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#9c9c9c'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 12);
  t.anisotropy = 4;
  return t;
}
const floorMat = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.9 });
addBox(0, -0.5, 0, ARENA * 2, 1, ARENA * 2, 0xffffff, { material: floorMat, noEdges: true });

/* walls and ceiling, each a different bright color */
addBox(-ARENA - 0.5, CEIL / 2, 0, 1, CEIL, ARENA * 2 + 2, '#7a2cff', { glow: 0.45 });
addBox(ARENA + 0.5, CEIL / 2, 0, 1, CEIL, ARENA * 2 + 2, '#ff2d95', { glow: 0.45 });
addBox(0, CEIL / 2, -ARENA - 0.5, ARENA * 2 + 2, CEIL, 1, '#00b8ff', { glow: 0.45 });
addBox(0, CEIL / 2, ARENA + 0.5, ARENA * 2 + 2, CEIL, 1, '#ff7a00', { glow: 0.45 });
addBox(0, CEIL + 0.5, 0, ARENA * 2 + 2, 1, ARENA * 2 + 2, '#4a1fb8', { glow: 0.4 });

/* start pad, a refuge high above it, and a spiral staircase that joins them */
addBox(0, PAD_TOP / 2, 0, 5, PAD_TOP, 5, '#ffe600', { anchor: true, glow: 0.45 });
addBox(0, REFUGE_TOP - 0.25, 0, 5, 0.5, 5, '#00ff9d', { anchor: true, glow: 0.45 });
for (let i = 0; i < 10; i++) {
  const ang = i * 0.6, top = 1.0 + i * 0.62;
  addBox(Math.cos(ang) * 5.4, top - 0.25, Math.sin(ang) * 5.4, 3.2, 0.5, 3.2, NEON[i % NEON.length], { anchor: true, rainbow: true });
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(7);
const LIM = ARENA - 3;
const chain = [];   // platforms new platforms are placed next to, so every one can be reached from another

/* low steps around the start, so the floor is not a dead end */
for (let i = 0; i < 8; i++) {
  const ang = i / 8 * Math.PI * 2 + 0.3, d = 10 + rnd() * 3;
  const top = 0.6 + rnd() * 0.6, sx = 2.6 + rnd() * 1.4, sz = 2.6 + rnd() * 1.4;
  const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
  addBox(x, top / 2, z, sx, top, sz, NEON[(i + 3) % NEON.length], { anchor: true, rainbow: true });
  chain.push({ x, z, top });
}
/* pillars */
let guard = 0, pillarCount = 0;
while (pillarCount < 30 && guard++ < 400) {
  const x = (rnd() * 2 - 1) * LIM, z = (rnd() * 2 - 1) * LIM;
  if (Math.hypot(x, z) < 9) continue;
  if (chain.some(p => Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3)) continue;
  const sx = 1.4 + rnd() * 1.8, sz = 1.4 + rnd() * 1.8, h = 1.2 + rnd() * 5.3;
  addBox(x, h / 2, z, sx, h, sz, NEON[pillarCount % NEON.length], { anchor: true, rainbow: true });
  chain.push({ x, z, top: h });
  pillarCount++;
}
/* floating platforms, each placed within a jump of one that already exists */
const chainBase = chain.length;
for (let i = 0, made = 0; made < 28 && i < 200; i++) {
  const a = chain[(rnd() * chain.length) | 0];
  const ang = rnd() * Math.PI * 2, d = 3 + rnd() * 1.8;
  const x = clamp(a.x + Math.cos(ang) * d, -LIM, LIM), z = clamp(a.z + Math.sin(ang) * d, -LIM, LIM);
  if (Math.hypot(x, z) < 8.5) continue;
  let top = a.top + 0.5 + rnd() * 1.5;
  if (top > 9.5) top = Math.max(1.6, a.top - 0.8 - rnd() * 1.2);
  const sx = 2.4 + rnd() * 2.2, sz = 2.4 + rnd() * 2.2;
  addBox(x, top - 0.25, z, sx, 0.5, sz, NEON[(made + 5) % NEON.length], { anchor: true, rainbow: true });
  chain.push({ x, z, top });
  made++;
}

function insideSolid(x, y, z, pad) {
  for (const b of solids) {
    if (x > b.min.x - pad && x < b.max.x + pad && y > b.min.y - pad && y < b.max.y + pad && z > b.min.z - pad && z < b.max.z + pad) return true;
  }
  return false;
}

/* lava slab (not a solid; it only hurts). Its height changes. */
const lavaMat = new THREE.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0 });
const lava = new THREE.Mesh(new THREE.BoxGeometry(ARENA * 2, 1, ARENA * 2), lavaMat);
lava.visible = false;
arena.add(lava);
let lavaLevel = LAVA_BASE;
lava.scale.y = lavaLevel; lava.position.y = lavaLevel / 2 + 0.01;

/* ---------- bananas: each one floats just above a platform, within arm's reach ---------- */
const banGeo = new THREE.TorusGeometry(0.2, 0.07, 10, 18, Math.PI * 1.15);
const banEdges = new THREE.EdgesGeometry(banGeo, 40);
const banMat = new THREE.MeshStandardMaterial({ color: '#ffe600', emissive: '#ffb800', emissiveIntensity: 0.7, roughness: 0.5 });
const bananas = [];
function placeBanana(m, forced) {
  let an = forced;
  for (let k = 0; k < 20; k++) {
    if (!an) an = anchors[(Math.random() * anchors.length) | 0];
    const x = (an.min.x + an.max.x) / 2 + (Math.random() - 0.5) * Math.max(0.2, an.max.x - an.min.x - 0.5);
    const z = (an.min.z + an.max.z) / 2 + (Math.random() - 0.5) * Math.max(0.2, an.max.z - an.min.z - 0.5);
    const y = an.max.y + 0.8 + Math.random() * 0.9;
    if (!insideSolid(x, y, z, 0.35)) {
      m.position.set(x, y, z);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      return;
    }
    an = null;
  }
}
for (let i = 0; i < BANANAS; i++) {
  const m = new THREE.Mesh(banGeo, banMat);
  m.add(new THREE.LineSegments(banEdges, lineMat));
  arena.add(m); placeBanana(m); bananas.push(m);
}

/* ---------- coconuts (only fall during the coconut storm) ---------- */
const cocoGeo = new THREE.SphereGeometry(0.28, 14, 10);
const cocoMat = new THREE.MeshStandardMaterial({ color: '#b55a1c', emissive: '#7a2a00', emissiveIntensity: 0.6, roughness: 0.7 });
const cocos = [];
function resetCoco(c, spread) {
  c.m.position.set((Math.random() * 2 - 1) * (ARENA - 2), spread ? 3 + Math.random() * (CEIL - 4) : CEIL - 0.8, (Math.random() * 2 - 1) * (ARENA - 2));
  c.vy = -(5 + Math.random() * 6);
}
for (let i = 0; i < COCONUTS; i++) {
  const m = new THREE.Mesh(cocoGeo, cocoMat);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(cocoGeo, 50), lineMat));
  m.visible = false; arena.add(m);
  const c = { m, vy: -6 }; resetCoco(c, true); cocos.push(c);
}

/* ---------- chaos arena extras: aurora sky, floating confetti, spinning neon rings ---------- */
const chaosSky = createSky({ aurora: 1.3, stars: 1, moon: false, top: '#10062e', bottom: '#4a1d9a', auroraA: '#ff2d95', auroraB: '#00e5ff' });
arena.add(chaosSky.mesh);
const NC = 900, cpos = new Float32Array(NC * 3), ccol = new Float32Array(NC * 3), cph = new Float32Array(NC);
{ const c = new THREE.Color(); for (let i = 0; i < NC; i++) { cpos[i * 3] = (Math.random() * 2 - 1) * ARENA; cpos[i * 3 + 1] = Math.random() * CEIL; cpos[i * 3 + 2] = (Math.random() * 2 - 1) * ARENA; cph[i] = Math.random() * 6; c.setHSL(Math.random(), 1, 0.6); ccol.set([c.r, c.g, c.b], i * 3); } }
const confGeo = new THREE.BufferGeometry(); confGeo.setAttribute('position', new THREE.BufferAttribute(cpos, 3)); confGeo.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
confetti.frustumCulled = false; arena.add(confetti);
const rings = [0, 1, 2].map(i => {
  const r = new THREE.Mesh(new THREE.TorusGeometry(60 + i * 18, 0.7, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(i / 3, 1, 0.6), fog: false }));
  r.position.set(0, 10 + i * 6, 0); r.rotation.x = Math.PI / 2 + (i - 1) * 0.5; arena.add(r); return r;
});

/* ---------- hands ---------- */
const gripDown = [0, 0];   // bit 1: trigger or pinch, bit 2: grip. Either one picks up snow in the snow yard.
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
    has: false, tracked: false, touching: false, src: null, swPrev: new THREE.Vector3(), swHas: false
  };
  const connect = e => { h.src = e.data; h.has = false; };
  const disconnect = () => { h.src = null; h.has = false; };
  grip.addEventListener('connected', connect);
  ctrl.addEventListener('connected', connect);
  hand.addEventListener('connected', connect);
  grip.addEventListener('disconnected', disconnect);
  ctrl.addEventListener('disconnected', disconnect);
  hand.addEventListener('disconnected', disconnect);
  ctrl.addEventListener('selectstart', () => { gripDown[i] |= 1; onSelectHand(i); });
  ctrl.addEventListener('squeezestart', () => { gripDown[i] |= 2; onSqueezeHand(i); });
  ctrl.addEventListener('selectend', () => { gripDown[i] &= ~1; });
  ctrl.addEventListener('squeezeend', () => { gripDown[i] &= ~2; });
  return h;
});

/* Visible tracked-hand model: every finger segment follows the Quest's real joint transforms. */
const fingerChains = [
  ['thumb-metacarpal','thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip'],
  ['index-finger-metacarpal','index-finger-phalanx-proximal','index-finger-phalanx-intermediate','index-finger-phalanx-distal','index-finger-tip'],
  ['middle-finger-metacarpal','middle-finger-phalanx-proximal','middle-finger-phalanx-intermediate','middle-finger-phalanx-distal','middle-finger-tip'],
  ['ring-finger-metacarpal','ring-finger-phalanx-proximal','ring-finger-phalanx-intermediate','ring-finger-phalanx-distal','ring-finger-tip'],
  ['pinky-finger-metacarpal','pinky-finger-phalanx-proximal','pinky-finger-phalanx-intermediate','pinky-finger-phalanx-distal','pinky-finger-tip']
];
const handSkin = new THREE.MeshStandardMaterial({color:'#bd896b',roughness:0.78});
const handJointGeo = new THREE.SphereGeometry(0.017,10,8);
const handPalmGeo = new THREE.SphereGeometry(1,16,12);
const handBoneGeo = new THREE.CylinderGeometry(0.014,0.016,1,8);
const _handJointWorld = new THREE.Vector3(), _handA = new THREE.Vector3(), _handB = new THREE.Vector3();
const _handDir = new THREE.Vector3(), _handMid = new THREE.Vector3();
function createTrackedHandModel(h) {
  const root = new THREE.Group(); rig.add(root);
  const palm = new THREE.Mesh(handPalmGeo,handSkin); palm.scale.set(0.057,0.035,0.075); root.add(palm);
  const chains = fingerChains.map(names => {
    const bones=[];
    for(let i=1;i<names.length;i++){const bone=new THREE.Mesh(handBoneGeo,handSkin);root.add(bone);bones.push(bone);}
    const joints=names.map(()=>{const dot=new THREE.Mesh(handJointGeo,handSkin);root.add(dot);return dot;});
    return {names,bones,joints};
  });
  h.handModel={root,palm,chains}; h.touchWorld=new THREE.Vector3();
}
for(const h of hands) createTrackedHandModel(h);
function updateTrackedHandModel(h) {
  const visual=h.handModel;
  if(!h.src?.hand || !h.hand.visible){visual.root.visible=false;h.touchWorld.copy(h.world);return;}
  h.hand.updateWorldMatrix(true,true);
  const localJoint=name=>{
    const j=h.hand.joints[name];
    if(!j || !j.visible)return null;
    j.getWorldPosition(_handJointWorld);
    rig.worldToLocal(_handJointWorld);
    return _handJointWorld.clone();
  };
  const wrist=localJoint('wrist'), mid=localJoint('middle-finger-metacarpal');
  if(!wrist){visual.root.visible=false;h.touchWorld.copy(h.world);return;}
  visual.root.visible=true;
  if(mid){
    visual.palm.position.copy(wrist).lerp(mid,0.48);
    _handDir.copy(mid).sub(wrist);
    if(_handDir.lengthSq()>1e-6) visual.palm.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),_handDir.normalize());
  }
  for(const chain of visual.chains){
    const points=chain.names.map(localJoint);
    for(let i=0;i<chain.bones.length;i++){
      const bone=chain.bones[i],a=points[i],b=points[i+1];
      bone.visible=!!(a&&b);
      if(!a||!b)continue;
      _handDir.copy(b).sub(a);const len=_handDir.length();
      if(len<1e-5){bone.visible=false;continue;}
      bone.position.copy(a).add(b).multiplyScalar(0.5);
      bone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),_handDir.multiplyScalar(1/len));
      bone.scale.set(1,len,1);
    }
    chain.joints.forEach((dot,i)=>{dot.visible=!!points[i];if(points[i])dot.position.copy(points[i]);});
  }
  const tip=localJoint('index-finger-tip');
  if(tip)toWorld(tip,h.touchWorld);else h.touchWorld.copy(h.world);
}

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
  coco: () => beep(110, 0.18, 'square', 0.08, -60),
  roll: () => beep(200, 0.12, 'sawtooth', 0.05, 150),
  over: () => { beep(330, 0.2, 'sawtooth', 0.07, -120); setTimeout(() => beep(220, 0.35, 'sawtooth', 0.07, -110), 180); }
};

/* ---------- chaos rules ---------- */
function mk(o) { return Object.assign({ g: BASE_G, launch: 1, scale: 1, bg: '#35e0a1', accent: '#ffe600' }, o); }
const NONE = mk({ name: 'Warm-up', desc: 'Reach down and push off the ground' });
const RULES = [
  mk({ name: 'Low gravity', desc: 'You are basically floating', bg: '#00b7ff', accent: '#ffe600', g: -2.2 }),
  mk({ name: 'Heavy gravity', desc: 'Every launch is a short one', bg: '#8a3dff', accent: '#ffb36b', g: -26 }),
  mk({ name: 'Gravity flip', desc: 'Up is down. Find the ceiling', bg: '#ff2d8a', accent: '#fff04a', g: 6 }),
  mk({ name: 'Gravity roulette', desc: 'Gravity points somewhere new every 2 seconds', bg: '#ff5e00', accent: '#ffffff', spin: true }),
  mk({ name: 'Super launch', desc: 'Every push goes twice as far', bg: '#ffa11a', accent: '#231815', launch: 2 }),
  mk({ name: 'Hurricane', desc: 'Something is shoving you sideways', bg: '#00e0d0', accent: '#231815', wind: true }),
  mk({ name: 'Floor is lava', desc: 'Get up high before it lights up', bg: '#d11f1f', accent: '#ffb36b', lava: true }),
  mk({ name: 'Rising lava', desc: 'The lava climbs. Go up, fast', bg: '#b3002d', accent: '#ffe600', lava: true, rise: true }),
  mk({ name: 'Giant mode', desc: 'You are huge. Everything is small', bg: '#6bff2f', accent: '#c6ff4a', scale: 2.2 }),
  mk({ name: 'Tiny mode', desc: 'You are tiny. The room is huge', bg: '#ffd000', accent: '#231815', scale: 0.5 }),
  mk({ name: 'Lights out', desc: 'You can only see what is close', bg: '#0b1030', accent: '#7ee8ff', dark: true }),
  mk({ name: 'Bouncy world', desc: 'You bounce off everything', bg: '#ff4de0', accent: '#fff04a', bouncy: true }),
  mk({ name: 'Coconut storm', desc: 'Coconuts knock you around', bg: '#2d6bff', accent: '#ffb36b', coco: true }),
  mk({ name: 'Banana frenzy', desc: 'Bananas are worth triple', bg: '#ffe600', accent: '#231815', frenzy: true })
];
const FLAGS = ['wind', 'lava', 'rise', 'dark', 'bouncy', 'coco', 'frenzy', 'spin'];

function compatible(a, b) {
  if (a.scale !== 1 && b.scale !== 1) return false;
  if ((a.g !== BASE_G || a.spin) && (b.g !== BASE_G || b.spin)) return false;
  if (a.lava && b.lava) return false;
  if (a.dark && b.dark) return false;
  if (a.launch !== 1 && b.launch !== 1) return false;
  return true;
}
function combine(a, b) {
  const r = mk({
    name: a.name + ' + ' + b.name, desc: 'Two rules at once. Good luck',
    bg: a.bg, accent: a.accent,
    g: a.g !== BASE_G ? a.g : b.g,
    launch: a.launch * b.launch, scale: a.scale * b.scale
  });
  for (const f of FLAGS) r[f] = !!(a[f] || b[f]);
  return r;
}

let rule = NONE, ruleT = 0, ruleDur = 6;
const wind = new THREE.Vector3(), grav = new THREE.Vector3(0, BASE_G, 0);
let spinT = 0;
let gameState = 'preview';  // preview | play | over   (only used by the chaos arena)
let mode = 'lobby';         // lobby | roulette | chaos | snow | sled
let hudLeft = 'Lobby', hudRight = '';
let deathA = 0, deathTarget = 0;
let time = 0, playT = 0, score = 0, lives = 3, best = 0, invuln = 0, bestShown = false, stun = 0, turnVel = 0;
try { best = parseInt(localStorage.getItem('gorillaChaosVRBest') || '0', 10) || 0; } catch (e) { /* storage is optional */ }

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [0, -1, 0]];
function rollGravity() {
  const d = DIRS[(Math.random() * DIRS.length) | 0];
  grav.set(d[0], d[1], d[2]).multiplyScalar(9.5);
  spinT = 2;
  if (gameState === 'play') { sfx.roll(); hands.forEach(h => pulse(h, 0.3, 50)); }
}

function setRule(r) {
  rule = r; ruleT = 0;
  let d = r === NONE ? 6 : Math.max(5.5, 8 - 2.5 * Math.min(1, playT / 90));
  if (r.rise) d = Math.max(d, LAVA_WARN + 9); else if (r.lava) d = Math.max(d, LAVA_WARN + 6);
  ruleDur = d;
  if (r.lava) lavaLevel = LAVA_BASE;
  grav.set(0, r.g, 0);
  if (r.spin) rollGravity();
  if (r.wind) {
    const a = Math.random() * Math.PI * 2;
    wind.set(Math.cos(a) * 6, 0, Math.sin(a) * 6);
  } else wind.set(0, 0, 0);
  if (r.coco) cocos.forEach(c => resetCoco(c, true));
  if (r === NONE) showBanner(gameState === 'preview' ? 'Gorilla Chaos' : 'Get ready', NONE.desc, NONE.accent, 3);
  else showBanner(r.lava ? r.name + ' soon' : r.name, r.desc, r.accent, 2.6);
  if (gameState === 'play') sfx.rule();
}
function pickRule() {
  let r;
  do { r = RULES[(Math.random() * RULES.length) | 0]; } while (rule.name.includes(r.name));
  const p = playT < 8 ? 0 : clamp(0.2 + playT / 80, 0.2, 0.75);
  if (Math.random() < p) {
    for (let k = 0; k < 14; k++) {
      const b = RULES[(Math.random() * RULES.length) | 0];
      if (b !== r && compatible(r, b)) { r = combine(r, b); break; }
    }
  }
  setRule(r);
}
const lavaWarn = () => rule.lava && ruleT < LAVA_WARN;
const lavaLive = () => rule.lava && ruleT >= LAVA_WARN;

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
  x.fillStyle = accent; x.font = '900 ' + (title.length > 18 ? 70 : 104) + 'px "Arial Black",Impact,system-ui,sans-serif';
  x.fillText(title.toUpperCase(), 600, 110, 1120);
  x.fillStyle = '#fff3d1'; x.font = '500 46px system-ui,sans-serif';
  x.fillText(desc, 600, 220, 1120);
  banner.tex.needsUpdate = true;
  bannerT = secs;
}
function drawHud() {
  if (mode !== 'chaos') {                 // lobby and roulette show a simple strip
    const key = 'i|' + mode + '|' + hudLeft + '|' + hudRight;
    if (key === hud.key) return;
    hud.key = key;
    const x = hud.x;
    x.clearRect(0, 0, 560, 140);
    rrect(x, 4, 4, 552, 132, 22, 'rgba(35,24,21,.82)');
    x.textBaseline = 'middle';
    x.textAlign = 'left'; x.fillStyle = '#ffd23f'; x.font = '700 40px system-ui,sans-serif';
    x.fillText(hudLeft, 26, 70, 300);
    x.textAlign = 'right'; x.fillStyle = '#fff3d1'; x.font = '600 34px system-ui,sans-serif';
    x.fillText(hudRight, 534, 70, 230);
    hud.tex.needsUpdate = true;
    return;
  }
  const secs = Math.max(0, Math.ceil(ruleDur - ruleT));
  const key = [rule.name, secs, Math.floor(score), lives, gameState].join('|');
  if (key === hud.key) return;
  hud.key = key;
  const x = hud.x;
  const ac = rule.accent === '#231815' ? '#fff3d1' : rule.accent;
  x.clearRect(0, 0, 560, 140);
  rrect(x, 4, 4, 552, 132, 22, 'rgba(35,24,21,.82)');
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  x.fillStyle = ac;
  x.font = '700 34px system-ui,sans-serif';
  x.fillText(rule.name, 24, 40, 330);
  x.fillStyle = 'rgba(255,243,209,.2)'; x.fillRect(24, 72, 300, 10);
  x.fillStyle = ac;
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
function respawn(high) {
  rig.position.copy(mode === 'chaos' ? (high ? SPAWN_HI : SPAWN) : mode === 'snow' ? snow.spawn : mode === 'sled' ? sled.spawn : lobby.spawn);
  vel.set(0, 0, 0); launchVel.set(0, 0, 0); wasTouching = false; stun = 0;
}
function startGame() {
  score = 0; lives = 3; playT = 0; invuln = 0; bestShown = false;
  gameState = 'play';
  rig.quaternion.identity(); turnVel = 0;
  bananas.forEach((m, i) => placeBanana(m, i < 10 ? anchors[i] : undefined));
  respawn(false);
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
  rule = NONE; ruleT = 0; wind.set(0, 0, 0); grav.set(0, BASE_G, 0);
  showBanner('Game over', 'Score ' + Math.floor(score) + (bestShown ? ' (new best!)' : '  Best ' + best) + '. Trigger: play again. Grip: back to the lodge', '#ff3d7f', 1e9);
}
function hurt() {
  if (invuln > 0 || gameState !== 'play') return;
  lives--; invuln = 2;
  sfx.hurt();
  hands.forEach(h => pulse(h, 1, 300));
  respawn(rule.rise || lavaLevel > PAD_TOP + 0.5);   // when the lava is climbing, you land on the refuge above it
  if (lives <= 0) endGame(); else showBanner('Burned', lives + (lives === 1 ? ' life left' : ' lives left'), '#ff3d7f', 1.6);
}
function onSelectHand(i) {
  if (mode === 'roulette') roulette.onSelect(i);
  else if (mode === 'chaos' && gameState === 'over') startGame();
  else if (mode === 'sled' && sled.finished) { sled.start(); rig.position.copy(sled.position); rig.rotation.set(0, 0, 0); }
}
function onSqueezeHand(i) {
  if (mode === 'roulette') roulette.onSqueeze(i);
  else if (mode === 'chaos' && gameState === 'over') enterLobby();
  else if (mode === 'sled' && sled.finished) enterLobby();
}

/* ---------- modes: the Christmas lodge, roulette at its table, and the chaos arena ---------- */
function enterLobby(quiet, announceMode = true) {
  if (announceMode) multiplayer.setMode('lobby');
  if (roulette.active) roulette.stop();
  mode = 'lobby'; gameState = 'preview';
  if (snow.active) snow.stop();
  if (sled.active) sled.stop();
  arena.visible = false; lobby.group.visible = true; snow.group.visible = false; sled.group.visible = false; solids = lobby.solids;
  rule = NONE; ruleT = 0; ruleDur = 6; grav.set(0, BASE_G, 0); wind.set(0, 0, 0);
  lava.visible = false; lavaMat.opacity = 0; lavaLevel = LAVA_BASE;
  rig.scale.setScalar(1); rig.quaternion.identity(); turnVel = 0; invuln = 0;
  respawn(false);
  deathTarget = 0; hudLeft = 'Lobby'; hudRight = ''; hud.key = '';
  lobby.setRouletteActive(false);
  syncMusic();
  if (!quiet) showBanner('Christmas lodge', 'Touch the portal for chaos, or the menu panel for roulette', '#ff3d3d', 5);
}
function startChaos(announceMode = true) {
  if (announceMode && multiplayerPreference === 'multiplayer' && !multiplayer.room) { showBanner('Join a room first', 'Use the lodge computer to create or join a room', '#ff3d7f', 3); return; }
  if (announceMode && multiplayer.room && multiplayer.self?.id !== multiplayer.hostId) { showBanner('Host chooses the mode', 'Wait for the room host to start the game', '#ffd23f', 3); return; }
  if (announceMode) multiplayer.setMode('chaos');
  if (roulette.active) roulette.stop();
  mode = 'chaos';
  if (snow.active) snow.stop();
  if (sled.active) sled.stop();
  arena.visible = true; lobby.group.visible = false; snow.group.visible = false; sled.group.visible = false; solids = arenaSolids;
  deathTarget = 0;
  syncMusic();
  startGame();
}
function startSnow(announceMode = true) {
  if (announceMode && multiplayerPreference === 'multiplayer' && !multiplayer.room) { showBanner('Join a room first', 'Use the lodge computer to create or join a room', '#ff3d7f', 3); return; }
  if (announceMode && multiplayer.room && multiplayer.self?.id !== multiplayer.hostId) { showBanner('Host chooses the mode', 'Wait for the room host to start the game', '#ffd23f', 3); return; }
  if (announceMode) multiplayer.setMode('snow');
  if (roulette.active) roulette.stop();
  mode = 'snow'; gameState = 'preview';
  if (sled.active) sled.stop();
  arena.visible = false; lobby.group.visible = false; snow.group.visible = true; sled.group.visible = false; solids = snow.solids;
  rig.scale.setScalar(1); rig.quaternion.identity(); turnVel = 0;
  vel.set(0, 0, 0); launchVel.set(0, 0, 0); wasTouching = false; stun = 0; invuln = 0;
  rig.position.copy(snow.spawn);
  grav.set(0, BASE_G, 0);
  deathTarget = 0; hud.key = '';
  snow.setBotCount(multiplayerPreference === 'multiplayer' ? 0 : lobby.bots);
  snow.start();
  syncMusic();
}
function startSled(announceMode = true) {
  if (announceMode && multiplayerPreference === 'multiplayer' && !multiplayer.room) { showBanner('Join a room first', 'Use the lodge computer to create or join a room', '#ff3d7f', 3); return; }
  if (announceMode && multiplayer.room && multiplayer.self?.id !== multiplayer.hostId) { showBanner('Host chooses the mode', 'Wait for the room host to start the game', '#ffd23f', 3); return; }
  if (announceMode) multiplayer.setMode('sled');
  if (roulette.active) roulette.stop();
  if (snow.active) snow.stop();
  mode = 'sled'; gameState = 'preview';
  arena.visible = false; lobby.group.visible = false; snow.group.visible = false; sled.group.visible = true; solids = [];
  rig.scale.setScalar(1); rig.quaternion.identity(); turnVel = 0;
  vel.set(0, 0, 0); launchVel.set(0, 0, 0); wasTouching = false; stun = 0; invuln = 0;
  sled.start(); rig.position.copy(sled.position);
  grav.set(0, BASE_G, 0);
  deathTarget = 0; hud.key = '';
  syncMusic();
}
function startRoulette() {
  mode = 'roulette'; gameState = 'preview';
  gore.enabled = lobby.gore;
  rig.scale.setScalar(1); rig.quaternion.identity(); turnVel = 0;
  roulette.start(lobby.bots);
  syncMusic();
  rig.position.set(0, 0.02, lobby.seatR + 0.15);     // behind your chair, looking at the table
  vel.set(0, 0, 0); launchVel.set(0, 0, 0); wasTouching = false; stun = 0;
  hud.key = '';
}
renderer.xr.addEventListener('sessionstart', () => {
  const card = document.getElementById('card');
  if (card) card.style.display = 'none';
  enterLobby(false);
});
renderer.xr.addEventListener('sessionend', () => {
  const card = document.getElementById('card');
  if (card) card.style.display = '';
  enterLobby(true);
  rig.position.set(0, 0, 0);
  setRule(NONE);
});

/* ---------- physics ---------- */
const vel = new THREE.Vector3(), launchVel = new THREE.Vector3();
let wasTouching = false;
const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _push = new THREE.Vector3(), _push2 = new THREE.Vector3(), _hp = new THREE.Vector3(), _rv = new THREE.Vector3();
const _dl = new THREE.Vector3(), _n = new THREE.Vector3(), _cn = new THREE.Vector3();
const _head = new THREE.Vector3(), _chest = new THREE.Vector3(), _th = new THREE.Vector3(), _tw = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0), _tq = new THREE.Quaternion();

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
      let bestD = Infinity, ax = 0, sign = 1;
      for (const o of opts) if (o[0] < bestD) { bestD = o[0]; ax = o[1]; sign = o[2]; }
      _d.set(0, 0, 0); _d.setComponent(ax, sign * (bestD + r));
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
    if (d2 >= bestD2) continue;
    if (d2 > 1e-10) outN.set(dx, dy, dz).normalize();
    else {
      // centre is inside the box: leave through the nearest face
      const opts = [[c.x - b.min.x, -1, 0, 0], [b.max.x - c.x, 1, 0, 0], [c.y - b.min.y, 0, -1, 0], [b.max.y - c.y, 0, 1, 0], [c.z - b.min.z, 0, 0, -1], [b.max.z - c.z, 0, 0, 1]];
      let m = Infinity, o = opts[0];
      for (const q of opts) if (q[0] < m) { m = q[0]; o = q; }
      outN.set(o[1], o[2], o[3]);
    }
    bestD2 = d2; found = true;
  }
  return found;
}

function setHandTouch(h, i, touching) {
  if (touching && !h.touching) { sfx.grab(); pulse(h, 0.35, 40); }
  h.touching = touching;
  handMat[i].color.set(touching ? '#ffe600' : '#5a4136');
}

/* Thumbstick turning: reads whichever stick is pushed further. */
function readTurn() {
  let v = 0;
  for (const h of hands) {
    const gp = h.src && h.src.gamepad;
    if (!gp || !gp.axes) continue;
    const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
    if (Math.abs(ax) > Math.abs(v)) v = ax;
  }
  const a = Math.abs(v);
  if (a < 0.15) return 0;
  const k = (a - 0.15) / 0.85;
  return Math.sign(v) * Math.pow(k, 1.4);   // small pushes turn slowly, a full push turns fast
}
/* Turns the whole rig around your head, so you never slide sideways while turning. */
function turnRig(angle) {
  toWorld(camera.position, _th);
  _tq.setFromAxisAngle(Y_AXIS, angle);
  rig.position.sub(_th).applyQuaternion(_tq).add(_th);
  rig.quaternion.premultiply(_tq);
}

/* Bounce, or just stop, when moving into a surface whose outward direction is nrm. */
function absorb(nrm) {
  const vn = vel.dot(nrm);
  if (vn < 0) vel.addScaledVector(nrm, -vn * (rule.bouncy && vn < -0.8 ? 1.85 : 1));
  const ln = launchVel.dot(nrm);
  if (ln < 0) launchVel.addScaledVector(nrm, -ln);
  if (rule.bouncy) vel.clampLength(0, MAX_SPEED * 2);
}

let swingSpeed = 0;
const _swp = new THREE.Vector3();
const _tp = [], _hd3 = new THREE.Vector3(), _rt3 = new THREE.Vector3();
const _computerTouchPoints = [];
function readSledControls() {
  let rawX = 0, rawY = 0, turbo = false;
  for (const h of hands) {
    const gp = h.src && h.src.gamepad;
    if (!gp) continue;
    const axes = gp.axes || [];
    // The WebXR xr-standard layout reserves axes 2/3 for the thumbstick;
    // axes 0/1 are the touchpad, so don't accidentally steer with that.
    const standardXR = gp.mapping === 'xr-standard';
    const xOptions = standardXR ? [axes[2]] : (axes.length >= 4 ? [axes[2], axes[0]] : [axes[0]]);
    const yOptions = standardXR ? [axes[3]] : (axes.length >= 4 ? [axes[3], axes[1]] : [axes[1]]);
    for (const value of xOptions) {
      const n = Number.isFinite(value) ? value : 0;
      if (Math.abs(n) > Math.abs(rawX)) rawX = n;
    }
    for (const value of yOptions) {
      const n = Number.isFinite(value) ? value : 0;
      if (Math.abs(n) > Math.abs(rawY)) rawY = n;
    }
    // Trigger or grip held down gives the sled a turbo burst.
    if (gp.buttons?.[0]?.pressed || gp.buttons?.[1]?.pressed) turbo = true;
  }
  const shape = value => {
    const a = Math.abs(value);
    if (a < 0.14) return 0;
    return Math.sign(value) * Math.pow((a - 0.14) / 0.86, 1.12);
  };
  return { steer: shape(rawX), throttle: shape(-rawY), turbo };
}
function stepSled(dt) {
  // Keep the controller/hand visuals alive, but steering comes from the thumbsticks.
  hands.forEach((h, i) => {
    h.tracked = handLocal(h, h.local);
    if (h.tracked) {
      h.ball.visible = !h.src?.hand;
      h.ball.position.copy(h.local);
      toWorld(h.local, h.world);
    } else {
      h.ball.visible = false;
    }
    updateTrackedHandModel(h);
    h.has = false; h.touching = false;
    setHandTouch(h, i, false);
  });
  const controls = readSledControls();
  const position = sled.update(dt, time, controls.steer, controls.throttle, controls.turbo);
  rig.position.copy(position);
  // A small bank makes turns feel connected to the sled without swinging the view too far.
  rig.rotation.z = THREE.MathUtils.damp(rig.rotation.z, -controls.steer * 0.065, 7, dt);
}
function stepVR(dt) {
  const s = rig.scale.x;
  stun = Math.max(0, stun - dt);

  if (mode === 'sled') { stepSled(dt); return; }
  if (mode === 'roulette') {
    hands.forEach(h => {
      h.tracked = handLocal(h, h.local);
      h.ball.visible = h.tracked && !h.src?.hand;
      if (h.tracked) {
        h.ball.position.copy(h.local);
        toWorld(h.local, h.world);
      }
      updateTrackedHandModel(h);
      h.has = false;
      h.touching = false;
    });
    return;
  }

  /* smooth turning */
  const want = -readTurn() * TURN_SPEED;
  turnVel += (want - turnVel) * (1 - Math.exp(-9 * dt));
  if (Math.abs(turnVel) > 1e-4) turnRig(turnVel * dt);

  /* A hand that touches a surface sticks to it: the body moves the opposite way the hand moves. */
  let touchN = 0;
  _hp.set(0, 0, 0); _rv.set(0, 0, 0);
  hands.forEach((h, i) => {
    h.tracked = handLocal(h, h.local);
    if (!h.tracked) {
      h.has = false; h.ball.visible = false;
      updateTrackedHandModel(h);
      setHandTouch(h, i, false);
      return;
    }
    h.ball.visible = !h.src?.hand;
    h.ball.position.copy(h.local);
    if (!h.has) { h.prev.copy(h.local); h.has = true; }
    _dl.copy(h.local).sub(h.prev).multiplyScalar(s).applyQuaternion(rig.quaternion);   // how far the hand moved, in the world
    h.prev.copy(h.local);
    toWorld(h.local, h.world);
    updateTrackedHandModel(h);
    const near = contactNormal(h.world, (HAND_R + SKIN) * s, _cn);
    const touching = near && stun <= 0 && _dl.dot(_cn) < 0.003 * s;   // moving away from the surface means you let go
    if (touching) {
      _hp.sub(_dl);
      _rv.addScaledVector(_dl, -1 / dt);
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
      vel.copy(launchVel).clampLength(0, MAX_SPEED * Math.max(1, rule.launch * 0.8) * Math.max(1, s * 0.8));
      launchVel.set(0, 0, 0);
      wasTouching = false;
    }
    vel.addScaledVector(grav, dt);
    vel.addScaledVector(wind, dt);
    rig.position.addScaledVector(vel, dt);
  }

  /* hands never end up inside a surface */
  let pn = 0;
  _push2.set(0, 0, 0);
  for (const h of hands) {
    if (!h.tracked) continue;
    toWorld(h.local, h.world);
    if (resolveSphere(h.world, HAND_R * s, _push)) { _push2.add(_push); pn++; }
  }
  if (pn > 0) {
    _push2.multiplyScalar(1 / pn);
    rig.position.add(_push2);
    const L = _push2.length();
    if (L > 1e-6) { _n.copy(_push2).divideScalar(L); absorb(_n); }
  }

  /* body: a head sphere and a chest sphere under it */
  toWorld(camera.position, _head);
  if (resolveSphere(_head, HEAD_R * s, _push)) bodyHit();
  toWorld(camera.position, _head);
  _chest.copy(_head); _chest.y -= CHEST_DROP * s;
  if (resolveSphere(_chest, CHEST_R * s, _push)) bodyHit();

  if (!Number.isFinite(rig.position.x + rig.position.y + rig.position.z) || rig.position.y < -10 || rig.position.y > CEIL + 20 || Math.abs(rig.position.x) > (mode === 'chaos' ? ARENA : mode === 'snow' ? SNOW.half : L.half) + 3 || Math.abs(rig.position.z) > (mode === 'chaos' ? ARENA : mode === 'snow' ? SNOW.half : L.half) + 3) respawn(false);

  for (const h of hands) if (h.tracked) toWorld(h.local, h.world);
  if (mode === 'lobby') {
    _tp.length = 0; _computerTouchPoints.length = 0;
    for (const h of hands) if (h.tracked) {
      _tp.push(h.world);
      _computerTouchPoints.push(h.touchWorld || h.world);
    }
    toWorld(camera.position, _head); _tp.push(_head);
    lobby.touch(_tp, dt, _computerTouchPoints);
  }
  if (gameState === 'play') {
    /* lava: any hand, the head or the chest low enough */
    if (lavaLive()) {
      toWorld(camera.position, _head);
      const chestBottom = _head.y - CHEST_DROP * s - CHEST_R * s;
      let handLow = Infinity;
      for (const h of hands) if (h.tracked) handLow = Math.min(handLow, h.world.y - HAND_R * s);
      if (chestBottom < lavaLevel || handLow < lavaLevel) hurt();
    }
    /* bananas */
    toWorld(camera.position, _head);
    for (const m of bananas) {
      const r = 0.65 * s;
      let got = m.position.distanceTo(_head) < r + 0.2;
      for (const h of hands) if (!got && h.tracked && m.position.distanceTo(h.world) < r) got = true;
      if (got) {
        score += rule.frenzy ? 30 : 10; sfx.banana(); hands.forEach(h => pulse(h, 0.5, 60));
        placeBanana(m);
      }
    }
  }
}
function bodyHit() {
  rig.position.add(_push);
  _n.copy(_push).normalize();
  absorb(_n);
}

/* Coconuts fall, and knock you around when they hit. */
function updateCocos(dt, presenting) {
  const on = presenting && gameState === 'play' && rule.coco;
  const s = rig.scale.x;
  if (on) {
    toWorld(camera.position, _head);
    _chest.copy(_head); _chest.y -= CHEST_DROP * s;
  }
  for (const c of cocos) {
    if (!on) { c.m.visible = false; continue; }
    c.m.visible = true;
    const p = c.m.position;
    p.y += c.vy * dt; c.m.rotation.x += dt * 3; c.m.rotation.z += dt * 2;
    if (p.y < 0.3 || insideSolid(p.x, p.y, p.z, 0.25)) { resetCoco(c, false); continue; }
    let hit = null, hr = 0.3 * 1.0;
    const pts = [[_head, HEAD_R * s], [_chest, CHEST_R * s]];
    for (const h of hands) if (h.tracked) pts.push([h.world, HAND_R * s]);
    for (const [pt, r] of pts) if (p.distanceTo(pt) < hr + r) { hit = pt; break; }
    if (hit) {
      _n.copy(hit).sub(p); _n.y = 0;                    // always knocked sideways and up, never into the floor
      if (_n.lengthSq() < 0.04) { const a = Math.random() * Math.PI * 2; _n.set(Math.cos(a), 0, Math.sin(a)); }
      _n.normalize();
      vel.copy(_n).multiplyScalar(9);
      vel.y = 4.5;
      launchVel.set(0, 0, 0); wasTouching = false; stun = 0.35;
      sfx.coco(); hands.forEach(h => pulse(h, 0.8, 120));
      resetCoco(c, false);
    }
  }
}

/* ---------- per frame ---------- */
const white = new THREE.Color('#ffffff');
const bgTarget = new THREE.Color();
const _lc = new THREE.Color('#ffb02e');
const _sk = new THREE.Vector3();
const lodgeBg = new THREE.Color('#0a1226'), dayBg = new THREE.Color('#162a55');
function tickBanner(dt) {
  if (bannerT > 0) {
    bannerT -= dt;
    banner.mesh.visible = true;
    banner.mat.opacity = clamp(bannerT / 0.5, 0, 1);
  } else banner.mesh.visible = false;
}
function visuals(dt) {
  const k = 1 - Math.exp(-3 * dt);
  if (mode !== 'chaos') {
    const out = mode === 'snow' || mode === 'sled';
    bgCur.lerp(out ? dayBg : lodgeBg, k);
    scene.fog.color.copy(bgCur);
    scene.fog.near += ((out ? 14 : 8) - scene.fog.near) * k; scene.fog.far += ((out ? 70 : 45) - scene.fog.far) * k;
    hemi.intensity += ((out ? 1.0 : mode === 'roulette' ? 0.3 : 0.7) - hemi.intensity) * k; sun.intensity += ((out ? 0.55 : 0) - sun.intensity) * k;
    tickBanner(dt);
    return;
  }
  bgTarget.set(rule.bg);
  bgCur.lerp(bgTarget, k);
  toWorld(camera.position, _sk);
  chaosSky.update(time, _sk);
  chaosSky.mat.uniforms.uBot.value.copy(bgCur).multiplyScalar(0.7);
  chaosSky.mat.uniforms.uTop.value.copy(bgCur).multiplyScalar(0.12);
  chaosSky.mat.uniforms.uAurora.value = rule.dark ? 0.4 : 1.3;
  { const a = confGeo.attributes.position.array;
    for (let i = 0; i < NC; i++) { a[i * 3 + 1] += Math.sin(time * 0.8 + cph[i]) * dt * 0.8 + dt * 0.35; a[i * 3] += Math.cos(time * 0.5 + cph[i]) * dt * 0.6; if (a[i * 3 + 1] > CEIL) a[i * 3 + 1] = 0; }
    confGeo.attributes.position.needsUpdate = true; }
  rings.forEach((r, i) => { r.rotation.z += dt * (0.15 + i * 0.1) * (i % 2 ? -1 : 1); r.material.color.setHSL((time * 0.05 + i / 3) % 1, 1, 0.6); });
  scene.fog.color.copy(bgCur);
  scene.fog.near += ((rule.dark ? 0.5 : 28) - scene.fog.near) * k;
  scene.fog.far += ((rule.dark ? 9 : 90) - scene.fog.far) * k;
  floorMat.color.copy(bgCur).lerp(white, 0.2);
  hemi.intensity += ((rule.dark ? 0.35 : 1.3) - hemi.intensity) * k;
  sun.intensity += ((rule.dark ? 0.2 : 1.5) - sun.intensity) * k;

  /* platforms cycle through every color */
  const hueBase = time * 0.06;
  for (const p of rainbow) {
    p.mat.color.setHSL((p.h + hueBase) % 1, 0.95, rule.dark ? 0.62 : 0.55);
    p.mat.emissive.copy(p.mat.color);
  }

  if (rule.lava) {
    lava.visible = true;
    lava.scale.y = lavaLevel; lava.position.y = lavaLevel / 2 + 0.01;
    if (lavaWarn()) {
      lavaMat.opacity = 0.25 + 0.15 * Math.sin(time * 12);
      lavaMat.color.set('#ff8a4a');
    } else {
      lavaMat.opacity += (0.92 - lavaMat.opacity) * k * 3;
      lavaMat.color.set('#ff5a1f').lerp(_lc, 0.5 + 0.5 * Math.sin(time * 6));
    }
  } else if (lava.visible) {
    lavaMat.opacity -= dt * 2;
    if (lavaMat.opacity <= 0.02) { lavaMat.opacity = 0; lava.visible = false; }
  }

  bananas.forEach((m, i) => { m.rotation.y += dt * 2.5; m.position.y += Math.sin(time * 2 + i) * dt * 0.15; });

  tickBanner(dt);
}

function preview() {
  rig.position.set(0, 0, 0); rig.scale.setScalar(1); rig.quaternion.identity();
  const a = time * 0.12;
  if (mode === 'chaos') {
    camera.position.set(Math.cos(a) * 17, 8 + Math.sin(time * 0.2) * 2, Math.sin(a) * 17);
    camera.lookAt(0, 4, 0);
  } else if (mode === 'snow') {
    camera.position.set(Math.cos(a) * 12, 4.5, Math.sin(a) * 12);
    camera.lookAt(0, 1, 0);
  } else if (mode === 'sled') {
    camera.position.set(24 + Math.cos(a) * 16, sled.spawn.y + 17, 18);
    camera.lookAt(0, 17, -88);
  } else {
    camera.position.set(Math.cos(a) * 8.5, 3.2, Math.sin(a) * 8.5);
    camera.lookAt(0, 1.2, 0);
  }
}

/* One step of the game. The render call is separate so this can run without a headset. */
function tick(dt, presenting) {
  time += dt;
  if (mode === 'chaos' && gameState !== 'over') {
    ruleT += dt;
    if (gameState === 'play') { playT += dt; score += dt * 2; }
    if (ruleT >= ruleDur) pickRule();
  }
  if (invuln > 0) invuln -= dt;
  if (rule.lava && rule.rise && ruleT > LAVA_WARN) {
    const t = clamp((ruleT - LAVA_WARN) / 6, 0, 1);
    lavaLevel = LAVA_BASE + LAVA_RISE * t * t * (3 - 2 * t);
  }
  if (rule.spin) { spinT -= dt; if (spinT <= 0) rollGravity(); }

  /* growing and shrinking keeps your eyes where they are */
  const targetScale = mode === 'chaos' && gameState === 'play' ? rule.scale : 1;
  const s = rig.scale.x;
  if (Math.abs(s - targetScale) > 0.001) {
    if (presenting) toWorld(camera.position, _tw);
    rig.scale.setScalar(THREE.MathUtils.damp(s, targetScale, 2.2, dt));
    if (presenting) { toWorld(camera.position, _th); rig.position.add(_tw).sub(_th); }
  }

  if (presenting) stepVR(dt); else preview();
  if (presenting && multiplayer.self) {
    toWorld(camera.position, _netHead);
    const netHands = hands.map(h => h.tracked ? h.world.toArray() : null);
    multiplayer.state({ position:_netHead.toArray(), rotation:rig.rotation.y, hands:netHands, mode });
  }
  updateRemotePlayers();
  updateBody(presenting && mode === 'snow');
  updateMenu(dt, presenting);
  updateCocos(dt, presenting);
  if (mode !== 'chaos') {
    tableSpot.intensity += ((mode === 'roulette' ? 90 : 0) - tableSpot.intensity) * (1 - Math.exp(-3 * dt));
    if (mode === 'snow') snow.update(dt, time);
    else if (mode === 'sled') sled.updateVisuals(time, rig.position);
    else { lobby.update(dt, time); gore.update(dt); roulette.update(dt); }
    deathA += (deathTarget - deathA) * (1 - Math.exp(-4 * dt));
    death.visible = deathA > 0.02; death.material.opacity = deathA * 0.75;
  } else if (death.visible) death.visible = false;
  visuals(dt);
  drawHud();
}

const _netHead = new THREE.Vector3();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  tick(Math.min(0.05, clock.getDelta()), renderer.xr.isPresenting);
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------- Christmas music: lobby and roulette, off in the chaos arena ---------- */
let musicWanted = true;
function syncMusic() {
  if (musicWanted && mode !== 'chaos' && renderer.xr.isPresenting) { music.setVolume(mode === 'roulette' ? 0.3 : mode === 'snow' ? 0.35 : 0.5); music.start(); }
  else music.stop();
}
/* ---------- Snow Yard player visuals: hands only ---------- */
/* The tracked hand spheres are rendered by the hand system above.
   Do not draw a torso, chest, arms, legs, or feet in the Snow Yard. */
function updateBody() {
  // Intentionally empty: movement is driven by the tracked hands.
}

/* ---------- lobby, gore, roulette ---------- */
const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const lobby = buildLobby({
  onRoulette() { if (roulette.active) enterLobby(true); else startRoulette(); },
  onBots(d) { if (!roulette.active) lobby.setBots(lobby.bots + d); },
  onGore() { lobby.setGore(!lobby.gore); gore.enabled = lobby.gore; },
  onChaos() { startChaos(); },
  onSnow() { startSnow(); },
  onSled() { startSled(); },
  onMusic() { musicWanted = !musicWanted; lobby.setMusic(musicWanted); syncMusic(); },
  onNetwork(action, value) {
    if (action === 'refresh') multiplayer.list();
    else if (action === 'create-public') multiplayer.create('public', 'Player', 8);
    else if (action === 'create-private') multiplayer.create('private', 'Player', 8);
    else if (action === 'join') multiplayer.join(value, 'Player');
    else if (action === 'leave') multiplayer.leave();
    else if (action === 'solo') { multiplayerPreference = 'solo'; multiplayer.leave(); if (lobby.setMultiplayerStatus) lobby.setMultiplayerStatus('Solo mode selected. Bots are available.'); }
    else if (action === 'multiplayer') { multiplayerPreference = 'multiplayer'; if (lobby.setMultiplayerStatus) lobby.setMultiplayerStatus('Multiplayer selected. Create or join a room.'); }
  }
});
scene.add(lobby.group);
const tableSpot = new THREE.SpotLight('#fff1d0', 0, 16, 0.7, 0.6, 1.2);
tableSpot.position.set(0, 6.4, 0); tableSpot.target.position.set(0, 0.9, 0); lobby.group.add(tableSpot, tableSpot.target);
const gore = createGore(lobby.group, { half: L.half, tableR: L.tableR, tableTop: L.tableTop, height: L.height });

/* red flash over the eyes when you are shot */
const death = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({
  map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, 'rgba(60,0,0,.55)'); g.addColorStop(1, 'rgba(110,0,0,1)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(),
  transparent: true, depthTest: false, depthWrite: false, fog: false, opacity: 0 }));
death.position.z = -0.4; death.renderOrder = 998; death.visible = false;
camera.add(death);

const snow = createSnowYard({
  ui: {
    banner: showBanner,
    setHud(l, r) { hudLeft = l; hudRight = r; hud.key = ''; },
    head(out) { return toWorld(camera.position, out); },
    hand(i) { const h = hands[i]; return { tracked: !!(h && h.tracked), pos: h.world, held: gripDown[i] > 0 }; },
    haptic(i, v, ms) { if (hands[i]) pulse(hands[i], v, ms); },
    flash() { deathA = 0.9; deathTarget = 0; },
    exit() { enterLobby(); }
  }
});
scene.add(snow.group);
const sled = createSledHill({
  ui: {
    banner: showBanner,
    setHud(l, r) { hudLeft = l; hudRight = r; hud.key = ''; },
    haptic(i, v, ms) { if (hands[i]) pulse(hands[i], v, ms); }
  }
});
scene.add(sled.group);
const _hd2 = new THREE.Vector3(), _sc = new THREE.Vector3();
const roulette = createRoulette({
  lobby, gore, envMap,
  ui: {
    banner: showBanner,
    setHud(l, r) { hudLeft = l; hudRight = r; },
    head(outPos, outDir) {
      toWorld(camera.position, outPos);
      if (outDir) { camera.getWorldDirection(_hd2); _hd2.y = 0; if (_hd2.lengthSq() < 1e-4) _hd2.set(0, 0, -1); outDir.copy(_hd2.normalize()); }
      return outPos;
    },
    ray(i, outPos, outQuat) {
      const h = hands[i];
      if (!h || !h.tracked) return false;
      h.ctrl.updateWorldMatrix(true, false);
      h.ctrl.matrixWorld.decompose(outPos, outQuat, _sc);
      return true;
    },
    haptic(i, v, ms) { if (hands[i]) pulse(hands[i], v, ms); },
    death(on) { deathTarget = on ? 1 : 0; },
    exit() { enterLobby(); }
  }
});
/* ---------- small wrist menu: press X or Y on the left controller, poke buttons with the right hand ---------- */
const _mn = new THREE.Vector3(), _mh = new THREE.Vector3();
const menu = (() => {
  const W = 0.24, Hh = 0.35, cv = document.createElement('canvas'); cv.width = 480; cv.height = 700;
  const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthTest: false }));
  mesh.renderOrder = 997; mesh.visible = false; scene.add(mesh);
  const items = [
    { id: 'roulette', col: 0, row: 0, span: 2 }, { id: 'bm', col: 0, row: 1 }, { id: 'bp', col: 1, row: 1 },
    { id: 'gore', col: 0, row: 2 }, { id: 'music', col: 1, row: 2 },
    { id: 'snow', col: 0, row: 3 }, { id: 'chaos', col: 1, row: 3 }, { id: 'sled', col: 0, row: 4 }, { id: 'lodge', col: 1, row: 4 }, { id: 'close', col: 0, row: 5, span: 2 }
  ];
  const rect = it => ({ x: 20 + it.col * 230, y: 70 + it.row * 102, w: it.span ? 440 : 210, h: 84 });
  const label = id => ({
    roulette: roulette.active ? 'STOP ROULETTE' : 'START ROULETTE', bm: 'BOTS -', bp: 'BOTS +',
    gore: 'GORE: ' + (lobby.gore ? 'ON' : 'OFF'), music: 'MUSIC: ' + (musicWanted ? 'ON' : 'OFF'),
    snow: 'SNOW YARD', chaos: 'CHAOS', sled: 'SLED HILL', lodge: 'LODGE', close: 'CLOSE'
  }[id]);
  const colors = { roulette: '#b3121f', bm: '#1d4f9a', bp: '#1d4f9a', gore: '#6b1a2c', music: '#1f6b3a', snow: '#1d6fa5', chaos: '#8a2fb0', sled: '#267aa6', lodge: '#7a5a1c', close: '#444444' };
  const rr = (px, py, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h); };
  const api = { mesh, open: false, cool: 0, flash: null, flashT: 0 };
  api.draw = () => {
    x.clearRect(0, 0, 480, 700);
    x.fillStyle = 'rgba(25,16,14,.94)'; rr(0, 0, 480, 700, 34); x.fill();
    x.strokeStyle = '#ffd23f'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#ffd23f'; x.font = '900 36px "Arial Black",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(lobby.bots + ' BOTS', 240, 46);
    for (const it of items) {
      const r = rect(it);
      x.fillStyle = api.flash === it.id ? '#ffffff' : colors[it.id]; rr(r.x, r.y, r.w, r.h, 16); x.fill();
      x.fillStyle = api.flash === it.id ? '#000' : '#fff'; x.font = '900 30px "Arial Black",Impact,sans-serif'; x.fillText(label(it.id), r.x + r.w / 2, r.y + r.h / 2 + 2, r.w - 16);
    }
    tex.needsUpdate = true;
  };
  api.press = id => {
    audio.cock();
    const toLodge = fn => { if (mode !== 'lobby' || roulette.active) enterLobby(true, false); fn(); };
    if (id === 'roulette') { if (roulette.active) enterLobby(true, false); else toLodge(startRoulette); }
    else if (id === 'bm' || id === 'bp') { if (!roulette.active) lobby.setBots(lobby.bots + (id === 'bp' ? 1 : -1)); }
    else if (id === 'gore') { lobby.setGore(!lobby.gore); gore.enabled = lobby.gore; }
    else if (id === 'music') { musicWanted = !musicWanted; lobby.setMusic(musicWanted); syncMusic(); }
    else if (id === 'snow') startSnow();
    else if (id === 'sled') startSled();
    else if (id === 'chaos') startChaos();
    else if (id === 'lodge') enterLobby(false, false);
    else if (id === 'close') api.open = false;
    api.flash = id; api.flashT = 0.15; api.draw();
  };
  api.hit = p => {
    mesh.updateMatrixWorld(true);
    _mn.copy(p); mesh.worldToLocal(_mn);
    if (Math.abs(_mn.z) > 0.05) return null;
    const px = (_mn.x / W + 0.5) * 480, py = (0.5 - _mn.y / Hh) * 700;
    for (const it of items) { const r = rect(it); if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return it.id; }
    return null;
  };
  api.draw();
  return api;
})();
let menuPrev = false;
function updateMenu(dt, presenting) {
  const left = hands.find(h => h.src && h.src.handedness === 'left'), right = hands.find(h => h.src && h.src.handedness === 'right');
  const gp = left && left.src.gamepad;
  const down = !!(gp && gp.buttons && ((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)));
  if (down && !menuPrev && presenting) { menu.open = !menu.open; menu.draw(); audio.cock(); }
  menuPrev = down;
  if (!presenting) menu.open = false;
  menu.mesh.visible = menu.open && !!left && left.tracked;
  if (!menu.mesh.visible) return;
  menu.cool = Math.max(0, menu.cool - dt);
  if (menu.flashT > 0) { menu.flashT -= dt; if (menu.flashT <= 0) { menu.flash = null; menu.draw(); } }
  toWorld(left.grip.position, _mh);
  toWorld(camera.position, _mn);
  menu.mesh.position.copy(_mh); menu.mesh.position.y += 0.2 * rig.scale.x;
  menu.mesh.lookAt(_mn);
  menu.mesh.scale.setScalar(rig.scale.x);
  if (right && right.tracked && menu.cool <= 0) {
    const id = menu.hit(right.touchWorld || right.world);
    if (id) { menu.cool = 0.45; menu.press(id); }
  }
}

enterLobby(true);

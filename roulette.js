import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { createRevolver } from './revolver.js';
import { audio } from './audio.js';
import { L } from './lobby.js';

/* Russian roulette at the round table.
   Every pull is a 50/50 coin flip. Whoever holds the revolver aims at a random living player or bot
   (you choose your own target on your turn), pulls the trigger, and the chamber is either loaded or empty.
   Last one alive wins. */

const NAMES = ['Tinsel', 'Jingle', 'Bauble', 'Holly', 'Mistletoe', 'Nutmeg', 'Cocoa', 'Sleigh', 'Frosty', 'Blitzen', 'Comet', 'Cupid', 'Dasher', 'Dancer', 'Prancer', 'Vixen', 'Donner', 'Rudolph', 'Ginger', 'Snowball'];
const FUR = ['#2b2420', '#3d2e24', '#4a4a4e', '#5a4636', '#1c1c20', '#6b5848'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q0 = new THREE.Quaternion(), UP = V(0, 1, 0);

function paint(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const ball = (color, p, sx, sy = sx, sz = sx) => { const g = new THREE.SphereGeometry(1, 14, 10); g.applyMatrix4(new THREE.Matrix4().compose(p, Q0, V(sx, sy, sz))); return paint(g, color); };
const cube = (color, p, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(p.x, p.y, p.z); return paint(g, color); };
const limb = (color, a, b, r) => {
  const g = new THREE.CylinderGeometry(r, r * 0.9, a.distanceTo(b), 10);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, 1, 1))); return paint(g, color);
};

const geoCache = new Map();
/* A seated gorilla in a Santa hat, facing -Z. One merged mesh per fur color. */
function botGeometry(fur) {
  if (geoCache.has(fur)) return geoCache.get(fur);
  const light = new THREE.Color(fur).lerp(new THREE.Color('#ffffff'), 0.14).getStyle();
  const dark = '#14100d';
  const p = [
    ball(fur, V(0, 0.98, 0.02), 0.3, 0.4, 0.25), ball(light, V(0, 0.95, -0.2), 0.2, 0.26, 0.05),
    ball(fur, V(-0.34, 1.2, 0), 0.16), ball(fur, V(0.34, 1.2, 0), 0.16),
    ball(fur, V(0, 1.38, -0.04), 0.17, 0.17, 0.17), ball(fur, V(0, 1.53, 0.0), 0.07, 0.1, 0.14),
    cube(dark, V(0, 1.425, -0.155), 0.24, 0.04, 0.07), ball('#2b2018', V(0, 1.345, -0.14), 0.13, 0.12, 0.08),
    ball('#3a2c22', V(0, 1.3, -0.19), 0.08, 0.06, 0.05),
    ball('#ffffff', V(-0.055, 1.39, -0.185), 0.022), ball('#ffffff', V(0.055, 1.39, -0.185), 0.022),
    ball('#000000', V(-0.055, 1.39, -0.205), 0.012), ball('#000000', V(0.055, 1.39, -0.205), 0.012)
  ];
  for (const s of [-1, 1]) {
    p.push(limb(fur, V(s * 0.35, 1.2, 0), V(s * 0.42, 0.92, -0.3), 0.085), limb(fur, V(s * 0.42, 0.92, -0.3), V(s * 0.32, 0.98, -0.75), 0.075), ball(dark, V(s * 0.32, 0.98, -0.77), 0.09));
    p.push(limb(fur, V(s * 0.15, 0.62, -0.05), V(s * 0.18, 0.62, -0.45), 0.1), limb(fur, V(s * 0.18, 0.62, -0.45), V(s * 0.2, 0.1, -0.48), 0.085), cube(dark, V(s * 0.2, 0.04, -0.55), 0.14, 0.08, 0.26));
  }
  const M = new THREE.Matrix4().compose(V(0.03, 1.66, 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, -0.5)), V(1, 1, 1));
  const hat = new THREE.ConeGeometry(0.17, 0.38, 16); hat.applyMatrix4(M); p.push(paint(hat, '#d0121b'));
  const brim = new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18); brim.translate(0, 1.54, -0.03); p.push(paint(brim, '#f4f4f4'));
  p.push(ball('#ffffff', V(0, 0.19, 0).applyMatrix4(M), 0.055));
  const g = mergeGeometries(p); geoCache.set(fur, g); return g;
}

export function createRoulette({ lobby, gore, envMap, ui }) {
  const root = new THREE.Group(); lobby.group.add(root);
  const botMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const gun = createRevolver(envMap);
  lobby.group.add(gun.root);
  const armMat = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.9 });
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 1, 10), armMat); arm.visible = false; lobby.group.add(arm);
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: '#14100d', roughness: 0.9 })); fist.visible = false; lobby.group.add(fist);
  const laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.75 }));
  laser.visible = false; laser.frustumCulled = false; lobby.group.add(laser);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ff3030' }));
  marker.visible = false; lobby.group.add(marker);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthTest: false }));
  glow.visible = false; glow.renderOrder = 10; lobby.group.add(glow);

  const R = {
    active: false, phase: 'idle', pt: 0, speed: 1, parts: [], turn: -1, holder: null, target: null, fired: false,
    held: -1, spun: false, playerAlive: true, timers: [], waitT: 0, endedT: 0
  };
  const restPos = V(0, L.tableTop + 0.032, 0), restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, Math.PI / 2));
  gun.root.position.copy(restPos); gun.root.quaternion.copy(restQuat);
  const T = { announce: 0.8, present: 0.7, draw: 0.7, aim: 0.8, spin: 1.0, pull: 0.6, result: 1.7, ret: 0.7 };
  const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const _hp = V(0, 0, 0), _hq = new THREE.Quaternion(), _hd = V(0, 0, 0);

  /* ----- name tags ----- */
  function makeLabel(name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    sp.scale.set(0.8, 0.2, 1); sp.position.set(0, 1.98, -0.1); sp.renderOrder = 6;
    const set = state => {
      const x = c.getContext('2d'); x.clearRect(0, 0, 256, 64);
      x.fillStyle = state === 'turn' ? 'rgba(255,210,63,.95)' : state === 'dead' ? 'rgba(70,10,10,.85)' : 'rgba(20,12,8,.78)';
      x.beginPath(); if (x.roundRect) x.roundRect(4, 6, 248, 52, 14); else x.rect(4, 6, 248, 52); x.fill();
      x.fillStyle = state === 'turn' ? '#231815' : state === 'dead' ? '#c06060' : '#fff3d1';
      x.font = '700 34px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(state === 'dead' ? 'x ' + name + ' x' : name, 128, 33, 236); t.needsUpdate = true;
    };
    set('idle'); return { sprite: sp, set };
  }

  /* ----- helpers ----- */
  const alive = () => R.parts.filter(p => p.alive);
  const headOf = (p, out) => p.isPlayer ? ui.head(out) : out.copy(p.head);
  function holdPose(p, pos, quat) {          // where the revolver floats while someone holds it
    if (p.isPlayer) {
      ui.head(_hp, _hd);
      pos.set(_hp.x + _hd.x * 0.5, _hp.y - 0.4, _hp.z + _hd.z * 0.5);
    } else pos.copy(p.hold);
    return pos;
  }
  function aimQuat(from, to, out) {
    _m.lookAt(from, to, UP);                 // Matrix4.lookAt points the -Z axis at the target, which is the barrel
    return out.setFromRotationMatrix(_m);
  }
  const ease = (obj, p, q, dt, k = 12) => { const f = 1 - Math.exp(-k * dt); obj.position.lerp(p, f); obj.quaternion.slerp(q, f); };
  function setLabels() { for (const p of R.parts) if (p.label) p.label.set(!p.alive ? 'dead' : p === R.holder ? 'turn' : 'idle'); }
  function hud() {
    const a = alive().length;
    ui.setHud(R.active ? 'Alive ' + a + ' / ' + R.parts.length : 'Lobby', R.holder && R.phase !== 'ended' ? (R.holder.isPlayer ? 'Your turn' : R.holder.name) : '');
  }

  /* ----- start and stop ----- */
  R.start = n => {
    R.stop(true);
    lobby.setBots(n);
    const total = lobby.bots + 1, names = NAMES.slice().sort(() => Math.random() - 0.5);
    R.parts = [{ isPlayer: true, name: 'You', alive: true, seat: lobby.seats[0] }];
    for (let i = 1; i < total; i++) {
      const s = lobby.seats[i];
      const mesh = new THREE.Mesh(botGeometry(FUR[i % FUR.length]), botMat);
      const g = new THREE.Group(); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; g.add(mesh);
      const label = makeLabel(names[i - 1]); g.add(label.sprite);
      root.add(g); g.updateMatrixWorld(true);
      const back = V(Math.sin(s.yaw), 0, Math.cos(s.yaw));
      R.parts.push({
        isPlayer: false, name: names[i - 1], alive: true, seat: s, group: g, mesh, label, back,
        head: g.localToWorld(V(0, 1.38, -0.14)), shoulder: g.localToWorld(V(0.35, 1.2, 0)),
        hold: V(s.x, 1.13, s.z).addScaledVector(back, -0.62), fall: 0, falling: false
      });
    }
    R.active = true; R.speed = 1; R.playerAlive = true; R.turn = (Math.random() * total) | 0; R.holder = null; R.target = null; R.held = -1;
    R.timers = []; gore.clear(); ui.death(false); lobby.setRouletteActive(true);
    R.phase = 'intro'; R.pt = 0;
    ui.banner('Russian roulette', total - 1 + ' bots at the table. Every pull is 50/50. Last one standing wins', '#ff3d3d', 3.2);
    hud();
  };
  R.stop = quiet => {
    for (const p of R.parts) if (p.group) { root.remove(p.group); p.label && p.label.sprite.material.map.dispose(); }
    R.parts = []; R.active = false; R.phase = 'idle'; R.holder = null; R.target = null; R.held = -1;
    arm.visible = fist.visible = laser.visible = marker.visible = glow.visible = false;
    gun.setPull(0); gun.root.position.copy(restPos); gun.root.quaternion.copy(restQuat);
    if (!quiet) { gore.clear(); ui.death(false); lobby.setRouletteActive(false); hud(); }
  };

  /* ----- turn flow ----- */
  function nextTurn() {
    const a = alive();
    if (a.length <= 1) return finish(a[0]);
    do { R.turn = (R.turn + 1) % R.parts.length; } while (!R.parts[R.turn].alive);
    R.holder = R.parts[R.turn]; R.target = null; R.held = -1; R.spun = false; R.phase = 'announce'; R.pt = 0; R.waitT = 0;
    setLabels(); hud();
    if (R.holder.isPlayer) ui.banner('Your turn', 'Grab the revolver, aim at someone or at yourself, then squeeze the trigger', '#ffd23f', 3.4);
  }
  function finish(w) {
    R.phase = 'ended'; R.pt = 0; R.endedT = 0; R.holder = null; R.speed = 1; R.held = -1;
    arm.visible = fist.visible = laser.visible = marker.visible = glow.visible = false;
    setLabels(); hud(); audio.bell();
    if (w && w.isPlayer) ui.banner('You win!', 'Last one standing. Squeeze a trigger to go back to the lobby', '#ffd23f', 1e9);
    else ui.banner((w ? w.name : 'Nobody') + ' wins', (R.playerAlive ? '' : 'You were shot. ') + 'Squeeze a trigger to go back to the lobby', '#ff3d3d', 1e9);
  }
  function pickTarget() {
    const c = alive().filter(p => p !== R.holder);
    R.target = c[(Math.random() * c.length) | 0];
    ui.banner(R.holder.name + ' aims at ' + (R.target.isPlayer ? 'YOU' : R.target.name), R.target.isPlayer ? 'Hold still' : '50/50', R.target.isPlayer ? '#ff3d3d' : '#ffd23f', 1.2);
  }
  function resolve() {
    const t = R.target;
    if (R.fired) {
      gun.muzzleWorld(_a); headOf(t, _b);
      _c.copy(_b).sub(_a).normalize();
      gun.fireFlash(); audio.shot();
      if (R.held >= 0) ui.haptic(R.held, 1, 160);
      gore.hit(_d.copy(_b).addScaledVector(_c, -0.05), _c.clone(), 1);
      kill(t);
      ui.banner(t.isPlayer ? 'You were shot' : t.name + ' is out', t.isPlayer ? 'The chamber was loaded' : 'The chamber was loaded', '#ff3d3d', 1.6);
    } else {
      audio.click();
      if (R.held >= 0) ui.haptic(R.held, 0.3, 40);
      ui.banner('Click', 'Empty chamber. ' + (t.isPlayer ? 'You survive' : t.name + ' survives'), '#ffd23f', 1.3);
    }
  }
  function kill(p) {
    p.alive = false;
    if (p.isPlayer) { R.playerAlive = false; R.speed = 3; ui.death(true); }
    else {
      p.falling = true; p.fall = 0;
      R.timers.push({ t: 0.45, fn: () => { gore.pool(V(p.seat.x, 0, p.seat.z).addScaledVector(p.back, 0.85), 1.7); audio.thud(); } });
      R.timers.push({ t: 0.7, fn: () => audio.splat() });
    }
    setLabels(); hud();
  }

  /* ----- the player's controls ----- */
  R.onSqueeze = i => R.onSelect(i);
  R.onSelect = i => {
    if (R.phase === 'ended') { if (R.endedT > 0.8) ui.exit(); return; }
    if (R.phase !== 'wait') return;
    if (R.held < 0) {
      if (!ui.ray(i, _hp, _hq)) return;
      if (_hp.distanceTo(gun.root.position) > 0.55) { ui.banner('Reach for the revolver', 'It is glowing in front of you', '#ffd23f', 1.2); return; }
      R.held = i; audio.cock(); ui.haptic(i, 0.4, 60);
      R.fired = Math.random() < 0.5; gun.arrange(R.fired); gun.startSpin(T.spin); audio.spin(T.spin); R.spinT = T.spin;
      return;
    }
    if (i !== R.held) return;
    if (R.spinT > 0) return;
    if (!R.aim) { audio.click(); ui.banner('Aim at someone', 'Point the revolver at a bot, or at your own head', '#ffd23f', 1.3); return; }
    R.target = R.aim; R.phase = 'pull'; R.pt = 0; audio.cock();
  };
  function findAim() {
    gun.muzzleWorld(_a); _q.copy(gun.root.quaternion); _c.set(0, 0, -1).applyQuaternion(_q);
    let best = null, bestAng = 0.16;
    for (const p of alive()) {
      headOf(p, _b);
      const v = _d.copy(_b).sub(_a), t = v.dot(_c);
      if (p.isPlayer) { if (v.length() < 0.8 && v.sub(_c.clone().multiplyScalar(t)).length() < 0.32) return p; continue; }
      if (t < 0.25) continue;
      const ang = Math.atan2(v.sub(_c.clone().multiplyScalar(t)).length(), t);
      if (ang < bestAng) { bestAng = ang; best = p; }
    }
    return best;
  }

  /* ----- per frame ----- */
  R.update = dt => {
    gun.update(dt);
    for (const p of R.parts) if (p.falling) {
      p.fall = Math.min(1, p.fall + dt / 0.7);
      const e = 1 - Math.pow(1 - p.fall, 3);
      p.group.rotation.x = e * 1.5; p.group.position.set(p.seat.x + p.back.x * 0.5 * e, -0.12 * e, p.seat.z + p.back.z * 0.5 * e);
      if (p.fall >= 1) p.falling = false;
    }
    for (let i = R.timers.length - 1; i >= 0; i--) { R.timers[i].t -= dt; if (R.timers[i].t <= 0) { R.timers[i].fn(); R.timers.splice(i, 1); } }
    if (!R.active) { ease(gun.root, restPos, restQuat, dt, 6); return; }

    const d = dt * R.speed;
    R.pt += d;
    const h = R.holder;
    switch (R.phase) {
      case 'intro': ease(gun.root, restPos, restQuat, dt, 6); if (R.pt > 2.6) nextTurn(); break;
      case 'announce':
        ease(gun.root, restPos, restQuat, dt, 6);
        if (R.pt > T.announce) { R.pt = 0; if (h.isPlayer) R.phase = 'present'; else { pickTarget(); R.phase = 'draw'; } }
        break;
      case 'draw': case 'aim': case 'spin': case 'pull': case 'result': {
        if (R.held < 0) {
          holdPose(h, _a);
          if (R.phase === 'draw') {            // bring the gun up, pointing across the table
            if (h.isPlayer) _c.copy(_a).add(_hd); else _c.set(_a.x - h.back.x, _a.y, _a.z - h.back.z);
            aimQuat(_a, _c, _q2);
          } else { headOf(R.target, _b); aimQuat(_a, _b, _q2); }
          ease(gun.root, _a, _q2, dt, 12);
        } else holdHand();
        if (!h.isPlayer) showArm(h);
        if (R.phase === 'draw' && R.pt > T.draw) { R.phase = 'aim'; R.pt = 0; }
        else if (R.phase === 'aim' && R.pt > T.aim) { R.phase = 'spin'; R.pt = 0; R.fired = Math.random() < 0.5; gun.arrange(R.fired); gun.startSpin(T.spin); audio.spin(T.spin); }
        else if (R.phase === 'spin' && R.pt > T.spin) { R.phase = 'pull'; R.pt = 0; audio.cock(); }
        else if (R.phase === 'pull') { gun.setPull(Math.min(1, R.pt / T.pull)); if (R.pt > T.pull) { R.phase = 'result'; R.pt = 0; resolve(); } }
        else if (R.phase === 'result' && R.pt > T.result) { R.phase = 'ret'; R.pt = 0; R.held = -1; arm.visible = fist.visible = false; gun.setPull(0); laser.visible = marker.visible = false; }
        break;
      }
      case 'ret':
        ease(gun.root, restPos, restQuat, dt, 9);
        if (R.pt > T.ret) nextTurn();
        break;
      case 'present':
        holdPose(h, _a); ui.head(_hp, _hd);
        aimQuat(_a, _c.copy(_a).add(_hd), _q2); ease(gun.root, _a, _q2, dt, 8);
        glow.visible = true; glow.position.copy(gun.root.position); glow.lookAt(_hp); glow.scale.setScalar(1 + 0.1 * Math.sin(performance.now() / 150));
        if (R.pt > T.present) { R.phase = 'wait'; R.pt = 0; R.aim = null; R.spinT = 0; }
        break;
      case 'wait':
        R.waitT += dt;
        if (R.held < 0) {
          holdPose(h, _a); ui.head(_hp, _hd);
          aimQuat(_a, _c.copy(_a).add(_hd), _q2); ease(gun.root, _a, _q2, dt, 8);
          glow.visible = true; glow.position.copy(gun.root.position); glow.lookAt(_hp); glow.scale.setScalar(1 + 0.1 * Math.sin(performance.now() / 150));
        } else {
          glow.visible = false; holdHand();
          R.spinT = Math.max(0, (R.spinT || 0) - dt);
          R.aim = R.spinT > 0 ? null : findAim();
          laser.visible = !!R.aim || R.spinT <= 0;
          gun.muzzleWorld(_a); _c.set(0, 0, -1).applyQuaternion(gun.root.quaternion);
          const len = R.aim ? Math.max(0.3, headOf(R.aim, _b).distanceTo(_a)) : 4;
          laser.position.copy(_a); laser.quaternion.copy(gun.root.quaternion); laser.scale.set(1, 1, len);
          laser.material.color.set(R.aim ? '#ff3030' : '#ffd23f'); laser.material.opacity = R.aim ? 0.9 : 0.35;
          marker.visible = !!R.aim;
          if (R.aim) { headOf(R.aim, _b); marker.position.copy(_b); marker.position.y += 0.38; marker.rotation.y += dt * 4; }
        }
        if (R.waitT > 40) { glow.visible = false; laser.visible = marker.visible = false; R.held = -1; const c = alive().filter(p => p !== h); R.target = c[(Math.random() * c.length) | 0]; ui.banner('Too slow', h.name + ' fires at ' + R.target.name, '#ffd23f', 1.2); R.phase = 'draw'; R.pt = 0; }
        if (R.phase === 'pull') { glow.visible = false; laser.visible = marker.visible = false; }
        break;
      case 'ended': R.endedT += dt; ease(gun.root, restPos, restQuat, dt, 6); break;
    }
    if (R.phase === 'ended' && R.endedT === 0) R.endedT = 0.001;
  };
  function holdHand() {
    if (!ui.ray(R.held, _hp, _hq)) return;
    gun.root.quaternion.copy(_hq);
    gun.root.position.copy(_hp).add(_c.set(0, 0.07, -0.045).applyQuaternion(_hq));
  }
  function showArm(p) {
    _b.copy(p.shoulder);
    _c.set(0, -0.075, 0.05); gun.root.localToWorld(_c);
    arm.visible = fist.visible = true;
    arm.position.copy(_b).add(_c).multiplyScalar(0.5); arm.scale.set(1, _b.distanceTo(_c), 1);
    arm.quaternion.setFromUnitVectors(UP, _d.copy(_c).sub(_b).normalize());
    fist.position.copy(_c);
  }
  Object.defineProperty(R, 'gun', { value: gun });
  return R;
}

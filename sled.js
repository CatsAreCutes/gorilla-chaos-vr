/* Five-stage first-person sled hill for Gorilla Chaos VR.
   Move both hands left or right to steer. The ride accelerates downhill,
   then launches from the final ramp. */
import * as THREE from 'three';
import { createSky } from './sky.js';
import { audio } from './audio.js';

const WIDTH = 16;
const RAIL_X = WIDTH / 2 + 0.22;
const hillDefs = [
  { name: 'WARM-UP HILL', length: 28, drop: 3.4, color: '#bdeeff' },
  { name: 'HILL TWO', length: 30, drop: 5.2, color: '#a8e6ff' },
  { name: 'HILL THREE', length: 32, drop: 7.1, color: '#8edcff' },
  { name: 'HILL FOUR', length: 35, drop: 9.5, color: '#79ceff' },
  { name: 'GIANT HILL FIVE', length: 40, drop: 15.5, color: '#65bfff' }
];
const totalDrop = hillDefs.reduce((sum, h) => sum + h.drop, 0);
const startHeight = totalDrop + 2.8;
const sections = [];
let cursor = 0;
let height = startHeight;
for (let i = 0; i < hillDefs.length; i++) {
  const def = hillDefs[i];
  const section = { ...def, index: i, start: cursor, end: cursor + def.length, y0: height, y1: height - def.drop };
  sections.push(section);
  cursor = section.end + (i === hillDefs.length - 1 ? 0 : 4.5);
  height = section.y1;
}
const courseEnd = sections[sections.length - 1].end;
const rampLength = 15;
const rampEnd = courseEnd + rampLength;
const rampRise = 11.5;

function surfaceHeight(progress) {
  const p = Math.max(0, progress);
  for (const section of sections) {
    if (p <= section.end) {
      const t = THREE.MathUtils.clamp((p - section.start) / (section.end - section.start), 0, 1);
      return THREE.MathUtils.lerp(section.y0, section.y1, t);
    }
    const next = sections[section.index + 1];
    if (next && p < next.start) return section.y1;
  }
  if (p <= rampEnd) {
    const t = THREE.MathUtils.clamp((p - courseEnd) / rampLength, 0, 1);
    return height + rampRise * t * t;
  }
  return height + rampRise;
}
function surfaceSlope(progress) {
  for (const section of sections) {
    if (progress >= section.start && progress < section.end) return -section.drop / section.length;
    const next = sections[section.index + 1];
    if (next && progress >= section.end && progress < next.start) return 0;
  }
  if (progress >= courseEnd && progress <= rampEnd) {
    const t = THREE.MathUtils.clamp((progress - courseEnd) / rampLength, 0, 1);
    return (2 * rampRise * t) / rampLength;
  }
  return 0;
}

function makeTextTexture(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 180;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#10243a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = color; ctx.lineWidth = 12; ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 66px Arial';
  ctx.shadowColor = color; ctx.shadowBlur = 18;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSledHill({ ui }) {
  const group = new THREE.Group();
  group.visible = false;
  const std = options => new THREE.MeshStandardMaterial(options);
  const snowMaterial = std({ color: '#f5fbff', roughness: 0.96, metalness: 0 });
  const railMaterial = std({ color: '#4e738b', roughness: 0.55, metalness: 0.18 });
  const darkMaterial = std({ color: '#263c4a', roughness: 0.7 });
  const woodMaterial = std({ color: '#8d5529', roughness: 0.8 });
  const sky = createSky({ aurora: 0.65, stars: 1, moon: true, top: '#08162d', bottom: '#5484b5', auroraA: '#7af3ff', auroraB: '#b8a6ff' });
  group.add(sky.mesh);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), std({ color: '#d8e9f6', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -95);
  group.add(ground);

  function addPatch(start, end, tint, ramp = false) {
    const along = Math.max(2, Math.ceil((end - start) / 1.7));
    const across = 16;
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= along; j++) {
      const p = start + (end - start) * j / along;
      const y = surfaceHeight(p);
      for (let i = 0; i <= across; i++) {
        const x = -WIDTH / 2 + WIDTH * i / across;
        const bank = 0.1 * Math.pow(Math.abs(x) / (WIDTH / 2), 2);
        positions.push(x, y + bank, -p);
        uvs.push(i / across, j / along);
      }
    }
    for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i, b = a + across + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals();
    const mat = std({ color: tint, roughness: 0.92, side: THREE.DoubleSide });
    group.add(new THREE.Mesh(geo, mat));
  }

  for (const section of sections) {
    addPatch(section.start, section.end, section.color);
    const next = sections[section.index + 1];
    if (next) addPatch(section.end, next.start, '#e8f6ff');
  }
  addPatch(courseEnd, rampEnd, '#effaff', true);

  function addRail(start, end, x, tint = railMaterial) {
    const mid = (start + end) / 2;
    const length = end - start + 0.2;
    const y0 = surfaceHeight(start), y1 = surfaceHeight(end);
    const angle = Math.atan2(y1 - y0, length);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, length), tint);
    rail.position.set(x, (y0 + y1) / 2 + 0.48, -mid);
    rail.rotation.x = angle;
    group.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, length + 0.2), std({ color: '#d8f5ff', roughness: 0.55 }));
    cap.position.set(x, (y0 + y1) / 2 + 1.02, -mid);
    cap.rotation.x = angle;
    group.add(cap);
  }
  for (const section of sections) {
    addRail(section.start, section.end, -RAIL_X);
    addRail(section.start, section.end, RAIL_X);
    const next = sections[section.index + 1];
    if (next) {
      addRail(section.end, next.start, -RAIL_X);
      addRail(section.end, next.start, RAIL_X);
    }
  }
  addRail(courseEnd, rampEnd, -RAIL_X);
  addRail(courseEnd, rampEnd, RAIL_X);

  /* Tall numbered gates make the five increasingly steep hills easy to see. */
  sections.forEach((section, index) => {
    const signProgress = section.start + 4;
    const signY = surfaceHeight(signProgress) + 5.0;
    const gateProgress = section.start + 1.2;
    const gate = new THREE.Mesh(
      new THREE.TorusGeometry(5.35, 0.16, 10, 48),
      new THREE.MeshStandardMaterial({ color: section.color, emissive: section.color, emissiveIntensity: 0.65, metalness: 0.22, roughness: 0.3 })
    );
    gate.position.set(0, surfaceHeight(gateProgress) + 5.2, -gateProgress);
    group.add(gate);
    for (const x of [-7.6, 7.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.9, 0.26), railMaterial);
      post.position.set(x, signY - 2.35, -signProgress);
      group.add(post);
    }
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(6.3, 1.45),
      new THREE.MeshBasicMaterial({ map: makeTextTexture('HILL ' + (index + 1) + '  •  ' + section.name, '#77dcff'), side: THREE.DoubleSide })
    );
    board.position.set(0, signY, -signProgress);
    group.add(board);
  });

  const rampSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.15),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('BIG AIR RAMP!', '#ffd76d'), side: THREE.DoubleSide })
  );
  rampSign.position.set(0, surfaceHeight(courseEnd) + 4.3, -courseEnd - 3);
  group.add(rampSign);

  /* Snow mounds and pine trees give the long mountain course some scale. */
  const moundGeo = new THREE.SphereGeometry(1, 16, 12);
  const moundMat = std({ color: '#d8eaf7', roughness: 1 });
  for (let p = -12; p < courseEnd + 24; p += 18) {
    for (const side of [-1, 1]) {
      const mound = new THREE.Mesh(moundGeo, moundMat);
      mound.position.set(side * (23 + ((p * side) % 7)), Math.max(0, surfaceHeight(p) - 12), -p);
      mound.scale.set(15, 11, 18);
      group.add(mound);
    }
  }
  const treeGreen = std({ color: '#174c43', roughness: 0.95 });
  const treeSnow = std({ color: '#ecf8ff', roughness: 1 });
  const trunkMat = std({ color: '#65442d', roughness: 1 });
  for (let p = -8; p < courseEnd + 22; p += 9) {
    for (const side of [-1, 1]) {
      const x = side * (11.5 + ((Math.floor(p * 1.7) % 5 + 5) % 5) * 1.25);
      const baseY = Math.max(-0.1, surfaceHeight(p) - 7);
      const h = 2.8 + ((Math.floor(p * 2 + side * 11) % 4 + 4) % 4) * 0.7;
      const tree = new THREE.Group();
      tree.position.set(x, baseY, -p);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h * 0.5, 7), trunkMat);
      trunk.position.y = h * 0.25; tree.add(trunk);
      for (let layer = 0; layer < 3; layer++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(h * (0.34 - layer * 0.055), h * 0.48, 8), treeGreen);
        cone.position.y = h * (0.43 + layer * 0.22); tree.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(h * (0.25 - layer * 0.04), h * 0.34, 8), treeSnow);
        cap.position.y = h * (0.49 + layer * 0.22); tree.add(cap);
      }
      group.add(tree);
    }
  }

  /* The sled sits in view below the rider, without drawing a body or legs. */
  const sledVisual = new THREE.Group();
  const sledBase = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 2.15), std({ color: '#c62e42', roughness: 0.45, metalness: 0.15 }));
  sledBase.position.set(0, 0.2, 0.05); sledVisual.add(sledBase);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.3, 0.92), std({ color: '#263d5c', roughness: 0.68 }));
  seat.position.set(0, 0.42, 0.48); sledVisual.add(seat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.61, 0.62, 4), std({ color: '#ff5268', roughness: 0.42, metalness: 0.1 }));
  nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.26, -0.92); sledVisual.add(nose);
  for (const x of [-0.48, 0.48]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 2.5), std({ color: '#d7f5ff', metalness: 0.72, roughness: 0.26 }));
    runner.position.set(x, 0.07, 0.1); sledVisual.add(runner);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 10), darkMaterial);
    handle.rotation.z = Math.PI / 2; handle.position.set(x * 0.45, 0.63, -0.42); sledVisual.add(handle);
  }
  const frontBadge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.04), std({ color: '#ffe16a', emissive: '#ffbd30', emissiveIntensity: 0.35 }));
  frontBadge.position.set(0, 0.48, -0.78); sledVisual.add(frontBadge);
  const turboJets = [-0.38, 0.38].map(x => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 9),
      new THREE.MeshStandardMaterial({ color: '#35dfff', emissive: '#079dff', emissiveIntensity: 2.2, transparent: true, opacity: 0.92 }));
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, 0.16, 1.2);
    flame.visible = false;
    sledVisual.add(flame);
    return flame;
  });
  group.add(sledVisual);

  /* Floating star rings refill the turbo meter. */
  const pickups = [];
  const pickupCoreMat = new THREE.MeshStandardMaterial({ color: '#ffe36b', emissive: '#ff9d00', emissiveIntensity: 1.35, metalness: 0.35, roughness: 0.22 });
  const pickupRingMat = new THREE.MeshBasicMaterial({ color: '#7ef7ff' });
  const pickupGeo = new THREE.OctahedronGeometry(0.38, 1);
  const pickupRingGeo = new THREE.TorusGeometry(0.58, 0.055, 8, 28);
  for (let i = 0, p = 10; p < courseEnd - 4; i++, p += 6.3) {
    const x = Math.sin(i * 1.42) * 4.7;
    const g = new THREE.Group();
    const core = new THREE.Mesh(pickupGeo, pickupCoreMat);
    const ring = new THREE.Mesh(pickupRingGeo, pickupRingMat);
    ring.rotation.y = Math.PI / 2;
    g.add(core, ring);
    g.position.set(x, surfaceHeight(p) + 1.3, -p);
    group.add(g);
    pickups.push({ group: g, progress: p, x, collected: false, phase: i * 0.8 });
  }

  /* Soft snow bumpers make the ride a little slalom challenge. */
  const hazards = [];
  const bumperMat = new THREE.MeshStandardMaterial({ color: '#e8f7ff', emissive: '#63bfe8', emissiveIntensity: 0.25, roughness: 0.8 });
  const bumperBandMat = new THREE.MeshStandardMaterial({ color: '#3e9dc5', emissive: '#11668d', emissiveIntensity: 0.7, metalness: 0.35, roughness: 0.3 });
  for (let i = 0; i < 8; i++) {
    const p = 22 + i * 19.5;
    if (p > courseEnd - 7) break;
    const x = (i % 2 ? 1 : -1) * (3.4 + (i % 3) * 0.45);
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.82, 16, 12), bumperMat);
    ball.scale.set(1.05, 0.78, 0.95);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 8, 28), bumperBandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.08;
    g.add(ball, band);
    g.position.set(x, surfaceHeight(p) + 0.5, -p);
    group.add(g);
    hazards.push({ group: g, progress: p, x, hit: false, phase: i * 1.7 });
  }

  const flakeCount = 420;
  const flakePositions = new Float32Array(flakeCount * 3);
  const flakeGeo = new THREE.BufferGeometry();
  for (let i = 0; i < flakeCount; i++) {
    flakePositions[i * 3] = (Math.random() - 0.5) * 70;
    flakePositions[i * 3 + 1] = Math.random() * 55;
    flakePositions[i * 3 + 2] = -Math.random() * 190;
  }
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePositions, 3));
  const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0.82, depthWrite: false }));
  flakes.frustumCulled = false; group.add(flakes);

  let lastVisualTime = 0;
  const api = {
    group,
    spawn: new THREE.Vector3(0, startHeight, 0),
    position: new THREE.Vector3(0, startHeight, 0),
    active: false,
    finished: false,
    speed: 0,
    score: 0,
    boost: 100,
    boosting: false,
    obstacleCooldown: 0,
    combo: 0,
    comboTime: 0,
    progress: 0,
    lateral: 0,
    lateralVelocity: 0,
    airborne: false,
    airTime: 0,
    airY: 0,
    airVelocityY: 0,
    airForward: 0,
    hudTimer: 0,
    lastHill: -1,
    start() {
      this.active = true; this.finished = false; this.airborne = false;
      this.speed = 4.5; this.score = 0; this.boost = 100; this.boosting = false; this.obstacleCooldown = 0;
      this.combo = 0; this.comboTime = 0; this.progress = 0; this.lateral = 0; this.lateralVelocity = 0;
      this.airY = startHeight; this.airVelocityY = 0; this.airForward = 0; this.airTime = 0;
      this.position.copy(this.spawn); this.lastHill = -1; this.hudTimer = 0;
      pickups.forEach(item => { item.collected = false; item.group.visible = true; });
      hazards.forEach(item => { item.hit = false; item.group.visible = true; });
      sledVisual.position.set(this.spawn.x, this.spawn.y, this.spawn.z + 0.55); sledVisual.rotation.set(0, 0, 0);
      group.visible = true; sledVisual.visible = true;
      ui?.banner?.('SLED HILL!', 'Either stick: left/right to steer, up to accelerate, down to brake. Hold trigger or grip for TURBO!', '#55d8ff', 5);
      ui?.setHud?.('HILL 1 / 5', 'Stick: steer  •  Trigger: turbo');
      return this.position;
    },
    stop() {
      this.active = false; this.finished = false; group.visible = false;
    },
    update(dt, time, steer = 0, throttle = 0, turboButton = false) {
      if (!this.active || this.finished) return this.position;
      steer = THREE.MathUtils.clamp(steer, -1, 1);
      throttle = THREE.MathUtils.clamp(throttle, -1, 1);
      this.obstacleCooldown = Math.max(0, this.obstacleCooldown - dt);
      this.comboTime -= dt;
      if (this.comboTime <= 0) this.combo = 0;
      this.boosting = !!turboButton && this.boost > 0.5;

      if (!this.airborne) {
        const slope = surfaceSlope(this.progress);
        const denom = Math.sqrt(1 + slope * slope);
        const gravityAlong = -9.81 * slope / denom;
        const drag = slope > 0 ? 0.24 : 0.11;
        const turboAccel = this.boosting ? 18 : 0;
        this.speed = THREE.MathUtils.clamp(this.speed + (gravityAlong + throttle * 8 + turboAccel - drag) * dt, 2.5, 42);
        if (this.boosting) this.boost = Math.max(0, this.boost - 34 * dt);
        else this.boost = Math.min(100, this.boost + 3.5 * dt);
        const pathFactor = denom;
        this.progress += (this.speed / pathFactor) * dt;
        this.lateralVelocity += steer * (12 + this.speed * 0.2) * dt;
        this.lateralVelocity = THREE.MathUtils.clamp(this.lateralVelocity, -13, 13);
        this.lateralVelocity *= Math.exp(-2.5 * dt);
        this.lateral += this.lateralVelocity * dt;
        if (this.lateral > 6.15) { this.lateral = 6.15; this.lateralVelocity = Math.min(0, this.lateralVelocity) * 0.2; }
        if (this.lateral < -6.15) { this.lateral = -6.15; this.lateralVelocity = Math.max(0, this.lateralVelocity) * 0.2; }

        /* Grab a star ring for points, turbo, and a combo bonus. */
        for (const item of pickups) {
          if (item.collected || Math.abs(this.progress - item.progress) > 1.25 || Math.abs(this.lateral - item.x) > 1.35) continue;
          item.collected = true; item.group.visible = false;
          this.combo = this.comboTime > 0 ? this.combo + 1 : 1;
          this.comboTime = 2.5;
          this.score += 100 * this.combo;
          this.boost = Math.min(100, this.boost + 28);
          audio.bell();
          ui?.haptic?.(0, 0.45, 65); ui?.haptic?.(1, 0.45, 65);
          ui?.banner?.('STAR +' + (100 * this.combo), 'Turbo refilled! Combo x' + this.combo, '#ffe36b', 0.8);
        }

        /* Bumpers slow the sled and give a sideways nudge. */
        if (this.obstacleCooldown <= 0) {
          for (const bumper of hazards) {
            const close = Math.abs(this.progress - bumper.progress) < 1.15 && Math.abs(this.lateral - bumper.x) < 1.4;
            if (!close || bumper.hit) continue;
            bumper.hit = true; this.speed = Math.max(4, this.speed * 0.68);
            this.lateralVelocity += this.lateral < bumper.x ? -7 : 7;
            this.boost = Math.max(0, this.boost - 10);
            this.score = Math.max(0, this.score - 25);
            this.obstacleCooldown = 0.9;
            audio.thud();
            ui?.haptic?.(0, 0.75, 110); ui?.haptic?.(1, 0.75, 110);
            ui?.banner?.('SNOW BUMPER!', 'Dodge the blue snow piles!', '#82dfff', 0.8);
            break;
          }
        }
        hazards.forEach(item => { if (this.progress > item.progress + 2) item.hit = false; });
        if (this.progress >= rampEnd) {
          this.progress = rampEnd;
          const rampSlope = surfaceSlope(rampEnd);
          const rampFactor = Math.sqrt(1 + rampSlope * rampSlope);
          this.airborne = true;
          this.airTime = 0;
          audio.bell();
          this.airY = surfaceHeight(rampEnd);
          this.airVelocityY = this.speed * rampSlope / rampFactor;
          this.airForward = this.speed / rampFactor;
          this.boosting = false;
        }
        this.position.set(this.lateral, surfaceHeight(this.progress), -this.progress);
      } else {
        this.airTime += dt;
        this.progress += this.airForward * dt;
        this.airVelocityY -= 9.81 * dt;
        this.airY += this.airVelocityY * dt;
        this.lateralVelocity += steer * 3.5 * dt;
        this.lateralVelocity *= Math.exp(-2.2 * dt);
        this.lateral = THREE.MathUtils.clamp(this.lateral + this.lateralVelocity * dt, -6.15, 6.15);
        this.position.set(this.lateral, this.airY, -this.progress);
        if (this.airY <= 0) {
          this.airY = 0; this.position.y = 0;
          this.finished = true; this.active = false; this.boosting = false;
          const airtimeBonus = Math.round(this.airTime * 180);
          this.score += Math.round(this.speed * 12) + airtimeBonus;
          ui?.setHud?.('RUN COMPLETE  •  SCORE ' + this.score, 'AIR BONUS +' + airtimeBonus + '  •  Trigger: again  •  Grip: lodge');
          ui?.banner?.('YOU MADE IT!  SCORE ' + this.score, 'AIR BONUS +' + airtimeBonus + '  •  Trigger to ride again, grip for lodge.', '#ffe16a', 6);
          audio.bell();
        }
      }
      sledVisual.position.set(this.position.x, this.position.y, this.position.z + 0.55);
      const angle = this.airborne ? Math.atan2(this.airVelocityY, Math.max(1, this.airForward)) : Math.atan(surfaceSlope(this.progress));
      sledVisual.rotation.x = angle;
      sledVisual.rotation.y = -steer * 0.18;
      sledVisual.rotation.z = -steer * 0.12;
      turboJets.forEach((flame, i) => { flame.visible = this.boosting; flame.scale.setScalar(this.boosting ? 0.8 + 0.35 * Math.sin(time * 28 + i) : 0.001); });
      pickups.forEach(item => { if (item.group.visible) { item.group.rotation.y += dt * 1.8; item.group.rotation.z = Math.sin(time * 2 + item.phase) * 0.16; } });
      hazards.forEach(item => { if (item.group.visible) item.group.rotation.y = Math.sin(time * 2 + item.phase) * 0.25; });
      this.hudTimer -= dt;
      if (this.hudTimer <= 0 && !this.finished) {
        this.hudTimer = 0.18;
        const index = Math.min(4, sections.findIndex(section => this.progress <= section.end));
        const hillIndex = index < 0 ? 4 : index;
        const label = this.airborne ? 'BIG AIR!' : 'HILL ' + (hillIndex + 1) + ' / 5';
        const turboLabel = '★ ' + this.score + '  •  TURBO ' + Math.round(this.boost) + '%';
        ui?.setHud?.(label + '  •  ' + Math.round(this.speed * 3.6) + ' KM/H', turboLabel);
      }
      return this.position;
    },
    updateVisuals(time, center) {
      const focus = center || this.position;
      sky.update(time, focus);
      const dt = lastVisualTime ? THREE.MathUtils.clamp(time - lastVisualTime, 0, 0.05) : 0;
      lastVisualTime = time;
      const p = flakeGeo.attributes.position.array;
      for (let i = 0; i < flakeCount; i++) {
        p[i * 3 + 1] -= dt * 7;
        p[i * 3] += Math.sin(time * 0.4 + i) * dt * 0.25;
        if (p[i * 3 + 1] < focus.y - 3) {
          p[i * 3] = focus.x + (Math.random() - 0.5) * 70;
          p[i * 3 + 1] = focus.y + 20 + Math.random() * 30;
          p[i * 3 + 2] = focus.z - Math.random() * 110;
        }
      }
      flakeGeo.attributes.position.needsUpdate = true;
    }
  };
  return api;
}

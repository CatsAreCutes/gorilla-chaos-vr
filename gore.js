import * as THREE from 'three';

/* Blood spray, splatter marks on floor, table and walls, growing pools, and flying chunks.
   Everything is instanced, so it costs a handful of draw calls. */
export function createGore(scene, env) {
  const gore = { enabled: true };
  const group = new THREE.Group();
  scene.add(group);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 0, 1), _qr = new THREE.Quaternion(), _n = new THREE.Vector3();
  const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

  /* ----- splatter textures ----- */
  function splatTexture(seed) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    let a = seed * 9301 + 49297;
    const r = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 46);
    g.addColorStop(0, 'rgba(120,6,6,1)'); g.addColorStop(0.8, 'rgba(95,4,4,.95)'); g.addColorStop(1, 'rgba(70,2,2,0)');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 30 + r() * 8, 0, 7); x.fill();
    for (let i = 0; i < 9; i++) {                       // lobes
      const ang = r() * 6.283, d = 22 + r() * 18;
      x.fillStyle = 'rgba(105,5,5,.95)'; x.beginPath();
      x.arc(64 + Math.cos(ang) * d, 64 + Math.sin(ang) * d, 5 + r() * 9, 0, 7); x.fill();
    }
    for (let i = 0; i < 26; i++) {                      // droplets and streaks
      const ang = r() * 6.283, d = 34 + r() * 26, rad = 1 + r() * 3.2;
      x.fillStyle = 'rgba(110,5,5,.9)'; x.beginPath();
      x.ellipse(64 + Math.cos(ang) * d, 64 + Math.sin(ang) * d, rad * (1 + r()), rad, ang, 0, 7); x.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const decalMat = tex => new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0.1,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
  });
  const CAP = 140;
  const decals = [0, 1, 2].map(i => {
    const mesh = new THREE.InstancedMesh(planeGeo, decalMat(splatTexture(i + 3)), CAP);
    mesh.frustumCulled = false;
    for (let k = 0; k < CAP; k++) mesh.setMatrixAt(k, HIDE);
    group.add(mesh);
    return { mesh, n: 0 };
  });
  function addDecal(pos, normal, size) {
    const d = decals[(Math.random() * decals.length) | 0];
    _qr.setFromUnitVectors(_up, normal);
    _q.setFromAxisAngle(_up, Math.random() * 6.283);
    _qr.multiply(_q);
    _p.copy(pos).addScaledVector(normal, 0.004 + Math.random() * 0.004);
    _s.set(size, size, 1);
    _m.compose(_p, _qr, _s);
    d.mesh.setMatrixAt(d.n % CAP, _m); d.n++;
    d.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ----- pools ----- */
  const POOLS = 24;
  const poolMesh = new THREE.InstancedMesh(planeGeo, decalMat(splatTexture(11)), POOLS);
  poolMesh.frustumCulled = false;
  for (let k = 0; k < POOLS; k++) poolMesh.setMatrixAt(k, HIDE);
  group.add(poolMesh);
  const pools = []; let poolN = 0;
  gore.pool = (pos, size) => {
    if (!gore.enabled) return;
    pools.push({ k: poolN++ % POOLS, x: pos.x, z: pos.z, y: pos.y + 0.006, t: 0, size, rot: Math.random() * 6.283 });
  };

  /* ----- droplets ----- */
  const ND = 560;
  const dropMat = new THREE.MeshStandardMaterial({ color: '#8a0b0b', roughness: 0.2, metalness: 0.1, emissive: '#3a0000', emissiveIntensity: 0.5 });
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.013, 0), dropMat, ND);
  drops.frustumCulled = false;
  for (let k = 0; k < ND; k++) drops.setMatrixAt(k, HIDE);
  group.add(drops);
  const dp = new Float32Array(ND * 3), dv = new Float32Array(ND * 3), dl = new Float32Array(ND), ds = new Float32Array(ND);
  let dn = 0;
  function spawnDrop(p, vx, vy, vz, life) {
    const k = dn++ % ND;
    dp[k * 3] = p.x; dp[k * 3 + 1] = p.y; dp[k * 3 + 2] = p.z;
    dv[k * 3] = vx; dv[k * 3 + 1] = vy; dv[k * 3 + 2] = vz;
    dl[k] = life; ds[k] = 0.6 + Math.random() * 1.4;
  }

  /* ----- chunks ----- */
  const NG = 64;
  const gibMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.05 });
  const gibs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), gibMat, NG);
  gibs.frustumCulled = false;
  const gibCols = ['#7d0f14', '#9a1a20', '#b3414a', '#5e0b0e', '#d9c9b8', '#8a2a2e'];
  for (let k = 0; k < NG; k++) { gibs.setMatrixAt(k, HIDE); gibs.setColorAt(k, new THREE.Color(gibCols[k % gibCols.length])); }
  group.add(gibs);
  const gp = new Float32Array(NG * 3), gv = new Float32Array(NG * 3), gsz = new Float32Array(NG * 3);
  const grot = new Float32Array(NG * 3), gw = new Float32Array(NG * 3), gst = new Uint8Array(NG);
  let gn = 0;

  /* ----- surfaces ----- */
  function surfaceHit(p, d) {
    let best = Infinity, nx = 0, ny = 0, nz = 0;
    const tryPlane = (t, x, y, z) => { if (t > 0.001 && t < best) { best = t; nx = x; ny = y; nz = z; } };
    if (d.y < -0.001) tryPlane(-p.y / d.y, 0, 1, 0);
    if (d.y < -0.001) {
      const t = (env.tableTop - p.y) / d.y;
      if (t > 0 && p.y > env.tableTop) {
        const x = p.x + d.x * t, z = p.z + d.z * t;
        if (Math.hypot(x, z) < env.tableR) tryPlane(t, 0, 1, 0);
      }
    }
    if (d.x > 0.001) tryPlane((env.half - p.x) / d.x, -1, 0, 0);
    if (d.x < -0.001) tryPlane((-env.half - p.x) / d.x, 1, 0, 0);
    if (d.z > 0.001) tryPlane((env.half - p.z) / d.z, 0, 0, -1);
    if (d.z < -0.001) tryPlane((-env.half - p.z) / d.z, 0, 0, 1);
    if (best === Infinity) return null;
    const y = p.y + d.y * best;
    if (y > env.height) return null;
    return { t: best, point: new THREE.Vector3(p.x + d.x * best, y, p.z + d.z * best), normal: new THREE.Vector3(nx, ny, nz) };
  }

  /* A bullet hit. point = where it hit, dir = the way the bullet was travelling. */
  gore.hit = (point, dir, power = 1) => {
    if (!gore.enabled) return;
    const d = dir.clone().normalize();
    // main spray goes with the bullet, a smaller mist comes back toward the shooter
    for (let i = 0; i < 300 * power; i++) {
      const back = i % 4 === 0;
      const sp = back ? 1 + Math.random() * 2.2 : 2 + Math.random() * 6;
      const spread = back ? 1.4 : 0.9;
      const sx = (back ? -d.x : d.x) + (Math.random() - 0.5) * spread;
      const sy = (back ? -d.y : d.y) + (Math.random() - 0.3) * spread;
      const sz = (back ? -d.z : d.z) + (Math.random() - 0.5) * spread;
      spawnDrop(point, sx * sp, sy * sp, sz * sp, 2.5 + Math.random() * 1.5);
    }
    // a big splatter on whatever is behind the victim, and a few more nearby
    const hit = surfaceHit(point, d);
    if (hit) {
      addDecal(hit.point, hit.normal, 1.1 + Math.random() * 0.8);
      for (let i = 0; i < 4; i++) {
        const dd = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)).normalize();
        const h2 = surfaceHit(point, dd);
        if (h2) addDecal(h2.point, h2.normal, 0.25 + Math.random() * 0.5);
      }
    }
    for (let i = 0; i < 9 * power; i++) {
      const k = gn++ % NG;
      gp[k * 3] = point.x; gp[k * 3 + 1] = point.y; gp[k * 3 + 2] = point.z;
      const sp = 2 + Math.random() * 4;
      gv[k * 3] = d.x * sp + (Math.random() - 0.5) * 3; gv[k * 3 + 1] = d.y * sp + 1.5 + Math.random() * 2.5; gv[k * 3 + 2] = d.z * sp + (Math.random() - 0.5) * 3;
      const sz = 0.025 + Math.random() * 0.05;
      gsz[k * 3] = sz * (0.7 + Math.random()); gsz[k * 3 + 1] = sz * (0.7 + Math.random()); gsz[k * 3 + 2] = sz * (0.7 + Math.random());
      for (let a = 0; a < 3; a++) { grot[k * 3 + a] = Math.random() * 6; gw[k * 3 + a] = (Math.random() - 0.5) * 18; }
      gst[k] = 1;
    }
  };

  gore.clear = () => {
    for (const d of decals) { for (let k = 0; k < CAP; k++) d.mesh.setMatrixAt(k, HIDE); d.mesh.instanceMatrix.needsUpdate = true; d.n = 0; }
    for (let k = 0; k < POOLS; k++) poolMesh.setMatrixAt(k, HIDE);
    poolMesh.instanceMatrix.needsUpdate = true; pools.length = 0; poolN = 0;
    dl.fill(0); gst.fill(0);
    for (let k = 0; k < ND; k++) drops.setMatrixAt(k, HIDE);
    for (let k = 0; k < NG; k++) gibs.setMatrixAt(k, HIDE);
    drops.instanceMatrix.needsUpdate = true; gibs.instanceMatrix.needsUpdate = true;
  };

  const _e = new THREE.Euler(), _gp = new THREE.Vector3();
  let splatCool = 0;
  gore.update = dt => {
    splatCool -= dt;
    let any = false;
    for (let k = 0; k < ND; k++) {
      if (dl[k] <= 0) continue;
      any = true;
      const i = k * 3, py = dp[i + 1];
      dv[i + 1] -= 9.8 * dt;
      dp[i] += dv[i] * dt; dp[i + 1] += dv[i + 1] * dt; dp[i + 2] += dv[i + 2] * dt;
      dl[k] -= dt;
      let kill = false;
      const x = dp[i], y = dp[i + 1], z = dp[i + 2];
      if (y <= 0.01) { _p.set(x, 0.01, z); _n.set(0, 1, 0); if (Math.random() < 0.55) addDecal(_p, _n, 0.04 + Math.random() * 0.14); kill = true; }
      else if (py > env.tableTop && y <= env.tableTop && Math.hypot(x, z) < env.tableR) { _p.set(x, env.tableTop, z); _n.set(0, 1, 0); if (Math.random() < 0.55) addDecal(_p, _n, 0.04 + Math.random() * 0.12); kill = true; }
      else if (Math.abs(x) >= env.half - 0.02) { _p.set(Math.sign(x) * (env.half - 0.02), y, z); _n.set(-Math.sign(x), 0, 0); if (Math.random() < 0.6) addDecal(_p, _n, 0.05 + Math.random() * 0.14); kill = true; }
      else if (Math.abs(z) >= env.half - 0.02) { _p.set(x, y, Math.sign(z) * (env.half - 0.02)); _n.set(0, 0, -Math.sign(z)); if (Math.random() < 0.6) addDecal(_p, _n, 0.05 + Math.random() * 0.14); kill = true; }
      if (kill || dl[k] <= 0) { dl[k] = 0; drops.setMatrixAt(k, HIDE); continue; }
      _p.set(x, y, z); _s.setScalar(ds[k]); _m.compose(_p, _q.identity(), _s);
      drops.setMatrixAt(k, _m);
    }
    if (any) drops.instanceMatrix.needsUpdate = true;

    let gAny = false;
    for (let k = 0; k < NG; k++) {
      if (!gst[k]) continue;
      const i = k * 3;
      if (gst[k] === 1) {
        gAny = true;
        gv[i + 1] -= 9.8 * dt;
        gp[i] += gv[i] * dt; gp[i + 1] += gv[i + 1] * dt; gp[i + 2] += gv[i + 2] * dt;
        for (let a = 0; a < 3; a++) grot[i + a] += gw[i + a] * dt;
        const r = gsz[i + 1];
        let floor = r;
        if (Math.hypot(gp[i], gp[i + 2]) < env.tableR && gp[i + 1] > env.tableTop - 0.2) floor = env.tableTop + r;
        if (gp[i + 1] < floor) {
          gp[i + 1] = floor;
          if (Math.abs(gv[i + 1]) > 1) { gv[i + 1] *= -0.3; gv[i] *= 0.6; gv[i + 2] *= 0.6; for (let a = 0; a < 3; a++) gw[i + a] *= 0.5; if (splatCool <= 0) { _p.set(gp[i], floor - r + 0.01, gp[i + 2]); _n.set(0, 1, 0); addDecal(_p, _n, 0.12 + Math.random() * 0.22); splatCool = 0.05; } }
          else { gst[k] = 2; gv[i] = gv[i + 1] = gv[i + 2] = 0; }
        }
        if (Math.abs(gp[i]) > env.half - 0.1) { gp[i] = Math.sign(gp[i]) * (env.half - 0.1); gv[i] *= -0.3; }
        if (Math.abs(gp[i + 2]) > env.half - 0.1) { gp[i + 2] = Math.sign(gp[i + 2]) * (env.half - 0.1); gv[i + 2] *= -0.3; }
        if (Math.random() < 0.25) spawnDrop(_gp.set(gp[i], gp[i + 1], gp[i + 2]), gv[i] * 0.2, 0.3, gv[i + 2] * 0.2, 1.2);
      }
      _e.set(grot[i], grot[i + 1], grot[i + 2]);
      _p.set(gp[i], gp[i + 1], gp[i + 2]); _s.set(gsz[i], gsz[i + 1], gsz[i + 2]);
      gibs.setMatrixAt(k, _m.compose(_p, _q.setFromEuler(_e), _s));
    }
    if (gAny) gibs.instanceMatrix.needsUpdate = true;

    if (pools.length) {
      for (const pl of pools) {
        pl.t = Math.min(pl.t + dt, 5);
        const e = 1 - Math.pow(1 - pl.t / 5, 3);
        _p.set(pl.x, pl.y, pl.z);
        _qr.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        _q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), pl.rot);
        _qr.multiply(_q);
        _s.set(pl.size * (0.15 + 0.85 * e), pl.size * (0.15 + 0.85 * e), 1);
        poolMesh.setMatrixAt(pl.k, _m.compose(_p, _qr, _s));
      }
      poolMesh.instanceMatrix.needsUpdate = true;
    }
  };
  return gore;
}

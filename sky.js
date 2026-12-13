/* A night sky dome: gradient, twinkling stars, a moon and moving aurora ribbons. One shader, no textures. */
import * as THREE from 'three';

export function createSky({ aurora = 1, stars = 1, moon = true, top = '#050b24', bottom = '#17336b', auroraA = '#3dffa0', auroraB = '#b44bff' } = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uTop: { value: new THREE.Color(top) }, uBot: { value: new THREE.Color(bottom) },
      uA: { value: new THREE.Color(auroraA) }, uB: { value: new THREE.Color(auroraB) },
      uAurora: { value: aurora }, uStars: { value: stars }, uMoon: { value: moon ? 1 : 0 }
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 vD; uniform float uTime, uAurora, uStars, uMoon; uniform vec3 uTop, uBot, uA, uB;
      float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vD);
        float y = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(uBot, uTop, pow(clamp(y, 0.0, 1.0), 0.55));
        // stars
        vec3 g = floor(d * 140.0);
        float r = h(g);
        float tw = 0.6 + 0.4 * sin(uTime * (2.0 + r * 4.0) + r * 40.0);
        float s = step(0.9965, r) * tw * smoothstep(0.0, 0.25, d.y);
        col += vec3(0.9, 0.95, 1.0) * s * uStars;
        // aurora ribbons
        if (uAurora > 0.0 && d.y > 0.02) {
          float u = atan(d.x, d.z);
          float band = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float c = 0.28 + fi * 0.16 + 0.05 * sin(u * 2.0 + uTime * 0.25 + fi * 2.0);
            float w = 0.07 + 0.03 * sin(u * 3.0 - uTime * 0.2 + fi);
            float k = exp(-pow((d.y - c) / w, 2.0));
            float rays = 0.65 + 0.35 * sin(u * 24.0 + uTime * (0.6 + fi * 0.3) + sin(u * 5.0 + fi) * 3.0);
            band += k * rays * (0.9 - fi * 0.2);
          }
          vec3 ac = mix(uA, uB, smoothstep(0.2, 0.7, d.y + 0.15 * sin(u * 2.0 + uTime * 0.2)));
          col += ac * band * 0.85 * uAurora;
        }
        // moon
        if (uMoon > 0.5) {
          vec3 m = normalize(vec3(0.45, 0.52, -0.72));
          float dm = dot(d, m);
          col += vec3(1.0, 0.98, 0.9) * smoothstep(0.9988, 0.9993, dm) * 1.2;
          col += vec3(0.5, 0.6, 0.9) * pow(max(dm, 0.0), 90.0) * 0.5;
        }
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return {
    mesh, mat,
    update(time, center) { mat.uniforms.uTime.value = time; if (center) mesh.position.copy(center); }
  };
}

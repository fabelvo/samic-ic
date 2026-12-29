import * as THREE from 'three';
import { clamp, smooth } from './util.js';

const KEYS = [
  // elev, zenith, horizon, glow, sunLight, intensity, hemiSky, hemiGround, hemiI
  [-90, '#04091a', '#16284c', '#16284c', '#a8c4ff', 1.25, '#5876b8', '#16201c', 1.15],
  [-12, '#040a1c', '#14213f', '#2a2448', '#a8c4ff', 1.1, '#5876b8', '#16201c', 1.1],
  [-4, '#132650', '#5b4a72', '#d4603c', '#ff8a58', 0.25, '#6a6fa8', '#2a2018', 0.7],
  [3, '#2c5190', '#f29a62', '#ff8d3a', '#ff9a50', 2.2, '#a8b4e0', '#4a3420', 0.75],
  [13, '#3b72bb', '#f7c592', '#ffb45e', '#ffc184', 3.4, '#b9d0f0', '#5a4a2c', 0.8],
  [30, '#2f6fc8', '#b8d8f2', '#ffe2b0', '#ffedd2', 3.4, '#bcdcff', '#64603c', 0.95],
  [90, '#1f5fb8', '#bfdcf5', '#fff0d0', '#fff6e8', 3.6, '#c4e0ff', '#6a6844', 1.0],
];

const ca = new THREE.Color(), cb = new THREE.Color();
function mix(a, b, k) { return ca.set(a).lerp(cb.set(b), k).clone(); }

export function sunState(hour) {
  const a = ((hour - 6) / 12) * Math.PI;
  const sun = new THREE.Vector3(Math.cos(a), 1.2 * Math.sin(a), -0.55).normalize();
  const elev = THREE.MathUtils.radToDeg(Math.asin(sun.y));
  let i = 0;
  while (i < KEYS.length - 2 && elev > KEYS[i + 1][0]) i++;
  const A = KEYS[i], B = KEYS[i + 1];
  const k = clamp((elev - A[0]) / (B[0] - A[0]), 0, 1);
  const night = 1 - smooth(elev, -8, 6);
  const moon = new THREE.Vector3(-0.45 * Math.cos(a), Math.max(0.3, -Math.sin(a)), -0.75).normalize();
  const useMoon = elev < -3;
  return {
    sun, moon, elev, night,
    lightDir: useMoon ? moon : sun.clone().setY(Math.max(sun.y, 0.08)).normalize(),
    zenith: mix(A[1], B[1], k),
    horizon: mix(A[2], B[2], k),
    glow: mix(A[3], B[3], k),
    light: mix(A[4], B[4], k),
    intensity: THREE.MathUtils.lerp(A[5], B[5], k),
    hemiSky: mix(A[6], B[6], k),
    hemiGround: mix(A[7], B[7], k),
    hemiI: THREE.MathUtils.lerp(A[8], B[8], k),
  };
}

export function createSky() {
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uMoon: { value: new THREE.Vector3(0, 1, 0) },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uDisk: { value: 1 },
    uStar: { value: 1 },
    uHaze: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uSun, uMoon, uZenith, uHorizon, uGlow, uHaze;
      uniform float uNight, uTime, uDisk, uStar;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
        float sd = max(dot(d, uSun), 0.0);
        float day = 1.0 - uNight;
        col += uGlow * (pow(sd, 6.0) * 0.35 + pow(sd, 48.0) * 0.38) * (1.0 - h * 0.7) * (1.0 - uNight * 0.8);
        col += uGlow * vec3(1.0, 0.92, 0.82) * uDisk * smoothstep(0.99955, 0.99975, dot(d, uSun)) * 10.0 * step(-0.03, d.y);

        // sao + trăng
        if (uNight > 0.01) {
          vec2 sp = vec2(atan(d.z, d.x) * 190.0, d.y * 320.0);
          vec2 cell = floor(sp);
          float r = hash(cell);
          float star = step(0.992, r) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5));
          col += vec3(0.8, 0.86, 1.0) * star * uStar * uNight * smoothstep(0.02, 0.2, d.y) * (0.35 + 0.9 * hash(cell + 7.0)) * (0.75 + 0.25 * sin(uTime * 2.0 + r * 90.0));
          float md = dot(d, uMoon);
          float disk = smoothstep(0.99965, 0.99978, md);
          float crater = 0.75 + 0.25 * fbm(d.xy * 260.0);
          col = mix(col, vec3(1.9, 1.95, 2.0) * crater, disk * uNight * uDisk);
          col += vec3(0.18, 0.26, 0.45) * pow(max(md, 0.0), 220.0) * uNight;
        }

        // mây
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.14) * 1.15 + vec2(uTime * 0.004, uTime * 0.0015);
          float n = fbm(p + fbm(p * 0.6) * 0.8);
          float cov = smoothstep(0.5, 0.82, n) * smoothstep(0.0, 0.14, d.y);
          float n2 = fbm(p + uSun.xz * 0.12 + fbm(p * 0.6) * 0.8);
          float lit = clamp(0.6 + (n - n2) * 3.5, 0.0, 1.0);
          vec3 cloudLit = mix(vec3(1.0, 0.98, 0.96), uGlow * 1.35, smoothstep(0.55, 0.0, uSun.y));
          vec3 cloudDark = mix(uZenith, uHorizon, 0.55) * 0.82;
          vec3 cc = mix(cloudDark, cloudLit, lit * day);
          cc += uGlow * pow(sd, 10.0) * 0.8 * day;
          cc = mix(cc, mix(uZenith, uHorizon, 0.5) * 1.25, uNight);
          col = mix(col, cc, cov * (0.92 - uNight * 0.5));
        }
        col = mix(uHaze, col, smoothstep(0.0, 0.1, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return { dome, uniforms, material };
}

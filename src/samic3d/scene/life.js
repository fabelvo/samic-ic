// Tôm, bọt khí, tia nắng dưới nước, khói và tia lửa.
import * as THREE from 'three';
import { rng, dotTexture, tex, canvas } from './util.js';

function shrimpGeometry() {
  const pos = [], col = [];
  const c = new THREE.Color();
  const tri = (a, b, d, color) => {
    for (const v of [a, b, d]) { pos.push(v[0], v[1], v[2]); col.push(color.r, color.g, color.b); }
  };
  const center = (u) => [0.5 - u, 0.09 * Math.sin(u * Math.PI * 0.95) - 0.1 * u * u * u];
  const radius = (u) => (u < 0.3 ? 0.045 + (u / 0.3) * 0.055 : 0.1 * (1 - ((u - 0.3) / 0.7) * 0.8));
  const N = 18, R = 10;
  const ring = (i) => {
    const u = i / N, [x, y] = center(u), rr = radius(u) * (u > 0.35 && i % 2 ? 1.08 : 1);
    return Array.from({ length: R }, (_, k) => {
      const a = (k / R) * Math.PI * 2;
      return [x, y + Math.sin(a) * rr, Math.cos(a) * rr * 0.68];
    });
  };
  for (let i = 0; i < N; i++) {
    const A = ring(i), B = ring(i + 1);
    for (let k = 0; k < R; k++) {
      const j = (k + 1) % R;
      c.set(i > 6 && i % 2 ? '#8fa29a' : '#c2cfc4');
      if (k >= 1 && k <= 3) c.multiplyScalar(0.72);
      tri(A[k], B[k], A[j], c);
      tri(A[j], B[k], B[j], c);
    }
  }
  const [tx, ty] = center(1);
  c.set('#d98d5c');
  for (const z of [-0.09, -0.04, 0.04, 0.09]) tri([tx + 0.03, ty, z * 0.2], [tx - 0.13, ty - 0.03, z], [tx - 0.11, ty + 0.01, z * 0.35], c);
  c.set('#b9674a');
  tri([0.47, 0.09, 0], [0.68, 0.13, 0], [0.45, 0.06, 0], c);
  for (const s of [-1, 1]) {
    c.set('#c46d4c');
    tri([0.48, 0.03, s * 0.03], [0.05, 0.19, s * 0.33], [0.47, 0.022, s * 0.034], c);
    tri([0.48, 0.02, s * 0.03], [0.82, -0.04, s * 0.2], [0.47, 0.012, s * 0.032], c);
    c.set('#aab8ae');
    for (let i = 0; i < 5; i++) {
      const x = 0.3 - i * 0.09;
      tri([x, -0.04, s * 0.04], [x - 0.03, -0.17, s * 0.09], [x - 0.025, -0.04, s * 0.04], c);
    }
    c.set('#050505');
    const e = [0.45, 0.07, s * 0.055];
    tri([e[0] + 0.028, e[1], e[2]], [e[0], e[1] + 0.028, e[2] + s * 0.01], [e[0] - 0.028, e[1], e[2]], c);
    tri([e[0] + 0.028, e[1], e[2]], [e[0] - 0.028, e[1], e[2]], [e[0], e[1] - 0.028, e[2] + s * 0.01], c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createLife() {
  const group = new THREE.Group();
  const under = new THREE.Group();
  group.add(under);
  const r = rng(202);
  const time = { value: 0 };

  const COUNT = 240;
  const geo = shrimpGeometry();
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(COUNT).map(() => r() * 6.28), 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, emissive: '#2a3a30', emissiveIntensity: 0.55 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = 'uniform float uT;\nattribute float aPhase;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float tail = smoothstep(0.2, -0.55, position.x);
      transformed.y += sin(uT * 7.0 + aPhase + position.x * 5.0) * tail * 0.055;
      transformed.z += sin(uT * 5.0 + aPhase) * tail * 0.03;`,
    );
  };
  const shrimp = new THREE.InstancedMesh(geo, mat, COUNT);
  shrimp.frustumCulled = false;
  const swim = Array.from({ length: COUNT }, (_, i) => {
    const near = i < 90; // bầy gần máy quay dưới nước
    return {
      cx: near ? (r() - 0.5) * 7 + 1 : (r() - 0.5) * 28,
      cz: near ? (r() - 0.5) * 6 + 1.5 : (r() - 0.5) * 17,
      y: -1.45 + Math.pow(r(), 1.6) * 0.95,
      rad: 0.4 + r() * 2.2,
      sp: (0.12 + r() * 0.3) * (r() > 0.5 ? 1 : -1),
      ph: r() * 6.28,
      s: 0.2 + r() * 0.14,
    };
  });
  under.add(shrimp);
  const d = new THREE.Object3D();

  // bọt khí
  const map = dotTexture(0.55, 1);
  const BUB = 1400;
  const bpos = new Float32Array(BUB * 3);
  const bdata = Array.from({ length: BUB }, (_, i) => {
    const line = i % 2;
    const xs = line ? [-8, -4.6, -1.2, 2.2, 5.6, 9] : [-9, -5.6, -2.2, 1.2, 4.6, 8];
    return { line, x: xs[Math.floor(r() * 6)] + (r() - 0.5) * 0.7, z: (line ? 6.5 : -6.5) + (line ? -1 : 1) * r() * 2.6, ph: r(), sp: 0.4 + r() * 0.8, depth: 0.3 + r() * 0.9 };
  });
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({ size: 0.07, map, transparent: true, opacity: 0.75, depthWrite: false, color: '#dff5ee' }));
  bubbles.frustumCulled = false;
  under.add(bubbles);

  // hạt lơ lửng
  const SN = 1500;
  const snow = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    snow[i * 3] = (r() - 0.5) * 30;
    snow[i * 3 + 1] = -1.55 + r() * 1.45;
    snow[i * 3 + 2] = (r() - 0.5) * 20;
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(snow, 3));
  const motes = new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 0.018, map, transparent: true, opacity: 0.45, depthWrite: false, color: '#b9c79a' }));
  under.add(motes);

  // tia nắng
  const rayTex = tex(canvas(64, 256, (g) => {
    for (let x = 0; x < 64; x++) {
      const a = Math.pow(Math.sin((x / 63) * Math.PI), 3);
      const grd = g.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, `rgba(255,255,255,${a})`);
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(x, 0, 1, 256);
    }
  }));
  const rayMat = new THREE.MeshBasicMaterial({ map: rayTex, color: '#a8e6c8', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rays = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25 + r() * 0.7, 1.9), rayMat);
    m.position.set((r() - 0.5) * 16, -0.8, (r() - 0.5) * 10);
    m.rotation.set(0, r() * 3.14, 0.22);
    under.add(m);
    rays.push(m);
  }

  // khói (cháy cuộn dây) và tia lửa (rơ-le, cáp đứt)
  const smokeMap = dotTexture(0, 1);
  const smoke = Array.from({ length: 36 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, color: '#2d2f31', transparent: true, opacity: 0, depthWrite: false }));
    s.userData.ph = i / 36;
    group.add(s);
    return s;
  });
  const SP = 90;
  const spos = new Float32Array(SP * 3);
  const spk = new THREE.BufferGeometry();
  spk.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const sparks = new THREE.Points(spk, new THREE.PointsMaterial({ size: 0.07, map: dotTexture(0, 0.8), color: new THREE.Color(8, 4, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  group.add(sparks);

  function update(t, run, fault, cabinetRelay) {
    time.value = t;
    if (under.visible) {
      for (let i = 0; i < COUNT; i++) {
        const s = swim[i];
        const a = t * s.sp + s.ph;
        d.position.set(s.cx + Math.cos(a) * s.rad, s.y + Math.sin(t * 0.7 + s.ph) * 0.07, s.cz + Math.sin(a) * s.rad * 0.7);
        const vx = -Math.sin(a) * s.rad * Math.sign(s.sp), vz = Math.cos(a) * s.rad * 0.7 * Math.sign(s.sp);
        d.rotation.set(0, Math.atan2(-vz, vx), Math.sin(t + s.ph) * 0.08);
        d.scale.setScalar(s.s);
        d.updateMatrix();
        shrimp.setMatrixAt(i, d.matrix);
      }
      shrimp.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < BUB; i++) {
        const b = bdata[i];
        const k = (t * b.sp + b.ph) % 1;
        const on = run[b.line];
        bpos[i * 3] = b.x + Math.sin(t * 3 + i) * 0.05;
        bpos[i * 3 + 1] = on ? -b.depth * (1 - k) - 0.02 : -50;
        bpos[i * 3 + 2] = b.z + (b.line ? -1 : 1) * k * 0.9;
      }
      bgeo.attributes.position.needsUpdate = true;
      motes.position.x = Math.sin(t * 0.15) * 0.6;
      rays.forEach((m, i) => { m.position.x += Math.sin(t * 0.4 + i) * 0.0015; m.scale.x = 0.8 + Math.sin(t * 0.8 + i * 2) * 0.3; });
    }
    for (const s of smoke) {
      const k = (t * 0.35 + s.userData.ph) % 1;
      s.position.set(-12.12 + Math.sin(k * 6 + s.userData.ph * 20) * 0.2 * k + k * 1.1, 0.75 + k * 2.6, -6.5 + Math.cos(k * 5 + s.userData.ph * 30) * 0.2 * k);
      s.scale.setScalar(0.25 + k * 1.3);
      s.material.opacity = fault === 'F2' ? Math.sin(k * Math.PI) * 0.65 : 0;
      s.visible = fault === 'F2';
    }
    sparks.visible = fault === 'F5' || fault === 'E1';
    if (sparks.visible) {
      const origin = fault === 'F5' ? cabinetRelay : [6.75, 0.1, 13.65];
      for (let i = 0; i < SP; i++) {
        const k = (t * (1.3 + (i % 7) * 0.13) + i * 0.618) % 1;
        const burst = Math.sin(Math.floor(t * 3 + i * 0.01) * 91.7) > -0.3;
        const a = i * 2.4, v = 0.25 + (i % 5) * 0.09;
        spos[i * 3] = origin[0] + Math.cos(a) * v * k;
        spos[i * 3 + 1] = burst ? origin[1] + Math.abs(Math.sin(a * 1.7)) * v * k - k * k * 0.45 : -50;
        spos[i * 3 + 2] = origin[2] + Math.sin(a) * v * k;
      }
      spk.attributes.position.needsUpdate = true;
    }
  }

  return { group, under, update };
}

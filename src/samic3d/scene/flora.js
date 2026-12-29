import * as THREE from 'three';
import { POND, GROUND_Y, DIKE_Y, ringPath, merge, tex, canvas, rng } from './util.js';
import { NEIGHBORS } from './land.js';

const wind = { value: 0 };

function sway(material, amount) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.53;
      #else
        float ph = 0.0;
      #endif
      float k = clamp(length(position.xz) * ${amount.radial.toFixed(3)} + max(position.y, 0.0) * ${amount.up.toFixed(3)}, 0.0, 1.0);
      transformed.x += sin(uWind * 1.3 + ph) * k * ${amount.amp.toFixed(3)} + sin(uWind * 4.1 + ph + position.z * 3.0) * k * ${(amount.amp * 0.18).toFixed(3)};
      transformed.y += sin(uWind * 2.1 + ph + position.x * 2.0) * k * ${(amount.amp * 0.35).toFixed(3)};`,
    );
  };
  return material;
}

// tàu dừa: sống lá + hai hàng lá chét, hướng theo +x
function frondGeometry(len, leaflets, droop, leafLen, width) {
  const pos = [], col = [];
  const green = new THREE.Color(), r = rng(leaflets);
  const spine = (t) => new THREE.Vector3(t * len * (1 - 0.12 * t * t), Math.sin(t * Math.PI * 0.55) * len * 0.22 - t * t * len * droop, 0);
  const tri = (a, b, c, color) => {
    for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); col.push(color.r, color.g, color.b); }
  };
  for (let i = 0; i < 14; i++) {
    const a = spine(i / 14), b = spine((i + 1) / 14);
    const w = 0.05 * (1 - i / 15);
    const up = new THREE.Vector3(0, 0, w);
    green.set('#8a8a3a');
    tri(a.clone().add(up), b.clone().add(up), a.clone().sub(up), green);
    tri(a.clone().sub(up), b.clone().add(up), b.clone().sub(up), green);
  }
  for (let i = 1; i <= leaflets; i++) {
    const t = i / (leaflets + 1);
    const a = spine(t), b = spine(t + width / len);
    const l = leafLen * Math.sin(Math.PI * (t * 0.85 + 0.1));
    for (const side of [-1, 1]) {
      const tip = a.clone().add(new THREE.Vector3(l * 0.5, -l * (0.25 + r() * 0.2), side * l * 0.82));
      green.setHSL(0.24 + r() * 0.04, 0.55 + r() * 0.15, 0.17 + r() * 0.1 + t * 0.05);
      tri(a, b, tip, green);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function instanced(geo, mat, matrices, { cast = true, receive = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.computeBoundingSphere();
  return m;
}

const dummy = new THREE.Object3D();
const matrixOf = (x, y, z, rx, ry, rz, s) => {
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz, 'YXZ');
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  return dummy.matrix.clone();
};

export function insidePond(x, z, margin) {
  const all = [{ x: 0, z: 0, ...POND, m: margin + 3 }, ...NEIGHBORS.map((n) => ({ ...n, m: margin }))];
  return all.some((p) => Math.abs(x - p.x) < p.hx + p.m && Math.abs(z - p.z) < p.hz + p.m);
}

export function createFlora() {
  const group = new THREE.Group();
  const r = rng(77);

  /* ---------- dừa ---------- */
  const palms = [
    [-30, -8], [-29, -20], [-26, -27], [-31, 6], [-28, 20], [-19, 26], [-10, -24], [-3, -27], [6, -25],
    [15, -27], [27, -22], [31, -30], [30, -12], [33, 12], [30, 3], [-33, -16], [-37, -30], [9, -32],
    [-75, -22], [-78, 14], [78, -30], [80, 10], [20, -63], [-40, -62], [-48, 22], [31, 24], [-30, 62],
    [34, 60], [0, -66], [62, 18], [45, -66], [-66, -48],
  ];
  const bark = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
  const fronds = [];
  const trunks = [];
  const nuts = [];
  for (const [px, pz] of palms) {
    const h = 6.5 + r() * 4;
    const lean = new THREE.Vector2(r() - 0.5, r() - 0.5).multiplyScalar(3.4);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(px, GROUND_Y - 0.2, pz),
      new THREE.Vector3(px + lean.x * 0.2, h * 0.6, pz + lean.y * 0.2),
      new THREE.Vector3(px + lean.x, h, pz + lean.y),
    );
    const seg = 34, radial = 9;
    const g = new THREE.TubeGeometry(curve, seg, 0.2, radial, false);
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const ring = Math.floor(i / (radial + 1));
      const t = ring / seg;
      const center = curve.getPointAt(Math.min(t, 1));
      const k = (1.45 - t * 0.75) * (ring % 2 ? 1.12 : 0.93);
      p.setXYZ(i, center.x + (p.getX(i) - center.x) * k, p.getY(i), center.z + (p.getZ(i) - center.z) * k);
      c.set(ring % 2 ? '#7d6a4e' : '#4f412f').toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    trunks.push(g);
    const top = curve.getPointAt(1);
    const count = 15;
    for (let i = 0; i < count; i++) {
      const up = i < 4 ? 0.75 + r() * 0.3 : -0.15 + r() * 0.5;
      fronds.push(matrixOf(top.x, top.y, top.z, 0, (i / count) * Math.PI * 2 + r() * 0.4, up, 0.9 + r() * 0.3));
    }
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28;
      nuts.push(matrixOf(top.x + Math.cos(a) * 0.28, top.y - 0.3 - r() * 0.2, top.z + Math.sin(a) * 0.28, 0, 0, 0, 0.8 + r() * 0.3));
    }
  }
  const trunkMesh = new THREE.Mesh(merge(trunks), bark);
  trunkMesh.castShadow = true;
  group.add(trunkMesh);
  const leafMat = sway(new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true, side: THREE.DoubleSide }), { radial: 0.28, up: 0, amp: 0.2 });
  group.add(instanced(frondGeometry(4.2, 40, 0.42, 1.05, 0.14), leafMat, fronds));
  group.add(instanced(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshStandardMaterial({ color: '#6f7a22', roughness: 0.6 }), nuts));

  /* ---------- dừa nước ---------- */
  const nipa = [];
  const clumps = [];
  for (let x = -95; x < 95; x += 3.1) clumps.push([x + r() * 2, -62 - r() * 4 - Math.sin(x * 0.07) * 4]);
  for (let z = -52; z < 62; z += 3.6) { clumps.push([-78 - r() * 4, z]); clumps.push([78 + r() * 5, z]); }
  clumps.push([-28, -13], [-27.5, 12], [27.5, -17], [-30, -2], [29, 20]);
  for (const [cx, cz] of clumps) {
    if (insidePond(cx, cz, 2)) continue;
    const n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) nipa.push(matrixOf(cx + r() - 0.5, GROUND_Y - 0.2, cz + r() - 0.5, 0, r() * 6.28, 0.85 + r() * 0.55, 0.55 + r() * 0.45));
  }
  group.add(instanced(frondGeometry(3.8, 22, 0.14, 0.7, 0.2), leafMat, nipa, { cast: false }));

  /* ---------- chuối ---------- */
  const banana = [], stems = [];
  for (const [bx, bz] of [[-27, -17], [-25, -23], [-27, 3], [26, -24], [-24, 23], [28, -5], [-30, 13]]) {
    for (let k = 0; k < 3; k++) {
      const x = bx + r() * 2 - 1, z = bz + r() * 2 - 1, h = 1.5 + r() * 1.1;
      stems.push(matrixOf(x, GROUND_Y + h / 2, z, 0, 0, 0, 1).scale(new THREE.Vector3(1, h, 1)));
      for (let i = 0; i < 7; i++) banana.push(matrixOf(x, GROUND_Y + h, z, 0, r() * 6.28, -0.2 + r() * 1.2, 0.7 + r() * 0.5));
    }
  }
  const leaf = new THREE.PlaneGeometry(2.1, 0.66, 12, 2);
  leaf.rotateX(-Math.PI / 2);
  leaf.translate(1.15, 0, 0);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const t = lp.getX(i) / 2.2;
    lp.setZ(i, lp.getZ(i) * Math.max(0.08, Math.sin(Math.PI * Math.min(t * 0.92 + 0.06, 1))));
    lp.setY(i, Math.sin(t * 2.2) * 0.45 - t * t * 0.6 + Math.abs(lp.getZ(i)) * 0.35);
  }
  leaf.computeVertexNormals();
  group.add(instanced(leaf, sway(new THREE.MeshStandardMaterial({ color: '#4f8a24', roughness: 0.6, side: THREE.DoubleSide }), { radial: 0.4, up: 0, amp: 0.1 }), banana));
  group.add(instanced(new THREE.CylinderGeometry(0.07, 0.12, 1, 8), new THREE.MeshStandardMaterial({ color: '#7f8f45', roughness: 0.9 }), stems));

  /* ---------- cỏ ---------- */
  const tuftTex = tex(canvas(128, 128, (g) => {
    const rr = rng(4);
    for (let i = 0; i < 46; i++) {
      const x = 24 + rr() * 80, tip = x + (rr() - 0.5) * 70, h = 40 + rr() * 85;
      g.strokeStyle = `hsl(${66 + rr() * 34},${45 + rr() * 20}%,${24 + rr() * 26}%)`;
      g.lineWidth = 1.5 + rr() * 2.4;
      g.beginPath();
      g.moveTo(x, 130);
      g.quadraticCurveTo(x, 130 - h * 0.6, tip, 128 - h);
      g.stroke();
    }
  }));
  const blade = new THREE.PlaneGeometry(0.62, 0.42);
  blade.translate(0, 0.19, 0);
  const tuft = merge([blade.clone(), blade.clone().rotateY(Math.PI / 3), blade.clone().rotateY((Math.PI * 2) / 3)]);
  const nrm = tuft.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  const grassMat = sway(new THREE.MeshStandardMaterial({ map: tuftTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }), { radial: 0, up: 2.4, amp: 0.06 });
  // giữ pháp tuyến hướng lên cho cả mặt sau
  const prev = grassMat.onBeforeCompile;
  grassMat.onBeforeCompile = (s) => {
    prev(s);
    s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
  };

  const grass = [];
  const path = ringPath(POND, 14, 40);
  for (let i = 0; i < 3600; i++) {
    const p = path[Math.floor(r() * path.length)];
    const q = r();
    const d = q < 0.16 ? 1.4 + r() * 0.5 : 3.7 + r() * 1.9;
    const y = d < 3.7 ? DIKE_Y - 0.03 : d < 4.4 ? DIKE_Y - 0.06 : THREE.MathUtils.lerp(DIKE_Y - 0.06, GROUND_Y, (d - 4.4) / 1.2);
    const jx = (r() - 0.5) * 1.2, jz = (r() - 0.5) * 1.2;
    const x = p.x + p.nx * d + (p.nx === 0 || Math.abs(p.nx) < 0.3 ? jx : 0);
    const z = p.z + p.nz * d + (p.nz === 0 || Math.abs(p.nz) < 0.3 ? jz : 0);
    grass.push(matrixOf(x, y - 0.03, z, 0, r() * 6.28, 0, d < 2 ? 0.45 + r() * 0.3 : 0.6 + r() * 0.8));
  }
  for (let i = 0; i < 7000; i++) {
    const x = (r() - 0.5) * 100, z = (r() - 0.5) * 90;
    const inMain = Math.abs(x) < POND.hx + 5.5 && Math.abs(z) < POND.hz + 5.5;
    if (inMain || NEIGHBORS.some((n) => Math.abs(x - n.x) < n.hx + 2.7 && Math.abs(z - n.z) < n.hz + 2.7)) continue;
    grass.push(matrixOf(x, GROUND_Y - 0.03, z, 0, r() * 6.28, 0, 0.7 + r() * 1.1));
  }
  const grassMesh = instanced(tuft, grassMat, grass, { cast: false, receive: true });
  grassMesh.layers.set(1); // không vẽ vào ảnh phản chiếu
  group.add(grassMesh);

  /* ---------- rặng cây xa ---------- */
  const crown = (seed) => tex(canvas(256, 256, (g) => {
    const rr = rng(seed);
    g.fillStyle = '#3a2e1f';
    g.fillRect(122, 150, 12, 106);
    for (let i = 0; i < 2600; i++) {
      const a = rr() * 6.28, q = Math.sqrt(rr());
      const x = 128 + Math.cos(a) * q * (96 + 22 * Math.sin(a * 5 + seed));
      const y = 122 + Math.sin(a) * q * (92 + 18 * Math.sin(a * 7 + seed));
      const light = 13 + (1 - y / 256) * 26 + rr() * 9;
      g.fillStyle = `hsl(${82 + rr() * 34},${38 + rr() * 22}%,${light}%)`;
      g.beginPath();
      g.ellipse(x, y, 3 + rr() * 6, 2 + rr() * 3, rr() * 3.14, 0, 6.29);
      g.fill();
    }
  }));
  const card = new THREE.PlaneGeometry(2, 2);
  card.translate(0, 0.9, 0);
  const cross = merge([card.clone(), card.clone().rotateY(Math.PI / 2)]);
  const cn = cross.attributes.normal;
  for (let i = 0; i < cn.count; i++) cn.setXYZ(i, 0, 1, 0);
  for (const [seed, count] of [[55, 800], [91, 800]]) {
    const treeMat = new THREE.MeshStandardMaterial({ map: crown(seed), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    treeMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    };
    const trees = [];
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2, rad = 88 + Math.sqrt(r()) * 130;
      const s = 2.2 + r() * 3;
      dummy.position.set(Math.cos(a) * rad, GROUND_Y - 0.2, Math.sin(a) * rad);
      dummy.rotation.set(0, r() * 6.28, 0);
      dummy.scale.set(s * (0.85 + r() * 0.3), s * (0.8 + r() * 0.55), s);
      dummy.updateMatrix();
      trees.push(dummy.matrix.clone());
    }
    group.add(instanced(cross, treeMat, trees, { cast: false }));
  }

  /* ---------- cò ---------- */
  const birds = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: '#f4f4ee', roughness: 0.8, side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0.2, 0, 0, -0.12, 0, 0, 0.02, 0, 0.6, 0.02, 0, 0.6, -0.12, 0, 0, -0.14, 0, 0.62, 0.02, 0, 0.6, -0.14, 0, 0.62, -0.2, 0, 1.15], 3));
  wing.computeVertexNormals();
  const body = merge([
    new THREE.SphereGeometry(0.08, 8, 6).scale(3, 0.8, 0.8),
    new THREE.ConeGeometry(0.035, 0.42, 6).rotateZ(-Math.PI / 2).translate(0.4, 0.03, 0),
  ]);
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Group();
    const l = new THREE.Mesh(wing, birdMat), rr2 = new THREE.Mesh(wing, birdMat);
    rr2.scale.z = -1;
    bird.add(new THREE.Mesh(body, birdMat), l, rr2);
    bird.userData = { l, r: rr2, phase: r() * 6.28, rad: 26 + r() * 22, h: 11 + r() * 8, speed: 0.07 + r() * 0.03, off: i * 0.13 + r() * 0.1 };
    group.add(bird);
    birds.push(bird);
  }

  function update(t, night) {
    wind.value = t;
    for (const b of birds) {
      const u = b.userData;
      b.visible = night < 0.5;
      const a = t * u.speed + u.off;
      b.position.set(Math.cos(a) * u.rad - 8, u.h * 0.75 + Math.sin(t * 0.6 + u.phase), Math.sin(a) * u.rad * 0.7 - 18);
      b.rotation.y = -a - Math.PI / 2;
      const flap = Math.sin(t * 6 + u.phase) * 0.55;
      u.l.rotation.x = -flap;
      u.r.rotation.x = flap;
    }
  }
  return { group, update };
}

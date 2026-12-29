import * as THREE from 'three';
import {
  POND, GROUND_Y, DIKE_Y, ringPath, sweep, noiseTexture, normalTexture, tex, canvas, std, mesh, rng, dotTexture, mergeStatic,
} from './util.js';

export const NEIGHBORS = [
  { x: -52, z: -2, hx: 19, hz: 15, r: 6 },
  { x: 54, z: -8, hx: 18, hz: 16, r: 6 },
  { x: -18, z: -45, hx: 25, hz: 11, r: 6 },
  { x: 36, z: -46, hx: 20, hz: 11, r: 6 },
  { x: -6, z: 50, hx: 28, hz: 14, r: 6 },
  { x: 58, z: 36, hx: 17, hz: 14, r: 6 },
  { x: -58, z: 40, hx: 18, hz: 14, r: 6 },
];

export function createLand() {
  const group = new THREE.Group();

  const liner = tex(canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#1b2023';
    g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * h, l = 20 + r() * 90;
      g.strokeStyle = r() > 0.5 ? `rgba(120,140,148,${r() * 0.14})` : `rgba(0,0,0,${r() * 0.35})`;
      g.lineWidth = 1 + r() * 4;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 30, y + l * 0.5, x + (r() - 0.5) * 20, y + l);
      g.stroke();
    }
    g.fillStyle = 'rgba(150,165,170,.28)';
    for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 3, h);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(70,88,50,.45)');
    grd.addColorStop(0.55, 'rgba(70,88,50,.15)');
    grd.addColorStop(1, 'rgba(120,100,70,.35)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }));
  liner.repeat.set(1, 1);

  const linerMat = std('#ffffff', 0.55, 0.05, { map: liner, side: THREE.DoubleSide });
  const soilMat = std('#ffffff', 1, 0, { map: tex(noiseTexture(512, '#5b4128', '#a0805a', { seed: 8, speck: 0.14 })), side: THREE.DoubleSide });
  const pathMat = std('#ffffff', 1, 0, { map: tex(noiseTexture(512, '#8a6c49', '#bfa078', { seed: 9, speck: 0.12 })), side: THREE.DoubleSide });
  const grassMat = std('#ffffff', 1, 0, { map: tex(noiseTexture(512, '#2c4a17', '#7a9436', { seed: 12, speck: 0.2, base: 6 })), side: THREE.DoubleSide });

  const profile = [
    [[-2.7, -1.65], [0, 0], linerMat, 0],
    [[0, 0], [1.15, 0.72], linerMat, 0],
    [[1.15, 0.72], [1.35, DIKE_Y - 0.04], linerMat, 0],
    [[1.35, DIKE_Y - 0.04], [1.95, DIKE_Y], soilMat, 0.03],
    [[1.95, DIKE_Y], [3.7, DIKE_Y], pathMat, 0.03],
    [[3.7, DIKE_Y], [4.4, DIKE_Y - 0.06], grassMat, 0.07],
    [[4.4, DIKE_Y - 0.06], [5.6, GROUND_Y], grassMat, 0.07],
  ];
  const path = ringPath(POND, 14, 40);
  for (const [a, b, mat, jit] of profile) {
    const g = sweep(path, a, b, 0.25, jit);
    if (mat === linerMat) {
      const uv = g.attributes.uv;
      const lo = -1.65, hi = DIKE_Y;
      const pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setY(i, (pos.getY(i) - lo) / (hi - lo));
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.7);
    }
    mesh(g, mat, { parent: group, cast: false });
  }

  // đáy ao
  const bottomTex = tex(noiseTexture(512, '#24281c', '#6a6142', { seed: 21, speck: 0.14, base: 5 }), { repeat: [0.12, 0.12] });
  const bottomShape = new THREE.Shape(path.map((p) => new THREE.Vector2(p.x - p.nx * 2.65, -(p.z - p.nz * 2.65))));
  mesh(new THREE.ShapeGeometry(bottomShape).rotateX(-Math.PI / 2), std('#ffffff', 1, 0, { map: bottomTex }), {
    pos: [0, -1.64, 0], parent: group, cast: false,
  });

  // mặt đất có khoét lỗ cho các ao
  const ground = new THREE.Shape();
  ground.moveTo(-420, -420);
  ground.lineTo(420, -420);
  ground.lineTo(420, 420);
  ground.lineTo(-420, 420);
  const hole = (cfg, off, cx = 0, cz = 0) =>
    new THREE.Path(ringPath(cfg, 8, 4).map((p) => new THREE.Vector2(cx + p.x + p.nx * off, -(cz + p.z + p.nz * off))));
  ground.holes.push(hole(POND, 5.55));
  for (const n of NEIGHBORS) ground.holes.push(hole(n, 2.7, n.x, n.z));
  const groundTex = tex(noiseTexture(1024, '#31491b', '#86803f', { seed: 31, speck: 0.12, base: 4, oct: 7 }), { repeat: [0.035, 0.035] });
  mesh(new THREE.ShapeGeometry(ground).rotateX(-Math.PI / 2), std('#ffffff', 1, 0, { map: groundTex }), {
    pos: [0, GROUND_Y, 0], parent: group, cast: false,
  });

  // ao bên cạnh
  const farNormal = normalTexture(256, 6, 4, 44, 5);
  farNormal.repeat.set(0.09, 0.09);
  const farWater = std('#1d4a44', 0.08, 0.55, { normalMap: farNormal, normalScale: new THREE.Vector2(0.25, 0.25) });
  for (const n of NEIGHBORS) {
    const np = ringPath(n, 6, 10);
    const sub = new THREE.Group();
    sub.position.set(n.x, 0, n.z);
    group.add(sub);
    mesh(sweep(np, [-0.6, -0.25], [0.9, 0.62], 0.25), linerMat, { parent: sub, cast: false });
    mesh(sweep(np, [0.9, 0.62], [2.0, 0.6], 0.25, 0.05), pathMat, { parent: sub, cast: false });
    mesh(sweep(np, [2.0, 0.6], [2.75, GROUND_Y - 0.02], 0.25, 0.05), grassMat, { parent: sub, cast: false });
    const s = new THREE.Shape(np.map((p) => new THREE.Vector2(p.x, -p.z)));
    mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), farWater, { pos: [0, 0.04, 0], parent: sub, cast: false });
  }

  const wood = tex(canvas(256, 256, (g, w, h) => {
    const r = rng(7);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = `hsl(${26 + r() * 10},${28 + r() * 14}%,${30 + r() * 14}%)`;
      g.fillRect(0, y, w, 31);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(30,18,8,${r() * 0.3})`;
        g.fillRect(r() * w, y + r() * 30, 10 + r() * 80, 1);
      }
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(0, y + 31, w, 1);
    }
  }));
  const woodMat = std('#ffffff', 0.9, 0, { map: wood });
  const poleMat = std('#5a4530', 0.95);

  // cầu kiểm tra và nhá
  const bridge = new THREE.Group();
  group.add(bridge);
  for (let x = 13.4; x < 22; x += 0.36) {
    mesh(new THREE.BoxGeometry(0.3, 0.06, 1.15), woodMat, { pos: [x, 0.72 + Math.sin(x * 7) * 0.008, 1], rot: [0, Math.sin(x * 13) * 0.03, 0], parent: bridge });
  }
  for (const z of [0.5, 1.5]) {
    mesh(new THREE.BoxGeometry(8.6, 0.09, 0.09), woodMat, { pos: [17.6, 0.65, z], parent: bridge });
    for (let x = 13.5; x <= 20; x += 2.1) mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), poleMat, { pos: [x, -0.45, z], parent: bridge });
  }
  const net = new THREE.Group();
  net.position.set(12.6, 0.02, 1);
  bridge.add(net);
  const rim = std('#c9b27a', 0.7);
  mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 32).rotateX(Math.PI / 2), rim, { parent: net });
  const mesh2 = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.62, 0.5, 0.14, 24, 1, false), 1),
    new THREE.LineBasicMaterial({ color: '#8d8a6c', transparent: true, opacity: 0.55 }),
  );
  mesh2.position.y = -0.07;
  net.add(mesh2);
  for (let a = 0; a < 3; a++) {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(Math.cos(a * 2.1) * 0.62, 0, Math.sin(a * 2.1) * 0.62), new THREE.Vector3(0, 1.2, 0),
    ]);
    net.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#bfb59a' })));
  }
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 6), poleMat, { pos: [13.4, 1.22, 1], rot: [0, 0, 0.85], parent: bridge });

  // chòi canh
  const hut = new THREE.Group();
  hut.position.set(-21, DIKE_Y, -15);
  hut.rotation.y = 0.85;
  group.add(hut);
  for (const x of [-1.4, 1.4]) for (const z of [-1.1, 1.1]) {
    mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), poleMat, { pos: [x, 1.0, z], parent: hut });
  }
  mesh(new THREE.BoxGeometry(3.2, 0.12, 2.6), woodMat, { pos: [0, 0.6, 0], parent: hut });
  const wall = std('#ffffff', 0.9, 0, { map: wood });
  mesh(new THREE.BoxGeometry(2.9, 1.5, 0.08), wall, { pos: [0, 1.42, -1.12], parent: hut });
  mesh(new THREE.BoxGeometry(0.08, 1.5, 2.2), wall, { pos: [-1.42, 1.42, 0], parent: hut });
  mesh(new THREE.BoxGeometry(0.08, 0.9, 2.2), wall, { pos: [1.42, 1.12, 0], parent: hut });
  const tin = tex(canvas(256, 64, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      const v = 120 + Math.sin((x / w) * Math.PI * 32) * 60;
      g.fillStyle = `rgb(${v * 0.92},${v},${v * 1.04})`;
      g.fillRect(x, 0, 1, h);
    }
    const r = rng(3);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(130,70,30,${r() * 0.3})`;
      g.fillRect(r() * w, r() * h, 3 + r() * 10, 2 + r() * 14);
    }
  }));
  const tinMat = std('#ffffff', 0.45, 0.55, { map: tin });
  mesh(new THREE.BoxGeometry(3.8, 0.05, 1.8), tinMat, { pos: [0, 2.82, -0.75], rot: [-0.33, 0, 0], parent: hut });
  mesh(new THREE.BoxGeometry(3.8, 0.05, 1.8), tinMat, { pos: [0, 2.82, 0.75], rot: [0.33, 0, 0], parent: hut });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff2cc', emissive: '#ffb95a', emissiveIntensity: 0 });
  mesh(new THREE.SphereGeometry(0.11, 12, 8), bulbMat, { pos: [0.4, 2.2, 0.3], parent: hut, cast: false });
  const hutLight = new THREE.PointLight('#ffb366', 0, 14, 1.8);
  hutLight.position.set(0.4, 2.1, 0.4);
  hut.add(hutLight);

  // cột đèn trên bờ
  const lamps = [[18.5, -16.4], [-4, -16.8], [-22.8, 4], [22.8, -6], [-12, 16.8]];
  const glowMap = dotTexture();
  const glows = [];
  for (const [x, z] of lamps) {
    mesh(new THREE.CylinderGeometry(0.05, 0.07, 3, 8), poleMat, { pos: [x, DIKE_Y + 1.5, z], parent: group });
    mesh(new THREE.ConeGeometry(0.28, 0.18, 12, 1, true), tinMat, { pos: [x, DIKE_Y + 3.05, z], parent: group });
    mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat, { pos: [x, DIKE_Y + 2.93, z], parent: group, cast: false });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ffb060', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    s.position.set(x, DIKE_Y + 2.93, z);
    s.scale.setScalar(1.6);
    group.add(s);
    glows.push(s);
  }
  const yard = new THREE.PointLight('#ffb366', 0, 18, 1.7);
  yard.position.set(18.5, DIKE_Y + 2.7, -16.4);
  group.add(yard);

  function setNight(n) {
    bulbMat.emissiveIntensity = n * 6;
    hutLight.intensity = n * 22;
    yard.intensity = n * 30;
    for (const s of glows) s.material.opacity = n * 0.55;
  }

  mergeStatic(group);

  return { group, setNight, woodMat, poleMat, tinMat };
}

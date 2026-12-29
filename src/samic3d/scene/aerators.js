import * as THREE from 'three';
import { std, mesh, merge, rng, dotTexture, tube, mergeStatic } from './util.js';

const WHEEL_Y = 0.3;
const LINES = [
  { z: -6.5, dir: 1, xs: [-9, -5.6, -2.2, 1.2, 4.6, 8], motorX: -12.3 },
  { z: 6.5, dir: -1, xs: [-8, -4.6, -1.2, 2.2, 5.6, 9], motorX: 12.3 },
];

function bladeGeometry() {
  const g = new THREE.PlaneGeometry(0.24, 0.2, 4, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, (x * x) * 3.2 + (y * y) * 2.4);
  }
  g.computeVertexNormals();
  return g;
}

function wheelGeometry(blades) {
  const spokes = [], cups = [];
  const hub = new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12).rotateZ(Math.PI / 2);
  spokes.push(hub);
  const blade = bladeGeometry();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (!blades.includes(i)) {
      spokes.push(new THREE.BoxGeometry(0.035, 0.16, 0.03).translate(0, 0.14, 0).rotateX(a));
      continue;
    }
    spokes.push(new THREE.BoxGeometry(0.04, 0.3, 0.035).translate(0, 0.22, 0).rotateX(a));
    cups.push(blade.clone().translate(0, 0.43, -0.02).rotateX(a));
  }
  spokes.push(new THREE.TorusGeometry(0.3, 0.012, 6, 32).rotateY(Math.PI / 2));
  return { spokes: merge(spokes), cups: merge(cups) };
}

function sprayMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uOn: { value: 0 }, map: { value: map }, uColor: { value: new THREE.Color() }, uScale: { value: 600 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */`
      uniform float uTime, uOn, uScale;
      attribute vec3 aVel;
      attribute vec3 aSeed; // pha, tốc độ, cỡ
      varying float vA;
      void main() {
        float life = 2.0 * aVel.y / 9.8 + 0.06;
        float t = fract(uTime * aSeed.y / life + aSeed.x);
        float tt = t * life;
        vec3 p = position + aVel * tt * vec3(1.0, 1.0, 1.0);
        p.y -= 4.9 * tt * tt;
        vA = uOn * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.7, 1.0, t)) * step(aSeed.x, uOn);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(64.0, aSeed.z * (0.6 + t) * uScale / -mv.z);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a * 0.75);
      }`,
  });
}

function sprayGeometry(line, seed) {
  const r = rng(seed);
  const pos = [], vel = [], sd = [];
  for (const x of line.xs) {
    for (let i = 0; i < 620; i++) {
      const mist = i % 9 === 0;
      pos.push(x + (r() - 0.5) * 0.3, 0.03 + r() * 0.08, line.z + line.dir * (0.18 + r() * 0.3));
      const power = Math.pow(r(), 0.6);
      vel.push((r() - 0.5) * 0.9, 0.7 + power * (1.3 + r() * 1.7), line.dir * (0.5 + r() * 2.3));
      sd.push(r(), 0.85 + r() * 0.3, mist ? 0.2 + r() * 0.16 : 0.022 + r() * 0.035);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aVel', new THREE.Float32BufferAttribute(vel, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sd, 3));
  return g;
}

export function createAerators() {
  const group = new THREE.Group();
  const steel = std('#aab4b8', 0.35, 0.8);
  const black = std('#10171a', 0.5, 0.1, { side: THREE.DoubleSide });
  const cupMat = std('#1f8fb0', 0.42, 0.1, { side: THREE.DoubleSide });
  const cupMat2 = std('#e0662b', 0.42, 0.1, { side: THREE.DoubleSide });
  const floatMat = std('#e6e9e6', 0.55);
  const map = dotTexture(0, 1);
  const all = [0, 1, 2, 3, 4, 5, 6, 7];
  const full = wheelGeometry(all);
  const broken = wheelGeometry([0, 1, 6]);

  const lines = LINES.map((line, li) => {
    const g = new THREE.Group();
    group.add(g);
    const assembly = new THREE.Group(); // phần rung được
    g.add(assembly);

    const x0 = Math.min(line.motorX, ...line.xs), x1 = Math.max(line.motorX, ...line.xs);
    const shaft = new THREE.Group();
    shaft.position.set(0, WHEEL_Y, line.z);
    assembly.add(shaft);
    mesh(new THREE.CylinderGeometry(0.035, 0.035, x1 - x0, 10).rotateZ(Math.PI / 2), steel, { pos: [(x0 + x1) / 2, 0, 0], parent: shaft });

    const wheels = line.xs.map((x, i) => {
      const w = new THREE.Group();
      w.position.x = x;
      w.rotation.x = i * 0.33;
      const spokes = mesh(full.spokes, black, { parent: w });
      const cups = mesh(full.cups, li ? cupMat2 : cupMat, { parent: w });
      w.userData = { spokes, cups };
      shaft.add(w);
      return w;
    });

    // phao và khung đỡ giữa các bánh
    const mids = line.xs.slice(0, -1).map((x, i) => (x + line.xs[i + 1]) / 2);
    mids.push(line.xs[line.xs.length - 1] + (line.dir > 0 ? 1.7 : -1.7) * 0.62);
    mids.push(line.xs[0] - (line.dir > 0 ? 1.7 : -1.7) * 0.62);
    for (const x of mids) {
      for (const off of [-0.5, 0.5]) {
        mesh(new THREE.CapsuleGeometry(0.15, 0.55, 6, 14).rotateZ(Math.PI / 2), floatMat, { pos: [x, 0.02, line.z + off], parent: assembly });
      }
      mesh(new THREE.BoxGeometry(0.09, 0.05, 1.15), steel, { pos: [x, 0.19, line.z], parent: assembly });
      mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), black, { pos: [x, 0.27, line.z], parent: assembly });
    }

    // động cơ
    const motor = new THREE.Group();
    motor.position.set(line.motorX, 0, line.z);
    assembly.add(motor);
    for (const off of [-0.55, 0.55]) mesh(new THREE.CapsuleGeometry(0.2, 1.1, 6, 14).rotateZ(Math.PI / 2), floatMat, { pos: [0, 0.03, off], parent: motor });
    mesh(new THREE.BoxGeometry(1.2, 0.06, 1.2), steel, { pos: [0, 0.23, 0], parent: motor });
    const paintMat = std('#1565b5', 0.4, 0.35, { emissive: '#ff2a10', emissiveIntensity: 0 });
    const inward = line.motorX < 0 ? 1 : -1;
    mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 24).rotateZ(Math.PI / 2), paintMat, { pos: [-0.18 * inward, 0.5, 0], parent: motor });
    for (let i = 0; i < 9; i++) mesh(new THREE.TorusGeometry(0.228, 0.012, 6, 24).rotateY(Math.PI / 2), paintMat, { pos: [-0.18 * inward - 0.2 + i * 0.05, 0.5, 0], parent: motor });
    mesh(new THREE.BoxGeometry(0.34, 0.38, 0.4), steel, { pos: [0.27 * inward, 0.4, 0], parent: motor });
    mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), black, { pos: [-0.18 * inward, 0.76, 0], parent: motor });
    mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.2, 20, 1, true), std('#2b6f4a', 0.5, 0.2, { side: THREE.DoubleSide }), { pos: [-0.14 * inward, 0.92, 0], parent: motor });

    const spray = new THREE.Points(sprayGeometry(line, 100 + li), sprayMaterial(map));
    spray.frustumCulled = false;
    g.add(spray);

    mergeStatic(assembly, [shaft]);

    return { line, assembly, wheels, spray, paintMat, motor, speed: 0, power: 0 };
  });

  // cáp điện từ bờ ra động cơ
  const cableMat = std('#0c0c0c', 0.6);
  mesh(tube([[-22, 0.93, -8.6], [-21.2, 0.9, -8.4], [-20.5, 0.45, -8.3], [-19.6, 0.04, -8], [-17, 0.03, -7.4], [-14, 0.02, -7.2], [-12.6, 0.7, -6.5]], 0.025, 60), cableMat, { parent: group });
  mesh(tube([[9.1, 1.2, 16.6], [10.4, 0.93, 16.4], [12.8, 0.93, 16.1], [13.6, 0.9, 15.45], [13.85, 0.5, 14.75], [14, 0.07, 13.8], [13.8, 0.03, 11], [13.6, 0.02, 9], [12.6, 0.7, 6.5]], 0.025, 60), cableMat, { parent: group });

  // cành cây và rác quấn kẹt trục (F4)
  const branch = new THREE.Group();
  const bm = std('#6b4c2c', 0.95);
  const br = rng(31);
  mesh(tube([[-1.3, -0.05, 0.75], [-0.45, 0.22, 0.3], [0.1, 0.3, 0.02], [0.7, 0.12, -0.45], [1.5, -0.06, -0.8]], 0.075, 30), bm, { parent: branch });
  for (let i = 0; i < 16; i++) {
    const x = (br() - 0.5) * 1.5, z = -x * 0.55 + (br() - 0.5) * 0.3, y = 0.24 - Math.abs(x) * 0.18;
    mesh(tube([[x, y, z], [x + (br() - 0.5) * 0.5, y + br() * 0.45, z + (br() - 0.5) * 0.5], [x + (br() - 0.5) * 0.9, y + (br() - 0.25) * 0.6, z + (br() - 0.5) * 0.8]], 0.016, 10, 5), bm, { parent: branch });
  }
  const weed = std('#3f5a24', 1);
  for (let i = 0; i < 40; i++) {
    const x = (br() - 0.5) * 0.7, y = 0.05 + br() * 0.35, z = (br() - 0.5) * 0.6;
    mesh(tube([[x, y, z], [x + (br() - 0.5) * 0.3, y - br() * 0.25, z + (br() - 0.5) * 0.3], [x + (br() - 0.5) * 0.3, y - 0.2 - br() * 0.3, z + (br() - 0.5) * 0.3]], 0.012, 8, 4), weed, { parent: branch, cast: false });
  }
  mergeStatic(branch);
  branch.position.set(-2.2, WHEEL_Y - 0.02, -6.5);
  branch.visible = false;
  group.add(branch);

  // mảnh cánh gãy trôi (F3)
  const debris = new THREE.Group();
  const r = rng(9);
  const piece = bladeGeometry();
  for (let i = 0; i < 5; i++) {
    const m = mesh(piece, cupMat, { parent: debris });
    m.position.set(-2.2 + (r() - 0.5) * 2.6, 0.03, -5.6 + r() * 2.4);
    m.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.4, 0, r() * 6);
  }
  debris.visible = false;
  group.add(debris);

  let fault = null;
  function setFault(f) {
    fault = f;
    const w = lines[0].wheels[2];
    const geo = f === 'F3' ? broken : full;
    w.userData.spokes.geometry = geo.spokes;
    w.userData.cups.geometry = geo.cups;
    branch.visible = f === 'F4';
    debris.visible = f === 'F3';
  }

  function update(t, dt, run, light) {
    lines.forEach((L, i) => {
      const target = run[i] ? 1 : 0;
      const jam = i === 0 && fault === 'F4';
      L.speed += (target - L.speed) * Math.min(1, dt * (target ? 1.6 : 1.1));
      if (jam) L.speed = 0;
      L.power = L.speed * (i === 0 && fault === 'F3' ? 0.75 : 1);
      const rate = L.speed * (i === 0 && fault === 'F3' ? 9.5 : 6.6);
      for (const w of L.wheels) w.rotation.x += rate * dt * L.line.dir;
      L.spray.material.uniforms.uTime.value = t;
      L.spray.material.uniforms.uOn.value = L.power;
      L.spray.material.uniforms.uColor.value.copy(light);
      L.spray.visible = L.power > 0.02;
      const shake = i === 0 && fault === 'F4' && run.cmd1 ? 0.018 : i === 0 && fault === 'F3' ? L.speed * 0.014 : L.speed * 0.0025;
      L.assembly.position.y = Math.sin(t * 43 + i) * shake + Math.sin(t * 1.3 + i * 2) * 0.008;
      L.assembly.position.z = Math.sin(t * 37) * shake * 0.7;
      L.paintMat.emissiveIntensity = i === 0 && fault === 'F4' && run.cmd1 ? 0.5 + Math.sin(t * 8) * 0.35 : 0;
    });
    if (debris.visible) debris.children.forEach((c, k) => { c.position.y = 0.03 + Math.sin(t * 2 + k) * 0.015; });
  }

  function setPointScale(s) { for (const L of lines) L.spray.material.uniforms.uScale.value = s; }

  return { group, update, setFault, setPointScale, lines };
}

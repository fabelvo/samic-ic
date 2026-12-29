import * as THREE from 'three';
import { std, mesh, tube, tex, canvas, rng, dotTexture, mergeStatic, DIKE_Y } from './util.js';

export const CABINET = new THREE.Vector3(9.5, DIKE_Y, 16.5);
export const PROBE = new THREE.Vector3(5.2, 0, 11.4);

function pcbTexture() {
  return tex(canvas(512, 640, (g, w, h) => {
    g.fillStyle = '#0c5a3c';
    g.fillRect(0, 0, w, h);
    const r = rng(12);
    g.strokeStyle = 'rgba(190,230,170,.38)';
    g.lineWidth = 3;
    for (let i = 0; i < 90; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        if (k % 2) y += (r() - 0.5) * 160; else x += (r() - 0.5) * 160;
        g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#d9b65a';
      g.beginPath();
      g.arc(x, y, 5, 0, 7);
      g.fill();
    }
  }));
}

function chipTexture() {
  return tex(canvas(256, 256, (g) => {
    g.fillStyle = '#14171a';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#3c454b';
    g.lineWidth = 4;
    g.strokeRect(10, 10, 236, 236);
    g.fillStyle = '#e9eef0';
    g.textAlign = 'center';
    g.font = '700 54px "Be Vietnam Pro", sans-serif';
    g.fillText('SAMIC', 128, 130);
    g.font = '500 20px "JetBrains Mono", monospace';
    g.fillStyle = '#8b99a1';
    g.fillText('DIGITAL ASIC', 128, 170);
    g.beginPath();
    g.arc(42, 42, 9, 0, 7);
    g.fill();
  }));
}

export function createCabinet(mats) {
  const group = new THREE.Group();
  const glowMap = dotTexture();

  const box = new THREE.Group();
  box.position.copy(CABINET);
  box.rotation.y = Math.PI + 0.12; // cửa quay ra ao
  group.add(box);

  const shell = std('#c9d0d2', 0.42, 0.45);
  const dark = std('#20262a', 0.6, 0.3);
  for (const x of [-0.42, 0.42]) mesh(new THREE.BoxGeometry(0.09, 0.9, 0.09), dark, { pos: [x, 0.45, -0.05], parent: box });
  mesh(new THREE.BoxGeometry(1.4, 0.08, 0.8), std('#8d8f8a', 0.95), { pos: [0, 0.03, 0], parent: box });
  const W = 1.1, H = 1.3, D = 0.4, Y = 1.5;
  mesh(new THREE.BoxGeometry(W, H, 0.04), shell, { pos: [0, Y, -D / 2], parent: box });
  for (const x of [-W / 2, W / 2]) mesh(new THREE.BoxGeometry(0.04, H, D), shell, { pos: [x, Y, 0], parent: box });
  for (const y of [Y - H / 2, Y + H / 2]) mesh(new THREE.BoxGeometry(W + 0.04, 0.04, D), shell, { pos: [0, y, 0], parent: box });
  const plate = tex(canvas(512, 600, (g, w, h) => {
    g.fillStyle = '#c3cbcd';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#10323a';
    g.fillRect(56, 80, 400, 150);
    g.fillStyle = '#4fe0bf';
    g.textAlign = 'center';
    g.font = '800 82px "Be Vietnam Pro", sans-serif';
    g.fillText('SAMIC', 256, 186);
    g.fillStyle = '#e8b400';
    g.beginPath(); g.moveTo(256, 282); g.lineTo(326, 402); g.lineTo(186, 402); g.closePath(); g.fill();
    g.fillStyle = '#111';
    g.beginPath(); g.moveTo(268, 316); g.lineTo(238, 362); g.lineTo(256, 362); g.lineTo(244, 394); g.lineTo(276, 346); g.lineTo(258, 346); g.closePath(); g.fill();
    g.fillStyle = '#7d878a';
    for (let y = 460; y < 556; y += 24) g.fillRect(100, y, 312, 9);
  }));
  mesh(new THREE.PlaneGeometry(W - 0.08, H - 0.08), std('#ffffff', 0.5, 0.25, { map: plate }), { pos: [0, Y, -D / 2 - 0.022], rot: [0, Math.PI, 0], parent: box });
  const door = new THREE.Group();
  door.position.set(-W / 2, Y, D / 2);
  door.rotation.y = -2.05;
  box.add(door);
  mesh(new THREE.BoxGeometry(W, H, 0.035), shell, { pos: [W / 2, 0, 0], parent: door });
  mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), dark, { pos: [W - 0.09, 0, 0.04], parent: door });
  mesh(new THREE.BoxGeometry(1.5, 0.04, 0.95), mats.tinMat, { pos: [0, Y + H / 2 + 0.36, 0.1], rot: [0.14, 0, 0], parent: box });
  for (const x of [-0.6, 0.6]) mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), dark, { pos: [x, Y + H / 2 + 0.18, -0.15], parent: box });

  // bo mạch và chip
  const board = std('#ffffff', 0.55, 0.15, { map: pcbTexture(), emissive: '#0d3a28', emissiveIntensity: 0.35 });
  mesh(new THREE.BoxGeometry(0.92, 1.12, 0.02), board, { pos: [0, Y, -D / 2 + 0.035], parent: box });
  const chipMat = std('#ffffff', 0.35, 0.3, { map: chipTexture(), emissive: '#ffffff', emissiveMap: chipTexture(), emissiveIntensity: 0.35 });
  const chip = mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), [dark, dark, dark, dark, chipMat, dark], { pos: [0.02, Y + 0.16, -D / 2 + 0.075], parent: box });
  const pin = std('#d8c27a', 0.3, 0.9);
  for (let i = -6; i <= 6; i++) {
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.012, 0.05, 0.01), pin, { pos: [chip.position.x + i * 0.024, chip.position.y + s * 0.19, -D / 2 + 0.056], parent: box });
      mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), pin, { pos: [chip.position.x + s * 0.19, chip.position.y + i * 0.024, -D / 2 + 0.056], parent: box });
    }
  }
  const relayMat = std('#1b5fa8', 0.4, 0.1);
  const led = (x, y, z, color) => {
    const m = new THREE.MeshStandardMaterial({ color: '#1a1a1a', emissive: color, emissiveIntensity: 0 });
    mesh(new THREE.SphereGeometry(0.022, 10, 8), m, { pos: [x, y, z], parent: box, cast: false });
    return m;
  };
  const relayLeds = [];
  for (let i = 0; i < 2; i++) {
    const x = -0.2 + i * 0.4;
    mesh(new THREE.BoxGeometry(0.2, 0.17, 0.13), relayMat, { pos: [x, Y - 0.24, -D / 2 + 0.11], parent: box });
    relayLeds.push(led(x, Y - 0.12, -D / 2 + 0.1, '#35ff9a'));
  }
  for (let i = 0; i < 10; i++) mesh(new THREE.BoxGeometry(0.06, 0.09, 0.07), std('#2f7d52', 0.6), { pos: [-0.35 + i * 0.078, Y - 0.47, -D / 2 + 0.08], parent: box });
  const voltLed = led(-0.33, Y + 0.42, -D / 2 + 0.06, '#5ab4ff');
  const irqLed = led(0.33, Y + 0.42, -D / 2 + 0.06, '#ff4b4b');

  // đèn tháp + còi
  const top = Y + H / 2 + 0.42;
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), dark, { pos: [0.42, top + 0.2, 0], parent: box });
  const lamp = (y, color) => {
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.25, transparent: true, opacity: 0.93 });
    mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 20), m, { pos: [0.42, y, 0], parent: box, cast: false });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    s.position.set(0.42, y, 0);
    s.scale.setScalar(0.9);
    box.add(s);
    return { m, s };
  };
  const lamps = [lamp(top + 0.52, '#1fe07a'), lamp(top + 0.66, '#ffb01f'), lamp(top + 0.8, '#ff2b3d')];
  mesh(new THREE.ConeGeometry(0.1, 0.08, 16), dark, { pos: [0.42, top + 0.9, 0], parent: box });
  const siren = new THREE.PointLight('#ff2b3d', 0, 11, 1.6);
  siren.position.set(0.42, top + 0.9, 0.3);
  box.add(siren);

  // đầu dò trên phao
  const probe = new THREE.Group();
  probe.position.copy(PROBE);
  group.add(probe);
  mesh(new THREE.TorusGeometry(0.34, 0.12, 12, 32).rotateX(Math.PI / 2), std('#ff7a1a', 0.5), { pos: [0, 0.04, 0], parent: probe });
  mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 24), std('#e8ecec', 0.5), { pos: [0, 0.13, 0], parent: probe });
  mesh(new THREE.BoxGeometry(0.26, 0.22, 0.2), std('#e8ecec', 0.45), { pos: [0, 0.28, 0], parent: probe });
  const probeLed = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#35ff9a', emissiveIntensity: 3 });
  mesh(new THREE.SphereGeometry(0.035, 10, 8), probeLed, { pos: [0, 0.42, 0], parent: probe, cast: false });
  for (const [x, color] of [[-0.09, '#c9ced0'], [0.09, '#33393d']]) {
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 12), std(color, 0.35, 0.6), { pos: [x, -0.33, 0], parent: probe });
    mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.14, 12), std('#1d5f9e', 0.5), { pos: [x, -0.76, 0], parent: probe });
  }

  // cáp đầu dò: hai nửa + khúc nối (đứt khi E1)
  const cableMat = std('#141414', 0.55);
  mesh(tube([[5.2, 0.34, 11.5], [5.45, 0.06, 12.1], [6.0, 0.02, 12.9], [6.55, 0.03, 13.45]], 0.024, 30), cableMat, { parent: group });
  const link = mesh(tube([[6.55, 0.03, 13.45], [6.75, 0.04, 13.65], [6.95, 0.1, 13.85]], 0.024, 8), cableMat, { parent: group });
  mesh(tube([[6.95, 0.1, 13.85], [7.7, 0.55, 14.6], [8.4, 0.95, 15.6], [9.2, 0.98, 16.5], [9.4, 1.35, 16.6]], 0.024, 40), cableMat, { parent: group });
  const stubMat = std('#c9752e', 0.3, 0.9, { emissive: '#ff8a2a', emissiveIntensity: 2 });
  const stubs = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.045, 8, 6), stubMat, { pos: [6.55, 0.05, 13.45], parent: stubs });
  mesh(new THREE.SphereGeometry(0.045, 8, 6), stubMat, { pos: [6.95, 0.12, 13.85], parent: stubs });
  stubs.visible = false;
  group.add(stubs);

  mergeStatic(box);
  mergeStatic(probe);
  mergeStatic(stubs);

  let state = { alarm: '00', fan1: false, fan2: false, volt: false, irq: false, fault: null };
  function setState(s) { state = s; }

  function update(t) {
    const level = state.alarm === '00' ? 0 : state.alarm === '01' ? 1 : 2;
    const blink = level === 2 ? (Math.sin(t * 9) > 0 ? 1 : 0.12) : 1;
    lamps.forEach((l, i) => {
      const on = i === level ? blink : 0;
      l.m.emissiveIntensity = on * 4.5 + 0.08;
      l.s.material.opacity = on * 0.6;
    });
    siren.intensity = level === 2 ? 14 * (0.5 + 0.5 * Math.sin(t * 9)) : 0;
    relayLeds[0].emissiveIntensity = state.fan1 ? 5 : 0;
    relayLeds[1].emissiveIntensity = state.fan2 ? 5 : 0;
    voltLed.emissiveIntensity = state.volt ? 4 : 0;
    irqLed.emissiveIntensity = state.irq ? (Math.sin(t * 12) > 0 ? 6 : 0.4) : 0;
    const e1 = state.injected === 'E1';
    link.visible = !e1;
    stubs.visible = e1;
    stubMat.emissiveIntensity = 1 + Math.random() * 4;
    probeLed.emissive.set(e1 ? '#ff2b3d' : '#35ff9a');
    probe.position.y = Math.sin(t * 1.4) * 0.018;
    probe.rotation.z = Math.sin(t * 1.1) * 0.035;
    chipMat.emissiveIntensity = 0.28 + Math.sin(t * 3) * 0.07;
  }

  return { group, update, setState };
}

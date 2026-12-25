import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';

interface Pond3DSceneProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  compact?: boolean;
  showHud?: boolean;
}

type CamPreset = 'overview' | 'fans' | 'buoy' | 'cabinet';

const CAM_PRESETS: Record<CamPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [12.6, 8.4, 12.2], target: [0.8, 0.4, -0.4], label: 'Toàn cảnh' },
  fans: { pos: [1.8, 3.8, 7.0], target: [-2.0, 0.25, 0.3], label: 'Quạt 1 & 2' },
  buoy: { pos: [5.4, 2.5, 3.1], target: [3.2, 0.2, -0.8], label: 'Phao I2C' },
  cabinet: { pos: [4.1, 2.85, -1.4], target: [8.0, 2.25, -3.1], label: 'Tủ điện SAMIC' },
};

function createSolarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d2248';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle silicon cell sheen
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(60, 140, 255, 0.22)');
  g.addColorStop(1, 'rgba(10, 25, 65, 0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Cell grid
  ctx.strokeStyle = '#9ec5e8';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 0);
    ctx.lineTo(i * 64, 256);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  for (let j = 0; j <= 6; j++) {
    ctx.beginPath();
    ctx.moveTo(0, (j * 256) / 6);
    ctx.lineTo(256, (j * 256) / 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Pond3DScene: React.FC<Pond3DSceneProps> = ({ inputs, evalState, compact = false, showHud = true }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVisible = useInViewport(containerRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const [camPreset, setCamPreset] = useState<CamPreset>('overview');
  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAM_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAM_PRESETS.overview.target),
    active: false,
  });

  useEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);

  useEffect(() => {
    stateRef.current = { inputs, evalState };
  }, [inputs, evalState]);

  const handlePreset = (preset: CamPreset) => {
    setCamPreset(preset);
    camTargetRef.current = {
      pos: new THREE.Vector3(...CAM_PRESETS[preset].pos),
      target: new THREE.Vector3(...CAM_PRESETS[preset].target),
      active: true,
    };
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#071a26', 0.017);

    const camera = new THREE.PerspectiveCamera(41, el.clientWidth / el.clientHeight, 0.1, 140);
    camera.position.set(...CAM_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 3.2;
    controls.maxDistance = 24;
    controls.target.set(...CAM_PRESETS.overview.target);

    const stopAutoCam = () => {
      camTargetRef.current.active = false;
    };
    controls.addEventListener('start', stopAutoCam);

    // Atmospheric Mekong Dusk-Teal Sky Dome (GPU Shader)
    const skyGeo = new THREE.SphereGeometry(75, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          float h = clamp(vPos.y * 1.4, 0.0, 1.0);
          vec3 horizon = vec3(0.08, 0.24, 0.31);
          vec3 zenith  = vec3(0.02, 0.07, 0.12);
          vec3 col = mix(horizon, zenith, pow(h, 0.65));
          float sunGlow = pow(max(dot(vPos, normalize(vec3(0.6, 0.22, -0.75))), 0.0), 12.0);
          col += vec3(0.92, 0.64, 0.34) * sunGlow * 0.32;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Studio-Grade Three-Point Lighting
    scene.add(new THREE.HemisphereLight('#9ae8f5', '#0b1e29', 0.85));
    const sunLight = new THREE.DirectionalLight('#fff2d9', 1.55);
    sunLight.position.set(12, 16, -9);
    scene.add(sunLight);
    const fillLight = new THREE.DirectionalLight('#34c9d6', 0.6);
    fillLight.position.set(-10, 7, 10);
    scene.add(fillLight);

    // Terrain Surrounding Pond
    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: '#0a1b24', roughness: 0.94, metalness: 0.04 })
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.35;
    scene.add(terrain);

    // Concrete Perimeter Walkway & Sloped HDPE Pond Liner Embankments
    const curbMat = new THREE.MeshStandardMaterial({ color: '#263c48', roughness: 0.78, metalness: 0.08 });
    const hdpeMat = new THREE.MeshStandardMaterial({ color: '#0b1d28', roughness: 0.52, metalness: 0.18 });
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      scene.add(m);
    };

    // Outer raised walkways (4 banks)
    addBox(18.6, 0.92, 2.0, 0, 0.1, -5.8, curbMat);
    addBox(18.6, 0.92, 2.0, 0, 0.1, 5.8, curbMat);
    addBox(2.0, 0.92, 9.6, -8.3, 0.1, 0, curbMat);
    addBox(3.0, 0.92, 9.6, 8.8, 0.1, 0, curbMat);

    // Sloped HDPE inner liner skirts (angled 30 deg into pond)
    const addSlope = (w: number, d: number, x: number, y: number, z: number, rx: number, rz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), hdpeMat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      scene.add(m);
    };
    addSlope(14.8, 2.2, 0, -0.38, -4.55, 0.55, 0);
    addSlope(14.8, 2.2, 0, -0.38, 4.55, -0.55, 0);
    addSlope(2.2, 9.8, -7.05, -0.38, 0, 0, -0.55);
    addSlope(2.2, 9.8, 7.05, -0.38, 0, 0, 0.55);

    // Underwater HDPE Floor + Central Siphon Drain Pit (Hố xi-phông đáy ao)
    const pondFloor = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 9.8), hdpeMat);
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.y = -1.25;
    scene.add(pondFloor);

    const siphonRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 28),
      new THREE.MeshStandardMaterial({ color: '#1b4757', roughness: 0.6, side: THREE.DoubleSide })
    );
    siphonRing.rotation.x = -Math.PI / 2;
    siphonRing.position.set(0.3, -1.22, 0);
    scene.add(siphonRing);

    // Detailed Slatted Inspection Pier leading to Sensor Buoy
    const pierGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#9bb4c0', metalness: 0.72, roughness: 0.3 });
    for (let i = 0; i < 14; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.05), woodMat);
      plank.position.set(4.15 + i * 0.28, 0.64, -0.8);
      pierGroup.add(plank);
    }
    // Side stringers
    [-0.44, 0.44].forEach((pz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.1, 0.08), woodMat);
      beam.position.set(5.95, 0.56, -0.8 + pz);
      pierGroup.add(beam);
      // Handrail bar
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.85, 8), railMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(5.95, 1.24, -0.8 + pz);
      pierGroup.add(rail);
    });
    // Pilings & stanchions
    [4.2, 5.4, 6.6, 7.6].forEach((px) => {
      [-0.44, 0.44].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 2.35, 8), railMat);
        post.position.set(px, 0.12, -0.8 + pz);
        pierGroup.add(post);
      });
    });
    scene.add(pierGroup);

    // Flagship GPU Water Shader (Analytic Normals + Sun Specular + Paddlewheel Foam Plumes + Fresnel)
    const waterGeo = new THREE.PlaneGeometry(14.4, 9.6, 56, 38);
    waterGeo.rotateX(-Math.PI / 2);
    const waterUniforms = {
      uTime: { value: 0 },
      uFan1: { value: 1.0 },
      uFan2: { value: 0.0 },
      uBaseColor: { value: new THREE.Color('#0f7680') },
      uDeepColor: { value: new THREE.Color('#052a36') },
      uSunDir: { value: new THREE.Vector3(0.6, 0.72, -0.45).normalize() },
    };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        uniform float uFan1;
        uniform float uFan2;
        varying vec3 vWorldPos;
        varying float vWaveH;
        void main() {
          vec3 p = position;
          float b1 = sin(p.x * 0.8 + uTime * 1.9) * 0.028 + cos(p.z * 0.95 - uTime * 1.4) * 0.022;
          float b2 = sin((p.x + p.z) * 1.35 + uTime * 2.4) * 0.014;
          float d1 = length(p.xz - vec2(-2.4, -1.5));
          float d2 = length(p.xz - vec2(-2.4, 2.2));
          float w1 = uFan1 * sin(d1 * 4.2 - uTime * 10.5) * exp(-d1 * 0.34) * 0.105;
          float w2 = uFan2 * sin(d2 * 4.2 - uTime * 10.5) * exp(-d2 * 0.34) * 0.105;
          p.y += b1 + b2 + w1 + w2;
          vWaveH = b1 + b2 + w1 + w2;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFan1;
        uniform float uFan2;
        uniform vec3 uBaseColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        varying float vWaveH;

        void main() {
          vec2 p = vWorldPos.xz;
          // Analytic micro-ripple surface normal
          float nx = cos(p.x * 2.4 + uTime * 2.8) * 0.09 + cos((p.x - p.y) * 3.8 - uTime * 3.4) * 0.05;
          float nz = sin(p.y * 2.6 - uTime * 2.3) * 0.09 + sin((p.x + p.y) * 3.5 + uTime * 3.1) * 0.05;
          vec3 N = normalize(vec3(nx, 1.0, nz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 H = normalize(uSunDir + V);

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          float spec = pow(max(dot(N, H), 0.0), 64.0);

          // Base shallow/deep brackish gradient
          vec3 skyRefl = vec3(0.24, 0.58, 0.68);
          vec3 col = mix(uDeepColor, uBaseColor, 0.58 + vWaveH * 2.2);
          col = mix(col, skyRefl, fresnel * 0.55);

          // Aerator directional whitewater wake plumes (pushed along +Z / +X)
          vec2 rel1 = p - vec2(-2.4, -1.5);
          float plume1 = uFan1 * exp(-abs(rel1.x) * 0.55) * smoothstep(-0.3, 0.5, rel1.y) * exp(-max(rel1.y, 0.0) * 0.35);
          float ripple1 = 0.5 + 0.5 * sin(length(rel1) * 9.0 - uTime * 13.0);
          float ring1 = uFan1 * smoothstep(2.6, 0.35, length(rel1)) * ripple1;

          vec2 rel2 = p - vec2(-2.4, 2.2);
          float plume2 = uFan2 * exp(-abs(rel2.x) * 0.55) * smoothstep(-0.3, 0.5, rel2.y) * exp(-max(rel2.y, 0.0) * 0.35);
          float ripple2 = 0.5 + 0.5 * sin(length(rel2) * 9.0 - uTime * 13.0);
          float ring2 = uFan2 * smoothstep(2.6, 0.35, length(rel2)) * ripple2;

          float foam = clamp((plume1 + plume2) * 0.52 + (ring1 + ring2) * 0.42 + smoothstep(0.055, 0.11, vWaveH) * 0.5, 0.0, 0.85);
          col = mix(col, vec3(0.84, 0.97, 1.0), foam * 0.72);
          col += vec3(1.0, 0.94, 0.82) * spec * 0.75;

          gl_FragColor = vec4(col, 0.86);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.05;
    scene.add(waterMesh);

    // High-Detail 3D Paddlewheel Aerator Builder (Mekong 4-Wheel 1.5 HP Design)
    interface AeratorRig {
      group: THREE.Group;
      shaftGroup: THREE.Group;
      statusRing: THREE.Mesh;
      splashPoints: THREE.Points;
      splashVel: Float32Array;
      splashOrig: Float32Array;
      faultHalo: THREE.PointLight;
    }

    const buildAerator = (x: number, z: number, canopyColor: string): AeratorRig => {
      const group = new THREE.Group();
      group.position.set(x, 0.1, z);

      const pontoonMat = new THREE.MeshStandardMaterial({ color: '#133647', roughness: 0.42, metalness: 0.12 });
      const strapMat = new THREE.MeshStandardMaterial({ color: '#d0e1ea', roughness: 0.25, metalness: 0.85 });
      const motorMat = new THREE.MeshStandardMaterial({ color: '#1b3d54', roughness: 0.35, metalness: 0.65 });
      const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.36, metalness: 0.22 });
      const bladeMat = new THREE.MeshStandardMaterial({ color: '#f0bc4d', roughness: 0.42, metalness: 0.12 });

      // 3 HDPE Buoyancy Floats with stainless mounting straps
      [-2.15, 0, 2.15].forEach((px) => {
        const pontoon = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.62, 6, 12), pontoonMat);
        pontoon.rotation.x = Math.PI / 2;
        pontoon.position.set(px, -0.02, 0);
        group.add(pontoon);

        [-0.45, 0.45].forEach((sz) => {
          const strap = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.018, 6, 16), strapMat);
          strap.position.set(px, -0.02, sz);
          group.add(strap);
        });
      });

      // Twin parallel stainless steel frame rails
      [-0.5, -0.15].forEach((fz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.06, 0.09), strapMat);
        rail.position.set(0, 0.23, fz);
        group.add(rail);
      });

      // Electric Motor + Cooling Fins + Gearbox + Protective Mekong Motor Canopy Hood
      const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.65, 16), motorMat);
      motorBody.rotation.z = Math.PI / 2;
      motorBody.position.set(-0.22, 0.48, -0.32);
      group.add(motorBody);

      const gearbox = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.34, 0.38),
        new THREE.MeshStandardMaterial({ color: '#273640', roughness: 0.45, metalness: 0.7 })
      );
      gearbox.position.set(0.24, 0.44, -0.1);
      group.add(gearbox);

      // Arched waterproof canopy cover over motor
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.38, 1.02, 12, 1, false, 0, Math.PI),
        canopyMat
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.set(-0.08, 0.46, -0.32);
      group.add(canopy);

      // Status LED Halo above canopy
      const statusRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.036, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#2ee08e' })
      );
      statusRing.rotation.x = Math.PI / 2;
      statusRing.position.set(-0.08, 0.96, -0.32);
      group.add(statusRing);

      // Pillow-block shaft bearings
      [-2.15, 0, 2.15].forEach((bx) => {
        const brg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.18), strapMat);
        brg.position.set(bx, 0.26, 0.38);
        group.add(brg);
      });

      // Rotating Drive Shaft + 4 Detailed 8-Blade Impeller Wheels
      const shaftGroup = new THREE.Group();
      shaftGroup.position.set(0, 0.24, 0.38);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.5, 10), strapMat);
      shaft.rotation.z = Math.PI / 2;
      shaftGroup.add(shaft);

      [-1.58, -0.68, 0.68, 1.58].forEach((wx) => {
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 12), motorMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.x = wx;
        shaftGroup.add(hub);

        // Side wheel rims
        [-0.14, 0.14].forEach((rx) => {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 16), bladeMat);
          rim.rotation.y = Math.PI / 2;
          rim.position.x = wx + rx;
          shaftGroup.add(rim);
        });

        for (let b = 0; b < 8; b++) {
          const angle = (b / 8) * Math.PI * 2;
          const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.038), bladeMat);
          paddle.position.set(wx, Math.sin(angle) * 0.29, Math.cos(angle) * 0.29);
          paddle.rotation.x = -angle;
          shaftGroup.add(paddle);
        }
      });
      group.add(shaftGroup);

      // Aerated Water Splash Spray Particles
      const count = 130;
      const posArr = new Float32Array(count * 3);
      const velArr = new Float32Array(count * 3);
      const origArr = new Float32Array(count * 3);
      const wheelXs = [-1.58, -0.68, 0.68, 1.58];
      for (let i = 0; i < count; i++) {
        const wx = wheelXs[i % 4] + (Math.random() - 0.5) * 0.38;
        origArr[i * 3] = wx;
        origArr[i * 3 + 1] = 0.06;
        origArr[i * 3 + 2] = 0.45 + (Math.random() - 0.5) * 0.25;
        posArr[i * 3] = origArr[i * 3];
        posArr[i * 3 + 1] = -2;
        posArr[i * 3 + 2] = origArr[i * 3 + 2];
        velArr[i * 3] = (Math.random() - 0.5) * 0.65;
        velArr[i * 3 + 1] = 1.2 + Math.random() * 1.45;
        velArr[i * 3 + 2] = 1.4 + Math.random() * 1.9;
      }
      const splashGeo = new THREE.BufferGeometry();
      splashGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const splashMat = new THREE.PointsMaterial({
        color: '#ccf9ff',
        size: 0.13,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const splashPoints = new THREE.Points(splashGeo, splashMat);
      group.add(splashPoints);

      const faultHalo = new THREE.PointLight('#f65b63', 0, 5.0);
      faultHalo.position.set(0, 1.0, -0.3);
      group.add(faultHalo);

      scene.add(group);
      return { group, shaftGroup, statusRing, splashPoints, splashVel: velArr, splashOrig: origArr, faultHalo };
    };

    const fan1Rig = buildAerator(-2.4, -1.5, '#1ca3b8'); // Quạt 1 — Chính
    const fan2Rig = buildAerator(-2.4, 2.2, '#2aa876'); // Quạt 2 — Tăng cường/Dự phòng

    // Detailed Floating I2C Catamaran Sensor Station + Solar Cell Panel + Underwater Probe Cage
    const buoyGroup = new THREE.Group();
    buoyGroup.position.set(3.2, 0.08, -0.8);

    const yellowFloatMat = new THREE.MeshStandardMaterial({ color: '#eda426', roughness: 0.34, metalness: 0.12 });
    const whiteHousingMat = new THREE.MeshStandardMaterial({ color: '#e4eef2', roughness: 0.38, metalness: 0.1 });

    // Twin catamaran marine pontoons
    [-0.44, 0.44].forEach((fx) => {
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.95, 6, 12), yellowFloatMat);
      hull.rotation.x = Math.PI / 2;
      hull.position.set(fx, 0, 0);
      buoyGroup.add(hull);
    });

    // Stainless cross-deck platform
    const buoyDeck = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.07, 0.72), railMat);
    buoyDeck.position.y = 0.14;
    buoyGroup.add(buoyDeck);

    // IP67 Telemetry Box + Mast + Whip Antenna
    const ipBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.4), whiteHousingMat);
    ipBox.position.set(0, 0.35, -0.05);
    buoyGroup.add(ipBox);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.75, 8), railMat);
    mast.position.set(0.24, 0.56, -0.18);
    buoyGroup.add(mast);

    // Tilted Crystalline Solar Panel with Procedural Cell Grid Texture
    const solarFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.58), railMat);
    solarFrame.position.set(0, 0.69, -0.04);
    solarFrame.rotation.x = 0.28;
    const solarFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.52),
      new THREE.MeshStandardMaterial({ map: createSolarTexture(), roughness: 0.18, metalness: 0.55 })
    );
    solarFace.rotation.x = -Math.PI / 2;
    solarFace.position.y = 0.025;
    solarFrame.add(solarFace);
    buoyGroup.add(solarFrame);

    // Underwater Stainless Probe Cage + Temp & pH Probes + Wiper Arm
    const cageRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 6, 18), railMat);
    cageRing.rotation.x = Math.PI / 2;
    cageRing.position.y = -0.68;
    buoyGroup.add(cageRing);

    const tempProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.92, 10), railMat);
    tempProbe.position.set(-0.14, -0.38, 0);
    buoyGroup.add(tempProbe);

    const phProbe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.92, 10),
      new THREE.MeshStandardMaterial({ color: '#4db4ff', roughness: 0.25, metalness: 0.45 })
    );
    phProbe.position.set(0.14, -0.38, 0);
    buoyGroup.add(phProbe);

    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(0, -0.78, 0);
    const wiperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.05, 0.075),
      new THREE.MeshStandardMaterial({ color: '#1ee0d2', emissive: '#0c5c57', emissiveIntensity: 0.5 })
    );
    wiperPivot.add(wiperArm);
    buoyGroup.add(wiperPivot);

    const buoyLedMat = new THREE.MeshBasicMaterial({ color: '#1ee0d2' });
    const buoyLed = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), buoyLedMat);
    buoyLed.position.set(0.24, 0.96, -0.18);
    buoyGroup.add(buoyLed);
    scene.add(buoyGroup);

    // Detailed Shoreline SAMIC Electrical Station (Raised Platform + Rain Awning + Live LCD Screen)
    const cabinetGroup = new THREE.Group();
    cabinetGroup.position.set(8.2, 0.56, -3.1);

    // Steel support frame + corrugated metal awning roof
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#384e5a', metalness: 0.68, roughness: 0.36 });
    [
      [-0.78, -0.65],
      [0.78, -0.65],
      [-0.78, 0.65],
      [0.78, 0.65],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.05, 0.08), darkSteel);
      col.position.set(px, 1.52, pz);
      cabinetGroup.add(col);
    });

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.07, 1.72),
      new THREE.MeshStandardMaterial({ color: '#214559', metalness: 0.55, roughness: 0.38 })
    );
    roof.position.set(0, 3.08, 0);
    roof.rotation.z = 0.12;
    cabinetGroup.add(roof);

    // NEMA Cabinet Body
    const cabBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.5, 0.8),
      new THREE.MeshStandardMaterial({ color: '#2c414d', roughness: 0.42, metalness: 0.38 })
    );
    cabBody.position.set(0, 1.48, 0);
    cabinetGroup.add(cabBody);

    // Live Updating Digital LCD Display on Cabinet Front
    const lcdCanvas = document.createElement('canvas');
    lcdCanvas.width = 256;
    lcdCanvas.height = 192;
    const lcdCtx = lcdCanvas.getContext('2d')!;
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.colorSpace = THREE.SRGBColorSpace;
    let lastLcdKey = '';

    const updateLcd = (inS: SimInputs, evS: SimEvaluation) => {
      const key = `${evS.primaryBadge}|${inS.temperature.toFixed(1)}|${inS.ph.toFixed(2)}|${evS.adc12Current}|${evS.fan1Spinning}|${evS.fan2Spinning}`;
      if (key === lastLcdKey) return;
      lastLcdKey = key;
      lcdCtx.fillStyle = '#04141c';
      lcdCtx.fillRect(0, 0, 256, 192);
      const accent = evS.alertLevel === 2 ? '#f65b63' : evS.alertLevel === 1 ? '#f0bc5e' : '#2ee08e';
      lcdCtx.strokeStyle = accent;
      lcdCtx.lineWidth = 6;
      lcdCtx.strokeRect(4, 4, 248, 184);
      lcdCtx.fillStyle = accent;
      lcdCtx.font = 'bold 28px "JetBrains Mono", monospace';
      lcdCtx.fillText(`SAMIC · ${evS.primaryBadge}`, 16, 40);
      lcdCtx.fillStyle = '#eef7fa';
      lcdCtx.font = 'bold 24px "JetBrains Mono", monospace';
      lcdCtx.fillText(`T : ${inS.temperature.toFixed(1)} C`, 16, 84);
      lcdCtx.fillText(`pH: ${inS.ph.toFixed(2)}`, 16, 118);
      lcdCtx.fillStyle = '#1ee0d2';
      lcdCtx.font = 'bold 20px "JetBrains Mono", monospace';
      lcdCtx.fillText(`ADC: ${evS.adc12Current}  V:${evS.voltageLogic}`, 16, 152);
      lcdCtx.fillStyle = '#98b8c7';
      lcdCtx.font = 'bold 17px "JetBrains Mono", monospace';
      lcdCtx.fillText(`Q1:${evS.fan1Spinning ? 'ON ' : 'OFF'} Q2:${evS.fan2Spinning ? 'ON' : 'OFF'}`, 16, 178);
      lcdTex.needsUpdate = true;
    };

    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.52),
      new THREE.MeshBasicMaterial({ map: lcdTex })
    );
    lcdScreen.position.set(-0.595, 1.72, 0);
    lcdScreen.rotation.y = -Math.PI / 2;
    cabinetGroup.add(lcdScreen);

    // Emergency Red Mushroom Pushbutton on cabinet front
    const eStop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.35 })
    );
    eStop.rotation.z = Math.PI / 2;
    eStop.position.set(-0.62, 1.12, 0.18);
    cabinetGroup.add(eStop);

    // 3-Tier Industrial Stack Light Tower mounted beside awning
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 10), railMat);
    pole.position.set(-0.68, 3.35, 0);
    cabinetGroup.add(pole);

    const ledGreenMat = new THREE.MeshStandardMaterial({ color: '#1b4732', emissive: '#2ee08e', emissiveIntensity: 1.5 });
    const ledYellowMat = new THREE.MeshStandardMaterial({ color: '#4d3c16', emissive: '#f0bc5e', emissiveIntensity: 0.08 });
    const ledRedMat = new THREE.MeshStandardMaterial({ color: '#4d191c', emissive: '#f65b63', emissiveIntensity: 0.08 });

    const lensG = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 16), ledGreenMat);
    lensG.position.set(-0.68, 3.74, 0);
    cabinetGroup.add(lensG);
    const lensY = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 16), ledYellowMat);
    lensY.position.set(-0.68, 3.94, 0);
    cabinetGroup.add(lensY);
    const lensR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 16), ledRedMat);
    lensR.position.set(-0.68, 4.14, 0);
    cabinetGroup.add(lensR);

    const beaconLight = new THREE.PointLight('#2ee08e', 1.7, 9);
    beaconLight.position.set(-0.68, 4.18, 0);
    cabinetGroup.add(beaconLight);

    // Expanding 3D Buzzer Acoustic Waves
    const buzzerRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.31, 28),
        new THREE.MeshBasicMaterial({ color: '#f65b63', transparent: true, opacity: 0, side: THREE.DoubleSide })
      );
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(-0.68, 4.2, 0);
      cabinetGroup.add(rMesh);
      buzzerRings.push(rMesh);
    }

    scene.add(cabinetGroup);

    // Armored Signal & Power Cables with Animated Light Pulses
    const buildCable = (pts: THREE.Vector3[], color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 32, 0.034, 8, false),
        new THREE.MeshStandardMaterial({ color: '#273c48', roughness: 0.6 })
      );
      scene.add(tube);
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), new THREE.MeshBasicMaterial({ color }));
      scene.add(pulse);
      return { curve, pulse };
    };

    const i2cCable = buildCable(
      [
        new THREE.Vector3(3.2, 0.4, -0.8),
        new THREE.Vector3(5.4, 0.65, -0.8),
        new THREE.Vector3(7.3, 0.68, -1.6),
        new THREE.Vector3(7.7, 1.5, -2.9),
      ],
      '#1ee0d2'
    );
    const fan1Cable = buildCable(
      [
        new THREE.Vector3(7.7, 1.4, -3.1),
        new THREE.Vector3(4.5, 0.6, -4.8),
        new THREE.Vector3(-2.4, 0.6, -4.8),
        new THREE.Vector3(-2.4, 0.55, -1.8),
      ],
      '#f0bc5e'
    );
    const fan2Cable = buildCable(
      [
        new THREE.Vector3(7.7, 1.3, -3.0),
        new THREE.Vector3(5.6, 0.58, 4.8),
        new THREE.Vector3(-2.4, 0.58, 4.8),
        new THREE.Vector3(-2.4, 0.55, 1.9),
      ],
      '#2ee08e'
    );

    // Curved Tapered Whiteleg Shrimp School (InstancedMesh — Single Draw Call!)
    const shrimpCount = 72;
    const shrimpPts = [
      new THREE.Vector2(0.005, -0.18),
      new THREE.Vector2(0.032, -0.09),
      new THREE.Vector2(0.052, 0.0),
      new THREE.Vector2(0.045, 0.1),
      new THREE.Vector2(0.014, 0.18),
    ];
    const shrimpGeo = new THREE.LatheGeometry(shrimpPts, 7);
    shrimpGeo.rotateX(Math.PI / 2);
    const shrimpMat = new THREE.MeshStandardMaterial({
      color: '#f5c2a6',
      emissive: '#6e341c',
      emissiveIntensity: 0.34,
      roughness: 0.32,
    });
    const shrimpMesh = new THREE.InstancedMesh(shrimpGeo, shrimpMat, shrimpCount);
    const shrimpData = Array.from({ length: shrimpCount }, (_, idx) => ({
      angle: (idx / shrimpCount) * Math.PI * 2 + Math.random(),
      radiusX: 1.6 + Math.random() * 4.4,
      radiusZ: 1.1 + Math.random() * 2.7,
      speed: 0.35 + Math.random() * 0.42,
      depth: -0.92 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
    }));
    scene.add(shrimpMesh);

    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    let animId = 0;

    const updateSplash = (rig: AeratorRig, spinning: boolean, speedRatio: number, dt: number) => {
      const posAttr = rig.splashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const mat = rig.splashPoints.material as THREE.PointsMaterial;
      if (!spinning) {
        mat.opacity = Math.max(0, mat.opacity - dt * 3.5);
        return;
      }
      mat.opacity = 0.86;
      for (let i = 0; i < arr.length / 3; i++) {
        const y = arr[i * 3 + 1];
        if (y < 0.0) {
          arr[i * 3] = rig.splashOrig[i * 3];
          arr[i * 3 + 1] = 0.08 + Math.random() * 0.16;
          arr[i * 3 + 2] = rig.splashOrig[i * 3 + 2];
          rig.splashVel[i * 3 + 1] = (1.15 + Math.random() * 1.45) * Math.max(0.45, speedRatio);
        } else {
          arr[i * 3] += rig.splashVel[i * 3] * dt;
          arr[i * 3 + 1] += rig.splashVel[i * 3 + 1] * dt;
          arr[i * 3 + 2] += rig.splashVel[i * 3 + 2] * dt * Math.max(0.5, speedRatio);
          rig.splashVel[i * 3 + 1] -= 4.9 * dt;
        }
      }
      posAttr.needsUpdate = true;
    };

    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (!visibleRef.current) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const { inputs: curIn, evalState: curEval } = stateRef.current;

      updateLcd(curIn, curEval);

      if (camTargetRef.current.active) {
        camera.position.lerp(camTargetRef.current.pos, 0.08);
        controls.target.lerp(camTargetRef.current.target, 0.08);
        if (camera.position.distanceTo(camTargetRef.current.pos) < 0.06) {
          camTargetRef.current.active = false;
        }
      }
      controls.update();

      // Update GPU Water Shader
      waterUniforms.uTime.value = t;
      waterUniforms.uFan1.value = curEval.fan1Spinning ? Math.max(0.45, curEval.fan1SpeedRatio) : 0.0;
      waterUniforms.uFan2.value = curEval.fan2Spinning ? 1.0 : 0.0;

      const waterTarget = new THREE.Color('#0f7680');
      if (curIn.temperature > 33) waterTarget.set('#2c7061');
      else if (curIn.temperature > 31) waterTarget.set('#1a7870');
      else if (curIn.temperature < 24) waterTarget.set('#0c5482');
      if (curIn.ph < 7.0) waterTarget.lerp(new THREE.Color('#4d7339'), 0.45);
      else if (curIn.ph > 9.0) waterTarget.lerp(new THREE.Color('#1d568c'), 0.45);
      waterUniforms.uBaseColor.value.lerp(waterTarget, 0.05);

      // Paddlewheel rotation + buoyant bobbing
      if (curEval.fan1Spinning) {
        fan1Rig.shaftGroup.rotation.x += dt * 10.0 * curEval.fan1SpeedRatio;
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 5.2) * 0.016;
      } else {
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 1.8) * 0.012;
      }
      if (curEval.fan2Spinning) {
        fan2Rig.shaftGroup.rotation.x += dt * 10.0;
        fan2Rig.group.position.y = 0.1 + Math.sin(t * 5.4 + 1) * 0.016;
      } else {
        fan2Rig.group.position.y = 0.1 + Math.sin(t * 1.8 + 1) * 0.012;
      }

      updateSplash(fan1Rig, curEval.fan1Spinning, curEval.fan1SpeedRatio, dt);
      updateSplash(fan2Rig, curEval.fan2Spinning, 1.0, dt);

      const f1RingMat = fan1Rig.statusRing.material as THREE.MeshBasicMaterial;
      const f2RingMat = fan2Rig.statusRing.material as THREE.MeshBasicMaterial;
      const isF1Error = ['F1', 'F2', 'F4', 'F5'].includes(curEval.activeFaultCode);
      const isF1Warn = curEval.activeFaultCode === 'F3';

      if (isF1Error) {
        f1RingMat.color.set('#f65b63');
        fan1Rig.faultHalo.color.set('#f65b63');
        fan1Rig.faultHalo.intensity = 1.6 + Math.sin(t * 18) * 1.2;
      } else if (isF1Warn) {
        f1RingMat.color.set('#f0bc5e');
        fan1Rig.faultHalo.color.set('#f0bc5e');
        fan1Rig.faultHalo.intensity = 1.2 + Math.sin(t * 8) * 0.5;
      } else if (curEval.fan1Spinning) {
        f1RingMat.color.set('#2ee08e');
        fan1Rig.faultHalo.intensity = 0;
      } else {
        f1RingMat.color.set('#4c6875');
        fan1Rig.faultHalo.intensity = 0;
      }

      f2RingMat.color.set(curEval.fan2Spinning ? '#1ee0d2' : '#4c6875');
      fan2Rig.faultHalo.intensity = curEval.fan2Spinning ? 0.55 : 0;
      fan2Rig.faultHalo.color.set('#1ee0d2');

      // Buoy bobbing + Wiper brush rotation
      buoyGroup.position.y = 0.08 + Math.sin(t * 2.2) * 0.04;
      buoyGroup.rotation.z = Math.sin(t * 1.6) * 0.035;
      if (curIn.wiperActive) wiperPivot.rotation.y += dt * 4.8;
      buoyLedMat.color.set(curEval.i2cAck ? '#1ee0d2' : Math.sin(t * 16) > 0 ? '#f65b63' : '#3a0e10');

      // Stack light beacon + Buzzer rings
      ledGreenMat.emissiveIntensity = curEval.ledColor === 'green' ? 2.2 : 0.06;
      ledYellowMat.emissiveIntensity = curEval.ledColor === 'yellow' ? 2.1 + Math.sin(t * 6) * 0.5 : 0.06;
      ledRedMat.emissiveIntensity = curEval.ledColor === 'red' ? 2.6 + Math.sin(t * 14) * 1.2 : 0.06;

      if (curEval.ledColor === 'green') {
        beaconLight.color.set('#2ee08e');
        beaconLight.intensity = 1.3;
      } else if (curEval.ledColor === 'yellow') {
        beaconLight.color.set('#f0bc5e');
        beaconLight.intensity = 1.9;
      } else {
        beaconLight.color.set('#f65b63');
        beaconLight.intensity = 2.6 + Math.sin(t * 14) * 1.1;
      }

      buzzerRings.forEach((ring, idx) => {
        const mat = ring.material as THREE.MeshBasicMaterial;
        if (curEval.buzzerOn) {
          const phase = (t * 1.1 + idx / 3) % 1;
          const s = 1 + phase * 8.5;
          ring.scale.set(s, s, 1);
          mat.opacity = (1 - phase) * 0.72;
        } else {
          mat.opacity = 0;
        }
      });

      // Signal pulses
      i2cCable.pulse.position.copy(i2cCable.curve.getPoint((t * 0.65) % 1));
      (i2cCable.pulse.material as THREE.MeshBasicMaterial).color.set(curEval.i2cAck ? '#1ee0d2' : '#f65b63');
      fan1Cable.pulse.position.copy(fan1Cable.curve.getPoint((t * 0.8) % 1));
      fan1Cable.pulse.visible = curEval.fan1RelayOut || curEval.activeFaultCode === 'F5';
      (fan1Cable.pulse.material as THREE.MeshBasicMaterial).color.set(isF1Error ? '#f65b63' : '#f0bc5e');
      fan2Cable.pulse.position.copy(fan2Cable.curve.getPoint((t * 0.85 + 0.4) % 1));
      fan2Cable.pulse.visible = curEval.fan2RelayOut;

      // Shrimp swimming behavior
      const stress = curEval.shrimpStress;
      for (let i = 0; i < shrimpCount; i++) {
        const s = shrimpData[i];
        const a = s.angle + t * s.speed * (1 + stress * 1.6);
        dummy.position.set(
          Math.cos(a) * s.radiusX,
          Math.min(-0.1, s.depth + stress * 0.56 + Math.sin(t * 3 + s.phase) * 0.07),
          Math.sin(a) * s.radiusZ
        );
        dummy.rotation.y = -a;
        dummy.rotation.z = Math.sin(t * 8 + s.phase) * (0.08 + stress * 0.16);
        dummy.updateMatrix();
        shrimpMesh.setMatrixAt(i, dummy.matrix);
      }
      shrimpMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
    };

    animate();

    const onResize = () => {
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.removeEventListener('start', stopAutoCam);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className={`canvas-stage ${compact ? 'canvas-stage-compact' : ''}`}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="camera-bar">
        {(Object.keys(CAM_PRESETS) as CamPreset[]).map((key) => (
          <button
            key={key}
            type="button"
            className={`cam-btn ${camPreset === key ? 'active' : ''}`}
            onClick={() => handlePreset(key)}
          >
            {CAM_PRESETS[key].label}
          </button>
        ))}
      </div>

      {showHud && (
        <div className="hud-telemetry-bar">
          <div className="hud-pill">
            <div className="hud-lbl">Nhiệt độ (I2C)</div>
            <div className="hud-val" style={{ color: inputs.temperature > 31 || inputs.temperature < 27 ? 'var(--signal-gold)' : 'var(--signal-aqua)' }}>
              {evalState.i2cAck ? `${inputs.temperature.toFixed(1)} °C` : 'NACK'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Độ pH (I2C)</div>
            <div className="hud-val" style={{ color: inputs.ph < 7.5 || inputs.ph > 8.5 ? 'var(--signal-gold)' : 'var(--signal-aqua)' }}>
              {evalState.i2cAck ? inputs.ph.toFixed(2) : 'NACK'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Dòng ADC 12-bit</div>
            <div className="hud-val">
              {evalState.adc12Current} <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>({evalState.fan1CurrentAmp}A)</span>
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Quạt 1 / Quạt 2</div>
            <div className="hud-val">
              <span style={{ color: evalState.fan1Spinning ? 'var(--signal-emerald)' : 'var(--ink-muted)' }}>
                {evalState.fan1Spinning ? 'BẬT' : 'TẮT'}
              </span>
              {' / '}
              <span style={{ color: evalState.fan2Spinning ? 'var(--signal-aqua)' : 'var(--ink-muted)' }}>
                {evalState.fan2Spinning ? 'BẬT' : 'TẮT'}
              </span>
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Trạng thái</div>
            <div
              className="hud-val"
              style={{
                color:
                  evalState.alertLevel === 2
                    ? 'var(--signal-crimson)'
                    : evalState.alertLevel === 1
                    ? 'var(--signal-gold)'
                    : 'var(--signal-emerald)',
              }}
            >
              {evalState.primaryBadge}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

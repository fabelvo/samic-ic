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
  overview: { pos: [11.5, 8.2, 11.2], target: [0, 0.2, 0], label: 'Toàn cảnh ao' },
  fans: { pos: [2.2, 4.2, 7.6], target: [-0.8, 0.3, 0.2], label: 'Quạt nước 1 & 2' },
  buoy: { pos: [5.4, 2.7, 3.6], target: [3.2, 0.1, -0.8], label: 'Phao cảm biến I2C' },
  cabinet: { pos: [10.4, 3.3, -1.6], target: [7.6, 1.35, -3.2], label: 'Tủ điện SAMIC' },
};

export const Pond3DScene: React.FC<Pond3DSceneProps> = ({ inputs, evalState, compact = false, showHud = true }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVisible = useInViewport(containerRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const [camPreset, setCamPreset] = useState<CamPreset>('overview');

  useEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);
  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAM_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAM_PRESETS.overview.target),
    active: false,
  });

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
    scene.background = new THREE.Color('#05121a');
    scene.fog = new THREE.FogExp2('#05121a', 0.022);

    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(...CAM_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 3.2;
    controls.maxDistance = 24;
    controls.target.set(...CAM_PRESETS.overview.target);

    const stopAutoCam = () => {
      camTargetRef.current.active = false;
    };
    controls.addEventListener('start', stopAutoCam);

    // Lighting
    const hemiLight = new THREE.HemisphereLight('#8ce0f0', '#0a1e26', 0.78);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#fff6e5', 1.35);
    dirLight.position.set(10, 16, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 36;
    const d = 12;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#1bd6c9', 0.55);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    // Ground & Embankment (Bờ ao lót bạt HDPE siêu thâm canh ĐBSCL)
    const groundGeo = new THREE.PlaneGeometry(52, 52);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#0c1c23', roughness: 0.92, metalness: 0.04 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    scene.add(ground);

    // Pond embankments (4 sides around a 14 x 9.6 pond)
    const bankMat = new THREE.MeshStandardMaterial({ color: '#182c36', roughness: 0.85, metalness: 0.06 });
    const linerMat = new THREE.MeshStandardMaterial({ color: '#0a1b24', roughness: 0.6, metalness: 0.15 });
    const createBank = (w: number, h: number, depth: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), bankMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      m.castShadow = true;
      scene.add(m);
    };
    createBank(17.6, 0.9, 1.8, 0, 0.1, -5.7); // Back bank
    createBank(17.6, 0.9, 1.8, 0, 0.1, 5.7); // Front bank
    createBank(1.8, 0.9, 9.6, -7.9, 0.1, 0); // Left bank
    createBank(2.4, 0.9, 9.6, 8.2, 0.1, 0); // Right bank (wide for cabinet & walkway)

    // Pond floor (underwater HDPE liner)
    const pondFloor = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 9.8), linerMat);
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.y = -1.35;
    pondFloor.receiveShadow = true;
    scene.add(pondFloor);

    // Underwater liner walls
    const wallMat = new THREE.MeshStandardMaterial({ color: '#0d2633', roughness: 0.7 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 1.8), wallMat);
    backWall.position.set(0, -0.45, -4.8);
    scene.add(backWall);

    // Inspection Walkway Bridge from right bank to Sensor Buoy
    const bridgeGroup = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: '#455a64', roughness: 0.8 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.1, 0.9), deckMat);
    deck.position.set(5.55, 0.62, -0.8);
    deck.castShadow = true;
    bridgeGroup.add(deck);
    const postMat = new THREE.MeshStandardMaterial({ color: '#78909c', metalness: 0.6, roughness: 0.4 });
    [4.0, 5.5, 7.0].forEach((px) => {
      [-0.4, 0.4].forEach((pz) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8), postMat);
        p.position.set(px, -0.1, -0.8 + pz);
        bridgeGroup.add(p);
      });
    });
    scene.add(bridgeGroup);

    // GPU-Accelerated Water Shader (Zero CPU vertex loops, Zero double transmission render pass)
    const waterGeo = new THREE.PlaneGeometry(14.0, 9.6, 48, 34);
    waterGeo.rotateX(-Math.PI / 2);
    const waterUniforms = {
      uTime: { value: 0 },
      uFan1: { value: 1.0 },
      uFan2: { value: 0.0 },
      uBaseColor: { value: new THREE.Color('#0c6973') },
      uDeepColor: { value: new THREE.Color('#062c38') },
    };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        uniform float uFan1;
        uniform float uFan2;
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 p = position;
          float base = sin(p.x * 0.75 + uTime * 1.8) * 0.032 + cos(p.z * 0.9 - uTime * 1.4) * 0.024;
          float d1 = length(p.xz - vec2(-2.4, -1.5));
          float d2 = length(p.xz - vec2(-2.4, 2.2));
          float w1 = uFan1 * sin(d1 * 3.8 - uTime * 9.5) * exp(-d1 * 0.36) * 0.11;
          float w2 = uFan2 * sin(d2 * 3.8 - uTime * 9.5) * exp(-d2 * 0.36) * 0.11;
          p.y += base + w1 + w2;
          vWave = base + w1 + w2;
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
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vWorldPos;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.4);
          vec3 col = mix(uDeepColor, uBaseColor, 0.55 + fresnel * 0.45);
          float crest = smoothstep(0.045, 0.11, vWave);
          col = mix(col, vec3(0.75, 0.96, 1.0), crest * 0.6);
          float d1 = length(vWorldPos.xz - vec2(-2.4, -1.5));
          float d2 = length(vWorldPos.xz - vec2(-2.4, 2.2));
          float foam1 = uFan1 * smoothstep(2.2, 0.4, d1) * (0.45 + 0.55 * sin(d1 * 8.0 - uTime * 11.0));
          float foam2 = uFan2 * smoothstep(2.2, 0.4, d2) * (0.45 + 0.55 * sin(d2 * 8.0 - uTime * 11.0));
          col = mix(col, vec3(0.84, 0.98, 1.0), clamp((foam1 + foam2) * 0.38, 0.0, 0.65));
          gl_FragColor = vec4(col, 0.84);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.05;
    scene.add(waterMesh);

    // Helper: Build a detailed 3D Paddlewheel Aerator (Quạt cánh guồng 1-2 HP)
    interface AeratorRig {
      group: THREE.Group;
      shaftGroup: THREE.Group;
      motorMesh: THREE.Mesh;
      statusRing: THREE.Mesh;
      splashPoints: THREE.Points;
      splashVel: Float32Array;
      splashOrig: Float32Array;
      faultHalo: THREE.PointLight;
    }

    const buildAerator = (x: number, z: number, accentHex: string): AeratorRig => {
      const group = new THREE.Group();
      group.position.set(x, 0.1, z);

      const pontoonMat = new THREE.MeshStandardMaterial({ color: '#1b3d4d', roughness: 0.45, metalness: 0.1 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#b0c7d1', roughness: 0.35, metalness: 0.78 });
      const motorMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4, metalness: 0.45 });
      const bladeMat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.5, metalness: 0.1 });

      // 3 HDPE pontoons
      [-2.1, 0, 2.1].forEach((px) => {
        const pontoon = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.5, 6, 12), pontoonMat);
        pontoon.rotation.x = Math.PI / 2;
        pontoon.position.set(px, -0.02, 0);
        pontoon.castShadow = true;
        group.add(pontoon);
      });

      // Steel frame bars
      const frame = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.7), metalMat);
      frame.position.set(0, 0.22, -0.35);
      group.add(frame);

      // Electric Motor + Gearbox in center
      const motorMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 16), motorMat);
      motorMesh.rotation.z = Math.PI / 2;
      motorMesh.position.set(0, 0.48, -0.32);
      motorMesh.castShadow = true;
      group.add(motorMesh);

      const statusRingMat = new THREE.MeshBasicMaterial({ color: '#28d186' });
      const statusRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 24), statusRingMat);
      statusRing.rotation.x = Math.PI / 2;
      statusRing.position.set(0, 0.86, -0.32);
      group.add(statusRing);

      // Rotating Shaft + 4 Paddlewheels (each with 8 paddles)
      const shaftGroup = new THREE.Group();
      shaftGroup.position.set(0, 0.22, 0.35);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.4, 12), metalMat);
      shaft.rotation.z = Math.PI / 2;
      shaftGroup.add(shaft);

      [-1.55, -0.65, 0.65, 1.55].forEach((wx) => {
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12), metalMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.x = wx;
        shaftGroup.add(hub);

        for (let b = 0; b < 8; b++) {
          const angle = (b / 8) * Math.PI * 2;
          const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.035), bladeMat);
          paddle.position.set(wx, Math.sin(angle) * 0.28, Math.cos(angle) * 0.28);
          paddle.rotation.x = -angle;
          paddle.castShadow = true;
          shaftGroup.add(paddle);
        }
      });
      group.add(shaftGroup);

      // Splash Particle System
      const count = 140;
      const posArr = new Float32Array(count * 3);
      const velArr = new Float32Array(count * 3);
      const origArr = new Float32Array(count * 3);
      const wheelXs = [-1.55, -0.65, 0.65, 1.55];
      for (let i = 0; i < count; i++) {
        const wx = wheelXs[i % 4] + (Math.random() - 0.5) * 0.36;
        origArr[i * 3] = wx;
        origArr[i * 3 + 1] = 0.05;
        origArr[i * 3 + 2] = 0.42 + (Math.random() - 0.5) * 0.25;
        posArr[i * 3] = origArr[i * 3];
        posArr[i * 3 + 1] = -2; // hidden initially
        posArr[i * 3 + 2] = origArr[i * 3 + 2];
        velArr[i * 3] = (Math.random() - 0.5) * 0.6;
        velArr[i * 3 + 1] = 1.2 + Math.random() * 1.4;
        velArr[i * 3 + 2] = 1.4 + Math.random() * 1.8;
      }
      const splashGeo = new THREE.BufferGeometry();
      splashGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const splashMat = new THREE.PointsMaterial({
        color: '#b8f7ff',
        size: 0.12,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const splashPoints = new THREE.Points(splashGeo, splashMat);
      group.add(splashPoints);

      const faultHalo = new THREE.PointLight('#f4585f', 0, 4.5);
      faultHalo.position.set(0, 0.9, -0.3);
      group.add(faultHalo);

      scene.add(group);
      return { group, shaftGroup, motorMesh, statusRing, splashPoints, splashVel: velArr, splashOrig: origArr, faultHalo };
    };

    const fan1Rig = buildAerator(-2.4, -1.5, '#1982a6'); // Quạt 1 — Nhóm chính
    const fan2Rig = buildAerator(-2.4, 2.2, '#2d7a64'); // Quạt 2 — Tăng cường / Dự phòng

    // Floating I2C Sensor Buoy (Phao đo Nhiệt độ + pH + Chổi gạt)
    const buoyGroup = new THREE.Group();
    buoyGroup.position.set(3.2, 0.08, -0.8);

    const buoyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.14, 12, 24),
      new THREE.MeshStandardMaterial({ color: '#e69c24', roughness: 0.38, metalness: 0.1 })
    );
    buoyRing.rotation.x = Math.PI / 2;
    buoyGroup.add(buoyRing);

    const buoyBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: '#d7e6ec', roughness: 0.45 })
    );
    buoyBox.position.y = 0.25;
    buoyGroup.add(buoyBox);

    // Mini solar panel on top of buoy
    const solar = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.04, 0.48),
      new THREE.MeshStandardMaterial({ color: '#14294a', roughness: 0.2, metalness: 0.65 })
    );
    solar.position.set(0, 0.62, 0);
    solar.rotation.x = 0.25;
    buoyGroup.add(solar);

    // Submerged Temp & pH I2C probes
    const probeMat = new THREE.MeshStandardMaterial({ color: '#9eb6c2', metalness: 0.85, roughness: 0.22 });
    const tempProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 10), probeMat);
    tempProbe.position.set(-0.16, -0.45, 0);
    buoyGroup.add(tempProbe);

    const phProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 10), probeMat);
    phProbe.position.set(0.16, -0.45, 0);
    buoyGroup.add(phProbe);

    // Biofouling Wiper Brush Arm
    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(0, -0.82, 0);
    const wiperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.05, 0.07),
      new THREE.MeshStandardMaterial({ color: '#1bd6c9', emissive: '#094a46', emissiveIntensity: 0.4 })
    );
    wiperPivot.add(wiperArm);
    buoyGroup.add(wiperPivot);

    const buoyLedMat = new THREE.MeshBasicMaterial({ color: '#1bd6c9' });
    const buoyLed = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), buoyLedMat);
    buoyLed.position.set(0, 0.49, 0.24);
    buoyGroup.add(buoyLed);
    scene.add(buoyGroup);

    // Shoreline SAMIC Control Cabinet & Industrial Alarm Beacon Tower
    const cabinetGroup = new THREE.Group();
    cabinetGroup.position.set(7.9, 0.55, -3.1);

    const legMat = new THREE.MeshStandardMaterial({ color: '#455a64', metalness: 0.7, roughness: 0.4 });
    [-0.45, 0.45].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), legMat);
      leg.position.set(lx, 0.45, 0);
      cabinetGroup.add(leg);
    });

    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.45, 0.72),
      new THREE.MeshStandardMaterial({ color: '#263a45', roughness: 0.45, metalness: 0.4 })
    );
    boxBody.position.set(0, 1.5, 0);
    boxBody.castShadow = true;
    cabinetGroup.add(boxBody);

    // Glowing SAMIC PCB visible on front panel
    const pcbMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.65),
      new THREE.MeshStandardMaterial({ color: '#0b473a', emissive: '#118a7e', emissiveIntensity: 0.5 })
    );
    pcbMesh.position.set(-0.585, 1.55, 0);
    pcbMesh.rotation.y = -Math.PI / 2;
    cabinetGroup.add(pcbMesh);

    const chipMini = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: '#141a1f', roughness: 0.3, metalness: 0.6 })
    );
    chipMini.position.set(-0.6, 1.55, 0);
    cabinetGroup.add(chipMini);

    // 3-Color Alarm Beacon Tower on top of cabinet
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 10), legMat);
    pole.position.set(0, 2.38, 0);
    cabinetGroup.add(pole);

    const ledGreenMat = new THREE.MeshStandardMaterial({ color: '#1b4732', emissive: '#28d186', emissiveIntensity: 1.4 });
    const ledYellowMat = new THREE.MeshStandardMaterial({ color: '#4d3c16', emissive: '#ebb75a', emissiveIntensity: 0.08 });
    const ledRedMat = new THREE.MeshStandardMaterial({ color: '#4d191c', emissive: '#f4585f', emissiveIntensity: 0.08 });

    const lensG = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.17, 16), ledGreenMat);
    lensG.position.set(0, 2.66, 0);
    cabinetGroup.add(lensG);

    const lensY = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.17, 16), ledYellowMat);
    lensY.position.set(0, 2.85, 0);
    cabinetGroup.add(lensY);

    const lensR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.17, 16), ledRedMat);
    lensR.position.set(0, 3.04, 0);
    cabinetGroup.add(lensR);

    const beaconLight = new THREE.PointLight('#28d186', 1.6, 8);
    beaconLight.position.set(0, 3.1, 0);
    cabinetGroup.add(beaconLight);

    // Expanding 3D Buzzer Acoustic Wave Rings
    const buzzerRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const rMat = new THREE.MeshBasicMaterial({ color: '#f4585f', transparent: true, opacity: 0, side: THREE.DoubleSide });
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 28), rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(0, 3.12, 0);
      cabinetGroup.add(rMesh);
      buzzerRings.push(rMesh);
    }

    scene.add(cabinetGroup);

    // Signal Cables with Animated Data Pulses (I2C Buoy -> Cabinet, Cabinet -> Fan1, Cabinet -> Fan2)
    const buildCable = (pts: THREE.Vector3[], color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 36, 0.032, 8, false),
        new THREE.MeshStandardMaterial({ color: '#2b404d', roughness: 0.6 })
      );
      scene.add(tube);

      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshBasicMaterial({ color })
      );
      scene.add(pulse);
      return { curve, pulse };
    };

    const i2cCable = buildCable(
      [
        new THREE.Vector3(3.2, 0.45, -0.8),
        new THREE.Vector3(5.2, 0.68, -0.8),
        new THREE.Vector3(7.1, 0.72, -1.6),
        new THREE.Vector3(7.5, 1.5, -2.9),
      ],
      '#1bd6c9'
    );

    const fan1Cable = buildCable(
      [
        new THREE.Vector3(7.4, 1.4, -3.1),
        new THREE.Vector3(4.5, 0.6, -4.6),
        new THREE.Vector3(-2.4, 0.6, -4.6),
        new THREE.Vector3(-2.4, 0.55, -1.8),
      ],
      '#ebb75a'
    );

    const fan2Cable = buildCable(
      [
        new THREE.Vector3(7.4, 1.3, -3.0),
        new THREE.Vector3(5.5, 0.55, 4.7),
        new THREE.Vector3(-2.4, 0.55, 4.7),
        new THREE.Vector3(-2.4, 0.55, 1.9),
      ],
      '#28d186'
    );

    // 3D Whiteleg Shrimp School (InstancedMesh — 75 stylized shrimp swimming underwater)
    const shrimpCount = 75;
    const shrimpGeo = new THREE.CapsuleGeometry(0.045, 0.22, 4, 8);
    shrimpGeo.rotateX(Math.PI / 2);
    const shrimpMat = new THREE.MeshStandardMaterial({
      color: '#f2b89b',
      emissive: '#592e1b',
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });
    const shrimpMesh = new THREE.InstancedMesh(shrimpGeo, shrimpMat, shrimpCount);
    const shrimpData = Array.from({ length: shrimpCount }, (_, idx) => ({
      angle: (idx / shrimpCount) * Math.PI * 2 + Math.random(),
      radiusX: 1.5 + Math.random() * 4.5,
      radiusZ: 1.0 + Math.random() * 2.8,
      speed: 0.35 + Math.random() * 0.45,
      depth: -0.95 + Math.random() * 0.55,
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
      mat.opacity = 0.85;
      for (let i = 0; i < arr.length / 3; i++) {
        let y = arr[i * 3 + 1];
        if (y < 0.0) {
          arr[i * 3] = rig.splashOrig[i * 3];
          arr[i * 3 + 1] = 0.08 + Math.random() * 0.15;
          arr[i * 3 + 2] = rig.splashOrig[i * 3 + 2];
          rig.splashVel[i * 3 + 1] = (1.1 + Math.random() * 1.4) * Math.max(0.45, speedRatio);
        } else {
          arr[i * 3] += rig.splashVel[i * 3] * dt;
          arr[i * 3 + 1] += rig.splashVel[i * 3 + 1] * dt;
          arr[i * 3 + 2] += rig.splashVel[i * 3 + 2] * dt * Math.max(0.5, speedRatio);
          rig.splashVel[i * 3 + 1] -= 4.8 * dt;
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

      // Smooth camera transition
      if (camTargetRef.current.active) {
        camera.position.lerp(camTargetRef.current.pos, 0.075);
        controls.target.lerp(camTargetRef.current.target, 0.075);
        if (camera.position.distanceTo(camTargetRef.current.pos) < 0.06) {
          camTargetRef.current.active = false;
        }
      }
      controls.update();

      // Update GPU Water Shader uniforms (Zero CPU vertex loops)
      waterUniforms.uTime.value = t;
      waterUniforms.uFan1.value = curEval.fan1Spinning ? Math.max(0.45, curEval.fan1SpeedRatio) : 0.0;
      waterUniforms.uFan2.value = curEval.fan2Spinning ? 1.0 : 0.0;

      const waterTargetColor = new THREE.Color('#0d6f78');
      if (curIn.temperature > 33) waterTargetColor.set('#2d6b5e');
      else if (curIn.temperature > 31) waterTargetColor.set('#18736c');
      else if (curIn.temperature < 24) waterTargetColor.set('#0c4f7a');
      if (curIn.ph < 7.0) waterTargetColor.lerp(new THREE.Color('#4a6e38'), 0.45);
      else if (curIn.ph > 9.0) waterTargetColor.lerp(new THREE.Color('#1d5285'), 0.45);
      waterUniforms.uBaseColor.value.lerp(waterTargetColor, 0.05);

      // Fan 1 & Fan 2 Rotation + Fault Visuals
      if (curEval.fan1Spinning) {
        fan1Rig.shaftGroup.rotation.x += dt * 9.5 * curEval.fan1SpeedRatio;
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 5) * 0.015;
      } else {
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 1.8) * 0.012;
      }
      if (curEval.fan2Spinning) {
        fan2Rig.shaftGroup.rotation.x += dt * 9.5;
        fan2Rig.group.position.y = 0.1 + Math.sin(t * 5.2 + 1) * 0.015;
      } else {
        fan2Rig.group.position.y = 0.1 + Math.sin(t * 1.8 + 1) * 0.012;
      }

      updateSplash(fan1Rig, curEval.fan1Spinning, curEval.fan1SpeedRatio, dt);
      updateSplash(fan2Rig, curEval.fan2Spinning, 1.0, dt);

      // Fan 1 fault visual ring & halo
      const f1RingMat = fan1Rig.statusRing.material as THREE.MeshBasicMaterial;
      const f2RingMat = fan2Rig.statusRing.material as THREE.MeshBasicMaterial;
      const isF1Error = ['F1', 'F2', 'F4', 'F5'].includes(curEval.activeFaultCode);
      const isF1Warn = curEval.activeFaultCode === 'F3';

      if (isF1Error) {
        f1RingMat.color.set('#f4585f');
        fan1Rig.faultHalo.color.set('#f4585f');
        fan1Rig.faultHalo.intensity = 1.6 + Math.sin(t * 18) * 1.2;
      } else if (isF1Warn) {
        f1RingMat.color.set('#ebb75a');
        fan1Rig.faultHalo.color.set('#ebb75a');
        fan1Rig.faultHalo.intensity = 1.2 + Math.sin(t * 8) * 0.5;
      } else if (curEval.fan1Spinning) {
        f1RingMat.color.set('#28d186');
        fan1Rig.faultHalo.intensity = 0;
      } else {
        f1RingMat.color.set('#4c6875');
        fan1Rig.faultHalo.intensity = 0;
      }

      f2RingMat.color.set(curEval.fan2Spinning ? '#1bd6c9' : '#4c6875');
      fan2Rig.faultHalo.intensity = curEval.fan2Spinning ? 0.6 : 0;
      fan2Rig.faultHalo.color.set('#1bd6c9');

      // Buoy bobbing + Wiper brush rotation + I2C LED
      buoyGroup.position.y = 0.08 + Math.sin(t * 2.2) * 0.04;
      buoyGroup.rotation.z = Math.sin(t * 1.7) * 0.04;
      if (curIn.wiperActive) {
        wiperPivot.rotation.y += dt * 4.5;
      }
      buoyLedMat.color.set(curEval.i2cAck ? '#1bd6c9' : Math.sin(t * 16) > 0 ? '#f4585f' : '#3a0e10');

      // Alarm Beacon Tower & Buzzer Acoustic Waves
      ledGreenMat.emissiveIntensity = curEval.ledColor === 'green' ? 2.2 : 0.06;
      ledYellowMat.emissiveIntensity = curEval.ledColor === 'yellow' ? 2.1 + Math.sin(t * 6) * 0.5 : 0.06;
      ledRedMat.emissiveIntensity = curEval.ledColor === 'red' ? 2.5 + Math.sin(t * 14) * 1.2 : 0.06;

      if (curEval.ledColor === 'green') {
        beaconLight.color.set('#28d186');
        beaconLight.intensity = 1.3;
      } else if (curEval.ledColor === 'yellow') {
        beaconLight.color.set('#ebb75a');
        beaconLight.intensity = 1.8;
      } else {
        beaconLight.color.set('#f4585f');
        beaconLight.intensity = 2.4 + Math.sin(t * 14) * 1.1;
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

      // Animated Signal Pulses along cables
      const pI2C = (t * 0.65) % 1;
      i2cCable.pulse.position.copy(i2cCable.curve.getPoint(pI2C));
      (i2cCable.pulse.material as THREE.MeshBasicMaterial).color.set(curEval.i2cAck ? '#1bd6c9' : '#f4585f');

      const pF1 = (t * 0.8) % 1;
      fan1Cable.pulse.position.copy(fan1Cable.curve.getPoint(pF1));
      fan1Cable.pulse.visible = curEval.fan1RelayOut || curEval.activeFaultCode === 'F5';
      (fan1Cable.pulse.material as THREE.MeshBasicMaterial).color.set(isF1Error ? '#f4585f' : '#ebb75a');

      const pF2 = (t * 0.85 + 0.4) % 1;
      fan2Cable.pulse.position.copy(fan2Cable.curve.getPoint(pF2));
      fan2Cable.pulse.visible = curEval.fan2RelayOut;

      // Shrimp School Behavior (stress -> faster erratic movement + surfacing)
      const stress = curEval.shrimpStress;
      for (let i = 0; i < shrimpCount; i++) {
        const s = shrimpData[i];
        const a = s.angle + t * s.speed * (1 + stress * 1.6);
        const sx = Math.cos(a) * s.radiusX;
        const sz = Math.sin(a) * s.radiusZ;
        const sy = s.depth + stress * 0.58 + Math.sin(t * 3 + s.phase) * 0.08;
        dummy.position.set(sx, Math.min(-0.1, sy), sz);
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
              {evalState.i2cAck ? `${inputs.temperature.toFixed(1)} °C` : 'NACK / ERR'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Độ pH (I2C)</div>
            <div className="hud-val" style={{ color: inputs.ph < 7.5 || inputs.ph > 8.5 ? 'var(--signal-gold)' : 'var(--signal-aqua)' }}>
              {evalState.i2cAck ? inputs.ph.toFixed(2) : 'NACK / ERR'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Dòng Quạt 1 (ADC 12b)</div>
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
            <div className="hud-lbl">Trạng thái SAMIC</div>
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

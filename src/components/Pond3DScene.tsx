import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';
import { useFullscreen } from '../hooks/useFullscreen';

interface Pond3DSceneProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  compact?: boolean;
  showHud?: boolean;
  embed?: boolean;
}

type CamPreset = 'overview' | 'fans' | 'buoy' | 'cabinet';

const CAM_PRESETS: Record<CamPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [12.6, 8.4, 12.2], target: [0.8, 0.4, -0.4], label: 'Toàn cảnh' },
  fans: { pos: [1.8, 3.8, 7.0], target: [-2.0, 0.25, 0.3], label: 'Quạt 1 & 2' },
  buoy: { pos: [5.4, 2.5, 3.1], target: [3.2, 0.2, -0.8], label: 'Phao I2C' },
  cabinet: { pos: [2.2, 3.6, -0.4], target: [8.0, 2.7, -3.1], label: 'Tủ điện SAMIC' },
};

function createSolarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b1e44';
  ctx.fillRect(0, 0, 256, 256);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(72, 162, 255, 0.28)');
  g.addColorStop(1, 'rgba(8, 22, 60, 0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#a8d1f5';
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

export const Pond3DScene: React.FC<Pond3DSceneProps> = ({ inputs, evalState, compact = false, showHud = true, embed = false }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVisible = useInViewport(containerRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const [camPreset, setCamPreset] = useState<CamPreset>('overview');
  const { isFullscreen, toggleFullscreen } = useFullscreen(stageRef);

  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAM_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAM_PRESETS.overview.target),
    active: false,
  });

  useEffect(() => {
    visibleRef.current = isVisible || isFullscreen;
  }, [isVisible, isFullscreen]);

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
    scene.fog = new THREE.FogExp2('#071a26', 0.0145);

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    const camera = new THREE.PerspectiveCamera(41, width / height, 0.1, 160);
    camera.position.set(...CAM_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    el.appendChild(renderer.domElement);

    // Baked Studio HDRI Reflections (zero runtime FPS cost!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Post-Processing Pipeline: Selective HDR UnrealBloomPass
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.52, 0.45, 0.84);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI / 2 - 0.035;
    controls.minDistance = 3.0;
    controls.maxDistance = 26;
    controls.target.set(...CAM_PRESETS.overview.target);

    const stopAutoCam = () => {
      camTargetRef.current.active = false;
    };
    controls.addEventListener('start', stopAutoCam);

    // Atmospheric Mekong Golden-Dusk Sky Dome + Solar Disc (GLSL Shader)
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 1.45, 0.0, 1.0);
          vec3 horizon = vec3(0.08, 0.25, 0.34);
          vec3 midSky  = vec3(0.03, 0.12, 0.20);
          vec3 zenith  = vec3(0.015, 0.05, 0.10);
          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.35, h));
          col = mix(col, zenith, smoothstep(0.3, 1.0, h));

          vec3 sunDir = normalize(vec3(0.62, 0.24, -0.74));
          float sunDot = max(dot(vDir, sunDir), 0.0);
          float halo = pow(sunDot, 10.0) * 0.42;
          float disc = smoothstep(0.9965, 0.999, sunDot) * 1.8;
          col += vec3(1.0, 0.72, 0.40) * halo + vec3(1.4, 1.15, 0.85) * disc;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(85, 28, 18), skyMat));

    // Lighting
    scene.add(new THREE.HemisphereLight('#96e9f7', '#081a24', 0.72));
    const sunLight = new THREE.DirectionalLight('#ffefd1', 1.45);
    sunLight.position.set(14, 15, -11);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight('#2ee2d4', 0.55);
    rimLight.position.set(-11, 7, 10);
    scene.add(rimLight);

    // Surrounding Terrain
    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({ color: '#091821', roughness: 0.92, metalness: 0.05 })
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.35;
    scene.add(terrain);

    // Concrete Perimeter Walkway & Sloped HDPE Pond Liner Embankments
    const curbMat = new THREE.MeshStandardMaterial({ color: '#243a47', roughness: 0.72, metalness: 0.12 });
    const hdpeMat = new THREE.MeshStandardMaterial({ color: '#0a1c26', roughness: 0.45, metalness: 0.24 });
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      scene.add(m);
    };
    addBox(18.6, 0.92, 2.0, 0, 0.1, -5.8, curbMat);
    addBox(18.6, 0.92, 2.0, 0, 0.1, 5.8, curbMat);
    addBox(2.0, 0.92, 9.6, -8.3, 0.1, 0, curbMat);
    addBox(3.0, 0.92, 9.6, 8.8, 0.1, 0, curbMat);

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

    // Animated Underwater Caustics Floor Shader (Voronoi-style shimmering sun light on HDPE liner!)
    const floorUniforms = { uTime: { value: 0 } };
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        float caustic(vec2 p, float t) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float minDist = 1.0;
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 nb = vec2(float(x), float(y));
              vec2 pt = nb + 0.5 + 0.42 * sin(t + 6.2831 * fract(sin(vec2(dot(i + nb, vec2(127.1, 311.7)), dot(i + nb, vec2(269.5, 183.3)))) * 43758.5453));
              minDist = min(minDist, length(pt - f));
            }
          }
          return pow(minDist, 2.6);
        }
        void main() {
          vec2 uv = vUv * vec2(11.0, 7.5);
          float c1 = caustic(uv + vec2(uTime * 0.14, uTime * 0.08), uTime * 0.9);
          float c2 = caustic(uv * 1.4 - vec2(uTime * 0.1, -uTime * 0.12), uTime * 1.1);
          float light = clamp((c1 + c2) * 0.72, 0.0, 1.0);
          vec3 base = vec3(0.03, 0.10, 0.14);
          vec3 glow = vec3(0.14, 0.54, 0.62);
          gl_FragColor = vec4(mix(base, glow, light * 0.62), 1.0);
        }
      `,
    });
    const pondFloor = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 9.8), floorMat);
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.y = -1.25;
    scene.add(pondFloor);

    // Central Siphon Drain Pit Ring
    const siphonRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.74, 28),
      new THREE.MeshStandardMaterial({ color: '#1f5466', roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide })
    );
    siphonRing.rotation.x = -Math.PI / 2;
    siphonRing.position.set(0.3, -1.22, 0);
    scene.add(siphonRing);

    // Detailed Wooden Inspection Pier with Stainless Handrails
    const pierGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#614e3d', roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#b8d0dc', metalness: 0.84, roughness: 0.22 });
    for (let i = 0; i < 14; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.05), woodMat);
      plank.position.set(4.15 + i * 0.28, 0.64, -0.8);
      pierGroup.add(plank);
    }
    [-0.44, 0.44].forEach((pz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.1, 0.08), woodMat);
      beam.position.set(5.95, 0.56, -0.8 + pz);
      pierGroup.add(beam);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.85, 8), railMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(5.95, 1.24, -0.8 + pz);
      pierGroup.add(rail);
    });
    [4.2, 5.4, 6.6, 7.6].forEach((px) => {
      [-0.44, 0.44].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 2.35, 8), railMat);
        post.position.set(px, 0.12, -0.8 + pz);
        pierGroup.add(post);
      });
    });
    scene.add(pierGroup);

    // Next-Gen Gerstner GLSL Water Surface Shader (Sun Glints + Shoreline Foam + Aerator Wakes)
    const waterGeo = new THREE.PlaneGeometry(14.4, 9.6, 64, 44);
    waterGeo.rotateX(-Math.PI / 2);
    const waterUniforms = {
      uTime: { value: 0 },
      uFan1: { value: 1.0 },
      uFan2: { value: 0.0 },
      uBaseColor: { value: new THREE.Color('#0f7c88') },
      uDeepColor: { value: new THREE.Color('#052c38') },
      uSunDir: { value: new THREE.Vector3(0.62, 0.52, -0.58).normalize() },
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
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Multi-directional Gerstner-like surface displacement
          float g1 = sin(p.x * 0.85 + p.z * 0.35 + uTime * 2.0) * 0.03;
          float g2 = cos(p.z * 1.15 - p.x * 0.45 - uTime * 1.65) * 0.024;
          float g3 = sin((p.x - p.z) * 1.85 + uTime * 2.8) * 0.012;
          float d1 = length(p.xz - vec2(-2.4, -1.5));
          float d2 = length(p.xz - vec2(-2.4, 2.2));
          float w1 = uFan1 * sin(d1 * 4.5 - uTime * 11.0) * exp(-d1 * 0.33) * 0.115;
          float w2 = uFan2 * sin(d2 * 4.5 - uTime * 11.0) * exp(-d2 * 0.33) * 0.115;
          float h = g1 + g2 + g3 + w1 + w2;
          p.y += h;
          vWaveH = h;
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
        varying vec2 vUv;

        void main() {
          vec2 p = vWorldPos.xz;
          // Multi-frequency analytic wave micro-normals
          float nx = cos(p.x * 2.6 + uTime * 3.1) * 0.10 + cos((p.x - p.y) * 4.4 - uTime * 3.8) * 0.06 + sin(p.x * 7.2 + uTime * 4.5) * 0.025;
          float nz = sin(p.y * 2.8 - uTime * 2.5) * 0.10 + sin((p.x + p.y) * 4.1 + uTime * 3.4) * 0.06 + cos(p.y * 6.8 - uTime * 4.1) * 0.025;
          vec3 N = normalize(vec3(nx, 1.0, nz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 H = normalize(uSunDir + V);

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          float specSharp = pow(max(dot(N, H), 0.0), 120.0);
          float specSoft  = pow(max(dot(N, H), 0.0), 22.0);

          vec3 skyRefl = vec3(0.28, 0.65, 0.76);
          vec3 col = mix(uDeepColor, uBaseColor, clamp(0.55 + vWaveH * 2.6, 0.0, 1.0));
          col = mix(col, skyRefl, fresnel * 0.62);

          // Aerator directional whitewater plumes & expanding foam rings
          vec2 rel1 = p - vec2(-2.4, -1.5);
          float plume1 = uFan1 * exp(-abs(rel1.x) * 0.52) * smoothstep(-0.35, 0.55, rel1.y) * exp(-max(rel1.y, 0.0) * 0.32);
          float ring1 = uFan1 * smoothstep(2.8, 0.35, length(rel1)) * (0.5 + 0.5 * sin(length(rel1) * 9.5 - uTime * 13.5));

          vec2 rel2 = p - vec2(-2.4, 2.2);
          float plume2 = uFan2 * exp(-abs(rel2.x) * 0.52) * smoothstep(-0.35, 0.55, rel2.y) * exp(-max(rel2.y, 0.0) * 0.32);
          float ring2 = uFan2 * smoothstep(2.8, 0.35, length(rel2)) * (0.5 + 0.5 * sin(length(rel2) * 9.5 - uTime * 13.5));

          // Subtle shoreline & buoy contact foam
          float edgeX = min(vUv.x, 1.0 - vUv.x);
          float edgeY = min(vUv.y, 1.0 - vUv.y);
          float shoreFoam = smoothstep(0.032, 0.0, min(edgeX, edgeY)) * (0.55 + 0.45 * sin(p.x * 4.0 + p.y * 4.0 + uTime * 3.0));
          float buoyDist = length(p - vec2(3.2, -0.8));
          float buoyFoam = smoothstep(0.88, 0.48, buoyDist) * (0.5 + 0.5 * sin(buoyDist * 14.0 - uTime * 4.5));

          float foam = clamp((plume1 + plume2) * 0.58 + (ring1 + ring2) * 0.45 + smoothstep(0.055, 0.115, vWaveH) * 0.55 + shoreFoam * 0.35 + buoyFoam * 0.3, 0.0, 0.9);
          col = mix(col, vec3(0.88, 0.98, 1.0), foam * 0.74);

          // HDR sun glints (triggers soft selective UnrealBloom!)
          col += vec3(1.4, 1.2, 0.92) * specSharp * 1.15 + vec3(0.95, 0.78, 0.58) * specSoft * 0.22;

          gl_FragColor = vec4(col, 0.78);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.05;
    scene.add(waterMesh);

    // Detailed 3D Paddlewheel Aerator Builder + Electrical Fault Spark Emitter
    interface AeratorRig {
      group: THREE.Group;
      shaftGroup: THREE.Group;
      statusRing: THREE.Mesh;
      splashPoints: THREE.Points;
      splashVel: Float32Array;
      splashOrig: Float32Array;
      sparkPoints: THREE.Points;
      sparkVel: Float32Array;
      faultHalo: THREE.PointLight;
    }

    const buildAerator = (x: number, z: number, canopyColor: string): AeratorRig => {
      const group = new THREE.Group();
      group.position.set(x, 0.1, z);

      const pontoonMat = new THREE.MeshStandardMaterial({ color: '#113445', roughness: 0.35, metalness: 0.2 });
      const strapMat = new THREE.MeshStandardMaterial({ color: '#dceaf2', roughness: 0.18, metalness: 0.9 });
      const motorMat = new THREE.MeshStandardMaterial({ color: '#193b52', roughness: 0.3, metalness: 0.72 });
      const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.28, metalness: 0.3 });
      const bladeMat = new THREE.MeshStandardMaterial({ color: '#f2bf50', roughness: 0.36, metalness: 0.18 });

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

      [-0.5, -0.15].forEach((fz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.06, 0.09), strapMat);
        rail.position.set(0, 0.23, fz);
        group.add(rail);
      });

      const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.65, 16), motorMat);
      motorBody.rotation.z = Math.PI / 2;
      motorBody.position.set(-0.22, 0.48, -0.32);
      group.add(motorBody);

      const gearbox = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.34, 0.38),
        new THREE.MeshStandardMaterial({ color: '#263640', roughness: 0.38, metalness: 0.76 })
      );
      gearbox.position.set(0.24, 0.44, -0.1);
      group.add(gearbox);

      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.38, 1.02, 14, 1, false, 0, Math.PI),
        canopyMat
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.set(-0.08, 0.46, -0.32);
      group.add(canopy);

      // HDR Glowing Status Ring (blooms cleanly!)
      const statusRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.038, 8, 24),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#2ee08e').multiplyScalar(1.5) })
      );
      statusRing.rotation.x = Math.PI / 2;
      statusRing.position.set(-0.08, 0.96, -0.32);
      group.add(statusRing);

      [-2.15, 0, 2.15].forEach((bx) => {
        const brg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.18), strapMat);
        brg.position.set(bx, 0.26, 0.38);
        group.add(brg);
      });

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

      // Aerated Splash Droplets
      const count = 140;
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
        velArr[i * 3] = (Math.random() - 0.5) * 0.7;
        velArr[i * 3 + 1] = 1.25 + Math.random() * 1.5;
        velArr[i * 3 + 2] = 1.45 + Math.random() * 1.95;
      }
      const splashGeo = new THREE.BufferGeometry();
      splashGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const splashPoints = new THREE.Points(
        splashGeo,
        new THREE.PointsMaterial({ color: '#d8fbff', size: 0.13, transparent: true, opacity: 0.85, depthWrite: false })
      );
      group.add(splashPoints);

      // Electrical Arc Fault Spark Fountain (blooms brightly on F1/F2/F4/F5!)
      const sparkCount = 45;
      const sparkPos = new Float32Array(sparkCount * 3);
      const sparkVel = new Float32Array(sparkCount * 3);
      for (let i = 0; i < sparkCount; i++) {
        sparkPos[i * 3] = 0;
        sparkPos[i * 3 + 1] = -5;
        sparkPos[i * 3 + 2] = -0.32;
        sparkVel[i * 3] = (Math.random() - 0.5) * 2.4;
        sparkVel[i * 3 + 1] = 1.4 + Math.random() * 2.4;
        sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
      }
      const sparkGeo = new THREE.BufferGeometry();
      sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
      const sparkPoints = new THREE.Points(
        sparkGeo,
        new THREE.PointsMaterial({
          color: new THREE.Color('#ffaa44').multiplyScalar(2.2),
          size: 0.14,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      group.add(sparkPoints);

      const faultHalo = new THREE.PointLight('#f65b63', 0, 5.5);
      faultHalo.position.set(0, 1.0, -0.3);
      group.add(faultHalo);

      scene.add(group);
      return { group, shaftGroup, statusRing, splashPoints, splashVel: velArr, splashOrig: origArr, sparkPoints, sparkVel, faultHalo };
    };

    const fan1Rig = buildAerator(-2.4, -1.5, '#1baac2');
    const fan2Rig = buildAerator(-2.4, 2.2, '#28b37c');

    // Underwater Rising Oxygen Micro-Bubbles
    const bubbleCount = 90;
    const bubblePos = new Float32Array(bubbleCount * 3);
    for (let i = 0; i < bubbleCount; i++) {
      bubblePos[i * 3] = -4.2 + Math.random() * 7.0;
      bubblePos[i * 3 + 1] = -1.2 + Math.random() * 1.2;
      bubblePos[i * 3 + 2] = -3.4 + Math.random() * 6.8;
    }
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
    const bubbleMat = new THREE.PointsMaterial({
      color: '#9cf7ff',
      size: 0.09,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.Points(bubbleGeo, bubbleMat));

    // Detailed Floating I2C Catamaran Sensor Station + Solar Panel + Underwater Probe Cage
    const buoyGroup = new THREE.Group();
    buoyGroup.position.set(3.2, 0.08, -0.8);

    const yellowFloatMat = new THREE.MeshStandardMaterial({ color: '#f0a726', roughness: 0.28, metalness: 0.18 });
    const whiteHousingMat = new THREE.MeshStandardMaterial({ color: '#ebf3f7', roughness: 0.3, metalness: 0.15 });
    [-0.44, 0.44].forEach((fx) => {
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.95, 6, 12), yellowFloatMat);
      hull.rotation.x = Math.PI / 2;
      hull.position.set(fx, 0, 0);
      buoyGroup.add(hull);
    });
    const buoyDeck = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.07, 0.72), railMat);
    buoyDeck.position.y = 0.14;
    buoyGroup.add(buoyDeck);
    const ipBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.4), whiteHousingMat);
    ipBox.position.set(0, 0.35, -0.05);
    buoyGroup.add(ipBox);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.75, 8), railMat);
    mast.position.set(0.24, 0.56, -0.18);
    buoyGroup.add(mast);

    const solarFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.58), railMat);
    solarFrame.position.set(0, 0.69, -0.04);
    solarFrame.rotation.x = 0.28;
    const solarFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.52),
      new THREE.MeshStandardMaterial({ map: createSolarTexture(), roughness: 0.14, metalness: 0.72 })
    );
    solarFace.rotation.x = -Math.PI / 2;
    solarFace.position.y = 0.025;
    solarFrame.add(solarFace);
    buoyGroup.add(solarFrame);

    const cageRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 6, 18), railMat);
    cageRing.rotation.x = Math.PI / 2;
    cageRing.position.y = -0.68;
    buoyGroup.add(cageRing);
    const tempProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.92, 10), railMat);
    tempProbe.position.set(-0.14, -0.38, 0);
    buoyGroup.add(tempProbe);
    const phProbe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.92, 10),
      new THREE.MeshStandardMaterial({ color: '#52b4ff', roughness: 0.2, metalness: 0.55 })
    );
    phProbe.position.set(0.14, -0.38, 0);
    buoyGroup.add(phProbe);

    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(0, -0.78, 0);
    wiperPivot.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.05, 0.075),
        new THREE.MeshStandardMaterial({ color: '#1ee0d2', emissive: '#1ee0d2', emissiveIntensity: 1.2 })
      )
    );
    buoyGroup.add(wiperPivot);

    const buoyLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#1ee0d2').multiplyScalar(1.8) });
    const buoyLed = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), buoyLedMat);
    buoyLed.position.set(0.24, 0.96, -0.18);
    buoyGroup.add(buoyLed);
    scene.add(buoyGroup);

    // Shoreline SAMIC Electrical Station + Live LCD + Volumetric Beacon Glow
    const cabinetGroup = new THREE.Group();
    cabinetGroup.position.set(8.2, 0.56, -3.1);

    const darkSteel = new THREE.MeshStandardMaterial({ color: '#39515e', metalness: 0.78, roughness: 0.28 });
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
      new THREE.MeshStandardMaterial({ color: '#214a61', metalness: 0.65, roughness: 0.3 })
    );
    roof.position.set(0, 3.08, 0);
    roof.rotation.z = 0.12;
    cabinetGroup.add(roof);

    const cabBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.5, 0.8),
      new THREE.MeshStandardMaterial({ color: '#2c4350', roughness: 0.35, metalness: 0.45 })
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

    const eStop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.28, metalness: 0.2 })
    );
    eStop.rotation.z = Math.PI / 2;
    eStop.position.set(-0.62, 1.12, 0.18);
    cabinetGroup.add(eStop);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 10), railMat);
    pole.position.set(-0.68, 3.35, 0);
    cabinetGroup.add(pole);

    const ledGreenMat = new THREE.MeshStandardMaterial({ color: '#1b4732', emissive: '#2ee08e', emissiveIntensity: 2.0 });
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

    const beaconLight = new THREE.PointLight('#2ee08e', 2.0, 10);
    beaconLight.position.set(-0.68, 4.18, 0);
    cabinetGroup.add(beaconLight);

    // Volumetric Additive Beacon Halo Sphere
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#2ee08e',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beaconHalo = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), haloMat);
    beaconHalo.position.set(-0.68, 3.95, 0);
    cabinetGroup.add(beaconHalo);

    const buzzerRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.32, 28),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#f65b63').multiplyScalar(1.8),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      );
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(-0.68, 4.2, 0);
      cabinetGroup.add(rMesh);
      buzzerRings.push(rMesh);
    }
    scene.add(cabinetGroup);

    // Armored Signal & Power Cables with Blooming HDR Data Pulses
    const buildCable = (pts: THREE.Vector3[], color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      scene.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 32, 0.034, 8, false),
          new THREE.MeshStandardMaterial({ color: '#273d4a', roughness: 0.55 })
        )
      );
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.092, 10, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8) })
      );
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

    // Curved Tapered Whiteleg Shrimp School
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
      color: '#f7c8ae',
      emissive: '#75381e',
      emissiveIntensity: 0.42,
      roughness: 0.28,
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
      mat.opacity = 0.88;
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

    const updateSparks = (rig: AeratorRig, active: boolean, dt: number) => {
      const posAttr = rig.sparkPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const mat = rig.sparkPoints.material as THREE.PointsMaterial;
      if (!active) {
        mat.opacity = 0;
        return;
      }
      mat.opacity = 0.95;
      for (let i = 0; i < arr.length / 3; i++) {
        if (arr[i * 3 + 1] < 0.25) {
          arr[i * 3] = (Math.random() - 0.5) * 0.4;
          arr[i * 3 + 1] = 0.65 + Math.random() * 0.2;
          arr[i * 3 + 2] = -0.32 + (Math.random() - 0.5) * 0.3;
          rig.sparkVel[i * 3] = (Math.random() - 0.5) * 2.6;
          rig.sparkVel[i * 3 + 1] = 1.6 + Math.random() * 2.4;
          rig.sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
        } else {
          arr[i * 3] += rig.sparkVel[i * 3] * dt;
          arr[i * 3 + 1] += rig.sparkVel[i * 3 + 1] * dt;
          arr[i * 3 + 2] += rig.sparkVel[i * 3 + 2] * dt;
          rig.sparkVel[i * 3 + 1] -= 6.5 * dt;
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

      // GPU Shaders
      floorUniforms.uTime.value = t;
      waterUniforms.uTime.value = t;
      waterUniforms.uFan1.value = curEval.fan1Spinning ? Math.max(0.45, curEval.fan1SpeedRatio) : 0.0;
      waterUniforms.uFan2.value = curEval.fan2Spinning ? 1.0 : 0.0;

      const waterTarget = new THREE.Color('#0f7c88');
      if (curIn.temperature > 33) waterTarget.set('#2c7263');
      else if (curIn.temperature > 31) waterTarget.set('#1a7c74');
      else if (curIn.temperature < 24) waterTarget.set('#0c588a');
      if (curIn.ph < 7.0) waterTarget.lerp(new THREE.Color('#50783c'), 0.45);
      else if (curIn.ph > 9.0) waterTarget.lerp(new THREE.Color('#1e5c94'), 0.45);
      waterUniforms.uBaseColor.value.lerp(waterTarget, 0.05);

      // Rising underwater oxygen micro-bubbles
      const bAttr = bubbleGeo.getAttribute('position') as THREE.BufferAttribute;
      const bArr = bAttr.array as Float32Array;
      const bubbleSpeed = curEval.fan1Spinning || curEval.fan2Spinning ? 0.58 : 0.18;
      for (let i = 0; i < bubbleCount; i++) {
        bArr[i * 3 + 1] += dt * bubbleSpeed;
        bArr[i * 3] += Math.sin(t * 2 + i) * 0.002;
        if (bArr[i * 3 + 1] > 0.02) {
          bArr[i * 3 + 1] = -1.2;
        }
      }
      bAttr.needsUpdate = true;

      // Paddlewheel rotation & sprays
      if (curEval.fan1Spinning) {
        fan1Rig.shaftGroup.rotation.x += dt * 10.5 * curEval.fan1SpeedRatio;
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 5.2) * 0.016;
      } else {
        fan1Rig.group.position.y = 0.1 + Math.sin(t * 1.8) * 0.012;
      }
      if (curEval.fan2Spinning) {
        fan2Rig.shaftGroup.rotation.x += dt * 10.5;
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
      updateSparks(fan1Rig, isF1Error, dt);
      updateSparks(fan2Rig, false, dt);

      if (isF1Error) {
        f1RingMat.color.set('#f65b63').multiplyScalar(2.0);
        fan1Rig.faultHalo.color.set('#f65b63');
        fan1Rig.faultHalo.intensity = 2.0 + Math.sin(t * 18) * 1.4;
      } else if (isF1Warn) {
        f1RingMat.color.set('#f0bc5e').multiplyScalar(1.7);
        fan1Rig.faultHalo.color.set('#f0bc5e');
        fan1Rig.faultHalo.intensity = 1.4 + Math.sin(t * 8) * 0.5;
      } else if (curEval.fan1Spinning) {
        f1RingMat.color.set('#2ee08e').multiplyScalar(1.5);
        fan1Rig.faultHalo.intensity = 0;
      } else {
        f1RingMat.color.set('#4c6875');
        fan1Rig.faultHalo.intensity = 0;
      }

      if (curEval.fan2Spinning) {
        f2RingMat.color.set('#1ee0d2').multiplyScalar(1.5);
        fan2Rig.faultHalo.intensity = 0.65;
        fan2Rig.faultHalo.color.set('#1ee0d2');
      } else {
        f2RingMat.color.set('#4c6875');
        fan2Rig.faultHalo.intensity = 0;
      }

      // Buoy bobbing + Wiper brush
      buoyGroup.position.y = 0.08 + Math.sin(t * 2.2) * 0.04;
      buoyGroup.rotation.z = Math.sin(t * 1.6) * 0.035;
      if (curIn.wiperActive) wiperPivot.rotation.y += dt * 4.8;
      buoyLedMat.color
        .set(curEval.i2cAck ? '#1ee0d2' : Math.sin(t * 16) > 0 ? '#f65b63' : '#3a0e10')
        .multiplyScalar(1.8);

      // Stack light beacon + Volumetric halo + Buzzer rings
      ledGreenMat.emissiveIntensity = curEval.ledColor === 'green' ? 2.6 : 0.06;
      ledYellowMat.emissiveIntensity = curEval.ledColor === 'yellow' ? 2.5 + Math.sin(t * 6) * 0.6 : 0.06;
      ledRedMat.emissiveIntensity = curEval.ledColor === 'red' ? 3.2 + Math.sin(t * 14) * 1.4 : 0.06;

      if (curEval.ledColor === 'green') {
        beaconLight.color.set('#2ee08e');
        beaconLight.intensity = 1.6;
        haloMat.color.set('#2ee08e');
        haloMat.opacity = 0.16;
        beaconHalo.position.y = 3.74;
      } else if (curEval.ledColor === 'yellow') {
        beaconLight.color.set('#f0bc5e');
        beaconLight.intensity = 2.2;
        haloMat.color.set('#f0bc5e');
        haloMat.opacity = 0.24;
        beaconHalo.position.y = 3.94;
      } else {
        beaconLight.color.set('#f65b63');
        beaconLight.intensity = 3.0 + Math.sin(t * 14) * 1.3;
        haloMat.color.set('#f65b63');
        haloMat.opacity = 0.3 + Math.sin(t * 14) * 0.14;
        beaconHalo.position.y = 4.14;
      }

      buzzerRings.forEach((ring, idx) => {
        const mat = ring.material as THREE.MeshBasicMaterial;
        if (curEval.buzzerOn) {
          const phase = (t * 1.15 + idx / 3) % 1;
          const s = 1 + phase * 9.0;
          ring.scale.set(s, s, 1);
          mat.opacity = (1 - phase) * 0.78;
        } else {
          mat.opacity = 0;
        }
      });

      // Blooming signal pulses
      i2cCable.pulse.position.copy(i2cCable.curve.getPoint((t * 0.65) % 1));
      (i2cCable.pulse.material as THREE.MeshBasicMaterial).color
        .set(curEval.i2cAck ? '#1ee0d2' : '#f65b63')
        .multiplyScalar(1.8);
      fan1Cable.pulse.position.copy(fan1Cable.curve.getPoint((t * 0.8) % 1));
      fan1Cable.pulse.visible = curEval.fan1RelayOut || curEval.activeFaultCode === 'F5';
      (fan1Cable.pulse.material as THREE.MeshBasicMaterial).color
        .set(isF1Error ? '#f65b63' : '#f0bc5e')
        .multiplyScalar(1.8);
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

      composer.render();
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
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.removeEventListener('start', stopAutoCam);
      controls.dispose();
      envTex.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className={`canvas-stage ${compact ? 'canvas-stage-compact' : ''} ${isFullscreen ? 'is-fullscreen' : ''}`}
      style={embed ? { height: '100vh', borderRadius: 0, border: 'none' } : undefined}
    >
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

      <button type="button" className="fullscreen-btn" onClick={() => void toggleFullscreen()}>
        {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
      </button>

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

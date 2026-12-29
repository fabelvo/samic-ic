import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Camera, Download, Maximize2, Minimize2 } from 'lucide-react';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';
import { useFullscreen } from '../hooks/useFullscreen';

interface Chip3DSceneProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  compact?: boolean;
  embed?: boolean;
}

interface DieBlockInfo {
  id: string;
  name: string;
  enName: string;
  pos: [number, number];
  size: [number, number];
  color: string;
  desc: string;
}

const DIE_BLOCKS: DieBlockInfo[] = [
  {
    id: 'i2c',
    name: 'Giao Tiếp I2C',
    enName: 'I2C Master',
    pos: [-1.15, -0.95],
    size: [1.25, 0.78],
    color: '#1ee0d2',
    desc: 'Master đọc đồng bộ Nhiệt độ & pH qua SDA/SCL; bắt lỗi NACK/Timeout (E1).',
  },
  {
    id: 'adc',
    name: 'ADC 12-bit Nội',
    enName: 'Internal 12-bit ADC',
    pos: [0.2, -0.95],
    size: [1.1, 0.78],
    color: '#f0bc5e',
    desc: 'Số hóa cảm biến dòng quạt (0–4095) phát hiện F2, F3, F4.',
  },
  {
    id: 'vdet',
    name: 'Mức Logic Áp',
    enName: 'Voltage Detector',
    pos: [1.35, -0.95],
    size: [0.85, 0.78],
    color: '#52b0ff',
    desc: 'Xác định nguồn cấp quạt (0/1), phân biệt lỗi rơ-le/mất nguồn (F1, F5).',
  },
  {
    id: 'safety',
    name: 'An Toàn Tối Cao',
    enName: 'Safety & Feedback',
    pos: [0.78, 0.0],
    size: [1.95, 0.8],
    color: '#f65b63',
    desc: 'Giám sát vòng kín điện áp & dòng quạt, tự chuyển Quạt 2 dự phòng.',
  },
  {
    id: 'regs',
    name: 'Thanh Ghi Q8.8',
    enName: 'Threshold Regs',
    pos: [-1.15, 0.0],
    size: [1.25, 0.8],
    color: '#86a6ff',
    desc: 'Lưu ngưỡng tôm thẻ chân trắng (27–31°C, pH 7,5–8,5) dạng Signed Q8.8.',
  },
  {
    id: 'fsm',
    name: 'Xử Lý & FSM',
    enName: 'Central FSM',
    pos: [0.0, 0.92],
    size: [1.6, 0.76],
    color: '#2ee08e',
    desc: 'Bảng trạng thái S0–S6 và ưu tiên an toàn phần cứng tất định.',
  },
  {
    id: 'driver',
    name: 'Driver Quạt',
    enName: 'Fan Driver',
    pos: [-1.32, 0.92],
    size: [0.9, 0.76],
    color: '#20c4a8',
    desc: 'Điều khiển 2 nhóm quạt nước (Quạt 1 chính & Quạt 2 tăng cường).',
  },
  {
    id: 'alarm',
    name: 'Đèn & Còi',
    enName: 'Alarm Block',
    pos: [1.32, 0.92],
    size: [0.9, 0.76],
    color: '#f47b71',
    desc: 'Phân cấp 3 mức: Đèn xanh, Đèn vàng (M1), Đèn đỏ + Còi (M2).',
  },
];

function createPcbTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#072422';
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(30, 224, 210, 0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 1024; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  ctx.strokeStyle = '#125e54';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const offset = 314 + i * 36;
    ctx.beginPath();
    ctx.moveTo(offset, 230);
    ctx.lineTo(offset, 145);
    ctx.lineTo(offset + (i - 5.5) * 18, 70);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset, 794);
    ctx.lineTo(offset, 880);
    ctx.lineTo(offset + (i - 5.5) * 18, 950);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(230, offset);
    ctx.lineTo(145, offset);
    ctx.lineTo(70, offset + (i - 5.5) * 18);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(794, offset);
    ctx.lineTo(880, offset);
    ctx.lineTo(950, offset + (i - 5.5) * 18);
    ctx.stroke();
  }

  ctx.fillStyle = '#d9ae4e';
  for (let i = 0; i < 12; i++) {
    const offset = 314 + i * 36;
    [
      [offset + (i - 5.5) * 18, 70],
      [offset + (i - 5.5) * 18, 950],
      [70, offset + (i - 5.5) * 18],
      [950, offset + (i - 5.5) * 18],
    ].forEach(([vx, vy]) => {
      ctx.beginPath();
      ctx.arc(vx, vy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#072422';
      ctx.beginPath();
      ctx.arc(vx, vy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d9ae4e';
    });
  }

  ctx.strokeStyle = 'rgba(235, 245, 248, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 980, 980);
  ctx.fillStyle = 'rgba(235, 245, 248, 0.85)';
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillText('SAMIC-EVB v2.0', 48, 66);
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(240, 188, 94, 0.85)';
  ctx.fillText('CTU x SYNOPSYS · MEKONG-ICDC 2027', 580, 986);
  ctx.fillStyle = 'rgba(30, 224, 210, 0.85)';
  ctx.fillText('J1: I2C (SDA/SCL)', 48, 986);
  ctx.fillText('XTAL 10MHz', 810, 196);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMatteWaferTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0a1822';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(130, 185, 205, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Chip3DScene: React.FC<Chip3DSceneProps> = ({ inputs, evalState, compact = false, embed = false }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const isVisible = useInViewport(containerRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const [lidOpen, setLidOpen] = useState(true);
  const lidOpenRef = useRef(true);
  const [selectedBlock, setSelectedBlock] = useState<DieBlockInfo>(DIE_BLOCKS[5]);
  const { isFullscreen, toggleFullscreen } = useFullscreen(stageRef);

  useEffect(() => {
    visibleRef.current = isVisible || isFullscreen;
  }, [isVisible, isFullscreen]);

  useEffect(() => {
    stateRef.current = { inputs, evalState };
  }, [inputs, evalState]);

  useEffect(() => {
    lidOpenRef.current = lidOpen;
  }, [lidOpen]);

  // Export clean 3D model as .GLB for Canva / PowerPoint / Blender
  const handleExportGlb = () => {
    const scene = sceneRef.current;
    if (!scene) return;
    const exporter = new GLTFExporter();
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = lidOpenRef.current ? 'SAMIC_Chip_3D_OpenDie.glb' : 'SAMIC_Chip_3D_Package.glb';
          a.click();
          URL.revokeObjectURL(url);
        }
      },
      (err) => console.error('GLB export error:', err),
      { binary: true }
    );
  };

  // Capture crisp transparent-background PNG snapshot for Canva slides
  const handleCapturePng = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    const prevBg = scene.background;
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    scene.background = prevBg;
    renderer.render(scene, camera);

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = lidOpenRef.current ? 'SAMIC_Chip_3D_OpenDie.png' : 'SAMIC_Chip_3D_Package.png';
    a.click();
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#061119');
    sceneRef.current = scene;

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 100);
    camera.position.set(compact ? 6.4 : 5.8, compact ? 6.0 : 5.4, compact ? 7.4 : 6.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Subtle soft studio reflection (low intensity -> NO harsh glare!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.28;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.0;
    controls.maxDistance = 17;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, compact ? -0.35 : -0.1, 0);

    // Balanced Matte-Friendly Lighting (clear readability, zero blowout!)
    scene.add(new THREE.AmbientLight('#b8dce6', 0.65));
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.05);
    keyLight.position.set(6, 11, 6);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#8ecae6', 0.45);
    fillLight.position.set(-6, 6, -5);
    scene.add(fillLight);

    // Evaluation PCB Carrier Board
    const pcbTopMat = new THREE.MeshStandardMaterial({
      map: createPcbTexture(),
      roughness: 0.62,
      metalness: 0.14,
    });
    const pcbSideMat = new THREE.MeshStandardMaterial({ color: '#051f1e', roughness: 0.72 });
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.24, 10.2), [
      pcbSideMat,
      pcbSideMat,
      pcbTopMat,
      pcbSideMat,
      pcbSideMat,
      pcbSideMat,
    ]);
    pcb.position.y = -0.35;
    scene.add(pcb);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#d8ab4a', metalness: 0.72, roughness: 0.34 });
    const silverMat = new THREE.MeshStandardMaterial({ color: '#b8cad4', metalness: 0.75, roughness: 0.32 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#ad8553', roughness: 0.55, metalness: 0.08 });

    [
      [-4.6, -4.6],
      [4.6, -4.6],
      [-4.6, 4.6],
      [4.6, 4.6],
    ].forEach(([sx, sz]) => {
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 6), goldMat);
      nut.position.set(sx, -0.16, sz);
      scene.add(nut);
    });

    // 10 MHz Silver Crystal Oscillator (XTAL)
    const xtal = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.42), silverMat);
    xtal.position.set(3.85, -0.12, -2.55);
    scene.add(xtal);

    // 0603 SMD Decoupling Capacitors
    [
      [-3.85, -1.6],
      [-3.85, -0.8],
      [-3.85, 0.8],
      [-3.85, 1.6],
      [3.85, -1.0],
      [3.85, 0.4],
      [3.85, 1.2],
      [3.85, 2.0],
    ].forEach(([cx, cz]) => {
      const capGroup = new THREE.Group();
      capGroup.position.set(cx, -0.16, cz);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.16), ceramicMat);
      const capL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.17), silverMat);
      capL.position.x = -0.14;
      const capR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.17), silverMat);
      capR.position.x = 0.14;
      capGroup.add(body, capL, capR);
      scene.add(capGroup);
    });

    // 4-Pin Gold I2C Header
    const hdrBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.22, 0.3),
      new THREE.MeshStandardMaterial({ color: '#141c24', roughness: 0.65 })
    );
    hdrBase.position.set(-3.4, -0.12, 4.15);
    scene.add(hdrBase);
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), goldMat);
      pin.position.set(-3.82 + i * 0.28, 0.05, 4.15);
      scene.add(pin);
    }

    // 3 Crisp SMD Status LEDs on EVB
    const pcbLedG = new THREE.MeshStandardMaterial({ color: '#153d29', emissive: '#2ee08e', emissiveIntensity: 0.9 });
    const pcbLedY = new THREE.MeshStandardMaterial({ color: '#453513', emissive: '#f0bc5e', emissiveIntensity: 0.05 });
    const pcbLedR = new THREE.MeshStandardMaterial({ color: '#471518', emissive: '#f65b63', emissiveIntensity: 0.05 });
    [pcbLedG, pcbLedY, pcbLedR].forEach((m, idx) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.18), m);
      led.position.set(2.85 + idx * 0.48, -0.16, 4.15);
      scene.add(led);
    });

    // Lower QFP-48 Matte Epoxy Package Base
    const pkgBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.36, 5.2),
      new THREE.MeshStandardMaterial({ color: '#151f28', roughness: 0.72, metalness: 0.12 })
    );
    pkgBase.position.y = 0.0;
    scene.add(pkgBase);

    // Clean Matte Silicon Die Substrate (No glaring iridescent shader!)
    const dieSubstrate = new THREE.Mesh(
      new THREE.BoxGeometry(4.14, 0.14, 3.36),
      new THREE.MeshStandardMaterial({ map: createMatteWaferTexture(), roughness: 0.65, metalness: 0.22 })
    );
    dieSubstrate.position.y = 0.24;
    scene.add(dieSubstrate);

    // 48 Gull-Wing Metallic Leads + ENIG Landing Pads
    const pinCountPerSide = 12;
    const pinSpacing = 0.36;
    const pinOffset = ((pinCountPerSide - 1) * pinSpacing) / 2;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < pinCountPerSide; i++) {
        const pinGroup = new THREE.Group();
        const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.45), silverMat);
        seg1.position.set(0, 0.04, 2.8);
        const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.08), silverMat);
        seg2.position.set(0, -0.11, 3.01);
        const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.36), silverMat);
        seg3.position.set(0, -0.26, 3.16);
        const enigPad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.46), goldMat);
        enigPad.position.set(0, -0.22, 3.18);
        pinGroup.add(seg1, seg2, seg3, enigPad);
        pinGroup.position.x = i * pinSpacing - pinOffset;

        const holder = new THREE.Group();
        holder.add(pinGroup);
        holder.rotation.y = (side * Math.PI) / 2;
        scene.add(holder);
      }
    }

    // 24K Gold Wire-Bonds
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < 8; i++) {
        const u = (i - 3.5) * 0.46;
        const p0 = new THREE.Vector3(u * 0.78, 0.32, 1.56);
        const p1 = new THREE.Vector3(u * 0.88, 0.64, 1.98);
        const p2 = new THREE.Vector3(u, 0.2, 2.45);
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.014, 5, false), goldMat);
        const wrap = new THREE.Group();
        wrap.add(wire);
        wrap.rotation.y = (side * Math.PI) / 2;
        scene.add(wrap);
      }
    }

    // 8 Interactive High-Contrast Matte 3D Silicon IP Blocks (Razor-sharp text!)
    const blockMeshes: { info: DieBlockInfo; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
    const makeLabelCanvas = (title: string, sub: string, hex: string) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#081824';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = hex;
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 240);
      ctx.fillStyle = '#f2f9fc';
      ctx.font = 'bold 46px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 256, 102);
      ctx.fillStyle = hex;
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillText(sub, 256, 168);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    DIE_BLOCKS.forEach((info) => {
      const tex = makeLabelCanvas(info.name, info.enName, info.color);
      const sideMat = new THREE.MeshStandardMaterial({
        color: info.color,
        emissive: info.color,
        emissiveIntensity: 0.14,
        roughness: 0.55,
        metalness: 0.25,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.68,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(info.size[0], 0.16, info.size[1]), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      mesh.position.set(info.pos[0], 0.4, info.pos[1]);
      mesh.userData = { blockId: info.id };
      scene.add(mesh);
      blockMeshes.push({ info, mesh, mat: sideMat });
    });

    // Clean Interconnect Signal Traces & Subtle Pulses
    const traceDefs = [
      { from: [-1.15, -0.95], to: [0.0, 0.92], color: '#1ee0d2', id: 'i2c_fsm' },
      { from: [0.2, -0.95], to: [0.78, 0.0], color: '#f0bc5e', id: 'adc_safe' },
      { from: [1.35, -0.95], to: [0.78, 0.0], color: '#52b0ff', id: 'vdet_safe' },
      { from: [0.78, 0.0], to: [0.0, 0.92], color: '#f65b63', id: 'safe_fsm' },
      { from: [-1.15, 0.0], to: [0.0, 0.92], color: '#86a6ff', id: 'reg_fsm' },
      { from: [0.0, 0.92], to: [-1.32, 0.92], color: '#2ee08e', id: 'fsm_drv' },
      { from: [0.0, 0.92], to: [1.32, 0.92], color: '#f47b71', id: 'fsm_alm' },
    ];

    const tracePulses = traceDefs.map((tr) => {
      const p0 = new THREE.Vector3(tr.from[0], 0.49, tr.from[1]);
      const p1 = new THREE.Vector3((tr.from[0] + tr.to[0]) / 2, 0.58, (tr.from[1] + tr.to[1]) / 2);
      const p2 = new THREE.Vector3(tr.to[0], 0.49, tr.to[1]);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      scene.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 14, 0.016, 6, false),
          new THREE.MeshBasicMaterial({ color: tr.color, transparent: true, opacity: 0.42 })
        )
      );
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: tr.color }));
      scene.add(dot);
      return { ...tr, curve, dot };
    });

    // Removable Laser-Etched Epoxy Lid (Completely hidden when lidOpen === true!)
    const lidCanvas = document.createElement('canvas');
    lidCanvas.width = 512;
    lidCanvas.height = 512;
    const lctx = lidCanvas.getContext('2d')!;
    lctx.fillStyle = '#151f28';
    lctx.fillRect(0, 0, 512, 512);
    lctx.strokeStyle = 'rgba(30,224,210,0.48)';
    lctx.lineWidth = 4;
    lctx.strokeRect(20, 20, 472, 472);
    lctx.fillStyle = '#1ee0d2';
    lctx.beginPath();
    lctx.arc(64, 64, 16, 0, Math.PI * 2);
    lctx.fill();
    lctx.fillStyle = '#eef7fa';
    lctx.font = 'bold 64px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('SAMIC', 256, 215);
    lctx.fillStyle = '#98b8c7';
    lctx.font = '600 22px "JetBrains Mono", monospace';
    lctx.fillText('SHRIMP AQUACULTURE IC', 256, 265);
    lctx.fillStyle = '#f0bc5e';
    lctx.font = '600 20px "JetBrains Mono", monospace';
    lctx.fillText('I2C · ADC-12B · SAFETY FSM', 256, 315);
    lctx.fillStyle = '#6c8b9c';
    lctx.font = '600 18px "JetBrains Mono", monospace';
    lctx.fillText('MEKONG-ICDC 2027 · CTU × SYNOPSYS', 256, 434);

    const lidTex = new THREE.CanvasTexture(lidCanvas);
    lidTex.colorSpace = THREE.SRGBColorSpace;
    const lidSideMat = new THREE.MeshStandardMaterial({ color: '#17232d', roughness: 0.68, metalness: 0.14 });
    const lidTopMat = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.62, metalness: 0.12 });
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(5.16, 0.32, 5.16), [
      lidSideMat,
      lidSideMat,
      lidTopMat,
      lidSideMat,
      lidSideMat,
      lidSideMat,
    ]);
    lidMesh.position.y = 0.42;
    lidMesh.visible = !lidOpenRef.current;
    scene.add(lidMesh);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (e: MouseEvent) => {
      if (!lidOpenRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(blockMeshes.map((b) => b.mesh));
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.blockId as string;
        const found = DIE_BLOCKS.find((b) => b.id === hitId);
        if (found) setSelectedBlock(found);
      }
    };
    renderer.domElement.addEventListener('click', handleClick);

    const clock = new THREE.Clock();
    let animId = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (!visibleRef.current) return;
      const t = clock.elapsedTime;
      const { evalState: curEval } = stateRef.current;

      controls.update();

      // When open -> hide epoxy lid completely! When closed -> show cleanly on package
      lidMesh.visible = !lidOpenRef.current;

      pcbLedG.emissiveIntensity = curEval.ledColor === 'green' ? 1.0 : 0.04;
      pcbLedY.emissiveIntensity = curEval.ledColor === 'yellow' ? 0.95 : 0.04;
      pcbLedR.emissiveIntensity = curEval.ledColor === 'red' ? 1.1 : 0.04;

      blockMeshes.forEach(({ info, mat }) => {
        let boost = 0.1;
        if (info.id === 'i2c') boost = curEval.i2cAck ? 0.2 : 0.55;
        if (info.id === 'adc') boost = curEval.adc12Current > 100 ? 0.28 : 0.08;
        if (info.id === 'vdet') boost = curEval.voltageLogic === 1 ? 0.28 : 0.08;
        if (info.id === 'safety') boost = curEval.activeFaultCode !== 'NONE' ? 0.6 : 0.14;
        if (info.id === 'fsm') boost = 0.24;
        if (info.id === 'driver') boost = curEval.fan1RelayOut || curEval.fan2RelayOut ? 0.32 : 0.1;
        if (info.id === 'alarm') boost = curEval.alertLevel === 2 ? 0.65 : curEval.alertLevel === 1 ? 0.35 : 0.1;
        mat.emissiveIntensity = boost;
      });

      tracePulses.forEach((tr, idx) => {
        tr.dot.position.copy(tr.curve.getPoint((t * 0.72 + idx * 0.17) % 1));
        if (tr.id === 'i2c_fsm') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(curEval.i2cAck ? '#1ee0d2' : '#f65b63');
        }
        if (tr.id === 'fsm_alm') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(
            curEval.alertLevel === 2 ? '#f65b63' : curEval.alertLevel === 1 ? '#f0bc5e' : '#2ee08e'
          );
        }
      });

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
      renderer.domElement.removeEventListener('click', handleClick);
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, [compact]);

  return (
    <div
      ref={stageRef}
      className={`canvas-stage ${compact ? 'canvas-stage-compact' : ''} ${isFullscreen ? 'is-fullscreen' : ''}`}
      style={embed ? { height: '100vh', borderRadius: 0, border: 'none' } : undefined}
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="camera-bar">
        <button type="button" className={`cam-btn ${lidOpen ? 'active' : ''}`} onClick={() => setLidOpen((v) => !v)}>
          {lidOpen ? 'Đóng nắp Epoxy' : 'Mở nắp xem Die'}
        </button>
        {!embed && (
          <>
            <button type="button" className="cam-btn" onClick={handleExportGlb} title="Tải file mô hình 3D .GLB để nhúng vào Canva / PowerPoint">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Download size={12} /> Tải 3D (.GLB)
              </span>
            </button>
            <button type="button" className="cam-btn" onClick={handleCapturePng} title="Chụp ảnh PNG nền trong suốt dán vào Canva">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Camera size={12} /> Chụp PNG
              </span>
            </button>
          </>
        )}
      </div>

      {!embed && (
        <button type="button" className="fullscreen-btn" onClick={() => void toggleFullscreen()}>
          {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
        </button>
      )}

      {!embed && (
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            right: 10,
            zIndex: 10,
            background: 'rgba(4, 14, 20, 0.93)',
            border: '1px solid var(--border-medium)',
            borderRadius: 10,
            padding: compact ? '7px 11px' : '9px 13px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 180, flex: '1 1 260px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: compact ? 0 : 2 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: selectedBlock.color, display: 'inline-block' }} />
              <strong style={{ fontSize: 13 }}>{selectedBlock.name}</strong>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>{selectedBlock.enName}</span>
            </div>
            {!compact && <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{selectedBlock.desc}</div>}
          </div>
          <div style={{ display: 'flex', gap: 14, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            <div>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10 }}>Q8.8 T / pH</div>
              <div style={{ color: 'var(--signal-aqua)' }}>
                {evalState.tempQ88.hex} · {evalState.phQ88.hex}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10 }}>ADC12 / V</div>
              <div style={{ color: 'var(--signal-gold)' }}>
                0x{evalState.adc12Current.toString(16).toUpperCase().padStart(3, '0')} · V={evalState.voltageLogic}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

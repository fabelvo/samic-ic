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
  code: string;
  name: string;
  moduleName: string;
  pos: [number, number];
  size: [number, number];
  color: string;
  subtitle: string;
  desc: string;
}

// Đúng 6 khối RTL + 1 khối Clock/Reset/ICG theo Hình 1 (Proposal_SAMIC_Digital_ASIC_Final_v2_ICDC.docx)
const DIE_BLOCKS: DieBlockInfo[] = [
  {
    id: 'i2c',
    code: '3.1',
    name: 'I2C Master Controller',
    moduleName: 'i2c_master_ctrl',
    pos: [-1.02, -1.04],
    size: [1.86, 0.78],
    color: '#38bdf8',
    subtitle: 'SCL 100kHz · T, pH, INA219',
    desc: 'Quét 3 Slave I2C @ 1 Hz (T 0x48, pH 0x4D, INA219 0x40), tách chân tri-state (sda_i/o/oe_n), Watchdog 5 ms & phát 9 xung SCL cứu bus (E1).',
  },
  {
    id: 'safety',
    code: '3.6',
    name: 'Safety & Fault Diagnosis',
    moduleName: 'safety_fault_diag',
    pos: [1.02, -1.04],
    size: [1.86, 0.78],
    color: '#f43f5e',
    subtitle: '2-FF · F1–F5, E1 & Latch F4',
    desc: 'Khối Giám sát An toàn Ưu tiên: đối chiếu Lệnh–Áp (VOLT_OK)–Dòng (INA219) sau cửa sổ blank_3s, xuất FAULT_IRQ, ERR_CODE[3:0] & chốt khóa F4.',
  },
  {
    id: 'filter',
    code: '3.2',
    name: 'Digital Filter & Hysteresis',
    moduleName: 'digital_filter_hyst',
    pos: [-1.02, -0.14],
    size: [1.86, 0.78],
    color: '#60a5fa',
    subtitle: 'MA-8 (>>3) · Warm-up & Hyst',
    desc: 'Lọc trung bình trượt 8 mẫu (>>3) giảm nhiễu √8 lần, cổng Warm-up 8 mẫu, trễ ngưỡng Schmitt (±0,2°C / ±0,1 pH) & chống nhiễu 3 mẫu (3 giây).',
  },
  {
    id: 'fsm',
    code: '3.5',
    name: 'Main Control FSM',
    moduleName: 'main_control_fsm',
    pos: [1.02, -0.14],
    size: [1.86, 0.78],
    color: '#10b981',
    subtitle: 'S0–S6 · Ưu tiên 6 tầng',
    desc: 'Máy trạng thái 7 vùng S0–S6, ưu tiên cứng 6 tầng (Force-OFF > Force-ON > F1–F5/E1 > S4 > S1 > S0/S2/S3/S5/S6), ngõ ra chốt D-FF chống glitch.',
  },
  {
    id: 'regs',
    code: '3.3',
    name: 'Config Register Bank',
    moduleName: 'cfg_reg_uart',
    pos: [-1.02, 0.76],
    size: [1.86, 0.78],
    color: '#818cf8',
    subtitle: '12×16b Q8.8 · UART CRC-16',
    desc: '12 thanh ghi đồng bộ 16-bit Signed Q8.8 (0x00–0x0B), UART 115.200 bps (DIV=87, sai số -0,22%), kiểm tra CRC-16 (0x1021) & Range-Check.',
  },
  {
    id: 'timer',
    code: '3.4',
    name: 'Timer, Scheduler & Blank',
    moduleName: 'timer_sched_blank',
    pos: [1.02, 0.76],
    size: [1.86, 0.78],
    color: '#14b8a6',
    subtitle: 'Lịch Quạt 1 · Inrush 3s',
    desc: 'Lập lịch chạy định kỳ Quạt 1 (sched_en) và Bộ đếm che dòng khởi động động cơ 3 giây (blank_3s) ngăn cắt nhầm F4 lúc đóng rơ-le.',
  },
  {
    id: 'clk_icg',
    code: 'CLK',
    name: 'Clock Sync · Reset · Latch ICG',
    moduleName: 'clk_10mhz_sync_icg',
    pos: [0.0, 1.48],
    size: [3.9, 0.42],
    color: '#38bdf8',
    subtitle: 'clk = 10 MHz · 2-FF Sync + Debounce 10 ms · ICG',
    desc: 'Đơn miền xung nhịp 10 MHz (không CDC), Reset Async-Assert/Sync-Deassert, đồng bộ 2-FF + chống rung 10 ms và Latch-based Clock Gating.',
  },
];

function getErrCodeNibble(code: SimEvaluation['activeFaultCode']): number {
  switch (code) {
    case 'F1':
      return 1;
    case 'F2':
      return 2;
    case 'F3':
      return 3;
    case 'F4':
      return 4;
    case 'F5':
      return 5;
    case 'E1':
      return 6;
    default:
      return 0;
  }
}

function createMatteWaferTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = '#0a1924';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 197, 220, 0.13)';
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
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(10, 10, 492, 492);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
  const [selectedBlock, setSelectedBlock] = useState<DieBlockInfo>(DIE_BLOCKS[3]); // Default: 3.5 Main Control FSM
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
          a.download = lidOpenRef.current ? 'SAMIC_ASIC_v2_OpenDie.glb' : 'SAMIC_ASIC_v2_Package.glb';
          a.click();
          URL.revokeObjectURL(url);
        }
      },
      (err) => console.error('GLB export error:', err),
      { binary: true }
    );
  };

  // Capture crisp 4K top-down transparent PNG snapshot tightly framing the ASIC package
  const handleCapturePng = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const el = containerRef.current;
    if (!renderer || !scene || !camera || !el) return;

    const prevBg = scene.background;
    const prevPr = renderer.getPixelRatio();
    const prevW = Math.max(1, el.clientWidth);
    const prevH = Math.max(1, el.clientHeight);

    const size = Math.min(3840, renderer.capabilities.maxTextureSize || 3840);
    const half = 3.75; // Ôm sát đúng thân chip QFP-24 + 24 chân gull-wing
    const topCam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50);
    topCam.position.set(0, 18, 0);
    topCam.up.set(0, 0, -1);
    topCam.lookAt(0, 0, 0);
    topCam.updateProjectionMatrix();

    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.render(scene, topCam);

    const filename = lidOpenRef.current
      ? 'SAMIC_ASIC_v2_OpenDie_4K_TopDown.png'
      : 'SAMIC_ASIC_v2_Package_4K_TopDown.png';

    renderer.domElement.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }
      scene.background = prevBg;
      renderer.setPixelRatio(prevPr);
      renderer.setSize(prevW, prevH, false);
      renderer.render(scene, camera);
    }, 'image/png');
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#061119');
    sceneRef.current = scene;

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(compact ? 4.8 : 4.2, compact ? 5.6 : 5.0, compact ? 5.4 : 4.8);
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
    renderer.toneMappingExposure = 0.96;
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Soft low-glare studio environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.24;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, 0.1, 0);

    // Balanced Matte-Friendly Lighting
    scene.add(new THREE.AmbientLight('#b8dce6', 0.72));
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.0);
    keyLight.position.set(5, 11, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#8ecae6', 0.48);
    fillLight.position.set(-5, 6, -5);
    scene.add(fillLight);

    const goldMat = new THREE.MeshStandardMaterial({ color: '#d8ab4a', metalness: 0.72, roughness: 0.34 });
    const silverMat = new THREE.MeshStandardMaterial({ color: '#b8cad4', metalness: 0.75, roughness: 0.32 });

    // === SAMIC DIGITAL ASIC PACKAGE (Clean QFP-24: 6 pins × 4 sides) ===
    const pkgBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 0.42, 5.3),
      new THREE.MeshStandardMaterial({ color: '#141e27', roughness: 0.72, metalness: 0.12 })
    );
    pkgBase.position.y = 0.0;
    scene.add(pkgBase);

    // Pin-1 orientation bevel dot on package corner
    const pin1Dot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.02, 20),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 })
    );
    pin1Dot.position.set(-2.22, 0.215, -2.22);
    scene.add(pin1Dot);

    // Clean Matte Silicon Die Substrate
    const dieSubstrate = new THREE.Mesh(
      new THREE.BoxGeometry(4.3, 0.14, 3.85),
      new THREE.MeshStandardMaterial({ map: createMatteWaferTexture(), roughness: 0.66, metalness: 0.2 })
    );
    dieSubstrate.position.y = 0.27;
    scene.add(dieSubstrate);

    // 24 Gull-Wing Metallic Leads (6 per side) — clean ASIC package only
    const pinCountPerSide = 6;
    const pinSpacing = 0.68;
    const pinOffset = ((pinCountPerSide - 1) * pinSpacing) / 2;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < pinCountPerSide; i++) {
        const pinGroup = new THREE.Group();
        const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.46), silverMat);
        seg1.position.set(0, 0.04, 2.86);
        const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.085), silverMat);
        seg2.position.set(0, -0.11, 3.07);
        const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.38), silverMat);
        seg3.position.set(0, -0.26, 3.23);
        pinGroup.add(seg1, seg2, seg3);
        pinGroup.position.x = i * pinSpacing - pinOffset;

        const holder = new THREE.Group();
        holder.add(pinGroup);
        holder.rotation.y = (side * Math.PI) / 2;
        scene.add(holder);
      }
    }

    // 24 Gold Wire-Bonds (matching the 24 package leads 1-to-1)
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < pinCountPerSide; i++) {
        const u = i * pinSpacing - pinOffset;
        const p0 = new THREE.Vector3(u * 0.82, 0.35, 1.84);
        const p1 = new THREE.Vector3(u * 0.9, 0.64, 2.18);
        const p2 = new THREE.Vector3(u, 0.22, 2.52);
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.016, 6, false), goldMat);
        const wrap = new THREE.Group();
        wrap.add(wire);
        wrap.rotation.y = (side * Math.PI) / 2;
        scene.add(wrap);
      }
    }

    // 6 RTL Blocks + 1 Clock/Reset/ICG Bar on Silicon Die (High-res Matte Labels)
    const blockMeshes: { info: DieBlockInfo; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
    const makeBlockCanvas = (info: DieBlockInfo) => {
      const isWideBar = info.id === 'clk_icg';
      const c = document.createElement('canvas');
      c.width = isWideBar ? 2048 : 1024;
      c.height = isWideBar ? 320 : 512;
      const ctx = c.getContext('2d')!;
      ctx.scale(2, 2);
      const w = isWideBar ? 1024 : 512;
      const h = isWideBar ? 160 : 256;

      ctx.fillStyle = info.id === 'safety' ? '#1c0c14' : '#091824';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = info.color;
      ctx.lineWidth = isWideBar ? 8 : 10;
      if (isWideBar) ctx.setLineDash([18, 10]);
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.setLineDash([]);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (isWideBar) {
        ctx.fillStyle = '#f2f9fc';
        ctx.font = 'bold 34px "Be Vietnam Pro", sans-serif';
        ctx.fillText('Mạng Đồng Bộ Đệm Xung Nhịp (clk = 10 MHz) · Reset Sync · Latch ICG', 512, 56);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '600 24px "JetBrains Mono", monospace';
        ctx.fillText('2-FF Synchronizer + Debounce 10 ms (sda_i, VOLT_OK, MANUAL_OVR, uart_rx)', 512, 112);
      } else {
        ctx.fillStyle = '#f4faff';
        ctx.font = 'bold 34px "Be Vietnam Pro", sans-serif';
        ctx.fillText(`${info.code}. ${info.name}`, 256, 74);
        ctx.fillStyle = info.color;
        ctx.font = '600 25px "JetBrains Mono", monospace';
        ctx.fillText(info.moduleName, 256, 134);
        ctx.fillStyle = '#a8c6d8';
        ctx.font = '500 22px "Be Vietnam Pro", sans-serif';
        ctx.fillText(info.subtitle, 256, 194);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    };

    DIE_BLOCKS.forEach((info) => {
      const tex = makeBlockCanvas(info);
      const sideMat = new THREE.MeshStandardMaterial({
        color: info.color,
        emissive: info.color,
        emissiveIntensity: 0.14,
        roughness: 0.56,
        metalness: 0.22,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.7,
        metalness: 0.04,
      });
      const h = info.id === 'clk_icg' ? 0.12 : 0.16;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(info.size[0], h, info.size[1]), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      mesh.position.set(info.pos[0], 0.35 + h / 2, info.pos[1]);
      mesh.userData = { blockId: info.id };
      scene.add(mesh);
      blockMeshes.push({ info, mesh, mat: sideMat });
    });

    // Small clean directional arrows between the 6 RTL blocks (matching Figure 1)
    const arrowDefs = [
      { from: [-0.14, -1.04], to: [0.14, -1.04], color: '#fb7185', id: 'i2c_safety', bi: false }, // 3.1 -> 3.6
      { from: [-1.02, -0.68], to: [-1.02, -0.50], color: '#38bdf8', id: 'i2c_filter', bi: false }, // 3.1 -> 3.2
      { from: [-0.14, -0.14], to: [0.14, -0.14], color: '#60a5fa', id: 'filter_fsm', bi: false }, // 3.2 -> 3.5
      { from: [-1.02, 0.40], to: [-1.02, 0.22], color: '#818cf8', id: 'reg_filter', bi: false }, // 3.3 -> 3.2
      { from: [-0.14, 0.76], to: [0.14, 0.76], color: '#818cf8', id: 'reg_timer', bi: false }, // 3.3 -> 3.4
      { from: [-0.14, 0.40], to: [0.14, 0.22], color: '#818cf8', id: 'reg_fsm', bi: false }, // 3.3 -> 3.5
      { from: [1.02, 0.40], to: [1.02, 0.22], color: '#14b8a6', id: 'timer_fsm', bi: false }, // 3.4 -> 3.5
      { from: [1.02, -0.68], to: [1.02, -0.50], color: '#f43f5e', id: 'safety_fsm', bi: true }, // 3.6 <-> 3.5
    ];

    const arrowItems = arrowDefs.map((ar) => {
      const mat = new THREE.MeshBasicMaterial({ color: ar.color });
      const group = new THREE.Group();
      const dx = ar.to[0] - ar.from[0];
      const dz = ar.to[1] - ar.from[1];
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz); // +Z local points from 'from' to 'to'

      const headLen = 0.085;
      const headRad = 0.055;
      const shaftLen = Math.max(0.02, len - (ar.bi ? headLen * 2 : headLen));

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, shaftLen), mat);
      shaft.position.z = ar.bi ? 0 : -headLen / 2;
      group.add(shaft);

      // Forward arrowhead at +len/2
      const headFwd = new THREE.Mesh(new THREE.ConeGeometry(headRad, headLen, 3), mat);
      headFwd.rotation.x = Math.PI / 2;
      headFwd.scale.set(1, 1, 0.25);
      headFwd.position.z = len / 2 - headLen / 2;
      group.add(headFwd);

      // Reverse arrowhead for bidirectional link (3.6 <-> 3.5)
      if (ar.bi) {
        const headRev = new THREE.Mesh(new THREE.ConeGeometry(headRad, headLen, 3), mat);
        headRev.rotation.x = -Math.PI / 2;
        headRev.scale.set(1, 1, 0.25);
        headRev.position.z = -len / 2 + headLen / 2;
        group.add(headRev);
      }

      group.position.set((ar.from[0] + ar.to[0]) / 2, 0.52, (ar.from[1] + ar.to[1]) / 2);
      group.rotation.y = angle;
      scene.add(group);
      return { id: ar.id, mat };
    });

    // Removable Laser-Etched Epoxy Lid (Completely hidden when lidOpen === true!)
    const lidCanvas = document.createElement('canvas');
    lidCanvas.width = 1024;
    lidCanvas.height = 1024;
    const lctx = lidCanvas.getContext('2d')!;
    lctx.scale(2, 2);
    lctx.fillStyle = '#141e27';
    lctx.fillRect(0, 0, 512, 512);
    lctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    lctx.lineWidth = 4;
    lctx.strokeRect(20, 20, 472, 472);
    lctx.fillStyle = '#38bdf8';
    lctx.beginPath();
    lctx.arc(64, 64, 16, 0, Math.PI * 2);
    lctx.fill();
    lctx.fillStyle = '#eef7fa';
    lctx.font = 'bold 72px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('SAMIC', 256, 205);
    lctx.fillStyle = '#38bdf8';
    lctx.font = '600 24px "JetBrains Mono", monospace';
    lctx.fillText('DIGITAL ASIC CORE · 10 MHz', 256, 260);
    lctx.fillStyle = '#f0bc5e';
    lctx.font = '600 19px "JetBrains Mono", monospace';
    lctx.fillText('6-BLOCK SYNTHESIZABLE RTL', 256, 306);
    lctx.fillStyle = '#94b2c4';
    lctx.font = '600 17px "JetBrains Mono", monospace';
    lctx.fillText('I2C · UART · SAFETY FSM (NO ADC)', 256, 346);
    lctx.fillStyle = '#6c8b9c';
    lctx.font = '600 17px "JetBrains Mono", monospace';
    lctx.fillText('MEKONG-ICDC 2027 · CTU × SYNOPSYS', 256, 442);

    const lidTex = new THREE.CanvasTexture(lidCanvas);
    lidTex.colorSpace = THREE.SRGBColorSpace;
    lidTex.anisotropy = 8;
    const lidSideMat = new THREE.MeshStandardMaterial({ color: '#17232d', roughness: 0.68, metalness: 0.14 });
    const lidTopMat = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.64, metalness: 0.1 });
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(5.26, 0.34, 5.26), [
      lidSideMat,
      lidSideMat,
      lidTopMat,
      lidSideMat,
      lidSideMat,
      lidSideMat,
    ]);
    lidMesh.position.y = 0.45;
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
      const { inputs: curInputs, evalState: curEval } = stateRef.current;

      controls.update();

      lidMesh.visible = !lidOpenRef.current;
      const irqActive = curEval.activeFaultCode !== 'NONE';

      blockMeshes.forEach(({ info, mat }) => {
        let boost = 0.12;
        if (info.id === 'i2c') boost = curEval.i2cAck ? 0.22 : 0.65;
        if (info.id === 'filter') boost = curEval.i2cAck ? 0.22 : 0.08;
        if (info.id === 'regs') boost = 0.16;
        if (info.id === 'timer') boost = curInputs.scheduleOn ? 0.26 : 0.1;
        if (info.id === 'fsm') boost = curEval.alertLevel === 2 ? 0.45 : curEval.alertLevel === 1 ? 0.3 : 0.22;
        if (info.id === 'safety') boost = irqActive ? 0.72 : 0.18;
        if (info.id === 'clk_icg') boost = 0.16 + Math.sin(t * 6) * 0.04;
        mat.emissiveIntensity = boost;
      });

      arrowItems.forEach((ar) => {
        if (ar.id === 'i2c_filter' || ar.id === 'i2c_safety') {
          ar.mat.color.set(curEval.i2cAck ? '#38bdf8' : '#f43f5e');
        }
        if (ar.id === 'safety_fsm') {
          ar.mat.color.set(irqActive ? '#ff2b45' : '#f43f5e');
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

  const errNibble = getErrCodeNibble(evalState.activeFaultCode);
  const errHex = `4'h${errNibble.toString(16).toUpperCase()}`;
  const irqBit = evalState.activeFaultCode !== 'NONE' ? 1 : 0;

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
            <button type="button" className="cam-btn" onClick={handleCapturePng} title="Chụp ảnh PNG 4K trực diện từ trên xuống (nền trong suốt) dán vào Canva">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Camera size={12} /> Chụp PNG 4K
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
              <strong style={{ fontSize: 13 }}>
                {selectedBlock.code}. {selectedBlock.name}
              </strong>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
                {selectedBlock.moduleName}
              </span>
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
              <div style={{ color: 'var(--ink-muted)', fontSize: 10 }}>INA219 I2C · VOLT</div>
              <div style={{ color: 'var(--signal-gold)' }}>
                {evalState.fan1CurrentAmp.toFixed(2)}A · V={evalState.voltageLogic}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10 }}>ERR_CODE · IRQ</div>
              <div style={{ color: irqBit ? 'var(--signal-crimson)' : 'var(--signal-emerald)' }}>
                {errHex} · IRQ={irqBit}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

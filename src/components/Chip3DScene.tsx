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

function createPcbTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);

  // Dark teal solder mask
  ctx.fillStyle = '#072228';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle PCB grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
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

  // Copper bus traces fanning out from QFP-28 package (7 pins per side)
  ctx.strokeStyle = '#14626c';
  ctx.lineWidth = 4;
  for (let i = 0; i < 7; i++) {
    const off = 344 + i * 56;
    // Left (Off-chip Inputs: I2C, INA219, VOLT_OK, MANUAL_OVR, UART, CLK/RST)
    ctx.beginPath();
    ctx.moveTo(240, off);
    ctx.lineTo(155, off);
    ctx.lineTo(86, off + (i - 3) * 14);
    ctx.stroke();

    // Right (Off-chip Outputs: FAN1/2, ALARM[1:0], FAULT_IRQ, ERR_CODE[3:0])
    ctx.beginPath();
    ctx.moveTo(784, off);
    ctx.lineTo(869, off);
    ctx.lineTo(938, off + (i - 3) * 14);
    ctx.stroke();

    // Top & Bottom (Power/Debug/Bus)
    ctx.beginPath();
    ctx.moveTo(off, 240);
    ctx.lineTo(off, 165);
    ctx.lineTo(off + (i - 3) * 12, 92);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(off, 784);
    ctx.lineTo(off, 858);
    ctx.lineTo(off + (i - 3) * 12, 930);
    ctx.stroke();
  }

  // ENIG Vias
  ctx.fillStyle = '#d9ae4e';
  for (let i = 0; i < 7; i++) {
    const off = 344 + i * 56;
    [
      [86, off + (i - 3) * 14],
      [938, off + (i - 3) * 14],
      [off + (i - 3) * 12, 92],
      [off + (i - 3) * 12, 930],
    ].forEach(([vx, vy]) => {
      ctx.beginPath();
      ctx.arc(vx, vy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#072228';
      ctx.beginPath();
      ctx.arc(vx, vy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d9ae4e';
    });
  }

  // Silkscreen border & Off-chip Tier labels matching Figure 1
  ctx.strokeStyle = 'rgba(226, 240, 248, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 984, 984);

  ctx.fillStyle = 'rgba(235, 245, 248, 0.92)';
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillText('SAMIC DIGITAL ASIC EVB · FINAL v2', 42, 58);

  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('OFF-CHIP INPUTS (LEFT)', 42, 94);
  ctx.fillText('J1: I2C (T 0x48 · pH 0x4D)', 42, 184);
  ctx.fillText('U2: INA219 (0x40)', 42, 370);
  ctx.fillText('OPTO VOLT_OK / GRAY OVR', 42, 560);
  ctx.fillText('J2: UART 115.2k', 42, 742);
  ctx.fillText('OSC 10MHz · RST_N', 42, 962);

  ctx.fillStyle = '#f43f5e';
  ctx.textAlign = 'right';
  ctx.fillText('OFF-CHIP ACTUATORS (RIGHT)', 982, 94);
  ctx.fillStyle = '#10b981';
  ctx.fillText('RLY1 FAN1 · RLY2 FAN2', 982, 260);
  ctx.fillStyle = '#f0bc5e';
  ctx.fillText('ALARM_LVL[1:0]', 982, 540);
  ctx.fillStyle = '#fb7185';
  ctx.fillText('FAULT_IRQ · ERR_CODE[3:0]', 982, 760);

  ctx.fillStyle = 'rgba(240, 188, 94, 0.85)';
  ctx.fillText('23 LOGIC PINS · NO ON-CHIP ADC · CTU × SYNOPSYS', 982, 962);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMatteWaferTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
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
  // Dashed inner die boundary matching Figure 1
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(10, 10, 492, 492);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmallIcTexture(line1: string, line2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#182028';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#3b4a58';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 148);
  ctx.fillStyle = '#e2eef4';
  ctx.font = 'bold 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 128, 72);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(line2, 128, 118);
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

  // Capture crisp 4K top-down transparent PNG snapshot for Canva slides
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
    const half = 5.75; // Khớp sát bo mạch PCB 10.8×10.8 với viền thoáng nhẹ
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
      // Khôi phục viewport & góc nhìn hiện tại ngay lập tức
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
    const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 100);
    camera.position.set(compact ? 6.6 : 5.9, compact ? 6.3 : 5.7, compact ? 7.6 : 6.9);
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
    controls.minDistance = 4.0;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, compact ? -0.35 : -0.1, 0);

    // Balanced Matte-Friendly Lighting
    scene.add(new THREE.AmbientLight('#b8dce6', 0.68));
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.0);
    keyLight.position.set(6, 11, 6);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#8ecae6', 0.45);
    fillLight.position.set(-6, 6, -5);
    scene.add(fillLight);

    // Evaluation PCB Carrier Board
    const pcbTopMat = new THREE.MeshStandardMaterial({
      map: createPcbTexture(),
      roughness: 0.65,
      metalness: 0.12,
    });
    const pcbSideMat = new THREE.MeshStandardMaterial({ color: '#051c22', roughness: 0.72 });
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 10.8), [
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
    const darkPlasticMat = new THREE.MeshStandardMaterial({ color: '#161e26', roughness: 0.65, metalness: 0.12 });
    const relayBlueMat = new THREE.MeshStandardMaterial({ color: '#165a9c', roughness: 0.48, metalness: 0.15 });

    // 4 Corner Mounting Standoffs
    [
      [-4.9, -4.9],
      [4.9, -4.9],
      [-4.9, 4.9],
      [4.9, 4.9],
    ].forEach(([sx, sz]) => {
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 6), goldMat);
      nut.position.set(sx, -0.16, sz);
      scene.add(nut);
    });

    // === OFF-CHIP LEFT TIER (Sensors & Cabinet Inputs) ===
    // 1. J1: I2C 4-Pin Header (SDA/SCL/VDD/GND -> Temp 0x48 & pH 0x4D)
    const i2cHdr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.15), darkPlasticMat);
    i2cHdr.position.set(-4.35, -0.12, -3.0);
    scene.add(i2cHdr);
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.06), goldMat);
      pin.position.set(-4.35, 0.05, -3.42 + i * 0.28);
      scene.add(pin);
    }

    // 2. U2: Off-chip INA219 Current Sensor (SOIC-8 + Shunt Resistor — NO on-chip ADC!)
    const inaTex = createSmallIcTexture('INA219', 'I2C 0x40');
    const inaMatTop = new THREE.MeshStandardMaterial({ map: inaTex, roughness: 0.6, metalness: 0.1 });
    const inaChip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.68), [
      darkPlasticMat,
      darkPlasticMat,
      inaMatTop,
      darkPlasticMat,
      darkPlasticMat,
      darkPlasticMat,
    ]);
    inaChip.position.set(-4.2, -0.14, -1.25);
    scene.add(inaChip);
    for (let i = 0; i < 4; i++) {
      const zOff = -1.48 + i * 0.15;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), silverMat);
      legL.position.set(-4.68, -0.2, zOff);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), silverMat);
      legR.position.set(-3.72, -0.2, zOff);
      scene.add(legL, legR);
    }

    // 3. Opto-coupler (VOLT_OK) + Gray 3-Pos Manual Override Switch (MANUAL_OVR[1:0])
    const optoTex = createSmallIcTexture('OPTO', 'VOLT_OK');
    const optoChip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.48), [
      darkPlasticMat,
      darkPlasticMat,
      new THREE.MeshStandardMaterial({ map: optoTex, roughness: 0.6 }),
      darkPlasticMat,
      darkPlasticMat,
      darkPlasticMat,
    ]);
    optoChip.position.set(-4.25, -0.13, 0.35);
    scene.add(optoChip);

    const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.72), darkPlasticMat);
    swBase.position.set(-4.25, -0.14, 1.25);
    scene.add(swBase);
    const swLever = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), silverMat);
    swLever.position.set(-4.25, 0.04, 1.25);
    scene.add(swLever);

    // 4. J2: UART 115.2k Header (RX/TX/GND/3V3 -> Host MCU)
    const uartHdr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.1), darkPlasticMat);
    uartHdr.position.set(-4.35, -0.12, 2.55);
    scene.add(uartHdr);
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), goldMat);
      pin.position.set(-4.35, 0.04, 2.15 + i * 0.26);
      scene.add(pin);
    }

    // 5. OSC 10 MHz Crystal + RST_N Tactile Button
    const xtal = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.2, 0.42), silverMat);
    xtal.position.set(-3.4, -0.13, 4.1);
    scene.add(xtal);
    const rstBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.44), darkPlasticMat);
    rstBase.position.set(-2.3, -0.16, 4.1);
    const rstCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })
    );
    rstCap.position.set(-2.3, -0.05, 4.1);
    scene.add(rstBase, rstCap);

    // === OFF-CHIP RIGHT TIER (Actuators & Telemetry LEDs) ===
    // 1. Two Cabinet Relay Drivers (FAN1_EN, FAN2_EN) + Relay LEDs
    const rly1LedMat = new THREE.MeshStandardMaterial({ color: '#133d29', emissive: '#10b981', emissiveIntensity: 0.1 });
    const rly2LedMat = new THREE.MeshStandardMaterial({ color: '#133d29', emissive: '#38bdf8', emissiveIntensity: 0.1 });
    [
      { z: -2.4, ledMat: rly1LedMat },
      { z: -1.1, ledMat: rly2LedMat },
    ].forEach(({ z, ledMat }) => {
      const rly = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.78), relayBlueMat);
      rly.position.set(4.15, 0.03, z);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), ledMat);
      led.position.set(3.45, -0.18, z);
      scene.add(rly, led);
    });

    // 2. ALARM_LVL[1:0] 3-Color Status LEDs (Green 00 / Yellow 01 / Red 10/11)
    const pcbLedG = new THREE.MeshStandardMaterial({ color: '#153d29', emissive: '#2ee08e', emissiveIntensity: 0.9 });
    const pcbLedY = new THREE.MeshStandardMaterial({ color: '#453513', emissive: '#f0bc5e', emissiveIntensity: 0.05 });
    const pcbLedR = new THREE.MeshStandardMaterial({ color: '#471518', emissive: '#f65b63', emissiveIntensity: 0.05 });
    [pcbLedG, pcbLedY, pcbLedR].forEach((m, idx) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.2), m);
      led.position.set(4.15, -0.16, 0.3 + idx * 0.42);
      scene.add(led);
    });

    // 3. FAULT_IRQ LED + 4-bit ERR_CODE[3:0] Binary LEDs (4'h1..4'h6)
    const irqLedMat = new THREE.MeshStandardMaterial({ color: '#4a1219', emissive: '#ff2b45', emissiveIntensity: 0.04 });
    const irqLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), irqLedMat);
    irqLed.position.set(4.35, -0.14, 2.1);
    scene.add(irqLed);

    const errBitMats = Array.from({ length: 4 }, () =>
      new THREE.MeshStandardMaterial({ color: '#3b2410', emissive: '#f59e0b', emissiveIntensity: 0.04 })
    );
    errBitMats.forEach((m, bitIdx) => {
      // Bit 3 (MSB) to Bit 0 (LSB)
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), m);
      led.position.set(3.4 + (3 - bitIdx) * 0.34, -0.17, 2.85);
      scene.add(led);
    });

    // === SAMIC DIGITAL ASIC PACKAGE (QFP-28: 23 Logic Pins + 5 VDD/GND) ===
    const pkgBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 0.36, 5.3),
      new THREE.MeshStandardMaterial({ color: '#141e27', roughness: 0.72, metalness: 0.12 })
    );
    pkgBase.position.y = 0.0;
    scene.add(pkgBase);

    // Clean Matte Silicon Die Substrate
    const dieSubstrate = new THREE.Mesh(
      new THREE.BoxGeometry(4.3, 0.14, 3.85),
      new THREE.MeshStandardMaterial({ map: createMatteWaferTexture(), roughness: 0.66, metalness: 0.2 })
    );
    dieSubstrate.position.y = 0.24;
    scene.add(dieSubstrate);

    // 28 Gull-Wing Metallic Leads (7 per side = 23 Logic Pins + 5 Power/GND)
    const pinCountPerSide = 7;
    const pinSpacing = 0.56;
    const pinOffset = ((pinCountPerSide - 1) * pinSpacing) / 2;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < pinCountPerSide; i++) {
        const pinGroup = new THREE.Group();
        const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.45), silverMat);
        seg1.position.set(0, 0.04, 2.86);
        const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.34, 0.08), silverMat);
        seg2.position.set(0, -0.11, 3.07);
        const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.36), silverMat);
        seg3.position.set(0, -0.26, 3.22);
        const enigPad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.48), goldMat);
        enigPad.position.set(0, -0.22, 3.24);
        pinGroup.add(seg1, seg2, seg3, enigPad);
        pinGroup.position.x = i * pinSpacing - pinOffset;

        const holder = new THREE.Group();
        holder.add(pinGroup);
        holder.rotation.y = (side * Math.PI) / 2;
        scene.add(holder);
      }
    }

    // 28 Gold Wire-Bonds (matching the 28 package pins)
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) * 0.52;
        const p0 = new THREE.Vector3(u * 0.82, 0.32, 1.82);
        const p1 = new THREE.Vector3(u * 0.9, 0.62, 2.15);
        const p2 = new THREE.Vector3(u, 0.2, 2.52);
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.015, 5, false), goldMat);
        const wrap = new THREE.Group();
        wrap.add(wire);
        wrap.rotation.y = (side * Math.PI) / 2;
        scene.add(wrap);
      }
    }

    // 6 RTL Blocks + 1 Clock/Reset/ICG Bar on Silicon Die (Razor-sharp Matte Labels)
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
      mesh.position.set(info.pos[0], 0.32 + h / 2, info.pos[1]);
      mesh.userData = { blockId: info.id };
      scene.add(mesh);
      blockMeshes.push({ info, mesh, mat: sideMat });
    });

    // Interconnect Signal Traces matching Figure 1 arrows exactly
    const traceDefs = [
      { from: [-0.08, -1.04], to: [0.08, -1.04], color: '#fb7185', id: 'i2c_safety' }, // I_fan, E1
      { from: [-1.02, -0.65], to: [-1.02, -0.53], color: '#38bdf8', id: 'i2c_filter' }, // T, pH (16b)
      { from: [-0.08, -0.14], to: [0.08, -0.14], color: '#60a5fa', id: 'filter_fsm' }, // T_filt, pH_filt
      { from: [-1.02, 0.37], to: [-1.02, 0.25], color: '#818cf8', id: 'reg_filter' }, // Ngưỡng & Hyst
      { from: [-0.08, 0.76], to: [0.08, 0.76], color: '#818cf8', id: 'reg_timer' }, // Tham số lịch
      { from: [-0.25, 0.45], to: [0.35, 0.12], color: '#818cf8', id: 'reg_fsm' }, // I_min/max, T/pH_th
      { from: [1.02, 0.37], to: [1.02, 0.25], color: '#14b8a6', id: 'timer_fsm' }, // sched_en, blank_3s
      { from: [1.02, -0.65], to: [1.02, -0.53], color: '#f43f5e', id: 'safety_fsm' }, // Override / Lệnh quạt
    ];

    const tracePulses = traceDefs.map((tr) => {
      const p0 = new THREE.Vector3(tr.from[0], 0.49, tr.from[1]);
      const p1 = new THREE.Vector3((tr.from[0] + tr.to[0]) / 2, 0.59, (tr.from[1] + tr.to[1]) / 2);
      const p2 = new THREE.Vector3(tr.to[0], 0.49, tr.to[1]);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      scene.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 12, 0.017, 6, false),
          new THREE.MeshBasicMaterial({ color: tr.color, transparent: true, opacity: 0.5 })
        )
      );
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), new THREE.MeshBasicMaterial({ color: tr.color }));
      scene.add(dot);
      return { ...tr, curve, dot };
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
    // Pin-1 laser dot
    lctx.fillStyle = '#38bdf8';
    lctx.beginPath();
    lctx.arc(64, 64, 16, 0, Math.PI * 2);
    lctx.fill();
    lctx.fillStyle = '#eef7fa';
    lctx.font = 'bold 68px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('SAMIC', 256, 205);
    lctx.fillStyle = '#38bdf8';
    lctx.font = '600 23px "JetBrains Mono", monospace';
    lctx.fillText('DIGITAL ASIC CORE · 10 MHz', 256, 258);
    lctx.fillStyle = '#f0bc5e';
    lctx.font = '600 19px "JetBrains Mono", monospace';
    lctx.fillText('6-BLOCK RTL · 23 LOGIC PINS', 256, 304);
    lctx.fillStyle = '#94b2c4';
    lctx.font = '600 17px "JetBrains Mono", monospace';
    lctx.fillText('I2C · UART · SAFETY FSM (NO ADC)', 256, 344);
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
      const { inputs: curInputs, evalState: curEval } = stateRef.current;

      controls.update();

      // Hide epoxy lid completely when open
      lidMesh.visible = !lidOpenRef.current;

      // Off-chip Manual Override lever position (Gray 00 / 01 / 10)
      swLever.position.z =
        curInputs.manualOverride === 'FORCE_ON' ? 1.05 : curInputs.manualOverride === 'FORCE_OFF' ? 1.45 : 1.25;

      // Off-chip Relay LEDs (FAN1_EN, FAN2_EN)
      rly1LedMat.emissiveIntensity = curEval.fan1RelayOut ? 1.15 : 0.04;
      rly2LedMat.emissiveIntensity = curEval.fan2RelayOut ? 1.15 : 0.04;

      // Off-chip ALARM_LVL[1:0] LEDs
      pcbLedG.emissiveIntensity = curEval.ledColor === 'green' ? 1.0 : 0.04;
      pcbLedY.emissiveIntensity = curEval.ledColor === 'yellow' ? 0.95 : 0.04;
      pcbLedR.emissiveIntensity = curEval.ledColor === 'red' ? 1.1 : 0.04;

      // Off-chip FAULT_IRQ & ERR_CODE[3:0] LEDs
      const errNibble = getErrCodeNibble(curEval.activeFaultCode);
      const irqActive = curEval.activeFaultCode !== 'NONE';
      irqLedMat.emissiveIntensity = irqActive ? (Math.sin(t * 10) > 0 ? 1.4 : 0.15) : 0.04;
      errBitMats.forEach((m, bitIdx) => {
        const bitOn = ((errNibble >> bitIdx) & 1) === 1;
        m.emissiveIntensity = bitOn ? 1.15 : 0.04;
      });

      // Dynamic highlight on the 6 RTL blocks + CLK/ICG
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

      tracePulses.forEach((tr, idx) => {
        tr.dot.position.copy(tr.curve.getPoint((t * 0.75 + idx * 0.15) % 1));
        if (tr.id === 'i2c_filter' || tr.id === 'i2c_safety') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(curEval.i2cAck ? '#38bdf8' : '#f43f5e');
        }
        if (tr.id === 'safety_fsm') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(irqActive ? '#ff2b45' : '#10b981');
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

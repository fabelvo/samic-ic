import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';

interface Chip3DSceneProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  compact?: boolean;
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
    name: 'Khối Giao Tiếp I2C',
    enName: 'I2C Controller Block (Master)',
    pos: [-1.15, -0.95],
    size: [1.25, 0.8],
    color: '#1bd6c9',
    desc: 'SAMIC đóng vai trò Master đọc đồng bộ cảm biến Nhiệt độ & pH qua 2 dây SDA/SCL. Phát hiện NACK/Timeout (E1).',
  },
  {
    id: 'adc',
    name: 'ADC 12-bit Nội Chip',
    enName: 'Internal 12-bit ADC',
    pos: [0.2, -0.95],
    size: [1.1, 0.8],
    color: '#ebb75a',
    desc: 'Số hóa trực tiếp tín hiệu tương tự từ cảm biến dòng quạt sang mã 12-bit (0..4095) để nhận biết F2, F3, F4.',
  },
  {
    id: 'vdet',
    name: 'Phát Hiện Mức Logic',
    enName: 'Logic Level Detector',
    pos: [1.35, -0.95],
    size: [0.85, 0.8],
    color: '#4ba8f5',
    desc: 'Đọc cảm biến điện thế nguồn cấp quạt nước (Logic 0/1) để phân biệt lỗi mất nguồn/rơ-le (F1, F5) với lỗi động cơ.',
  },
  {
    id: 'safety',
    name: 'Giám Sát An Toàn Tối Cao',
    enName: 'Safety & Feedback Monitoring',
    pos: [0.78, 0.0],
    size: [1.95, 0.82],
    color: '#f4585f',
    desc: 'Đối sánh lệnh điều khiển với điện thế logic và dòng ADC 12-bit vòng kín, nhận diện tức thời F1–F5 và kích hoạt dự phòng.',
  },
  {
    id: 'regs',
    name: 'Thanh Ghi & Lưu Ngưỡng',
    enName: 'Threshold & Config Register (Q8.8)',
    pos: [-1.15, 0.0],
    size: [1.25, 0.82],
    color: '#7c9cf5',
    desc: 'Lưu dải ngưỡng an toàn tôm thẻ chân trắng (27–31°C, pH 7,5–8,5, mức 1 & mức 2) ở định dạng số thực tĩnh Signed Q8.8.',
  },
  {
    id: 'fsm',
    name: 'Xử Lý Trung Tâm & FSM',
    enName: 'Central Controller & State Machine',
    pos: [0.0, 0.92],
    size: [1.6, 0.78],
    color: '#28d186',
    desc: 'Thực thi bảng trạng thái S0–S6 và ưu tiên an toàn tuyệt đối (Manual Force-OFF > Sự cố > Nhiệt độ > pH).',
  },
  {
    id: 'driver',
    name: 'Điều Khiển Quạt Nước',
    enName: 'Paddlewheel Fan Driver',
    pos: [-1.32, 0.92],
    size: [0.9, 0.78],
    color: '#23b89b',
    desc: 'Xuất tín hiệu đóng cắt rơ-le Quạt 1 (chính) và Quạt 2 (tăng cường/dự phòng), có đăng ký ngõ ra chống xung gai.',
  },
  {
    id: 'alarm',
    name: 'Khối Cảnh Báo Đèn/Còi',
    enName: 'Alarm & Alerts Block',
    pos: [1.32, 0.92],
    size: [0.9, 0.78],
    color: '#f07167',
    desc: 'Phân cấp 3 mức tín hiệu: Đèn xanh (Bình thường), Đèn vàng (Mức 1), Đèn đỏ + Còi báo động (Mức 2 / Khẩn cấp).',
  },
];

export const Chip3DScene: React.FC<Chip3DSceneProps> = ({ inputs, evalState, compact = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVisible = useInViewport(containerRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const [lidOpen, setLidOpen] = useState(true);

  useEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);
  const lidOpenRef = useRef(true);
  const [selectedBlock, setSelectedBlock] = useState<DieBlockInfo>(DIE_BLOCKS[5]);

  useEffect(() => {
    stateRef.current = { inputs, evalState };
  }, [inputs, evalState]);

  useEffect(() => {
    lidOpenRef.current = lidOpen;
  }, [lidOpen]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040f16');

    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(compact ? 6.0 : 5.4, compact ? 6.1 : 5.2, compact ? 7.2 : 6.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.2;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(0, compact ? -0.45 : -0.15, 0);

    // Studio Semiconductor Lighting
    scene.add(new THREE.AmbientLight('#85c4d6', 0.65));
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.5);
    keyLight.position.set(6, 10, 6);
    scene.add(keyLight);
    const aquaRim = new THREE.PointLight('#1bd6c9', 1.4, 18);
    aquaRim.position.set(-5, 4, -4);
    scene.add(aquaRim);
    const goldRim = new THREE.PointLight('#ebb75a', 1.1, 16);
    goldRim.position.set(5, 3, -5);
    scene.add(goldRim);

    // PCB Carrier Board under the QFP-48 IC
    const pcbGroup = new THREE.Group();
    const pcbGeo = new THREE.BoxGeometry(9.6, 0.24, 9.6);
    const pcbMat = new THREE.MeshStandardMaterial({ color: '#072a2a', roughness: 0.48, metalness: 0.25 });
    const pcb = new THREE.Mesh(pcbGeo, pcbMat);
    pcb.position.y = -0.35;
    pcbGroup.add(pcb);

    // Subtle PCB copper grid overlay
    const gridHelper = new THREE.GridHelper(9.2, 24, '#18545c', '#0b2d36');
    gridHelper.position.y = -0.22;
    pcbGroup.add(gridHelper);
    scene.add(pcbGroup);

    // Lower QFP-48 Package Base
    const pkgBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.36, 5.2),
      new THREE.MeshStandardMaterial({ color: '#141d24', roughness: 0.55, metalness: 0.25 })
    );
    pkgBase.position.y = 0.0;
    scene.add(pkgBase);

    // Silicon Die Wafer Substrate
    const dieSubstrate = new THREE.Mesh(
      new THREE.BoxGeometry(4.1, 0.14, 3.3),
      new THREE.MeshStandardMaterial({ color: '#0c2330', roughness: 0.2, metalness: 0.85 })
    );
    dieSubstrate.position.y = 0.24;
    scene.add(dieSubstrate);

    // 48 Gull-Wing Metallic Pins (12 per side)
    const pinMat = new THREE.MeshStandardMaterial({ color: '#d4e2ea', metalness: 0.92, roughness: 0.22 });
    const pinCountPerSide = 12;
    const pinSpacing = 0.36;
    const pinOffset = ((pinCountPerSide - 1) * pinSpacing) / 2;

    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < pinCountPerSide; i++) {
        const pinGroup = new THREE.Group();
        const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.45), pinMat);
        seg1.position.set(0, 0.04, 2.8);
        const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.08), pinMat);
        seg2.position.set(0, -0.11, 3.01);
        const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.35), pinMat);
        seg3.position.set(0, -0.26, 3.16);
        pinGroup.add(seg1, seg2, seg3);
        pinGroup.position.x = i * pinSpacing - pinOffset;

        const holder = new THREE.Group();
        holder.add(pinGroup);
        holder.rotation.y = (side * Math.PI) / 2;
        scene.add(holder);
      }
    }

    // Golden Bond Wires connecting Die Edge to Leadframe
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f0c15a', metalness: 0.95, roughness: 0.18 });
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < 8; i++) {
        const u = (i - 3.5) * 0.46;
        const p0 = new THREE.Vector3(u * 0.78, 0.32, 1.56);
        const p1 = new THREE.Vector3(u * 0.88, 0.64, 1.98);
        const p2 = new THREE.Vector3(u, 0.2, 2.45);
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.013, 6, false), goldMat);
        const wrap = new THREE.Group();
        wrap.add(wire);
        wrap.rotation.y = (side * Math.PI) / 2;
        scene.add(wrap);
      }
    }

    // Create 8 Interactive 3D Silicon Functional Blocks on Die
    const blockMeshes: { info: DieBlockInfo; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
    const makeLabelCanvas = (title: string, hex: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#091b26';
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = hex;
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 246, 118);
      ctx.fillStyle = '#ebf5f8';
      ctx.font = 'bold 24px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const words = title.split(' ');
      const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
      const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');
      ctx.fillText(line1, 128, 48);
      ctx.fillText(line2, 128, 82);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    DIE_BLOCKS.forEach((info) => {
      const tex = makeLabelCanvas(info.name, info.color);
      const sideMat = new THREE.MeshStandardMaterial({
        color: info.color,
        emissive: info.color,
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.65,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: info.color,
        emissiveIntensity: 0.16,
        roughness: 0.25,
        metalness: 0.4,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(info.size[0], 0.14, info.size[1]), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      mesh.position.set(info.pos[0], 0.39, info.pos[1]);
      mesh.userData = { blockId: info.id };
      scene.add(mesh);
      blockMeshes.push({ info, mesh, mat: sideMat });
    });

    // Interconnect Data Trace Pulses across the Die
    const traceDefs = [
      { from: [-1.15, -0.95], to: [0.0, 0.92], color: '#1bd6c9', id: 'i2c_fsm' },
      { from: [0.2, -0.95], to: [0.78, 0.0], color: '#ebb75a', id: 'adc_safe' },
      { from: [1.35, -0.95], to: [0.78, 0.0], color: '#4ba8f5', id: 'vdet_safe' },
      { from: [0.78, 0.0], to: [0.0, 0.92], color: '#f4585f', id: 'safe_fsm' },
      { from: [-1.15, 0.0], to: [0.0, 0.92], color: '#7c9cf5', id: 'reg_fsm' },
      { from: [0.0, 0.92], to: [-1.32, 0.92], color: '#28d186', id: 'fsm_drv' },
      { from: [0.0, 0.92], to: [1.32, 0.92], color: '#f07167', id: 'fsm_alm' },
    ];

    const tracePulses = traceDefs.map((tr) => {
      const p0 = new THREE.Vector3(tr.from[0], 0.47, tr.from[1]);
      const p1 = new THREE.Vector3((tr.from[0] + tr.to[0]) / 2, 0.54, (tr.from[1] + tr.to[1]) / 2);
      const p2 = new THREE.Vector3(tr.to[0], 0.47, tr.to[1]);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const line = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 16, 0.018, 6, false),
        new THREE.MeshBasicMaterial({ color: tr.color, transparent: true, opacity: 0.45 })
      );
      scene.add(line);
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 10),
        new THREE.MeshBasicMaterial({ color: tr.color })
      );
      scene.add(dot);
      return { ...tr, curve, dot };
    });

    // Removable Laser-Etched Epoxy Lid
    const lidCanvas = document.createElement('canvas');
    lidCanvas.width = 512;
    lidCanvas.height = 512;
    const lctx = lidCanvas.getContext('2d')!;
    lctx.fillStyle = '#141e26';
    lctx.fillRect(0, 0, 512, 512);
    lctx.strokeStyle = 'rgba(27,214,201,0.45)';
    lctx.lineWidth = 4;
    lctx.strokeRect(20, 20, 472, 472);
    lctx.fillStyle = '#1bd6c9';
    lctx.beginPath();
    lctx.arc(64, 64, 16, 0, Math.PI * 2);
    lctx.fill();
    lctx.fillStyle = '#ebf5f8';
    lctx.font = 'bold 62px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('SAMIC', 256, 215);
    lctx.fillStyle = '#9ab7c5';
    lctx.font = '500 22px "JetBrains Mono", monospace';
    lctx.fillText('SHRIMP AQUACULTURE IC', 256, 265);
    lctx.fillStyle = '#ebb75a';
    lctx.font = '600 20px "JetBrains Mono", monospace';
    lctx.fillText('I2C · ADC-12B · SAFETY FSM', 256, 315);
    lctx.fillStyle = '#658494';
    lctx.font = '500 18px "JetBrains Mono", monospace';
    lctx.fillText('MEKONG-ICDC 2027 · CTU × SYNOPSYS', 256, 430);

    const lidTex = new THREE.CanvasTexture(lidCanvas);
    lidTex.colorSpace = THREE.SRGBColorSpace;
    const lidSideMat = new THREE.MeshStandardMaterial({
      color: '#18242e',
      roughness: 0.45,
      metalness: 0.25,
      transparent: true,
      opacity: 0.96,
    });
    const lidTopMat = new THREE.MeshStandardMaterial({
      map: lidTex,
      roughness: 0.4,
      metalness: 0.3,
      transparent: true,
      opacity: 0.96,
    });
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(5.16, 0.32, 5.16), [
      lidSideMat,
      lidSideMat,
      lidTopMat,
      lidSideMat,
      lidSideMat,
      lidSideMat,
    ]);
    lidMesh.position.y = 0.42;
    scene.add(lidMesh);

    // Click Raycaster to inspect 3D silicon blocks
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (e: MouseEvent) => {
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

      // Smooth Exploded Lid animation
      const targetLidY = lidOpenRef.current ? 2.45 : 0.42;
      const targetLidOpacity = lidOpenRef.current ? 0.24 : 0.98;
      lidMesh.position.y += (targetLidY - lidMesh.position.y) * 0.08;
      lidSideMat.opacity += (targetLidOpacity - lidSideMat.opacity) * 0.08;
      lidTopMat.opacity += (targetLidOpacity - lidTopMat.opacity) * 0.08;

      // Dynamic block glow based on real-time chip activity
      blockMeshes.forEach(({ info, mat }) => {
        let boost = 0.22;
        if (info.id === 'i2c') boost = curEval.i2cAck ? 0.45 : 0.95 + Math.sin(t * 14) * 0.45;
        if (info.id === 'adc') boost = curEval.adc12Current > 100 ? 0.65 : 0.25;
        if (info.id === 'vdet') boost = curEval.voltageLogic === 1 ? 0.65 : 0.2;
        if (info.id === 'safety') {
          boost = curEval.activeFaultCode !== 'NONE' ? 1.1 + Math.sin(t * 14) * 0.5 : 0.35;
        }
        if (info.id === 'fsm') boost = 0.55 + Math.sin(t * 4) * 0.15;
        if (info.id === 'driver') boost = curEval.fan1RelayOut || curEval.fan2RelayOut ? 0.78 : 0.22;
        if (info.id === 'alarm') {
          boost = curEval.alertLevel === 2 ? 1.2 + Math.sin(t * 14) * 0.5 : curEval.alertLevel === 1 ? 0.7 : 0.25;
        }
        mat.emissiveIntensity = boost;
      });

      // Animate signal photons along internal die interconnects
      tracePulses.forEach((tr, idx) => {
        const phase = (t * 0.75 + idx * 0.17) % 1;
        tr.dot.position.copy(tr.curve.getPoint(phase));
        if (tr.id === 'i2c_fsm') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(curEval.i2cAck ? '#1bd6c9' : '#f4585f');
        }
        if (tr.id === 'fsm_alm') {
          (tr.dot.material as THREE.MeshBasicMaterial).color.set(
            curEval.alertLevel === 2 ? '#f4585f' : curEval.alertLevel === 1 ? '#ebb75a' : '#28d186'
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
        <button type="button" className={`cam-btn ${lidOpen ? 'active' : ''}`} onClick={() => setLidOpen((v) => !v)}>
          {lidOpen ? 'Đóng nắp Epoxy QFP-48' : 'Mở nắp xem Die Silicon'}
        </button>
        <span className="cam-btn" style={{ cursor: 'default' }}>
          Nhấp khối trên Die để kiểm tra · Kéo xoay 3D
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: 10,
          right: 10,
          zIndex: 10,
          background: 'rgba(5, 16, 23, 0.93)',
          border: '1px solid var(--border-medium)',
          borderRadius: 10,
          padding: compact ? '7px 11px' : '10px 14px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: compact ? 8 : 12,
        }}
      >
        <div style={{ minWidth: 180, flex: '1 1 240px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: compact ? 0 : 3 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: selectedBlock.color, display: 'inline-block' }} />
            <strong style={{ fontSize: compact ? 12.5 : 13.5 }}>{selectedBlock.name}</strong>
            {!compact && (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {selectedBlock.enName}
              </span>
            )}
          </div>
          {!compact && <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{selectedBlock.desc}</div>}
        </div>
        <div style={{ display: 'flex', gap: 12, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <div>
            <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>Q8.8 Temp / pH</div>
            <div style={{ color: 'var(--signal-aqua)' }}>
              {evalState.tempQ88.hex} · {evalState.phQ88.hex}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>ADC12 / V_Logic</div>
            <div style={{ color: 'var(--signal-gold)' }}>
              0x{evalState.adc12Current.toString(16).toUpperCase().padStart(3, '0')} · V={evalState.voltageLogic}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

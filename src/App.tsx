import React, { useEffect, useMemo, useState } from 'react';
import { Box, Columns2, Cpu, Layers, Volume2, VolumeX, Waves } from 'lucide-react';
import { evaluateSamic, type FanFaultCode, type SimInputs } from './engine/samicEngine';
import { buzzerAudio } from './engine/buzzerAudio';
import { Pond3DScene } from './components/Pond3DScene';
import { Chip3DScene } from './components/Chip3DScene';
import { Schematic2D } from './components/Schematic2D';
import { Pond2DCanvas } from './components/Pond2DCanvas';
import { Oscilloscope2D } from './components/Oscilloscope2D';
import { ControlPanel } from './components/ControlPanel';
import { SpecTables } from './components/SpecTables';
import { ArchitectureDeepDive } from './components/ArchitectureDeepDive';

type StudioViewMode = 'pond3d' | 'chip3d' | 'lab2d' | 'split';

const DEFAULT_INPUTS: SimInputs = {
  temperature: 29.2,
  ph: 7.9,
  scheduleOn: true,
  fan1Fault: 'NONE',
  sensorFaultE1: false,
  manualOverride: 'AUTO',
  wiperActive: false,
  expansionMode: false,
  doValue: 6.2,
  salinity: 20.0,
};

const AUTO_SCENARIOS: { name: string; patch: Partial<SimInputs> }[] = [
  { name: 'S0 — Lý tưởng', patch: { ...DEFAULT_INPUTS, temperature: 29.2, ph: 7.9 } },
  { name: 'S1 — Nóng Mức 1 (32.2°C)', patch: { ...DEFAULT_INPUTS, temperature: 32.2, ph: 7.95, scheduleOn: false } },
  { name: 'S4 — Nóng Khẩn cấp (34.4°C)', patch: { ...DEFAULT_INPUTS, temperature: 34.4, ph: 8.1 } },
  { name: 'F4 — Kẹt trục Quạt 1 → Chuyển Quạt 2', patch: { ...DEFAULT_INPUTS, temperature: 31.8, fan1Fault: 'F4' } },
  { name: 'F2 — Đứt dây Quạt 1 → Dự phòng Quạt 2', patch: { ...DEFAULT_INPUTS, temperature: 29.5, fan1Fault: 'F2' } },
  { name: 'E1 — Đứt dây Cảm biến I2C (NACK)', patch: { ...DEFAULT_INPUTS, sensorFaultE1: true, scheduleOn: false } },
  { name: 'S6 — pH tụt Khẩn cấp (6.6)', patch: { ...DEFAULT_INPUTS, temperature: 28.8, ph: 6.6 } },
];

export const App: React.FC = () => {
  const [inputs, setInputs] = useState<SimInputs>(DEFAULT_INPUTS);
  const [viewMode, setViewMode] = useState<StudioViewMode>('pond3d');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [autoDemo, setAutoDemo] = useState(false);
  const [tick, setTick] = useState(0);

  // Subtle 2Hz telemetry jitter tick so ADC/Sensor live numbers breathe naturally
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 500);
    return () => window.clearInterval(id);
  }, []);

  // Auto-demo playback loop
  useEffect(() => {
    if (!autoDemo) return;
    let idx = 0;
    setInputs((prev) => ({ ...prev, ...AUTO_SCENARIOS[0].patch }));
    const id = window.setInterval(() => {
      idx = (idx + 1) % AUTO_SCENARIOS.length;
      setInputs((prev) => ({ ...prev, ...AUTO_SCENARIOS[idx].patch }));
    }, 4500);
    return () => window.clearInterval(id);
  }, [autoDemo]);

  const evalState = useMemo(() => evaluateSamic(inputs, tick), [inputs, tick]);

  // Sync optional piezo buzzer audio
  useEffect(() => {
    buzzerAudio.setEnabled(soundEnabled);
    buzzerAudio.setAlarmActive(evalState.buzzerOn);
  }, [soundEnabled, evalState.buzzerOn]);

  const patchInputs = (patch: Partial<SimInputs>) => {
    setAutoDemo(false);
    setInputs((prev) => ({ ...prev, ...patch }));
  };

  const handleReset = () => {
    setAutoDemo(false);
    setInputs(DEFAULT_INPUTS);
  };

  const handleEnvPreset = (code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6') => {
    setAutoDemo(false);
    const map: Record<typeof code, Partial<SimInputs>> = {
      S0: { temperature: 29.2, ph: 7.9, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S1: { temperature: 32.2, ph: 7.9, scheduleOn: false, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S2: { temperature: 25.5, ph: 7.9, scheduleOn: true, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S3: { temperature: 29.0, ph: 8.8, scheduleOn: true, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S4: { temperature: 34.5, ph: 8.0, scheduleOn: false, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S5: { temperature: 22.8, ph: 7.8, scheduleOn: true, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
      S6: { temperature: 29.0, ph: 6.6, scheduleOn: true, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' },
    };
    setInputs((prev) => ({ ...prev, ...map[code] }));
  };

  const handleFaultPreset = (code: 'NONE' | FanFaultCode | 'E1') => {
    setAutoDemo(false);
    if (code === 'NONE') {
      setInputs((prev) => ({ ...prev, fan1Fault: 'NONE', sensorFaultE1: false, manualOverride: 'AUTO' }));
    } else if (code === 'E1') {
      setInputs((prev) => ({ ...prev, fan1Fault: 'NONE', sensorFaultE1: true, scheduleOn: false, manualOverride: 'AUTO' }));
    } else if (code === 'F5') {
      // F5 requires Fan 1 commanded OFF while relay contacts stick ON
      setInputs((prev) => ({
        ...prev,
        temperature: 29.0,
        ph: 7.9,
        scheduleOn: false,
        fan1Fault: 'F5',
        sensorFaultE1: false,
        manualOverride: 'AUTO',
      }));
    } else {
      // F1..F4 require Fan 1 commanded ON
      setInputs((prev) => ({
        ...prev,
        scheduleOn: true,
        fan1Fault: code,
        sensorFaultE1: false,
        manualOverride: 'AUTO',
      }));
    }
  };

  return (
    <div>
      {/* Sticky Top Header */}
      <header className="top-nav">
        <div className="container top-nav-inner">
          <a href="#top" className="brand-mark">
            <span className="brand-chip-icon">
              <Cpu size={18} />
            </span>
            <span>
              SAMIC
              <span className="brand-sub">Mekong-ICDC 2027 · CTU × Synopsys</span>
            </span>
          </a>

          <nav className="nav-links" aria-label="Điều hướng chính">
            <a href="#studio" className="nav-link">
              Mô phỏng 3D &amp; 2D
            </a>
            <a href="#schematic" className="nav-link">
              Sơ đồ &amp; Dao động ký
            </a>
            <a href="#tables" className="nav-link">
              Bảng trạng thái
            </a>
            <a href="#architecture" className="nav-link">
              Kiến trúc &amp; Q8.8
            </a>
          </nav>

          <div className="nav-right">
            <div className={`live-status-pill level-${evalState.alertLevel}`}>
              <span className="status-led" />
              <span>{evalState.primaryBadge}</span>
              <span>·</span>
              <span>{inputs.temperature.toFixed(1)}°C</span>
              <span>pH {inputs.ph.toFixed(1)}</span>
            </div>

            <button
              type="button"
              className={`icon-btn ${soundEnabled ? 'active' : ''}`}
              onClick={() => setSoundEnabled((s) => !s)}
              title="Bật/tắt âm thanh còi báo động Mức 2"
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>{soundEnabled ? 'Còi: Bật' : 'Còi: Tắt'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="hero-section">
        <div className="container hero-grid">
          <div>
            <h1 className="hero-title">SAMIC — Vi mạch Quản lý Ao nuôi Tôm Thẻ Chân Trắng</h1>
            <p className="hero-desc">
              Vi mạch số giám sát nhiệt độ và pH qua giao tiếp I2C dùng chung, tích hợp ADC 12-bit đo dòng và phát hiện mức logic điện thế để điều khiển quạt nước 2 nhóm cùng vòng lặp bảo vệ an toàn tối cao tại ao nuôi ĐBSCL.
            </p>
            <div className="hero-actions">
              <a href="#studio" className="btn-primary">
                <Box size={16} />
                Mở Phòng Mô phỏng 3D &amp; 2D
              </a>
              <a
                href="#studio"
                className="btn-secondary"
                onClick={() => setViewMode('chip3d')}
              >
                <Cpu size={16} />
                Khám phá Die Silicon 3D
              </a>
            </div>

            <div className="hero-specs-strip">
              <div className="spec-tile">
                <div className="spec-val">I2C Master</div>
                <div className="spec-lbl">Đọc số Nhiệt độ &amp; pH dùng chung SDA/SCL</div>
              </div>
              <div className="spec-tile">
                <div className="spec-val">ADC 12-bit</div>
                <div className="spec-lbl">Số hóa dòng quạt nội chip + Logic điện thế</div>
              </div>
              <div className="spec-tile">
                <div className="spec-val">S0 – S6</div>
                <div className="spec-lbl">7 trạng thái môi trường &amp; 2 nhóm quạt nước</div>
              </div>
              <div className="spec-tile">
                <div className="spec-val">F1–F5 · E1</div>
                <div className="spec-lbl">Giám sát vòng kín lỗi quạt &amp; đứt cảm biến</div>
              </div>
            </div>
          </div>

          {/* Interactive Live 3D IC Chip Showcase right in the Hero */}
          <div className="hero-stage-card">
            <Chip3DScene inputs={inputs} evalState={evalState} compact />
          </div>
        </div>
      </section>

      {/* Main Interactive 3D & 2D Digital Twin Studio */}
      <section id="studio" className="section-block">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Phòng Mô phỏng Trực quan 3D &amp; 2D Thời gian thực</h2>
              <p className="section-lead">
                Điều chỉnh nhiệt độ, pH, lịch quạt hoặc tiêm trực tiếp các sự cố F1–F5, E1 để quan sát tức thì đáp ứng của ao tôm 3D, die silicon SAMIC 3D, bản đồ thủy động lực 2D và dạng sóng bus I2C.
              </p>
            </div>

            <div className="mode-tabs" role="tablist" aria-label="Chế độ hiển thị mô phỏng">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'pond3d'}
                className={`mode-tab ${viewMode === 'pond3d' ? 'active' : ''}`}
                onClick={() => setViewMode('pond3d')}
              >
                <Waves size={15} />
                3D Ao tôm
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'chip3d'}
                className={`mode-tab ${viewMode === 'chip3d' ? 'active' : ''}`}
                onClick={() => setViewMode('chip3d')}
              >
                <Cpu size={15} />
                3D Vi mạch SAMIC
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'lab2d'}
                className={`mode-tab ${viewMode === 'lab2d' ? 'active' : ''}`}
                onClick={() => setViewMode('lab2d')}
              >
                <Layers size={15} />
                2D Thủy động lực &amp; Sóng
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'split'}
                className={`mode-tab ${viewMode === 'split' ? 'active' : ''}`}
                onClick={() => setViewMode('split')}
              >
                <Columns2 size={15} />
                Chia đôi 3D + 3D Die
              </button>
            </div>
          </div>

          <div className="studio-shell">
            <ControlPanel
              inputs={inputs}
              evalState={evalState}
              autoDemo={autoDemo}
              onToggleAutoDemo={() => setAutoDemo((v) => !v)}
              onChange={patchInputs}
              onReset={handleReset}
              onSelectEnvPreset={handleEnvPreset}
              onSelectFaultPreset={handleFaultPreset}
            />

            <div className="viewport-main">
              {viewMode === 'pond3d' && <Pond3DScene inputs={inputs} evalState={evalState} />}
              {viewMode === 'chip3d' && <Chip3DScene inputs={inputs} evalState={evalState} />}
              {viewMode === 'lab2d' && (
                <>
                  <Pond2DCanvas inputs={inputs} evalState={evalState} />
                  <Oscilloscope2D inputs={inputs} evalState={evalState} />
                </>
              )}
              {viewMode === 'split' && (
                <div className="split-stage-grid">
                  <Pond3DScene inputs={inputs} evalState={evalState} compact showHud={false} />
                  <Chip3DScene inputs={inputs} evalState={evalState} compact />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Synchronized 2D Engineering Workbench: Schematic + Hydrodynamics + Oscilloscope */}
      <section id="schematic" className="section-block">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Sơ đồ Nguyên lý Động 2D &amp; Phân tích Tín hiệu Nội chip</h2>
              <p className="section-lead">
                Dòng tín hiệu thực tế chạy xuyên suốt từ cảm biến I2C, ADC 12-bit đo dòng quạt và mạch phát hiện điện thế qua khối giám sát an toàn tối cao đến bộ điều khiển quạt và cảnh báo.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Schematic2D inputs={inputs} evalState={evalState} />
            <div className="grid-2">
              <Pond2DCanvas inputs={inputs} evalState={evalState} />
              <Oscilloscope2D inputs={inputs} evalState={evalState} />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Live Spec Tables */}
      <SpecTables
        evalState={evalState}
        onSelectEnvPreset={handleEnvPreset}
        onSelectFaultPreset={handleFaultPreset}
      />

      {/* Deep Architecture, Q8.8 Bit Inspector, Mentor Evolution & Market Comparison */}
      <ArchitectureDeepDive inputs={inputs} evalState={evalState} />

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <strong style={{ color: 'var(--ink-primary)', fontSize: 15 }}>
              SAMIC — Shrimp Aquaculture Management IC
            </strong>
            <div style={{ marginTop: 4 }}>
              Đề tài cuộc thi Mekong IC Design Challenge 2027 (Synopsys SARA × Trường Bách khoa, Đại học Cần Thơ).
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div>Giảng viên hướng dẫn: ThS. GVC. Trần Hữu Danh · Thầy Trần Thanh Quang · Thầy Phạm Ngọc Luật · Thầy Nguyễn Cao Quí</div>
            <div style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
              Nhóm 06 Sinh viên K51 — Ngành Kỹ thuật Máy tính (Chuyên ngành Thiết kế Vi mạch Bán dẫn)
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

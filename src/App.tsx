import React, { useEffect, useMemo, useState } from 'react';
import { Columns2, Cpu, GitBranch, Layers, Volume2, VolumeX, Waves } from 'lucide-react';
import { evaluateSamic, type FanFaultCode, type SimInputs } from './engine/samicEngine';
import { buzzerAudio } from './engine/buzzerAudio';
import { Pond3DScene } from './components/Pond3DScene';
import { Chip3DScene } from './components/Chip3DScene';
import { Schematic2D } from './components/Schematic2D';
import { Pond2DCanvas } from './components/Pond2DCanvas';
import { Oscilloscope2D } from './components/Oscilloscope2D';
import { ControlPanel } from './components/ControlPanel';
import { SpecTables } from './components/SpecTables';

type StudioViewMode = 'pond3d' | 'chip3d' | 'schematic2d' | 'lab2d' | 'split';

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

const AUTO_SCENARIOS: Partial<SimInputs>[] = [
  { ...DEFAULT_INPUTS, temperature: 29.2, ph: 7.9 },
  { ...DEFAULT_INPUTS, temperature: 32.2, ph: 7.95, scheduleOn: false },
  { ...DEFAULT_INPUTS, temperature: 34.4, ph: 8.1 },
  { ...DEFAULT_INPUTS, temperature: 31.8, fan1Fault: 'F4' },
  { ...DEFAULT_INPUTS, temperature: 29.5, fan1Fault: 'F2' },
  { ...DEFAULT_INPUTS, sensorFaultE1: true, scheduleOn: false },
  { ...DEFAULT_INPUTS, temperature: 28.8, ph: 6.6 },
];

export const App: React.FC = () => {
  const [inputs, setInputs] = useState<SimInputs>(DEFAULT_INPUTS);
  const [viewMode, setViewMode] = useState<StudioViewMode>('pond3d');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [autoDemo, setAutoDemo] = useState(false);

  // Auto-demo playback loop (only updates when autoDemo is ON — zero idle re-renders!)
  useEffect(() => {
    if (!autoDemo) return;
    let idx = 0;
    setInputs((prev) => ({ ...prev, ...AUTO_SCENARIOS[0] }));
    const id = window.setInterval(() => {
      idx = (idx + 1) % AUTO_SCENARIOS.length;
      setInputs((prev) => ({ ...prev, ...AUTO_SCENARIOS[idx] }));
    }, 4200);
    return () => window.clearInterval(id);
  }, [autoDemo]);

  const evalState = useMemo(() => evaluateSamic(inputs, 0), [inputs]);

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
      {/* Slim Sticky Header */}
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
            <a href="#studio" className="nav-link">Mô phỏng</a>
            <a href="#tables" className="nav-link">Bảng trạng thái &amp; Q8.8</a>
          </nav>

          <div className="nav-right">
            <div className={`live-status-pill level-${evalState.alertLevel}`}>
              <span className="status-led" />
              <span>{evalState.primaryBadge}</span>
              <span>{inputs.temperature.toFixed(1)}°C</span>
              <span>pH {inputs.ph.toFixed(1)}</span>
            </div>

            <button
              type="button"
              className={`icon-btn ${soundEnabled ? 'active' : ''}`}
              onClick={() => setSoundEnabled((s) => !s)}
              title="Bật/tắt còi báo động Mức 2"
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>{soundEnabled ? 'Còi: Bật' : 'Còi: Tắt'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Ultra-compact Hero Banner + Direct Entry into Studio */}
      <section id="top" className="hero-compact">
        <div className="container hero-compact-inner">
          <div>
            <h1 className="hero-title-compact">SAMIC — Vi mạch Quản lý Ao nuôi Tôm</h1>
            <p className="hero-desc-compact">
              Giám sát Nhiệt độ &amp; pH qua I2C, đo dòng quạt bằng ADC 12-bit nội và bảo vệ vòng kín 2 nhóm quạt nước.
            </p>
          </div>

          <div className="hero-chips-compact">
            <div className="spec-tile-mini">
              <span className="spec-val">I2C Master</span>
              <span className="spec-lbl">Nhiệt độ · pH</span>
            </div>
            <div className="spec-tile-mini">
              <span className="spec-val">ADC 12-bit</span>
              <span className="spec-lbl">Dòng &amp; Áp quạt</span>
            </div>
            <div className="spec-tile-mini">
              <span className="spec-val">S0–S6</span>
              <span className="spec-lbl">7 trạng thái</span>
            </div>
            <div className="spec-tile-mini">
              <span className="spec-val">F1–F5 · E1</span>
              <span className="spec-lbl">6 mã sự cố</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Unified 3D & 2D Interactive Studio (Single Active Viewport -> 0 Lag!) */}
      <section id="studio" className="section-block" style={{ paddingTop: 22 }}>
        <div className="container">
          <div className="studio-toolbar">
            <div className="mode-tabs" role="tablist" aria-label="Chế độ hiển thị">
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
                3D Chip SAMIC
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'schematic2d'}
                className={`mode-tab ${viewMode === 'schematic2d' ? 'active' : ''}`}
                onClick={() => setViewMode('schematic2d')}
              >
                <GitBranch size={15} />
                Sơ đồ 2D
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'lab2d'}
                className={`mode-tab ${viewMode === 'lab2d' ? 'active' : ''}`}
                onClick={() => setViewMode('lab2d')}
              >
                <Layers size={15} />
                2D Dòng chảy &amp; Sóng
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'split'}
                className={`mode-tab ${viewMode === 'split' ? 'active' : ''}`}
                onClick={() => setViewMode('split')}
              >
                <Columns2 size={15} />
                3D + Sơ đồ 2D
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
              {viewMode === 'schematic2d' && <Schematic2D inputs={inputs} evalState={evalState} />}
              {viewMode === 'lab2d' && (
                <>
                  <Pond2DCanvas inputs={inputs} evalState={evalState} />
                  <Oscilloscope2D inputs={inputs} evalState={evalState} />
                </>
              )}
              {viewMode === 'split' && (
                <div className="split-stage-grid">
                  <Pond3DScene inputs={inputs} evalState={evalState} compact showHud={false} />
                  <Schematic2D inputs={inputs} evalState={evalState} />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Compact Tabbed Spec Tables & Live Q8.8 / ADC Inspector */}
      <SpecTables
        inputs={inputs}
        evalState={evalState}
        onSelectEnvPreset={handleEnvPreset}
        onSelectFaultPreset={handleFaultPreset}
      />

      {/* Minimal Footer */}
      <footer className="site-footer">
        <div className="container footer-grid">
          <strong>SAMIC · Mekong-ICDC 2027 (Synopsys SARA × ĐH Cần Thơ)</strong>
          <span style={{ color: 'var(--ink-muted)' }}>
            GVHD: ThS. GVC. Trần Hữu Danh · Nhóm 06 SV K51 Thiết kế Vi mạch Bán dẫn
          </span>
        </div>
      </footer>
    </div>
  );
};

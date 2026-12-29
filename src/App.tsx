import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, GitBranch, Waves } from 'lucide-react';
import { evaluateSamic, type FanFaultCode, type SimInputs } from './engine/samicEngine';
import { buzzerAudio } from './engine/buzzerAudio';
import { SamicPond3D } from './components/SamicPond3D';
import { Chip3DScene } from './components/Chip3DScene';
import { Schematic2D } from './components/Schematic2D';
import { ControlPanel } from './components/ControlPanel';
import { SpecTables } from './components/SpecTables';

type StudioViewMode = 'pond3d' | 'chip3d' | 'schematic2d';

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
  const [autoDemo, setAutoDemo] = useState(false);

  // Clean Embed Mode for Canva (?embed=chip3d or ?embed=pond3d)
  const embedMode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search).get('embed');
    return p === 'chip3d' || p === 'pond3d' ? p : null;
  }, []);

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

  // Buzzer is always enabled when Level 2 emergency occurs
  useEffect(() => {
    buzzerAudio.setAlarmActive(evalState.buzzerOn);
  }, [evalState.buzzerOn]);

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

  if (embedMode === 'chip3d') {
    return <Chip3DScene inputs={inputs} evalState={evalState} embed />;
  }
  if (embedMode === 'pond3d') {
    return <SamicPond3D inputs={inputs} evalState={evalState} active showHud={false} embed />;
  }

  return (
    <div>
      {/* Minimal Clean Header — only SAMIC title */}
      <header className="top-nav">
        <div className="container top-nav-inner">
          <h1 className="header-main-title">SAMIC — Vi mạch Quản lý Ao nuôi Tôm</h1>

          <div className={`live-status-pill level-${evalState.alertLevel}`}>
            <span className="status-led" />
            <span>{evalState.primaryBadge}</span>
            <span>{inputs.temperature.toFixed(1)}°C</span>
            <span>pH {inputs.ph.toFixed(1)}</span>
          </div>
        </div>
      </header>

      {/* Unified 3D & 2D Interactive Studio */}
      <section id="studio" className="section-block" style={{ paddingTop: 18 }}>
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
              <div style={{ display: viewMode === 'pond3d' ? 'block' : 'none' }}>
                <SamicPond3D inputs={inputs} evalState={evalState} active={viewMode === 'pond3d'} />
              </div>
              {viewMode === 'chip3d' && <Chip3DScene inputs={inputs} evalState={evalState} />}
              {viewMode === 'schematic2d' && <Schematic2D inputs={inputs} evalState={evalState} />}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Spec Tables & Q8.8 Inspector */}
      <SpecTables
        inputs={inputs}
        evalState={evalState}
        onSelectEnvPreset={handleEnvPreset}
        onSelectFaultPreset={handleFaultPreset}
      />
    </div>
  );
};

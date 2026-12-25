import React from 'react';
import {
  Activity,
  Cpu,
  Play,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Square,
  Thermometer,
  Waves,
} from 'lucide-react';
import type { FanFaultCode, ManualOverride, SimEvaluation, SimInputs } from '../engine/samicEngine';

interface ControlPanelProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  autoDemo: boolean;
  onToggleAutoDemo: () => void;
  onChange: (patch: Partial<SimInputs>) => void;
  onReset: () => void;
  onSelectEnvPreset: (code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6') => void;
  onSelectFaultPreset: (code: 'NONE' | FanFaultCode | 'E1') => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  inputs,
  evalState,
  autoDemo,
  onToggleAutoDemo,
  onChange,
  onReset,
  onSelectEnvPreset,
  onSelectFaultPreset,
}) => {
  return (
    <aside className="panel-card">
      <div className="panel-header">
        <h3 className="panel-title">
          <Sliders size={15} color="var(--signal-aqua)" />
          Điều khiển &amp; Tiêm lỗi
        </h3>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`icon-btn ${autoDemo ? 'active' : ''}`}
            onClick={onToggleAutoDemo}
            title="Chạy tự động các kịch bản"
          >
            {autoDemo ? <Square size={12} /> : <Play size={12} />}
            {autoDemo ? 'Dừng' : 'Auto'}
          </button>
          <button type="button" className="icon-btn" onClick={onReset} title="Đặt lại S0">
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      <div className="panel-body">
        {/* Compact Live Decision Banner */}
        <div className={`decision-banner level-${evalState.alertLevel}`} style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span
              className={`code-chip ${
                evalState.alertLevel === 2 ? 'crit' : evalState.alertLevel === 1 ? 'warn' : 'ok'
              }`}
            >
              {evalState.primaryBadge}
            </span>
            <div className="beacon-trio" title="Đèn báo Xanh / Vàng / Đỏ">
              <span className={`beacon-dot ${evalState.ledColor === 'green' ? 'g-on' : ''}`} />
              <span className={`beacon-dot ${evalState.ledColor === 'yellow' ? 'y-on' : ''}`} />
              <span className={`beacon-dot ${evalState.ledColor === 'red' ? 'r-on' : ''}`} />
            </div>
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-primary)' }}>{evalState.statusTitle}</div>
          <div
            style={{
              fontSize: 12,
              color:
                evalState.alertLevel === 2
                  ? 'var(--signal-crimson)'
                  : evalState.alertLevel === 1
                  ? 'var(--signal-gold)'
                  : 'var(--signal-aqua)',
              fontWeight: 600,
            }}
          >
            {evalState.icActionText}
          </div>
        </div>

        {/* Temperature & pH Sliders */}
        <div className="ctrl-group">
          <div className="ctrl-label-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Thermometer size={14} color="var(--signal-aqua)" />
              Nhiệt độ
            </span>
            <span
              className="ctrl-value"
              style={{
                color:
                  inputs.temperature > 33 || inputs.temperature < 24
                    ? 'var(--signal-crimson)'
                    : inputs.temperature > 31 || inputs.temperature < 27
                    ? 'var(--signal-gold)'
                    : 'var(--signal-aqua)',
              }}
            >
              {inputs.temperature.toFixed(1)} °C
            </span>
          </div>
          <input
            type="range"
            className="range-slider slider-temp"
            min={20}
            max={38}
            step={0.1}
            value={inputs.temperature}
            onChange={(e) => onChange({ temperature: parseFloat(e.target.value) })}
          />
          <div className="threshold-ticks">
            <span>20°</span>
            <span>24°</span>
            <span style={{ color: 'var(--signal-emerald)' }}>27–31°</span>
            <span>33°</span>
            <span>38°</span>
          </div>

          <div className="ctrl-label-row" style={{ marginTop: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Waves size={14} color="var(--signal-sky)" />
              Độ pH
            </span>
            <span
              className="ctrl-value"
              style={{
                color:
                  inputs.ph < 7.0 || inputs.ph > 9.0
                    ? 'var(--signal-crimson)'
                    : inputs.ph < 7.5 || inputs.ph > 8.5
                    ? 'var(--signal-gold)'
                    : 'var(--signal-sky)',
              }}
            >
              {inputs.ph.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            className="range-slider slider-ph"
            min={6.0}
            max={10.0}
            step={0.05}
            value={inputs.ph}
            onChange={(e) => onChange({ ph: parseFloat(e.target.value) })}
          />
          <div className="threshold-ticks">
            <span>6.0</span>
            <span>7.0</span>
            <span style={{ color: 'var(--signal-emerald)' }}>7.5–8.5</span>
            <span>9.0</span>
            <span>10.0</span>
          </div>
        </div>

        {/* Environmental State Presets S0 - S6 */}
        <div className="ctrl-group">
          <div className="ctrl-label-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <Activity size={13} color="var(--signal-aqua)" />
              Môi trường (S0–S6)
            </span>
          </div>
          <div className="preset-grid">
            {(
              [
                { code: 'S0', label: 'S0 OK', cls: '' },
                { code: 'S1', label: 'S1 Nóng', cls: 'warn' },
                { code: 'S2', label: 'S2 Lạnh', cls: 'warn' },
                { code: 'S3', label: 'S3 pH', cls: 'warn' },
                { code: 'S4', label: 'S4 >33°', cls: 'fault' },
                { code: 'S5', label: 'S5 <24°', cls: 'fault' },
                { code: 'S6', label: 'S6 pH!', cls: 'fault' },
              ] as const
            ).map((p) => (
              <button
                key={p.code}
                type="button"
                className={`preset-btn ${p.cls} ${
                  evalState.activeFaultCode === 'NONE' && evalState.envCode === p.code ? 'active' : ''
                }`}
                onClick={() => onSelectEnvPreset(p.code)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fault Injection F1 - F5 & E1 */}
        <div className="ctrl-group">
          <div className="ctrl-label-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <ShieldAlert size={13} color="var(--signal-crimson)" />
              Sự cố (F1–F5 · E1)
            </span>
          </div>
          <div className="preset-grid">
            {(
              [
                { code: 'NONE', label: 'Tắt lỗi', cls: '' },
                { code: 'F1', label: 'F1 Áp=0', cls: 'fault' },
                { code: 'F2', label: 'F2 I=0', cls: 'fault' },
                { code: 'F3', label: 'F3 Non', cls: 'warn' },
                { code: 'F4', label: 'F4 Quá', cls: 'fault' },
                { code: 'F5', label: 'F5 Dính', cls: 'fault' },
                { code: 'E1', label: 'E1 I2C', cls: 'fault' },
              ] as const
            ).map((f) => {
              const isActive =
                f.code === 'NONE'
                  ? inputs.fan1Fault === 'NONE' && !inputs.sensorFaultE1
                  : f.code === 'E1'
                  ? inputs.sensorFaultE1
                  : inputs.fan1Fault === f.code && !inputs.sensorFaultE1;
              return (
                <button
                  key={f.code}
                  type="button"
                  className={`preset-btn ${f.cls} ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectFaultPreset(f.code)}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Switches */}
        <div className="ctrl-group">
          <div className="toggle-row">
            <span>Lịch Quạt 1</span>
            <button
              type="button"
              aria-label="Lịch Quạt 1"
              className={`toggle-switch ${inputs.scheduleOn ? 'on' : ''}`}
              onClick={() => onChange({ scheduleOn: !inputs.scheduleOn })}
            />
          </div>

          <div className="toggle-row">
            <span>Chổi gạt đầu dò</span>
            <button
              type="button"
              aria-label="Chổi gạt đầu dò"
              className={`toggle-switch ${inputs.wiperActive ? 'on' : ''}`}
              onClick={() => onChange({ wiperActive: !inputs.wiperActive })}
            />
          </div>

          <div className="preset-grid preset-grid-3" style={{ marginTop: 8 }}>
            {(
              [
                { val: 'AUTO', label: 'Auto 00' },
                { val: 'FORCE_ON', label: 'Bật 01' },
                { val: 'FORCE_OFF', label: 'Tắt 10' },
              ] as { val: ManualOverride; label: string }[]
            ).map((m) => (
              <button
                key={m.val}
                type="button"
                className={`preset-btn ${m.val === 'FORCE_OFF' ? 'fault' : ''} ${
                  inputs.manualOverride === m.val ? 'active' : ''
                }`}
                onClick={() => onChange({ manualOverride: m.val })}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* v3 Expansion Toggle */}
        <div className="ctrl-group">
          <div className="toggle-row" style={{ marginBottom: inputs.expansionMode ? 8 : 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cpu size={13} color="var(--signal-gold)" />
              Mở rộng DO &amp; EC
            </span>
            <button
              type="button"
              aria-label="Mở rộng DO và EC"
              className={`toggle-switch ${inputs.expansionMode ? 'on' : ''}`}
              onClick={() => onChange({ expansionMode: !inputs.expansionMode })}
            />
          </div>

          {inputs.expansionMode && (
            <div style={{ paddingTop: 4 }}>
              <div className="ctrl-label-row">
                <span>DO</span>
                <span className="ctrl-value" style={{ color: inputs.doValue < 3.5 ? 'var(--signal-crimson)' : inputs.doValue < 5 ? 'var(--signal-gold)' : 'var(--signal-emerald)' }}>
                  {inputs.doValue.toFixed(1)} mg/L
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={1.5}
                max={9.0}
                step={0.1}
                value={inputs.doValue}
                onChange={(e) => onChange({ doValue: parseFloat(e.target.value) })}
              />

              <div className="ctrl-label-row" style={{ marginTop: 8 }}>
                <span>Độ mặn (LUT)</span>
                <span className="ctrl-value" style={{ color: 'var(--signal-aqua)' }}>
                  {inputs.salinity.toFixed(1)}‰ · k={evalState.ecCompK.toFixed(3)}
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={40}
                step={0.5}
                value={inputs.salinity}
                onChange={(e) => onChange({ salinity: parseFloat(e.target.value) })}
              />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

import React from 'react';
import {
  Activity,
  AlertTriangle,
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
          <Sliders size={16} color="var(--signal-aqua)" />
          Bảng Điều Khiển &amp; Tiêm Lỗi
        </h3>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`icon-btn ${autoDemo ? 'active' : ''}`}
            onClick={onToggleAutoDemo}
            title="Chạy tự động chuỗi kịch bản thực địa"
          >
            {autoDemo ? <Square size={13} /> : <Play size={13} />}
            {autoDemo ? 'Dừng' : 'Auto'}
          </button>
          <button type="button" className="icon-btn" onClick={onReset} title="Đặt lại trạng thái lý tưởng S0">
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <div className="panel-body">
        {/* Live Decision Banner */}
        <div className={`decision-banner level-${evalState.alertLevel}`} style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span
              className={`code-chip ${
                evalState.alertLevel === 2 ? 'crit' : evalState.alertLevel === 1 ? 'warn' : 'ok'
              }`}
            >
              {evalState.primaryBadge}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-secondary)' }}>
              {evalState.alertLevel === 2
                ? 'ĐÈN ĐỎ + CÒI (MỨC 2)'
                : evalState.alertLevel === 1
                ? 'ĐÈN VÀNG (MỨC 1)'
                : 'ĐÈN XANH (BÌNH THƯỜNG)'}
            </span>
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink-primary)' }}>{evalState.statusTitle}</div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{evalState.diagnosisText}</div>
          <div
            style={{
              fontSize: 12.5,
              color:
                evalState.alertLevel === 2
                  ? 'var(--signal-crimson)'
                  : evalState.alertLevel === 1
                  ? 'var(--signal-gold)'
                  : 'var(--signal-aqua)',
              fontWeight: 600,
              paddingTop: 4,
              borderTop: '1px solid rgba(132,206,224,0.14)',
            }}
          >
            Đáp ứng IC: {evalState.icActionText}
          </div>
        </div>

        {/* Temperature & pH Sliders */}
        <div className="ctrl-group">
          <div className="ctrl-label-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Thermometer size={14} color="var(--signal-aqua)" />
              Nhiệt độ nước (I2C)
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
            className="range-slider"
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

          <div className="ctrl-label-row" style={{ marginTop: 14 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Waves size={14} color="var(--signal-sky)" />
              Độ pH nước (I2C)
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
            className="range-slider"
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
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Activity size={14} color="var(--signal-aqua)" />
              Kịch bản Môi trường (Bảng 3)
            </span>
          </div>
          <div className="preset-grid">
            {(
              [
                { code: 'S0', label: 'S0 OK', cls: '' },
                { code: 'S1', label: 'S1 Nóng 1', cls: 'warn' },
                { code: 'S2', label: 'S2 Lạnh 1', cls: 'warn' },
                { code: 'S3', label: 'S3 pH 1', cls: 'warn' },
                { code: 'S4', label: 'S4 Nóng 2', cls: 'fault' },
                { code: 'S5', label: 'S5 Lạnh 2', cls: 'fault' },
                { code: 'S6', label: 'S6 pH 2', cls: 'fault' },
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

        {/* Device & Sensor Fault Injection F1 - F5 & E1 */}
        <div className="ctrl-group">
          <div className="ctrl-label-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldAlert size={14} color="var(--signal-crimson)" />
              Tiêm Sự cố Quạt &amp; Cảm biến (Bảng 5)
            </span>
          </div>
          <div className="preset-grid">
            {(
              [
                { code: 'NONE', label: 'Không lỗi', cls: '' },
                { code: 'F1', label: 'F1 Mất áp', cls: 'fault' },
                { code: 'F2', label: 'F2 Đứt dây', cls: 'fault' },
                { code: 'F3', label: 'F3 Non tải', cls: 'warn' },
                { code: 'F4', label: 'F4 Quá tải', cls: 'fault' },
                { code: 'F5', label: 'F5 Dính RL', cls: 'fault' },
                { code: 'E1', label: 'E1 NACK', cls: 'fault' },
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

        {/* Hardware & Field Toggles */}
        <div className="ctrl-group">
          <div className="toggle-row">
            <span>Lịch chạy Quạt 1 (Theo lịch)</span>
            <button
              type="button"
              aria-label="Bật tắt lịch chạy Quạt 1"
              className={`toggle-switch ${inputs.scheduleOn ? 'on' : ''}`}
              onClick={() => onChange({ scheduleOn: !inputs.scheduleOn })}
            />
          </div>

          <div className="toggle-row">
            <span>Chổi gạt rửa đầu dò (30s)</span>
            <button
              type="button"
              aria-label="Bật tắt chổi gạt rửa đầu dò"
              className={`toggle-switch ${inputs.wiperActive ? 'on' : ''}`}
              onClick={() => onChange({ wiperActive: !inputs.wiperActive })}
            />
          </div>

          <div className="ctrl-label-row" style={{ marginTop: 10 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <AlertTriangle size={13} color="var(--signal-gold)" />
              Công tắc tay tủ điện (Mã Gray)
            </span>
          </div>
          <div className="preset-grid preset-grid-3">
            {(
              [
                { val: 'AUTO', label: 'Tự động (00)' },
                { val: 'FORCE_ON', label: 'Ép bật (01)' },
                { val: 'FORCE_OFF', label: 'Ép tắt (10)' },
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

        {/* Optional v3 Expansion Mode (DO & Salinity EC from Table 2 / Mentor v1) */}
        <div className="ctrl-group">
          <div className="toggle-row" style={{ marginBottom: inputs.expansionMode ? 10 : 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cpu size={14} color="var(--signal-gold)" />
              Mở rộng v3: DO &amp; Độ mặn EC
            </span>
            <button
              type="button"
              aria-label="Bật chế độ mở rộng DO và độ mặn"
              className={`toggle-switch ${inputs.expansionMode ? 'on' : ''}`}
              onClick={() => onChange({ expansionMode: !inputs.expansionMode })}
            />
          </div>

          {inputs.expansionMode && (
            <div style={{ paddingTop: 4 }}>
              <div className="ctrl-label-row">
                <span>Oxy hòa tan DO (Tham khảo)</span>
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

              <div className="ctrl-label-row" style={{ marginTop: 10 }}>
                <span>Độ mặn EC (Bù nhiệt LUT)</span>
                <span className="ctrl-value" style={{ color: 'var(--signal-aqua)' }}>
                  {inputs.salinity.toFixed(1)} ‰ (k={evalState.ecCompK.toFixed(3)})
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

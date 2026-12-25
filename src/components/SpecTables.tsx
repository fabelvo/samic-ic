import React, { useState } from 'react';
import { ADC_NOMINAL_MAX, ADC_NOMINAL_MIN, type FanFaultCode, type SimEvaluation, type SimInputs } from '../engine/samicEngine';

interface SpecTablesProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  onSelectEnvPreset: (code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6') => void;
  onSelectFaultPreset: (code: 'NONE' | FanFaultCode | 'E1') => void;
}

type TableTab = 'states' | 'faults' | 'q88';

const ENV_ROWS: {
  code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';
  cond: string;
  q1: string;
  q2: string;
  alert: string;
  level: 0 | 1 | 2;
}[] = [
  { code: 'S0', cond: '27,0 ≤ T ≤ 31,0 °C · 7,5 ≤ pH ≤ 8,5', q1: 'Theo lịch', q2: 'Tắt', alert: 'Đèn xanh', level: 0 },
  { code: 'S1', cond: '31,0 < T ≤ 33,0 °C', q1: 'Bật', q2: 'Tắt', alert: 'Mức 1 (Vàng)', level: 1 },
  { code: 'S2', cond: '24,0 ≤ T < 27,0 °C', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 1 (Vàng)', level: 1 },
  { code: 'S3', cond: '7,0–7,5 hoặc 8,5–9,0 pH', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 1 (Vàng)', level: 1 },
  { code: 'S4', cond: 'T > 33,0 °C', q1: 'Bật', q2: 'Bật', alert: 'Mức 2 (Đỏ + Còi)', level: 2 },
  { code: 'S5', cond: 'T < 24,0 °C', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 2 (Đỏ + Còi)', level: 2 },
  { code: 'S6', cond: 'pH < 7,0 hoặc pH > 9,0', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 2 (Đỏ + Còi)', level: 2 },
];

const FAULT_ROWS: {
  code: FanFaultCode | 'E1';
  sign: string;
  cause: string;
  action: string;
  alert: string;
  level: 1 | 2;
}[] = [
  { code: 'F1', sign: 'Lệnh bật, V = 0', cause: 'Mất nguồn, hỏng rơ-le', action: 'Chuyển Quạt 2 dự phòng', alert: 'Khẩn cấp', level: 2 },
  { code: 'F2', sign: 'V = 1, dòng ≈ 0', cause: 'Đứt dây, cháy cuộn dây', action: 'Chuyển Quạt 2 dự phòng', alert: 'Khẩn cấp', level: 2 },
  { code: 'F3', sign: 'ADC < 1400', cause: 'Non tải, gãy cánh', action: 'Duy trì + bật Quạt 2', alert: 'Mức 1', level: 1 },
  { code: 'F4', sign: 'ADC > 3100', cause: 'Kẹt trục, quá tải', action: 'Ngắt Quạt 1, chuyển Quạt 2', alert: 'Khẩn cấp', level: 2 },
  { code: 'F5', sign: 'Lệnh tắt, V=1 / I>0', cause: 'Dính tiếp điểm rơ-le', action: 'Báo kiểm tra tủ điện', alert: 'Khẩn cấp', level: 2 },
  { code: 'E1', sign: 'I2C NACK / Timeout', cause: 'Đứt dây, hỏng cảm biến', action: 'Ép bật Quạt 1 an toàn', alert: 'Khẩn cấp', level: 2 },
];

export const SpecTables: React.FC<SpecTablesProps> = ({ inputs, evalState, onSelectEnvPreset, onSelectFaultPreset }) => {
  const [tab, setTab] = useState<TableTab>('states');
  const adcPct = Math.min(100, Math.max(0, (evalState.adc12Current / 4095) * 100));
  const minPct = (ADC_NOMINAL_MIN / 4095) * 100;
  const maxPct = (ADC_NOMINAL_MAX / 4095) * 100;

  return (
    <section id="tables" className="section-block" style={{ padding: '28px 0 36px' }}>
      <div className="container">
        <div className="section-header" style={{ marginBottom: 16 }}>
          <div>
            <h2 className="section-title" style={{ fontSize: '1.35rem', marginBottom: 2 }}>
              Bảng Đặc tả &amp; Thanh ghi Thời gian thực
            </h2>
          </div>

          <div className="mode-tabs" role="tablist">
            <button type="button" className={`mode-tab ${tab === 'states' ? 'active' : ''}`} onClick={() => setTab('states')}>
              Trạng thái S0–S6
            </button>
            <button type="button" className={`mode-tab ${tab === 'faults' ? 'active' : ''}`} onClick={() => setTab('faults')}>
              Sự cố F1–F5 · E1
            </button>
            <button type="button" className={`mode-tab ${tab === 'q88' ? 'active' : ''}`} onClick={() => setTab('q88')}>
              Thanh ghi Q8.8 &amp; ADC
            </button>
          </div>
        </div>

        {tab === 'states' && (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Điều kiện (Nhấp để mô phỏng)</th>
                  <th>Quạt 1</th>
                  <th>Quạt 2</th>
                  <th>Cảnh báo</th>
                </tr>
              </thead>
              <tbody>
                {ENV_ROWS.map((row) => {
                  const isActive = evalState.activeFaultCode === 'NONE' && evalState.activeEnvCodes.includes(row.code);
                  return (
                    <tr
                      key={row.code}
                      className={`clickable ${isActive ? `active-row-${row.level}` : ''}`}
                      onClick={() => onSelectEnvPreset(row.code)}
                    >
                      <td>
                        <span className={`code-chip ${row.level === 2 ? 'crit' : row.level === 1 ? 'warn' : 'ok'}`}>
                          {row.code}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{row.cond}</td>
                      <td>{row.q1}</td>
                      <td>{row.q2}</td>
                      <td>{row.alert}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'faults' && (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Dấu hiệu (Nhấp để tiêm lỗi)</th>
                  <th>Nguyên nhân</th>
                  <th>Đáp ứng SAMIC</th>
                  <th>Mức</th>
                </tr>
              </thead>
              <tbody>
                {FAULT_ROWS.map((row) => {
                  const isActive = evalState.activeFaultCode === row.code;
                  return (
                    <tr
                      key={row.code}
                      className={`clickable ${isActive ? `active-row-${row.level}` : ''}`}
                      onClick={() => onSelectFaultPreset(row.code)}
                    >
                      <td>
                        <span className={`code-chip ${row.level === 2 ? 'crit' : 'warn'}`}>{row.code}</span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{row.sign}</td>
                      <td style={{ color: 'var(--ink-secondary)' }}>{row.cause}</td>
                      <td>{row.action}</td>
                      <td>{row.alert}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'q88' && (
          <div className="grid-2">
            <div className="panel-card">
              <div className="panel-body">
                {[
                  { lbl: 'Nhiệt độ', val: `${inputs.temperature.toFixed(1)}°C`, q: evalState.tempQ88 },
                  { lbl: 'Độ pH', val: `pH ${inputs.ph.toFixed(2)}`, q: evalState.phQ88 },
                ].map((item) => (
                  <div key={item.lbl} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <strong>{item.lbl}</strong>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--signal-aqua)' }}>
                        {item.val} → {item.q.hex}
                      </span>
                    </div>
                    <div className="bit-row">
                      {item.q.bits.split('').map((b, i) => (
                        <div key={i} className={`bit-cell ${i === 0 ? 'sign' : i <= 7 ? 'int-bit' : 'frac-bit'}`}>
                          {b}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-card">
              <div className="panel-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
                  <strong>ADC 12-bit Dòng Quạt 1</strong>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--signal-gold)' }}>
                    {evalState.adc12Current}/4095 ({evalState.fan1CurrentAmp.toFixed(2)} A) · V={evalState.voltageLogic}
                  </span>
                </div>
                <div
                  style={{
                    position: 'relative',
                    height: 24,
                    borderRadius: 6,
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-medium)',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ position: 'absolute', left: 0, width: '5%', top: 0, bottom: 0, background: 'rgba(244,88,95,0.35)' }} />
                  <div style={{ position: 'absolute', left: '5%', width: `${minPct - 5}%`, top: 0, bottom: 0, background: 'rgba(235,183,90,0.22)' }} />
                  <div style={{ position: 'absolute', left: `${minPct}%`, width: `${maxPct - minPct}%`, top: 0, bottom: 0, background: 'rgba(40,209,134,0.24)' }} />
                  <div style={{ position: 'absolute', left: `${maxPct}%`, right: 0, top: 0, bottom: 0, background: 'rgba(244,88,95,0.32)' }} />
                  <div
                    style={{
                      position: 'absolute',
                      left: `calc(${adcPct}% - 2px)`,
                      top: 0,
                      bottom: 0,
                      width: 4,
                      background: '#ebf5f8',
                      transition: 'left 0.12s ease',
                    }}
                  />
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10.5,
                    color: 'var(--ink-muted)',
                    marginTop: 5,
                  }}
                >
                  <span>F2 (0)</span>
                  <span>F3 (&lt;1400)</span>
                  <span style={{ color: 'var(--signal-emerald)' }}>Định mức (1400–3100)</span>
                  <span>F4 (&gt;3100)</span>
                </div>

                <div style={{ display: 'flex', gap: 16, marginTop: 14, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  <span>Tôm thẻ chân trắng: <strong>150–300 con/m²</strong></span>
                  <span>Quạt: <strong>1–2 HP (400–500 kg/HP)</strong></span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

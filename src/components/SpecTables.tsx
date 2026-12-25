import React from 'react';
import type { FanFaultCode, SimEvaluation } from '../engine/samicEngine';

interface SpecTablesProps {
  evalState: SimEvaluation;
  onSelectEnvPreset: (code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6') => void;
  onSelectFaultPreset: (code: 'NONE' | FanFaultCode | 'E1') => void;
}

const ENV_ROWS: {
  code: 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';
  cond: string;
  q1: string;
  q2: string;
  alert: string;
  level: 0 | 1 | 2;
}[] = [
  { code: 'S0', cond: '27,0 ≤ T ≤ 31,0 °C và 7,5 ≤ pH ≤ 8,5', q1: 'Theo lịch', q2: 'Tắt', alert: 'Không (Đèn xanh)', level: 0 },
  { code: 'S1', cond: '31,0 < T ≤ 33,0 °C', q1: 'Bật', q2: 'Tắt', alert: 'Mức 1 (Đèn vàng)', level: 1 },
  { code: 'S2', cond: '24,0 ≤ T < 27,0 °C', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 1 (Đèn vàng)', level: 1 },
  { code: 'S3', cond: '7,0 ≤ pH < 7,5 hoặc 8,5 < pH ≤ 9,0', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 1 (Đèn vàng)', level: 1 },
  { code: 'S4', cond: 'T > 33,0 °C', q1: 'Bật', q2: 'Bật', alert: 'Mức 2 (Đèn đỏ + Còi)', level: 2 },
  { code: 'S5', cond: 'T < 24,0 °C', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 2 (Đèn đỏ + Còi)', level: 2 },
  { code: 'S6', cond: 'pH < 7,0 hoặc pH > 9,0', q1: 'Theo lịch', q2: 'Tắt', alert: 'Mức 2 (Đèn đỏ + Còi)', level: 2 },
];

const FAULT_ROWS: {
  code: FanFaultCode | 'E1';
  sign: string;
  cause: string;
  action: string;
  alert: string;
  level: 1 | 2;
}[] = [
  {
    code: 'F1',
    sign: 'Lệnh bật, không có điện áp (V = 0)',
    cause: 'Mất nguồn, hỏng rơ-le',
    action: 'Chuyển sang nhóm quạt dự phòng (Quạt 2)',
    alert: 'Khẩn cấp',
    level: 2,
  },
  {
    code: 'F2',
    sign: 'Có điện áp (V = 1), dòng ≈ 0',
    cause: 'Đứt dây, cháy cuộn dây',
    action: 'Chuyển sang nhóm quạt dự phòng (Quạt 2)',
    alert: 'Khẩn cấp',
    level: 2,
  },
  {
    code: 'F3',
    sign: 'Dòng thấp hơn định mức (ADC < 1400)',
    cause: 'Non tải, gãy cánh, tuột khớp',
    action: 'Duy trì Quạt 1, bật thêm nhóm dự phòng',
    alert: 'Mức 1',
    level: 1,
  },
  {
    code: 'F4',
    sign: 'Dòng cao hơn định mức (ADC > 3100)',
    cause: 'Kẹt trục, quá tải',
    action: 'Ngắt nhóm lỗi (Quạt 1), chuyển dự phòng',
    alert: 'Khẩn cấp',
    level: 2,
  },
  {
    code: 'F5',
    sign: 'Lệnh tắt, vẫn có điện áp hoặc dòng',
    cause: 'Dính tiếp điểm rơ-le',
    action: 'Yêu cầu kiểm tra tủ điện ngay',
    alert: 'Khẩn cấp',
    level: 2,
  },
  {
    code: 'E1',
    sign: 'Cảm biến trả NACK hoặc quá thời gian',
    cause: 'Đứt dây, hỏng cảm biến I2C',
    action: 'Bật nhóm quạt chính (Quạt 1) để an toàn',
    alert: 'Khẩn cấp',
    level: 2,
  },
];

export const SpecTables: React.FC<SpecTablesProps> = ({ evalState, onSelectEnvPreset, onSelectFaultPreset }) => {
  return (
    <section id="tables" className="section-block">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 className="section-title">Bảng Trạng thái Điều khiển &amp; Giám sát An toàn (Tương tác trực tiếp)</h2>
            <p className="section-lead">
              Đồng bộ 100% với Bảng 1–5 trong tài liệu Final/SAMIC.docx. Nhấp vào bất kỳ dòng nào bên dưới để nạp trực tiếp kịch bản đó vào mô phỏng 3D và 2D.
            </p>
          </div>
          <span className="code-chip ok">Tôm thẻ chân trắng · 150–300 con/m²</span>
        </div>

        {/* Table 3 & Table 5 side by side on wide screens */}
        <div className="grid-2" style={{ marginBottom: 22 }}>
          {/* Table 3 */}
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
              Bảng 3. Trạng thái hoạt động của IC theo điều kiện môi trường
            </h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Điều kiện (T: °C, pH)</th>
                    <th>Quạt 1</th>
                    <th>Quạt 2</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {ENV_ROWS.map((row) => {
                    const isActive =
                      evalState.activeFaultCode === 'NONE' && evalState.activeEnvCodes.includes(row.code);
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
          </div>

          {/* Table 5 */}
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
              Bảng 5. Trạng thái giám sát và xử lý sự cố thiết bị (Vòng kín)
            </h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Dấu hiệu nhận biết</th>
                    <th>Sự cố</th>
                    <th>Đáp ứng của IC</th>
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
                        <td>{row.sign}</td>
                        <td style={{ color: 'var(--ink-secondary)' }}>{row.cause}</td>
                        <td>{row.action}</td>
                        <td>{row.alert}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Table 1 & Table 2: Shrimp thresholds & Reference DO/Salinity */}
        <div className="grid-2">
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
              Bảng 1 &amp; 2. Ngưỡng môi trường Tôm thẻ chân trắng (Lý tưởng · Mức 1 · Mức 2)
            </h3>
            <div className="data-table-wrap">
              <table className="data-table" style={{ fontSize: 12.2 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '9px 9px' }}>Vùng</th>
                    <th style={{ padding: '9px 9px' }}>pH (I2C)</th>
                    <th style={{ padding: '9px 9px' }}>Nhiệt °C (I2C)</th>
                    <th style={{ padding: '9px 9px' }}>DO (Ref)</th>
                    <th style={{ padding: '9px 9px' }}>Độ mặn (Ref)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ padding: '9px 9px' }}>
                      <span className="code-chip ok">Lý tưởng</span>
                    </td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>7,5–8,5</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>27,0–31,0</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>≥ 5,0</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>15–25‰</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '9px 9px' }}>
                      <span className="code-chip warn">Mức 1</span>
                    </td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>7–7,5 / 8,5–9</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>24–27 / 31–33</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>3,5–5,0</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>5–15 / 25–35‰</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '9px 9px' }}>
                      <span className="code-chip crit">Mức 2</span>
                    </td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>&lt;7,0 / &gt;9,0</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)' }}>&lt;24 / &gt;33</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>&lt; 3,5</td>
                    <td style={{ padding: '9px 9px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>&lt;5 / &gt;35‰</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 4 + Paddlewheel Engineering Note */}
          <div className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">Bảng 4. Phân cấp Đèn/Còi &amp; Cấu hình Quạt cánh guồng</h3>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-3">
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--signal-emerald-dim)',
                    border: '1px solid var(--signal-emerald-border)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--signal-emerald)', fontSize: 13 }}>Đèn xanh</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Trạng thái bình thường (S0)</div>
                </div>
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--signal-gold-dim)',
                    border: '1px solid var(--signal-gold-border)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--signal-gold)', fontSize: 13 }}>Đèn vàng</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Cảnh báo Mức 1 (S1–S3, F3)</div>
                </div>
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--signal-crimson-dim)',
                    border: '1px solid var(--signal-crimson-border)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--signal-crimson)', fontSize: 13 }}>Đèn đỏ + Còi</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Khẩn cấp Mức 2 (S4–S6, F1/2/4/5, E1)</div>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
                Quạt cánh guồng (paddlewheel aerator) loại <strong>1–2 HP</strong> phổ biến trong ao nuôi tôm; mỗi mã lực bổ sung cho phép nuôi thêm khoảng <strong>400–500 kg tôm</strong> (Boyd et al., 2020). SAMIC tách thành 2 nhóm: <strong>Quạt 1 (chính)</strong> chạy theo lịch và tự động kích hoạt khi T &gt; 31°C, <strong>Quạt 2 (tăng cường/dự phòng)</strong> bật khi T &gt; 33°C hoặc khi Quạt 1 gặp sự cố F1–F4.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

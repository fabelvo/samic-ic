import React from 'react';
import { Cpu, GitBranch, Layers, Scale } from 'lucide-react';
import { ADC_NOMINAL_MAX, ADC_NOMINAL_MIN, type SimEvaluation, type SimInputs } from '../engine/samicEngine';

interface ArchitectureDeepDiveProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
}

export const ArchitectureDeepDive: React.FC<ArchitectureDeepDiveProps> = ({ inputs, evalState }) => {
  const renderBitRow = (label: string, valStr: string, hex: string, bits: string) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
        <strong>{label}</strong>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--signal-aqua)' }}>
          {valStr} → {hex} (Signed Q8.8)
        </span>
      </div>
      <div className="bit-row">
        {bits.split('').map((b, idx) => {
          const cls = idx === 0 ? 'sign' : idx <= 7 ? 'int-bit' : 'frac-bit';
          return (
            <div key={idx} className={`bit-cell ${cls}`} title={`Bit ${15 - idx}`}>
              {b}
            </div>
          );
        })}
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          color: 'var(--ink-muted)',
          marginTop: 3,
        }}
      >
        <span style={{ color: 'var(--signal-crimson)' }}>[15] Dấu</span>
        <span style={{ color: 'var(--signal-aqua)' }}>[14:8] Phần nguyên (7b)</span>
        <span style={{ color: 'var(--signal-gold)' }}>[7:0] Phần thập phân (1/256)</span>
      </div>
    </div>
  );

  const adcPct = Math.min(100, Math.max(0, (evalState.adc12Current / 4095) * 100));
  const minPct = (ADC_NOMINAL_MIN / 4095) * 100;
  const maxPct = (ADC_NOMINAL_MAX / 4095) * 100;

  return (
    <section id="architecture" className="section-block">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 className="section-title">Kiến trúc Vi mạch Số, Định dạng Q8.8 &amp; Tiến hóa Thiết kế</h2>
            <p className="section-lead">
              Kết hợp hồ sơ thiết kế chi tiết RTL (Mentor/IC_Detail.pdf) với phiên bản tinh gọn nộp Mentor (Final/SAMIC.docx): ranh giới phần cứng số sạch, kiểm tra vòng kín và đối sánh thực tế với E-Sensor AQUA.
            </p>
          </div>
        </div>

        {/* Row 1: Live Bit Inspector + ADC 12-bit Gauge */}
        <div className="grid-2" style={{ marginBottom: 22 }}>
          <div className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <Cpu size={16} color="var(--signal-aqua)" />
                Bộ Giải mã Thanh ghi Signed Q8.8 (Thời gian thực)
              </h3>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-muted)' }}>
                [-128, +127.996] · LSB = 0.0039
              </span>
            </div>
            <div className="panel-body">
              {renderBitRow('Thanh ghi Nhiệt độ', `${inputs.temperature.toFixed(1)} °C`, evalState.tempQ88.hex, evalState.tempQ88.bits)}
              {renderBitRow('Thanh ghi Độ pH', `pH ${inputs.ph.toFixed(2)}`, evalState.phQ88.hex, evalState.phQ88.bits)}
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                Thay vì dùng ALU dấu phẩy động IEEE-754 tốn hàng nghìn cổng logic, SAMIC biểu diễn số thực bằng số nguyên bù hai 16-bit <code>Signed Q8.8</code> giúp phép so sánh ngưỡng và lọc trung bình trượt MA-8 (dịch phải <code>&gt;&gt; 3</code>) tối ưu diện tích PPA trên Synopsys Design Compiler.
              </p>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <Layers size={16} color="var(--signal-gold)" />
                Bộ Đo Dòng ADC 12-bit Nội &amp; Mức Logic Điện Thế
              </h3>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--signal-gold)' }}>
                0x{evalState.adc12Current.toString(16).toUpperCase().padStart(3, '0')} ({evalState.adc12Current}/4095)
              </span>
            </div>
            <div className="panel-body">
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span>Phân vùng dòng Quạt 1 (Cảm biến dòng Analog → ADC 12-bit)</span>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{evalState.fan1CurrentAmp.toFixed(2)} A</strong>
                </div>
                <div
                  style={{
                    position: 'relative',
                    height: 28,
                    borderRadius: 6,
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-medium)',
                    overflow: 'hidden',
                  }}
                >
                  {/* F2 Open zone */}
                  <div style={{ position: 'absolute', left: 0, width: '5%', top: 0, bottom: 0, background: 'rgba(244,88,95,0.35)' }} />
                  {/* F3 Underload zone */}
                  <div style={{ position: 'absolute', left: '5%', width: `${minPct - 5}%`, top: 0, bottom: 0, background: 'rgba(235,183,90,0.22)' }} />
                  {/* Nominal safe zone */}
                  <div style={{ position: 'absolute', left: `${minPct}%`, width: `${maxPct - minPct}%`, top: 0, bottom: 0, background: 'rgba(40,209,134,0.24)' }} />
                  {/* F4 Overload zone */}
                  <div style={{ position: 'absolute', left: `${maxPct}%`, right: 0, top: 0, bottom: 0, background: 'rgba(244,88,95,0.32)' }} />
                  {/* Live needle */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `calc(${adcPct}% - 2px)`,
                      top: 0,
                      bottom: 0,
                      width: 4,
                      background: '#ebf5f8',
                      boxShadow: '0 0 10px #ebf5f8',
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
                  <span style={{ color: 'var(--signal-crimson)' }}>0 (F2 Đứt)</span>
                  <span style={{ color: 'var(--signal-gold)' }}>F3 Non tải (&lt;1400)</span>
                  <span style={{ color: 'var(--signal-emerald)' }}>Định mức (1400–3100)</span>
                  <span style={{ color: 'var(--signal-crimson)' }}>F4 Quá tải (&gt;3100)</span>
                </div>
              </div>

              <div className="grid-2" style={{ gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Phát hiện mức logic điện thế</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700, color: evalState.voltageLogic ? 'var(--signal-sky)' : 'var(--ink-secondary)' }}>
                    V_LOGIC = {evalState.voltageLogic}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                    Phân biệt lỗi rơ-le/mất nguồn (F1, F5) với lỗi motor
                  </div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Hệ số bù nhiệt EC LUT (Mở rộng)</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700, color: 'var(--signal-aqua)' }}>
                    k({Math.round(inputs.temperature)}°C) = {evalState.ecCompK.toFixed(4)}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                    ROM 17 mức UQ1.15 (20–36°C), triệt tiêu phép chia cứng
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Design Evolution (Mentor Feedback -> Final) & Market Comparison */}
        <div className="grid-2">
          <div className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <GitBranch size={16} color="var(--signal-aqua)" />
                Tiến hóa Kiến trúc qua Phản biện Mentor (ThS. GVC. Trần Hữu Danh)
              </h3>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ padding: 11, borderRadius: 8, background: 'var(--bg-inset)', borderLeft: '3px solid var(--ink-muted)' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Giai đoạn 1 — Đề xuất ban đầu (Mentor/SAMIC.pdf &amp; IC_Detail.pdf)</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  4 cảm biến (DO, pH, Nhiệt độ, EC) qua ADC ngoài MCP3204 chuẩn SPI + UART 12B CRC-16, clock đơn 10 MHz, lọc MA-8, Hysteresis, Debounce-3, Wiper Blanking 30s.
                </div>
              </div>
              <div style={{ padding: 11, borderRadius: 8, background: 'var(--bg-inset)', borderLeft: '3px solid var(--signal-aqua)' }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--signal-aqua)' }}>
                  Giai đoạn 2 — Phiên bản Final chốt với Mentor (Final/SAMIC.docx)
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  Tập trung Nhiệt độ &amp; pH dùng chung bus số <strong>I2C</strong> (giảm chi phí &amp; chân I/O so với SPI/UART công nghiệp); thu gọn phần tương tự xuống nhánh đo dòng quạt qua <strong>ADC 12-bit nội</strong> kết hợp <strong>cảm biến điện thế logic</strong>; chuẩn hóa trọn vẹn Bảng trạng thái S0–S6 và xử lý sự cố F1–F5, E1.
                </div>
              </div>
              <div style={{ padding: 11, borderRadius: 8, background: 'var(--bg-inset)', borderLeft: '3px solid var(--signal-gold)' }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--signal-gold)' }}>
                  Giai đoạn 3 — Mở rộng tương lai (Thanh ghi cấu hình &amp; Bus I2C sẵn sàng)
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  Bổ sung đầu dò DO và độ mặn/EC (kèm EC LUT 17 mức bù nhiệt), chống dao động ngưỡng Hysteresis/Debounce trong RTL, điều khiển chổi gạt rửa rong rêu sinh học và kết nối cảnh báo từ xa LoRa/SMS.
                </div>
              </div>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <Scale size={16} color="var(--signal-gold)" />
                Đối chiếu Giải pháp &amp; Bối cảnh Ngành Tôm ĐBSCL
              </h3>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="data-table-wrap">
                <table className="data-table" style={{ fontSize: 12.5 }}>
                  <thead>
                    <tr>
                      <th>Giải pháp</th>
                      <th>Đặc điểm chính</th>
                      <th>Điểm khác biệt của SAMIC</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>E-Sensor AQUA</strong></td>
                      <td>Phao pin mặt trời đo T, pH, EC, DO, ORP; truyền RF/LoRa 433MHz, SMS/App</td>
                      <td>SAMIC bổ sung giám sát vòng kín dòng &amp; áp quạt (F1–F5), hỗ trợ điều khiển gạt rửa đầu dò giảm bám bẩn sinh học.</td>
                    </tr>
                    <tr>
                      <td><strong>Farmext Base</strong></td>
                      <td>Đo oxy, pH, nhiệt độ 24/7; tủ điện tự bật tắt quạt, báo qua app</td>
                      <td>Gói vòng lặp an toàn sống còn thành lõi vi mạch số tất định chạy ngay tại ao, tách khỏi rủi ro treo phần mềm/mạng.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div
                style={{
                  padding: 11,
                  borderRadius: 8,
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                  color: 'var(--ink-secondary)',
                }}
              >
                Theo <strong>VASEP</strong>, tôm thẻ chân trắng giữ vai trò xuất khẩu chủ lực với kim ngạch <strong>2,62 tỷ USD</strong> (chiếm <strong>62,2%</strong> tổng xuất khẩu tôm). Mô hình thâm canh và siêu thâm canh tại ĐBSCL đạt mật độ <strong>150–300 con/m²</strong> — nơi biến động nhiệt độ, pH hoặc sự cố quạt không được phát hiện kịp thời có thể gây thiệt hại lớn chỉ trong thời gian ngắn.
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

import React, { useState } from 'react';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';

interface Schematic2DProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
}

interface BlockDetail {
  id: string;
  title: string;
  sub: string;
  body: string;
}

const BLOCK_DETAILS: Record<string, BlockDetail> = {
  sensors: {
    id: 'sensors',
    title: 'Cảm biến Nhiệt độ & pH (Chuẩn số I2C)',
    sub: 'Input Stage · Shared 2-Wire Bus (SDA / SCL)',
    body: 'Ưu tiên chuẩn giao tiếp số dùng chung I2C giúp đồng bộ kết nối cảm biến, giảm số chân I/O và tối ưu chi phí phần cứng so với dùng riêng SPI/UART công nghiệp. DO và độ mặn EC nằm trong lộ trình mở rộng trên cùng bus I2C.',
  },
  i2c: {
    id: 'i2c',
    title: 'Khối Giao Tiếp I2C (I2C Controller Block)',
    sub: 'SAMIC Master · Đọc liên tục & Phát hiện E1',
    body: 'SAMIC đóng vai trò Master phát xung SCL và đọc dữ liệu số từ cảm biến Nhiệt độ, pH. Nếu cảm biến trả NACK hoặc quá thời gian (Timeout), khối lập tức dựng cờ lỗi E1 để bật nhóm quạt chính an toàn.',
  },
  adc: {
    id: 'adc',
    title: 'Khối ADC 12-bit Nội (Internal 12-bit ADC)',
    sub: 'Analog Fan Current → 12-bit Digital (0..4095)',
    body: 'Số hóa trực tiếp tín hiệu tương tự từ cảm biến dòng điện quạt sang 12-bit. Dải định mức 1400–3100 (~3,4–7,6 A); dưới 1400 nhận diện non tải/gãy cánh (F3); trên 3100 nhận diện kẹt trục/quá tải (F4); ≈ 0 nhận diện đứt dây (F2).',
  },
  vdet: {
    id: 'vdet',
    title: 'Khối Phát Hiện Mức Logic (Logic Level Detector)',
    sub: 'Voltage Sensor → Mức Logic Điện Thế (0 / 1)',
    body: 'Xác định có nguồn điện cấp thực tế cho mạch động lực quạt nước hay không. Kết hợp với ADC 12-bit giúp phân biệt rạch ròi lỗi mất nguồn/hỏng rơ-le (F1) và dính tiếp điểm rơ-le (F5) với lỗi động cơ.',
  },
  safety: {
    id: 'safety',
    title: 'Khối Giám Sát An Toàn & Phản Hồi Trạng Thái Quạt',
    sub: 'Safety & Feedback Monitoring Circuit (Vòng kín)',
    body: 'Mạch an toàn tối cao đối sánh liên tục giữa lệnh bật/tắt quạt từ FSM với điện thế logic và dòng 12-bit thực tế. Xử lý tức thì 5 sự cố quạt F1–F5: chuyển sang Quạt 2 dự phòng hoặc ngắt khẩn cấp nhóm quá tải.',
  },
  regs: {
    id: 'regs',
    title: 'Khối Thanh Ghi & Lưu Ngưỡng (Threshold & Config Register)',
    sub: 'Signed Q8.8 · Dải lý tưởng 27–31°C & pH 7,5–8,5',
    body: 'Lưu cấu hình ngưỡng lý tưởng, ngưỡng Mức 1 (Nguy hiểm) và Mức 2 (Khẩn cấp) cho tôm thẻ chân trắng mật độ 150–300 con/m², sẵn sàng mở rộng thêm thanh ghi DO và độ mặn EC.',
  },
  fsm: {
    id: 'fsm',
    title: 'Khối Xử Lý Trung Tâm & Bảng Trạng Thái Logic',
    sub: 'Central Controller & State Machine (S0–S6 + F1–F5 + E1)',
    body: 'Đối chiếu dữ liệu I2C với bảng ngưỡng và trạng thái phản hồi an toàn để ra quyết định hoàn toàn tất định bằng phần cứng số (không phụ thuộc phần mềm/Wi-Fi).',
  },
  driver: {
    id: 'driver',
    title: 'Khối Điều Khiển Quạt Nước (Paddlewheel Fan Driver)',
    sub: '2 Nhóm quạt cánh guồng 1–2 HP (Quạt 1 Chính & Quạt 2 Tăng cường)',
    body: 'Vận hành Quạt 1 theo lịch cài đặt; tự động ép bật Quạt 1 khi T > 31°C (S1) hoặc lỗi E1; bật đồng thời cả Quạt 1 & 2 khi T > 33°C (S4) và tự chuyển dự phòng Quạt 2 khi Quạt 1 sự cố.',
  },
  alarm: {
    id: 'alarm',
    title: 'Khối Cảnh Báo (Alarm & Alerts Block)',
    sub: 'Phân cấp 3 mức: Đèn xanh · Đèn vàng · Đèn đỏ + Còi',
    body: 'Đèn xanh: Bình thường (S0). Đèn vàng: Cảnh báo Mức 1 (S1, S2, S3, F3). Đèn đỏ + Còi báo động: Khẩn cấp Mức 2 (S4, S5, S6, F1, F2, F4, F5, E1).',
  },
};

export const Schematic2D: React.FC<Schematic2DProps> = ({ inputs, evalState }) => {
  const [selectedId, setSelectedId] = useState<string>('fsm');
  const detail = BLOCK_DETAILS[selectedId] ?? BLOCK_DETAILS.fsm;

  const i2cColor = evalState.i2cAck ? '#1bd6c9' : '#f4585f';
  const adcColor =
    evalState.activeFaultCode === 'F4' || evalState.activeFaultCode === 'F2'
      ? '#f4585f'
      : evalState.activeFaultCode === 'F3'
      ? '#ebb75a'
      : evalState.adc12Current > 100
      ? '#28d186'
      : '#658494';
  const vColor =
    evalState.activeFaultCode === 'F1' || evalState.activeFaultCode === 'F5'
      ? '#f4585f'
      : evalState.voltageLogic === 1
      ? '#4ba8f5'
      : '#658494';
  const safetyColor =
    evalState.activeFaultCode !== 'NONE'
      ? evalState.activeFaultCode === 'F3'
        ? '#ebb75a'
        : '#f4585f'
      : '#28d186';
  const alarmColor =
    evalState.alertLevel === 2 ? '#f4585f' : evalState.alertLevel === 1 ? '#ebb75a' : '#28d186';
  const fanColor = evalState.fan1RelayOut || evalState.fan2RelayOut ? '#1bd6c9' : '#658494';

  const boxStyle = (id: string, stroke: string) => ({
    fill: selectedId === id ? '#133142' : '#0b202d',
    stroke: selectedId === id ? '#ebf5f8' : stroke,
    strokeWidth: selectedId === id ? 2.2 : 1.5,
    cursor: 'pointer',
  });

  return (
    <div className="panel-card" style={{ overflow: 'hidden' }}>
      <div className="panel-header">
        <h3 className="panel-title">Sơ đồ Nguyên lý Hoạt động SAMIC (Trực quan 2D · Thời gian thực)</h3>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-muted)' }}>
          Hình 1 · Final/SAMIC.docx (Nhấp từng khối để xem chi tiết)
        </span>
      </div>
      <div style={{ padding: '14px 16px 8px', background: 'var(--bg-inset)' }}>
        <svg viewBox="0 0 1000 505" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <defs>
            <marker id="arrAqua" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={i2cColor} />
            </marker>
            <marker id="arrAdc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={adcColor} />
            </marker>
            <marker id="arrV" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={vColor} />
            </marker>
            <marker id="arrSafe" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={safetyColor} />
            </marker>
            <marker id="arrFan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={fanColor} />
            </marker>
            <marker id="arrAlarm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill={alarmColor} />
            </marker>
            <marker id="arrReg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c9cf5" />
            </marker>
          </defs>

          {/* Outer IC Silicon Boundary */}
          <rect
            x="255"
            y="14"
            width="730"
            height="476"
            rx="14"
            fill="rgba(13, 34, 47, 0.42)"
            stroke="rgba(27, 214, 201, 0.35)"
            strokeDasharray="7 5"
            strokeWidth="1.5"
          />
          <text x="274" y="36" fill="#1bd6c9" fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
            LÕI VI MẠCH SAMIC (DIGITAL IC · SINGLE-CLOCK 10 MHz)
          </text>

          {/* External Input Label */}
          <text x="18" y="36" fill="#9ab7c5" fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
            CẢM BIẾN ĐẦU VÀO (NGOÀI CHIP)
          </text>

          {/* LEFT INPUT BLOCKS */}
          {/* Temp + pH Sensor */}
          <g onClick={() => setSelectedId('sensors')}>
            <rect x="18" y="54" width="196" height="86" rx="8" {...boxStyle('sensors', i2cColor)} />
            <text x="32" y="79" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Cảm biến Nhiệt độ &amp; pH
            </text>
            <text x="32" y="99" fill="#9ab7c5" fontSize="11.5">
              Tín hiệu số dùng chung I2C
            </text>
            <text x="32" y="122" fill={i2cColor} fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
              {evalState.i2cAck ? `T=${inputs.temperature.toFixed(1)}°C | pH=${inputs.ph.toFixed(2)}` : 'I2C NACK / TIMEOUT'}
            </text>
          </g>

          {/* Analog Fan Current Sensor */}
          <g onClick={() => setSelectedId('adc')}>
            <rect x="18" y="162" width="196" height="76" rx="8" {...boxStyle('adc', adcColor)} />
            <text x="32" y="187" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Cảm biến Dòng Quạt
            </text>
            <text x="32" y="206" fill="#9ab7c5" fontSize="11.5">
              Tín hiệu tương tự (Analog)
            </text>
            <text x="32" y="226" fill={adcColor} fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
              I_fan = {evalState.fan1CurrentAmp.toFixed(2)} A
            </text>
          </g>

          {/* Voltage Level Sensor */}
          <g onClick={() => setSelectedId('vdet')}>
            <rect x="18" y="260" width="196" height="76" rx="8" {...boxStyle('vdet', vColor)} />
            <text x="32" y="285" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Cảm biến Điện Thế
            </text>
            <text x="32" y="304" fill="#9ab7c5" fontSize="11.5">
              Phát hiện nguồn cấp quạt
            </text>
            <text x="32" y="324" fill={vColor} fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
              V_in = {evalState.voltageLogic === 1 ? '220V AC (HIGH)' : '0V (LOW)'}
            </text>
          </g>

          {/* INSIDE IC — COLUMN 1: Interface / Acquisition */}
          {/* I2C Controller */}
          <g onClick={() => setSelectedId('i2c')}>
            <rect x="292" y="54" width="218" height="86" rx="8" {...boxStyle('i2c', i2cColor)} />
            <text x="306" y="79" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Khối Giao Tiếp I2C
            </text>
            <text x="306" y="98" fill="#9ab7c5" fontSize="11">
              I2C Controller Block (Master)
            </text>
            <text x="306" y="122" fill={i2cColor} fontSize="11.5" fontFamily="JetBrains Mono" fontWeight="700">
              {evalState.i2cAck ? `ACK · Q8.8 ${evalState.tempQ88.hex}` : 'FLAG: E1 (FAILSAFE)'}
            </text>
          </g>

          {/* Internal 12-bit ADC */}
          <g onClick={() => setSelectedId('adc')}>
            <rect x="292" y="162" width="218" height="76" rx="8" {...boxStyle('adc', adcColor)} />
            <text x="306" y="186" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Khối ADC 12-bit Nội
            </text>
            <text x="306" y="204" fill="#9ab7c5" fontSize="11">
              Internal 12-bit ADC
            </text>
            <text x="306" y="224" fill={adcColor} fontSize="11.5" fontFamily="JetBrains Mono" fontWeight="700">
              CODE = {evalState.adc12Current} / 4095
            </text>
          </g>

          {/* Logic Level Detector */}
          <g onClick={() => setSelectedId('vdet')}>
            <rect x="292" y="260" width="218" height="76" rx="8" {...boxStyle('vdet', vColor)} />
            <text x="306" y="284" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Khối Phát Hiện Mức Logic
            </text>
            <text x="306" y="302" fill="#9ab7c5" fontSize="11">
              Logic Level Detector
            </text>
            <text x="306" y="322" fill={vColor} fontSize="11.5" fontFamily="JetBrains Mono" fontWeight="700">
              V_LOGIC = {evalState.voltageLogic}
            </text>
          </g>

          {/* Threshold & Config Registers */}
          <g onClick={() => setSelectedId('regs')}>
            <rect x="292" y="366" width="218" height="98" rx="8" {...boxStyle('regs', '#7c9cf5')} />
            <text x="306" y="391" fill="#ebf5f8" fontSize="13" fontWeight="700">
              Thanh Ghi &amp; Lưu Ngưỡng
            </text>
            <text x="306" y="410" fill="#9ab7c5" fontSize="11">
              Threshold &amp; Config Register
            </text>
            <text x="306" y="432" fill="#7c9cf5" fontSize="11" fontFamily="JetBrains Mono">
              T: 27–31°C | pH: 7.5–8.5
            </text>
            <text x="306" y="450" fill="#9ab7c5" fontSize="10.5" fontFamily="JetBrains Mono">
              I_nom: 1400..3100 (12-bit)
            </text>
          </g>

          {/* INSIDE IC — COLUMN 2: Safety, FSM & Output Drivers */}
          {/* Safety & Feedback Monitoring */}
          <g onClick={() => setSelectedId('safety')}>
            <rect x="572" y="162" width="388" height="100" rx="8" {...boxStyle('safety', safetyColor)} />
            <text x="588" y="188" fill="#ebf5f8" fontSize="13.5" fontWeight="700">
              Khối Giám Sát An Toàn &amp; Phản Hồi Quạt
            </text>
            <text x="588" y="207" fill="#9ab7c5" fontSize="11.5">
              Safety &amp; Feedback Monitoring Circuit (Kiểm tra vòng kín F1–F5)
            </text>
            <text x="588" y="232" fill={safetyColor} fontSize="12" fontFamily="JetBrains Mono" fontWeight="700">
              {evalState.activeFaultCode === 'NONE'
                ? 'STATUS: OK (V & I khớp lệnh điều khiển)'
                : `FAULT DETECTED: ${evalState.activeFaultCode} → BẢO VỆ TỰ ĐỘNG`}
            </text>
            <text x="588" y="250" fill="#9ab7c5" fontSize="10.5" fontFamily="JetBrains Mono">
              Cmd1={evalState.fan1Commanded ? 1 : 0} · V={evalState.voltageLogic} · I_12b={evalState.adc12Current}
            </text>
          </g>

          {/* Central Controller & State Machine Logic */}
          <g onClick={() => setSelectedId('fsm')}>
            <rect x="572" y="286" width="388" height="84" rx="8" {...boxStyle('fsm', '#28d186')} />
            <text x="588" y="311" fill="#ebf5f8" fontSize="13.5" fontWeight="700">
              Khối Xử Lý Trung Tâm &amp; Bảng Trạng Thái (FSM)
            </text>
            <text x="588" y="330" fill="#9ab7c5" fontSize="11.5">
              Central Controller &amp; State Machine Logic (S0–S6)
            </text>
            <text x="588" y="354" fill="#1bd6c9" fontSize="12.5" fontFamily="JetBrains Mono" fontWeight="700">
              ACTIVE STATE: {evalState.primaryBadge} (Env: {evalState.activeEnvCodes.join(', ')})
            </text>
          </g>

          {/* Paddlewheel Fan Driver */}
          <g onClick={() => setSelectedId('driver')}>
            <rect x="572" y="394" width="188" height="76" rx="8" {...boxStyle('driver', fanColor)} />
            <text x="586" y="418" fill="#ebf5f8" fontSize="12.5" fontWeight="700">
              Điều Khiển Quạt Nước
            </text>
            <text x="586" y="435" fill="#9ab7c5" fontSize="10.5">
              Paddlewheel Fan Driver
            </text>
            <text x="586" y="456" fill={fanColor} fontSize="11.5" fontFamily="JetBrains Mono" fontWeight="700">
              Q1:{evalState.fan1RelayOut ? 'ON' : 'OFF'} · Q2:{evalState.fan2RelayOut ? 'ON' : 'OFF'}
            </text>
          </g>

          {/* Alarm & Alerts Block */}
          <g onClick={() => setSelectedId('alarm')}>
            <rect x="774" y="394" width="186" height="76" rx="8" {...boxStyle('alarm', alarmColor)} />
            <text x="788" y="418" fill="#ebf5f8" fontSize="12.5" fontWeight="700">
              Khối Cảnh Báo
            </text>
            <text x="788" y="435" fill="#9ab7c5" fontSize="10.5">
              Alarm &amp; Alerts Block
            </text>
            <text x="788" y="456" fill={alarmColor} fontSize="11.5" fontFamily="JetBrains Mono" fontWeight="700">
              {evalState.alertLevel === 2
                ? 'ĐỎ + CÒI (MỨC 2)'
                : evalState.alertLevel === 1
                ? 'ĐÈN VÀNG (MỨC 1)'
                : 'ĐÈN XANH (OK)'}
            </text>
          </g>

          {/* CONNECTING WIRES + ANIMATED SIGNAL PULSES */}
          {/* SDA / SCL */}
          <path id="w_sda" d="M 214 82 L 290 82" stroke={i2cColor} strokeWidth="2" markerEnd="url(#arrAqua)" fill="none" />
          <text x="236" y="75" fill={i2cColor} fontSize="10.5" fontFamily="JetBrains Mono" fontWeight="700">SDA</text>
          <path id="w_scl" d="M 214 114 L 290 114" stroke={i2cColor} strokeWidth="2" markerEnd="url(#arrAqua)" fill="none" />
          <text x="236" y="107" fill={i2cColor} fontSize="10.5" fontFamily="JetBrains Mono" fontWeight="700">SCL</text>
          <circle r="4" fill={i2cColor}>
            <animateMotion dur="1.4s" repeatCount="indefinite" path="M 214 82 L 290 82" />
          </circle>

          {/* I2C -> FSM (top route right then down into FSM) */}
          <path
            id="w_i2c_fsm"
            d="M 510 97 L 972 97 L 972 328 L 962 328"
            stroke={i2cColor}
            strokeWidth="2"
            markerEnd="url(#arrAqua)"
            fill="none"
          />
          <text x="580" y="88" fill={i2cColor} fontSize="11" fontFamily="JetBrains Mono">
            Dữ liệu số Nhiệt độ &amp; pH (I2C → FSM)
          </text>
          <circle r="4.2" fill={i2cColor}>
            <animateMotion dur="2.6s" repeatCount="indefinite" path="M 510 97 L 972 97 L 972 328 L 962 328" />
          </circle>

          {/* Current Sensor -> ADC -> Safety */}
          <path d="M 214 200 L 290 200" stroke={adcColor} strokeWidth="2" markerEnd="url(#arrAdc)" fill="none" />
          <path d="M 510 200 L 570 200" stroke={adcColor} strokeWidth="2" markerEnd="url(#arrAdc)" fill="none" />
          <text x="516" y="191" fill={adcColor} fontSize="10" fontFamily="JetBrains Mono">12-bit</text>
          <circle r="3.8" fill={adcColor}>
            <animateMotion dur="1.7s" repeatCount="indefinite" path="M 214 200 L 570 200" />
          </circle>

          {/* Voltage Sensor -> Logic Detector -> Safety */}
          <path d="M 214 298 L 290 298" stroke={vColor} strokeWidth="2" markerEnd="url(#arrV)" fill="none" />
          <path d="M 510 298 L 542 298 L 542 232 L 570 232" stroke={vColor} strokeWidth="2" markerEnd="url(#arrV)" fill="none" />
          <circle r="3.8" fill={vColor}>
            <animateMotion dur="1.9s" repeatCount="indefinite" path="M 214 298 L 542 298 L 542 232 L 570 232" />
          </circle>

          {/* Safety -> FSM */}
          <path d="M 766 262 L 766 284" stroke={safetyColor} strokeWidth="2.2" markerEnd="url(#arrSafe)" fill="none" />

          {/* Regs -> FSM */}
          <path d="M 510 415 L 548 415 L 548 338 L 570 338" stroke="#7c9cf5" strokeWidth="2" markerEnd="url(#arrReg)" fill="none" />

          {/* FSM -> Fan Driver & Alarm */}
          <path d="M 666 370 L 666 392" stroke={fanColor} strokeWidth="2.2" markerEnd="url(#arrFan)" fill="none" />
          <path d="M 866 370 L 866 392" stroke={alarmColor} strokeWidth="2.2" markerEnd="url(#arrAlarm)" fill="none" />
        </svg>
      </div>

      {/* Interactive Block Detail Footer */}
      <div
        style={{
          padding: '12px 16px',
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-panel)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 3 }}>
            <strong style={{ fontSize: 13.5, color: 'var(--signal-aqua)' }}>{detail.title}</strong>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-muted)' }}>{detail.sub}</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{detail.body}</div>
        </div>
      </div>
    </div>
  );
};

export type EnvStateCode = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';
export type FanFaultCode = 'NONE' | 'F1' | 'F2' | 'F3' | 'F4' | 'F5';
export type ManualOverride = 'AUTO' | 'FORCE_ON' | 'FORCE_OFF';
export type AlertLevel = 0 | 1 | 2; // 0: Normal (Green), 1: Warning (Yellow), 2: Emergency (Red + Buzzer)

export interface SimInputs {
  temperature: number; // °C (20.0 - 38.0)
  ph: number; // 6.0 - 10.0
  scheduleOn: boolean; // Lịch chạy Quạt 1
  fan1Fault: FanFaultCode; // Sự cố quạt 1 (F1..F5)
  sensorFaultE1: boolean; // Sự cố I2C NACK / Timeout (E1)
  manualOverride: ManualOverride; // Công tắc gạt tay tủ điện (Gray 00/01/10)
  wiperActive: boolean; // Chổi gạt rửa rong rêu đầu dò (30s blanking)
  expansionMode: boolean; // Chế độ mở rộng (DO & Độ mặn EC — tham khảo Mentor v1 / lộ trình v3)
  doValue: number; // mg/L (1.5 - 9.0)
  salinity: number; // ‰ (0.0 - 40.0)
}

export interface Q88Info {
  rawInt16: number;
  hex: string;
  bits: string; // 16-bit binary string
  quantized: number;
}

export interface SimEvaluation {
  // Primary environmental FSM code (Table 3)
  envCode: EnvStateCode;
  activeEnvCodes: EnvStateCode[];
  // Active device/sensor fault code (Table 5)
  activeFaultCode: 'NONE' | 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'E1';
  // Overall badge code
  primaryBadge: string;
  // Alert level (Table 4)
  alertLevel: AlertLevel;
  ledColor: 'green' | 'yellow' | 'red';
  buzzerOn: boolean;
  // Desired command from FSM before fault mitigation
  fan1Commanded: boolean;
  fan2Commanded: boolean;
  // Actual physical outputs after Safety & Feedback Monitoring Circuit
  fan1RelayOut: boolean; // Lệnh thực tế ra rơ-le Quạt 1 (F4 ngắt nhóm lỗi)
  fan2RelayOut: boolean; // Lệnh thực tế ra rơ-le Quạt 2 (bật dự phòng khi F1/F2/F3/F4)
  fan1Spinning: boolean; // Quạt 1 thực tế có đang quay hay không
  fan2Spinning: boolean; // Quạt 2 thực tế có đang quay hay không
  fan1SpeedRatio: number; // 0..1 (F3 gãy cánh / non tải quay yếu/lệch)
  // Feedback signals into IC
  voltageLogic: 0 | 1; // Cảm biến điện thế (Logic Level Detector)
  adc12Current: number; // 0..4095 (Internal 12-bit ADC cảm biến dòng quạt)
  fan1CurrentAmp: number; // Ampe quy đổi (0..10A)
  i2cAck: boolean; // true = ACK, false = NACK/Timeout (E1)
  // Hardware encoded values
  tempQ88: Q88Info;
  phQ88: Q88Info;
  doQ88: Q88Info;
  salQ88: Q88Info;
  ecCompK: number; // Hệ số bù nhiệt EC 17-mức (20-36°C)
  // Human-readable diagnosis & IC action
  statusTitle: string;
  diagnosisText: string;
  icActionText: string;
  shrimpStress: number; // 0..1 (ảnh hưởng lên mô phỏng hành vi đàn tôm)
}

export const ADC_NOMINAL_MIN = 1400;
export const ADC_NOMINAL_TYP = 2280; // ~5.57 A cho giàn quạt cánh guồng 1.5 HP
export const ADC_NOMINAL_MAX = 3100;

export function toSignedQ88(value: number): Q88Info {
  const clamped = Math.max(-128, Math.min(127.99609375, value));
  const rawInt16 = Math.round(clamped * 256);
  const unsigned16 = rawInt16 < 0 ? 0x10000 + rawInt16 : rawInt16;
  const hex = '0x' + unsigned16.toString(16).toUpperCase().padStart(4, '0');
  const bits = unsigned16.toString(2).padStart(16, '0');
  return {
    rawInt16,
    hex,
    bits,
    quantized: rawInt16 / 256,
  };
}

export function getEcLutFactor(tempC: number): number {
  const tInt = Math.max(20, Math.min(36, Math.round(tempC)));
  const k = 1 / (1 + 0.02 * (tInt - 25));
  return Math.round(k * 32768) / 32768; // UQ1.15
}

export function evaluateSamic(inputs: SimInputs, noiseSeed = 0): SimEvaluation {
  const {
    temperature: T,
    ph,
    scheduleOn,
    fan1Fault,
    sensorFaultE1,
    manualOverride,
    wiperActive,
    expansionMode,
    doValue,
    salinity,
  } = inputs;

  // 1. Evaluate all environmental states from Table 2 & Table 3 (Final/SAMIC.docx)
  const activeEnvCodes: EnvStateCode[] = [];
  let envAlert: AlertLevel = 0;

  // Temperature zones
  if (T > 33.0) {
    activeEnvCodes.push('S4');
    envAlert = 2;
  } else if (T < 24.0) {
    activeEnvCodes.push('S5');
    envAlert = 2;
  } else if (T > 31.0 && T <= 33.0) {
    activeEnvCodes.push('S1');
    envAlert = Math.max(envAlert, 1) as AlertLevel;
  } else if (T >= 24.0 && T < 27.0) {
    activeEnvCodes.push('S2');
    envAlert = Math.max(envAlert, 1) as AlertLevel;
  }

  // pH zones
  if (ph < 7.0 || ph > 9.0) {
    activeEnvCodes.push('S6');
    envAlert = 2;
  } else if ((ph >= 7.0 && ph < 7.5) || (ph > 8.5 && ph <= 9.0)) {
    activeEnvCodes.push('S3');
    envAlert = Math.max(envAlert, 1) as AlertLevel;
  }

  if (activeEnvCodes.length === 0) {
    activeEnvCodes.push('S0');
  }

  // Priority pick primary environmental code: S4 > S5 > S6 > S1 > S2 > S3 > S0
  const envPriority: EnvStateCode[] = ['S4', 'S5', 'S6', 'S1', 'S2', 'S3', 'S0'];
  const envCode = envPriority.find((c) => activeEnvCodes.includes(c)) ?? 'S0';

  // Expansion mode (DO & Salinity reference from Table 2 / Mentor v1)
  let expansionFan1 = false;
  let expansionFan2 = false;
  let expansionAlert: AlertLevel = 0;
  if (expansionMode) {
    if (doValue < 3.5) {
      expansionFan1 = true;
      expansionFan2 = true;
      expansionAlert = 2;
    } else if (doValue < 5.0) {
      expansionFan1 = true;
      expansionAlert = Math.max(expansionAlert, 1) as AlertLevel;
    }
    if (salinity < 5.0 || salinity > 35.0) {
      expansionAlert = 2;
    } else if (salinity < 15.0 || salinity > 25.0) {
      expansionAlert = Math.max(expansionAlert, 1) as AlertLevel;
    }
  }

  // 2. Desired Fan 1 & Fan 2 commands from State Machine (Table 3)
  let fan1Commanded = scheduleOn || T > 31.0 || expansionFan1;
  let fan2Commanded = T > 33.0 || expansionFan2;
  let alertLevel: AlertLevel = Math.max(envAlert, expansionAlert) as AlertLevel;

  // Sensor fault E1 (I2C NACK / Timeout) — Table 5
  const i2cAck = !sensorFaultE1;
  if (sensorFaultE1) {
    fan1Commanded = true; // Bật nhóm quạt chính để an toàn
    alertLevel = 2; // Khẩn cấp
  }

  // Manual Override (Priority 1 & 2 from Mentor IC_Detail.pdf — Human safety first!)
  if (manualOverride === 'FORCE_OFF') {
    fan1Commanded = false;
    fan2Commanded = false;
    alertLevel = 0;
  } else if (manualOverride === 'FORCE_ON') {
    fan1Commanded = true;
    fan2Commanded = true;
  }

  // 3. Safety & Feedback Monitoring Circuit (Table 5: F1–F5)
  const microJitter = Math.round(Math.sin(noiseSeed * 3.7) * 18 + Math.cos(noiseSeed * 7.1) * 11);
  let voltageLogic: 0 | 1 = fan1Commanded ? 1 : 0;
  let adc12Current = fan1Commanded ? Math.max(0, Math.min(4095, ADC_NOMINAL_TYP + microJitter)) : Math.max(0, Math.abs(microJitter % 6));
  let fan1RelayOut = fan1Commanded;
  let fan2RelayOut = fan2Commanded;
  let fan1Spinning = fan1Commanded;
  let fan1SpeedRatio = fan1Commanded ? 1.0 : 0.0;
  let activeFaultCode: SimEvaluation['activeFaultCode'] = sensorFaultE1 ? 'E1' : 'NONE';

  if (manualOverride !== 'FORCE_OFF') {
    if (fan1Fault === 'F1' && fan1Commanded) {
      // Lệnh bật, không có điện áp -> Mất nguồn, hỏng rơ-le -> Chuyển sang nhóm quạt dự phòng
      voltageLogic = 0;
      adc12Current = 0;
      fan1Spinning = false;
      fan1SpeedRatio = 0;
      fan2RelayOut = true;
      alertLevel = 2;
      activeFaultCode = 'F1';
    } else if (fan1Fault === 'F2' && fan1Commanded) {
      // Có điện áp, dòng ≈ 0 -> Đứt dây, cháy cuộn dây -> Chuyển sang nhóm quạt dự phòng
      voltageLogic = 1;
      adc12Current = Math.max(0, Math.min(25, 8 + Math.abs(microJitter % 12)));
      fan1Spinning = false;
      fan1SpeedRatio = 0;
      fan2RelayOut = true;
      alertLevel = 2;
      activeFaultCode = 'F2';
    } else if (fan1Fault === 'F3' && fan1Commanded) {
      // Dòng thấp hơn định mức -> Non tải, gãy cánh, tuột khớp -> Duy trì, bật thêm nhóm dự phòng
      voltageLogic = 1;
      adc12Current = Math.max(200, 790 + microJitter);
      fan1Spinning = true;
      fan1SpeedRatio = 0.42;
      fan2RelayOut = true;
      alertLevel = Math.max(alertLevel, 1) as AlertLevel;
      activeFaultCode = 'F3';
    } else if (fan1Fault === 'F4' && fan1Commanded) {
      // Dòng cao hơn định mức -> Kẹt trục, quá tải -> Ngắt nhóm lỗi, chuyển dự phòng
      voltageLogic = 1;
      adc12Current = Math.min(4095, 3860 + Math.abs(microJitter));
      fan1RelayOut = false; // IC ngắt nhóm lỗi!
      fan1Spinning = false;
      fan1SpeedRatio = 0;
      fan2RelayOut = true; // Chuyển sang dự phòng
      alertLevel = 2;
      activeFaultCode = 'F4';
    } else if (fan1Fault === 'F5' && !fan1Commanded) {
      // Lệnh tắt, vẫn có điện áp hoặc dòng -> Dính tiếp điểm rơ-le -> Yêu cầu kiểm tra
      voltageLogic = 1;
      adc12Current = Math.max(0, ADC_NOMINAL_TYP + microJitter);
      fan1RelayOut = false; // IC đã phát lệnh tắt
      fan1Spinning = true; // Nhưng tiếp điểm bị dính nên quạt vẫn quay!
      fan1SpeedRatio = 1.0;
      alertLevel = 2;
      activeFaultCode = 'F5';
    }
  }

  const fan2Spinning = fan2RelayOut;
  const fan1CurrentAmp = Number(((adc12Current / 4095) * 10.0).toFixed(2));
  const ledColor = alertLevel === 0 ? 'green' : alertLevel === 1 ? 'yellow' : 'red';
  const buzzerOn = alertLevel === 2;

  // 4. Construct clear Vietnamese diagnosis & IC action text
  let primaryBadge: string = envCode;
  let statusTitle = 'Môi trường ao nuôi lý tưởng (S0)';
  let diagnosisText = `Nhiệt độ ${T.toFixed(1)}°C (27–31°C) và pH ${ph.toFixed(2)} (7.5–8.5) ổn định; dòng Quạt 1 nằm trong dải định mức.`;
  let icActionText = scheduleOn
    ? 'Giữ Quạt 1 chạy theo lịch cài đặt, Quạt 2 tắt. Đèn xanh sáng.'
    : 'Quạt 1 và Quạt 2 đang nghỉ theo lịch cài đặt. Đèn xanh sáng.';

  if (manualOverride === 'FORCE_OFF') {
    primaryBadge = 'MAN_OFF';
    statusTitle = 'Chế độ Ép tắt Thủ công (Ưu tiên an toàn con người)';
    diagnosisText = 'Công tắc tủ điện đang ở nấc Ép tắt (mã Gray 10) bảo vệ người lội xuống ao kiểm tra hoặc sửa chữa điện.';
    icActionText = 'Tắt cứng toàn bộ Quạt 1, Quạt 2 và còi báo động, ghi đè mọi tín hiệu tự động.';
  } else if (activeFaultCode === 'F1') {
    primaryBadge = 'F1';
    statusTitle = 'Sự cố F1 — Mất nguồn hoặc hỏng rơ-le Quạt 1';
    diagnosisText = 'IC phát lệnh bật Quạt 1 nhưng cảm biến điện thế báo mức logic 0 (V = 0) và ADC dòng = 0.';
    icActionText = 'Khối An toàn lập tức kích Quạt 2 (dự phòng), bật đèn đỏ và hú còi khẩn cấp.';
  } else if (activeFaultCode === 'F2') {
    primaryBadge = 'F2';
    statusTitle = 'Sự cố F2 — Đứt dây hoặc cháy cuộn dây Quạt 1';
    diagnosisText = `Có điện áp cấp (V = 1) nhưng ADC 12-bit đo dòng xấp xỉ 0 (mã ${adc12Current} ≈ ${fan1CurrentAmp} A).`;
    icActionText = 'Chuyển tải ngay sang nhóm Quạt 2 dự phòng, kích hoạt đèn đỏ + còi báo động khẩn cấp.';
  } else if (activeFaultCode === 'F3') {
    primaryBadge = 'F3';
    statusTitle = 'Sự cố F3 — Non tải, gãy cánh hoặc tuột khớp Quạt 1';
    diagnosisText = `Có điện áp (V = 1) nhưng dòng quạt thấp hơn định mức (ADC ${adc12Current} < ${ADC_NOMINAL_MIN}, ~${fan1CurrentAmp} A).`;
    icActionText = 'Duy trì Quạt 1, đồng thời bật thêm nhóm Quạt 2 dự phòng để bù oxy và phát cảnh báo Mức 1 (Đèn vàng).';
  } else if (activeFaultCode === 'F4') {
    primaryBadge = 'F4';
    statusTitle = 'Sự cố F4 — Kẹt trục hoặc quá tải Quạt 1';
    diagnosisText = `ADC 12-bit đo dòng vượt ngưỡng tối đa (ADC ${adc12Current} > ${ADC_NOMINAL_MAX}, ~${fan1CurrentAmp} A).`;
    icActionText = 'Ngắt khẩn cấp nhóm Quạt 1 bị lỗi để bảo vệ động cơ, chuyển sang Quạt 2 dự phòng, bật đèn đỏ + còi.';
  } else if (activeFaultCode === 'F5') {
    primaryBadge = 'F5';
    statusTitle = 'Sự cố F5 — Dính tiếp điểm rơ-le Quạt 1';
    diagnosisText = `IC phát lệnh TẮT nhưng vẫn ghi nhận điện áp (V = 1) và dòng điện (ADC ${adc12Current}, ~${fan1CurrentAmp} A).`;
    icActionText = 'Phát cảnh báo khẩn cấp (Đèn đỏ + Còi) yêu cầu người nuôi kiểm tra tủ điện ngay lập tức.';
  } else if (activeFaultCode === 'E1') {
    primaryBadge = 'E1';
    statusTitle = 'Sự cố E1 — Đứt dây hoặc hỏng cảm biến I2C';
    diagnosisText = 'Bus I2C (SDA/SCL) trả về NACK hoặc quá thời gian phản hồi (Timeout) khi đọc cảm biến nhiệt độ / pH.';
    icActionText = 'Kích hoạt chế độ an toàn Failsafe: ép bật nhóm Quạt 1 chính và phát đèn đỏ + còi báo động khẩn cấp.';
  } else if (wiperActive) {
    primaryBadge = `${envCode}+WPR`;
    statusTitle = `Đang chạy chổi gạt rửa đầu dò (Giữ ổn định 30s) · ${envCode}`;
    diagnosisText = 'Motor gạt rửa rong rêu bám bẩn sinh học đang quét đầu dò; mạch tạm đóng băng nhiễu khuấy nước 30 giây.';
    icActionText = 'Giữ nguyên trạng thái quạt hiện tại, chống báo động giả trong lúc vệ sinh cảm biến.';
  } else if (envCode === 'S4') {
    statusTitle = 'Khẩn cấp Mức 2 (S4) — Nhiệt độ ao quá cao (> 33,0°C)';
    diagnosisText = `Nhiệt độ đo qua I2C đạt ${T.toFixed(1)}°C vượt ngưỡng khẩn cấp 33,0°C, nguy cơ sốc nhiệt và tụt oxy hòa tan nhanh.`;
    icActionText = 'Bật đồng thời cả Quạt 1 (chính) và Quạt 2 (tăng cường), kích hoạt đèn đỏ + còi báo động.';
  } else if (envCode === 'S5') {
    statusTitle = 'Khẩn cấp Mức 2 (S5) — Nhiệt độ ao quá thấp (< 24,0°C)';
    diagnosisText = `Nhiệt độ giảm xuống ${T.toFixed(1)}°C (< 24,0°C), tôm thẻ chân trắng dễ bỏ ăn và suy giảm miễn dịch.`;
    icActionText = 'Giữ Quạt 1 theo lịch (quạt không làm ấm nước), Quạt 2 tắt; bật đèn đỏ + còi báo người nuôi xử lý.';
  } else if (envCode === 'S6') {
    statusTitle = 'Khẩn cấp Mức 2 (S6) — pH nước vượt ngưỡng khẩn cấp';
    diagnosisText = `Độ pH đo được ${ph.toFixed(2)} nằm ngoài vùng [7,0 – 9,0], gây sốc pH nghiêm trọng cho tôm.`;
    icActionText = 'Giữ Quạt 1 theo lịch, Quạt 2 tắt, bật đèn đỏ + còi (không tự mở van nước để tránh rủi ro sai cảm biến).';
  } else if (envCode === 'S1') {
    statusTitle = 'Cảnh báo Mức 1 (S1) — Nhiệt độ ao tăng cao (31,0–33,0°C)';
    diagnosisText = `Nhiệt độ đạt ${T.toFixed(1)}°C vượt ngưỡng lý tưởng 31,0°C.`;
    icActionText = 'Tự động ép bật Quạt 1 (kể cả khi ngoài lịch chạy), Quạt 2 tắt; bật đèn vàng Mức 1.';
  } else if (envCode === 'S2') {
    statusTitle = 'Cảnh báo Mức 1 (S2) — Nhiệt độ ao hơi thấp (24,0–27,0°C)';
    diagnosisText = `Nhiệt độ giảm còn ${T.toFixed(1)}°C dưới dải lý tưởng 27,0°C.`;
    icActionText = 'Duy trì Quạt 1 theo lịch, Quạt 2 tắt; bật đèn vàng cảnh báo Mức 1.';
  } else if (envCode === 'S3') {
    statusTitle = 'Cảnh báo Mức 1 (S3) — Độ pH lệch khỏi dải lý tưởng';
    diagnosisText = `pH đạt ${ph.toFixed(2)} lệch khỏi dải 7,5–8,5.`;
    icActionText = 'Duy trì Quạt 1 theo lịch, Quạt 2 tắt; bật đèn vàng Mức 1 để người nuôi kiểm tra và điều chỉnh.';
  }

  // Shrimp stress factor 0..1 for 2D/3D behavior visualization
  let shrimpStress = 0;
  if (alertLevel === 1) shrimpStress = 0.45;
  if (alertLevel === 2) shrimpStress = 0.88;
  if (fan1Spinning || fan2Spinning) {
    shrimpStress = Math.max(0.05, shrimpStress - 0.15);
  }
  if (activeFaultCode === 'F1' || activeFaultCode === 'F2' || activeFaultCode === 'F4') {
    shrimpStress = Math.min(1, shrimpStress + 0.1);
  }

  return {
    envCode,
    activeEnvCodes,
    activeFaultCode,
    primaryBadge,
    alertLevel,
    ledColor,
    buzzerOn,
    fan1Commanded,
    fan2Commanded,
    fan1RelayOut,
    fan2RelayOut,
    fan1Spinning,
    fan2Spinning,
    fan1SpeedRatio,
    voltageLogic,
    adc12Current,
    fan1CurrentAmp,
    i2cAck,
    tempQ88: toSignedQ88(T),
    phQ88: toSignedQ88(ph),
    doQ88: toSignedQ88(doValue),
    salQ88: toSignedQ88(salinity),
    ecCompK: getEcLutFactor(T),
    statusTitle,
    diagnosisText,
    icActionText,
    shrimpStress,
  };
}

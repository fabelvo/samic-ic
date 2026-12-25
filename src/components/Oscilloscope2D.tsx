import React, { useEffect, useRef } from 'react';
import { ADC_NOMINAL_MAX, ADC_NOMINAL_MIN, type SimEvaluation, type SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';

interface Oscilloscope2DProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
}

interface SamplePoint {
  t: number;
  ph: number;
  adc: number;
  vLogic: number;
  ack: boolean;
}

export const Oscilloscope2D: React.FC<Oscilloscope2DProps> = ({ inputs, evalState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVisible = useInViewport(canvasRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });
  const historyRef = useRef<SamplePoint[]>([]);

  useEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);

  useEffect(() => {
    stateRef.current = { inputs, evalState };
  }, [inputs, evalState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-fill 140 points
    const init: SamplePoint[] = [];
    for (let i = 0; i < 140; i++) {
      init.push({
        t: stateRef.current.inputs.temperature,
        ph: stateRef.current.inputs.ph,
        adc: stateRef.current.evalState.adc12Current,
        vLogic: stateRef.current.evalState.voltageLogic,
        ack: stateRef.current.evalState.i2cAck,
      });
    }
    historyRef.current = init;

    let frame = 0;
    let animId = 0;

    const render = () => {
      animId = requestAnimationFrame(render);
      if (!visibleRef.current) return;
      frame++;
      if (frame % 2 !== 0) return; // Crisp 30fps oscilloscope -> halves CPU load
      const { inputs: curIn, evalState: curEval } = stateRef.current;

      if (frame % 4 === 0) {
        const arr = historyRef.current;
        arr.push({
          t: curIn.temperature + Math.sin(frame * 0.08) * 0.08,
          ph: curIn.ph + Math.cos(frame * 0.07) * 0.02,
          adc: curEval.adc12Current + Math.round(Math.sin(frame * 0.19) * 18),
          vLogic: curEval.voltageLogic,
          ack: curEval.i2cAck,
        });
        if (arr.length > 150) arr.shift();
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const W = rect.width;
      const H = rect.height;
      ctx.fillStyle = '#06141d';
      ctx.fillRect(0, 0, W, H);

      const hist = historyRef.current;
      const leftPad = 56;
      const rightPad = 14;
      const plotW = W - leftPad - rightPad;

      // 3 Waveform Tracks + 1 I2C Logic Analyzer Track
      const trackH = (H - 22) / 4;

      const drawGrid = (y0: number, h: number, label: string, valText: string, color: string) => {
        ctx.strokeStyle = 'rgba(132, 206, 224, 0.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(leftPad, y0 + 2, plotW, h - 6);

        ctx.fillStyle = color;
        ctx.font = 'bold 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, 8, y0 + 16);
        ctx.fillStyle = '#ebf5f8';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(valText, 8, y0 + 32);
      };

      // --- TRACK 1: Temperature (20..38 °C) ---
      const y1 = 4;
      drawGrid(y1, trackH, 'CH1 T°C', `${curIn.temperature.toFixed(1)}°C`, '#1bd6c9');
      const mapT = (v: number) => y1 + trackH - 6 - ((v - 20) / 18) * (trackH - 12);
      // Ideal Band 27..31
      ctx.fillStyle = 'rgba(40, 209, 134, 0.12)';
      ctx.fillRect(leftPad, mapT(31), plotW, mapT(27) - mapT(31));
      ctx.strokeStyle = '#1bd6c9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      hist.forEach((p, i) => {
        const px = leftPad + (i / (hist.length - 1)) * plotW;
        const py = mapT(p.t);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // --- TRACK 2: pH (6.0..10.0) ---
      const y2 = y1 + trackH;
      drawGrid(y2, trackH, 'CH2 pH', curIn.ph.toFixed(2), '#4ba8f5');
      const mapPh = (v: number) => y2 + trackH - 6 - ((v - 6) / 4) * (trackH - 12);
      ctx.fillStyle = 'rgba(40, 209, 134, 0.12)';
      ctx.fillRect(leftPad, mapPh(8.5), plotW, mapPh(7.5) - mapPh(8.5));
      ctx.strokeStyle = '#4ba8f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      hist.forEach((p, i) => {
        const px = leftPad + (i / (hist.length - 1)) * plotW;
        const py = mapPh(p.ph);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // --- TRACK 3: ADC 12-bit Fan Current (0..4095) + V_Logic ---
      const y3 = y2 + trackH;
      drawGrid(y3, trackH, 'ADC12 I', `${curEval.adc12Current}`, '#ebb75a');
      const mapAdc = (v: number) => y3 + trackH - 6 - (Math.max(0, Math.min(4095, v)) / 4095) * (trackH - 12);
      // Nominal safe band 1400..3100
      ctx.fillStyle = 'rgba(235, 183, 90, 0.11)';
      ctx.fillRect(leftPad, mapAdc(ADC_NOMINAL_MAX), plotW, mapAdc(ADC_NOMINAL_MIN) - mapAdc(ADC_NOMINAL_MAX));
      ctx.strokeStyle = '#ebb75a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      hist.forEach((p, i) => {
        const px = leftPad + (i / (hist.length - 1)) * plotW;
        const py = mapAdc(p.adc);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Overlay V_Logic square wave
      ctx.strokeStyle = 'rgba(244, 88, 95, 0.65)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      hist.forEach((p, i) => {
        const px = leftPad + (i / (hist.length - 1)) * plotW;
        const py = p.vLogic === 1 ? y3 + 12 : y3 + trackH - 10;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // --- TRACK 4: Live I2C Logic Analyzer (SCL & SDA Frame) ---
      const y4 = y3 + trackH;
      drawGrid(y4, trackH, 'I2C BUS', curEval.i2cAck ? 'ACK' : 'NACK!', curEval.i2cAck ? '#28d186' : '#f4585f');

      const bitsCount = 26;
      const bitW = plotW / bitsCount;
      const sclTop = y4 + 9;
      const sclBot = y4 + trackH * 0.36;
      const sdaTop = y4 + trackH * 0.46;
      const sdaBot = y4 + trackH - 20;

      // Generate live I2C bit pattern from Q8.8 Temp bits
      const qBits = curEval.tempQ88.bits;
      const shift = Math.floor(frame / 18) % 4;
      const sdaPattern: number[] = [
        1, 0, // START
        1, 0, 0, 1, 0, 0, 0, 1, // Addr 0x48 + R
        curEval.i2cAck ? 0 : 1, // ACK=0 / NACK=1
        ...qBits.slice(0, 12).split('').map((c) => Number(c)),
        curEval.i2cAck ? 0 : 1, // ACK/NACK
        0, 1, // STOP
      ];

      // Draw SCL clock wave
      ctx.strokeStyle = '#658494';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < bitsCount; i++) {
        const x0 = leftPad + i * bitW;
        const xm = x0 + bitW * 0.5;
        const x1 = x0 + bitW;
        if (i === 0 || i === bitsCount - 1) {
          ctx.lineTo(x0, sclTop);
          ctx.lineTo(x1, sclTop);
        } else {
          ctx.lineTo(x0, sclBot);
          ctx.lineTo(xm, sclBot);
          ctx.lineTo(xm, sclTop);
          ctx.lineTo(x1, sclTop);
        }
      }
      ctx.stroke();

      // Draw SDA data wave
      ctx.strokeStyle = curEval.i2cAck ? '#1bd6c9' : '#f4585f';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < bitsCount; i++) {
        const bit = sdaPattern[(i + (curEval.i2cAck ? 0 : shift)) % sdaPattern.length];
        const x0 = leftPad + i * bitW;
        const x1 = x0 + bitW;
        const yVal = bit === 1 ? sdaTop : sdaBot;
        if (i === 0) ctx.moveTo(x0, yVal);
        else ctx.lineTo(x0, yVal);
        ctx.lineTo(x1, yVal);
      }
      ctx.stroke();

      // Label I2C segments cleanly below SDA wave
      const lblY = y4 + trackH - 7;
      ctx.fillStyle = '#9ab7c5';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('START', leftPad + 4, lblY);
      ctx.fillText('ADDR 0x48', leftPad + bitW * 3, lblY);
      ctx.fillStyle = curEval.i2cAck ? '#28d186' : '#f4585f';
      ctx.fillText(curEval.i2cAck ? 'ACK' : 'NACK (E1)', leftPad + bitW * 9.5, lblY);
      ctx.fillStyle = '#1bd6c9';
      ctx.fillText(`DATA ${curEval.tempQ88.hex}`, leftPad + bitW * 13.5, lblY);

      ctx.restore();
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="panel-card" style={{ overflow: 'hidden' }}>
      <div className="panel-header">
        <h3 className="panel-title">Dao động ký Số 4 Kênh &amp; Giải mã Bus I2C Thời gian thực</h3>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-muted)' }}>
          Temp · pH · ADC 12-bit · SCL/SDA
        </span>
      </div>
      <div style={{ height: 295, width: '100%' }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
};

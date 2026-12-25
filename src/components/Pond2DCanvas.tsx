import React, { useEffect, useRef } from 'react';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';

interface Pond2DCanvasProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
}

export const Pond2DCanvas: React.FC<Pond2DCanvasProps> = ({ inputs, evalState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVisible = useInViewport(canvasRef);
  const visibleRef = useRef(true);
  const stateRef = useRef({ inputs, evalState });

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

    // Persistent particles (water streamlines + shrimp)
    const flowParticles = Array.from({ length: 140 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: 0,
      vy: 0,
      life: Math.random(),
    }));

    const shrimps = Array.from({ length: 55 }, () => ({
      x: 0.14 + Math.random() * 0.72,
      y: 0.14 + Math.random() * 0.72,
      angle: Math.random() * Math.PI * 2,
      speed: 0.0008 + Math.random() * 0.001,
      wiggle: Math.random() * Math.PI * 2,
    }));

    let animId = 0;
    let time = 0;

    const render = () => {
      animId = requestAnimationFrame(render);
      if (!visibleRef.current) return;
      time += 0.016;
      const { inputs: curIn, evalState: curEval } = stateRef.current;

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

      // Background dike
      ctx.fillStyle = '#07161f';
      ctx.fillRect(0, 0, W, H);

      // Pond basin area
      const padL = 24;
      const padT = 28;
      const pondW = W - 150;
      const pondH = H - 56;

      // Pond border
      ctx.strokeStyle = 'rgba(132, 206, 224, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(padL, padT, pondW, pondH, 16);
      ctx.stroke();

      // Thermal & pH background gradient inside pond
      const tNorm = Math.max(0, Math.min(1, (curIn.temperature - 22) / 14)); // 0=cold, 1=hot
      const r = Math.round(12 + tNorm * 58);
      const g = Math.round(78 + (1 - Math.abs(tNorm - 0.5) * 1.4) * 44);
      const b = Math.round(115 - tNorm * 48);

      const grad = ctx.createRadialGradient(
        padL + pondW * 0.45,
        padT + pondH * 0.5,
        20,
        padL + pondW * 0.5,
        padT + pondH * 0.5,
        pondW * 0.7
      );
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.88)`);
      grad.addColorStop(1, `rgba(${Math.max(5, r - 12)}, ${Math.max(30, g - 28)}, ${Math.max(40, b - 25)}, 0.96)`);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padL, padT, pondW, pondH, 16);
      ctx.clip();
      ctx.fillStyle = grad;
      ctx.fillRect(padL, padT, pondW, pondH);

      // Grid lines inside pond (measurement scale)
      ctx.strokeStyle = 'rgba(235, 245, 248, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = padL + 40; gx < padL + pondW; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, padT);
        ctx.lineTo(gx, padT + pondH);
        ctx.stroke();
      }
      for (let gy = padT + 40; gy < padT + pondH; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(padL + pondW, gy);
        ctx.stroke();
      }

      // Aerator Wake & Oxygenated Plumes
      const fan1X = padL + pondW * 0.32;
      const fan1Y = padT + pondH * 0.28;
      const fan2X = padL + pondW * 0.32;
      const fan2Y = padT + pondH * 0.72;

      const drawWake = (fx: number, fy: number, active: boolean, ratio: number, color: string) => {
        if (!active) return;
        const wakeLen = (pondW * 0.48) * Math.max(0.45, ratio);
        const wGrad = ctx.createLinearGradient(fx, fy, fx + wakeLen, fy);
        wGrad.addColorStop(0, color);
        wGrad.addColorStop(1, 'rgba(27, 214, 201, 0)');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.moveTo(fx, fy - 24);
        ctx.lineTo(fx + wakeLen, fy - 52);
        ctx.lineTo(fx + wakeLen, fy + 52);
        ctx.lineTo(fx, fy + 24);
        ctx.closePath();
        ctx.fill();
      };

      drawWake(fan1X, fan1Y, curEval.fan1Spinning, curEval.fan1SpeedRatio, 'rgba(27, 214, 201, 0.36)');
      drawWake(fan2X, fan2Y, curEval.fan2Spinning, 1.0, 'rgba(40, 209, 134, 0.34)');

      // Advected water flow particles (circular pond circulation)
      const flowPower = (curEval.fan1Spinning ? 1.2 * curEval.fan1SpeedRatio : 0.15) + (curEval.fan2Spinning ? 1.1 : 0);
      ctx.strokeStyle = 'rgba(184, 247, 255, 0.45)';
      ctx.lineWidth = 1.4;
      flowParticles.forEach((p) => {
        const px = padL + p.x * pondW;
        const py = padT + p.y * pondH;
        const cx = padL + pondW * 0.52;
        const cy = padT + pondH * 0.5;
        const dx = px - cx;
        const dy = py - cy;
        // Clockwise vortex pushed by paddlewheels
        const vx = (-dy * 0.008 + (px < cx + 50 ? 0.5 : -0.15)) * flowPower;
        const vy = (dx * 0.008) * flowPower;
        p.x += vx / pondW;
        p.y += vy / pondH;
        p.life += 0.012;
        if (p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98 || p.life > 1) {
          p.x = 0.08 + Math.random() * 0.84;
          p.y = 0.08 + Math.random() * 0.84;
          p.life = 0;
        }
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + vx * 5.5, py + vy * 5.5);
        ctx.stroke();
      });

      // Shrimp School (2D stylized shrimp markers)
      const stress = curEval.shrimpStress;
      shrimps.forEach((s) => {
        s.angle += (Math.random() - 0.5) * (0.08 + stress * 0.28);
        const sp = s.speed * (1 + stress * 2.2);
        s.x += Math.cos(s.angle) * sp;
        s.y += Math.sin(s.angle) * sp;
        if (s.x < 0.06 || s.x > 0.94) s.angle = Math.PI - s.angle;
        if (s.y < 0.08 || s.y > 0.92) s.angle = -s.angle;
        s.x = Math.max(0.05, Math.min(0.95, s.x));
        s.y = Math.max(0.06, Math.min(0.94, s.y));

        const sx = padL + s.x * pondW;
        const sy = padT + s.y * pondH;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.angle);
        ctx.fillStyle = stress > 0.6 ? '#ff9f80' : '#f2c6ae';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Tail
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(-9, -2.5);
        ctx.lineTo(-9, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Draw 2D Paddlewheel Aerator Units
      const drawFan2D = (x: number, y: number, label: string, spinning: boolean, ratio: number, fault: string | null) => {
        ctx.save();
        ctx.translate(x, y);
        // Pontoon body
        ctx.fillStyle = '#143342';
        ctx.strokeStyle = fault ? '#f4585f' : spinning ? '#1bd6c9' : '#587887';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-24, -34, 48, 68, 6);
        ctx.fill();
        ctx.stroke();

        // Spinning paddle bars
        const phase = spinning ? time * 14 * Math.max(0.4, ratio) : 0;
        for (let row = -20; row <= 20; row += 20) {
          const offset = Math.sin(phase + row) * 6;
          ctx.fillStyle = spinning ? '#ebb75a' : '#5d737e';
          ctx.fillRect(-14, row - 4 + offset * 0.35, 28, 8);
        }

        // Label badge
        ctx.fillStyle = '#06141d';
        ctx.fillRect(-34, -52, 68, 16);
        ctx.fillStyle = fault ? '#f4585f' : spinning ? '#28d186' : '#9ab7c5';
        ctx.font = 'bold 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(fault ? `${label} (${fault})` : `${label}: ${spinning ? 'BẬT' : 'TẮT'}`, 0, -40);
        ctx.restore();
      };

      const fan1FaultLabel = ['F1', 'F2', 'F3', 'F4', 'F5'].includes(curEval.activeFaultCode) ? curEval.activeFaultCode : null;
      drawFan2D(fan1X, fan1Y, 'QUẠT 1', curEval.fan1Spinning, curEval.fan1SpeedRatio, fan1FaultLabel);
      drawFan2D(fan2X, fan2Y, 'QUẠT 2', curEval.fan2Spinning, 1.0, null);

      // Draw Floating I2C Sensor Buoy
      const buoyX = padL + pondW * 0.78;
      const buoyY = padT + pondH * 0.42;
      // Expanding sonar ring
      const ringR = 14 + ((time * 26) % 28);
      ctx.strokeStyle = curEval.i2cAck
        ? `rgba(27, 214, 201, ${1 - (ringR - 14) / 28})`
        : `rgba(244, 88, 95, ${1 - (ringR - 14) / 28})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(buoyX, buoyY, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Wiper sweep arc if active
      if (curIn.wiperActive) {
        ctx.strokeStyle = '#1bd6c9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(buoyX, buoyY, 20, time * 5, time * 5 + 1.4);
        ctx.stroke();
      }

      ctx.fillStyle = '#e69c24';
      ctx.beginPath();
      ctx.arc(buoyX, buoyY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#07161f';
      ctx.beginPath();
      ctx.arc(buoyX, buoyY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ebf5f8';
      ctx.font = 'bold 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(curEval.i2cAck ? 'PHAO I2C (T + pH)' : 'I2C NACK (E1)', buoyX, buoyY - 19);

      ctx.restore(); // end pond clip

      // Right Shore: SAMIC Control Cabinet + Cables
      const cabX = padL + pondW + 22;
      const cabY = padT + pondH * 0.25;
      const cabW = 106;
      const cabH = 148;

      // I2C Wire from Buoy to Cabinet
      ctx.strokeStyle = curEval.i2cAck ? '#1bd6c9' : '#f4585f';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -time * 36;
      ctx.beginPath();
      ctx.moveTo(buoyX + 12, buoyY);
      ctx.lineTo(cabX, cabY + 42);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cabinet box
      ctx.fillStyle = '#0d222f';
      ctx.strokeStyle = 'rgba(132, 206, 224, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cabX, cabY, cabW, cabH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ebf5f8';
      ctx.font = 'bold 11.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TỦ ĐIỆN SAMIC', cabX + cabW / 2, cabY + 20);

      // 3 Alarm LEDs inside cabinet
      const leds: { color: string; active: boolean; lbl: string }[] = [
        { color: '#28d186', active: curEval.ledColor === 'green', lbl: 'OK' },
        { color: '#ebb75a', active: curEval.ledColor === 'yellow', lbl: 'M1' },
        { color: '#f4585f', active: curEval.ledColor === 'red', lbl: 'M2' },
      ];
      leds.forEach((l, i) => {
        const lx = cabX + 24 + i * 29;
        const ly = cabY + 48;
        ctx.fillStyle = l.active ? l.color : '#172b36';
        ctx.beginPath();
        ctx.arc(lx, ly, 8, 0, Math.PI * 2);
        ctx.fill();
        if (l.active) {
          ctx.strokeStyle = l.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(lx, ly, 11.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#9ab7c5';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(l.lbl, lx, ly + 20);
      });

      // Live readout inside cabinet
      ctx.fillStyle = '#1bd6c9';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.fillText(`FSM: ${curEval.primaryBadge}`, cabX + cabW / 2, cabY + 95);
      ctx.fillStyle = '#9ab7c5';
      ctx.font = '10.5px "JetBrains Mono", monospace';
      ctx.fillText(`ADC: ${curEval.adc12Current}`, cabX + cabW / 2, cabY + 114);
      ctx.fillText(`V_LOG: ${curEval.voltageLogic}`, cabX + cabW / 2, cabY + 131);

      // Top Header Caption inside 2D pond canvas
      ctx.fillStyle = '#9ab7c5';
      ctx.font = '600 11.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `Mô phỏng Thủy động lực & Đàn tôm 2D · Mật độ 150–300 con/m² · Nhiệt: ${curIn.temperature.toFixed(1)}°C · pH: ${curIn.ph.toFixed(2)}`,
        padL,
        18
      );

      ctx.restore();
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="panel-card" style={{ overflow: 'hidden' }}>
      <div className="panel-header">
        <h3 className="panel-title">Bản đồ 2D Thủy động lực, Nhiệt độ &amp; Hành vi Đàn tôm</h3>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--signal-aqua)' }}>
          60 FPS · Realtime Hydro-Flow
        </span>
      </div>
      <div style={{ height: 320, width: '100%' }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
};

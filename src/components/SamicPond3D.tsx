import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { World, type WorldFault, type WorldQuality, type WorldView } from '../samic3d/scene/world.js';
import type { SimEvaluation, SimInputs } from '../engine/samicEngine';
import { useInViewport } from '../hooks/useInViewport';
import { useFullscreen } from '../hooks/useFullscreen';

interface SamicPond3DProps {
  inputs: SimInputs;
  evalState: SimEvaluation;
  active?: boolean;
  showHud?: boolean;
  embed?: boolean;
}

const FIXED_HOUR = 14; // Cố định 14:00 (2 giờ chiều)

const VIEW_BUTTONS: { id: WorldView; label: string }[] = [
  { id: 'all', label: 'Toàn cảnh' },
  { id: 'fan', label: 'Quạt nước' },
  { id: 'box', label: 'Tủ điện' },
  { id: 'probe', label: 'Đầu dò' },
  { id: 'under', label: 'Dưới nước' },
];

const QUALITY_OPTIONS: { id: WorldQuality; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'Cao' },
  { id: '4k', label: '4K' },
  { id: 'low', label: 'Thấp' },
];

function toWorldSim(inputs: SimInputs, evalState: SimEvaluation) {
  const alarm = evalState.alertLevel === 0 ? '00' : evalState.alertLevel === 1 ? '01' : '10';
  const injected: WorldFault = evalState.activeFaultCode === 'NONE' ? null : evalState.activeFaultCode;
  return {
    fan1: evalState.fan1RelayOut,
    running1: evalState.fan1Spinning,
    fan2: evalState.fan2Spinning,
    volt: evalState.voltageLogic === 1,
    alarm: alarm as '00' | '01' | '10',
    irq: evalState.alertLevel === 2 || evalState.activeFaultCode !== 'NONE',
    injected,
    t: inputs.temperature,
    ph: inputs.ph,
  };
}

export const SamicPond3D: React.FC<SamicPond3DProps> = ({
  inputs,
  evalState,
  active = true,
  showHud = true,
  embed = false,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<World | null>(null);

  const isVisible = useInViewport(stageRef);
  const { isFullscreen, toggleFullscreen } = useFullscreen(stageRef);

  const activeRef = useRef(active);
  const visibleRef = useRef(isVisible);
  const fullscreenRef = useRef(isFullscreen);
  const latestSimRef = useRef(toWorldSim(inputs, evalState));

  const [currentView, setCurrentView] = useState<WorldView | null>('all');
  const [quality, setQuality] = useState<WorldQuality>('auto');

  useEffect(() => {
    activeRef.current = active;
    if (active && worldRef.current && canvasRef.current) {
      const id = requestAnimationFrame(() => {
        const c = canvasRef.current;
        if (c && c.clientWidth > 0 && c.clientHeight > 0) {
          worldRef.current?.setSize(c.clientWidth, c.clientHeight);
        }
      });
      return () => cancelAnimationFrame(id);
    }
  }, [active]);

  useEffect(() => {
    visibleRef.current = isVisible;
  }, [isVisible]);

  useEffect(() => {
    fullscreenRef.current = isFullscreen;
    if (worldRef.current && canvasRef.current) {
      const id = requestAnimationFrame(() => {
        const c = canvasRef.current;
        if (c && c.clientWidth > 0 && c.clientHeight > 0) {
          worldRef.current?.setSize(c.clientWidth, c.clientHeight);
        }
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isFullscreen]);

  // Sync simulation state into World
  useEffect(() => {
    const sim = toWorldSim(inputs, evalState);
    latestSimRef.current = sim;
    worldRef.current?.setSim(sim);
  }, [inputs, evalState]);

  // Initialize exactly one World instance for this canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!worldRef.current) {
      const world = new World(canvas);
      world.setHour(FIXED_HOUR, true);
      world.setSim(latestSimRef.current);
      world.onUserCamera = () => setCurrentView(null);
      worldRef.current = world;
    }

    const world = worldRef.current;

    const syncSize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) world.setSize(w, h);
    };
    syncSize();

    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    window.addEventListener('resize', syncSize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const view = (['all', 'fan', 'box', 'probe', 'under'] as WorldView[])[Number(e.key) - 1];
      if (view) {
        setCurrentView(view);
        world.flyTo(view);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let last = performance.now();
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const canRender =
        activeRef.current &&
        (visibleRef.current || fullscreenRef.current) &&
        !document.hidden &&
        canvas.clientWidth > 0 &&
        canvas.clientHeight > 0;
      if (!canRender) {
        last = now;
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      world.render(dt);
      world.adapt(dt);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleFlyTo = (view: WorldView) => {
    setCurrentView(view);
    worldRef.current?.flyTo(view);
  };

  const handleQuality = (q: WorldQuality) => {
    setQuality(q);
    worldRef.current?.setQuality(q);
  };

  return (
    <div
      ref={stageRef}
      className={`canvas-stage ${isFullscreen ? 'is-fullscreen' : ''}`}
      style={embed ? { height: '100vh', borderRadius: 0, border: 'none' } : undefined}
    >
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
      />

      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          zIndex: 12,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <div className="camera-bar" style={{ position: 'static', pointerEvents: 'auto' }}>
          {VIEW_BUTTONS.map((btn) => (
            <button
              key={btn.id}
              type="button"
              className={`cam-btn ${currentView === btn.id ? 'active' : ''}`}
              onClick={() => handleFlyTo(btn.id)}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto' }}>
          <select
            aria-label="Chất lượng đồ họa"
            className="cam-btn"
            value={quality}
            onChange={(e) => handleQuality(e.target.value as WorldQuality)}
            style={{ cursor: 'pointer', paddingRight: 8 }}
          >
            {QUALITY_OPTIONS.map((q) => (
              <option key={q.id} value={q.id} style={{ background: '#051017', color: '#e6f5f8' }}>
                {q.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="fullscreen-btn"
            style={{ position: 'static' }}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          </button>
        </div>
      </div>

      {showHud && (
        <div className="hud-telemetry-bar">
          <div className="hud-pill">
            <div className="hud-lbl">Nhiệt độ (I2C)</div>
            <div
              className="hud-val"
              style={{
                color:
                  inputs.temperature > 31 || inputs.temperature < 27
                    ? 'var(--signal-gold)'
                    : 'var(--signal-aqua)',
              }}
            >
              {evalState.i2cAck ? `${inputs.temperature.toFixed(1)} °C` : 'NACK'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Độ pH (I2C)</div>
            <div
              className="hud-val"
              style={{
                color:
                  inputs.ph < 7.5 || inputs.ph > 8.5 ? 'var(--signal-gold)' : 'var(--signal-aqua)',
              }}
            >
              {evalState.i2cAck ? inputs.ph.toFixed(2) : 'NACK'}
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Dòng ADC 12-bit</div>
            <div className="hud-val">
              {evalState.adc12Current}{' '}
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                ({evalState.fan1CurrentAmp}A)
              </span>
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Quạt 1 / Quạt 2</div>
            <div className="hud-val">
              <span
                style={{
                  color: evalState.fan1Spinning ? 'var(--signal-emerald)' : 'var(--ink-muted)',
                }}
              >
                {evalState.fan1Spinning ? 'BẬT' : 'TẮT'}
              </span>
              {' / '}
              <span
                style={{
                  color: evalState.fan2Spinning ? 'var(--signal-aqua)' : 'var(--ink-muted)',
                }}
              >
                {evalState.fan2Spinning ? 'BẬT' : 'TẮT'}
              </span>
            </div>
          </div>
          <div className="hud-pill">
            <div className="hud-lbl">Trạng thái</div>
            <div
              className="hud-val"
              style={{
                color:
                  evalState.alertLevel === 2
                    ? 'var(--signal-crimson)'
                    : evalState.alertLevel === 1
                    ? 'var(--signal-gold)'
                    : 'var(--signal-emerald)',
              }}
            >
              {evalState.primaryBadge}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

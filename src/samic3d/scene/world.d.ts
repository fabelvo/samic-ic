import type * as THREE from 'three';

export type WorldView = 'all' | 'fan' | 'box' | 'probe' | 'tall' | 'under';
export type WorldQuality = 'auto' | '4k' | 'high' | 'low';
export type WorldFault = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'E1' | null;
export type WorldAlarm = '00' | '01' | '10' | '11';

export interface WorldSimState {
  fan1: boolean;
  running1: boolean;
  fan2: boolean;
  volt: boolean;
  alarm: WorldAlarm;
  irq: boolean;
  injected: WorldFault;
  t?: number;
  ph?: number;
}

export interface WorldProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export declare const VIEWS: Record<
  WorldView,
  { pos: [number, number, number]; target: [number, number, number] }
>;

export declare const ANCHORS: {
  fan1: THREE.Vector3;
  fan2: THREE.Vector3;
  box: THREE.Vector3;
  probe: THREE.Vector3;
};

export declare class World {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  quality: WorldQuality;
  hour: number;
  view: WorldView | 'cinema';
  hero: boolean;
  cinema: boolean;
  flight: unknown;
  onUserCamera?: () => void;

  constructor(canvas: HTMLCanvasElement);
  setSize(w: number, h: number): void;
  setQuality(q: WorldQuality): void;
  setHour(h: number, force?: boolean): void;
  setSim(s: WorldSimState): void;
  flyTo(name: WorldView, instant?: boolean): void;
  setHero(on: boolean): void;
  project(v: THREE.Vector3, out: WorldProjectedPoint): WorldProjectedPoint;
  adapt(dt: number): void;
  render(dt: number): void;
}

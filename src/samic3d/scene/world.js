import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky, sunState } from './sky.js';
import { createWater } from './water.js';
import { createLand } from './land.js';
import { createFlora } from './flora.js';
import { createAerators } from './aerators.js';
import { createCabinet, CABINET } from './cabinet.js';
import { createLife } from './life.js';
import { clamp, POND } from './util.js';

export const VIEWS = {
  all: { pos: [24.5, 10.5, 25], target: [-2, 0, -0.5] },
  fan: { pos: [3.5, 2.3, 0.4], target: [-4.5, 0.25, -6.5] },
  box: { pos: [10.7, 3.0, 12.0], target: [9.35, 2.55, 16.5] },
  probe: { pos: [9.6, 2.7, 8.8], target: [5.7, -0.1, 12.5] },
  tall: { pos: [22, 21, 30], target: [-1, -1, 0] },
  under: { pos: [6.2, -0.62, 6.4], target: [0, -0.95, 0] },
};

export const ANCHORS = {
  fan1: new THREE.Vector3(-2.2, 1.45, -6.5),
  fan2: new THREE.Vector3(2.2, 1.45, 6.5),
  box: new THREE.Vector3(CABINET.x, 4.1, CABINET.z),
  probe: new THREE.Vector3(5.2, 0.85, 11.4),
};

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#ffffff', 0.0042);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.12, 900);
    this.camera.layers.enable(1);
    this.camera.position.set(...VIEWS.all.pos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(...VIEWS.all.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 75;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener('start', () => { this.flight = null; this.cinema = false; this.onUserCamera?.(); });

    this.sky = createSky();
    scene.add(this.sky.dome);
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(this.sky.dome.geometry, this.sky.material));
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.camera.left = -34; s.camera.right = 34; s.camera.top = 30; s.camera.bottom = -30;
    s.camera.near = 1; s.camera.far = 140;
    s.bias = -0.0004;
    s.normalBias = 0.035;
    s.mapSize.set(2048, 2048);
    this.hemi = new THREE.HemisphereLight('#fff', '#333', 1);
    scene.add(this.sun, this.sun.target, this.hemi);

    this.water = createWater();
    this.land = createLand();
    this.flora = createFlora();
    this.aerators = createAerators();
    this.cabinet = createCabinet(this.land);
    this.life = createLife();
    scene.add(this.water.water, this.land.group, this.flora.group, this.aerators.group, this.cabinet.group, this.life.group);

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.24, 0.45, 1.35);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.quality = 'auto';
    this.autoScale = Math.min(window.devicePixelRatio || 1, 1.5);
    this.frameTimes = [];
    this.hour = 17.1;
    this.envHour = null;
    this.t = 0;
    this.view = 'all';
    this.hero = false;
    this.cinema = false;
    this.sim = { fan1: false, fan2: false, cmd1: false, fault: null, alarm: '00', volt: false, irq: false };
    this.water1 = new THREE.Color('#0d3b31');
    this.water2 = new THREE.Color('#2f6a4a');
    this.width = 1;
    this.height = 1;
    this.setHour(this.hour, true);
  }

  setSize(w, h) {
    this.width = Math.max(2, w);
    this.height = Math.max(2, h);
    this.camera.aspect = this.width / this.height;
    // màn hình dọc: mở rộng góc nhìn để vẫn thấy cả ao
    this.camera.fov = this.camera.aspect < 1 ? clamp(48 / Math.pow(this.camera.aspect, 0.55), 48, 76) : 48;
    this.applyOffset();
    this.applyResolution();
  }

  applyOffset() {
    const { width: w, height: h } = this;
    if (this.hero && w > 900) this.camera.setViewOffset(w, h, -w * 0.17, 0, w, h);
    else if (this.hero) this.camera.setViewOffset(w, h, 0, h * 0.16, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  setQuality(q) {
    this.quality = q;
    this.frameTimes = [];
    const size = q === '4k' ? 4096 : q === 'low' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.bloom.enabled = q !== 'low';
    this.applyResolution();
  }

  pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const { width: w, height: h } = this;
    if (this.quality === '4k') {
      const target = Math.sqrt((3840 * 2160) / (w * h));
      return Math.min(Math.max(target, 1), 4);
    }
    if (this.quality === 'high') return Math.min(dpr, 2);
    if (this.quality === 'low') return Math.min(dpr, 0.85);
    return this.autoScale;
  }

  applyResolution() {
    let pr = this.pixelRatio();
    const max = this.renderer.capabilities.maxTextureSize;
    pr = Math.min(pr, max / Math.max(this.width, this.height));
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(this.width, this.height);
    const bw = Math.round(this.width * pr), bh = Math.round(this.height * pr);
    const k = this.quality === 'low' ? 0.3 : this.quality === '4k' ? 0.6 : 0.55;
    this.water.target.setSize(Math.max(2, Math.min(2048, Math.round(bw * k))), Math.max(2, Math.min(1280, Math.round(bh * k))));
    this.aerators.setPointScale(bh * 0.62);
  }

  setHour(h, force = false) {
    this.hour = h;
    const s = sunState(h);
    this.sunInfo = s;
    const u = this.sky.uniforms;
    u.uSun.value.copy(s.sun);
    u.uMoon.value.copy(s.moon);
    u.uZenith.value.copy(s.zenith);
    u.uHorizon.value.copy(s.horizon);
    u.uGlow.value.copy(s.glow);
    u.uNight.value = s.night;
    u.uHaze.value.copy(s.horizon).lerp(s.zenith, 0.25);
    this.sun.color.copy(s.light);
    this.sun.intensity = s.intensity;
    this.sun.position.copy(s.lightDir).multiplyScalar(60);
    this.hemi.color.copy(s.hemiSky);
    this.hemi.groundColor.copy(s.hemiGround);
    this.hemi.intensity = s.hemiI;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.92, 1.3, s.night);
    this.land.setNight(s.night);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.55, 0.8, s.night);
    if (force || this.envHour === null || Math.abs(h - this.envHour) > 0.2) this.envDirty = true;
  }

  updateEnv() {
    this.sky.uniforms.uDisk.value = 0;
    const next = this.pmrem.fromScene(this.envScene, 0, 0.1, 500);
    this.sky.uniforms.uDisk.value = 1;
    this.envTarget?.dispose();
    this.envTarget = next;
    this.scene.environment = next.texture;
    this.envHour = this.hour;
    this.envDirty = false;
  }

  setSim(s) {
    if (s.injected !== this.sim.fault) this.aerators.setFault(s.injected);
    this.sim = {
      fan1: s.running1, fan2: s.fan2, cmd1: s.fan1, fault: s.injected,
      alarm: s.alarm, volt: s.volt, irq: s.irq, t: s.t, ph: s.ph,
    };
    this.cabinet.setState({ ...this.sim, fan1: s.fan1, injected: s.injected });
  }

  flyTo(name, instant = false) {
    const v = VIEWS[name === 'all' && this.camera.aspect < 0.8 ? 'tall' : name];
    if (!v) return;
    this.view = name;
    this.cinema = false;
    const pos = new THREE.Vector3(...v.pos), target = new THREE.Vector3(...v.target);
    if (instant) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.flight = null;
      return;
    }
    this.flight = { t: 0, p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: target };
  }

  setHero(on) {
    this.hero = on;
    this.controls.enabled = !on;
    this.applyOffset();
    if (on) { this.view = 'all'; this.flight = null; this.cinema = false; }
  }

  moveCamera(dt) {
    const cam = this.camera, ctl = this.controls;
    if (this.hero) {
      const a = 0.78 + Math.sin(this.t * 0.045) * 0.42;
      cam.position.set(Math.sin(a) * 33, 9.5 + Math.sin(this.t * 0.08), Math.cos(a) * 33);
      ctl.target.set(-1, 0.4, -1);
      cam.lookAt(ctl.target);
      return;
    }
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / 1.6);
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2;
      cam.position.lerpVectors(f.p0, f.p1, k);
      if (f.p0.y > 0 !== f.p1.y > 0) cam.position.y += Math.sin(k * Math.PI) * 0.8;
      ctl.target.lerpVectors(f.t0, f.t1, k);
      if (f.t >= 1) this.flight = null;
    } else if (this.cinema) {
      const a = this.cinemaA = (this.cinemaA ?? 0.7) + dt * 0.055;
      const rad = 25 + Math.sin(a * 2.3) * 9;
      cam.position.lerp(new THREE.Vector3(Math.sin(a) * rad, 6 + Math.sin(a * 1.7) * 3.8, Math.cos(a) * rad * 0.85), Math.min(1, dt * 1.2));
      ctl.target.lerp(new THREE.Vector3(-1, 0.3, -0.5), Math.min(1, dt * 1.2));
    }
    ctl.update();
    if (this.flight) return;
    // giữ máy quay không chui vào đất
    const p = cam.position;
    if (this.view === 'under') {
      p.x = clamp(p.x, -POND.hx + 3, POND.hx - 3);
      p.z = clamp(p.z, -POND.hz + 3, POND.hz - 3);
      p.y = clamp(p.y, -1.45, -0.14);
      ctl.target.y = clamp(ctl.target.y, -1.4, -0.2);
    } else {
      const overWater = Math.abs(p.x) < POND.hx + 0.4 && Math.abs(p.z) < POND.hz + 0.4;
      p.y = Math.max(p.y, overWater ? 0.45 : 1.45);
      ctl.target.x = clamp(ctl.target.x, -30, 30);
      ctl.target.z = clamp(ctl.target.z, -24, 24);
      ctl.target.y = clamp(ctl.target.y, -0.6, 5);
    }
    cam.lookAt(ctl.target);
  }

  project(v, out) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.width;
    out.y = (-p.y * 0.5 + 0.5) * this.height;
    out.visible = p.z < 1 && p.x > -1 && p.x < 1 && p.y > -1 && p.y < 1;
    return out;
  }

  adapt(dt) {
    if (this.quality !== 'auto') return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 45) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    const max = Math.min(window.devicePixelRatio || 1, 2);
    let next = this.autoScale;
    if (avg > 1 / 40) next = Math.max(0.6, next * 0.84);
    else if (avg < 1 / 56) next = Math.min(max, next * 1.1);
    if (Math.abs(next - this.autoScale) > 0.04) { this.autoScale = next; this.applyResolution(); }
  }

  render(dt) {
    this.t += dt;
    const t = this.t;
    this.moveCamera(dt);
    const under = this.camera.position.y < 0;
    const s = this.sunInfo;
    if (this.envDirty) this.updateEnv();
    this.sky.uniforms.uTime.value = t;

    const sim = this.sim;
    const run = [sim.fan1, sim.fan2];
    run.cmd1 = sim.cmd1;
    this.aerators.update(t, dt, run, new THREE.Color().copy(s.light).multiplyScalar(0.32 + s.intensity * 0.1).add(s.hemiSky.clone().multiplyScalar(0.5)));
    this.flora.update(t, s.night);
    this.cabinet.update(t);
    this.life.under.visible = under;
    this.life.update(t, run, sim.fault, [9.62, 2.2, 16.38]);

    // màu nước lệch theo pH và nhiệt độ
    const ph = sim.ph ?? 8, temp = sim.t ?? 29;
    const acid = clamp((7.5 - ph) / 1.2, 0, 1), base = clamp((ph - 8.5) / 0.8, 0, 1), heat = clamp((temp - 31) / 4, 0, 1);
    const deep = new THREE.Color('#0d3b31').lerp(new THREE.Color('#4a3416'), acid).lerp(new THREE.Color('#2f5a10'), Math.max(base, heat * 0.6));
    const shallow = new THREE.Color('#2f6a4a').lerp(new THREE.Color('#8a6a2c'), acid).lerp(new THREE.Color('#6d9a1e'), Math.max(base, heat * 0.6));
    this.water1.lerp(deep, Math.min(1, dt * 1.5));
    this.water2.lerp(shallow, Math.min(1, dt * 1.5));

    const u = this.water.uniforms;
    u.uTime.value = t;
    u.uDeep.value.copy(this.water1);
    u.uShallow.value.copy(this.water2);
    u.uLightDir.value.copy(s.lightDir);
    u.uLight.value.copy(s.light).multiplyScalar(s.intensity / 3);
    u.uAmbient.value.copy(s.hemiSky).lerp(s.horizon, 0.3).multiplyScalar(0.45 + s.hemiI * 0.4);
    u.uNight.value = s.night;
    u.uFan.value.set(this.aerators.lines[0].power, this.aerators.lines[1].power);

    const fog = this.scene.fog;
    if (under) {
      fog.color.copy(this.water2).multiplyScalar(0.42 + s.intensity * 0.1);
      fog.density = 0.105;
      this.scene.background = fog.color;
    } else {
      fog.color.copy(s.horizon).lerp(s.zenith, 0.25);
      fog.density = 0.0042;
      this.scene.background = null;
    }
    this.sky.dome.visible = !under;
    u.uFog.value.copy(fog.color);
    if (!under) this.sky.uniforms.uHaze.value.copy(fog.color);
    u.uFogDensity.value = fog.density;

    if (!under) {
      this.sky.uniforms.uStar.value = 0.12;
      this.water.renderReflection(this.renderer, this.scene, this.camera);
      this.sky.uniforms.uStar.value = 1;
    }
    this.composer.render(dt);
  }
}

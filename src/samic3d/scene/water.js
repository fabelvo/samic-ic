import * as THREE from 'three';
import { POND, ringPath, normalTexture } from './util.js';

function pondShape(off) {
  const path = ringPath(POND, 12, 24);
  const s = new THREE.Shape(path.map((p) => new THREE.Vector2(p.x + p.nx * off, -(p.z + p.nz * off))));
  return s;
}

export function createWater() {
  // lưới dày để sóng quạt có thể đội mặt nước
  const nx = 220, nz = 160;
  const hx = POND.hx + 0.3, hz = POND.hz + 0.3, r = POND.r + 0.3;
  const geo = new THREE.PlaneGeometry(hx * 2, hz * 2, nx, nz);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const qx = Math.abs(x) - (hx - r), qz = Math.abs(z) - (hz - r);
    if (qx > 0 && qz > 0) {
      const l = Math.hypot(qx, qz);
      if (l > r) {
        x = Math.sign(x) * (hx - r + (qx / l) * r);
        z = Math.sign(z) * (hz - r + (qz / l) * r);
        p.setX(i, x); p.setZ(i, z);
      }
    }
  }

  const target = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  const uniforms = {
    tReflect: { value: target.texture },
    tNormal: { value: normalTexture(512, 6, 5, 11, 9) },
    uTexMatrix: { value: new THREE.Matrix4() },
    uTime: { value: 0 },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) },
    uLight: { value: new THREE.Color() },
    uAmbient: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color('#0c3830') },
    uShallow: { value: new THREE.Color('#2c6449') },
    uFog: { value: new THREE.Color() },
    uFogDensity: { value: 0.004 },
    uFan: { value: new THREE.Vector2(0, 0) },
    uNight: { value: 0 },
    uWind: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform mat4 uTexMatrix;
      uniform float uTime;
      uniform vec2 uFan;
      varying vec3 vWorld;
      varying vec4 vMirror;
      float wakeArea(vec2 p, float lineZ, float dir, float x0, float x1) {
        float d = (p.y - lineZ) * dir;
        return smoothstep(-0.2, 0.7, d) * exp(-max(d, 0.0) * 0.55) * smoothstep(x0 - 1.0, x0, p.x) * smoothstep(x1 + 1.0, x1, p.x);
      }
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec2 p = w.xz;
        float y = sin(p.x * 0.9 + uTime * 1.1) * 0.006 + sin(p.y * 1.3 - uTime * 0.9) * 0.006;
        float a = wakeArea(p, -6.5, 1.0, -9.5, 8.5) * uFan.x + wakeArea(p, 6.5, -1.0, -8.5, 9.5) * uFan.y;
        y += a * (sin(p.x * 7.0 + uTime * 9.0) * sin(p.y * 6.0 - uTime * 11.0) * 0.07 + 0.025);
        w.y += y;
        vWorld = w.xyz;
        vMirror = uTexMatrix * vec4(w.x, 0.0, w.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform sampler2D tReflect, tNormal;
      uniform float uTime, uFogDensity, uNight, uWind;
      uniform vec3 uLightDir, uLight, uAmbient, uDeep, uShallow, uFog;
      uniform vec2 uFan;
      varying vec3 vWorld;
      varying vec4 vMirror;

      vec2 nm(vec2 uv) { return texture2D(tNormal, uv).xy * 2.0 - 1.0; }

      // vệt bọt phía sau mỗi bánh quạt
      vec2 wake(vec2 p, float lineZ, float dir, float x0, float x1, float on) {
        if (on < 0.01) return vec2(0.0);
        float d = (p.y - lineZ) * dir;
        float inX = smoothstep(x0 - 0.9, x0 - 0.3, p.x) * smoothstep(x1 + 0.9, x1 + 0.3, p.x);
        float cell = (p.x - x0) / 3.4;
        float off = abs(fract(cell + 0.5) - 0.5) * 3.4;
        float width = 0.3 + max(d, 0.0) * 0.28;
        float column = smoothstep(width + 0.45, width * 0.35, off);
        float core = smoothstep(-0.45, 0.15, d) * exp(-max(d, 0.0) * 0.42) * column * inX;
        float spread = smoothstep(-0.2, 1.0, d) * exp(-max(d, 0.0) * 0.16) * inX;
        return vec2(core, spread) * on;
      }

      void main() {
        vec3 toCam = cameraPosition - vWorld;
        float dist = length(toCam);
        vec3 V = toCam / dist;
        vec2 p = vWorld.xz;

        vec2 wA = wake(p, -6.5, 1.0, -9.0, 8.0, uFan.x);
        vec2 wB = wake(p, 6.5, -1.0, -8.0, 9.0, uFan.y);
        float core = wA.x + wB.x;
        float spread = wA.y + wB.y;

        vec2 flow = vec2(0.0, (wA.y - wB.y) * 0.4);
        vec2 n = nm(p * 0.052 + vec2(uTime * 0.012, uTime * 0.008)) * 0.45
               + nm(p * 0.17 + vec2(-uTime * 0.021, uTime * 0.016)) * 0.32
               + nm(p * 0.46 + vec2(uTime * 0.03, -uTime * 0.035)) * 0.14 * smoothstep(55.0, 8.0, dist);
        n *= 0.32 * uWind;
        if (spread > 0.01) {
          n += (nm(p * 0.31 - flow * uTime * 0.6 + vec2(uTime * 0.09, 0.0)) * 0.55
              + nm(p * 0.9 + vec2(-uTime * 0.19, uTime * 0.14)) * 0.35) * min(spread, 1.0) * 0.85;
        }
        vec3 N = normalize(vec3(n.x, 1.0, n.y));

        // bọt
        float grain = texture2D(tNormal, p * 0.42 + vec2(uTime * 0.11, -uTime * 0.07)).x;
        float grain2 = texture2D(tNormal, p * 0.95 - vec2(uTime * 0.23, uTime * 0.12)).y;
        float g = grain * 0.6 + grain2 * 0.4;
        float foam = smoothstep(0.62, 0.2, g - (core - 0.5) * 0.45) * smoothstep(0.03, 0.45, core);
        foam += smoothstep(0.62, 0.72, g) * spread * 0.22;

        // viền bờ
        vec2 q = abs(p) - vec2(${(POND.hx - POND.r).toFixed(1)}, ${(POND.hz - POND.r).toFixed(1)});
        float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${POND.r.toFixed(1)};
        float shore = smoothstep(-2.6, 0.0, edge);
        foam += smoothstep(-0.22, -0.02, edge) * smoothstep(0.42, 0.62, g) * 0.35;
        foam = clamp(foam, 0.0, 1.0);

        vec3 light = uLight * max(uLightDir.y, 0.15) * 0.55 + uAmbient * 0.7;

        if (!gl_FrontFacing) {
          // nhìn từ dưới lên: cửa sổ Snell
          vec3 Nd = normalize(vec3(n.x * 2.2, 1.0, n.y * 2.2));
          float c = abs(dot(Nd, V));
          float window = smoothstep(0.58, 0.74, c);
          vec3 sky = uAmbient * 1.5 + uLight * 0.22;
          vec3 under = uDeep * light * 1.7;
          vec3 col = mix(under, sky, window * 0.85);
          col += uLight * pow(max(dot(normalize(-V + vec3(n.x, 0.0, n.y) * 1.6), uLightDir), 0.0), 60.0) * 0.9;
          col = mix(col, vec3(0.75) * light, foam * 0.65);
          col = mix(uFog, col, exp(-dist * dist * uFogDensity * uFogDensity));
          gl_FragColor = vec4(col, 1.0);
          return;
        }

        vec2 ruv = vMirror.xy / vMirror.w + N.xz * (0.028 + 0.9 / (dist + 14.0) * 0.06);
        vec3 refl = texture2D(tReflect, clamp(ruv, 0.001, 0.999)).rgb;
        refl = min(refl, vec3(2.6));

        float cosT = max(dot(N, V), 0.0);
        float fres = 0.035 + 0.965 * pow(1.0 - cosT, 4.0);
        float cloud = texture2D(tNormal, p * 0.011 + uTime * 0.002).x;
        vec3 body = mix(uDeep, uShallow, clamp(shore * 0.75 + (cloud - 0.5) * 1.1, 0.0, 1.0)) * light;
        body += uShallow * uLight * pow(max(dot(V, -uLightDir * vec3(1.0, -1.0, 1.0)), 0.0), 3.0) * 0.12;
        vec3 col = mix(body, refl * vec3(0.9, 0.96, 0.95), clamp(fres + 0.05, 0.0, 0.92));

        vec3 R = reflect(-uLightDir, N);
        float spec = pow(max(dot(R, V), 0.0), 420.0);
        col += uLight * spec * (2.2 - uNight * 1.0);

        vec3 foamCol = vec3(0.82, 0.88, 0.86) * light * 1.25;
        col = mix(col, foamCol, foam * 0.92);

        float fog = 1.0 - exp(-dist * dist * uFogDensity * uFogDensity);
        col = mix(col, uFog, fog);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  const water = new THREE.Mesh(geo, material);
  water.frustumCulled = false;

  const mirror = new THREE.PerspectiveCamera();
  const normal = new THREE.Vector3(0, 1, 0);
  const view = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3();
  const rot = new THREE.Matrix4(), plane = new THREE.Plane();
  const clip = new THREE.Vector4(), q = new THREE.Vector4();

  function renderReflection(renderer, scene, camera) {
    if (camera.position.y <= 0) return;
    camera.updateMatrixWorld();
    view.copy(camera.position);
    view.y = -view.y;
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(camera.position);
    tgt.copy(look);
    tgt.y = -tgt.y;
    mirror.position.copy(view);
    mirror.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
    mirror.lookAt(tgt);
    mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);

    uniforms.uTexMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);

    // cắt phần nằm dưới mặt nước (mặt cắt gần xiên)
    plane.set(normal, 0.0).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = mirror.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;

    const prev = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    water.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirror);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
    water.visible = true;
  }

  return { water, uniforms, target, renderReflection, pondShape };
}

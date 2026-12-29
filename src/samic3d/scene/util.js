import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const POND = { hx: 20, hz: 14, r: 5 };
export const GROUND_Y = 0.15;
export const DIKE_Y = 0.86;

export const lerp = THREE.MathUtils.lerp;
export const clamp = THREE.MathUtils.clamp;
export const smooth = THREE.MathUtils.smoothstep;

export function rng(seed = 1) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Nhiễu lặp khít (tileable) để làm texture thủ công
function periodicNoise(period, seed) {
  const r = rng(seed);
  const g = new Float32Array(period * period).map(() => r());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const s = (t) => t * t * (3 - 2 * t);
    const at = (i, j) => g[(((j % period) + period) % period) * period + (((i % period) + period) % period)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return lerp(lerp(a, b, s(fx)), lerp(c, d, s(fx)), s(fy));
  };
}

export function fbmTile(size, base, octaves, seed) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const p = base << o;
    const n = periodicNoise(p, seed + o * 17);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) out[y * size + x] += amp * n((x / size) * p, (y / size) * p);
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

export function tex(c, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function noiseTexture(size, colorA, colorB, { base = 8, oct = 5, seed = 1, speck = 0, contrast = 1.6 } = {}) {
  const f = fbmTile(size, base, oct, seed);
  const a = new THREE.Color(colorA), b = new THREE.Color(colorB);
  const r = rng(seed + 99);
  return canvas(size, size, (g) => {
    const img = g.createImageData(size, size);
    const col = new THREE.Color();
    for (let i = 0; i < f.length; i++) {
      const k = clamp((f[i] - 0.5) * contrast + 0.5, 0, 1);
      col.copy(a).lerp(b, k).convertLinearToSRGB();
      const s = speck ? (r() - 0.5) * speck : 0;
      img.data[i * 4] = clamp(col.r + s, 0, 1) * 255;
      img.data[i * 4 + 1] = clamp(col.g + s, 0, 1) * 255;
      img.data[i * 4 + 2] = clamp(col.b + s, 0, 1) * 255;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}

export function normalTexture(size, base, oct, seed, strength) {
  const f = fbmTile(size, base, oct, seed);
  const h = (x, y) => f[((y + size) % size) * size + ((x + size) % size)];
  const c = canvas(size, size, (g) => {
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
        const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * size + x) * 4;
        img.data[i] = (-dx / l) * 127.5 + 127.5;
        img.data[i + 1] = (-dy / l) * 127.5 + 127.5;
        img.data[i + 2] = (1 / l) * 127.5 + 127.5;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  });
  return tex(c, { srgb: false });
}

export function dotTexture(inner = 0.0, soft = 1.0) {
  return tex(canvas(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 32 * inner, 32, 32, 32 * soft);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }));
}

export function std(color, roughness = 0.8, metalness = 0, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function mesh(geo, mat, { pos, rot, scale, cast = true, receive = true, parent } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (parent) parent.add(m);
  return m;
}

export function merge(parts) {
  const geos = parts.map((p) => {
    let g = p.index ? p.toNonIndexed() : p;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(geos, false);
}

export function paint(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// Gộp các khối tĩnh cùng vật liệu để giảm số lệnh vẽ
export function mergeStatic(root, keep = []) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const skip = new Set(keep);
  const buckets = new Map();
  const visit = (o) => {
    if (skip.has(o)) return;
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.children.length === 0 && o.visible) {
      const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${o.layers.mask}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const vc = list[0].material.vertexColors;
    const geos = list.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k) && !(vc && k === 'color')) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    });
    const merged = new THREE.Mesh(mergeGeometries(geos, false), list[0].material);
    merged.castShadow = list[0].castShadow;
    merged.receiveShadow = list[0].receiveShadow;
    merged.layers.mask = list[0].layers.mask;
    for (const m of list) m.removeFromParent();
    root.add(merged);
  }
}

export function tube(points, radius, seg = 40, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, seg, radius, radial, false);
}

// Đường chữ nhật bo góc, trả về điểm + pháp tuyến hướng ra ngoài
export function ringPath({ hx, hz, r }, cornerSeg = 10, edgeSeg = 14) {
  const pts = [];
  const corners = [
    [hx - r, hz - r, 0], [-(hx - r), hz - r, Math.PI / 2],
    [-(hx - r), -(hz - r), Math.PI], [hx - r, -(hz - r), Math.PI * 1.5],
  ];
  for (let c = 0; c < 4; c++) {
    const [cx, cz, a0] = corners[c];
    for (let i = 0; i <= cornerSeg; i++) {
      const a = a0 + (i / cornerSeg) * (Math.PI / 2);
      const nx = Math.cos(a), nz = Math.sin(a);
      pts.push({ x: cx + nx * r, z: cz + nz * r, nx, nz });
    }
    const [ncx, ncz, na] = corners[(c + 1) % 4];
    const end = pts[pts.length - 1];
    const sx = ncx + Math.cos(na) * r, sz = ncz + Math.sin(na) * r;
    for (let i = 1; i < edgeSeg; i++) {
      const k = i / edgeSeg;
      pts.push({ x: lerp(end.x, sx, k), z: lerp(end.z, sz, k), nx: end.nx, nz: end.nz });
    }
  }
  return pts;
}

// Quét một đoạn mặt cắt [d, y] quanh đường bo góc
export function sweep(path, a, b, uvScale = 0.25, jitter = 0, seed = 3) {
  const pos = [], uv = [], idx = [];
  const r = rng(seed);
  const n = path.length;
  const jit = path.map(() => (r() - 0.5) * jitter);
  let len = 0;
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i <= n; i++) {
    const p = path[i % n];
    if (i > 0) { const q = path[i - 1]; len += Math.hypot(p.x - q.x, p.z - q.z); }
    for (const [d, y] of [a, b]) {
      pos.push(p.x + p.nx * d, y + (jitter ? jit[i % n] * (y > GROUND_Y + 0.05 ? 1 : 0) : 0), p.z + p.nz * d);
    }
    uv.push(len * uvScale, 0, len * uvScale, w * uvScale);
  }
  for (let i = 0; i < n; i++) {
    const k = i * 2;
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

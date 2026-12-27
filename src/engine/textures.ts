import * as THREE from 'three';

/**
 * Core procedural PBR surface types required by `/rules/visual-craft-skill.md`.
 */
export type ProceduralMaterialKind =
  | 'grass'
  | 'cobblestone'
  | 'weatheredTimber'
  | 'plasteredStone'
  | 'mossyRock'
  | 'sand'
  | 'roofTiles'
  | 'bark';

export interface ProceduralTextureOptions {
  /** Texture resolution in pixels (power of two). Defaults to 256 for fast startup. */
  size?: number;
  /** Number of UV repeats on X and Y. Defaults to [1, 1]. */
  repeat?: [number, number];
  /** Tangent-space normal map strength. Defaults to 2.2. */
  normalStrength?: number;
  /** Deterministic seed offset for texture variation. Defaults to 0. */
  seed?: number;
}

export interface ProceduralPBRMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

const textureCache = new Map<string, ProceduralPBRMaps>();

// ---------------------------------------------------------------------------
// Seamless deterministic noise helpers
// ---------------------------------------------------------------------------

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * Seamless periodic value noise over [0, 1) x [0, 1) with integer tile period.
 */
function tileNoise(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const x = u * periodX;
  const y = v * periodY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);

  const ix0 = mod(x0, periodX);
  const iy0 = mod(y0, periodY);
  const ix1 = mod(x0 + 1, periodX);
  const iy1 = mod(y0 + 1, periodY);

  const v00 = hash2D(ix0, iy0, seed);
  const v10 = hash2D(ix1, iy0, seed);
  const v01 = hash2D(ix0, iy1, seed);
  const v11 = hash2D(ix1, iy1, seed);

  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

function tileFbm(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;

  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, px, py, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

/**
 * Seamless cellular / Worley distance field for cobbles and stone blocks.
 */
function tileWorley(
  u: number,
  v: number,
  cellsX: number,
  cellsY: number,
  seed: number,
): { f1: number; f2: number; cellId: number } {
  const x = u * cellsX;
  const y = v * cellsY;
  const gx = Math.floor(x);
  const gy = Math.floor(y);

  let f1 = 999;
  let f2 = 999;
  let bestId = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = gx + ox;
      const cy = gy + oy;
      const wx = mod(cx, cellsX);
      const wy = mod(cy, cellsY);

      const jx = 0.18 + 0.64 * hash2D(wx, wy, seed + 17);
      const jy = 0.18 + 0.64 * hash2D(wx, wy, seed + 53);
      const dx = cx + jx - x;
      const dy = cy + jy - y;
      const d = Math.hypot(dx, dy);

      if (d < f1) {
        f2 = f1;
        f1 = d;
        bestId = hash2D(wx, wy, seed + 97);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }

  return { f1, f2, cellId: bestId };
}

// ---------------------------------------------------------------------------
// Surface synthesis per material kind
// ---------------------------------------------------------------------------

interface SurfaceSample {
  r: number;
  g: number;
  b: number;
  height: number;
  roughness: number;
  ao: number;
}

function sampleSurface(kind: ProceduralMaterialKind, u: number, v: number, seed: number): SurfaceSample {
  switch (kind) {
    case 'grass': {
      const broad = tileFbm(u, v, 4, 4, 4, seed + 1);
      const blades = tileFbm(u, v * 0.5, 16, 32, 3, seed + 11);
      const fine = tileNoise(u, v, 48, 48, seed + 23);
      const clover = tileNoise(u, v, 24, 24, seed + 41) > 0.87 ? 1 : 0;

      const lush = clamp01(broad * 0.65 + blades * 0.35);
      let r = lerp(74, 118, lush) + (fine - 0.5) * 14;
      let g = lerp(124, 174, lush) + (blades - 0.5) * 20;
      let b = lerp(52, 76, broad) + (fine - 0.5) * 10;

      if (clover > 0) {
        r = lerp(r, 152, 0.35);
        g = lerp(g, 196, 0.35);
        b = lerp(b, 92, 0.25);
      }

      const height = clamp01(0.35 + blades * 0.45 + fine * 0.2);
      const roughness = clamp01(0.76 + (1 - lush) * 0.16);
      const ao = clamp01(0.62 + height * 0.38);
      return { r, g, b, height, roughness, ao };
    }

    case 'cobblestone': {
      const w = tileWorley(u, v, 6, 6, seed + 3);
      const edgeDist = w.f2 - w.f1;
      const mortarMask = clamp01((edgeDist - 0.05) / 0.11);
      const grain = tileFbm(u, v, 12, 12, 3, seed + 19);
      const mossNoise = tileFbm(u, v, 6, 6, 3, seed + 37);

      // Rounded cobble crown
      const stoneHeight = Math.pow(mortarMask, 0.55) * (0.72 + grain * 0.28);
      const toneShift = (w.cellId - 0.5) * 32;
      const stoneR = 132 + toneShift + (grain - 0.5) * 18;
      const stoneG = 128 + toneShift * 0.9 + (grain - 0.5) * 16;
      const stoneB = 122 + toneShift * 0.85 + (grain - 0.5) * 16;

      // Mossy dark soil in mortar seams
      const mossiness = clamp01((mossNoise - 0.45) * 2.4);
      const mortarR = lerp(78, 66, mossiness);
      const mortarG = lerp(75, 96, mossiness);
      const mortarB = lerp(68, 56, mossiness);

      const r = lerp(mortarR, stoneR, mortarMask);
      const g = lerp(mortarG, stoneG, mortarMask);
      const b = lerp(mortarB, stoneB, mortarMask);
      const roughness = lerp(0.94, 0.62 + grain * 0.18, mortarMask);
      const ao = lerp(0.32, 0.88 + stoneHeight * 0.12, mortarMask);
      return { r, g, b, height: stoneHeight, roughness, ao };
    }

    case 'weatheredTimber': {
      const planks = 6;
      const plankCoord = v * planks;
      const plankIdx = Math.floor(plankCoord);
      const plankFrac = plankCoord - plankIdx;
      const seam = Math.min(plankFrac, 1 - plankFrac);
      const seamMask = clamp01((seam - 0.025) / 0.045);

      const offsetU = (u + hash2D(plankIdx, 3, seed + 7)) % 1;
      const warp = tileFbm(offsetU, v, 4, 8, 3, seed + 13) * 0.18;
      const rings = 0.5 + 0.5 * Math.sin((plankFrac * 9.0 + warp * 14.0) * Math.PI);
      const fiber = tileFbm(offsetU, v, 24, 6, 3, seed + 29);
      const plankTint = (hash2D(plankIdx, 9, seed + 43) - 0.5) * 24;

      const grain = rings * 0.55 + fiber * 0.45;
      const woodR = 138 + plankTint + grain * 36;
      const woodG = 104 + plankTint * 0.8 + grain * 28;
      const woodB = 72 + plankTint * 0.6 + grain * 18;

      const r = lerp(42, woodR, seamMask);
      const g = lerp(32, woodG, seamMask);
      const b = lerp(24, woodB, seamMask);
      const height = seamMask * (0.45 + grain * 0.55);
      const roughness = lerp(0.95, 0.68 + (1 - grain) * 0.22, seamMask);
      const ao = lerp(0.28, 0.78 + grain * 0.22, seamMask);
      return { r, g, b, height, roughness, ao };
    }

    case 'plasteredStone': {
      const trowel = tileFbm(u, v, 5, 5, 4, seed + 5);
      const fine = tileFbm(u, v, 24, 24, 3, seed + 17);
      const stain = tileFbm(u, v, 3, 3, 3, seed + 31);
      const exposed = clamp01((trowel - 0.68) * 3.8);

      const baseR = lerp(224, 198, stain) + (fine - 0.5) * 14;
      const baseG = lerp(214, 187, stain) + (fine - 0.5) * 12;
      const baseB = lerp(194, 166, stain) + (fine - 0.5) * 12;

      const r = lerp(baseR, 162, exposed * 0.45);
      const g = lerp(baseG, 155, exposed * 0.45);
      const b = lerp(baseB, 142, exposed * 0.45);

      const height = clamp01(0.55 + (trowel - 0.5) * 0.45 + (fine - 0.5) * 0.25 - exposed * 0.2);
      const roughness = clamp01(0.82 + (1 - trowel) * 0.14);
      const ao = clamp01(0.76 + height * 0.24);
      return { r, g, b, height, roughness, ao };
    }

    case 'mossyRock': {
      const strata = tileFbm(u * 1.0, v * 1.0, 4, 10, 4, seed + 7);
      const ridge = 1 - Math.abs(tileFbm(u, v, 6, 6, 4, seed + 23) * 2 - 1);
      const micro = tileFbm(u, v, 24, 24, 3, seed + 41);
      const mossPatch = clamp01((tileFbm(u, v, 4, 4, 3, seed + 61) - 0.47) * 3.1);

      const rockVal = clamp01(strata * 0.5 + ridge * 0.35 + micro * 0.15);
      const rockR = lerp(84, 146, rockVal);
      const rockG = lerp(88, 148, rockVal);
      const rockB = lerp(94, 150, rockVal);

      const mossR = lerp(68, 96, micro);
      const mossG = lerp(112, 148, micro);
      const mossB = lerp(54, 72, micro);

      const r = lerp(rockR, mossR, mossPatch);
      const g = lerp(rockG, mossG, mossPatch);
      const b = lerp(rockB, mossB, mossPatch);

      const height = clamp01(rockVal * 0.8 + mossPatch * 0.2);
      const roughness = lerp(0.7 + (1 - rockVal) * 0.22, 0.94, mossPatch);
      const ao = clamp01(0.45 + rockVal * 0.55);
      return { r, g, b, height, roughness, ao };
    }

    case 'sand': {
      const warp = tileFbm(u, v, 4, 4, 3, seed + 9) * 0.12;
      const ripple = 0.5 + 0.5 * Math.sin(((u * 6 + v * 2) + warp * 8) * Math.PI * 2);
      const grain = tileNoise(u, v, 64, 64, seed + 27);
      const dune = tileFbm(u, v, 3, 3, 3, seed + 47);

      const shade = ripple * 0.55 + dune * 0.35 + grain * 0.1;
      const r = lerp(206, 236, shade) + (grain - 0.5) * 14;
      const g = lerp(182, 212, shade) + (grain - 0.5) * 12;
      const b = lerp(136, 166, shade) + (grain - 0.5) * 10;

      const height = clamp01(0.3 + ripple * 0.55 + grain * 0.15);
      const roughness = clamp01(0.78 + (1 - grain) * 0.14);
      const ao = clamp01(0.75 + ripple * 0.25);
      return { r, g, b, height, roughness, ao };
    }

    case 'roofTiles': {
      const rows = 6;
      const cols = 8;
      const rowFloat = v * rows;
      const rowIdx = Math.floor(rowFloat);
      const rowFrac = rowFloat - rowIdx;

      const colFloat = u * cols + (rowIdx % 2) * 0.5;
      const colIdx = Math.floor(colFloat);
      const colFrac = colFloat - colIdx;

      // Scalloped curved tile arch across X and overlap drop across Y
      const arch = Math.sin(colFrac * Math.PI);
      const scallopBottom = 0.12 * Math.sin(colFrac * Math.PI);
      const lipMask = clamp01((rowFrac - scallopBottom) / 0.14);
      const sideGap = clamp01((Math.min(colFrac, 1 - colFrac) - 0.03) / 0.06);

      const tileSeed = hash2D(mod(colIdx, cols), mod(rowIdx, rows), seed + 13);
      const clayNoise = tileFbm(u, v, 16, 16, 3, seed + 33);
      const tint = (tileSeed - 0.5) * 28;

      const r = clamp01((164 + tint + arch * 24 + (clayNoise - 0.5) * 16) / 255) * 255;
      const g = clamp01((84 + tint * 0.55 + arch * 14 + (clayNoise - 0.5) * 12) / 255) * 255;
      const b = clamp01((64 + tint * 0.4 + arch * 10 + (clayNoise - 0.5) * 10) / 255) * 255;

      const height = clamp01((0.25 + arch * 0.45 + rowFrac * 0.3) * sideGap * (0.4 + 0.6 * lipMask));
      const roughness = clamp01(0.54 + (1 - arch) * 0.22 + (clayNoise - 0.5) * 0.1);
      const ao = clamp01(0.36 + lipMask * sideGap * 0.64);
      return { r: r * (0.65 + 0.35 * ao), g: g * (0.65 + 0.35 * ao), b: b * (0.65 + 0.35 * ao), height, roughness, ao };
    }

    case 'bark': {
      const warp = tileFbm(u, v, 4, 4, 3, seed + 11) * 0.08;
      const furrow = tileFbm((u + warp + 1) % 1, v, 14, 4, 4, seed + 29);
      const ridge = Math.pow(clamp01(furrow * 1.15), 1.35);
      const micro = tileFbm(u, v, 32, 16, 3, seed + 47);
      const lichen = clamp01((tileFbm(u, v, 5, 5, 3, seed + 71) - 0.66) * 4.5);

      const barkR = lerp(64, 118, ridge) + (micro - 0.5) * 16;
      const barkG = lerp(48, 92, ridge) + (micro - 0.5) * 12;
      const barkB = lerp(38, 72, ridge) + (micro - 0.5) * 10;

      const r = lerp(barkR, 142, lichen * 0.45);
      const g = lerp(barkG, 158, lichen * 0.45);
      const b = lerp(barkB, 128, lichen * 0.45);

      const height = clamp01(ridge * 0.8 + micro * 0.2);
      const roughness = clamp01(0.84 + (1 - ridge) * 0.14);
      const ao = clamp01(0.35 + ridge * 0.65);
      return { r, g, b, height, roughness, ao };
    }
  }
}

// ---------------------------------------------------------------------------
// Canvas creation & Sobel normal synthesis
// ---------------------------------------------------------------------------

function createOffscreenCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeat: [number, number],
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates or retrieves cached paired Albedo, Normal, Roughness, and AO CanvasTextures.
 */
export function getProceduralMaterialSet(
  kind: ProceduralMaterialKind,
  options: ProceduralTextureOptions = {},
): ProceduralPBRMaps {
  const size = options.size ?? 256;
  const repeat: [number, number] = options.repeat ?? [1, 1];
  const normalStrength = options.normalStrength ?? 2.2;
  const seed = options.seed ?? 0;

  const cacheKey = `${kind}:${size}:${repeat[0]}x${repeat[1]}:${normalStrength}:${seed}`;
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const albedoCanvas = createOffscreenCanvas(size);
  const normalCanvas = createOffscreenCanvas(size);
  const roughCanvas = createOffscreenCanvas(size);
  const aoCanvas = createOffscreenCanvas(size);

  const albedoCtx = albedoCanvas.getContext('2d')!;
  const normalCtx = normalCanvas.getContext('2d')!;
  const roughCtx = roughCanvas.getContext('2d')!;
  const aoCtx = aoCanvas.getContext('2d')!;

  const albedoImg = albedoCtx.createImageData(size, size);
  const normalImg = normalCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sample = sampleSurface(kind, u, v, seed);
      const idx = y * size + x;
      const p = idx * 4;

      heights[idx] = sample.height;

      albedoImg.data[p] = Math.round(clamp01(sample.r / 255) * 255);
      albedoImg.data[p + 1] = Math.round(clamp01(sample.g / 255) * 255);
      albedoImg.data[p + 2] = Math.round(clamp01(sample.b / 255) * 255);
      albedoImg.data[p + 3] = 255;

      const roughByte = Math.round(clamp01(sample.roughness) * 255);
      roughImg.data[p] = roughByte;
      roughImg.data[p + 1] = roughByte;
      roughImg.data[p + 2] = roughByte;
      roughImg.data[p + 3] = 255;

      const aoByte = Math.round(clamp01(sample.ao) * 255);
      aoImg.data[p] = aoByte;
      aoImg.data[p + 1] = aoByte;
      aoImg.data[p + 2] = aoByte;
      aoImg.data[p + 3] = 255;
    }
  }

  // Seamless Sobel normal pass
  const hAt = (x: number, y: number): number => heights[mod(y, size) * size + mod(x, size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const p = (y * size + x) * 4;
      normalImg.data[p] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const map = configureTexture(albedoCanvas, repeat, true);
  const normalMap = configureTexture(normalCanvas, repeat, false);
  const roughnessMap = configureTexture(roughCanvas, repeat, false);
  const aoMap = configureTexture(aoCanvas, repeat, false);

  const bundle: ProceduralPBRMaps = {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
      textureCache.delete(cacheKey);
    },
  };

  textureCache.set(cacheKey, bundle);
  return bundle;
}

/**
 * Convenience builder for a stylized PBR MeshStandardMaterial using procedural maps.
 */
export function createProceduralStandardMaterial(
  kind: ProceduralMaterialKind,
  textureOptions: ProceduralTextureOptions = {},
  materialParams: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  const maps = getProceduralMaterialSet(kind, textureOptions);
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.75,
    roughness: 1.0,
    metalness: 0.04,
    ...materialParams,
  });
}

/**
 * Releases all cached procedural PBR textures.
 */
export function disposeAllProceduralTextures(): void {
  for (const bundle of Array.from(textureCache.values())) {
    bundle.dispose();
  }
  textureCache.clear();
}

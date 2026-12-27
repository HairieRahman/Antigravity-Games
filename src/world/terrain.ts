import * as THREE from 'three';

export const WATER_LEVEL = 0.0;
export const WORLD_SIZE = 220;
export const PLAYABLE_RADIUS = 86;

export const LANDMARKS = {
  nexusPlaza: { x: 0, z: 0, y: 3.4, radius: 18.5 },
  noticeBoard: { x: -11.8, z: -7.6 },
  avatarKiosk: { x: 11.8, z: -7.6 },
  diamondShop: { x: -11.5, z: 8.8 },
  groveCenter: { x: 43, z: 2 },
  groveRuins: { x: 52, z: -5 },
  quarryBridge: { x: 0, z: -35, startZ: -27.5, endZ: -42.5, width: 4.4 },
  observatory: { x: 0, z: -63 },
  coastPierStart: { x: -16.5, z: 36.5 },
  coastPierEnd: { x: -32.5, z: 52.5 },
  lighthouse: { x: -48, z: 25 },
} as const;

export type RegionId = 'nexus' | 'grove' | 'quarry' | 'coast';

export interface RegionInfo {
  id: RegionId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  color: string;
}

export const WORLD_REGIONS: RegionInfo[] = [
  { id: 'nexus', name: 'Nexus Square', subtitle: 'Central Social Plaza', x: 0, z: 0, color: '#ffd479' },
  { id: 'grove', name: 'Whispering Grove', subtitle: 'Eastern Ancient Woods', x: 48, z: -2, color: '#7ee081' },
  { id: 'quarry', name: 'Crystal Quarry', subtitle: 'Northern Observatory', x: 0, z: -60, color: '#6be8ff' },
  { id: 'coast', name: 'Sunlit Coast', subtitle: 'Lighthouse & Harbor Dock', x: -36, z: 36, color: '#ffab73' },
];

// ---------------------------------------------------------------------------
// Deterministic 2D noise helpers
// ---------------------------------------------------------------------------

function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = fade(x - x0);
  const fz = fade(z - z0);
  const v00 = hash2(x0, z0);
  const v10 = hash2(x0 + 1, z0);
  const v01 = hash2(x0, z0 + 1);
  const v11 = hash2(x0 + 1, z0 + 1);
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fz);
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += valueNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return value / norm;
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

// Winding paths connecting Nexus Square to the 3 regions
const TRAIL_SEGMENTS: Array<[number, number, number, number]> = [
  // East: Nexus Square -> Whispering Grove -> Stone Ruins
  [16, 0, 29, 5],
  [29, 5, 42, 1],
  [42, 1, 52, -5],
  [36, 4, 34, 15],
  [45, -1, 47, -20],
  // North: Nexus Square -> Quarry Bridge -> Observatory
  [0, -16, 0, -28],
  [0, -42, 0, -61],
  // South-West: Nexus Square -> Beach & Pier -> Lighthouse Headland
  [-12, 13, -17, 26],
  [-17, 26, -17, 36.5],
  [-16, 22, -32, 24],
  [-32, 24, -44, 25],
];

/**
 * Returns [0, 1] trail intensity (1 = center of dirt path, 0 = off trail).
 */
export function sampleTrailMask(x: number, z: number): number {
  let minD = 999;
  for (let i = 0; i < TRAIL_SEGMENTS.length; i++) {
    const s = TRAIL_SEGMENTS[i];
    const d = distToSegment(x, z, s[0], s[1], s[2], s[3]);
    if (d < minD) minD = d;
  }
  return 1 - smoothstep(1.6, 3.6, minD);
}

/**
 * Single seamless deterministic heightmap for Ready All Players.
 * Guarantees smooth slopes along trails, flat landmark plateaus, dramatic northern
 * quarry terraces, rolling eastern woods, and a curved south-west sandy coastline.
 */
export function sampleTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Base organic island silhouette with a deep South-West cove bay
  const angle = Math.atan2(z, x);
  const coastWarp =
    (fbm2D(x * 0.018 + 11, z * 0.018 + 7, 3) - 0.5) * 22 +
    Math.cos(angle * 2.0 + 0.5) * 6;
  const islandRadius = 74 + coastWarp;

  // Carve curved sandy bay in South-West around (-24, +48)
  const bayDist = Math.hypot((x + 22) * 0.85, (z - 56) * 0.95);
  const bayCarve = (1 - smoothstep(12, 36, bayDist)) * 6.8;

  // Base rolling landscape height
  const baseNoise = fbm2D(x * 0.022 + 3.1, z * 0.022 + 5.7, 4);
  const detailNoise = fbm2D(x * 0.075 - 4.2, z * 0.075 + 2.4, 3);
  let h = 2.6 + (baseNoise - 0.45) * 5.2 + (detailNoise - 0.5) * 0.75;

  // Island edge falloff into ocean floor (-4.2m)
  const edgeMask = smoothstep(islandRadius - 24, islandRadius + 10, distFromCenter);
  h = lerp(h, -4.4, edgeMask);
  h -= bayCarve;

  // 1. Whispering Grove (East): gentle rolling forested knolls
  const groveDist = Math.hypot((x - 45) * 0.9, (z - 0) * 1.05);
  const groveInfluence = 1 - smoothstep(12, 38, groveDist);
  h += groveInfluence * (1.5 + fbm2D(x * 0.045 + 19, z * 0.045 - 8, 3) * 2.2);

  // Flatten Grove Ruins clearing gently
  const ruinsDist = Math.hypot(x - LANDMARKS.groveRuins.x, z - LANDMARKS.groveRuins.z);
  const ruinsFlatten = 1 - smoothstep(5.5, 11.5, ruinsDist);
  h = lerp(h, 4.7, ruinsFlatten);

  // 2. Crystal Quarry & Observatory (North): terraced ascending cliffs
  const northBand = smoothstep(-22, -46, z) * (1 - smoothstep(18, 44, Math.abs(x)));
  const rawRise = smoothstep(-20, -68, z) * 10.4;
  // Subtle geological terracing
  const terraced = rawRise + Math.sin(rawRise * 1.45) * 0.38;
  const cliffFlanks = smoothstep(10, 26, Math.abs(x)) * smoothstep(-34, -56, z) * (1 - smoothstep(26, 46, Math.abs(x)));
  h += northBand * terraced + cliffFlanks * 4.8;

  // Carve dramatic crystal ravine under the wooden bridge at z = -35
  const ravineZ = Math.abs(z + 35);
  const ravineX = Math.abs(x);
  const ravineMask = (1 - smoothstep(2.5, 7.2, ravineZ)) * (1 - smoothstep(14, 28, ravineX));
  h -= ravineMask * 3.8;

  // Observatory flat circular plateau at (0, -63)
  const obsDist = Math.hypot(x - LANDMARKS.observatory.x, z - LANDMARKS.observatory.z);
  const obsFlatten = 1 - smoothstep(9.5, 16.5, obsDist);
  h = lerp(h, 11.4, obsFlatten);

  // Smooth walkable northern approach ramp from Nexus to Bridge and Bridge to Observatory
  const rampNorthA =
    (1 - smoothstep(2.6, 6.2, Math.abs(x))) * smoothstep(-16, -20, z) * (1 - smoothstep(-26, -29.5, z));
  if (rampNorthA > 0) {
    const t = clamp((-z - 16) / 12, 0, 1);
    h = lerp(h, lerp(3.4, 5.5, t), rampNorthA * 0.85);
  }
  const rampNorthB =
    (1 - smoothstep(3.2, 7.2, Math.abs(x))) * smoothstep(-41, -43.5, z) * (1 - smoothstep(-53, -57, z));
  if (rampNorthB > 0) {
    const t = clamp((-z - 42) / 13, 0, 1);
    h = lerp(h, lerp(7.35, 11.4, t), rampNorthB * 0.9);
  }

  // 3. Sunlit Coast & Lighthouse Headland (South-West)
  const lighthouseDist = Math.hypot(x - LANDMARKS.lighthouse.x, z - LANDMARKS.lighthouse.z);
  const headlandMask = 1 - smoothstep(7.5, 18.5, lighthouseDist);
  h = lerp(h, 5.6, headlandMask);

  // Coastal causeway ridge leading smoothly out to the Lighthouse headland
  const lhPathDist = distToSegment(x, z, -17, 22, -45, 25);
  const lhPathMask = 1 - smoothstep(2.8, 7.2, lhPathDist);
  if (lhPathMask > 0) {
    const t = clamp((-x - 17) / 28, 0, 1);
    h = lerp(h, lerp(2.5, 5.6, t), lhPathMask * 0.75);
  }

  // Gentle sandy slope near the pier entrance (-16.5, 36.5)
  const pierEntryDist = Math.hypot(x - LANDMARKS.coastPierStart.x, z - LANDMARKS.coastPierStart.z);
  const pierEntryMask = 1 - smoothstep(4.5, 10.5, pierEntryDist);
  h = lerp(h, 1.05, pierEntryMask);

  // 4. Central Social Plaza ("Nexus Square"): clean flat courtyard at y = 3.4m
  const plazaDist = Math.hypot(x, z);
  const plazaFlatten = 1 - smoothstep(16.2, 24.5, plazaDist);
  h = lerp(h, LANDMARKS.nexusPlaza.y, plazaFlatten);

  return h;
}

/**
 * Estimates surface normal at (x, z) via central differences.
 */
export function sampleTerrainNormal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.6;
  const hL = sampleTerrainHeight(x - eps, z);
  const hR = sampleTerrainHeight(x + eps, z);
  const hD = sampleTerrainHeight(x, z - eps);
  const hU = sampleTerrainHeight(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

const COL_DEEP_SAND = new THREE.Color('#c2a573');
const COL_SAND = new THREE.Color('#e2cb98');
const COL_GRASS = new THREE.Color('#6fb056');
const COL_GROVE_GRASS = new THREE.Color('#589b52');
const COL_TRAIL = new THREE.Color('#bfa278');
const COL_ROCK = new THREE.Color('#7c838a');
const COL_SNOW = new THREE.Color('#dde8f2');

/**
 * Computes stylized painterly vertex color blending sand, dirt trails, meadow grass,
 * mossy cliff rock, and high northern limestone/snow.
 */
export function sampleTerrainColor(x: number, z: number, height: number, slope: number, out: THREE.Color): THREE.Color {
  const noiseTint = fbm2D(x * 0.06 + 7, z * 0.06 - 3, 2);

  // Start with meadow grass, richer emerald in Whispering Grove
  const eastBlend = smoothstep(12, 42, x);
  out.copy(COL_GRASS).lerp(COL_GROVE_GRASS, eastBlend * 0.75);
  out.offsetHSL((noiseTint - 0.5) * 0.03, (noiseTint - 0.5) * 0.08, (noiseTint - 0.5) * 0.06);

  // Coastal sand transition near water level
  const sandMask = 1 - smoothstep(0.65, 2.35, height + (noiseTint - 0.5) * 0.45);
  const wetSandMask = 1 - smoothstep(-0.3, 0.45, height);
  out.lerp(COL_SAND, sandMask);
  out.lerp(COL_DEEP_SAND, wetSandMask * 0.65);

  // Winding dirt trails
  const trail = sampleTrailMask(x, z);
  const trailEligible = smoothstep(0.8, 1.8, height);
  out.lerp(COL_TRAIL, trail * trailEligible * 0.82);

  // Steep slopes & Quarry cliffs blend into mossy rock
  const rockBySlope = smoothstep(0.24, 0.48, slope);
  const rockByNorth = smoothstep(-32, -55, z) * smoothstep(7.2, 10.5, height) * 0.6;
  out.lerp(COL_ROCK, clamp(Math.max(rockBySlope, rockByNorth), 0, 1));

  // Highest northern crests get subtle sunlit alpine snow/limestone highlight
  const snowMask = smoothstep(12.2, 15.0, height) * (1 - smoothstep(0.35, 0.55, slope));
  out.lerp(COL_SNOW, snowMask * 0.85);

  return out;
}

/**
 * Determines which named world region the player is currently exploring.
 */
export function getRegionAt(x: number, z: number): RegionInfo {
  if (Math.hypot(x, z) < 22) return WORLD_REGIONS[0];
  let best = WORLD_REGIONS[0];
  let bestDist = Infinity;
  for (const r of WORLD_REGIONS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

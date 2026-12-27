import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  applyWindDisplacement,
  createProceduralStandardMaterial,
  createWindUniforms,
} from '../engine';
import {
  LANDMARKS,
  WATER_LEVEL,
  sampleTerrainHeight,
  sampleTerrainNormal,
  sampleTrailMask,
} from './terrain';
import { registerDynamicColliders, type CylinderCollider } from './colliders';

// Deterministic PRNG for repeatable lush placement
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a single tapered, curved 5-blade grass tuft BufferGeometry with
 * root-to-tip uv.y in [0, 1] for root-anchored wind sway.
 */
function createCurvedGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bladeCount = 5;
  const segs = 3;
  let vertOffset = 0;

  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.35;
    const lean = 0.24 + (b % 3) * 0.08;
    const height = 0.62 + (b % 3) * 0.16;
    const baseHalfW = 0.065;
    const radOffset = 0.11;

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    // Tangent perpendicular to radial outward lean
    const tanX = -sinA;
    const tanZ = cosA;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = baseHalfW * (1 - t * 0.92);
      const curve = t * t * lean;
      const cx = cosA * (radOffset + curve);
      const cz = sinA * (radOffset + curve);
      const cy = t * height;

      // Left & right blade edge vertices (top converges to tip)
      positions.push(cx - tanX * w, cy, cz - tanZ * w);
      positions.push(cx + tanX * w, cy, cz + tanZ * w);

      // Upward-biased painterly normal for soft sunlight wrap
      normals.push(cosA * 0.25, 0.94, sinA * 0.25);
      normals.push(cosA * 0.25, 0.94, sinA * 0.25);

      uvs.push(0, t);
      uvs.push(1, t);
    }

    for (let s = 0; s < segs; s++) {
      const i0 = vertOffset + s * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i2, i1, i3, i2);
    }

    vertOffset += (segs + 1) * 2;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * Builds an organically sculpted trunk with flared root base and curved taper
 * (strictly obeying anti-blocky rules — never a plain cylinder).
 */
function createOrganicTrunkGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.18, 0.44, 3.8, 8, 6);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + 1.9) / 3.8; // 0 at root -> 1 at crown
    // Root flare at base
    const flare = t < 0.22 ? 1 + (0.22 - t) * 1.9 : 1;
    // Gentle organic S-bend
    const bendX = Math.sin(t * Math.PI * 1.1) * 0.26;
    const bendZ = Math.cos(t * Math.PI * 0.8) * 0.14 - 0.14;
    pos.setXYZ(i, x * flare + bendX, y + 1.9, z * flare + bendZ);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a soft organic displaced rock/boulder geometry with planar facets & rounded edges.
 */
function createSculptedRockGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump =
      1 +
      Math.sin(x * 3.1 + y * 2.3) * 0.14 +
      Math.cos(z * 2.7 - y * 2.1) * 0.12;
    const flattenBottom = y < -0.25 ? 0.65 : 1.0;
    pos.setXYZ(i, x * lump * 1.15, y * lump * 0.78 * flattenBottom, z * lump * 1.08);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a soft painterly sculpted leaf-cluster canopy lobe with upward-shifted normals
 * and uv.y = 0.5..1.0 so wind bends the outer canopy softly.
 */
function createLeafClusterGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1.35, 2);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const puff =
      1 +
      Math.sin(x * 2.4 + z * 2.1) * 0.13 +
      Math.cos(y * 3.0 + x * 1.7) * 0.09;
    const sy = y < 0 ? y * 0.68 : y * 0.88;
    pos.setXYZ(i, x * puff, sy * puff, z * puff);
    uvs[i * 2] = 0.5;
    uvs[i * 2 + 1] = THREE.MathUtils.clamp((y + 1.35) / 2.7, 0.25, 1.0);
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  hueTint: number;
}

/**
 * High-performance InstancedMesh foliage & rocks covering the entire open world:
 * - Stylized multi-canopy wind-swaying trees (curved bark trunks + 4 layered leaf lobes each)
 * - 950 tapered curved wind-swaying grass blade tufts
 * - 180 colorful wildflowers
 * - 75 sculpted mossy boulders (larger rocks & trunks automatically registered for player collision)
 */
export function FoliageAndRocks() {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);

  const windUniforms = useMemo(() => createWindUniforms(0.24), []);
  const canopyWindUniforms = useMemo(() => createWindUniforms(0.14), []);

  const assets = useMemo(() => {
    const trunkGeom = createOrganicTrunkGeometry();
    const canopyGeom = createLeafClusterGeometry();
    const grassGeom = createCurvedGrassTuftGeometry();
    const flowerGeom = new THREE.DodecahedronGeometry(0.14, 0);
    const rockGeom = createSculptedRockGeometry();

    const barkMat = createProceduralStandardMaterial('bark', { repeat: [2, 3] });

    const canopyMat = createProceduralStandardMaterial(
      'grass',
      { repeat: [2, 2], normalStrength: 1.5 },
      {
        color: '#ffffff',
        roughness: 0.82,
        metalness: 0.02,
      },
    );
    applyWindDisplacement(canopyMat, canopyWindUniforms);

    const grassMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    applyWindDisplacement(grassMat, windUniforms);

    const flowerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.65,
      metalness: 0.02,
    });

    const rockMat = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });

    return {
      trunkGeom,
      canopyGeom,
      grassGeom,
      flowerGeom,
      rockGeom,
      barkMat,
      canopyMat,
      grassMat,
      flowerMat,
      rockMat,
    };
  }, [windUniforms, canopyWindUniforms]);

  // Precompute deterministic world placements + colliders
  const placements = useMemo(() => {
    const rand = mulberry32(4219);
    const normal = new THREE.Vector3();

    const isClearOfLandmarks = (x: number, z: number, minPad: number) => {
      if (Math.hypot(x, z) < 19.5 + minPad) return false; // Nexus Square
      if (Math.hypot(x - LANDMARKS.groveRuins.x, z - LANDMARKS.groveRuins.z) < 8.5 + minPad) return false;
      if (Math.hypot(x - LANDMARKS.observatory.x, z - LANDMARKS.observatory.z) < 11.5 + minPad) return false;
      if (Math.hypot(x - LANDMARKS.lighthouse.x, z - LANDMARKS.lighthouse.z) < 7.5 + minPad) return false;
      if (Math.abs(x) < 6.5 && z < -20 && z > -55) return false; // Quarry bridge & trail
      if (Math.hypot(x + 24, z - 44) < 12) return false; // Pier approach
      return true;
    };

    // 1. Stylized Multi-Canopy Trees (dense in Whispering Grove, scenic framing elsewhere)
    const trees: TreePlacement[] = [];
    const colliders: CylinderCollider[] = [];

    for (let attempt = 0; attempt < 420 && trees.length < 68; attempt++) {
      // Bias 60% of trees into Whispering Grove (East)
      const inGrove = attempt < 220;
      const x = inGrove ? 21 + rand() * 48 : (rand() * 2 - 1) * 68;
      const z = inGrove ? -28 + rand() * 58 : (rand() * 2 - 1) * 62;
      const y = sampleTerrainHeight(x, z);
      if (y < 2.1 || y > 10.6) continue;
      if (!isClearOfLandmarks(x, z, 2.5)) continue;
      if (sampleTrailMask(x, z) > 0.25) continue;

      sampleTerrainNormal(x, z, normal);
      if (1 - normal.y > 0.28) continue;

      // Minimum spacing between trees
      let tooClose = false;
      for (const existing of trees) {
        if (Math.hypot(x - existing.x, z - existing.z) < (inGrove ? 5.2 : 7.5)) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scale = 0.85 + rand() * 0.55;
      trees.push({ x, y: y - 0.15, z, scale, rotY: rand() * Math.PI * 2, hueTint: rand() });
      colliders.push({ id: `tree-${trees.length}`, x, z, radius: 0.62 * scale });
    }

    // 2. Sculpted Mossy Boulders (Quarry terraces, Grove accents, Coastal headland)
    const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    for (let attempt = 0; attempt < 360 && rocks.length < 72; attempt++) {
      const x = (rand() * 2 - 1) * 74;
      const z = (rand() * 2 - 1) * 72;
      const y = sampleTerrainHeight(x, z);
      if (y < WATER_LEVEL - 0.2 || y > 14.8) continue;
      if (!isClearOfLandmarks(x, z, 1.5)) continue;
      if (sampleTrailMask(x, z) > 0.3) continue;

      const baseScale = 0.75 + rand() * 1.45;
      const sx = baseScale * (0.85 + rand() * 0.45);
      const sy = baseScale * (0.7 + rand() * 0.45);
      const sz = baseScale * (0.85 + rand() * 0.45);
      rocks.push({ x, y: y - sy * 0.22, z, sx, sy, sz, ry: rand() * Math.PI * 2 });
      if (baseScale > 1.05) {
        colliders.push({ id: `rock-${rocks.length}`, x, z, radius: Math.max(sx, sz) * 0.78 });
      }
    }

    // 3. Tapered Curved Grass Blade Tufts (950)
    const grass: Array<{ x: number; y: number; z: number; s: number; ry: number; tint: number }> = [];
    for (let attempt = 0; attempt < 2600 && grass.length < 950; attempt++) {
      const x = (rand() * 2 - 1) * 68;
      const z = (rand() * 2 - 1) * 66;
      const y = sampleTerrainHeight(x, z);
      if (y < 1.9 || y > 9.4) continue;
      if (Math.hypot(x, z) < 17.5) continue; // Keep cobblestone plaza clean
      if (sampleTrailMask(x, z) > 0.35) continue;
      sampleTerrainNormal(x, z, normal);
      if (1 - normal.y > 0.32) continue;

      grass.push({
        x,
        y: y - 0.05,
        z,
        s: 0.7 + rand() * 0.75,
        ry: rand() * Math.PI * 2,
        tint: rand(),
      });
    }

    // 4. Stylized Meadow Wildflowers (180)
    const flowers: Array<{ x: number; y: number; z: number; s: number; colorIdx: number }> = [];
    for (let i = 0; i < grass.length && flowers.length < 180; i += 5) {
      const g = grass[i];
      flowers.push({
        x: g.x + (rand() - 0.5) * 0.6,
        y: g.y + 0.34 * g.s,
        z: g.z + (rand() - 0.5) * 0.6,
        s: 0.65 + rand() * 0.55,
        colorIdx: Math.floor(rand() * 4),
      });
    }

    return { trees, rocks, grass, flowers, colliders };
  }, []);

  // Register tree & boulder colliders into the global world collision solver
  useEffect(() => {
    registerDynamicColliders(placements.colliders);
    return () => registerDynamicColliders([]);
  }, [placements.colliders]);

  // Populate InstancedMesh matrices & painterly color tints once on mount
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Trees: Trunks + 4 overlapping stylized canopy clusters per tree
    if (trunkRef.current && canopyRef.current) {
      let canopyIdx = 0;
      const lobeOffsets: Array<[number, number, number, number]> = [
        [0, 4.15, 0, 1.38],
        [1.05, 3.65, 0.55, 1.05],
        [-0.95, 3.72, -0.45, 1.08],
        [0.15, 4.85, -0.2, 0.92],
      ];

      placements.trees.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        // Multi-lobe painterly canopy palette (BotW emerald / golden sage / teal-pine)
        const baseColor =
          t.hueTint < 0.45 ? '#5da855' : t.hueTint < 0.8 ? '#72b859' : '#4a9362';

        for (let l = 0; l < lobeOffsets.length; l++) {
          const [ox, oy, oz, ls] = lobeOffsets[l];
          const cosR = Math.cos(t.rotY);
          const sinR = Math.sin(t.rotY);
          const wx = t.x + (ox * cosR - oz * sinR) * t.scale;
          const wz = t.z + (ox * sinR + oz * cosR) * t.scale;
          const wy = t.y + oy * t.scale;

          dummy.position.set(wx, wy, wz);
          dummy.rotation.set(l * 0.4, t.rotY + l * 1.1, l * 0.25);
          dummy.scale.setScalar(t.scale * ls);
          dummy.updateMatrix();
          canopyRef.current!.setMatrixAt(canopyIdx, dummy.matrix);

          color.set(baseColor);
          // Upper canopy lobes catch warmer sunlight
          color.offsetHSL(l === 3 ? -0.025 : 0, 0.04, l === 3 ? 0.09 : (l - 1) * 0.025);
          canopyRef.current!.setColorAt(canopyIdx, color);
          canopyIdx++;
        }
      });

      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
    }

    // Grass tufts
    if (grassRef.current) {
      placements.grass.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, g.ry, 0);
        dummy.scale.setScalar(g.s);
        dummy.updateMatrix();
        grassRef.current!.setMatrixAt(i, dummy.matrix);

        color.set('#6cb354').offsetHSL((g.tint - 0.5) * 0.05, 0.05, (g.tint - 0.5) * 0.12);
        grassRef.current!.setColorAt(i, color);
      });
      grassRef.current.instanceMatrix.needsUpdate = true;
      if (grassRef.current.instanceColor) grassRef.current.instanceColor.needsUpdate = true;
    }

    // Wildflowers
    if (flowerRef.current) {
      const palette = ['#ffe375', '#ff98a8', '#9be2ff', '#fff7e0'];
      placements.flowers.forEach((f, i) => {
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        flowerRef.current!.setMatrixAt(i, dummy.matrix);

        color.set(palette[f.colorIdx]);
        flowerRef.current!.setColorAt(i, color);
      });
      flowerRef.current.instanceMatrix.needsUpdate = true;
      if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
    }

    // Sculpted mossy rocks
    if (rockRef.current) {
      placements.rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.ry, 0);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rockRef.current!.setMatrixAt(i, dummy.matrix);
      });
      rockRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [placements]);

  useEffect(() => {
    return () => {
      assets.trunkGeom.dispose();
      assets.canopyGeom.dispose();
      assets.grassGeom.dispose();
      assets.flowerGeom.dispose();
      assets.rockGeom.dispose();
      assets.barkMat.dispose();
      assets.canopyMat.dispose();
      assets.grassMat.dispose();
      assets.flowerMat.dispose();
      assets.rockMat.dispose();
    };
  }, [assets]);

  useFrame((_, delta) => {
    windUniforms.uTime.value += delta;
    canopyWindUniforms.uTime.value += delta;
  });

  return (
    <group name="world-foliage-and-rocks">
      <instancedMesh
        ref={trunkRef}
        args={[assets.trunkGeom, assets.barkMat, placements.trees.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={canopyRef}
        args={[assets.canopyGeom, assets.canopyMat, placements.trees.length * 4]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={grassRef}
        args={[assets.grassGeom, assets.grassMat, placements.grass.length]}
        receiveShadow
      />
      <instancedMesh
        ref={flowerRef}
        args={[assets.flowerGeom, assets.flowerMat, placements.flowers.length]}
      />
      <instancedMesh
        ref={rockRef}
        args={[assets.rockGeom, assets.rockMat, placements.rocks.length]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createProceduralStandardMaterial } from '../engine';
import {
  WORLD_SIZE,
  sampleTerrainColor,
  sampleTerrainHeight,
  sampleTerrainNormal,
} from './terrain';

/**
 * Single seamless curved heightmap terrain mesh with vertex color blending
 * (sand -> dirt trail -> meadow grass -> mossy cliff rock -> alpine snow)
 * paired with procedural PBR normal, roughness, and AO detail textures.
 */
export function TerrainMesh() {
  const { geometry, material } = useMemo(() => {
    const segments = 180;
    const geom = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const normalScratch = new THREE.Vector3();
    const colorScratch = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      pos.setY(i, y);

      sampleTerrainNormal(x, z, normalScratch);
      const slope = 1 - normalScratch.y;
      sampleTerrainColor(x, z, y, slope, colorScratch);

      colors[i * 3] = colorScratch.r;
      colors[i * 3 + 1] = colorScratch.g;
      colors[i * 3 + 2] = colorScratch.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    // Subtle procedural grass/earth PBR normal + roughness + AO detail layered over painterly vertex colors
    const mat = createProceduralStandardMaterial(
      'grass',
      { size: 256, repeat: [26, 26], normalStrength: 1.65 },
      {
        vertexColors: true,
        map: null, // keep clean vertex color biome blending while preserving normal, roughness & AO detail
        roughness: 0.92,
        metalness: 0.02,
      },
    );

    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return (
    <mesh
      name="world-terrain"
      geometry={geometry}
      material={material}
      receiveShadow
    />
  );
}

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { LANDMARKS, sampleTerrainHeight } from './terrain';

const DUMMY = new THREE.Object3D();

/**
 * Subtle floating ambient particles across the open world (zero per-frame heap allocations):
 * - Sunlit golden meadow pollen drifting across the island
 * - Warm rising lantern embers in Nexus Square
 * - Glowing selective-bloom fireflies orbiting Whispering Grove
 * - Fountain water spray droplets arcing & splashing in Nexus Square
 */
export function AmbientParticles() {
  const pollenRef = useRef<THREE.InstancedMesh>(null);
  const fireflyRef = useRef<THREE.InstancedMesh>(null);
  const emberRef = useRef<THREE.InstancedMesh>(null);
  const splashRef = useRef<THREE.InstancedMesh>(null);

  const data = useMemo(() => {
    const pollen: Array<{ bx: number; by: number; bz: number; phase: number; speed: number; scale: number }> = [];
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996;
      const r = 6 + ((i * 19.7) % 62);
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      pollen.push({
        bx,
        by: Math.max(sampleTerrainHeight(bx, bz), 0.5) + 1.2 + (i % 5) * 0.9,
        bz,
        phase: i * 0.83,
        speed: 0.4 + (i % 4) * 0.14,
        scale: 0.045 + (i % 3) * 0.015,
      });
    }

    const fireflies: Array<{ bx: number; by: number; bz: number; phase: number; radius: number }> = [];
    for (let i = 0; i < 48; i++) {
      const a = i * 2.39996;
      const r = 4 + ((i * 7.3) % 24);
      const bx = LANDMARKS.groveCenter.x + Math.cos(a) * r;
      const bz = LANDMARKS.groveCenter.z + Math.sin(a) * r;
      fireflies.push({
        bx,
        by: sampleTerrainHeight(bx, bz) + 1.1 + (i % 4) * 0.75,
        bz,
        phase: i * 1.17,
        radius: 0.9 + (i % 3) * 0.55,
      });
    }

    const embers: Array<{ bx: number; by: number; bz: number; phase: number }> = [];
    for (let i = 0; i < 32; i++) {
      const lIdx = i % 8;
      const a = (lIdx / 8) * Math.PI * 2 + Math.PI / 8;
      embers.push({
        bx: Math.cos(a) * 14.8,
        by: LANDMARKS.nexusPlaza.y + 3.45,
        bz: Math.sin(a) * 14.8,
        phase: i * 0.95,
      });
    }

    const splashes: Array<{ angle: number; phase: number; speed: number }> = [];
    for (let i = 0; i < 36; i++) {
      splashes.push({
        angle: (i / 36) * Math.PI * 2 + (i % 3) * 0.18,
        phase: (i / 36) * 1.0,
        speed: 0.75 + (i % 4) * 0.12,
      });
    }

    return { pollen, fireflies, embers, splashes };
  }, []);

  const assets = useMemo(() => {
    const moteGeom = new THREE.OctahedronGeometry(1, 0);
    const pollenMat = new THREE.MeshStandardMaterial({
      color: '#fff6cc',
      emissive: new THREE.Color('#ffe89e'),
      emissiveIntensity: 0.65,
      roughness: 0.4,
      transparent: true,
      opacity: 0.78,
    });
    const fireflyMat = new THREE.MeshStandardMaterial({
      color: '#d9ff8f',
      emissive: new THREE.Color('#9eff4d'),
      emissiveIntensity: 2.35,
      toneMapped: false,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#ffd085',
      emissive: new THREE.Color('#ff8c2b'),
      emissiveIntensity: 2.1,
      toneMapped: false,
    });
    const splashMat = new THREE.MeshStandardMaterial({
      color: '#e8fbff',
      emissive: new THREE.Color('#8ee8ff'),
      emissiveIntensity: 0.5,
      roughness: 0.15,
      transparent: true,
      opacity: 0.82,
    });
    return { moteGeom, pollenMat, fireflyMat, emberMat, splashMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.moteGeom.dispose();
      assets.pollenMat.dispose();
      assets.fireflyMat.dispose();
      assets.emberMat.dispose();
      assets.splashMat.dispose();
    };
  }, [assets]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    if (pollenRef.current) {
      for (let i = 0; i < data.pollen.length; i++) {
        const p = data.pollen[i];
        DUMMY.position.set(
          p.bx + Math.sin(t * p.speed + p.phase) * 1.8,
          p.by + Math.cos(t * p.speed * 0.8 + p.phase) * 0.55,
          p.bz + Math.cos(t * p.speed * 0.7 + p.phase) * 1.6,
        );
        DUMMY.scale.setScalar(p.scale);
        DUMMY.updateMatrix();
        pollenRef.current.setMatrixAt(i, DUMMY.matrix);
      }
      pollenRef.current.instanceMatrix.needsUpdate = true;
    }

    if (fireflyRef.current) {
      for (let i = 0; i < data.fireflies.length; i++) {
        const f = data.fireflies[i];
        const pulse = 0.045 + (Math.sin(t * 3.1 + f.phase) * 0.5 + 0.5) * 0.045;
        DUMMY.position.set(
          f.bx + Math.cos(t * 0.85 + f.phase) * f.radius,
          f.by + Math.sin(t * 1.35 + f.phase) * 0.65,
          f.bz + Math.sin(t * 0.75 + f.phase) * f.radius,
        );
        DUMMY.scale.setScalar(pulse);
        DUMMY.updateMatrix();
        fireflyRef.current.setMatrixAt(i, DUMMY.matrix);
      }
      fireflyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (emberRef.current) {
      for (let i = 0; i < data.embers.length; i++) {
        const e = data.embers[i];
        const cycle = (t * 0.35 + e.phase) % 1.0;
        const s = (1 - cycle) * 0.045;
        DUMMY.position.set(
          e.bx + Math.sin(t * 2.2 + e.phase) * 0.32,
          e.by + cycle * 2.1,
          e.bz + Math.cos(t * 2.0 + e.phase) * 0.32,
        );
        DUMMY.scale.setScalar(s);
        DUMMY.updateMatrix();
        emberRef.current.setMatrixAt(i, DUMMY.matrix);
      }
      emberRef.current.instanceMatrix.needsUpdate = true;
    }

    if (splashRef.current) {
      const fy = LANDMARKS.nexusPlaza.y + 2.22;
      for (let i = 0; i < data.splashes.length; i++) {
        const sp = data.splashes[i];
        const u = (t * sp.speed + sp.phase) % 1.0;
        const radius = 0.28 + u * 1.95;
        const arcY = fy + Math.sin(u * Math.PI) * 0.95 - u * u * 1.32;
        DUMMY.position.set(Math.cos(sp.angle) * radius, arcY, Math.sin(sp.angle) * radius);
        DUMMY.scale.setScalar(0.055 * (1 - u * 0.4));
        DUMMY.updateMatrix();
        splashRef.current.setMatrixAt(i, DUMMY.matrix);
      }
      splashRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="ambient-particles">
      <instancedMesh ref={pollenRef} args={[assets.moteGeom, assets.pollenMat, data.pollen.length]} frustumCulled={false} />
      <instancedMesh ref={fireflyRef} args={[assets.moteGeom, assets.fireflyMat, data.fireflies.length]} frustumCulled={false} />
      <instancedMesh ref={emberRef} args={[assets.moteGeom, assets.emberMat, data.embers.length]} frustumCulled={false} />
      <instancedMesh ref={splashRef} args={[assets.moteGeom, assets.splashMat, data.splashes.length]} frustumCulled={false} />
    </group>
  );
}

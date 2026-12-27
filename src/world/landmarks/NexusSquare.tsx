import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  createProceduralStandardMaterial,
  createStylizedWaterMaterial,
} from '../../engine';
import { LANDMARKS } from '../terrain';

/**
 * Central Social Plaza ("Nexus Square"):
 * - Beveled cobblestone courtyard with carved stone borders
 * - Carved stone fountain with animated GLSL water & central spire
 * - 8 warm selective-bloom plaza lanterns
 * - Roofed Notice Board, Avatar Upgrade Kiosk, Diamond Shop Pavilion, and 4 seating benches
 */
export function NexusSquare() {
  const fountainWaterRef = useRef<THREE.ShaderMaterial | null>(null);
  const shopDiamondRef = useRef<THREE.Mesh>(null);
  const avatarOrbRef = useRef<THREE.Mesh>(null);

  const assets = useMemo(() => {
    const cobble = createProceduralStandardMaterial('cobblestone', { repeat: [10, 10] });
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [3, 3] });
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [3, 2] });
    const roof = createProceduralStandardMaterial('roofTiles', { repeat: [4, 3] });
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });

    const brass = new THREE.MeshStandardMaterial({
      color: '#d4ab5a',
      roughness: 0.32,
      metalness: 0.78,
    });

    const parchment = new THREE.MeshStandardMaterial({
      color: '#f2e4c4',
      roughness: 0.88,
      metalness: 0.02,
    });

    const warmLanternGlow = new THREE.MeshStandardMaterial({
      color: '#ffe299',
      emissive: new THREE.Color('#ffaa3b'),
      emissiveIntensity: 2.3,
      roughness: 0.2,
      toneMapped: false,
    });

    const diamondGlow = new THREE.MeshStandardMaterial({
      color: '#79f4ff',
      emissive: new THREE.Color('#2bd6ff'),
      emissiveIntensity: 2.1,
      roughness: 0.12,
      metalness: 0.15,
      toneMapped: false,
    });

    const mirrorGlow = new THREE.MeshStandardMaterial({
      color: '#f8c9ff',
      emissive: new THREE.Color('#d36bff'),
      emissiveIntensity: 1.9,
      roughness: 0.15,
      metalness: 0.2,
      toneMapped: false,
    });

    const fountainWater = createStylizedWaterMaterial(2.65);

    // Beveled circular courtyard geometry
    const plazaShape = new THREE.Shape();
    plazaShape.absarc(0, 0, 16.5, 0, Math.PI * 2, false);
    const plazaGeom = new THREE.ExtrudeGeometry(plazaShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.16,
      bevelSegments: 2,
      curveSegments: 40,
    });
    plazaGeom.rotateX(-Math.PI / 2);

    // Beveled octagonal fountain outer wall
    const basinOuter = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = 3.25;
      if (i === 0) basinOuter.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else basinOuter.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    basinOuter.closePath();
    const basinHole = new THREE.Path();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = 2.68;
      if (i === 0) basinHole.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else basinHole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    basinHole.closePath();
    basinOuter.holes.push(basinHole);
    const basinGeom = new THREE.ExtrudeGeometry(basinOuter, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    basinGeom.rotateX(-Math.PI / 2);

    return {
      cobble,
      plaster,
      timber,
      roof,
      mossy,
      brass,
      parchment,
      warmLanternGlow,
      diamondGlow,
      mirrorGlow,
      fountainWater,
      plazaGeom,
      basinGeom,
    };
  }, []);

  fountainWaterRef.current = assets.fountainWater;

  useEffect(() => {
    return () => {
      assets.cobble.dispose();
      assets.plaster.dispose();
      assets.timber.dispose();
      assets.roof.dispose();
      assets.mossy.dispose();
      assets.brass.dispose();
      assets.parchment.dispose();
      assets.warmLanternGlow.dispose();
      assets.diamondGlow.dispose();
      assets.mirrorGlow.dispose();
      assets.fountainWater.dispose();
      assets.plazaGeom.dispose();
      assets.basinGeom.dispose();
    };
  }, [assets]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (fountainWaterRef.current) {
      fountainWaterRef.current.uniforms.uTime.value = t;
    }
    if (shopDiamondRef.current) {
      shopDiamondRef.current.rotation.y += delta * 1.1;
      shopDiamondRef.current.position.y = 2.55 + Math.sin(t * 2.2) * 0.14;
    }
    if (avatarOrbRef.current) {
      avatarOrbRef.current.rotation.y -= delta * 0.85;
      avatarOrbRef.current.position.y = 2.15 + Math.sin(t * 2.5 + 1.2) * 0.1;
    }
  });

  const y = LANDMARKS.nexusPlaza.y;

  const lanternPositions = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      pts.push([Math.cos(a) * 14.8, Math.sin(a) * 14.8]);
    }
    return pts;
  }, []);

  const benchConfigs = useMemo(
    () => [
      { pos: [7.4, 0, 0] as [number, number, number], rotY: -Math.PI / 2 },
      { pos: [-7.4, 0, 0] as [number, number, number], rotY: Math.PI / 2 },
      { pos: [0, 0, -7.4] as [number, number, number], rotY: 0 },
      { pos: [0, 0, 7.4] as [number, number, number], rotY: Math.PI },
    ],
    [],
  );

  return (
    <group name="nexus-square" position={[0, y, 0]}>
      {/* Main beveled cobblestone plaza slab */}
      <mesh geometry={assets.plazaGeom} material={assets.cobble} position={[0, -0.26, 0]} receiveShadow />

      {/* Decorative carved stone perimeter trim ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]} material={assets.plaster} receiveShadow>
        <ringGeometry args={[15.7, 16.45, 48]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.085, 0]} material={assets.plaster} receiveShadow>
        <ringGeometry args={[5.1, 5.55, 36]} />
      </mesh>

      {/* ================== CARVED STONE FOUNTAIN ================== */}
      <group name="nexus-fountain">
        {/* Stepped stone plinth */}
        <mesh position={[0, 0.14, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[3.75, 3.95, 0.28, 8]} />
        </mesh>
        {/* Beveled octagonal basin wall */}
        <mesh geometry={assets.basinGeom} material={assets.plaster} position={[0, 0.24, 0]} castShadow receiveShadow />
        {/* Basin inner dark stone floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.34, 0]} material={assets.mossy} receiveShadow>
          <circleGeometry args={[2.75, 16]} />
        </mesh>
        {/* Animated GLSL Fountain Water */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.86, 0]} material={assets.fountainWater}>
          <circleGeometry args={[2.68, 24]} />
        </mesh>
        {/* Tiered carved central spire */}
        <mesh position={[0, 1.25, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[0.45, 0.82, 1.8, 8]} />
        </mesh>
        <mesh position={[0, 2.05, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[1.25, 0.55, 0.34, 8]} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 2.24, 0]} material={assets.fountainWater}>
          <circleGeometry args={[1.05, 16]} />
        </mesh>
        <mesh position={[0, 2.75, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[0.18, 0.42, 1.05, 8]} />
        </mesh>
        {/* Glowing finial gem */}
        <mesh position={[0, 3.45, 0]} material={assets.diamondGlow}>
          <octahedronGeometry args={[0.28, 0]} />
        </mesh>
      </group>

      {/* ================== 8 WARM PLAZA LANTERNS ================== */}
      {lanternPositions.map(([lx, lz], idx) => (
        <group key={idx} position={[lx, 0, lz]}>
          {/* Carved stone base */}
          <mesh position={[0, 0.32, 0]} material={assets.plaster} castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.34, 0.64, 6]} />
          </mesh>
          {/* Tapered timber post */}
          <mesh position={[0, 1.85, 0]} material={assets.timber} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.14, 2.6, 6]} />
          </mesh>
          {/* Projecting bracket arm */}
          <mesh position={[0, 3.12, 0]} material={assets.brass} castShadow>
            <cylinderGeometry args={[0.26, 0.14, 0.14, 6]} />
          </mesh>
          {/* Selective-bloom warm lantern core */}
          <mesh position={[0, 3.42, 0]} material={assets.warmLanternGlow}>
            <cylinderGeometry args={[0.16, 0.13, 0.44, 6]} />
          </mesh>
          {/* Pagoda lantern cap */}
          <mesh position={[0, 3.74, 0]} material={assets.roof} castShadow>
            <coneGeometry args={[0.38, 0.28, 6]} />
          </mesh>
          {idx % 4 === 0 && (
            <pointLight position={[0, 3.4, 0]} color="#ffb95e" intensity={4.5} distance={14} decay={2} />
          )}
        </group>
      ))}

      {/* ================== SEATING BENCHES (4) ================== */}
      {benchConfigs.map((b, i) => (
        <group key={i} position={b.pos} rotation={[0, b.rotY, 0]}>
          {/* Carved stone legs */}
          <mesh position={[-0.95, 0.26, 0]} material={assets.plaster} castShadow receiveShadow>
            <cylinderGeometry args={[0.16, 0.2, 0.52, 6]} />
          </mesh>
          <mesh position={[0.95, 0.26, 0]} material={assets.plaster} castShadow receiveShadow>
            <cylinderGeometry args={[0.16, 0.2, 0.52, 6]} />
          </mesh>
          {/* Weathered timber seat slats */}
          <mesh position={[0, 0.55, -0.14]} material={assets.timber} castShadow receiveShadow>
            <boxGeometry args={[2.35, 0.1, 0.24]} />
          </mesh>
          <mesh position={[0, 0.55, 0.14]} material={assets.timber} castShadow receiveShadow>
            <boxGeometry args={[2.35, 0.1, 0.24]} />
          </mesh>
          {/* Angled backrest */}
          <mesh position={[0, 0.96, -0.28]} rotation={[-0.18, 0, 0]} material={assets.timber} castShadow receiveShadow>
            <boxGeometry args={[2.3, 0.34, 0.09]} />
          </mesh>
        </group>
      ))}

      {/* ================== NOTICE BOARD ================== */}
      <group
        name="notice-board"
        position={[LANDMARKS.noticeBoard.x, 0, LANDMARKS.noticeBoard.z]}
        rotation={[0, Math.PI * 0.28, 0]}
      >
        {/* Stone plinth */}
        <mesh position={[0, 0.18, 0]} material={assets.plaster} castShadow receiveShadow>
          <boxGeometry args={[3.1, 0.36, 1.15]} />
        </mesh>
        {/* Timber frame posts */}
        <mesh position={[-1.25, 1.5, 0]} material={assets.timber} castShadow receiveShadow>
          <cylinderGeometry args={[0.11, 0.13, 2.5, 6]} />
        </mesh>
        <mesh position={[1.25, 1.5, 0]} material={assets.timber} castShadow receiveShadow>
          <cylinderGeometry args={[0.11, 0.13, 2.5, 6]} />
        </mesh>
        {/* Recessed wooden backing panel */}
        <mesh position={[0, 1.62, 0]} material={assets.timber} castShadow receiveShadow>
          <boxGeometry args={[2.35, 1.38, 0.16]} />
        </mesh>
        {/* Pinned parchment notices */}
        <mesh position={[-0.65, 1.76, 0.095]} rotation={[0, 0, 0.06]} material={assets.parchment}>
          <boxGeometry args={[0.52, 0.62, 0.02]} />
        </mesh>
        <mesh position={[0.04, 1.55, 0.095]} rotation={[0, 0, -0.05]} material={assets.parchment}>
          <boxGeometry args={[0.58, 0.66, 0.02]} />
        </mesh>
        <mesh position={[0.68, 1.74, 0.095]} rotation={[0, 0, 0.04]} material={assets.parchment}>
          <boxGeometry args={[0.46, 0.56, 0.02]} />
        </mesh>
        {/* Pitched roof-tile eaves */}
        <mesh position={[0, 2.72, 0.36]} rotation={[0.45, 0, 0]} material={assets.roof} castShadow>
          <boxGeometry args={[3.15, 0.14, 1.05]} />
        </mesh>
        <mesh position={[0, 2.72, -0.36]} rotation={[-0.45, 0, 0]} material={assets.roof} castShadow>
          <boxGeometry args={[3.15, 0.14, 1.05]} />
        </mesh>
        {/* Warm hanging lantern */}
        <mesh position={[0, 2.48, 0.55]} material={assets.warmLanternGlow}>
          <octahedronGeometry args={[0.14, 0]} />
        </mesh>
      </group>

      {/* ================== AVATAR UPGRADE KIOSK ================== */}
      <group
        name="avatar-upgrade-kiosk"
        position={[LANDMARKS.avatarKiosk.x, 0, LANDMARKS.avatarKiosk.z]}
        rotation={[0, -Math.PI * 0.28, 0]}
      >
        {/* Tiered stone foundation */}
        <mesh position={[0, 0.22, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[2.35, 2.6, 0.44, 8]} />
        </mesh>
        {/* Timber archway columns */}
        <mesh position={[-1.45, 1.75, -0.45]} material={assets.timber} castShadow receiveShadow>
          <cylinderGeometry args={[0.14, 0.18, 2.9, 8]} />
        </mesh>
        <mesh position={[1.45, 1.75, -0.45]} material={assets.timber} castShadow receiveShadow>
          <cylinderGeometry args={[0.14, 0.18, 2.9, 8]} />
        </mesh>
        {/* Curved ornamental brass arch */}
        <mesh position={[0, 2.85, -0.45]} material={assets.brass} castShadow>
          <torusGeometry args={[1.45, 0.12, 10, 24, Math.PI]} />
        </mesh>
        {/* Roof tile canopy */}
        <mesh position={[0, 3.65, -0.25]} material={assets.roof} castShadow>
          <coneGeometry args={[2.55, 1.1, 8]} />
        </mesh>
        {/* Pedestal mirror/orb */}
        <mesh position={[0, 0.95, 0.1]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[0.5, 0.72, 1.05, 8]} />
        </mesh>
        <mesh ref={avatarOrbRef} position={[0, 2.15, 0.1]} material={assets.mirrorGlow}>
          <icosahedronGeometry args={[0.42, 1]} />
        </mesh>
      </group>

      {/* ================== DIAMOND SHOP PAVILION ================== */}
      <group
        name="diamond-shop-pavilion"
        position={[LANDMARKS.diamondShop.x, 0, LANDMARKS.diamondShop.z]}
        rotation={[0, Math.PI * 0.72, 0]}
      >
        {/* Heavy beveled octagonal stone foundation */}
        <mesh position={[0, 0.26, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[3.15, 3.45, 0.52, 8]} />
        </mesh>
        {/* 6 perimeter timber columns + brass collars */}
        {[0, 1, 2, 3, 4, 5].map((idx) => {
          const a = (idx / 6) * Math.PI * 2 + Math.PI / 6;
          const cx = Math.cos(a) * 2.45;
          const cz = Math.sin(a) * 2.45;
          return (
            <group key={idx} position={[cx, 0, cz]}>
              <mesh position={[0, 2.0, 0]} material={assets.timber} castShadow receiveShadow>
                <cylinderGeometry args={[0.14, 0.18, 3.1, 8]} />
              </mesh>
              <mesh position={[0, 3.42, 0]} material={assets.brass}>
                <cylinderGeometry args={[0.24, 0.16, 0.22, 6]} />
              </mesh>
            </group>
          );
        })}
        {/* Curved plaster shop counter */}
        <mesh position={[0, 0.95, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[1.15, 1.32, 0.96, 8]} />
        </mesh>
        <mesh position={[0, 1.46, 0]} material={assets.timber} castShadow receiveShadow>
          <cylinderGeometry args={[1.28, 1.22, 0.12, 8]} />
        </mesh>
        {/* Double-tiered terracotta roof-tile pagoda */}
        <mesh position={[0, 4.15, 0]} material={assets.roof} castShadow receiveShadow>
          <coneGeometry args={[3.75, 1.45, 8]} />
        </mesh>
        <mesh position={[0, 5.1, 0]} material={assets.roof} castShadow>
          <coneGeometry args={[2.1, 1.05, 8]} />
        </mesh>
        <mesh position={[0, 5.72, 0]} material={assets.brass}>
          <octahedronGeometry args={[0.24, 0]} />
        </mesh>
        {/* Floating selective-bloom cyan Diamond showcase */}
        <mesh ref={shopDiamondRef} position={[0, 2.55, 0]} material={assets.diamondGlow}>
          <octahedronGeometry args={[0.52, 0]} />
        </mesh>
        <pointLight position={[0, 2.6, 0]} color="#6be8ff" intensity={3.8} distance={10} decay={2} />
      </group>

      {/* ================== EXPLORER OUTFITTER STALL ================== */}
      <group
        name="explorer-outfitter-stall"
        position={[11.8, 0, 8.4]}
        rotation={[0, -Math.PI * 0.72, 0]}
      >
        {/* Stone foundation */}
        <mesh position={[0, 0.2, 0]} material={assets.plaster} castShadow receiveShadow>
          <boxGeometry args={[3.6, 0.4, 2.2]} />
        </mesh>
        {/* Timber stall posts */}
        <mesh position={[-1.45, 1.55, -0.75]} material={assets.timber} castShadow>
          <cylinderGeometry args={[0.11, 0.14, 2.5, 6]} />
        </mesh>
        <mesh position={[1.45, 1.55, -0.75]} material={assets.timber} castShadow>
          <cylinderGeometry args={[0.11, 0.14, 2.5, 6]} />
        </mesh>
        <mesh position={[-1.45, 1.4, 0.75]} material={assets.timber} castShadow>
          <cylinderGeometry args={[0.1, 0.13, 2.2, 6]} />
        </mesh>
        <mesh position={[1.45, 1.4, 0.75]} material={assets.timber} castShadow>
          <cylinderGeometry args={[0.1, 0.13, 2.2, 6]} />
        </mesh>
        {/* Weathered timber gear counter */}
        <mesh position={[0, 0.88, 0.45]} material={assets.timber} castShadow receiveShadow>
          <boxGeometry args={[3.0, 0.92, 0.68]} />
        </mesh>
        {/* Sloped roof-tile canopy awning */}
        <mesh position={[0, 2.78, 0]} rotation={[0.24, 0, 0]} material={assets.roof} castShadow>
          <boxGeometry args={[3.95, 0.16, 2.55]} />
        </mesh>
        {/* Display Glider Wing + Grappling Lantern icon */}
        <mesh position={[-0.65, 1.62, -0.45]} rotation={[0, 0, 0.25]} material={assets.brass} castShadow>
          <boxGeometry args={[1.15, 0.42, 0.08]} />
        </mesh>
        <mesh position={[0.72, 1.58, 0.45]} material={assets.warmLanternGlow}>
          <octahedronGeometry args={[0.2, 0]} />
        </mesh>
      </group>
    </group>
  );
}

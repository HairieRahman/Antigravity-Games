import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createSkyDomeMaterial, type SkyDomeUniforms } from '../engine';

export interface AtmosphereProps {
  /** Normalized day progress in [0, 1): 0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 0.0 = midnight. */
  timeOfDay?: number;
  /** Exponential fog density. Defaults to 0.0062. */
  fogDensity?: number;
  /** Shared refs updated with current sun direction & horizon fog color for synchronized water shaders. */
  sunDirectionRef?: MutableRefObject<THREE.Vector3>;
  fogColorRef?: MutableRefObject<THREE.Color>;
}

const SKY_ZENITH_DAY = new THREE.Color('#2c6fc2');
const SKY_ZENITH_NIGHT = new THREE.Color('#091326');
const SKY_HORIZON_DAY = new THREE.Color('#b9ddf2');
const SKY_HORIZON_DUSK = new THREE.Color('#f0a27a');
const SKY_HORIZON_NIGHT = new THREE.Color('#17243d');
const SUN_COLOR_DAY = new THREE.Color('#fff2d4');
const SUN_COLOR_DUSK = new THREE.Color('#ffaa66');

/**
 * Provides the required visual-craft atmospheric rig:
 * - Three-point atmospheric lighting (HemisphereLight + warm PCF sun + cool rim fill)
 * - Custom GLSL Sky Dome (dynamic day/night gradient, sun disc, stars, drifting clouds)
 * - PMREM RoomEnvironment IBL reflections
 * - Synchronized FogExp2 atmospheric haze
 */
export function Atmosphere({
  timeOfDay = 0.42,
  fogDensity = 0.0062,
  sunDirectionRef,
  fogColorRef,
}: AtmosphereProps) {
  const { gl, scene, camera } = useThree();
  const skyMeshRef = useRef<THREE.Mesh>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);

  const skyMaterial = useMemo(() => createSkyDomeMaterial(), []);
  const sunDir = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.55;

    const fog = new THREE.FogExp2('#b9ddf2', fogDensity);
    scene.fog = fog;

    return () => {
      scene.environment = null;
      scene.fog = null;
      envTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, fogDensity]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  const lighting = useMemo(() => {
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const elevation = Math.sin(angle);
    const azimuth = Math.cos(angle);
    sunDir.set(azimuth * 0.72, elevation, 0.52).normalize();

    const dayFactor = THREE.MathUtils.clamp((elevation + 0.15) / 0.55, 0, 1);
    const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(elevation - 0.08) / 0.28, 0, 1);

    const zenith = SKY_ZENITH_NIGHT.clone().lerp(SKY_ZENITH_DAY, dayFactor);
    const horizon = SKY_HORIZON_NIGHT.clone()
      .lerp(SKY_HORIZON_DAY, dayFactor)
      .lerp(SKY_HORIZON_DUSK, duskFactor * 0.65);
    const sunColor = SUN_COLOR_DUSK.clone().lerp(SUN_COLOR_DAY, THREE.MathUtils.clamp(elevation * 2.2, 0, 1));

    const uniforms = skyMaterial.uniforms as SkyDomeUniforms;
    uniforms.uSunDirection.value.copy(sunDir);
    uniforms.uZenithColor.value.copy(zenith);
    uniforms.uHorizonColor.value.copy(horizon);
    uniforms.uSunColor.value.copy(sunColor);
    uniforms.uStarIntensity.value = THREE.MathUtils.clamp(1 - dayFactor * 1.4, 0, 1);

    if (sunDirectionRef) sunDirectionRef.current.copy(sunDir);
    if (fogColorRef) fogColorRef.current.copy(horizon);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(horizon);
    }

    return {
      sunPos: [sunDir.x * 78, Math.max(sunDir.y * 78, 12), sunDir.z * 78] as [number, number, number],
      rimPos: [-sunDir.x * 50, 26, -sunDir.z * 50] as [number, number, number],
      sunIntensity: THREE.MathUtils.lerp(0.45, 2.45, dayFactor),
      sunColor,
      hemiSky: zenith.clone().lerp(horizon, 0.45),
      hemiGround: new THREE.Color('#5a6b54').lerp(new THREE.Color('#232b38'), 1 - dayFactor),
    };
  }, [timeOfDay, skyMaterial, sunDir, scene, sunDirectionRef, fogColorRef]);

  useFrame((_, delta) => {
    const uniforms = skyMaterial.uniforms as SkyDomeUniforms;
    uniforms.uTime.value += delta;
    if (skyMeshRef.current) {
      skyMeshRef.current.position.copy(camera.position);
    }
  });

  return (
    <group name="world-atmosphere">
      {/* Custom GLSL Sky Dome */}
      <mesh ref={skyMeshRef} material={skyMaterial} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[320, 32, 24]} />
      </mesh>

      {/* 1. Hemisphere sky/ground bounce */}
      <hemisphereLight args={[lighting.hemiSky, lighting.hemiGround, 0.88]} />

      {/* 2. Primary warm DirectionalLight sun with soft PCF shadows covering the playable world */}
      <directionalLight
        ref={sunLightRef}
        position={lighting.sunPos}
        intensity={lighting.sunIntensity}
        color={lighting.sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={5}
        shadow-camera-far={220}
        shadow-camera-left={-75}
        shadow-camera-right={75}
        shadow-camera-top={75}
        shadow-camera-bottom={-75}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      {/* 3. Cool rim/fill light for silhouette separation */}
      <directionalLight
        position={lighting.rimPos}
        intensity={0.58}
        color="#8ec5ff"
      />
    </group>
  );
}

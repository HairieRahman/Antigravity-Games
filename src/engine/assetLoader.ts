import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface NormalizeModelOptions {
  /** Target height in world meters. If omitted, preserves authored height. */
  targetHeight?: number;
  /** Center X/Z footprint at origin before grounding feet at y = 0. Defaults to true. */
  centerXZ?: boolean;
  /** Enable castShadow on all child meshes. Defaults to true. */
  castShadow?: boolean;
  /** Enable receiveShadow on all child meshes. Defaults to true. */
  receiveShadow?: boolean;
  /** Max texture anisotropy applied to loaded materials. Defaults to 4. */
  anisotropy?: number;
}

export interface LoadedAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  /** World-space bounding dimensions after normalization. */
  size: THREE.Vector3;
  /** Disposes cloned materials/geometries owned by this instance. */
  dispose: () => void;
}

const gltfLoader = new GLTFLoader();
const templateCache = new Map<string, Promise<GLTF>>();

/**
 * Resolves a model filename or relative path against Vite's `BASE_URL`
 * so `./models/<file>` works identically on root domains and subpath Netlify deploys.
 */
export function resolveModelUrl(modelPath: string): string {
  const trimmed = modelPath.replace(/^\.?\//, '');
  const withPrefix = trimmed.startsWith('models/') ? trimmed : `models/${trimmed}`;
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${withPrefix}`;
}

/**
 * Normalizes a Three.js Object3D so its scale matches `targetHeight`, its shadow flags
 * are configured, and its lowest vertex (feet / base) sits flush at `y = 0`.
 */
export function normalizeModel(
  root: THREE.Object3D,
  options: NormalizeModelOptions = {},
): { wrapper: THREE.Group; size: THREE.Vector3 } {
  const {
    targetHeight,
    centerXZ = true,
    castShadow = true,
    receiveShadow = true,
    anisotropy = 4,
  } = options;

  const wrapper = new THREE.Group();
  wrapper.name = `${root.name || 'asset'}_normalized`;
  const pivot = new THREE.Group();
  pivot.name = `${root.name || 'asset'}_pivot`;
  pivot.add(root);
  wrapper.add(pivot);

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (!mat) continue;
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (mat.map) {
          mat.map.anisotropy = Math.max(mat.map.anisotropy, anisotropy);
        }
        mat.envMapIntensity = Math.max(mat.envMapIntensity, 0.85);
      }
    }
  });

  wrapper.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  if (targetHeight && rawSize.y > 0.0001) {
    const scaleFactor = targetHeight / rawSize.y;
    pivot.scale.multiplyScalar(scaleFactor);
    wrapper.updateMatrixWorld(true);
  }

  const scaledBox = new THREE.Box3().setFromObject(pivot);
  const scaledCenter = new THREE.Vector3();
  const finalSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(finalSize);

  if (centerXZ) {
    pivot.position.x -= scaledCenter.x;
    pivot.position.z -= scaledCenter.z;
  }
  // Ground feet / plinth exactly at y = 0
  pivot.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  return { wrapper, size: finalSize };
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of materials) {
      mat?.dispose();
    }
  });
}

/**
 * Loads a drop-in `.glb` / `.gltf` file from `/public/models/`, caches the parsed template,
 * clones it safely (supporting rigged/skinned skeletons), normalizes scale, sets shadows,
 * and grounds feet at `y = 0`.
 */
export async function loadNormalizedModel(
  modelPath: string,
  options: NormalizeModelOptions = {},
): Promise<LoadedAsset> {
  const url = resolveModelUrl(modelPath);

  let templatePromise = templateCache.get(url);
  if (!templatePromise) {
    templatePromise = gltfLoader.loadAsync(url).catch((err) => {
      templateCache.delete(url);
      throw new Error(`Failed to load model "${url}": ${String(err)}`);
    });
    templateCache.set(url, templatePromise);
  }

  const gltf = await templatePromise;
  const cloned = cloneSkinned(gltf.scene);
  const { wrapper, size } = normalizeModel(cloned, options);

  return {
    scene: wrapper,
    animations: gltf.animations.map((clip) => clip.clone()),
    size,
    dispose: () => disposeObjectTree(wrapper),
  };
}

/**
 * Clears cached GLTF templates (e.g., on full scene reset).
 */
export function clearModelCache(): void {
  templateCache.clear();
}

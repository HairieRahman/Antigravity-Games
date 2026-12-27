# Drop-In 3D Models (`/public/models/`)

Place Blender or Hunyuan 3D `.glb` / `.gltf` assets in this directory.

Load models exclusively through [`src/engine/assetLoader.ts`](../../src/engine/assetLoader.ts) using relative names or paths (e.g., `loadNormalizedModel('hero.glb', { targetHeight: 1.8 })`). The loader automatically:

1. Resolves relative paths (`./models/...`) for Netlify/static compatibility.
2. Normalizes height to `targetHeight` in meters.
3. Grounds the asset's feet cleanly at `y = 0` and centers X/Z.
4. Enables `castShadow` and `receiveShadow` on all meshes.

# Ready All Players

A stylized 3D open-world multiplayer web game built with Vite, React, TypeScript, and Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`).

## Project Rules & Standards

Every asset, shader, and module in this repository follows:
- [`/rules/visual-craft-skill.md`](./rules/visual-craft-skill.md) — Stylized painterly PBR art direction, anti-blocky rules, procedural PBR texture requirements, lighting/shaders, and `.glb` asset normalization.
- [`/rules/architecture-skill.md`](./rules/architecture-skill.md) — Modular domain layout, relative asset paths (`base: './'`) for Netlify static deployment, and desktop + mobile input standards.

## Module Layout

- `src/engine/` — Procedural PBR texture generator (`textures.ts`), drop-in GLTF/GLB normalization loader (`assetLoader.ts`), and custom GLSL shaders (`shaders.ts`).
- `src/world/` — Atmosphere, sky dome, terrain, water, foliage, and landmarks.
- `src/player/` — Unified desktop + mobile input controller and player pose/movement systems.
- `src/multiplayer/` — Transport-agnostic multiplayer interfaces and state synchronization.
- `src/economy/` — Currencies, inventory, and item definitions.
- `src/mysteries/` — Runes, portals, and world discovery progression.
- `src/ui/` — HUD overlays and responsive mobile touch controls.
- `public/models/` — Drop-in Blender / Hunyuan 3D `.glb` / `.gltf` models.

## Scripts

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

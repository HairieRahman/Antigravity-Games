# Engineering & Architecture Skill — Ready All Players

> **Mandatory Standard:** All code in **Ready All Players** MUST preserve clean module boundaries, static deployment compatibility, responsive cross-platform controls (desktop + mobile), and strict TypeScript hygiene.

---

## 1. Tech Stack & Runtime Targets

- **Bundler:** Vite (ESM, TypeScript strict mode)
- **UI & 3D:** React + TypeScript + Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`)
- **Hosting:** Static web bundle compatible with **Netlify**, GitHub Pages, or any subpath static host.
- **Target Frame Budget:** Smooth 60 FPS on desktop and stable 30–60 FPS on mobile browsers via instancing, adaptive DPR (`dpr={[1, 2]}`), and pooled allocations inside `useFrame`.

---

## 2. Modular Directory Separation

Code MUST stay separated by domain. Avoid monolithic files or cross-layer spaghetti imports.

```text
/public/
  models/               # Drop-in Blender / Hunyuan 3D .glb/.gltf assets (relative ./models/...)
/rules/
  visual-craft-skill.md # Art direction, PBR materials, shaders, and anti-blocky standards
  architecture-skill.md # Engineering structure, controls, and deployment standards
/src/
  engine/               # Low-level rendering utilities: procedural PBR textures, GLTF loader, GLSL shaders
  world/                # Terrain heightmaps, biomes, water, sky/day-night, landmarks, foliage
  player/               # Local player controller, physics/grounding, camera rig, unified input state
  multiplayer/          # Transport abstraction, room/presence sync, remote avatar interpolation
  economy/              # Currencies, inventory, item definitions, crafting/trading state
  mysteries/            # Runes, puzzles, portals, discovery state, lore triggers
  ui/                   # HUD, menus, interaction prompts, desktop/mobile controls overlay
  App.tsx               # Root composition tying Canvas, world, player, multiplayer, and UI together
  main.tsx              # React DOM entry point
```

### Module Boundary Rules
- **`/src/engine`** has **no dependency** on gameplay modules (`/src/world`, `/src/player`, `/src/economy`, `/src/mysteries`, `/src/ui`).
- **`/src/ui`** reads state and dispatches actions via clean hooks/stores; it never mutates Three.js scene graph nodes directly.
- **`/src/world`** exposes pure deterministic queries (e.g., terrain height sampling, interactable/portal descriptors) so `/src/player` and `/src/mysteries` do not reach into raw mesh internals.
- **`/src/multiplayer`** is transport-agnostic behind an interface (allowing local offline loopback, WebRTC/PartyKit/WebSocket backends without rewriting player or world code).
- **`/src/economy`** and **`/src/mysteries`** maintain serializable state models ready for local persistence or future cloud sync.
- Each module exposes a clean barrel `index.ts` for public types and exports.

---

## 3. Relative Asset Paths & Static Deployment (Netlify Compatible)

1. **`vite.config.ts` MUST set `base: './'`** so built JS, CSS, and asset URLs resolve cleanly from root domains and subpaths alike.
2. **NEVER hardcode root-absolute asset URLs** like `/models/hero.glb` or `/audio/wind.mp3`. Always resolve assets relative to `./` (e.g., `./models/hero.glb` or via `resolveAssetUrl('models/hero.glb')` using `import.meta.env.BASE_URL`).
3. Keep all runtime-fetched 3D assets under `/public/models/` and ensure zero Node-only APIs leak into client bundles.
4. Keep builds 100% self-contained with zero runtime dependency on external CDNs for core shaders, fonts, or textures.

---

## 4. Dual Input Contract: Desktop + Mobile

All player movement, camera orbit, jumping, and world interaction MUST flow through a **single unified input abstraction** (`src/player/input.ts`) consumed by the player controller and camera rig. Never bind keyboard events directly inside unrelated UI or mesh components.

### 4.1 Desktop Controls
| Action | Binding |
|---|---|
| Move | `W` / `A` / `S` / `D` (and Arrow keys fallback) |
| Orbit Camera | Mouse drag / pointer-lock mouse delta + optional scroll zoom |
| Jump | `Space` |
| Interact | `E` |
| Sprint (optional) | `Shift` |

### 4.2 Mobile / Touch Controls
- **Responsive Virtual Joystick** (bottom-left safe area): Smooth analog 2D vector (`[-1, 1]` on X/Y) with deadzone and radial clamp.
- **Touch Camera Drag** (right / open viewport region): Multi-touch safe drag zone that orbits yaw/pitch independently of the left joystick pointer ID.
- **Action Buttons** (bottom-right safe area): Tactile **Jump** and contextual **Interact (`E`)** buttons that emit the exact same input flags as desktop.
- **Viewport Hygiene:** Prevent unwanted browser pull-to-refresh, double-tap zoom, and text selection (`touch-action: none; user-select: none;`) on the game canvas and HUD controls, while respecting `env(safe-area-inset-*)`.

---

## 5. Performance, Memory & TypeScript Standards

1. **Zero Per-Frame Heap Churn:** Never allocate `new THREE.Vector3()`, `new THREE.Matrix4()`, `new THREE.Quaternion()`, or `new THREE.Color()` inside `useFrame` loops. Reuse module-scoped or `useRef` scratch objects.
2. **Strict TypeScript:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`. No `any` escapes without explicit justification.
3. **Resource Disposal:** Dispose custom geometries, materials, `CanvasTexture`s, and `PMREMGenerator` render targets on unmount or cache teardown.
4. **Adaptive Quality:** Cap `Canvas` DPR to `[1, 2]`, use `InstancedMesh` for repeated foliage/props, and keep shadow map sizes balanced (`1024`–`2048`).
5. **Clean Build Gate:** Every milestone MUST pass `npx tsc --noEmit` and `npm run build` with zero TypeScript errors and zero bundler errors before completion.

# Visual Craft & Art Direction Skill — Ready All Players

> **Mandatory Standard:** Every 3D asset, terrain chunk, material, shader, particle effect, and lighting setup in **Ready All Players** MUST follow these rules strictly. No placeholder blocks or flat primitive shortcuts may ship in world scenes.

---

## 1. Target Aesthetic: Stylized Painterly PBR

- **Visual Pillars:** Inspired by *The Legend of Zelda: Breath of the Wild*, *Sky: Children of the Light*, and *Genshin Impact*.
- **Surface Language:** Soft painterly brushwork paired with physically based roughness, ambient occlusion, and subtle micro-normal variation so sunlight, sky bounce, and fog wrap naturally around silhouettes.
- **Color Harmony:** Warm sunlit highlights, cool atmospheric shadow bounce, grounded desaturated earth/stone bases, and reserved high-saturation emissive accents strictly for magical points of interest (crystals, lanterns, mystery runes, portals).
- **Readability:** Clear foreground/midground/background depth separation via atmospheric haze, value contrast, and silhouette layering.

---

## 2. BANNED Defaults (Zero Tolerance)

The following anti-patterns are strictly forbidden across all world geometry and environments:

1. **NEVER use `MeshBasicMaterial` on world geometry** (terrain, rocks, buildings, foliage, props, characters). Use `MeshStandardMaterial`, `MeshPhysicalMaterial`, or custom lighting-aware `ShaderMaterial` / `onBeforeCompile` extensions. *(Exception: intentionally unlit magical emissive cores or sky dome shaders.)*
2. **NEVER build trees out of bare cones on cylinders.** Trees must use tapered, curved, organically branching trunks with bark PBR textures and layered stylized leaf canopy clusters (soft sculpted lobes, curved leaf cards, or multi-tiered displaced spheres with foliage normals and wind motion).
3. **NEVER use untextured `BoxGeometry` buildings.** Architecture must have layered massing, stone foundations, pitched/overhanging roofs, window/door trim, timber framing, arches, or eaves—never bare boxes.
4. **NEVER rely on flat uniform `AmbientLight` alone.** Flat ambient lighting destroys depth and makes stylized geometry look cheap. Always use the three-point atmospheric lighting rig + environment reflections defined in Section 5.
5. **NEVER ship untextured flat plastic surfaces** with uniform default `roughness: 1` or `0.5` across an entire scene without procedural or authored PBR texture sets.

---

## 3. REQUIRED Procedural PBR Material Pipeline (`src/engine/textures.ts`)

Every world surface without an external texture map MUST use our procedural PBR texture generator (`src/engine/textures.ts`), which synthesizes paired offscreen HTML5 Canvas maps with seamless tiling:

- **`map` (Albedo / Base Color):** Painterly color variation, layered brushstrokes, grain, mortar, or organic mottling (sRGB color space).
- **`normalMap` (Normal / Bump):** Sobel-derived tangent-space normal map generated from the matching height field for crisp grazing-light response.
- **`roughnessMap`:** Physically calibrated micro-roughness variation (e.g., glossy mortar crevices vs. matte plaster, damp moss vs. dry rock, satin glazed roof tiles).
- **`aoMap` (Ambient Occlusion):** Cavity darkening inside seams, stone joints, bark grooves, and tile overlaps.

### Required Material Library (8 Core Sets)
All 8 material presets must be available via `getProceduralMaterialSet(kind)`:
1. `grass` — Painterly meadow blades, clover flecks, subtle soil undertones.
2. `cobblestone` — Rounded staggered cobbles with recessed mossy mortar seams.
3. `weatheredTimber` — Wood planks with grain rings, knots, subtle warping, and plank gaps.
4. `plasteredStone` — Hand-troweled stucco/lime plaster with exposed subtle stone flecks and warm weathering.
5. `mossyRock` — Layered cliff striations with organic velvety moss patches along crevices.
6. `sand` — Wind-rippled coastal/dune sand with fine mineral speckle.
7. `roofTiles` — Overlapping scalloped/terracotta stylized roof shingles with shadow lip AO.
8. `bark` — Vertical furrowed tree bark with lichen accents and deep crevice AO.

### Texture & Memory Hygiene
- Enable `RepeatWrapping`, anisotropic filtering (clamped to renderer capabilities), and proper `SRGBColorSpace` on albedo maps only (`NoColorSpace` / linear on normal, roughness, and AO maps).
- Cache generated `CanvasTexture` sets by `(kind, options)` and provide explicit disposal helpers.

---

## 4. REQUIRED Geometry Polish & Silhouette Rules

- **Beveled & Extruded Silhouettes:** Prefer `ExtrudeGeometry` with bevels, `LatheGeometry`, custom lofted/tapered geometries, or displaced organic meshes over sharp 90-degree box edges.
- **Architectural Trim:** Every building and ruin must incorporate at least 3 structural layers:
  - Stone foundation / plinth grounded firmly into terrain (no floating edges on slopes).
  - Recessed windows and doorways with timber/stone frames and sills.
  - Projecting roof eaves, beams, brackets, arches, chimneys, or low stone/wooden fences.
- **Curved Terrain Displacement:**
  - Generate terrain from deterministic multi-octave noise (FBM / ridged / domain-warped heightmap) with smooth height sampling exposed for gameplay and grounding (`sampleTerrainHeight(x, z)`).
  - Apply smooth **vertex color blending** based on elevation, slope, and moisture between **sand → grass → mossy rock → alpine snow**, combined with procedural PBR detail textures.
- **Instanced Foliage Clusters:**
  - Use `THREE.InstancedMesh` for grass tufts, wildflowers, shrubs, and tree leaf clusters.
  - Grass blades must be **tapered and gently curved** (never flat vertical rectangles), grouped into cross/fan tufts with varied scale, yaw, and subtle tint variation via `setColorAt`.
  - Tree canopies must be composed of **layered stylized leaf clusters** with shifted upward/outward normals for soft painterly shading.

---

## 5. REQUIRED Lighting, Atmosphere & Custom Shaders

### 5.1 Three-Point Atmospheric Lighting Rig
1. **`HemisphereLight`:** Sky-to-ground bounce (e.g., luminous sky blue zenith + warm moss/ochre ground bounce) that shifts dynamically with time of day.
2. **Primary Sun (`DirectionalLight`):** Warm golden-white key light casting **soft PCF shadows** (`PCFSoftShadowMap`, tightly fitted shadow frustum around the active player/world focus, tuned `shadow.bias` and `shadow.normalBias` to eliminate acne and peter-panning).
3. **Cool Rim / Fill (`DirectionalLight`):** Low-intensity cool sky/moonlight back-rim light positioned opposite the sun to separate character and architectural silhouettes from the background.

### 5.2 Renderer & Environment Reflections
- Tone mapping: `THREE.ACESFilmicToneMapping` with balanced exposure (`~1.0–1.15`).
- Environment reflections: Generate an IBL environment map using `PMREMGenerator` + `RoomEnvironment` (or dynamic sky PMREM) applied to `scene.environment` at subtle intensity so metals, water, glaze, and stone pick up natural sky reflections.
- Atmospheric depth: Exponential fog (`THREE.FogExp2`) synchronized to the current horizon sky color.

### 5.3 Selective Post-Processing (Bloom)
- Use `@react-three/postprocessing` (`<EffectComposer>` + `<Bloom mipmapBlur luminanceThreshold={1.0} ... />`).
- **Selective Bloom ONLY:** Keep `luminanceThreshold >= 1.0` so sunlit terrain, clouds, and plaster never wash out.
- Only magical emissives—**glowing crystals, lanterns, mystery runes, and portals**—should exceed threshold via `emissiveIntensity > 1.2` and `toneMapped={false}`.

### 5.4 Required Custom GLSL Shaders
1. **Sky Dome (`src/engine/shaders.ts` / `src/world/SkyDome.tsx`):**
   - Custom GLSL dome rendered on `BackSide` sphere following the camera.
   - Smooth dynamic day/night gradient (zenith → mid-sky → warm/cool horizon).
   - Crisp glowing sun disc with Mie-style atmospheric halo.
   - Twinkling procedural starfield fading in at dusk/night.
   - Multi-layered drifting painterly FBM clouds lit by the sun direction.
2. **Stylized Water Shader:**
   - Custom GLSL water surface with animated dual-scrolling normal/ripple octaves.
   - Depth-based absorption tinting (shallow turquoise → deep cerulean/indigo).
   - Soft animated shore foam where water intersects terrain/shoreline depth.
   - Grazing-angle Fresnel sky reflection and crisp stylized sun specular sparkles.
3. **Vertex-Displaced Wind Shader:**
   - Reusable GLSL wind displacement (`uTime`, `uWindStrength`, `uWindDirection`) for grass blades, wildflowers, hanging banners, and tree canopies.
   - Root-anchored falloff (e.g., weighted by `uv.y` or vertex color weight) so bases stay planted while tips sway in traveling gust waves.

---

## 6. Asset Drop-In Readiness (`src/engine/assetLoader.ts`)

All external 3D models (authored in Blender, Hunyuan 3D, etc.) drop into `/public/models/` as `.glb` or `.gltf` files and are loaded exclusively through `src/engine/assetLoader.ts`:

- **Relative Path Resolution:** Always load via `./models/<filename>.glb` so subpath and Netlify static hosting never break.
- **Automatic Scale Normalization:** Normalize loaded asset bounding height to a requested `targetHeight` in world meters (preserving aspect ratio).
- **Automatic Foot Grounding (`y = 0`):** Recenter X/Z around the bounding footprint and shift Y so `boundingBox.min.y === 0`, guaranteeing characters, props, and landmarks rest flush on terrain.
- **Automatic Shadow & Material Setup:** Traverse all child `Mesh` nodes to set `castShadow = true`, `receiveShadow = true`, clamp anisotropy on textures, and ensure PBR materials respond cleanly to scene IBL.
- **Safe Cloning:** Cache loaded GLTF templates and return properly cloned instances (using `SkeletonUtils.clone` for skinned/rigged characters) with cleanup helpers.

---

## 7. Pre-Merge Visual Review Checklist

Before considering any scene, landmark, or prop complete, verify:
- [ ] Zero `MeshBasicMaterial` on world geometry.
- [ ] Zero bare cone-on-cylinder trees or untextured box buildings.
- [ ] All procedural materials supply paired Albedo + Normal + Roughness + AO maps.
- [ ] Soft PCF shadows enabled, properly biased, and cast/received cleanly.
- [ ] Sky dome, `FogExp2`, `ACESFilmicToneMapping`, and PMREM environment active.
- [ ] Bloom triggers *only* on crystals, lanterns, runes, and portals.
- [ ] Dropped-in `.glb` models normalize scale, cast/receive shadows, and ground at `y = 0`.

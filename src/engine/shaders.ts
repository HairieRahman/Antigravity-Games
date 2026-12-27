import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. Custom GLSL Sky Dome (day/night gradient, sun disc, stars, drifting clouds)
// ---------------------------------------------------------------------------

export interface SkyDomeUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uSunDirection: THREE.IUniform<THREE.Vector3>;
  uZenithColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uGroundColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uCloudColor: THREE.IUniform<THREE.Color>;
  uStarIntensity: THREE.IUniform<number>;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform float uStarIntensity;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * valueNoise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDirection);
    float up = dir.y;

    // Sky & ground gradient
    float horizonBlend = pow(1.0 - clamp(up, 0.0, 1.0), 2.3);
    vec3 sky = mix(uZenithColor, uHorizonColor, horizonBlend);
    if (up < 0.0) {
      sky = mix(uHorizonColor, uGroundColor, clamp(-up * 3.0, 0.0, 1.0));
    }

    // Atmospheric sun glow & crisp sun disc
    float sunDot = max(dot(dir, sunDir), 0.0);
    float mieHalo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 96.0) * 0.55;
    float sunDisc = smoothstep(0.9982, 0.9994, sunDot);
    sky += uSunColor * mieHalo * smoothstep(-0.15, 0.15, sunDir.y);
    sky = mix(sky, uSunColor * 1.45, sunDisc * smoothstep(-0.08, 0.05, sunDir.y));

    // Twinkling procedural starfield at dusk/night
    if (uStarIntensity > 0.01 && up > 0.02) {
      vec2 starUv = dir.xz / (up + 0.35) * 42.0;
      vec2 cell = floor(starUv);
      vec2 local = fract(starUv) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.965) {
        float dist = length(local);
        float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 62.8);
        float star = smoothstep(0.18, 0.02, dist) * twinkle;
        sky += vec3(0.88, 0.94, 1.0) * star * uStarIntensity * smoothstep(0.02, 0.25, up);
      }
    }

    // Layered drifting painterly clouds
    if (up > 0.02) {
      vec2 cloudUv = dir.xz / (up + 0.22);
      float layerA = fbm(cloudUv * 0.85 + vec2(uTime * 0.014, uTime * 0.006));
      float layerB = fbm(cloudUv * 1.65 - vec2(uTime * 0.009, -uTime * 0.005));
      float density = smoothstep(0.46, 0.78, layerA * 0.7 + layerB * 0.3);
      float horizonFade = smoothstep(0.02, 0.24, up);

      float silverLining = pow(sunDot, 6.0) * 0.35;
      vec3 litCloud = mix(uCloudColor * 0.78, uCloudColor + uSunColor * silverLining, clamp(layerB + 0.25, 0.0, 1.0));
      sky = mix(sky, litCloud, density * horizonFade * 0.82);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  const uniforms: SkyDomeUniforms = {
    uTime: { value: 0 },
    uSunDirection: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() },
    uZenithColor: { value: new THREE.Color('#2f74c0') },
    uHorizonColor: { value: new THREE.Color('#b9ddf2') },
    uGroundColor: { value: new THREE.Color('#6b8577') },
    uSunColor: { value: new THREE.Color('#fff1cc') },
    uCloudColor: { value: new THREE.Color('#fffaf0') },
    uStarIntensity: { value: 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------------------
// 2. Custom GLSL Stylized Water Shader (dual ripples, shore foam, fresnel, depth)
// ---------------------------------------------------------------------------

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float waveA = sin(pos.x * 0.45 + uTime * 1.3) * 0.06;
    float waveB = cos(pos.z * 0.52 - uTime * 1.1) * 0.05;
    pos.y += waveA + waveB;
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDirection;
  uniform float uShoreRadius;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.35;
    // Dual scrolling ripple octaves
    float n1 = noise(p * 2.2 + vec2(uTime * 0.28, uTime * 0.16));
    float n2 = noise(p * 3.8 - vec2(uTime * 0.21, -uTime * 0.24));
    vec3 rippleNormal = normalize(vec3((n1 - 0.5) * 0.28, 1.0, (n2 - 0.5) * 0.28));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, rippleNormal), 0.0), 3.2);

    // Radial depth & shore foam intersection proxy (can be overridden by terrain depth texture)
    float radial = length(vWorldPos.xz) / max(uShoreRadius, 0.001);
    float depthFactor = clamp(1.0 - radial, 0.0, 1.0);
    vec3 waterColor = mix(uShallowColor, uDeepColor, smoothstep(0.05, 0.75, depthFactor));
    waterColor = mix(waterColor, uSkyColor, fresnel * 0.55);

    // Animated shore foam line
    float foamNoise = n1 * 0.6 + n2 * 0.4;
    float shoreBand = smoothstep(0.18, 0.0, depthFactor - foamNoise * 0.12);
    waterColor = mix(waterColor, uFoamColor, shoreBand * 0.85);

    // Crisp sun specular sparkle
    vec3 halfVec = normalize(normalize(uSunDirection) + viewDir);
    float spec = pow(max(dot(rippleNormal, halfVec), 0.0), 96.0);
    waterColor += vec3(1.0, 0.96, 0.84) * spec * 0.9;

    gl_FragColor = vec4(waterColor, 0.88);
  }
`;

export function createStylizedWaterMaterial(shoreRadius = 24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#47c4c9') },
      uDeepColor: { value: new THREE.Color('#1d5e8a') },
      uFoamColor: { value: new THREE.Color('#f0fbff') },
      uSkyColor: { value: new THREE.Color('#a8d8f5') },
      uSunDirection: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() },
      uShoreRadius: { value: shoreRadius },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
  attribute float aDepth;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vDepth;

  void main() {
    vDepth = aDepth;
    vec3 pos = position;
    float swell = smoothstep(0.0, 2.5, aDepth);
    float waveA = sin(pos.x * 0.19 + pos.z * 0.11 + uTime * 1.15) * 0.14;
    float waveB = cos(pos.z * 0.23 - pos.x * 0.14 + uTime * 0.95) * 0.11;
    float chop = sin((pos.x - pos.z) * 0.55 + uTime * 2.1) * 0.03;
    pos.y += (waveA + waveB + chop) * (0.25 + 0.75 * swell);
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDirection;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.24;
    float n1 = noise(p * 2.0 + vec2(uTime * 0.24, uTime * 0.14));
    float n2 = noise(p * 3.6 - vec2(uTime * 0.18, -uTime * 0.22));
    float n3 = noise(p * 6.5 + vec2(-uTime * 0.12, uTime * 0.31));

    vec3 rippleNormal = normalize(vec3(
      (n1 - 0.5) * 0.32 + (n3 - 0.5) * 0.14,
      1.0,
      (n2 - 0.5) * 0.32 - (n3 - 0.5) * 0.14
    ));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, rippleNormal), 0.0), 3.4);

    // Depth-based color absorption
    float d = max(vDepth, 0.0);
    vec3 col = mix(uShallowColor, uMidColor, smoothstep(0.15, 2.2, d));
    col = mix(col, uDeepColor, smoothstep(2.0, 7.5, d));

    // Painterly shallow caustic shimmer
    float caustic = smoothstep(0.58, 0.92, (n1 + n2) * 0.5) * (1.0 - smoothstep(0.4, 3.0, d));
    col += vec3(0.28, 0.45, 0.42) * caustic * 0.45;

    // Fresnel sky reflection
    col = mix(col, uSkyColor, fresnel * 0.62);

    // Animated shore foam intersection lines
    float wavePhase = sin(d * 5.2 - uTime * 2.4 + n1 * 4.0) * 0.5 + 0.5;
    float shorelineFoam = smoothstep(0.75, 0.05, d - (n1 * 0.45 + n2 * 0.25));
    float secondaryRipple = smoothstep(0.65, 0.95, wavePhase) * smoothstep(1.9, 0.25, d);
    float foamMask = clamp(shorelineFoam + secondaryRipple * 0.55, 0.0, 1.0);
    col = mix(col, uFoamColor, foamMask * 0.9);

    // Crisp sun specular sparkle
    vec3 halfVec = normalize(normalize(uSunDirection) + viewDir);
    float spec = pow(max(dot(rippleNormal, halfVec), 0.0), 110.0);
    float sparkle = smoothstep(0.76, 0.96, n3) * pow(max(dot(rippleNormal, halfVec), 0.0), 28.0);
    col += vec3(1.0, 0.95, 0.82) * (spec * 1.15 + sparkle * 0.45);

    // Exponential atmospheric fog integration
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float alpha = mix(0.72, 0.96, smoothstep(0.0, 1.4, d));
    alpha = max(alpha, foamMask * 0.95);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createOceanWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#57d4d1') },
      uMidColor: { value: new THREE.Color('#2185a9') },
      uDeepColor: { value: new THREE.Color('#134670') },
      uFoamColor: { value: new THREE.Color('#f4fcff') },
      uSkyColor: { value: new THREE.Color('#b6def5') },
      uSunDirection: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() },
      uFogColor: { value: new THREE.Color('#b9ddf2') },
      uFogDensity: { value: 0.0062 },
    },
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------------------
// 3. Vertex-Displaced Wind Shader Extension (grass, flowers, banners, canopies)
// ---------------------------------------------------------------------------

export interface WindUniforms {
  uTime: THREE.IUniform<number>;
  uWindStrength: THREE.IUniform<number>;
  uWindDirection: THREE.IUniform<THREE.Vector2>;
}

export function createWindUniforms(strength = 0.22): WindUniforms {
  return {
    uTime: { value: 0 },
    uWindStrength: { value: strength },
    uWindDirection: { value: new THREE.Vector2(1.0, 0.35).normalize() },
  };
}

/**
 * Patches any MeshStandardMaterial / MeshPhysicalMaterial with root-anchored
 * vertex wind displacement (weighted by `uv.y` so bases remain planted).
 */
export function applyWindDisplacement(
  material: THREE.MeshStandardMaterial,
  windUniforms: WindUniforms,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.uniforms.uWindDirection = windUniforms.uWindDirection;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform vec2 uWindDirection;
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
        #include <begin_vertex>
        float swayWeight = clamp(uv.y, 0.0, 1.0);
        vec4 worldPivot = modelMatrix * vec4(transformed, 1.0);
        float gust = sin(worldPivot.x * 0.45 + worldPivot.z * 0.35 + uTime * 2.1) * 0.65
                   + sin(worldPivot.x * 1.1 - uTime * 3.4) * 0.35;
        vec2 windOffset = uWindDirection * gust * uWindStrength * swayWeight * swayWeight;
        transformed.x += windOffset.x;
        transformed.z += windOffset.y;
      `,
    );
  };
  material.customProgramCacheKey = () => 'ready-all-players-wind-v1';
  material.needsUpdate = true;
}

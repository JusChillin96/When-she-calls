import * as THREE from 'three';

export interface EnvStreetTexturePack {
  asphaltMap: THREE.Texture;
  asphaltRoughnessMap: THREE.Texture;
  asphaltBumpMap: THREE.Texture;
  concreteMap: THREE.Texture;
  concreteRoughnessMap: THREE.Texture;
  concreteBumpMap: THREE.Texture;
  ironMap: THREE.Texture;
  ironBumpMap: THREE.Texture;
  dispose: () => void;
}

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin((ix + seed * 17) * 127.1 + (iy + seed * 31) * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2(ix0, iy0, seed);
  const n10 = hash2(ix1, iy0, seed);
  const n01 = hash2(ix0, iy1, seed);
  const n11 = hash2(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(u, v, period, seed + o * 13) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function clampByte(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

function makeDataTexture(
  size: number,
  data: Uint8Array,
  colorSpace: THREE.ColorSpace,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      const clamped = new Uint8ClampedArray(data.length);
      clamped.set(data);
      ctx.putImageData(new ImageData(clamped, size, size), 0, 0);
      tex = new THREE.CanvasTexture(canvas);
    } else {
      tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    }
  } else {
    tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates deterministic, tileable procedural albedo, roughness, and bump maps
 * using raw RGBA DataTextures so they work identically in WebGL and Node tests.
 */
export function createEnvStreetTextures(): EnvStreetTexturePack {
  const asphaltSize = 256;
  const asphaltColorBytes = new Uint8Array(asphaltSize * asphaltSize * 4);
  const asphaltRoughBytes = new Uint8Array(asphaltSize * asphaltSize * 4);
  const asphaltBumpBytes = new Uint8Array(asphaltSize * asphaltSize * 4);

  // Road width is 6.8m (-3.4 to +3.4). U spans full width [0..1] so tire ruts stay lane-aligned.
  // Four realistic wheel track centers across the two-way street:
  // Right lane (-X): -2.05m (u=0.198), -0.95m (u=0.360)
  // Left lane (+X): +0.95m (u=0.640), +2.05m (u=0.802)
  const tireTrackCenters = [0.198, 0.36, 0.64, 0.802];

  for (let y = 0; y < asphaltSize; y++) {
    const v = y / asphaltSize;
    for (let x = 0; x < asphaltSize; x++) {
      const u = x / asphaltSize;
      const idx = (y * asphaltSize + x) * 4;

      const macroGrime = fbmPeriodic(u, v, 4, 4, 3);
      const aggregate = fbmPeriodic(u, v, 32, 3, 19);
      const fineGrit = hash2(x, y, 41);

      // Compute tire-track wear & dark rubber/oil staining along U
      let tireWear = 0;
      for (const center of tireTrackCenters) {
        const dist = Math.abs(u - center);
        const band = Math.exp(-(dist * dist) / (2 * 0.042 * 0.042));
        tireWear = Math.max(tireWear, band);
      }
      // Gutter dampness near u=0 and u=1
      const gutterEdge = Math.min(u, 1 - u);
      const gutterDamp = gutterEdge < 0.09 ? 1 - gutterEdge / 0.09 : 0;

      // Subtle oil blotch pockets in the tire lanes
      const oilPatch = Math.max(0, fbmPeriodic(u, v, 6, 3, 73) - 0.57) * 2.3;
      const oilStrength = Math.min(1, oilPatch * (0.45 + 0.55 * tireWear));

      // Base asphalt dark slate charcoal -> darkened by tire wear, gutter damp, oil
      let lum = 36 + (macroGrime - 0.5) * 18 + (aggregate - 0.5) * 20 + (fineGrit - 0.5) * 12;
      lum -= tireWear * 11.5;
      lum -= gutterDamp * 11.0;
      lum -= oilStrength * 8.5;

      // Slight warm grime in dry crown, cool slate-blue tint in damp tire tracks & gutters
      const r = clampByte(lum * 0.94 + oilStrength * 3.0);
      const g = clampByte(lum * 0.98 + (1 - tireWear) * 1.5);
      const b = clampByte(lum * 1.07 + gutterDamp * 3.5 + oilStrength * 4.5);

      asphaltColorBytes[idx] = r;
      asphaltColorBytes[idx + 1] = g;
      asphaltColorBytes[idx + 2] = b;
      asphaltColorBytes[idx + 3] = 255;

      // Roughness: center dry crown ~0.88 (224), tire tracks ~0.50 (128), gutter & oil ~0.34 (86)
      const roughVal = clampByte(
        214 +
          (aggregate - 0.5) * 32 -
          tireWear * 68 -
          gutterDamp * 86 -
          oilStrength * 74,
      );
      asphaltRoughBytes[idx] = roughVal;
      asphaltRoughBytes[idx + 1] = roughVal;
      asphaltRoughBytes[idx + 2] = roughVal;
      asphaltRoughBytes[idx + 3] = 255;

      // Bump: high-frequency crushed gravel aggregate slightly tamped smoother in tire tracks
      const bumpVal = clampByte(
        128 +
          (aggregate - 0.5) * 115 * (1 - tireWear * 0.35) +
          (fineGrit - 0.5) * 70 +
          (macroGrime - 0.5) * 40,
      );
      asphaltBumpBytes[idx] = bumpVal;
      asphaltBumpBytes[idx + 1] = bumpVal;
      asphaltBumpBytes[idx + 2] = bumpVal;
      asphaltBumpBytes[idx + 3] = 255;
    }
  }

  const concreteSize = 256;
  const concreteColorBytes = new Uint8Array(concreteSize * concreteSize * 4);
  const concreteRoughBytes = new Uint8Array(concreteSize * concreteSize * 4);
  const concreteBumpBytes = new Uint8Array(concreteSize * concreteSize * 4);

  for (let y = 0; y < concreteSize; y++) {
    const v = y / concreteSize;
    for (let x = 0; x < concreteSize; x++) {
      const u = x / concreteSize;
      const idx = (y * concreteSize + x) * 4;

      const stainMacro = fbmPeriodic(u, v, 3, 4, 101);
      const pitting = fbmPeriodic(u, v, 24, 3, 137);
      const grain = hash2(x, y, 163);
      // Hairline fracture/water-streak modulation
      const streak = fbmPeriodic(u * 2, v * 0.5, 4, 3, 191);
      const crackMask = Math.abs(fbmPeriodic(u, v, 5, 3, 211) - 0.5) < 0.018 ? 1 : 0;

      let base = 66 + (stainMacro - 0.5) * 28 + (pitting - 0.5) * 18 + (grain - 0.5) * 12;
      if (streak > 0.62) base -= (streak - 0.62) * 32;
      if (crackMask) base -= 20;

      // Subtle cold urban concrete soot vs brown-rust mineral stain
      const rustShift = Math.max(0, stainMacro - 0.58) * 18;
      concreteColorBytes[idx] = clampByte(base * 0.94 + rustShift);
      concreteColorBytes[idx + 1] = clampByte(base * 0.98 + rustShift * 0.4);
      concreteColorBytes[idx + 2] = clampByte(base * 1.04 - rustShift * 0.3);
      concreteColorBytes[idx + 3] = 255;

      const rough = clampByte(
        218 + (pitting - 0.5) * 26 - (streak > 0.62 ? (streak - 0.62) * 90 : 0),
      );
      concreteRoughBytes[idx] = rough;
      concreteRoughBytes[idx + 1] = rough;
      concreteRoughBytes[idx + 2] = rough;
      concreteRoughBytes[idx + 3] = 255;

      const pitDrop = pitting < 0.32 ? (0.32 - pitting) * 140 : 0;
      const bump = clampByte(
        136 + (grain - 0.5) * 58 + (pitting - 0.5) * 75 - pitDrop - crackMask * 75,
      );
      concreteBumpBytes[idx] = bump;
      concreteBumpBytes[idx + 1] = bump;
      concreteBumpBytes[idx + 2] = bump;
      concreteBumpBytes[idx + 3] = 255;
    }
  }

  const ironSize = 128;
  const ironColorBytes = new Uint8Array(ironSize * ironSize * 4);
  const ironBumpBytes = new Uint8Array(ironSize * ironSize * 4);
  for (let y = 0; y < ironSize; y++) {
    const v = y / ironSize;
    for (let x = 0; x < ironSize; x++) {
      const u = x / ironSize;
      const idx = (y * ironSize + x) * 4;
      const rustNoise = fbmPeriodic(u, v, 6, 3, 251);
      const grain = hash2(x, y, 277);
      // Diagonal diamond-plate bump pattern
      const gx = ((u * 16) % 1) - 0.5;
      const gy = ((v * 16) % 1) - 0.5;
      const diamond = Math.abs(gx) + Math.abs(gy) < 0.28 ? 1 : 0;

      const rust = Math.max(0, rustNoise - 0.54) * 2.1;
      const base = 36 + (grain - 0.5) * 10 + diamond * 10;
      ironColorBytes[idx] = clampByte(base + rust * 28);
      ironColorBytes[idx + 1] = clampByte(base + rust * 10);
      ironColorBytes[idx + 2] = clampByte(base * 1.05 - rust * 6);
      ironColorBytes[idx + 3] = 255;

      const bump = clampByte(115 + diamond * 78 + (grain - 0.5) * 35);
      ironBumpBytes[idx] = bump;
      ironBumpBytes[idx + 1] = bump;
      ironBumpBytes[idx + 2] = bump;
      ironBumpBytes[idx + 3] = 255;
    }
  }

  const asphaltMap = makeDataTexture(asphaltSize, asphaltColorBytes, THREE.SRGBColorSpace);
  const asphaltRoughnessMap = makeDataTexture(asphaltSize, asphaltRoughBytes, THREE.NoColorSpace);
  const asphaltBumpMap = makeDataTexture(asphaltSize, asphaltBumpBytes, THREE.NoColorSpace);

  const concreteMap = makeDataTexture(concreteSize, concreteColorBytes, THREE.SRGBColorSpace);
  const concreteRoughnessMap = makeDataTexture(concreteSize, concreteRoughBytes, THREE.NoColorSpace);
  const concreteBumpMap = makeDataTexture(concreteSize, concreteBumpBytes, THREE.NoColorSpace);

  const ironMap = makeDataTexture(ironSize, ironColorBytes, THREE.SRGBColorSpace);
  const ironBumpMap = makeDataTexture(ironSize, ironBumpBytes, THREE.NoColorSpace);

  return {
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    concreteMap,
    concreteRoughnessMap,
    concreteBumpMap,
    ironMap,
    ironBumpMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughnessMap.dispose();
      asphaltBumpMap.dispose();
      concreteMap.dispose();
      concreteRoughnessMap.dispose();
      concreteBumpMap.dispose();
      ironMap.dispose();
      ironBumpMap.dispose();
    },
  };
}

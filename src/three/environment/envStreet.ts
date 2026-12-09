import * as THREE from 'three';
import {
  buildGeometryFromBuckets,
  buildGrittySmallDetails,
  buildMediumInfrastructureAndWear,
  Pt2,
  Pt3,
  pushBeveledBlock,
  pushQuad,
  pushQuadUv,
  pushTri,
  pushTriUv,
  roadSurfaceY,
  roadUv,
  streetHash2D,
  worldConcreteUv,
} from './envStreetDetails';
import { createEnvStreetTextures } from './envStreetTextures';
import { ENV_STREET_BOUNDS } from '../types';

export interface EnvStreetRig {
  group: THREE.Group;
  bigGroup: THREE.Group;
  mediumGroup: THREE.Group;
  smallGroup: THREE.Group;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

function rectsOverlap(
  aMinX: number,
  aMaxX: number,
  aMinZ: number,
  aMaxZ: number,
  bMinX: number,
  bMaxX: number,
  bMinZ: number,
  bMaxZ: number,
): boolean {
  return aMinX < bMaxX - 1e-4 && aMaxX > bMinX + 1e-4 && aMinZ < bMaxZ - 1e-4 && aMaxZ > bMinZ + 1e-4;
}

function pushFracturedSlabTriShard(
  bucket: number[],
  uvBucket: number[],
  p0: Pt2,
  p1: Pt2,
  p2: Pt2,
  minY: number,
  maxYs: [number, number, number],
  uvOff: Pt2,
): void {
  const b0: Pt3 = [p0[0], minY, p0[1]];
  const b1: Pt3 = [p1[0], minY, p1[1]];
  const b2: Pt3 = [p2[0], minY, p2[1]];

  const t0: Pt3 = [p0[0], maxYs[0], p0[1]];
  const t1: Pt3 = [p1[0], maxYs[1], p1[1]];
  const t2: Pt3 = [p2[0], maxYs[2], p2[1]];

  // Check 2D orientation in XZ so top triangle faces +Y regardless of corner ordering
  const crossY =
    (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);

  if (crossY < 0) {
    pushTri(bucket, t0, t1, t2);
    pushTri(bucket, b0, b2, b1);
    pushQuad(bucket, b0, t0, t1, b1);
    pushQuad(bucket, b1, t1, t2, b2);
    pushQuad(bucket, b2, t2, t0, b0);
  } else {
    pushTri(bucket, t0, t2, t1);
    pushTri(bucket, b0, b1, b2);
    pushQuad(bucket, b0, t0, t2, b2);
    pushQuad(bucket, b2, t2, t1, b1);
    pushQuad(bucket, b1, t1, t0, b0);
  }

  const u0 = worldConcreteUv(p0[0], p0[1], 0.45, uvOff[0], uvOff[1]);
  const u1 = worldConcreteUv(p1[0], p1[1], 0.45, uvOff[0], uvOff[1]);
  const u2 = worldConcreteUv(p2[0], p2[1], 0.45, uvOff[0], uvOff[1]);

  if (crossY < 0) {
    pushTriUv(uvBucket, u0, u1, u2);
    pushTriUv(uvBucket, u0, u2, u1);
  } else {
    pushTriUv(uvBucket, u0, u2, u1);
    pushTriUv(uvBucket, u0, u1, u2);
  }
  const h = 0.02;
  pushQuadUv(uvBucket, [0, 0], [0, h], [0.5, h], [0.5, 0]);
  pushQuadUv(uvBucket, [0, 0], [0, h], [0.5, h], [0.5, 0]);
  pushQuadUv(uvBucket, [0, 0], [0, h], [0.5, h], [0.5, 0]);
}

/**
 * Step 1 (Divide & Conquer): Gritty Night Street & Sidewalks Module
 * Combines denser faceted geometry with procedural grime/roughness/bump maps
 * organized strictly into Big -> Medium -> Small geometric layers.
 * World Y=0 is the sidewalk walking surface so Evan's boots sit flush on y=0.
 */
export function createEnvStreet(): EnvStreetRig {
  const group = new THREE.Group();
  group.name = 'Env_StreetRoot';

  const bigGroup = new THREE.Group();
  bigGroup.name = 'Env_Street_Big';

  const mediumGroup = new THREE.Group();
  mediumGroup.name = 'Env_Street_Medium';

  const smallGroup = new THREE.Group();
  smallGroup.name = 'Env_Street_Small';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = createEnvStreetTextures();

  const registerMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const registerGeo = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  // Gritty PBR flat-shaded urban materials backed by deterministic DataTextures
  const matAsphaltMain = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.asphaltMap,
      roughness: 1.0,
      roughnessMap: textures.asphaltRoughnessMap,
      bumpMap: textures.asphaltBumpMap,
      bumpScale: 0.018,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const matAsphaltGutter = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#aeb8c4',
      map: textures.asphaltMap,
      roughness: 0.56,
      metalness: 0.08,
      bumpMap: textures.asphaltBumpMap,
      bumpScale: 0.014,
      flatShading: true,
    }),
  );
  const matConcreteLight = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#d8e0e8',
      map: textures.concreteMap,
      roughness: 1.0,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteBumpMap,
      bumpScale: 0.014,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const matConcreteDark = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#aab4bf',
      map: textures.concreteMap,
      roughness: 1.0,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteBumpMap,
      bumpScale: 0.016,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const matConcreteCracked = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#c2ccd6',
      map: textures.concreteMap,
      roughness: 1.0,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteBumpMap,
      bumpScale: 0.018,
      metalness: 0.05,
      flatShading: true,
    }),
  );
  const matCurb = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#eef2f6',
      map: textures.concreteMap,
      roughness: 0.9,
      roughnessMap: textures.concreteRoughnessMap,
      bumpMap: textures.concreteBumpMap,
      bumpScale: 0.015,
      metalness: 0.05,
      flatShading: true,
    }),
  );
  const matPitLiner = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#181e24',
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const matIron = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#cfd6de',
      map: textures.ironMap,
      bumpMap: textures.ironBumpMap,
      bumpScale: 0.012,
      roughness: 0.48,
      metalness: 0.68,
      flatShading: true,
    }),
  );
  const matIronCollar = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#20262e',
      roughness: 0.85,
      metalness: 0.1,
      bumpMap: textures.asphaltBumpMap,
      bumpScale: 0.012,
      flatShading: true,
    }),
  );
  const matPatch = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#6e7680',
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBumpMap,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const matTar = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#07090d',
      roughness: 0.22,
      metalness: 0.14,
      flatShading: true,
    }),
  );
  const matPotholeRim = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#20262e',
      bumpMap: textures.asphaltBumpMap,
      bumpScale: 0.024,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const matLaneStripe = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#646c78',
      roughness: 0.82,
      metalness: 0.03,
      flatShading: true,
    }),
  );
  const matPuddle = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#091017',
      roughness: 0.11,
      metalness: 0.3,
      flatShading: true,
    }),
  );
  const matLeaf = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#4f3a21',
      roughness: 0.68,
      metalness: 0.04,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  const matCanSilver = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#6f7782',
      roughness: 0.36,
      metalness: 0.78,
      flatShading: true,
    }),
  );
  const matCanRed = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#5c262b',
      roughness: 0.42,
      metalness: 0.62,
      flatShading: true,
    }),
  );
  const matCigarette = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#9b8d7a',
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const matDebrisChip = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#46505c',
      roughness: 0.9,
      metalness: 0.03,
      flatShading: true,
    }),
  );

  const halfL = ENV_STREET_BOUNDS.lengthZ / 2; // 24m
  const roadHW = ENV_STREET_BOUNDS.roadHalfWidth; // 3.4m
  const swW = ENV_STREET_BOUNDS.sidewalkWidth; // 3.4m
  const outerX = roadHW + swW; // 6.8m
  const cutout = ENV_STREET_BOUNDS.subwayCutout;

  // =========================================================================
  // 1. BIG: Contoured Roadbed (with Wheel Ruts & Pothole Craters), Substrates & Cutout
  // =========================================================================
  {
    const roadBucket: number[] = [];
    const roadUvs: number[] = [];
    const colsX = 24;
    const rowsZ = 56;
    for (let ix = 0; ix < colsX; ix++) {
      const x0 = -roadHW + (ix / colsX) * (roadHW * 2);
      const x1 = -roadHW + ((ix + 1) / colsX) * (roadHW * 2);
      for (let iz = 0; iz < rowsZ; iz++) {
        const z0 = -halfL + (iz / rowsZ) * (halfL * 2);
        const z1 = -halfL + ((iz + 1) / rowsZ) * (halfL * 2);
        const p00: Pt3 = [x0, roadSurfaceY(x0, z0), z0];
        const p01: Pt3 = [x0, roadSurfaceY(x0, z1), z1];
        const p11: Pt3 = [x1, roadSurfaceY(x1, z1), z1];
        const p10: Pt3 = [x1, roadSurfaceY(x1, z0), z0];
        pushQuad(roadBucket, p00, p01, p11, p10);
        pushQuadUv(roadUvs, roadUv(x0, z0), roadUv(x0, z1), roadUv(x1, z1), roadUv(x1, z0));
      }
    }
    const roadMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(roadBucket, roadUvs)),
      matAsphaltMain,
    );
    roadMesh.name = 'Env_Roadbed';
    roadMesh.receiveShadow = true;
    bigGroup.add(roadMesh);

    // Sub-base under sidewalk slabs (top at y=-0.028, bottom at y=-0.16)
    const subBucket: number[] = [];
    pushBeveledBlock(subBucket, roadHW, outerX, -0.16, -0.028, -halfL, halfL);
    pushBeveledBlock(subBucket, -outerX, cutout.minX, -0.16, -0.028, -halfL, halfL);
    pushBeveledBlock(subBucket, cutout.maxX, -roadHW, -0.16, -0.028, -halfL, halfL);
    pushBeveledBlock(subBucket, cutout.minX, cutout.maxX, -0.16, -0.028, -halfL, cutout.minZ);
    pushBeveledBlock(subBucket, cutout.minX, cutout.maxX, -0.16, -0.028, cutout.maxZ, halfL);

    const subMesh = new THREE.Mesh(registerGeo(buildGeometryFromBuckets(subBucket)), matPitLiner);
    subMesh.name = 'Env_SidewalkSubstrate';
    subMesh.receiveShadow = true;
    bigGroup.add(subMesh);

    // Concrete collar walls lining the reserved subway stairwell cutout
    const linerBucket: number[] = [];
    const pitDepthY = -0.38;
    const wallT = 0.09;
    pushBeveledBlock(
      linerBucket,
      cutout.minX - wallT,
      cutout.minX,
      pitDepthY,
      0.003,
      cutout.minZ - wallT,
      cutout.maxZ + wallT,
      0.006,
      0.006,
    );
    pushBeveledBlock(
      linerBucket,
      cutout.maxX,
      cutout.maxX + wallT,
      pitDepthY,
      0.003,
      cutout.minZ - wallT,
      cutout.maxZ + wallT,
      0.006,
      0.006,
    );
    pushBeveledBlock(
      linerBucket,
      cutout.minX,
      cutout.maxX,
      pitDepthY,
      0.003,
      cutout.minZ - wallT,
      cutout.minZ,
      0.006,
      0.006,
    );
    pushBeveledBlock(
      linerBucket,
      cutout.minX,
      cutout.maxX,
      pitDepthY,
      0.003,
      cutout.maxZ,
      cutout.maxZ + wallT,
      0.006,
      0.006,
    );
    const linerMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(linerBucket)),
      matPitLiner,
    );
    linerMesh.name = 'Env_SubwayCutoutLiner';
    linerMesh.receiveShadow = true;
    bigGroup.add(linerMesh);
  }

  // =========================================================================
  // 2. MEDIUM: Weathered Curbs, Curb Inlets, Cracked Slabs, Patches, Ironwork
  // =========================================================================
  {
    const curbBucket: number[] = [];
    const curbUvs: number[] = [];
    const inletConcreteBucket: number[] = [];
    const inletConcreteUvs: number[] = [];
    const inletIronBucket: number[] = [];
    const inletIronUvs: number[] = [];

    const curbInlets = [
      { side: -1 as const, z: 1.6 },
      { side: -1 as const, z: 11.4 },
      { side: 1 as const, z: -4.2 },
    ];

    const curbSegments = 28;
    const segLen = (halfL * 2) / curbSegments;
    const curbW = 0.18;

    for (const sideSign of [-1, 1] as const) {
      const minX = sideSign === -1 ? -roadHW - curbW : roadHW;
      const maxX = sideSign === -1 ? -roadHW : roadHW + curbW;
      for (let i = 0; i < curbSegments; i++) {
        const z0 = -halfL + i * segLen + 0.014;
        const z1 = -halfL + (i + 1) * segLen - 0.014;
        const midZ = (z0 + z1) * 0.5;
        const hasInlet = curbInlets.some(
          (ci) => ci.side === sideSign && Math.abs(ci.z - midZ) < segLen * 0.52,
        );
        if (hasInlet) {
          // Skip full-height curb block where recessed curb throat inlet sits
          continue;
        }
        const jitter = (streetHash2D(i, sideSign + 4) - 0.5) * 0.008;
        const tilt = (streetHash2D(i + 17, sideSign + 9) - 0.5) * 0.006;
        // Occasional chipped corner notch (depressed corner)
        const chipA = streetHash2D(i, sideSign + 41) < 0.28 ? -0.018 : 0;
        const chipB = streetHash2D(i + 7, sideSign + 53) < 0.25 ? -0.015 : 0;
        pushBeveledBlock(
          curbBucket,
          minX,
          maxX,
          -0.145,
          0.004 + jitter,
          z0,
          z1,
          0.024,
          0.014,
          [tilt + chipA, -tilt, tilt * 0.5 + chipB, -tilt * 0.5],
          curbUvs,
          0.45,
          [streetHash2D(i, 91), streetHash2D(i, 93)],
        );
      }
    }

    // Build the 3 recessed curb-face throat inlets in the curb gaps
    for (const ci of curbInlets) {
      const isLeft = ci.side === -1;
      const curbOuterX = isLeft ? -roadHW : roadHW;
      const curbBackX = isLeft ? -roadHW - curbW - 0.24 : roadHW + curbW + 0.24;
      const minX = Math.min(curbOuterX, curbBackX);
      const maxX = Math.max(curbOuterX, curbBackX);
      const z0 = ci.z - 0.44;
      const z1 = ci.z + 0.44;

      // Top concrete lintel hood bridging above throat opening (-0.045 .. +0.004)
      pushBeveledBlock(
        inletConcreteBucket,
        minX,
        maxX,
        -0.048,
        0.004,
        z0,
        z1,
        0.014,
        0.01,
        undefined,
        inletConcreteUvs,
        0.5,
      );
      // Cheek walls flanking throat
      pushBeveledBlock(
        inletConcreteBucket,
        minX,
        maxX,
        -0.15,
        -0.048,
        z0,
        z0 + 0.1,
        0.004,
        0.004,
        undefined,
        inletConcreteUvs,
      );
      pushBeveledBlock(
        inletConcreteBucket,
        minX,
        maxX,
        -0.15,
        -0.048,
        z1 - 0.1,
        z1,
        0.004,
        0.004,
        undefined,
        inletConcreteUvs,
      );
      // Back wall of catch basin
      const backWallX0 = isLeft ? curbBackX : curbBackX - 0.08;
      const backWallX1 = isLeft ? curbBackX + 0.08 : curbBackX;
      pushBeveledBlock(
        inletConcreteBucket,
        backWallX0,
        backWallX1,
        -0.22,
        -0.048,
        z0 + 0.1,
        z1 - 0.1,
        0,
        0,
        undefined,
        inletConcreteUvs,
      );
      // Horizontal iron throat lip + 3 vertical security bars inside throat
      const barX = isLeft ? -roadHW - 0.04 : roadHW + 0.04;
      pushBeveledBlock(
        inletIronBucket,
        barX - 0.02,
        barX + 0.02,
        -0.145,
        -0.132,
        z0 + 0.1,
        z1 - 0.1,
        0.002,
        0.002,
        undefined,
        inletIronUvs,
        2.0,
      );
      for (let b = -1; b <= 1; b++) {
        const bz = ci.z + b * 0.18;
        pushBeveledBlock(
          inletIronBucket,
          barX - 0.014,
          barX + 0.014,
          -0.135,
          -0.048,
          bz - 0.014,
          bz + 0.014,
          0.002,
          0.002,
          undefined,
          inletIronUvs,
          2.0,
        );
      }
    }

    const curbMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(curbBucket, curbUvs)),
      matCurb,
    );
    curbMesh.name = 'Env_BeveledCurbs';
    curbMesh.castShadow = true;
    curbMesh.receiveShadow = true;

    const inletConcreteMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(inletConcreteBucket, inletConcreteUvs)),
      matCurb,
    );
    inletConcreteMesh.name = 'Env_CurbInletHoods';
    inletConcreteMesh.castShadow = true;
    inletConcreteMesh.receiveShadow = true;

    const inletIronMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(inletIronBucket, inletIronUvs)),
      matIron,
    );
    inletIronMesh.name = 'Env_CurbInlets';
    inletIronMesh.receiveShadow = true;
    mediumGroup.add(curbMesh, inletConcreteMesh, inletIronMesh);

    // Individual concrete sidewalk slabs + fractured diagonal cracked shards
    const slabLightBucket: number[] = [];
    const slabLightUvs: number[] = [];
    const slabDarkBucket: number[] = [];
    const slabDarkUvs: number[] = [];
    const slabCrackedBucket: number[] = [];
    const slabCrackedUvs: number[] = [];

    const slabRowsZ = 24;
    const slabStepZ = (halfL * 2) / slabRowsZ;
    const gap = 0.018;

    const rightXCols: Array<[number, number]> = [
      [-outerX, cutout.minX],
      [cutout.minX, cutout.maxX],
      [cutout.maxX, -roadHW - curbW],
    ];
    const leftXCols: Array<[number, number]> = [
      [roadHW + curbW, roadHW + swW * 0.52],
      [roadHW + swW * 0.52, outerX],
    ];

    const emitSidewalkCols = (cols: Array<[number, number]>, sideTag: number) => {
      cols.forEach(([cx0, cx1], colIdx) => {
        for (let iz = 0; iz < slabRowsZ; iz++) {
          const sz0 = -halfL + iz * slabStepZ;
          const sz1 = -halfL + (iz + 1) * slabStepZ;
          if (rectsOverlap(cx0, cx1, sz0, sz1, cutout.minX, cutout.maxX, cutout.minZ, cutout.maxZ)) {
            continue;
          }

          // Keep Evan's scale-check pad (-4.65, 2.1) flat & reliable at y=0
          const isEvanStandPad =
            sideTag === 1 && cx0 <= -4.65 && cx1 >= -4.65 && sz0 <= 2.6 && sz1 >= 1.4;

          const xMin = cx0 + gap * 0.5;
          const xMax = cx1 - gap * 0.5;
          const zMin = sz0 + gap * 0.5;
          const zMax = sz1 - gap * 0.5;
          const uvOff: Pt2 = [
            streetHash2D(iz + colIdx * 13, sideTag),
            streetHash2D(colIdx + iz * 7, sideTag + 9),
          ];

          const crackRoll = streetHash2D(iz * 5 + colIdx, sideTag * 19);
          if (!isEvanStandPad && crackRoll < 0.34) {
            // Split slab along diagonal into two independent tilted shards + crack gap
            const tiltA = (streetHash2D(iz, colIdx + 31) - 0.5) * 0.012;
            const tiltB = (streetHash2D(iz + 3, colIdx + 47) - 0.5) * 0.014;
            const heave = (streetHash2D(iz + 9, sideTag + 3) - 0.45) * 0.008;
            const diagFlip = streetHash2D(iz + 2, colIdx + 11) > 0.5;

            if (diagFlip) {
              pushFracturedSlabTriShard(
                slabCrackedBucket,
                slabCrackedUvs,
                [xMin, zMin],
                [xMin, zMax - 0.01],
                [xMax - 0.01, zMax],
                -0.026,
                [heave + tiltA, heave - tiltA * 0.5, heave + tiltA * 0.4],
                uvOff,
              );
              pushFracturedSlabTriShard(
                slabCrackedBucket,
                slabCrackedUvs,
                [xMin + 0.01, zMin],
                [xMax, zMax - 0.01],
                [xMax, zMin],
                -0.026,
                [heave + tiltB * 0.4, heave - tiltB, heave + tiltB * 0.7],
                uvOff,
              );
            } else {
              pushFracturedSlabTriShard(
                slabCrackedBucket,
                slabCrackedUvs,
                [xMin, zMin + 0.01],
                [xMin, zMax],
                [xMax - 0.01, zMin],
                -0.026,
                [heave + tiltA, heave - tiltA * 0.6, heave + tiltA * 0.3],
                uvOff,
              );
              pushFracturedSlabTriShard(
                slabCrackedBucket,
                slabCrackedUvs,
                [xMax, zMin + 0.01],
                [xMin + 0.01, zMax],
                [xMax, zMax],
                -0.026,
                [heave - tiltB * 0.5, heave + tiltB * 0.8, heave - tiltB],
                uvOff,
              );
            }
            continue;
          }

          const h = streetHash2D(iz * 3 + colIdx, sideTag);
          const settle = isEvanStandPad ? 0 : (h - 0.5) * 0.006;
          const cornerTilt = isEvanStandPad
            ? 0
            : (streetHash2D(colIdx + 11, iz + sideTag * 5) - 0.5) * 0.005;
          const lightBucket = (iz + colIdx) % 2 === 0;
          pushBeveledBlock(
            lightBucket ? slabLightBucket : slabDarkBucket,
            xMin,
            xMax,
            -0.026,
            0.0 + settle,
            zMin,
            zMax,
            0.009,
            0.009,
            [cornerTilt, -cornerTilt, cornerTilt * 0.6, -cornerTilt * 0.6],
            lightBucket ? slabLightUvs : slabDarkUvs,
            0.45,
            uvOff,
          );
        }
      });
    };

    emitSidewalkCols(rightXCols, 1);
    emitSidewalkCols(leftXCols, 2);

    const slabLightMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(slabLightBucket, slabLightUvs)),
      matConcreteLight,
    );
    slabLightMesh.name = 'Env_SidewalkSlabsLight';
    slabLightMesh.receiveShadow = true;

    const slabDarkMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(slabDarkBucket, slabDarkUvs)),
      matConcreteDark,
    );
    slabDarkMesh.name = 'Env_SidewalkSlabsDark';
    slabDarkMesh.receiveShadow = true;

    const slabCrackedMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(slabCrackedBucket, slabCrackedUvs)),
      matConcreteCracked,
    );
    slabCrackedMesh.name = 'Env_CrackedSlabs';
    slabCrackedMesh.receiveShadow = true;
    mediumGroup.add(slabLightMesh, slabDarkMesh, slabCrackedMesh);

    // Conformed segmented road gutters
    const gutterBucket: number[] = [];
    const gutterUvs: number[] = [];
    const gutterRowsZ = 56;
    for (const sideSign of [-1, 1] as const) {
      const gx0 = sideSign === -1 ? -roadHW : roadHW - 0.3;
      const gx1 = sideSign === -1 ? -roadHW + 0.3 : roadHW;
      for (let iz = 0; iz < gutterRowsZ; iz++) {
        const gz0 = -halfL + (iz / gutterRowsZ) * (halfL * 2);
        const gz1 = -halfL + ((iz + 1) / gutterRowsZ) * (halfL * 2);
        const y00 = roadSurfaceY(gx0, gz0) + 0.0018;
        const y01 = roadSurfaceY(gx0, gz1) + 0.0018;
        const y11 = roadSurfaceY(gx1, gz1) + 0.0018;
        const y10 = roadSurfaceY(gx1, gz0) + 0.0018;
        pushQuad(
          gutterBucket,
          [gx0, y00, gz0],
          [gx0, y01, gz1],
          [gx1, y11, gz1],
          [gx1, y10, gz0],
        );
        pushQuadUv(
          gutterUvs,
          roadUv(gx0, gz0),
          roadUv(gx0, gz1),
          roadUv(gx1, gz1),
          roadUv(gx1, gz0),
        );
      }
    }
    const gutterMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(gutterBucket, gutterUvs)),
      matAsphaltGutter,
    );
    gutterMesh.name = 'Env_RoadGutters';
    gutterMesh.receiveShadow = true;
    mediumGroup.add(gutterMesh);

    // Gutter Storm Drain Grates placed cleanly in front of the 3 curb inlets
    const grateBucket: number[] = [];
    const grateUvs: number[] = [];
    for (const ci of curbInlets) {
      const gx = ci.side === -1 ? -roadHW + 0.24 : roadHW - 0.24;
      const gx0 = gx - 0.18;
      const gx1 = gx + 0.18;
      const gz0 = ci.z - 0.38;
      const gz1 = ci.z + 0.38;
      const gy = -0.133;
      pushBeveledBlock(grateBucket, gx0, gx1, gy - 0.02, gy, gz0, gz0 + 0.045, 0.004, 0.004, undefined, grateUvs, 2.0);
      pushBeveledBlock(grateBucket, gx0, gx1, gy - 0.02, gy, gz1 - 0.045, gz1, 0.004, 0.004, undefined, grateUvs, 2.0);
      pushBeveledBlock(grateBucket, gx0, gx0 + 0.045, gy - 0.02, gy, gz0 + 0.045, gz1 - 0.045, 0, 0, undefined, grateUvs, 2.0);
      pushBeveledBlock(grateBucket, gx1 - 0.045, gx1, gy - 0.02, gy, gz0 + 0.045, gz1 - 0.045, 0, 0, undefined, grateUvs, 2.0);
      for (let b = 0; b < 8; b++) {
        const bz = gz0 + 0.08 + b * 0.085;
        pushBeveledBlock(
          grateBucket,
          gx0 + 0.045,
          gx1 - 0.045,
          gy - 0.015,
          gy + 0.0015,
          bz - 0.015,
          bz + 0.015,
          0.002,
          0.002,
          undefined,
          grateUvs,
          2.0,
        );
      }
    }
    const grateMesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(grateBucket, grateUvs)),
      matIron,
    );
    grateMesh.name = 'Env_StormDrains';
    grateMesh.receiveShadow = true;
    mediumGroup.add(grateMesh);

    // Manholes, utility diamond plates, cold-patch asphalt repairs, tar crack-seal seams & pothole rims
    buildMediumInfrastructureAndWear(mediumGroup, registerGeo, {
      matIron,
      matIronCollar,
      matPatch,
      matTar,
      matPotholeRim,
      matLaneStripe,
      matPuddle,
      matLeaf,
      matCanSilver,
      matCanRed,
      matCigarette,
      matDebrisChip,
    });
  }

  // =========================================================================
  // 3. SMALL: Peeling Markings, Pothole & Gutter Puddles, Leaves, Cans, Butts & Chips
  // =========================================================================
  buildGrittySmallDetails(smallGroup, registerGeo, {
    matIron,
    matIronCollar,
    matPatch,
    matTar,
    matPotholeRim,
    matLaneStripe,
    matPuddle,
    matLeaf,
    matCanSilver,
    matCanRed,
    matCigarette,
    matDebrisChip,
  });

  group.add(bigGroup, mediumGroup, smallGroup);

  return {
    group,
    bigGroup,
    mediumGroup,
    smallGroup,
    setWireframe: (enabled: boolean) => {
      for (const mat of materials) {
        if ('wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      textures.dispose();
    },
  };
}

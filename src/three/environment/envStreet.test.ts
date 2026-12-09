import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEnvStreet } from './envStreet';
import { ENV_STREET_BOUNDS } from '../types';

test('Step 1 Street: constructs dense Big, Medium, Small gritty layers with clear subway cutout', () => {
  const street = createEnvStreet();
  try {
    assert.ok(street.bigGroup.children.length >= 3, 'Expected Big layer meshes');
    assert.ok(
      street.mediumGroup.children.length >= 11,
      `Expected >= 11 Medium infrastructure/wear meshes, got ${street.mediumGroup.children.length}`,
    );
    assert.ok(
      street.smallGroup.children.length >= 6,
      `Expected >= 6 Small detail/litter meshes, got ${street.smallGroup.children.length}`,
    );

    // Verify expected gritty detail meshes exist
    const expectedNamedMeshes = [
      'Env_Roadbed',
      'Env_SidewalkSubstrate',
      'Env_SubwayCutoutLiner',
      'Env_BeveledCurbs',
      'Env_CurbInlets',
      'Env_StormDrains',
      'Env_Manholes',
      'Env_UtilityPlates',
      'Env_AsphaltPatches',
      'Env_TarSeams',
      'Env_PotholeRims',
      'Env_CrackedSlabs',
      'Env_LaneMarkings',
      'Env_RainPuddles',
      'Env_WetLeaves',
      'Env_CrushedCansSilver',
      'Env_CigaretteButts',
      'Env_CurbChips',
    ];
    for (const name of expectedNamedMeshes) {
      assert.ok(street.group.getObjectByName(name), `Missing expected gritty street mesh: ${name}`);
    }

    // Verify every mesh has finite vertices
    let meshCount = 0;
    street.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount++;
        const mesh = obj as THREE.Mesh;
        const pos = mesh.geometry.getAttribute('position');
        assert.ok(pos && pos.count >= 3, `${obj.name} must have valid geometry`);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) &&
              Number.isFinite(pos.getY(i)) &&
              Number.isFinite(pos.getZ(i)),
            `${obj.name} has non-finite vertex`,
          );
        }
      }
    });
    assert.ok(meshCount >= 20, `Expected >= 20 street meshes, got ${meshCount}`);

    // Verify textured meshes carry finite UV attributes
    for (const uvMeshName of [
      'Env_Roadbed',
      'Env_SidewalkSlabsLight',
      'Env_CrackedSlabs',
      'Env_Manholes',
      'Env_AsphaltPatches',
    ]) {
      const m = street.group.getObjectByName(uvMeshName) as THREE.Mesh;
      const uv = m?.geometry.getAttribute('uv');
      assert.ok(uv && uv.count === m.geometry.getAttribute('position').count, `${uvMeshName} missing UVs`);
      for (let i = 0; i < uv.count; i++) {
        assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)), `${uvMeshName} non-finite UV`);
      }
    }

    // Verify sidewalk slabs and cracked shards rest near y=0 and stay clear of subway cutout
    const { minX, maxX, minZ, maxZ } = ENV_STREET_BOUNDS.subwayCutout;
    for (const slabName of [
      'Env_SidewalkSlabsLight',
      'Env_SidewalkSlabsDark',
      'Env_CrackedSlabs',
    ] as const) {
      const mesh = street.mediumGroup.getObjectByName(slabName) as THREE.Mesh;
      assert.ok(mesh, `Missing ${slabName}`);
      const pos = mesh.geometry.getAttribute('position');
      let maxY = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (y > maxY) maxY = y;
        const insideCutout = x > minX + 0.02 && x < maxX - 0.02 && z > minZ + 0.02 && z < maxZ - 0.02;
        assert.equal(insideCutout, false, `${slabName} leaked vertex into subway cutout (${x}, ${z})`);
      }
      assert.ok(maxY >= -0.015 && maxY <= 0.025, `${slabName} maxY=${maxY} should sit near y=0`);
    }

    // Verify roadbed sits below curb level and contains pothole/rut depth variation
    const roadMesh = street.bigGroup.getObjectByName('Env_Roadbed') as THREE.Mesh;
    assert.ok(roadMesh, 'Missing Env_Roadbed');
    const roadBox = new THREE.Box3().setFromObject(roadMesh);
    assert.ok(roadBox.max.y < -0.08, `Roadbed maxY (${roadBox.max.y}) must sit below sidewalk curb`);
    assert.ok(
      roadBox.max.y - roadBox.min.y > 0.04,
      `Expected contoured crown + pothole relief > 4cm, got ${roadBox.max.y - roadBox.min.y}`,
    );
  } finally {
    street.dispose();
  }
});

test('Step 1 Street: GLTFExporter exports gritty street and procedural textures cleanly', async () => {
  if (typeof globalThis.FileReader === 'undefined') {
    (globalThis as Record<string, unknown>).FileReader = class {
      result: ArrayBuffer | string | null = null;
      onloadend: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf;
            this.onloadend?.();
          })
          .catch((err) => this.onerror?.(err));
      }
      readAsDataURL(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64');
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
            this.onloadend?.();
          })
          .catch((err) => this.onerror?.(err));
      }
    };
  }

  if (typeof globalThis.ImageData === 'undefined') {
    (globalThis as Record<string, unknown>).ImageData = class {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    };
  }

  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevHtmlCanvas = (globalThis as Record<string, unknown>).HTMLCanvasElement;
  if (typeof prevDoc === 'undefined') {
    class MockHTMLCanvasElement {
      width = 4;
      height = 4;
      getContext() {
        return {
          fillStyle: '#000000',
          translate: () => {},
          scale: () => {},
          fillRect: () => {},
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
            width: Math.max(1, w),
            height: Math.max(1, h),
          }),
          putImageData: () => {},
          drawImage: () => {},
        };
      }
      toBlob(cb: (b: Blob) => void, mime = 'image/png') {
        cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: mime }));
      }
      toDataURL(mime = 'image/png') {
        return `data:${mime};base64,iVBORw0KGgo=`;
      }
    }
    (globalThis as Record<string, unknown>).HTMLCanvasElement = MockHTMLCanvasElement;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => new MockHTMLCanvasElement(),
    };
  }

  const street = createEnvStreet();
  try {
    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        street.group,
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });
    const meshes = gltf.meshes as Array<unknown> | undefined;
    assert.ok(meshes && meshes.length >= 20, 'Exported street glTF must contain all gritty meshes');
  } finally {
    street.dispose();
    if (typeof prevDoc === 'undefined') {
      delete (globalThis as Record<string, unknown>).document;
      if (typeof prevHtmlCanvas === 'undefined') {
        delete (globalThis as Record<string, unknown>).HTMLCanvasElement;
      }
    }
  }
});

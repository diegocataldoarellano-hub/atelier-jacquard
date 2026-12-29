import * as THREE from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { YARN_TYPE_PROFILES } from '../data/sweaters';
import { state } from '../state/store';
import { shadeColor } from './color';
import { renderMacroStitchCanvas } from './knitTextureStudio';

let macroRenderer: THREE.WebGLRenderer | null = null;
let macroComposer: EffectComposer | null = null;
let macroScene: THREE.Scene | null = null;
let macroCamera: THREE.PerspectiveCamera | null = null;
let macroBokeh: BokehPass | null = null;
let stitchMeshes: THREE.InstancedMesh[] = [];
let weftMesh: THREE.InstancedMesh | null = null;
let flyawayMesh: THREE.InstancedMesh | null = null;
let backingMesh: THREE.Mesh | null = null;
let yarnWoolMat: THREE.MeshPhysicalMaterial | null = null;
let flyawayWoolMat: THREE.MeshPhysicalMaterial | null = null;
let weftWoolMat: THREE.MeshStandardMaterial | null = null;
let fiberNormalTex: THREE.CanvasTexture | null = null;
let fiberDispTex: THREE.CanvasTexture | null = null;
let fiberGrainTex: THREE.CanvasTexture | null = null;
let nanoBgAlbedoTex: THREE.Texture | null = null;
let nanoBgNormalTex: THREE.Texture | null = null;
let nanoBgStarted = false;
let lastTemplateKey = '';
let webglMacroFailed = false;

function ensureMacroNanoBg(canvas: HTMLCanvasElement) {
  if (nanoBgStarted) return;
  nanoBgStarted = true;
  const loader = new THREE.TextureLoader();
  let left = 2;
  const done = () => {
    left--;
    if (left <= 0 && backingMesh && macroComposer) {
      const m = backingMesh.material as THREE.MeshStandardMaterial;
      if (nanoBgAlbedoTex) m.map = nanoBgAlbedoTex;
      if (nanoBgNormalTex) m.normalMap = nanoBgNormalTex;
      m.needsUpdate = true;
      macroComposer.render();
      void canvas;
    }
  };
  loader.load(
    './textures/wool_knit_8x12.webp',
    (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.4, 2.1);
      t.needsUpdate = true;
      nanoBgAlbedoTex = t;
      done();
    },
    undefined,
    done
  );
  loader.load(
    './textures/wool_knit_8x12_normal.webp',
    (t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.4, 2.1);
      t.needsUpdate = true;
      nanoBgNormalTex = t;
      done();
    },
    undefined,
    done
  );
}

function getPatternColorAt(
  grid: number[][],
  palette: string[],
  fallbackHex: string,
  r: number,
  c: number,
  transparentZero: boolean
): string {
  const rows = grid.length || 1;
  const cols = grid[0]?.length || 1;
  const rr = ((r % rows) + rows) % rows;
  const cc = ((c % cols) + cols) % cols;
  const idx = grid[rr]?.[cc] ?? 0;
  if (transparentZero && idx === 0) return fallbackHex;
  return palette[idx] || palette[0] || fallbackHex;
}

// Micro-relieve y mapa de normales fibroso para simular el hilado mate en macro zoom
function getFiberTextures(): { normalMap: THREE.CanvasTexture; dispMap: THREE.CanvasTexture; grainMap: THREE.CanvasTexture } {
  if (fiberNormalTex && fiberDispTex && fiberGrainTex) {
    return { normalMap: fiberNormalTex, dispMap: fiberDispTex, grainMap: fiberGrainTex };
  }
  const w = 128;
  const h = 128;
  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bCtx = bump.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const grain = document.createElement('canvas');
  grain.width = w;
  grain.height = h;
  const gCtx = grain.getContext('2d')!;
  gCtx.fillStyle = '#E8E4DC';
  gCtx.fillRect(0, 0, w, h);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 8 + rand() * 20;
    const ang = 0.42 + (rand() - 0.5) * 0.25;
    const lum = Math.round(90 + rand() * 145);
    bCtx.strokeStyle = `rgb(${lum},${lum},${lum})`;
    bCtx.lineWidth = 0.8 + rand() * 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();

    const gLum = Math.round(205 + rand() * 50);
    gCtx.strokeStyle = `rgba(${gLum},${gLum - 2},${gLum - 5},0.55)`;
    gCtx.lineWidth = 0.7 + rand() * 1.1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    gCtx.stroke();
  }

  const src = bCtx.getImageData(0, 0, w, h).data;
  const norm = document.createElement('canvas');
  norm.width = w;
  norm.height = h;
  const nCtx = norm.getContext('2d')!;
  const outImg = nCtx.createImageData(w, h);
  const dst = outImg.data;
  const str = 2.4;

  for (let y = 0; y < h; y++) {
    const ym1 = (y - 1 + h) % h;
    const yp1 = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm1 = (x - 1 + w) % w;
      const xp1 = (x + 1) % w;
      const dx = src[(y * w + xp1) * 4] / 255 - src[(y * w + xm1) * 4] / 255;
      const dy = src[(yp1 * w + x) * 4] / 255 - src[(ym1 * w + x) * 4] / 255;
      let nx = -dx * str;
      let ny = -dy * str;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const p = (y * w + x) * 4;
      dst[p] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[p + 3] = 255;
    }
  }
  nCtx.putImageData(outImg, 0, 0);

  fiberDispTex = new THREE.CanvasTexture(bump);
  fiberDispTex.wrapS = THREE.RepeatWrapping;
  fiberDispTex.wrapT = THREE.RepeatWrapping;
  fiberDispTex.repeat.set(3, 5);

  fiberNormalTex = new THREE.CanvasTexture(norm);
  fiberNormalTex.wrapS = THREE.RepeatWrapping;
  fiberNormalTex.wrapT = THREE.RepeatWrapping;
  fiberNormalTex.repeat.set(3, 5);

  fiberGrainTex = new THREE.CanvasTexture(grain);
  fiberGrainTex.colorSpace = THREE.SRGBColorSpace;
  fiberGrainTex.wrapS = THREE.RepeatWrapping;
  fiberGrainTex.wrapT = THREE.RepeatWrapping;
  fiberGrainTex.repeat.set(2, 4);

  return { normalMap: fiberNormalTex, dispMap: fiberDispTex, grainMap: fiberGrainTex };
}

// Geometría real de 1 punto "V" con 2 patas asimétricas orgánicas y 3 cabos helicoidales reales
function build3PlyVStitchGeometry(twistTurns: number, legRadiusScale: number, asymmetry = 0): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const buildHelicalPlyTube = (
    centerCurve: THREE.CatmullRomCurve3,
    plyPhase: number,
    twistSign: number
  ) => {
    const segs = 22;
    const radSegs = 8;
    const orbitR = 0.044 * legRadiusScale;
    const plyR = 0.114 * legRadiusScale;
    const frames = centerCurve.computeFrenetFrames(segs, false);

    // Evaluamos centro helicoidal de este cabo específico a lo largo del punto V
    const plyCenters: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const P = centerCurve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const ang = plyPhase + twistSign * t * twistTurns * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      plyCenters.push(
        new THREE.Vector3(
          P.x + (N.x * cosA + B.x * sinA) * orbitR,
          P.y + (N.y * cosA + B.y * sinA) * orbitR,
          P.z + (N.z * cosA + B.z * sinA) * orbitR
        )
      );
    }

    const plyCurve = new THREE.CatmullRomCurve3(plyCenters);
    const tubeGeo = new THREE.TubeGeometry(plyCurve, segs, plyR, radSegs, false);
    const pAttr = tubeGeo.getAttribute('position') as THREE.BufferAttribute;
    const nAttr = tubeGeo.getAttribute('normal') as THREE.BufferAttribute;
    const uvAttr = tubeGeo.getAttribute('uv') as THREE.BufferAttribute;
    const idxAttr = tubeGeo.getIndex()!;

    for (let i = 0; i < pAttr.count; i++) {
      positions.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      normals.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
      uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    }
    for (let i = 0; i < idxAttr.count; i++) {
      indices.push(idxAttr.getX(i) + vertOffset);
    }
    vertOffset += pAttr.count;
    tubeGeo.dispose();
  };

  // Curvas en "V" mullidas y tupidas entrelazadas (sin rendijas negras entre columnas)
  const asym = asymmetry * 0.014;
  const leftLegCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.046, -0.54, -0.11),
    new THREE.Vector3(-0.205 - asym, -0.16, 0.145),
    new THREE.Vector3(-0.232 + asym * 0.5, 0.24, 0.165),
    new THREE.Vector3(-0.128, 0.54, -0.095),
  ]);

  const rightLegCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.046, -0.54, -0.11),
    new THREE.Vector3(0.205 - asym * 0.6, -0.16, 0.145),
    new THREE.Vector3(0.232 + asym, 0.24, 0.165),
    new THREE.Vector3(0.128, 0.54, -0.095),
  ]);

  for (let ply = 0; ply < 3; ply++) {
    const phase = (ply * Math.PI * 2) / 3;
    buildHelicalPlyTube(leftLegCurve, phase, 1);
    buildHelicalPlyTube(rightLegCurve, phase, -1);
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

// Micro-fibra suelta curva 3D para halo real de lana vista de cerca
function buildFlyawayFiberGeometry(): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.036, 0.045, 0.024),
    new THREE.Vector3(0.084, 0.052, 0.055),
  ]);
  return new THREE.TubeGeometry(c, 6, 0.0082, 4, false);
}

// Hebra trasera horizontal desenfocada detrás del punto V
function buildBackingWeftGeometry(): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, -0.02, -0.16),
    new THREE.Vector3(0.0, 0.03, -0.11),
    new THREE.Vector3(0.42, -0.02, -0.16),
  ]);
  return new THREE.TubeGeometry(c, 10, 0.068, 6, false);
}

function initMacroWebGl(canvas: HTMLCanvasElement): boolean {
  if (macroRenderer) return true;
  if (webglMacroFailed) return false;

  const w = canvas.width || 224;
  const h = canvas.height || 190;

  try {
    macroRenderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    webglMacroFailed = true;
    return false;
  }

  const pr = Math.min(window.devicePixelRatio || 1, 2);
  macroRenderer.outputColorSpace = THREE.SRGBColorSpace;
  macroRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  macroRenderer.toneMappingExposure = 0.96;
  macroRenderer.shadowMap.enabled = true;
  macroRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  macroRenderer.setPixelRatio(pr);
  macroRenderer.setSize(w, h, false);

  macroScene = new THREE.Scene();
  macroScene.background = new THREE.Color('#22252A');

  macroCamera = new THREE.PerspectiveCamera(26, w / h, 0.5, 25);
  macroCamera.position.set(0.32, -0.42, 7.6);
  macroCamera.lookAt(0, 0, 0);

  // Luz rasante fotográfica lateral/superior para marcar la torsión de los 3 cabos con sombra propia
  const rakingKey = new THREE.DirectionalLight(0xfff4e2, 2.65);
  rakingKey.position.set(4.1, 3.2, 1.95);
  rakingKey.castShadow = true;
  rakingKey.shadow.mapSize.set(1024, 1024);
  rakingKey.shadow.camera.near = 1;
  rakingKey.shadow.camera.far = 14;
  rakingKey.shadow.camera.left = -3.6;
  rakingKey.shadow.camera.right = 3.6;
  rakingKey.shadow.camera.top = 3.6;
  rakingKey.shadow.camera.bottom = -3.6;
  rakingKey.shadow.bias = -0.0008;
  rakingKey.shadow.normalBias = 0.012;
  macroScene.add(rakingKey);

  const hemi = new THREE.HemisphereLight(0xf6f0e4, 0x3b332b, 0.92);
  macroScene.add(hemi);

  const fillRim = new THREE.DirectionalLight(0xeef2fb, 1.05);
  fillRim.position.set(-3.2, -1.8, 1.8);
  macroScene.add(fillRim);

  const { normalMap, dispMap, grainMap } = getFiberTextures();
  yarnWoolMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: grainMap,
    normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    displacementMap: dispMap,
    displacementScale: 0.011,
    displacementBias: -0.0055,
    roughness: 0.96,
    metalness: 0.0,
    specularIntensity: 0.03,
    sheen: 0.72,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color('#f7f1e6'),
  });

  flyawayWoolMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.96,
    metalness: 0.0,
    specularIntensity: 0.02,
    sheen: 0.9,
    sheenColor: new THREE.Color('#fbf7ee'),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  weftWoolMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.98,
    metalness: 0.0,
  });

  // Plano trasero de tejido sombreado (lana real fotografiada de Nano Banana en sombra tras los puntos)
  const bgGeo = new THREE.PlaneGeometry(9, 9);
  const bgMat = new THREE.MeshStandardMaterial({
    color: shadeColor(state.zones.body || '#EBE3D5', -22),
    roughness: 0.96,
    metalness: 0.0,
    map: nanoBgAlbedoTex,
    normalMap: nanoBgNormalTex || normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
  });
  backingMesh = new THREE.Mesh(bgGeo, bgMat);
  backingMesh.position.z = -0.22;
  backingMesh.receiveShadow = true;
  macroScene.add(backingMesh);
  ensureMacroNanoBg(canvas);

  // Postprocesado macro con Depth-of-Field sutil + ACES Filmic OutputPass
  macroComposer = new EffectComposer(macroRenderer);
  macroComposer.setPixelRatio(pr);
  macroComposer.setSize(w, h);
  macroComposer.addPass(new RenderPass(macroScene, macroCamera));

  macroBokeh = new BokehPass(macroScene, macroCamera, {
    focus: 7.55,
    aperture: 0.00055,
    maxblur: 0.0042,
  });
  macroComposer.addPass(macroBokeh);
  macroComposer.addPass(new OutputPass());

  return true;
}

export function renderMacroStitch3d(canvas: HTMLCanvasElement) {
  if (!initMacroWebGl(canvas) || !macroScene || !macroCamera || !macroComposer || !yarnWoolMat) {
    renderMacroStitchCanvas(canvas);
    return;
  }

  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const twist = (state.yarnTwist ?? yarnProf.twist) / 100;
  const fuzz = (state.yarnFuzz ?? yarnProf.fuzz) / 100;
  const bodyHex = state.zones.body || '#EBE3D5';

  // Actualizar fondo sombreado del tejido base tras los puntos (cálido en sombra, luminoso como lana real)
  if (backingMesh) {
    const bgMat = backingMesh.material as THREE.MeshStandardMaterial;
    bgMat.color.set(shadeColor(bodyHex, -22));
  }
  if (macroScene) {
    macroScene.background = new THREE.Color(shadeColor(bodyHex, -28));
  }
  if (macroRenderer) {
    macroRenderer.toneMappingExposure = state.studioDarkMode ? 0.96 : 1.06;
  }
  yarnWoolMat.sheen = 0.45 + fuzz * 0.5;
  yarnWoolMat.displacementScale = 0.008 + fuzz * 0.008;
  if (flyawayWoolMat) {
    flyawayWoolMat.opacity = Math.min(0.65, 0.16 + fuzz * 0.48);
  }

  const cols = state.gauge === 'chunky' ? 4 : state.gauge === 'fine' ? 6 : 5;
  const rows = state.gauge === 'chunky' ? 4 : state.gauge === 'fine' ? 5 : 4;
  const extraCols = cols + 2;
  const extraRows = rows + 2;
  const totalCount = extraCols * extraRows;

  const twistTurns = 1.65 + twist * 1.45;
  const radiusScale = state.gauge === 'chunky' ? 1.12 : state.gauge === 'fine' ? 0.92 : 1.02;
  const templateKey = `${cols}_${rows}_${twistTurns.toFixed(2)}_${radiusScale.toFixed(2)}`;

  if (stitchMeshes.length !== 3 || lastTemplateKey !== templateKey) {
    stitchMeshes.forEach((m) => {
      macroScene?.remove(m);
      m.geometry.dispose();
    });
    stitchMeshes = [];
    if (weftMesh) {
      macroScene.remove(weftMesh);
      weftMesh.geometry.dispose();
      weftMesh = null;
    }
    if (flyawayMesh) {
      macroScene.remove(flyawayMesh);
      flyawayMesh.geometry.dispose();
      flyawayMesh = null;
    }

    const countsPerVar = [0, 0, 0];
    for (let r = -1; r < rows + 1; r++) {
      for (let c = -1; c < cols + 1; c++) {
        countsPerVar[(((r + 2) * 7 + (c + 2) * 11) >>> 0) % 3]++;
      }
    }

    const varSpecs: [number, number, number][] = [
      [twistTurns * 0.94, radiusScale * 0.96, -1.0],
      [twistTurns * 1.0, radiusScale * 1.02, 0.2],
      [twistTurns * 1.12, radiusScale * 1.06, 1.0],
    ];
    varSpecs.forEach(([tw, rad, asym], vIdx) => {
      const geo = build3PlyVStitchGeometry(tw, rad, asym);
      const im = new THREE.InstancedMesh(geo, yarnWoolMat!, Math.max(1, countsPerVar[vIdx]));
      im.castShadow = true;
      im.receiveShadow = true;
      macroScene!.add(im);
      stitchMeshes.push(im);
    });

    weftMesh = new THREE.InstancedMesh(buildBackingWeftGeometry(), weftWoolMat!, totalCount);
    weftMesh.receiveShadow = true;
    macroScene.add(weftMesh);

    const fibersPerStitch = 8;
    flyawayMesh = new THREE.InstancedMesh(buildFlyawayFiberGeometry(), flyawayWoolMat!, totalCount * fibersPerStitch);
    macroScene.add(flyawayMesh);

    lastTemplateKey = templateKey;
  }

  const camDist = state.gauge === 'chunky' ? 6.2 : state.gauge === 'fine' ? 7.8 : 7.0;
  macroCamera.position.set(0.28, -0.38, camDist);
  macroCamera.lookAt(0, 0, 0);
  if (macroBokeh) {
    const uniforms = (macroBokeh as unknown as { uniforms?: Record<string, { value: number }> }).uniforms;
    if (uniforms?.focus) uniforms.focus.value = camDist;
  }

  const grid = state.patternGrid.length ? state.patternGrid : [[1, 2, 1], [0, 1, 2]];
  const centerR = Math.max(0, Math.floor((grid.length - rows) * 0.5));
  const centerC = Math.max(0, Math.floor(((grid[0]?.length || 1) - cols) * 0.5));

  const dummy = new THREE.Object3D();
  const flyDummy = new THREE.Object3D();
  const colPitch = 0.64;
  const rowPitch = 0.56;
  const colColor = new THREE.Color();
  const varCursor = [0, 0, 0];

  let seed = 3137;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let idx = 0;
  let flyIdx = 0;
  for (let r = -1; r < rows + 1; r++) {
    for (let c = -1; c < cols + 1; c++) {
      const vIdx = (((r + 2) * 7 + (c + 2) * 11) >>> 0) % 3;
      const targetMesh = stitchMeshes[vIdx];
      const slotIdx = varCursor[vIdx]++;

      const x = (c - (cols - 1) * 0.5) * colPitch;
      const y = ((rows - 1) * 0.5 - r) * rowPitch;
      const zJit = (rand() - 0.5) * 0.022;
      dummy.position.set(x, y, zJit);
      dummy.rotation.set((rand() - 0.5) * 0.045, (rand() - 0.5) * 0.045, (rand() - 0.5) * 0.032);
      dummy.scale.set(0.96 + rand() * 0.08, 0.97 + rand() * 0.06, 1);
      dummy.updateMatrix();
      targetMesh.setMatrixAt(slotIdx, dummy.matrix);

      const hex = getPatternColorAt(grid, state.jqColors, bodyHex, centerR + r, centerC + c, state.hasCutoutBg);
      colColor.set(hex);
      colColor.offsetHSL(0, (rand() - 0.5) * 0.025, (rand() - 0.5) * 0.035);
      targetMesh.setColorAt(slotIdx, colColor);

      if (weftMesh) {
        dummy.position.set(x, y - 0.12, -0.02);
        dummy.rotation.set(0, 0, (rand() - 0.5) * 0.04);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        weftMesh.setMatrixAt(idx, dummy.matrix);
        colColor.set(shadeColor(hex, -28));
        weftMesh.setColorAt(idx, colColor);
      }

      if (flyawayMesh) {
        colColor.set(shadeColor(hex, 12));
        for (let fk = 0; fk < 8; fk++) {
          const legSign = fk % 2 === 0 ? -1 : 1;
          const fyOff = (rand() - 0.5) * 0.55;
          const fxOff = legSign * (0.14 + rand() * 0.16);
          flyDummy.position.set(x + fxOff, y + fyOff, zJit + 0.14 + rand() * 0.06);
          flyDummy.rotation.set((rand() - 0.5) * 1.4, (rand() - 0.5) * 1.2, rand() * Math.PI * 2);
          const fScale = fuzz > 0.08 ? (0.45 + fuzz * 0.85) * (0.7 + rand() * 0.7) : 0.001;
          flyDummy.scale.setScalar(fScale);
          flyDummy.updateMatrix();
          flyawayMesh.setMatrixAt(flyIdx, flyDummy.matrix);
          flyawayMesh.setColorAt(flyIdx, colColor);
          flyIdx++;
        }
      }
      idx++;
    }
  }
  stitchMeshes.forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  if (weftMesh) {
    weftMesh.instanceMatrix.needsUpdate = true;
    if (weftMesh.instanceColor) weftMesh.instanceColor.needsUpdate = true;
  }
  if (flyawayMesh) {
    flyawayMesh.instanceMatrix.needsUpdate = true;
    if (flyawayMesh.instanceColor) flyawayMesh.instanceColor.needsUpdate = true;
  }

  macroComposer.render();
}

export function disposeMacroStitch3d() {
  stitchMeshes.forEach((m) => {
    macroScene?.remove(m);
    m.geometry.dispose();
  });
  stitchMeshes = [];
  if (weftMesh) {
    macroScene?.remove(weftMesh);
    weftMesh.geometry.dispose();
    weftMesh = null;
  }
  if (flyawayMesh) {
    macroScene?.remove(flyawayMesh);
    flyawayMesh.geometry.dispose();
    flyawayMesh = null;
  }
  if (backingMesh) {
    backingMesh.geometry.dispose();
    (backingMesh.material as THREE.Material).dispose();
    backingMesh = null;
  }
  yarnWoolMat?.dispose();
  yarnWoolMat = null;
  flyawayWoolMat?.dispose();
  flyawayWoolMat = null;
  weftWoolMat?.dispose();
  weftWoolMat = null;
  fiberNormalTex?.dispose();
  fiberNormalTex = null;
  fiberDispTex?.dispose();
  fiberDispTex = null;
  fiberGrainTex?.dispose();
  fiberGrainTex = null;
  nanoBgAlbedoTex?.dispose();
  nanoBgAlbedoTex = null;
  nanoBgNormalTex?.dispose();
  nanoBgNormalTex = null;
  nanoBgStarted = false;
  macroBokeh?.dispose();
  macroBokeh = null;
  macroComposer?.dispose();
  macroComposer = null;
  macroRenderer?.dispose();
  macroRenderer = null;
}

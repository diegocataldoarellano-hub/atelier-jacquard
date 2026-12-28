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
let stitchMesh: THREE.InstancedMesh | null = null;
let backingMesh: THREE.Mesh | null = null;
let yarnWoolMat: THREE.MeshPhysicalMaterial | null = null;
let fiberNormalTex: THREE.CanvasTexture | null = null;
let fiberDispTex: THREE.CanvasTexture | null = null;
let lastTemplateKey = '';
let webglMacroFailed = false;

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
function getFiberTextures(): { normalMap: THREE.CanvasTexture; dispMap: THREE.CanvasTexture } {
  if (fiberNormalTex && fiberDispTex) {
    return { normalMap: fiberNormalTex, dispMap: fiberDispTex };
  }
  const w = 128;
  const h = 128;
  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bCtx = bump.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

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

  return { normalMap: fiberNormalTex, dispMap: fiberDispTex };
}

// Geometría real de 1 punto "V" con 2 patas entrelazadas y 3 cabos helicoidales reales por pata
function build3PlyVStitchGeometry(twistTurns: number, legRadiusScale: number): THREE.BufferGeometry {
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
    const orbitR = 0.064 * legRadiusScale;
    const plyR = 0.08 * legRadiusScale;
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

  // Curvas en "V" entrelazadas en Z: entran por debajo en -Z abajo, cruzan en relieve +Z y vuelven detrás arriba
  const leftLegCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.085, -0.58, -0.155),
    new THREE.Vector3(-0.275, -0.21, 0.145),
    new THREE.Vector3(-0.295, 0.24, 0.165),
    new THREE.Vector3(-0.185, 0.56, -0.125),
  ]);

  const rightLegCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.085, -0.58, -0.155),
    new THREE.Vector3(0.275, -0.21, 0.145),
    new THREE.Vector3(0.295, 0.24, 0.165),
    new THREE.Vector3(0.185, 0.56, -0.125),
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

  const hemi = new THREE.HemisphereLight(0xf6f0e4, 0x2c2620, 0.62);
  macroScene.add(hemi);

  const fillRim = new THREE.DirectionalLight(0xeef2fb, 0.92);
  fillRim.position.set(-3.2, -1.8, 1.8);
  macroScene.add(fillRim);

  const { normalMap, dispMap } = getFiberTextures();
  yarnWoolMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    displacementMap: dispMap,
    displacementScale: 0.011,
    displacementBias: -0.0055,
    roughness: 0.94,
    metalness: 0.0,
    specularIntensity: 0.05,
    sheen: 0.72,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color('#f7f1e6'),
  });

  // Plano trasero de tejido sombreado (color del tejido base en sombra, nunca negro plano)
  const bgGeo = new THREE.PlaneGeometry(9, 9);
  const bgMat = new THREE.MeshStandardMaterial({
    color: shadeColor(state.zones.body || '#EBE3D5', -46),
    roughness: 0.96,
    metalness: 0.0,
    normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
  });
  backingMesh = new THREE.Mesh(bgGeo, bgMat);
  backingMesh.position.z = -0.22;
  backingMesh.receiveShadow = true;
  macroScene.add(backingMesh);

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
    bgMat.color.set(shadeColor(bodyHex, -28));
  }
  if (macroScene) {
    macroScene.background = new THREE.Color(shadeColor(bodyHex, -38));
  }
  if (macroRenderer) {
    macroRenderer.toneMappingExposure = state.studioDarkMode ? 0.96 : 1.06;
  }
  yarnWoolMat.sheen = 0.4 + fuzz * 0.55;
  yarnWoolMat.displacementScale = 0.008 + fuzz * 0.008;

  const cols = state.gauge === 'chunky' ? 4 : state.gauge === 'fine' ? 6 : 5;
  const rows = state.gauge === 'chunky' ? 4 : state.gauge === 'fine' ? 5 : 4;
  const extraCols = cols + 2;
  const extraRows = rows + 2;
  const totalCount = extraCols * extraRows;

  const twistTurns = 1.65 + twist * 1.45;
  const radiusScale = state.gauge === 'chunky' ? 1.12 : state.gauge === 'fine' ? 0.92 : 1.02;
  const templateKey = `${cols}_${rows}_${twistTurns.toFixed(2)}_${radiusScale.toFixed(2)}`;

  if (!stitchMesh || lastTemplateKey !== templateKey) {
    if (stitchMesh) {
      macroScene.remove(stitchMesh);
      stitchMesh.geometry.dispose();
    }
    const stitchGeo = build3PlyVStitchGeometry(twistTurns, radiusScale);
    stitchMesh = new THREE.InstancedMesh(stitchGeo, yarnWoolMat, totalCount);
    stitchMesh.castShadow = true;
    stitchMesh.receiveShadow = true;
    macroScene.add(stitchMesh);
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
  const colPitch = 0.78;
  const rowPitch = 0.72;
  const colColor = new THREE.Color();

  let seed = 3137;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let idx = 0;
  for (let r = -1; r < rows + 1; r++) {
    for (let c = -1; c < cols + 1; c++) {
      const x = (c - (cols - 1) * 0.5) * colPitch;
      const y = ((rows - 1) * 0.5 - r) * rowPitch;
      const zJit = (rand() - 0.5) * 0.018;
      dummy.position.set(x, y, zJit);
      dummy.rotation.set((rand() - 0.5) * 0.035, (rand() - 0.5) * 0.035, (rand() - 0.5) * 0.025);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stitchMesh.setMatrixAt(idx, dummy.matrix);

      const hex = getPatternColorAt(grid, state.jqColors, bodyHex, centerR + r, centerC + c, state.hasCutoutBg);
      colColor.set(hex);
      stitchMesh.setColorAt(idx, colColor);
      idx++;
    }
  }
  stitchMesh.instanceMatrix.needsUpdate = true;
  if (stitchMesh.instanceColor) stitchMesh.instanceColor.needsUpdate = true;

  macroComposer.render();
}

export function disposeMacroStitch3d() {
  if (stitchMesh) {
    macroScene?.remove(stitchMesh);
    stitchMesh.geometry.dispose();
    stitchMesh = null;
  }
  if (backingMesh) {
    backingMesh.geometry.dispose();
    (backingMesh.material as THREE.Material).dispose();
    backingMesh = null;
  }
  yarnWoolMat?.dispose();
  yarnWoolMat = null;
  fiberNormalTex?.dispose();
  fiberNormalTex = null;
  fiberDispTex?.dispose();
  fiberDispTex = null;
  macroBokeh?.dispose();
  macroBokeh = null;
  macroComposer?.dispose();
  macroComposer = null;
  macroRenderer?.dispose();
  macroRenderer = null;
}

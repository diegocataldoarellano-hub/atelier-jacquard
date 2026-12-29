import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { YARN_TYPE_PROFILES } from '../data/sweaters';
import { state } from '../state/store';
import { shadeColor } from './color';
import { build3dGarmentTextures } from './knitTextureStudio';

let containerEl: HTMLElement | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let composer: EffectComposer | null = null;
let woolSsaoPass: WoolSSAOPass | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let controls: OrbitControls | null = null;
let garmentRoot: THREE.Group | null = null;
let mannequinGroup: THREE.Group | null = null;
let backdropTex: THREE.CanvasTexture | null = null;
let keyLight: THREE.DirectionalLight | null = null;
let rimLight: THREE.DirectionalLight | null = null;
let hemiLight: THREE.HemisphereLight | null = null;
let rafId: number | null = null;
let resizeObs: ResizeObserver | null = null;
let isInitialized = false;
let webglSupported = true;
const clock = new THREE.Clock();

let outerFuzzShells: THREE.Mesh[] = [];
let fpsAccum = 0;
let fpsFrames = 0;
let fpsDowngraded = false;
const clothSwayUniform = { value: new THREE.Vector3(0, 0, 0) };
let prevAzimuthYaw = 0;
let swaySpringX = 0;
let swayVelX = 0;
let swayTimeAccum = 0;

let mannequinLinenTex: THREE.CanvasTexture | null = null;
let furAlphaTexs: THREE.CanvasTexture[] = [];
let currentTorsoAlbedoTex: THREE.CanvasTexture | null = null;
let currentTorsoBumpTex: THREE.CanvasTexture | null = null;
let currentTorsoNormalTex: THREE.CanvasTexture | null = null;
let currentTorsoRoughTex: THREE.CanvasTexture | null = null;
let currentTorsoAoTex: THREE.CanvasTexture | null = null;
let currentTorsoGridTex: THREE.CanvasTexture | null = null;
let currentSleeveAlbedoTex: THREE.CanvasTexture | null = null;
let currentSleeveBumpTex: THREE.CanvasTexture | null = null;
let currentSleeveNormalTex: THREE.CanvasTexture | null = null;
let currentSleeveAoTex: THREE.CanvasTexture | null = null;
let currentSleeveGridTex: THREE.CanvasTexture | null = null;
let currentRibAlbedoTex: THREE.CanvasTexture | null = null;
let currentRibBumpTex: THREE.CanvasTexture | null = null;
let currentRibNormalTex: THREE.CanvasTexture | null = null;
let currentRibAoTex: THREE.CanvasTexture | null = null;
let transientTexs: THREE.Texture[] = [];

let nanoKnitAlbedoTex: THREE.Texture | null = null;
let nanoKnitNormalTex: THREE.Texture | null = null;
let nanoKnitAoTex: THREE.Texture | null = null;
let nanoRibAlbedoTex: THREE.Texture | null = null;
let nanoRibNormalTex: THREE.Texture | null = null;
let nanoRibAoTex: THREE.Texture | null = null;
let nanoLinenTex: THREE.Texture | null = null;
let nanoButtonHornTex: THREE.Texture | null = null;
let nanoCordAlbedoTex: THREE.Texture | null = null;
let nanoCordNormalTex: THREE.Texture | null = null;
let nanoLoadStarted = false;
let nanoReady = false;

function ensureNanoBananaTextures() {
  if (nanoLoadStarted) return;
  nanoLoadStarted = true;
  const loader = new THREE.TextureLoader();
  let pending = 10;
  const onAssetDone = () => {
    pending--;
    if (pending <= 0) {
      nanoReady = !!(
        nanoKnitAlbedoTex &&
        nanoKnitNormalTex &&
        nanoKnitAoTex &&
        nanoRibAlbedoTex &&
        nanoRibNormalTex &&
        nanoRibAoTex
      );
      if (isInitialized && garmentRoot && nanoReady) {
        rebuild3dGarment();
      }
    }
  };
  const loadTex = (url: string, srgb: boolean, isAo: boolean, assign: (t: THREE.Texture) => void) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        if (isAo) tex.channel = 0;
        tex.needsUpdate = true;
        assign(tex);
        onAssetDone();
      },
      undefined,
      () => onAssetDone()
    );
  };
  loadTex('./textures/wool_knit_8x12.webp', true, false, (t) => (nanoKnitAlbedoTex = t));
  loadTex('./textures/wool_knit_8x12_normal.webp', false, false, (t) => (nanoKnitNormalTex = t));
  loadTex('./textures/wool_knit_8x12_ao.webp', false, true, (t) => (nanoKnitAoTex = t));
  loadTex('./textures/wool_rib_2x2.webp', true, false, (t) => (nanoRibAlbedoTex = t));
  loadTex('./textures/wool_rib_2x2_normal.webp', false, false, (t) => (nanoRibNormalTex = t));
  loadTex('./textures/wool_rib_2x2_ao.webp', false, true, (t) => (nanoRibAoTex = t));
  loadTex('./textures/tailor_linen.webp', true, false, (t) => (nanoLinenTex = t));
  loadTex('./textures/button_horn.webp', true, false, (t) => (nanoButtonHornTex = t));
  loadTex('./textures/wool_cord.webp', true, false, (t) => (nanoCordAlbedoTex = t));
  loadTex('./textures/wool_cord_normal.webp', false, false, (t) => (nanoCordNormalTex = t));
}

function cloneNanoTex(base: THREE.Texture, repX: number, repY: number): THREE.Texture {
  const t = base.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = 8;
  t.needsUpdate = true;
  transientTexs.push(t);
  return t;
}

// Pase de Oclusión Ambiental en Espacio de Pantalla (SSAO) sobre DepthTexture WebGL2 para sombras suaves en axilas, codos y escote
class WoolSSAOPass extends Pass {
  private fsQuad: FullScreenQuad;
  private mat: THREE.ShaderMaterial;
  private cam: THREE.PerspectiveCamera;

  constructor(cam: THREE.PerspectiveCamera, width: number, height: number) {
    super();
    this.cam = cam;
    this.needsSwap = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2(1 / Math.max(1, width), 1 / Math.max(1, height)) },
        uProj: { value: cam.projectionMatrix.clone() },
        uInvProj: { value: cam.projectionMatrixInverse.clone() },
        uRadius: { value: 0.112 },
        uIntensity: { value: 0.62 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform vec2 uTexel;
        uniform mat4 uProj;
        uniform mat4 uInvProj;
        uniform float uRadius;
        uniform float uIntensity;
        varying vec2 vUv;

        vec3 getViewPos(vec2 uv, out float rawD) {
          rawD = texture2D(tDepth, uv).x;
          vec4 clip = vec4(uv * 2.0 - 1.0, rawD * 2.0 - 1.0, 1.0);
          vec4 vp = uInvProj * clip;
          return vp.xyz / max(1e-5, vp.w);
        }

        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          float dCenter = 1.0;
          vec3 pCenter = getViewPos(vUv, dCenter);
          if (dCenter >= 0.9998) {
            gl_FragColor = base;
            return;
          }

          float dTmp;
          vec3 pR = getViewPos(vUv + vec2(uTexel.x, 0.0), dTmp);
          vec3 pL = getViewPos(vUv - vec2(uTexel.x, 0.0), dTmp);
          vec3 pU = getViewPos(vUv + vec2(0.0, uTexel.y), dTmp);
          vec3 pD = getViewPos(vUv - vec2(0.0, uTexel.y), dTmp);

          vec3 dx = abs(pR.z - pCenter.z) < abs(pCenter.z - pL.z) ? (pR - pCenter) : (pCenter - pL);
          vec3 dy = abs(pU.z - pCenter.z) < abs(pCenter.z - pD.z) ? (pU - pCenter) : (pCenter - pD);
          vec3 normal = normalize(cross(dx, dy));

          float randAng = fract(sin(dot(vUv * 913.7, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
          float cR = cos(randAng);
          float sR = sin(randAng);

          float occ = 0.0;
          const int SAMPLES = 16;
          for (int i = 0; i < SAMPLES; i++) {
            float fi = float(i) + 0.5;
            float angle = fi * 2.39996323; // ángulo áureo para muestreo uniforme sin banding
            float bandScale = (mod(float(i), 2.0) < 0.5) ? 0.44 : 1.05;
            float radFrac = sqrt(fi / float(SAMPLES)) * bandScale;
            vec2 dir2 = vec2(cos(angle), sin(angle));
            vec2 rotDir = vec2(dir2.x * cR - dir2.y * sR, dir2.x * sR + dir2.y * cR);
            vec3 offsetView = pCenter + (normal * 0.36 + vec3(rotDir * 0.92, 0.25)) * (uRadius * radFrac);

            vec4 proj = uProj * vec4(offsetView, 1.0);
            vec2 sUv = (proj.xy / max(1e-5, proj.w)) * 0.5 + 0.5;
            if (sUv.x > 0.002 && sUv.x < 0.998 && sUv.y > 0.002 && sUv.y < 0.998) {
              float sRawD;
              vec3 sPos = getViewPos(sUv, sRawD);
              float rangeCheck = smoothstep(0.0, 1.0, uRadius * 1.45 / max(0.001, abs(pCenter.z - sPos.z)));
              float isOccluded = step(offsetView.z + 0.0032, sPos.z);
              occ += isOccluded * rangeCheck;
            }
          }

          float ao = 1.0 - clamp((occ / float(SAMPLES)) * uIntensity * 1.4, 0.0, 0.66);
          gl_FragColor = vec4(base.rgb * ao, base.a);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.mat);
  }

  setSize(width: number, height: number) {
    this.mat.uniforms.uTexel.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }

  render(
    rendererRef: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ) {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    this.mat.uniforms.tDepth.value = readBuffer.depthTexture;
    this.mat.uniforms.uProj.value.copy(this.cam.projectionMatrix);
    this.mat.uniforms.uInvProj.value.copy(this.cam.projectionMatrixInverse);
    if (this.renderToScreen) {
      rendererRef.setRenderTarget(null);
    } else {
      rendererRef.setRenderTarget(writeBuffer);
    }
    this.fsQuad.render(rendererRef);
  }

  dispose() {
    this.mat.dispose();
    this.fsQuad.dispose();
  }
}

function disposeGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child instanceof THREE.Group) {
      disposeGroup(child);
    } else if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => m?.dispose());
    }
  }
}

function createLinenMannequinTexture(): THREE.CanvasTexture {
  if (mannequinLinenTex) return mannequinLinenTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Lino sastre avena natural con trama textil orgánica y pespuntes centrales anatómicos
  ctx.fillStyle = '#BBAE97';
  ctx.fillRect(0, 0, 512, 512);

  let lSeed = 4019;
  const lRand = () => {
    lSeed = (lSeed * 48271) % 2147483647;
    return (lSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 512; i += 3) {
    ctx.strokeStyle = `rgba(68, 54, 40, ${(0.09 + lRand() * 0.09).toFixed(2)})`;
    ctx.lineWidth = lRand() > 0.7 ? 1.2 : 0.85;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Costuras sastre verticales exactas en frente (u=0.25 -> x=128), costados (0, 256) y espalda (384)
  ctx.strokeStyle = 'rgba(54, 42, 31, 0.44)';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([5, 3]);
  [128, 256, 384].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 512);
    ctx.stroke();
  });
  // Costura sutil horizontal de talle/cintura
  ctx.strokeStyle = 'rgba(54, 42, 31, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, 316);
  ctx.lineTo(512, 316);
  ctx.stroke();
  ctx.setLineDash([]);

  mannequinLinenTex = new THREE.CanvasTexture(c);
  mannequinLinenTex.colorSpace = THREE.SRGBColorSpace;
  mannequinLinenTex.wrapS = THREE.RepeatWrapping;
  mannequinLinenTex.wrapT = THREE.RepeatWrapping;
  mannequinLinenTex.repeat.set(1, 1);
  return mannequinLinenTex;
}

// HDRI Procedural de Estudio Softbox (luz lateral amplia 45°, rebote cálido y recorte limpio)
function buildSoftboxEnvironmentMap(rendererRef: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#2c2824');

  const addPanel = (w: number, h: number, pos: [number, number, number], target: [number, number, number], hex: string, intensity: number) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity), side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(target[0], target[1], target[2]);
    envScene.add(m);
  };

  addPanel(6.5, 5.5, [-5.0, 2.8, 3.6], [0, 0, 0], '#fff4e3', 2.4); // Softbox principal amplio
  addPanel(5.5, 5.5, [0.0, 6.2, 0.8], [0, 0, 0], '#f2eee6', 1.45); // Difusor cenital suave
  addPanel(4.2, 5.0, [4.6, 1.8, -3.8], [0, 0, 0], '#edf3ff', 1.9); // Rim strip frío-neutro derecho
  addPanel(7.5, 7.5, [0.0, -4.5, 0.0], [0, 0, 0], '#cbbba3', 0.85); // Rebote cálido del ciclorama inferior

  const pmrem = new THREE.PMREMGenerator(rendererRef);
  const envTex = pmrem.fromScene(envScene, 0.045).texture;
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return envTex;
}

function createBackdropTexture(darkMode: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 224, 24, 256, 256, 368);
  if (darkMode) {
    grad.addColorStop(0.0, '#2f3338');
    grad.addColorStop(0.35, '#2b2e33');
    grad.addColorStop(0.7, '#212428');
    grad.addColorStop(1.0, '#181a1d');
  } else {
    // Ciclorama de estudio fotográfico marfil luminoso como los referentes del atelier
    grad.addColorStop(0.0, '#FAF8F3');
    grad.addColorStop(0.45, '#F2EEE5');
    grad.addColorStop(0.82, '#E8E2D5');
    grad.addColorStop(1.0, '#DFD8C8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Ruido gradiente 3D determinista suave (C2 quíntico) para arrugas orgánicas de tejido
function hash3(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return (n - Math.floor(n)) * 2 - 1;
}

function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  return lerp(
    lerp(lerp(c000, c100, ux), lerp(c010, c110, ux), uy),
    lerp(lerp(c001, c101, ux), lerp(c011, c111, ux), uy),
    uz
  );
}

function fbm3D(x: number, y: number, z: number): number {
  return noise3D(x, y, z) * 0.65 + noise3D(x * 2.13, y * 2.13, z * 2.13) * 0.35;
}

interface WoolShaderOpts {
  fuzzAmount: number;
  sheenHex: string;
  isFurShell?: boolean;
  colorGridTex?: THREE.Texture | null;
  gridCols?: number;
  gridRows?: number;
  isRib?: boolean;
  isKnitSolid?: boolean;
  vBlend?: number;
}

// Inyecta mapeo Nano Banana por puntada, iluminación envolvente, halo Fresnel y dinámica 4D secundaria en GPU
function applyWoolFiberShader(
  mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  optsOrFuzz: number | WoolShaderOpts,
  sheenHexArg = '#F3EBDC',
  isFurArg = false
) {
  const opts: WoolShaderOpts =
    typeof optsOrFuzz === 'number'
      ? { fuzzAmount: optsOrFuzz, sheenHex: sheenHexArg, isFurShell: isFurArg }
      : optsOrFuzz;
  mat.userData.woolOpts = opts;

  const sheenColorVec = new THREE.Color(opts.sheenHex);
  const useGrid = !!(opts.colorGridTex && nanoReady);
  const useNanoRib = !!(!useGrid && opts.isRib && nanoReady);
  const useNanoSolid = !!(!useGrid && !useNanoRib && opts.isKnitSolid && nanoReady);
  const cacheTag = useGrid
    ? opts.isFurShell
      ? 'wool_nano_fur_v4'
      : 'wool_nano_grid_v4'
    : useNanoRib
      ? 'wool_nano_rib_v4'
      : useNanoSolid
        ? 'wool_nano_solid_v4'
        : opts.isFurShell
          ? 'wool_fur_shell_v2'
          : 'wool_fiber_scatter_v2';

  mat.customProgramCacheKey = () => cacheTag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWoolFuzz = { value: opts.fuzzAmount };
    shader.uniforms.uWoolSheenCol = { value: sheenColorVec };
    shader.uniforms.uClothSway = clothSwayUniform;
    shader.uniforms.uVBlend = { value: opts.vBlend ?? 1.0 };
    if (useGrid && opts.colorGridTex) {
      shader.uniforms.uColorGridTex = { value: opts.colorGridTex };
      shader.uniforms.uStGrid = { value: new THREE.Vector2(opts.gridCols || 136, opts.gridRows || 88) };
    }

    let vs = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uClothSway;
        ${useGrid ? 'varying vec2 vGarmentUv;' : ''}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hangW = smoothstep(0.36, -0.78, position.y);
        transformed.x += (uClothSway.x + sin(uClothSway.z + position.y * 3.8 + position.z * 2.5) * 0.0018) * hangW;
        transformed.z += uClothSway.y * hangW;`
      );
    if (useGrid) {
      vs = vs.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_MAP
          vGarmentUv = MAP_UV;
        #endif`
      );
    }
    shader.vertexShader = vs;

    let fs = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uWoolFuzz;
      uniform vec3 uWoolSheenCol;
      uniform float uVBlend;
      ${useGrid ? 'uniform sampler2D uColorGridTex;\nuniform vec2 uStGrid;\nvarying vec2 vGarmentUv;' : ''}`
    );

    if (useGrid) {
      fs = fs.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 photoSample = texture2D(map, vMapUv);
          vec2 stCoord = vGarmentUv * uStGrid;
          float stPhaseX = abs(fract(stCoord.x) - 0.5) * 2.0;
          float rowShifted = stCoord.y + 0.34 * (1.0 - stPhaseX);
          float colIdx = mod(floor(stCoord.x), uStGrid.x);
          vec2 gridCellUv = vec2(
            clamp((colIdx + 0.5) / uStGrid.x, 0.001, 0.999),
            clamp((floor(rowShifted) + 0.5) / uStGrid.y, 0.001, 0.999)
          );
          vec3 yarnCol = texture2D(uColorGridTex, gridCellUv).rgb;
          float photoLuma = dot(photoSample.rgb, vec3(0.2126, 0.7152, 0.0722));
          float fiberRel = clamp(pow(max(photoLuma, 0.01) / 0.686, 1.72), 0.24, 1.44);
          float knitContrast = mix(1.0, fiberRel, uVBlend);
          vec3 fuzzLift = max(fiberRel - 1.02, 0.0) * mix(yarnCol, vec3(0.92), 0.28) * (0.5 * uWoolFuzz);
          diffuseColor.rgb *= yarnCol * knitContrast + fuzzLift;
        #endif`
      );
    } else if (useNanoRib) {
      fs = fs.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 photoSample = texture2D(map, vMapUv);
          float photoLuma = dot(photoSample.rgb, vec3(0.2126, 0.7152, 0.0722));
          float fiberRel = clamp(pow(max(photoLuma, 0.01) / 0.783, 1.55), 0.34, 1.48);
          float ribContrast = mix(1.0, fiberRel, uVBlend);
          float baseLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float darkLift = mix(0.26, 0.56, smoothstep(0.32, 0.04, baseLuma));
          vec3 ribLift = max(fiberRel - 1.0, 0.0) * mix(diffuseColor.rgb, vec3(0.92, 0.88, 0.82), darkLift) * (0.72 * uWoolFuzz);
          diffuseColor.rgb = diffuseColor.rgb * ribContrast + ribLift;
        #endif`
      );
    } else if (useNanoSolid) {
      fs = fs.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 photoSample = texture2D(map, vMapUv);
          float photoLuma = dot(photoSample.rgb, vec3(0.2126, 0.7152, 0.0722));
          float fiberRel = clamp(pow(max(photoLuma, 0.01) / 0.686, 1.66), 0.28, 1.44);
          float solidContrast = mix(1.0, fiberRel, uVBlend);
          vec3 solidLift = max(fiberRel - 1.02, 0.0) * mix(diffuseColor.rgb, vec3(0.92), 0.26) * (0.48 * uWoolFuzz);
          diffuseColor.rgb = diffuseColor.rgb * solidContrast + solidLift;
        #endif`
      );
    }

    fs = fs.replace(
      '#include <lights_fragment_end>',
      opts.isFurShell
        ? `#include <lights_fragment_end>
          float shellNdv = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
          float shellEdge = pow(1.0 - shellNdv, 1.35);
          diffuseColor.a *= clamp(0.42 + 1.08 * shellEdge, 0.35, 1.48);
          reflectedLight.indirectDiffuse += uWoolSheenCol * (shellEdge * 0.24 * uWoolFuzz);`
        : `#include <lights_fragment_end>
          float woolNdv = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
          float woolHalo = pow(1.0 - woolNdv, 2.35) * uWoolFuzz;
          float grazingScatter = pow(1.0 - woolNdv, 4.2) * (0.14 * uWoolFuzz);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.048 * uWoolFuzz) + uWoolSheenCol * (woolHalo * 0.26 + grazingScatter);`
    );
    shader.fragmentShader = fs;
  };
}

// Caches compartidos de texturas alpha para no clonar en cada reconstrucción
const furAlphaCache = new Map<string, THREE.CanvasTexture[]>();
function getFurAlphaTextures(repX: number, repY: number): THREE.CanvasTexture[] {
  if (furAlphaTexs.length !== 3) {
    furAlphaTexs.forEach((t) => t.dispose());
    furAlphaTexs = [];
    const densityCounts = [4200, 2600, 1300];
    for (let layer = 0; layer < 3; layer++) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 512, 512);

      let seed = 8117 + layer * 4099;
      const rand = () => {
        seed = (seed * 48271) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const count = densityCounts[layer];
      for (let i = 0; i < count; i++) {
        const px = rand() * 512;
        const py = rand() * 512;
        const ang = rand() * Math.PI * 2;
        const len = 1.6 + rand() * (4.4 - layer * 0.45);
        const br = Math.round(165 + rand() * 90);
        ctx.strokeStyle = `rgb(${br},${br},${br})`;
        ctx.lineWidth = layer === 0 ? 1.15 : 0.85;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(
          px + Math.cos(ang + 0.35) * len * 0.55,
          py + Math.sin(ang + 0.35) * len * 0.55,
          px + Math.cos(ang) * len,
          py + Math.sin(ang) * len
        );
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      furAlphaTexs.push(tex);
    }
  }
  const cacheKey = `${repX.toFixed(1)}_${repY.toFixed(1)}`;
  let set = furAlphaCache.get(cacheKey);
  if (!set) {
    set = furAlphaTexs.map((baseTex) => {
      const t = baseTex.clone();
      t.repeat.set(repX, repY);
      t.needsUpdate = true;
      return t;
    });
    furAlphaCache.set(cacheKey, set);
  }
  return set;
}

function addFurShellLayers(
  baseGeo: THREE.BufferGeometry,
  albedoTex: THREE.Texture,
  fuzzRatio: number,
  repX: number,
  repY: number,
  targetGroup: THREE.Group,
  colorGridTex?: THREE.Texture | null,
  gridCols?: number,
  gridRows?: number
) {
  if (!state.realisticTexture || fuzzRatio < 0.08) return;
  const posAttr = baseGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const normAttr = baseGeo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!posAttr || !normAttr) return;

  const offsets = [0.0018, 0.004];
  const baseOpacities = [0.22, 0.12];
  const fuzzScale = Math.max(0.45, Math.min(1.25, 0.52 + fuzzRatio * 0.68));
  const alphaClones = getFurAlphaTextures(repX, repY);
  const sheenHex = shadeColor(state.zones.body, 32);

  offsets.forEach((off, layerIdx) => {
    const shellGeo = baseGeo.clone();
    const sPos = shellGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sPos.count; i++) {
      sPos.setXYZ(
        i,
        posAttr.getX(i) + normAttr.getX(i) * off,
        posAttr.getY(i) + normAttr.getY(i) * off,
        posAttr.getZ(i) + normAttr.getZ(i) * off
      );
    }
    sPos.needsUpdate = true;

    const shellMat = new THREE.MeshStandardMaterial({
      map: albedoTex,
      alphaMap: alphaClones[layerIdx],
      transparent: true,
      alphaTest: 0.03,
      opacity: baseOpacities[layerIdx] * fuzzScale,
      depthWrite: false,
      roughness: 0.98,
      metalness: 0.0,
      side: THREE.FrontSide,
    });
    applyWoolFiberShader(shellMat, {
      fuzzAmount: fuzzRatio,
      sheenHex,
      isFurShell: true,
      colorGridTex,
      gridCols,
      gridRows,
      vBlend: 1.0,
    });

    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.castShadow = false;
    shellMesh.receiveShadow = true;
    shellMesh.renderOrder = 2 + layerIdx;
    if (layerIdx === 1) {
      if (fpsDowngraded) shellMesh.visible = false;
      outerFuzzShells.push(shellMesh);
    }
    targetGroup.add(shellMesh);
  });
}

function cloneWoolMaterial(
  src: THREE.MeshPhysicalMaterial,
  fuzzAmount: number,
  sheenHex: string,
  doubleSide = false,
  vertexColors = false
): THREE.MeshPhysicalMaterial {
  const m = src.clone();
  if (doubleSide) m.side = THREE.DoubleSide;
  if (vertexColors) m.vertexColors = true;
  const baseOpts = (src.userData?.woolOpts as WoolShaderOpts | undefined) || {};
  applyWoolFiberShader(m, {
    ...baseOpts,
    fuzzAmount,
    sheenHex,
    isFurShell: false,
  });
  return m;
}

function buildMannequinBust(mode: 'torso' | 'head' | 'none', widthScale: number, heightScale: number): THREE.Group {
  const group = new THREE.Group();
  if (mode === 'none') return group;

  const linenTex = nanoLinenTex ? cloneNanoTex(nanoLinenTex, 2.8, 2.8) : createLinenMannequinTexture();
  const linenMat = new THREE.MeshStandardMaterial({
    map: linenTex,
    color: nanoLinenTex ? '#F5EFE3' : '#FFFFFF',
    bumpMap: linenTex,
    bumpScale: 0.0022,
    roughness: 0.92,
    metalness: 0.0,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#AEB4BE',
    metalness: 0.85,
    roughness: 0.24,
  });

  if (mode === 'head') {
    const pts = [
      new THREE.Vector2(0.0, -0.58),
      new THREE.Vector2(0.145, -0.58),
      new THREE.Vector2(0.155, -0.33),
      new THREE.Vector2(0.28, -0.18),
      new THREE.Vector2(0.312, 0.05),
      new THREE.Vector2(0.292, 0.24),
      new THREE.Vector2(0.185, 0.385),
      new THREE.Vector2(0.0, 0.425),
    ];
    const headGeo = new THREE.LatheGeometry(pts, 48);
    const headMesh = new THREE.Mesh(headGeo, linenMat);
    headMesh.receiveShadow = true;
    headMesh.castShadow = true;
    group.add(headMesh);

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.185, 0.036, 32), metalMat);
    flange.position.y = -0.598;
    const neckRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 20), metalMat);
    neckRod.position.y = -0.81;
    neckRod.castShadow = true;
    group.add(flange, neckRod);
    return group;
  }

  // Maniquí sastre torso + cuello + tapa metálica superior (fiel a estudio 3D)
  const wS = Math.max(0.76, Math.min(1.24, widthScale));
  const hS = Math.max(0.76, Math.min(1.22, heightScale));

  const torsoPts = [
    new THREE.Vector2(0.0, -0.77 * hS),
    new THREE.Vector2(0.308 * wS, -0.77 * hS),
    new THREE.Vector2(0.318 * wS, -0.58 * hS),
    new THREE.Vector2(0.296 * wS, -0.22 * hS),
    new THREE.Vector2(0.344 * wS, 0.14 * hS),
    new THREE.Vector2(0.332 * wS, 0.36 * hS),
    new THREE.Vector2(0.236 * wS, 0.49 * hS),
    new THREE.Vector2(0.144 * wS, 0.56 * hS),
    new THREE.Vector2(0.128 * wS, 0.77 * hS),
    new THREE.Vector2(0.0, 0.78 * hS),
  ];
  const bustGeo = new THREE.LatheGeometry(torsoPts, 48);
  bustGeo.scale(1, 1, 0.55);
  const bustMesh = new THREE.Mesh(bustGeo, linenMat);
  bustMesh.receiveShadow = true;
  bustMesh.castShadow = true;
  group.add(bustMesh);

  // Tapa metálica y perilla torneada clásica de maniquí sastre (estilo estudio editorial)
  const capGeo = new THREE.CylinderGeometry(0.118 * wS, 0.126 * wS, 0.028, 36);
  capGeo.scale(1, 1, 0.72);
  const capMesh = new THREE.Mesh(capGeo, metalMat);
  capMesh.position.y = 0.786 * hS;
  capMesh.castShadow = true;
  group.add(capMesh);

  const finialPts = [
    new THREE.Vector2(0.0, 0.796 * hS),
    new THREE.Vector2(0.056, 0.798 * hS),
    new THREE.Vector2(0.052, 0.818 * hS),
    new THREE.Vector2(0.02, 0.832 * hS),
    new THREE.Vector2(0.016, 0.864 * hS),
    new THREE.Vector2(0.036, 0.886 * hS),
    new THREE.Vector2(0.038, 0.912 * hS),
    new THREE.Vector2(0.02, 0.934 * hS),
    new THREE.Vector2(0.0, 0.942 * hS),
  ];
  const finialMesh = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 28), metalMat);
  finialMesh.castShadow = true;
  group.add(finialMesh);

  // Brida inferior y mástil metálico de maniquí sastre visible debajo de poncho/bolero y en giros 360°
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.035, 24), metalMat);
  flange.position.y = -0.775 * hS;
  const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.62, 20), metalMat);
  standRod.position.y = -0.77 * hS - 0.31;
  standRod.castShadow = true;
  group.add(flange, standRod);

  return group;
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

// Spline cúbica C2 suave sin escalones horizontales ni mesetas en los hombros
function sampleSmoothCurve(v: number, pts: [number, number][]): number {
  const n = pts.length;
  if (v <= pts[0][0]) return pts[0][1];
  if (v >= pts[n - 1][0]) return pts[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    const [v0, y0] = pts[i];
    const [v1, y1] = pts[i + 1];
    if (v >= v0 && v <= v1) {
      const h = Math.max(1e-5, v1 - v0);
      const t = (v - v0) / h;
      const m0 =
        i > 0
          ? ((y1 - pts[i - 1][1]) / Math.max(1e-5, v1 - pts[i - 1][0])) * h
          : (y1 - y0);
      const m1 =
        i < n - 2
          ? ((pts[i + 2][1] - y0) / Math.max(1e-5, pts[i + 2][0] - v0)) * h
          : (y1 - y0);
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
    }
  }
  return pts[n - 1][1];
}

interface TorsoParams {
  type: string;
  wScale: number;
  hScale: number;
  effW: number;
  effH: number;
  topY: number;
  botY: number;
  isVest: boolean;
  isPoncho: boolean;
  isCropped: boolean;
  isBolero: boolean;
  isTunic: boolean;
  isOversized: boolean;
  isOpen: boolean;
  isV: boolean;
  isBoat: boolean;
  isPolo: boolean;
}

function getTorsoParams(type: string, wScale: number, hScale: number): TorsoParams {
  const isVest = type === 'vest';
  const isPoncho = type === 'poncho';
  const isCropped = type === 'cropped';
  const isBolero = type === 'bolero';
  const isTunic = type === 'tunic';
  const isOversized = type === 'oversized';
  const isOpen = type === 'cardigan' || type === 'shawl' || isBolero;
  const isV = type === 'vneck' || isOpen;
  const isBoat = type === 'boatneck';
  const isPolo = type === 'polo';
  const effW = wScale * (isOversized ? 1.1 : 1.0);
  const effH = hScale;
  const topY = 0.565 * effH;
  const botY = isBolero
    ? -0.14 * effH
    : isCropped
      ? -0.32 * effH
      : isTunic
        ? -0.78 * effH
        : isPoncho
          ? -0.54 * effH
          : -0.585 * effH;
  return {
    type,
    wScale,
    hScale,
    effW,
    effH,
    topY,
    botY,
    isVest,
    isPoncho,
    isCropped,
    isBolero,
    isTunic,
    isOversized,
    isOpen,
    isV,
    isBoat,
    isPolo,
  };
}

function mannequinRadiiAtY(y: number, wScale: number, hScale: number): { mRx: number; mRz: number } {
  const wS = Math.max(0.76, Math.min(1.24, wScale));
  const hS = Math.max(0.76, Math.min(1.22, hScale));
  const segs: [number, number][] = [
    [-0.77 * hS, 0.308 * wS],
    [-0.58 * hS, 0.318 * wS],
    [-0.22 * hS, 0.296 * wS],
    [0.14 * hS, 0.344 * wS],
    [0.36 * hS, 0.332 * wS],
    [0.49 * hS, 0.236 * wS],
    [0.56 * hS, 0.144 * wS],
    [0.77 * hS, 0.128 * wS],
  ];
  let mRx = segs[0][1];
  if (y <= segs[0][0]) mRx = segs[0][1];
  else if (y >= segs[segs.length - 1][0]) mRx = segs[segs.length - 1][1];
  else {
    for (let i = 0; i < segs.length - 1; i++) {
      const [y0, r0] = segs[i];
      const [y1, r1] = segs[i + 1];
      if (y >= y0 && y <= y1) {
        const t = (y - y0) / Math.max(1e-5, y1 - y0);
        mRx = r0 + (r1 - r0) * t;
        break;
      }
    }
  }
  return { mRx, mRz: mRx * 0.55 };
}

function torsoDepthAtYNorm(yNorm: number, effW: number, isPoncho: boolean, isTunic: boolean): number {
  if (isPoncho) {
    return (
      sampleSmoothCurve(yNorm, [
        [0.0, 0.118],
        [0.18, 0.215],
        [0.42, 0.265],
        [0.72, 0.308],
        [1.0, 0.335],
      ]) * effW
    );
  }
  // Profundidad lateral anatómica estilizada (~15% más esbelta estilo catálogo sastre)
  const baseZ = sampleSmoothCurve(yNorm, [
    [0.0, 0.102],
    [0.12, 0.16],
    [0.24, 0.194],
    [0.42, 0.204],
    [0.66, 0.178],
    [0.89, isTunic ? 0.196 : 0.18],
    [1.0, isTunic ? 0.19 : 0.176],
  ]);
  return baseZ * effW;
}

function boleroOpenHalfAngleAtV(v: number): number {
  // Transición curva continua del escote y abertura frontal paralela (~6.4 cm) hasta la pretina
  const approxRx = sampleSmoothCurve(v, [
    [0.0, 0.168],
    [0.12, 0.288],
    [0.24, 0.36],
    [0.4, 0.37],
    [0.65, 0.336],
    [0.89, 0.338],
    [1.0, 0.336],
  ]);
  const halfGap = v <= 0.56 ? 0.092 - 0.058 * smoothstep01(v / 0.56) : 0.034;
  return Math.asin(Math.min(0.62, halfGap / Math.max(0.14, approxRx)));
}

function evalTorsoPoint(p: TorsoParams, theta: number, v: number): THREE.Vector3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  let rx: number;
  if (p.isPoncho) {
    // Capa poncho natural: se amolda suavemente sobre hombros antes de caer fluida con pliegues verticales
    rx =
      sampleSmoothCurve(v, [
        [0.0, 0.168],
        [0.16, 0.348],
        [0.36, 0.436],
        [0.68, 0.478],
        [1.0, 0.512],
      ]) * p.effW;
  } else {
    const neckRx = p.isBoat ? 0.222 : p.type === 'turtleneck' || p.type === 'halfzip' ? 0.156 : 0.168;
    const baseRx = p.isVest
      ? sampleSmoothCurve(v, [
          [0.0, neckRx],
          [0.12, 0.276],
          [0.24, 0.334],
          [0.42, 0.372],
          [0.65, 0.348],
          [0.89, 0.356],
          [1.0, 0.356],
        ])
      : p.isOversized
        ? sampleSmoothCurve(v, [
            [0.0, neckRx],
            [0.14, 0.328],
            [0.28, 0.402],
            [0.45, 0.398],
            [0.68, 0.366],
            [0.89, 0.372],
            [1.0, 0.368],
          ])
        : sampleSmoothCurve(v, [
            [0.0, neckRx],
            [0.12, 0.278],
            [0.24, 0.348],
            [0.4, 0.366],
            [0.65, 0.336],
            [0.89, p.isTunic ? 0.366 : 0.338],
            [1.0, p.isTunic ? 0.364 : 0.336],
          ]);
    rx = baseRx * p.effW;
  }

  let yBase: number;
  if (p.isPoncho) {
    // Dobladillo en pico diamante marcado con ondas profundas de capa tejida (sin aspecto de campana rígida)
    const shoulderRoll = Math.sin(Math.min(1, v / 0.26) * Math.PI * 0.5);
    const armSlopeDrop = Math.pow(Math.abs(cosT), 1.35) * 0.068 * p.effH * shoulderRoll;
    const hemRipple = Math.sin(theta * 5 + 0.4) * 0.018 * p.effH + Math.cos(theta * 3 - 0.3) * 0.014 * p.effH;
    const hemAtTheta = -0.24 * p.effH - 0.39 * p.effH * Math.pow(Math.abs(sinT), 0.85) + hemRipple;
    yBase = p.topY + (hemAtTheta - p.topY) * Math.pow(v, 0.96) - armSlopeDrop;
  } else if (p.isOversized && v <= 0.28) {
    // Hombro caído auténtico para Oversize
    yBase = sampleSmoothCurve(v / 0.28, [
      [0.0, p.topY],
      [0.4, 0.478 * p.effH],
      [0.75, 0.398 * p.effH],
      [1.0, 0.338 * p.effH],
    ]);
  } else if (p.isOversized) {
    const shoulderY = 0.338 * p.effH;
    yBase = shoulderY + (p.botY - shoulderY) * ((v - 0.28) / 0.72);
  } else if (v <= 0.24) {
    // Caída de hombro anatómica continua hacia el acromion tangente a la costura de manga
    yBase = sampleSmoothCurve(v / 0.24, [
      [0.0, p.topY],
      [0.35, 0.494 * p.effH],
      [0.72, 0.432 * p.effH],
      [1.0, 0.38 * p.effH],
    ]);
  } else {
    const shoulderY = 0.38 * p.effH;
    const tBelow = (v - 0.24) / 0.76;
    yBase = shoulderY + (p.botY - shoulderY) * tBelow;
  }

  let neckDrop = 0;
  if (p.isPoncho) {
    // Escote redondo con pequeña abertura frontal henley/V como en poncho jacquard real
    const absCos = Math.abs(cosT);
    const slitFactor = sinT > 0 && absCos < 0.22 ? 1 - smoothstep01(absCos / 0.22) : 0;
    neckDrop =
      (sinT > 0 ? 0.036 * p.effH * Math.pow(sinT, 1.5) : 0.014 * p.effH * Math.pow(-sinT, 1.4)) +
      0.125 * p.effH * slitFactor;
  } else if (p.isBolero) {
    neckDrop = sinT < 0 ? 0.02 * p.effH * Math.pow(-sinT, 1.35) : 0.018 * p.effH * Math.pow(sinT, 1.3);
  } else if (p.isBoat) {
    neckDrop = 0.036 * p.effH * Math.pow(Math.abs(sinT), 1.35);
  } else if (sinT > 0) {
    if (p.isV) {
      const vDepth = (p.isOpen ? 0.325 : 0.28) * p.effH;
      const absCos = Math.abs(cosT);
      const tV = (Math.hypot(absCos, 0.045) - 0.045) / (Math.hypot(1, 0.045) - 0.045);
      neckDrop = vDepth * (1 - tV);
    } else if (p.isPolo) {
      neckDrop = 0.095 * p.effH * Math.pow(sinT, 1.6);
    } else if (p.type === 'turtleneck' || p.type === 'halfzip') {
      neckDrop = 0.015 * p.effH * Math.pow(sinT, 1.4);
    } else if (p.type === 'hoodie') {
      neckDrop = 0.096 * p.effH * Math.pow(sinT, 1.45);
    } else {
      neckDrop = 0.082 * p.effH * Math.pow(sinT, 1.6);
    }
  } else {
    neckDrop = 0.022 * p.effH * Math.pow(-sinT, 1.35);
  }

  const blendWeight = 1 - smoothstep01(v / 0.58);
  let y = yBase - neckDrop * blendWeight;

  const yAnatNorm = Math.max(0, Math.min(1, (p.topY - y) / Math.max(0.2, p.topY - -0.585 * p.effH)));
  let rz = torsoDepthAtYNorm(p.isPoncho ? v : yAnatNorm, p.effW, p.isPoncho, p.isTunic);
  if (!p.isPoncho && v > 0.9) {
    rz *= 1 - smoothstep01((v - 0.9) / 0.1) * 0.025;
  }

  const midEnv = Math.sin(v * Math.PI) * Math.min(1, v / 0.18) * (p.isPoncho ? 1 : 1 - smoothstep01((v - 0.88) / 0.08));
  const absCos = Math.abs(cosT);
  const lateralEnv = smoothstep01((absCos - 0.52) / 0.48);

  // Pliegues asimétricos profundos sobre pretina + arrugas de gravedad en cintura/axilas (estándar fotográfico)
  let blouseRadial = 0;
  if (!p.isPoncho && !p.isBolero && v > 0.68 && v < 0.96) {
    const blouseT = (v - 0.68) / 0.28;
    const blouseEnv = Math.sin(Math.max(0, Math.min(1, blouseT)) * Math.PI);
    const diagFold =
      Math.sin(theta * 5 + v * 11 + 0.65) * 0.0052 +
      Math.cos(theta * 3 - v * 14 + 0.4) * 0.0036;
    blouseRadial = (0.0068 * p.effW * Math.pow(blouseEnv, 0.85) + diagFold) * blouseEnv;
    y -= 0.0065 * p.effH * blouseEnv;
  }

  // Pliegues orgánicos asimétricos en axilas/pecho + pliegues verticales profundos de capa en poncho
  const armpitCrease =
    !p.isPoncho && v > 0.2 && v < 0.56
      ? (Math.sin(y * 32 + sinT * 3.8 + cosT * 1.4) * 0.0065 + Math.cos(y * 19 - theta * 2.2) * 0.0032) *
        lateralEnv *
        Math.sin(((v - 0.2) / 0.36) * Math.PI)
      : 0;
  const approxX = -cosT * rx;
  const approxZ = sinT * rz;
  const fbmWave = fbm3D(approxX * 4.2 + 0.7, y * 5.2, approxZ * 4.2 - 0.4) * 0.0072 * midEnv;

  const ponchoFoldEnv = smoothstep01((v - 0.16) / 0.72);
  const drapeWave = p.isPoncho
    ? (Math.sin(theta * 5 + 0.4) * 0.046 + Math.cos(theta * 3 - v * 1.3 + 0.6) * 0.036 + Math.sin(theta * 8 - 0.45) * 0.022) *
      ponchoFoldEnv
    : (Math.sin(theta * 5 + v * 2.6 + 0.5) * 0.0054 + Math.cos(theta * 3 - v * 3.4 - 0.3) * 0.0036) * midEnv +
      armpitCrease +
      fbmWave;

  let x = -cosT * (rx + drapeWave + blouseRadial);
  let z = sinT * (rz + drapeWave * 0.65 + blouseRadial * 0.8);

  // Garantiza holgura continua C∞ fuera del maniquí sin escalones ni cortes
  if (y <= 0.578 * p.hScale) {
    const { mRx, mRz } = mannequinRadiiAtY(y, p.wScale, p.hScale);
    const d = Math.hypot(x / Math.max(0.05, mRx), z / Math.max(0.04, mRz));
    if (d > 1e-4) {
      const targetFloor = 1.07;
      const k = 0.04;
      const dSmooth = 0.5 * (d + targetFloor + Math.sqrt((d - targetFloor) * (d - targetFloor) + k * k));
      if (dSmooth > d) {
        const s = dSmooth / d;
        x *= s;
        z *= s;
      }
    }
  }

  return new THREE.Vector3(x, y, z);
}

function evalTorsoFrontZAtY(p: TorsoParams, yTarget: number): number {
  const vApprox = Math.max(0, Math.min(1, (p.topY - yTarget) / Math.max(0.15, p.topY - p.botY)));
  return evalTorsoPoint(p, Math.PI * 0.5, vApprox).z;
}

// Geometría paramétrica unificada de alta subdivisión con sombreado AO de uniones en cuello, pretina y bordes
function buildTorsoGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 112;
  const segV = 88;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const totalSpanY = Math.max(0.2, p.topY - p.botY);

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const openHalf = p.isBolero ? boleroOpenHalfAngleAtV(v) : 0;
    const thetaStart = p.isBolero ? Math.PI * 0.5 + openHalf : 0;
    const thetaSpan = p.isBolero ? Math.PI * 2 - 2 * openHalf : Math.PI * 2;
    const neckJoinAo = v < 0.048 ? 0.8 + 0.2 * smoothstep01(v / 0.048) : 1.0;
    const waistJoinAo = !p.isPoncho && v > 0.94 ? 0.84 + 0.16 * (1 - smoothstep01((v - 0.94) / 0.06)) : 1.0;

    for (let iu = 0; iu <= segU; iu++) {
      const uRaw = iu / segU;
      const theta = thetaStart + uRaw * thetaSpan;
      const uTex = theta / (Math.PI * 2);
      const pt = evalTorsoPoint(p, theta, v);
      positions.push(pt.x, pt.y, pt.z);
      const uvY = Math.max(0.002, Math.min(0.998, 1 - (p.topY - pt.y) / totalSpanY));
      uvs.push(uTex, uvY);

      let edgeAo = neckJoinAo * waistJoinAo;
      if (p.isBolero) {
        const edgeDist = Math.min(uRaw, 1 - uRaw);
        if (edgeDist < 0.05) {
          edgeAo *= 0.82 + 0.18 * smoothstep01(edgeDist / 0.05);
        }
      } else if (p.isPoncho && v > 0.16) {
        const pleatWave =
          Math.sin(theta * 5 + 0.4) * 0.46 + Math.cos(theta * 3 - v * 1.3 + 0.6) * 0.36 + Math.sin(theta * 8 - 0.45) * 0.22;
        const valleyAo = pleatWave < 0 ? Math.max(0.84, 1 + pleatWave * 0.18 * smoothstep01((v - 0.16) / 0.7)) : 1.0;
        const slitFactor = Math.sin(theta) > 0.75 && Math.abs(Math.cos(theta)) < 0.22 && v < 0.14 ? 0.84 : 1.0;
        edgeAo *= valleyAo * slitFactor;
      }
      colors.push(edgeAo, edgeAo, edgeAo);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (!p.isBolero) {
    // Suelda normales en costura lateral u=0 / u=1
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let iv = 0; iv <= segV; iv++) {
      const i0 = iv * (segU + 1);
      const iLast = i0 + segU;
      const nx = normAttr.getX(i0) + normAttr.getX(iLast);
      const ny = normAttr.getY(i0) + normAttr.getY(iLast);
      const nz = normAttr.getZ(i0) + normAttr.getZ(iLast);
      const len = Math.hypot(nx, ny, nz) || 1;
      normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      normAttr.setXYZ(iLast, nx / len, ny / len, nz / len);
    }
    normAttr.needsUpdate = true;
  }
  return geo;
}

// Banda plana mullida con borde remallado, crestas suaves y sombreado AO en ambos cantos de unión
function buildContouredRibStrip(
  points: THREE.Vector3[],
  normals: THREE.Vector3[],
  width: number,
  thickness: number,
  closed: boolean
): THREE.BufferGeometry {
  const n = points.length;
  const hw = width * 0.5;
  const hd = thickness * 0.5;
  const profile: [number, number, number][] = [
    [hw, -hd * 0.14, 0.87],
    [hw * 0.91, hd * 0.74, 0.94],
    [hw * 0.64, hd * 0.98, 1.0],
    [0, hd * 1.04, 1.0],
    [-hw * 0.64, hd * 0.98, 1.0],
    [-hw * 0.91, hd * 0.74, 0.94],
    [-hw, -hd * 0.14, 0.87],
    [-hw * 0.86, -hd * 0.86, 0.85],
    [hw * 0.86, -hd * 0.86, 0.85],
  ];
  const pLen = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const ringCount = closed ? n + 1 : n;
  let accumLen = 0;

  for (let i = 0; i < ringCount; i++) {
    const idx = i % n;
    const prevIdx = closed ? (idx - 1 + n) % n : Math.max(0, idx - 1);
    const nextIdx = closed ? (idx + 1) % n : Math.min(n - 1, idx + 1);

    const P = points[idx];
    if (i > 0) {
      const PPrev = points[(i - 1) % n];
      accumLen += P.distanceTo(PPrev);
    }

    const N = normals[idx].clone().normalize();
    const T = points[nextIdx].clone().sub(points[prevIdx]);
    if (T.lengthSq() < 1e-8) T.set(0, -1, 0);
    T.normalize();
    const W = new THREE.Vector3().crossVectors(N, T);
    if (W.lengthSq() < 1e-8) W.set(1, 0, 0);
    W.normalize();

    const uAlong = accumLen * 1.12;
    for (let k = 0; k <= pLen; k++) {
      const [pw, pn, ao] = profile[k % pLen];
      const vx = P.x + W.x * pw + N.x * pn;
      const vy = P.y + W.y * pw + N.y * pn;
      const vz = P.z + W.z * pw + N.z * pn;
      positions.push(vx, vy, vz);
      uvs.push(uAlong, k / pLen);
      colors.push(ao, ao, ao);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let k = 0; k < pLen; k++) {
      const a = i * (pLen + 1) + k;
      const b = a + 1;
      const c = (i + 1) * (pLen + 1) + k;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Cuello redondo toroidal de doble vuelta con surco de remallado al torso y reborde interior ajustado al maniquí
function buildRolledCrewCollar(
  p: TorsoParams,
  rxProf: number,
  ryProf: number,
  liftY: number,
  inwardPull = 0.011
): THREE.BufferGeometry {
  const segU = 92;
  const segP = 22;
  const pos: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];

  let accumLen = 0;
  let prevP: THREE.Vector3 | null = null;
  for (let iu = 0; iu <= segU; iu++) {
    const theta = (iu / segU) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const edgePt = evalTorsoPoint(p, theta, 0);
    edgePt.x += cosT * inwardPull;
    edgePt.z -= sinT * inwardPull * 0.78;
    edgePt.y += liftY;
    if (prevP) accumLen += edgePt.distanceTo(prevP);
    prevP = edgePt.clone();

    const radialOut = new THREE.Vector3(-cosT, 0, sinT).normalize();
    const tiltIn = new THREE.Vector3(cosT * 0.42, 0.91, -sinT * 0.42).normalize();

    for (let ip = 0; ip <= segP; ip++) {
      const k = ip / segP;
      const phi = k * Math.PI * 2;
      // Esculpido ovalado más mullido en el canto exterior y firme en el labio superior
      const bellyBoost = Math.cos(phi) > 0 ? 1.12 : 0.88;
      const cr = Math.cos(phi) * rxProf * bellyBoost;
      const cy = Math.sin(phi) * ryProf * (Math.sin(phi) < 0 ? 0.82 : 1.06);
      const vx = edgePt.x + radialOut.x * cr + tiltIn.x * cy;
      const vy = edgePt.y + radialOut.y * cr + tiltIn.y * cy;
      const vz = edgePt.z + radialOut.z * cr + tiltIn.z * cy;
      pos.push(vx, vy, vz);
      uvs.push(accumLen * 1.18, k);
      // Sombrea el surco inferior de unión hombro-cuello (phi ~ -PI/4) y la cara interna hacia el maniquí
      const outerSeamDist = Math.abs(Math.sin(phi * 0.5 + Math.PI * 0.22));
      const innerFace = Math.cos(phi) < 0 ? 0.82 : 1.0;
      const seamGroove = 0.78 + 0.22 * smoothstep01(outerSeamDist / 0.65);
      const ao = Math.min(innerFace, seamGroove);
      colors.push(ao, ao, ao);
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let ip = 0; ip < segP; ip++) {
      const a = iu * (segP + 1) + ip;
      const b = a + 1;
      const c = (iu + 1) * (segP + 1) + ip;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Capucha tejida de doble capa con cruce frontal suave en garganta, borde enrollado y sombra interna profunda
function buildFoldedHoodGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 68;
  const segV = 38;
  const pos: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const { effW, effH } = p;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    let hoodReach: number;
    let hoodThick: number;
    if (v <= 0.36) {
      const tIn = v / 0.36;
      hoodReach = Math.sin(tIn * Math.PI * 0.5);
      hoodThick = -0.004 * (1 - tIn);
    } else if (v <= 0.58) {
      const tRim = (v - 0.36) / 0.22;
      hoodReach = 1.0 + Math.sin(tRim * Math.PI) * 0.085;
      hoodThick = 0.046 * tRim;
    } else {
      const tOut = (v - 0.58) / 0.42;
      hoodReach = 1.0 - tOut * 0.07;
      hoodThick = 0.046 - tOut * 0.028;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = 0.5 * Math.PI + u * 2.0 * Math.PI;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const frontAmt = Math.pow(Math.max(0, sinT), 1.35);
      const backAmt = Math.pow(smoothstep01((-sinT + 0.55) / 1.55), 1.12);
      const sideBell = Math.sin(u * Math.PI);
      const sideShoulder = Math.pow(sideBell, 0.78) * (1 - frontAmt * 0.58);
      const basePt = evalTorsoPoint(p, theta, 0);

      const hoodCascadeFrac = smoothstep01((v - 0.16) / 0.72);
      const outerRelaxDrop = v > 0.58 ? ((v - 0.58) / 0.42) * 0.028 * effH * (1 - backAmt * 0.4) : 0;
      const spreadOut =
        hoodReach * (0.072 * effW * sideShoulder + 0.095 * effW * backAmt * (0.45 + 0.55 * hoodCascadeFrac) + 0.024 * effW * frontAmt);
      const cuffRise =
        hoodReach * (0.048 * effH * (0.35 + 0.65 * sideShoulder) + 0.088 * effH * backAmt * (1 - hoodCascadeFrac * 0.72));
      const backCascade = hoodReach * backAmt * 0.24 * effH * hoodCascadeFrac;
      const frontTaperDrop = frontAmt * hoodReach * 0.014 * effH;

      const crownCrease = Math.cos((u - 0.5) * Math.PI * 2.4) * 0.015 * backAmt * hoodReach;
      const backBulgeZ = hoodReach * backAmt * (0.075 + 0.135 * hoodCascadeFrac) * effW + crownCrease;
      const throatOverlap = frontAmt > 0.65 ? (frontAmt - 0.65) * 0.022 * hoodReach : 0;
      const frontBrimZ = hoodReach * (1 - backAmt) * 0.042 * effW + throatOverlap;

      const nOutX = -cosT * (0.38 + 0.44 * backAmt);
      const nOutY = 0.44 + 0.2 * (1 - hoodCascadeFrac);
      const nOutZ = sinT * 0.75;
      const nLen = Math.hypot(nOutX, nOutY, nOutZ) || 1;

      const x = basePt.x - cosT * spreadOut + (nOutX / nLen) * hoodThick * (0.35 + 0.65 * sideBell);
      const y = basePt.y + 0.004 + cuffRise - backCascade - frontTaperDrop - outerRelaxDrop + (nOutY / nLen) * hoodThick * 0.55;
      let z = basePt.z + frontBrimZ - backBulgeZ + (nOutZ / nLen) * hoodThick;
      if (backAmt > 0.32 && v > 0.22) {
        z = Math.min(z, -0.156 * effW - backAmt * (0.045 + 0.09 * hoodCascadeFrac) * effW * hoodReach);
      }

      pos.push(x, y, z);
      uvs.push(u * 1.4, (v <= 0.5 ? v * 2 : 2 - v * 2) * 0.85);
      const innerShadow = v < 0.34 ? 0.74 + 0.26 * (v / 0.34) : v > 0.9 ? 0.82 : 1.0;
      colors.push(innerShadow, innerShadow, innerShadow);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Cuello Chal acolchado y doblado sobre clavículas con sombreado AO en pliegue y solapa
function buildShawlCollarGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 72;
  const segP = 18;
  const pos: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const { effW, effH } = p;

  let accumLen = 0;
  let prevP: THREE.Vector3 | null = null;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const theta = 0.5 * Math.PI + u * 2.0 * Math.PI;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const base = evalTorsoPoint(p, theta, 0);
    base.x += cosT * 0.013 * (1 - Math.max(0, sinT));
    base.z -= sinT * 0.005 * (1 - Math.max(0, sinT));
    if (prevP) accumLen += base.distanceTo(prevP);
    prevP = base.clone();

    const backMix = smoothstep01((-sinT + 0.45) / 1.45);
    const sideLapel = Math.pow(Math.abs(cosT), 1.05) * smoothstep01((sinT + 0.7) / 1.5);
    const taperFront = Math.min(1, smoothstep01((1 - sinT) / 0.85));
    const collarW = (0.072 + 0.048 * sideLapel + 0.024 * backMix) * Math.min(1.12, effW);
    const rollThick = (0.016 + 0.018 * taperFront) * Math.min(1.12, effW);

    const N =
      sinT >= -0.15
        ? new THREE.Vector3(-cosT * 0.22 * (1 - Math.max(0, sinT) * 0.45), 0.08 + 0.12 * (1 - Math.max(0, sinT)), 0.78 + 0.22 * Math.max(0, sinT)).normalize()
        : new THREE.Vector3(-cosT * 0.42, 0.22, sinT * 0.88).normalize();
    const T = new THREE.Vector3(sinT, -0.15 * cosT, cosT).normalize();
    const W = new THREE.Vector3().crossVectors(N, T).normalize();

    const pCtr = base.clone().addScaledVector(N, 0.004);
    pCtr.y += backMix * 0.006 * effH - sideLapel * 0.006 * effH;

    for (let ip = 0; ip <= segP; ip++) {
      const k = ip / segP;
      const phi = k * Math.PI * 2;
      const wOff = Math.cos(phi) * collarW * 0.5;
      const rollFold = Math.sin(phi) > 0 ? Math.pow(Math.sin(phi), 0.82) : Math.sin(phi) * 0.55;
      const nOff = rollFold * rollThick;
      const vx = pCtr.x + W.x * wOff + N.x * nOff;
      const vy = pCtr.y + W.y * wOff + N.y * nOff;
      const vz = pCtr.z + W.z * wOff + N.z * nOff;
      pos.push(vx, vy, vz);
      uvs.push(accumLen * 1.08, k);
      const lapelAo = Math.sin(phi) < 0 ? 0.82 : 0.88 + 0.12 * Math.sin(phi);
      colors.push(lapelAo, lapelAo, lapelAo);
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let ip = 0; ip < segP; ip++) {
      const a = iu * (segP + 1) + ip;
      const b = a + 1;
      const c = (iu + 1) * (segP + 1) + ip;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Solapa doblada suave apoyada directamente sobre clavículas/hombros para Cuello Polo
function buildPoloCollarGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 48;
  const segV = 16;
  const pos: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const { effW, effH } = p;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const flapAo = v < 0.24 ? 0.78 + 0.22 * (v / 0.24) : 0.96 - ((v - 0.24) / 0.76) * 0.1;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = 0.58 * Math.PI + u * 1.84 * Math.PI;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const base = evalTorsoPoint(p, theta, 0);
      const edgeProx = Math.max(0, 1 - Math.min(u, 1 - u) * 3.8);

      let flapOut: number;
      let liftY: number;
      if (v <= 0.24) {
        const sT = v / 0.24;
        flapOut = sT * 0.006 * effW;
        liftY = sT * 0.028 * effH;
      } else {
        const fT = (v - 0.24) / 0.76;
        flapOut = (0.006 + Math.sin(fT * Math.PI * 0.56) * 0.072) * effW;
        const pointDrop = edgeProx * fT * 0.044 * effH;
        liftY = 0.028 * effH - Math.pow(fT, 0.88) * 0.072 * effH - pointDrop;
      }

      const x = base.x - cosT * flapOut;
      const y = base.y + liftY;
      const z = base.z + sinT * flapOut * 0.92;
      pos.push(x, y, z);
      uvs.push(u * 0.82, v);
      colors.push(flapAo, flapAo, flapAo);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bolsillos parche 3D tejidos con bisel suave, sombra textil natural y puño superior
function buildPatchPocketGroup(
  p: TorsoParams,
  torsoMat: THREE.MeshPhysicalMaterial,
  ribMat: THREE.MeshPhysicalMaterial,
  seamMat?: THREE.MeshPhysicalMaterial
): THREE.Group {
  const grp = new THREE.Group();
  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const fuzzRatio = Math.max(0.1, (state.yarnFuzz ?? yarnProf.fuzz) / 100);
  const pocketMat = cloneWoolMaterial(torsoMat, fuzzRatio, shadeColor(state.zones.body, 32), true, true);
  const totalSpanY = Math.max(0.2, p.topY - p.botY);

  ([-1, 1] as const).forEach((pSide) => {
    const segU = 24;
    const segV = 22;
    const thInner = 0.21;
    const thOuter = 0.44;
    const vTop = 0.76;
    const vBot = 0.95;
    const pos: number[] = [];
    const uvs: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const ty = iv / segV;
      const botRound = ty > 0.76 ? 1 - smoothstep01((ty - 0.76) / 0.24) * 0.14 : 1.0;
      const midTh = (thInner + thOuter) * 0.5;
      const spanTh = (thOuter - thInner) * 0.5 * botRound;
      const vT = vTop + ty * (vBot - vTop);
      const bevelY = 1 - Math.pow(Math.max(0, ty * 2 - 1), 6);
      for (let iu = 0; iu <= segU; iu++) {
        const tx = iu / segU;
        const thOff = midTh + (tx * 2 - 1) * spanTh;
        const theta = Math.PI * 0.5 + pSide * thOff;
        const basePt = evalTorsoPoint(p, theta, vT);
        const nx = -Math.cos(theta) * 0.22;
        const nz = Math.sin(theta) * 0.975;
        const bevelX = 1 - Math.pow(Math.abs(tx * 2 - 1), 4);
        const bevel = bevelX * bevelY;
        const outOffset = 0.0018 + 0.0135 * bevel;
        pos.push(basePt.x + nx * outOffset, basePt.y, basePt.z + nz * outOffset);
        uvs.push(theta / (Math.PI * 2), Math.max(0.002, Math.min(0.998, 1 - (p.topY - basePt.y) / totalSpanY)));
        const topCuffShadow = ty < 0.11 ? 0.89 + 0.11 * (ty / 0.11) : 1.0;
        const aoShade = (0.89 + 0.11 * bevel) * topCuffShadow;
        cols.push(aoShade, aoShade, aoShade);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        if (pSide > 0) {
          idx.push(a, c, b);
          idx.push(b, c, d);
        } else {
          idx.push(a, b, c);
          idx.push(b, d, c);
        }
      }
    }

    const bagGeo = new THREE.BufferGeometry();
    bagGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bagGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    bagGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    bagGeo.setIndex(idx);
    bagGeo.computeVertexNormals();
    const bagMesh = new THREE.Mesh(bagGeo, pocketMat);
    bagMesh.castShadow = true;
    bagMesh.receiveShadow = true;
    grp.add(bagMesh);

    const cuffPts: THREE.Vector3[] = [];
    const cuffNorms: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const tx = pSide > 0 ? k / 12 : 1 - k / 12;
      const th = Math.PI * 0.5 + pSide * (thInner + tx * (thOuter - thInner));
      const pt = evalTorsoPoint(p, th, vTop);
      const N = new THREE.Vector3(-Math.cos(th) * 0.22, 0.04, Math.sin(th) * 0.97).normalize();
      const endDrop = Math.sin((k / 12) * Math.PI);
      pt.addScaledVector(N, 0.0045 + 0.0065 * endDrop);
      cuffPts.push(pt);
      cuffNorms.push(N);
    }
    const topCuffMesh = new THREE.Mesh(
      buildContouredRibStrip(cuffPts, cuffNorms, 0.019 * Math.min(1.12, p.effW), 0.0115, false),
      seamMat ? cloneWoolMaterial(seamMat, fuzzRatio, shadeColor(state.zones.body, 28), false, true) : ribMat
    );
    topCuffMesh.castShadow = true;
    topCuffMesh.receiveShadow = true;
    grp.add(topCuffMesh);
  });

  return grp;
}

// Bolsillo canguro trapezoidal ancho (~45° diagonales estilo Image 8) con bisel tejido natural y sombra suave en costuras
function buildContouredPocketGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 32;
  const segV = 22;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  const totalSpanY = Math.max(0.2, p.topY - p.botY);

  for (let iv = 0; iv <= segV; iv++) {
    const ty = iv / segV;
    const vTorso = 0.65 + ty * 0.335;
    const slantT = Math.min(1, ty / 0.74);
    const halfSpan = (0.142 + slantT * 0.106) * Math.PI;
    for (let iu = 0; iu <= segU; iu++) {
      const tx = iu / segU;
      const theta = Math.PI * 0.5 - halfSpan + tx * halfSpan * 2;
      const basePt = evalTorsoPoint(p, theta, vTorso);
      const nx = -Math.cos(theta) * 0.22;
      const nz = Math.sin(theta) * 0.975;
      const seamY = smoothstep01(ty / 0.11) * (1 - smoothstep01((ty - 0.89) / 0.11));
      const seamX = Math.sin(tx * Math.PI);
      const outOffset = 0.0022 + 0.0115 * seamY * (0.45 + 0.55 * seamX);
      pos.push(basePt.x + nx * outOffset, basePt.y, basePt.z + nz * outOffset);
      uvs.push(theta / (Math.PI * 2), Math.max(0.002, Math.min(0.998, 1 - (p.topY - basePt.y) / totalSpanY)));
      const aoTopEdge = ty < 0.12 ? 0.88 + 0.12 * smoothstep01(ty / 0.12) : 1.0;
      const aoBotEdge = ty > 0.88 ? 0.9 + 0.1 * (1 - smoothstep01((ty - 0.88) / 0.12)) : 1.0;
      const aoSide = 0.92 + 0.08 * Math.sin(tx * Math.PI);
      const aoShade = aoTopEdge * aoBotEdge * aoSide;
      cols.push(aoShade, aoShade, aoShade);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildTubeSleeve(
  side: -1 | 1,
  wScale: number,
  hScale: number,
  type: string,
  isOversized: boolean
): { sleeveGeo: THREE.BufferGeometry; cuffGeo: THREE.BufferGeometry } {
  const effW = wScale * (isOversized ? 1.1 : 1.0);
  const effH = hScale;
  const isBolero = type === 'bolero';
  const isCropped = type === 'cropped';

  const bicepR = isOversized ? 0.114 : 0.098;
  const wristR = isOversized ? 0.082 : isBolero ? 0.068 : 0.073;

  const rootX = side * (isOversized ? 0.232 : 0.218) * effW;
  const rootY = (isOversized ? 0.265 : 0.322) * effH;
  const shX = side * (isOversized ? 0.354 : 0.32) * effW;
  const shY = (isOversized ? 0.244 : 0.282) * effH;
  const midX = side * ((isOversized ? 0.366 : 0.332) * effW + bicepR * 0.64);
  const midY = (isBolero ? -0.07 : -0.115) * effH;
  const endX = side * ((isOversized ? 0.362 : 0.328) * effW + wristR * 0.84);
  const endY = (isBolero ? -0.48 : isCropped ? -0.41 : -0.574) * effH;

  // Trayectoria natural sastre pegada al costado con antebrazo levemente hacia adelante
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(rootX, rootY, -0.012),
    new THREE.Vector3(shX, shY, -0.01),
    new THREE.Vector3(midX, midY, 0.02),
    new THREE.Vector3(endX, endY, 0.044),
  ]);

  const cuffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(endX, endY + 0.012, 0.044),
    new THREE.Vector3(endX + side * 0.001, endY - (isBolero ? 0.082 : 0.088), 0.048),
  ]);

  const refFront = new THREE.Vector3(0, 0, 1);
  const makeTaperedTube = (c: THREE.CatmullRomCurve3, segs: number, rStart: number, rEnd: number, tuckCap: boolean) => {
    const radSegs = tuckCap ? 44 : 24;
    const pos: number[] = [];
    const uv: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const P = c.getPointAt(t);
      const T = c.getTangentAt(t).normalize();
      const N = new THREE.Vector3().crossVectors(T, refFront);
      if (N.lengthSq() < 1e-6) N.set(1, 0, 0);
      N.normalize();
      const B = new THREE.Vector3().crossVectors(T, N).normalize();
      const capFactor = tuckCap && t < 0.16 ? 0.82 + smoothstep01(t / 0.16) * 0.18 : 1.0;

      const endFade = 1 - smoothstep01((t - 0.94) / 0.06);
      const armpitEnv = tuckCap ? Math.exp(-Math.pow((t - 0.22) / 0.1, 2)) : 0;
      const elbowEnv = tuckCap ? Math.exp(-Math.pow((t - 0.56) / 0.14, 2)) : 0;
      const cuffEnv = tuckCap ? Math.exp(-Math.pow((t - 0.87) / 0.07, 2)) * endFade : 0;
      const gravitySlack = tuckCap ? Math.sin(t * Math.PI) * 0.003 * endFade : 0;
      const armholeShadow = tuckCap && t < 0.22 ? 0.84 + 0.16 * smoothstep01(t / 0.22) : 1.0;
      const cuffJoinShadow = tuckCap && t > 0.93 ? 0.86 + 0.14 * (1 - smoothstep01((t - 0.93) / 0.07)) : 1.0;
      const cuffTopEdge = !tuckCap && t < 0.14 ? 0.82 + 0.18 * (t / 0.14) : 1.0;
      const cuffCastOn = !tuckCap && t > 0.88 ? 0.84 + 0.16 * (1 - (t - 0.88) / 0.12) : 1.0;

      for (let j = 0; j <= radSegs; j++) {
        const phi = (j / radSegs) * Math.PI * 2;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const radX = cosP * N.x + sinP * B.x;
        const innerSide = Math.max(0, -side * radX);
        const fbm = tuckCap ? fbm3D(P.x * 6.5 + cosP * 0.7, P.y * 7.2 + t * 2.2, P.z * 6.5 + sinP * 0.7) : 0;
        const elbowWrinkle = Math.sin(t * Math.PI * 10 + fbm * 2.0 + side * 0.5) * 0.0038 * elbowEnv * (0.3 + innerSide * 0.85);
        const armpitWrinkle = Math.sin(t * Math.PI * 9 - phi) * 0.003 * armpitEnv * (0.35 + innerSide * 0.75);
        const cuffStack = (0.0038 + Math.sin(t * Math.PI * 16 + cosP * 0.8) * 0.0026) * cuffEnv;
        const foldRipple = tuckCap ? elbowWrinkle + armpitWrinkle + cuffStack + fbm * 0.0025 * endFade : 0;
        const castRoll = !tuckCap && t > 0.9 ? 1.015 * Math.sin(((t - 0.9) / 0.1) * Math.PI) * 0.0024 : 0;

        const rad = ((rStart + (rEnd - rStart) * t) * capFactor + foldRipple + castRoll) * (1 - 0.045 * Math.abs(sinP));
        const vx = P.x + rad * (cosP * N.x + sinP * B.x);
        const vy = P.y + rad * (cosP * N.y + sinP * B.y) - gravitySlack * (1 - Math.abs(sinP) * 0.5);
        const vz = P.z + rad * (cosP * N.z + sinP * B.z);
        pos.push(vx, vy, vz);
        uv.push(j / radSegs, 1 - t);
        const ao = tuckCap ? armholeShadow * cuffJoinShadow * (1 - armpitEnv * innerSide * 0.12) : cuffTopEdge * cuffCastOn;
        cols.push(ao, ao, ao);
      }
    }

    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * (radSegs + 1) + j;
        const b = a + 1;
        const cI = (i + 1) * (radSegs + 1) + j;
        const d = cI + 1;
        idx.push(a, b, cI);
        idx.push(b, d, cI);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();

    // Suelda normales en la costura j=0 / j=radSegs de cada manga
    const nAttr = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i <= segs; i++) {
      const i0 = i * (radSegs + 1);
      const iL = i0 + radSegs;
      const nx = nAttr.getX(i0) + nAttr.getX(iL);
      const ny = nAttr.getY(i0) + nAttr.getY(iL);
      const nz = nAttr.getZ(i0) + nAttr.getZ(iL);
      const len = Math.hypot(nx, ny, nz) || 1;
      nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      nAttr.setXYZ(iL, nx / len, ny / len, nz / len);
    }
    nAttr.needsUpdate = true;
    return g;
  };

  return {
    sleeveGeo: makeTaperedTube(curve, 72, bicepR, wristR, true),
    cuffGeo: makeTaperedTube(cuffCurve, 14, wristR * 0.99, wristR * 0.89, false),
  };
}

// Costura remallada sastre en sisa/hombro al tono del cuerpo sin punteado de intersección
function buildArmholeSeamPiping(p: TorsoParams, side: -1 | 1, mat: THREE.MeshPhysicalMaterial): THREE.Mesh {
  const thBase = side < 0 ? 0 : Math.PI;
  const steps = 48;
  const seamPts: THREE.Vector3[] = [];
  const seamNorms: THREE.Vector3[] = [];
  const vCenter = p.isOversized ? 0.28 : 0.242;
  const vRad = p.isOversized ? 0.142 : 0.132;
  const thSpan = p.isOversized ? 0.245 : 0.275;

  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2;
    const vArm = Math.max(0.085, vCenter - Math.cos(ang) * vRad);
    const thArm = thBase + Math.sin(ang) * thSpan * (1 - 0.2 * Math.max(0, Math.cos(ang)));
    const pt = evalTorsoPoint(p, thArm, vArm);
    const N = new THREE.Vector3(-Math.cos(thArm) * 0.9, Math.max(0, Math.cos(ang)) * 0.42, Math.sin(thArm) * 0.9).normalize();
    // Elevación sutil sobre hombro superior y costado para evitar z-fighting en la unión cuerpo-manga
    const topBoost = Math.max(0, Math.cos(ang)) * 0.0026;
    pt.addScaledVector(N, 0.0038 + topBoost);
    seamPts.push(pt);
    seamNorms.push(N);
  }
  const seamGeo = buildContouredRibStrip(seamPts, seamNorms, 0.0095 * Math.min(1.12, p.effW), 0.0052, true);
  const seamMesh = new THREE.Mesh(seamGeo, mat);
  seamMesh.castShadow = true;
  seamMesh.receiveShadow = true;
  return seamMesh;
}

function build3dButtons(
  type: string,
  effH: number,
  btnHex: string,
  ribHex: string,
  vApexY: number,
  botY: number,
  surfaceFrontZAtY: (y: number) => number
): THREE.Group {
  const grp = new THREE.Group();
  const baseBtnCol = new THREE.Color(btnHex);
  const useHornTex = !!nanoButtonHornTex;
  const btnTexTint = useHornTex ? baseBtnCol.clone().lerp(new THREE.Color('#FFF6E8'), 0.45) : baseBtnCol;

  const threadMat = new THREE.MeshStandardMaterial({
    color: shadeColor(btnHex, -22),
    roughness: 0.88,
  });
  const holeMat = new THREE.MeshStandardMaterial({
    color: shadeColor(btnHex, -52),
    roughness: 0.95,
  });
  const buttonholeMat = new THREE.MeshStandardMaterial({
    color: shadeColor(ribHex, -24),
    roughness: 0.96,
  });
  const buttonholeLipMat = new THREE.MeshStandardMaterial({
    color: shadeColor(ribHex, 8),
    roughness: 0.92,
  });

  let ys: number[];
  if (type === 'polo') {
    ys = [0.38 * effH, 0.3 * effH, 0.22 * effH];
  } else if (type === 'bolero') {
    ys = [0.31 * effH];
  } else {
    const yTopBtn = vApexY - 0.072 * effH;
    const yBotBtn = botY - 0.036;
    ys = [0, 1, 2, 3, 4].map((i) => yTopBtn + ((yBotBtn - yTopBtn) * i) / 4);
  }

  const r = type === 'polo' ? 0.02 : 0.0265;
  // Perfil cóncavo biselado de botón real de asta / olivo con labio exterior pulido
  const cupPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 0.94, 0),
    new THREE.Vector2(r * 1.04, 0.003),
    new THREE.Vector2(r * 0.96, 0.0072),
    new THREE.Vector2(r * 0.75, 0.0078),
    new THREE.Vector2(r * 0.52, 0.0042),
    new THREE.Vector2(0, 0.0035),
  ];
  const cupGeo = new THREE.LatheGeometry(cupPts, 32);
  cupGeo.rotateX(Math.PI * 0.5);
  // Proyección UV planar sobre el disco frontal del botón + sombreado AO cóncavo en el cuenco interior
  const cupPos = cupGeo.getAttribute('position') as THREE.BufferAttribute;
  const cupUv = new Float32Array(cupPos.count * 2);
  const cupCol = new Float32Array(cupPos.count * 3);
  for (let i = 0; i < cupPos.count; i++) {
    const bx = cupPos.getX(i);
    const by = cupPos.getY(i);
    const bz = cupPos.getZ(i);
    cupUv[i * 2] = 0.5 + bx / (r * 2.25);
    cupUv[i * 2 + 1] = 0.5 + by / (r * 2.25);
    const dist = Math.hypot(bx, by) / r;
    const dishAo = bz < 0.0018 ? 0.72 : dist < 0.65 ? 0.84 + 0.16 * (dist / 0.65) : 1.0;
    cupCol[i * 3] = dishAo;
    cupCol[i * 3 + 1] = dishAo;
    cupCol[i * 3 + 2] = dishAo;
  }
  cupGeo.setAttribute('uv', new THREE.BufferAttribute(cupUv, 2));
  cupGeo.setAttribute('color', new THREE.BufferAttribute(cupCol, 3));

  const holeGeo = new THREE.CylinderGeometry(r * 0.095, r * 0.095, 0.0022, 10);
  holeGeo.rotateX(Math.PI * 0.5);

  const holeSpread = r * 0.27;
  const loopCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-holeSpread, holeSpread, 0.0036),
    new THREE.Vector3(0, 0, 0.0074),
    new THREE.Vector3(holeSpread, -holeSpread, 0.0036),
  ]);
  const loopCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(holeSpread, holeSpread, 0.0036),
    new THREE.Vector3(0, 0, 0.0076),
    new THREE.Vector3(-holeSpread, -holeSpread, 0.0036),
  ]);
  const stitchGeo1 = new THREE.TubeGeometry(loopCurve1, 8, Math.max(0.0012, r * 0.068), 6, false);
  const stitchGeo2 = new THREE.TubeGeometry(loopCurve2, 8, Math.max(0.0012, r * 0.068), 6, false);

  ys.forEach((by, btnIdx) => {
    const zPos = surfaceFrontZAtY(by) + 0.0175;
    let hornTex: THREE.Texture | null = null;
    if (useHornTex && nanoButtonHornTex) {
      hornTex = cloneNanoTex(nanoButtonHornTex, 0.85, 0.85);
      hornTex.center.set(0.5, 0.5);
      hornTex.rotation = btnIdx * 1.18 + 0.35;
      hornTex.offset.set((btnIdx % 3) * 0.14, Math.floor(btnIdx / 2) * 0.12);
    }
    const mat = new THREE.MeshPhysicalMaterial({
      color: btnTexTint,
      map: hornTex,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.68,
      clearcoatRoughness: 0.24,
      vertexColors: true,
    });

    // Ojal tejido de doble labio sobre la tapeta debajo de cada botón
    const slitLip = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.24, r * 1.24, 4, 8), buttonholeLipMat);
    slitLip.rotation.z = Math.PI * 0.5;
    slitLip.scale.set(1, 1, 0.22);
    slitLip.position.set(0, by, zPos - 0.0012);
    grp.add(slitLip);

    const slitMesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.12, r * 1.12, 4, 8), buttonholeMat);
    slitMesh.rotation.z = Math.PI * 0.5;
    slitMesh.scale.set(1, 1, 0.25);
    slitMesh.position.set(0, by, zPos - 0.0005);
    grp.add(slitMesh);

    const btnMesh = new THREE.Mesh(cupGeo, mat);
    btnMesh.position.set(0, by, zPos);
    btnMesh.castShadow = true;
    grp.add(btnMesh);

    [
      [-holeSpread, holeSpread],
      [holeSpread, holeSpread],
      [-holeSpread, -holeSpread],
      [holeSpread, -holeSpread],
    ].forEach(([hx, hy]) => {
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(hx, by + hy, zPos + 0.0039);
      grp.add(hole);
    });

    const s1 = new THREE.Mesh(stitchGeo1, threadMat);
    s1.position.set(0, by, zPos);
    const s2 = new THREE.Mesh(stitchGeo2, threadMat);
    s2.position.set(0, by, zPos);
    grp.add(s1, s2);
  });
  return grp;
}

// Suelda normales en costuras cerradas u=0 / u=uSegs para continuidad C1 sin línea vertical
function weldClosedRingNormals(g: THREE.BufferGeometry, rowCount: number, colStride: number) {
  const nAttr = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let r = 0; r <= rowCount; r++) {
    const i0 = r * (colStride + 1);
    const iL = i0 + colStride;
    const nx = nAttr.getX(i0) + nAttr.getX(iL);
    const ny = nAttr.getY(i0) + nAttr.getY(iL);
    const nz = nAttr.getZ(i0) + nAttr.getZ(iL);
    const len = Math.hypot(nx, ny, nz) || 1;
    nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    nAttr.setXYZ(iL, nx / len, ny / len, nz / len);
  }
  nAttr.needsUpdate = true;
}

// Cuello tortuga plegado con arrugas orgánicas y sombreado AO en remallado basal y doblez interior
function buildFoldedTurtleneckGeometry(effW: number, effH: number): THREE.BufferGeometry {
  const prof: [number, number][] = [
    [0.0, 0.19],
    [0.14, 0.17],
    [0.38, 0.168],
    [0.64, 0.179],
    [0.84, 0.175],
    [0.94, 0.159],
    [1.0, 0.14],
  ];
  const yProf: [number, number][] = [
    [0.0, -0.028],
    [0.14, 0.004],
    [0.38, 0.054],
    [0.64, 0.116],
    [0.84, 0.146],
    [0.94, 0.136],
    [1.0, 0.068],
  ];
  const segU = 64;
  const segV = 28;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const baseR = sampleSmoothCurve(v, prof) * effW;
    const baseY = sampleSmoothCurve(v, yProf) * Math.max(0.85, Math.min(1.15, effH));
    const creaseEnv = Math.sin(v * Math.PI) * (v < 0.9 ? 1 : 0.25);
    const joinAo = v < 0.16 ? 0.78 + 0.22 * (v / 0.16) : v > 0.88 ? 0.8 + 0.2 * (1 - (v - 0.88) / 0.12) : 1.0;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = u * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const foldCrease =
        (Math.sin(phi * 5 + v * 7.8 + 0.5) * 0.0042 + Math.cos(phi * 3 - v * 9.5) * 0.0028) * creaseEnv;
      const rimWave = Math.sin(phi * 4 + 0.4) * 0.0038 * Math.pow(smoothstep01((v - 0.45) / 0.4), 0.9);
      const frontSlouch = Math.max(0, cosP) * 0.009 * Math.sin(v * Math.PI * 0.85);
      const rad = baseR + foldCrease;

      const x = rad * sinP;
      const z = rad * 0.76 * cosP;
      const y = baseY + rimWave - frontSlouch;
      pos.push(x, y, z);
      uvs.push(u, v);
      cols.push(joinAo, joinAo, joinAo);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  weldClosedRingNormals(geo, segV, segU);
  return geo;
}

// Manopla / Mitón 3D orgánico sin cápsulas primitivas: palma curvada, fuelle real de pulgar y puño acanalado
function buildMittenMeshGroup(
  side: -1 | 1,
  matBody: THREE.MeshPhysicalMaterial,
  matRib: THREE.MeshPhysicalMaterial
): THREE.Group {
  const mGrp = new THREE.Group();
  const palmSegU = 44;
  const palmSegV = 30;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= palmSegV; iv++) {
    const v = iv / palmSegV; // 0 = punta dedos, 1 = muñeca
    const y = 0.34 - v * 0.5;
    const tipDome = v < 0.28 ? Math.sin((v / 0.28) * Math.PI * 0.5) : 1.0;
    const wristTaper = 1.0 - smoothstep01((v - 0.62) / 0.38) * 0.28;
    const rx = 0.165 * Math.pow(tipDome, 0.72) * wristTaper;
    const rz = 0.088 * Math.pow(tipDome, 0.76) * (1.0 - smoothstep01((v - 0.65) / 0.35) * 0.18);
    const palmArchZ = Math.sin(v * Math.PI) * 0.016;
    const wristCrease = Math.exp(-Math.pow((v - 0.88) / 0.06, 2)) * 0.0055;

    for (let iu = 0; iu <= palmSegU; iu++) {
      const u = iu / palmSegU;
      const th = u * Math.PI * 2;
      const ripple = Math.sin(th * 6 + v * 12) * wristCrease + (v > 0.1 ? fbm3D(Math.cos(th) * 2, v * 5, Math.sin(th) * 2) * 0.0025 : 0);
      const x = Math.cos(th) * (rx + ripple);
      const z = Math.sin(th) * (rz + ripple * 0.6) + palmArchZ * (1 - Math.abs(Math.cos(th)) * 0.4);
      pos.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }
  for (let iv = 0; iv < palmSegV; iv++) {
    for (let iu = 0; iu < palmSegU; iu++) {
      const a = iv * (palmSegU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (palmSegU + 1) + iu;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }
  const palmGeo = new THREE.BufferGeometry();
  palmGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  palmGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  palmGeo.setIndex(idx);
  palmGeo.computeVertexNormals();
  weldClosedRingNormals(palmGeo, palmSegV, palmSegU);
  const palmMesh = new THREE.Mesh(palmGeo, matBody);
  palmMesh.castShadow = true;
  palmMesh.receiveShadow = true;
  mGrp.add(palmMesh);

  // Fuelle anatómico integrado del pulgar emergiendo suavemente desde el costado inferior de la palma
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-side * 0.078, -0.095, 0.018),
    new THREE.Vector3(-side * 0.168, -0.02, 0.036),
    new THREE.Vector3(-side * 0.215, 0.078, 0.046),
  ]);
  const tSegs = 24;
  const tRadSegs = 24;
  const tPos: number[] = [];
  const tUv: number[] = [];
  const tIdx: number[] = [];
  const tFrames = tCurve.computeFrenetFrames(tSegs, false);

  for (let i = 0; i <= tSegs; i++) {
    const t = i / tSegs;
    const P = tCurve.getPointAt(t);
    const N = tFrames.normals[i];
    const B = tFrames.binormals[i];
    const domeTip = t > 0.72 ? Math.pow(Math.max(0.001, 1 - (t - 0.72) / 0.28), 0.56) : 1.0;
    const gussetFlare = t < 0.25 ? 1.18 - (t / 0.25) * 0.18 : 1.0;
    const r = 0.056 * domeTip * gussetFlare;
    for (let j = 0; j <= tRadSegs; j++) {
      const phi = (j / tRadSegs) * Math.PI * 2;
      const vx = P.x + r * (Math.cos(phi) * N.x + Math.sin(phi) * B.x);
      const vy = P.y + r * (Math.cos(phi) * N.y + Math.sin(phi) * B.y);
      const vz = P.z + r * 0.85 * (Math.cos(phi) * N.z + Math.sin(phi) * B.z);
      tPos.push(vx, vy, vz);
      tUv.push(j / tRadSegs, 1 - t);
    }
  }
  for (let i = 0; i < tSegs; i++) {
    for (let j = 0; j < tRadSegs; j++) {
      const a = i * (tRadSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (tRadSegs + 1) + j;
      const d = c + 1;
      tIdx.push(a, b, c);
      tIdx.push(b, d, c);
    }
  }
  const thumbGeo = new THREE.BufferGeometry();
  thumbGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  thumbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  thumbGeo.setIndex(tIdx);
  thumbGeo.computeVertexNormals();
  weldClosedRingNormals(thumbGeo, tSegs, tRadSegs);
  const thumbMesh = new THREE.Mesh(thumbGeo, matBody);
  thumbMesh.castShadow = true;
  thumbMesh.receiveShadow = true;
  mGrp.add(thumbMesh);

  // Puño acanalado ceñido en muñeca con doblez textil inferior
  const cuffPts = [
    new THREE.Vector2(0.095, -0.355),
    new THREE.Vector2(0.118, -0.348),
    new THREE.Vector2(0.112, -0.255),
    new THREE.Vector2(0.12, -0.15),
    new THREE.Vector2(0.098, -0.14),
  ];
  const cuffGeo = new THREE.LatheGeometry(cuffPts, 40);
  cuffGeo.scale(1, 1, 0.66);
  const cuffMesh = new THREE.Mesh(cuffGeo, matRib);
  cuffMesh.castShadow = true;
  cuffMesh.receiveShadow = true;
  mGrp.add(cuffMesh);
  return mGrp;
}

// Calcetín 3D tejido en malla tubular anatómica continua: caña, talón en vueltas cortas y puntera remallada sin esferas
function buildSockMeshGroup(
  side: -1 | 1,
  matBody: THREE.MeshPhysicalMaterial,
  matRib: THREE.MeshPhysicalMaterial
): THREE.Group {
  const sGrp = new THREE.Group();
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.44, -0.02),
    new THREE.Vector3(0, 0.14, -0.02),
    new THREE.Vector3(0, -0.12, -0.036),
    new THREE.Vector3(0, -0.225, 0.095),
    new THREE.Vector3(0, -0.255, 0.285),
    new THREE.Vector3(0, -0.268, 0.445),
  ]);

  const segs = 56;
  const radSegs = 36;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  const rightVec = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const P = spine.getPointAt(t);
    const T = spine.getTangentAt(t).normalize();
    const frontUp = new THREE.Vector3().crossVectors(T, rightVec).normalize();

    const toeTaper = t > 0.84 ? Math.pow(Math.max(0.001, 1 - (t - 0.84) / 0.16), 0.56) : 1.0;
    const legAnkle = t < 0.5 ? 0.132 - Math.sin((t / 0.5) * Math.PI) * 0.014 : 0.122 + Math.sin(((t - 0.5) / 0.34) * Math.PI) * 0.008;
    const footFlatY = 1.0 - smoothstep01((t - 0.55) / 0.4) * 0.28;
    const heelPocket = Math.exp(-Math.pow((t - 0.46) / 0.075, 2));
    const ankleCrease = Math.exp(-Math.pow((t - 0.52) / 0.08, 2)) * 0.0045;

    for (let j = 0; j <= radSegs; j++) {
      const phi = (j / radSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // En frame (rightVec, frontUp): sinP > 0 mira al frente/empeine; sinP < 0 mira atrás/talón
      const rearSide = Math.max(0, -sinP);
      const instepBump = Math.max(0, sinP) * Math.exp(-Math.pow((t - 0.58) / 0.09, 2)) * 0.012;
      const heelExtrude = rearSide * heelPocket * 0.048;
      const rLat = legAnkle * toeTaper;
      const rVert = (legAnkle * footFlatY + heelExtrude + instepBump + Math.sin(t * 28 + cosP) * ankleCrease) * toeTaper;

      const vx = P.x + rightVec.x * (cosP * rLat) + frontUp.x * (sinP * rVert);
      const vy = P.y + rightVec.y * (cosP * rLat) + frontUp.y * (sinP * rVert);
      const vz = P.z + rightVec.z * (cosP * rLat) + frontUp.z * (sinP * rVert);
      pos.push(vx, vy, vz);
      uvs.push(j / radSegs, 1 - t);

      // Sutil sombreado textil natural en talón y puntera remallada
      const zoneShade = 1.0 - heelPocket * rearSide * 0.08 - (t > 0.85 ? (t - 0.85) * 0.35 : 0);
      cols.push(zoneShade, zoneShade, zoneShade);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (radSegs + 1) + j;
      const d = c + 1;
      idx.push(a, b, c);
      idx.push(b, d, c);
    }
  }

  const sockGeo = new THREE.BufferGeometry();
  sockGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sockGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sockGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  sockGeo.setIndex(idx);
  sockGeo.computeVertexNormals();
  weldClosedRingNormals(sockGeo, segs, radSegs);

  const bodyMatV = matBody.clone();
  bodyMatV.vertexColors = true;
  applyWoolFiberShader(bodyMatV, 0.42, shadeColor(state.zones.body, 30));
  const sockMesh = new THREE.Mesh(sockGeo, bodyMatV);
  sockMesh.castShadow = true;
  sockMesh.receiveShadow = true;
  sGrp.add(sockMesh);

  // Puño elástico doble en la parte superior de la caña
  const cuffPts = [
    new THREE.Vector2(0.118, 0.42),
    new THREE.Vector2(0.138, 0.425),
    new THREE.Vector2(0.144, 0.51),
    new THREE.Vector2(0.146, 0.6),
    new THREE.Vector2(0.125, 0.605),
    new THREE.Vector2(0.116, 0.51),
  ];
  const cuffGeo = new THREE.LatheGeometry(cuffPts, 40);
  const cuffMesh = new THREE.Mesh(cuffGeo, matRib);
  cuffMesh.position.z = -0.02;
  cuffMesh.castShadow = true;
  cuffMesh.receiveShadow = true;
  sGrp.add(cuffMesh);

  sGrp.position.set(side * 0.24, 0.04, -0.06);
  sGrp.rotation.y = side * 0.26;
  sGrp.rotation.z = side * -0.04;
  return sGrp;
}

function build3dAccessories(
  type: string,
  torsoMat: THREE.MeshPhysicalMaterial,
  ribMat: THREE.MeshPhysicalMaterial
): THREE.Group {
  const grp = new THREE.Group();
  const bodyWoolMat = cloneWoolMaterial(torsoMat, 0.45, shadeColor(state.zones.body, 32), true);
  const ribWoolMat = cloneWoolMaterial(ribMat, 0.55, '#DECBB4', true);

  if (type === 'beanie') {
    // Doblez acanalado grueso con arruga suave
    const brimPts = [
      new THREE.Vector2(0.286, -0.21),
      new THREE.Vector2(0.328, -0.21),
      new THREE.Vector2(0.354, -0.175),
      new THREE.Vector2(0.358, -0.095),
      new THREE.Vector2(0.346, -0.022),
      new THREE.Vector2(0.305, -0.014),
    ];
    const brimGeo = new THREE.LatheGeometry(brimPts, 60);
    const brim = new THREE.Mesh(brimGeo, ribWoolMat);
    brim.castShadow = true;
    brim.receiveShadow = true;
    grp.add(brim);

    // Copa paramétrica del gorro con 6 pliegues radiales reales de disminución hacia la corona
    const crownProfileR: [number, number][] = [
      [0.0, 0.318],
      [0.18, 0.338],
      [0.42, 0.335],
      [0.64, 0.305],
      [0.82, 0.242],
      [0.93, 0.145],
      [1.0, 0.0],
    ];
    const crownProfileY: [number, number][] = [
      [0.0, -0.09],
      [0.18, 0.02],
      [0.42, 0.155],
      [0.64, 0.285],
      [0.82, 0.382],
      [0.93, 0.442],
      [1.0, 0.468],
    ];
    const segU = 60;
    const segV = 26;
    const cPos: number[] = [];
    const cUv: number[] = [];
    const cIdx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const baseR = sampleSmoothCurve(v, crownProfileR);
      const baseY = sampleSmoothCurve(v, crownProfileY);
      const dartEnv = smoothstep01((v - 0.5) / 0.38) * (1 - smoothstep01((v - 0.94) / 0.06));
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const th = u * Math.PI * 2;
        const crownDart = Math.cos(th * 6) * 0.0085 * dartEnv;
        const r = Math.max(0, baseR + crownDart);
        cPos.push(r * Math.sin(th), baseY, r * Math.cos(th));
        cUv.push(u, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        cIdx.push(a, c, b);
        cIdx.push(b, c, d);
      }
    }
    const crownGeo = new THREE.BufferGeometry();
    crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    crownGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
    crownGeo.setIndex(cIdx);
    crownGeo.computeVertexNormals();
    weldClosedRingNormals(crownGeo, segV, segU);
    const crown = new THREE.Mesh(crownGeo, bodyWoolMat);
    crown.castShadow = true;
    crown.receiveShadow = true;
    grp.add(crown);

    // Pompón peludo denso con 48 mechones instanciados de lana orgánica (cero bolas lisas)
    const tuftCount = 48;
    const tuftGeo = new THREE.SphereGeometry(0.032, 10, 10);
    const pomMesh = new THREE.InstancedMesh(tuftGeo, ribWoolMat, tuftCount);
    pomMesh.position.y = 0.52;
    pomMesh.castShadow = true;
    const pDummy = new THREE.Object3D();
    let pSeed = 2113;
    const pRand = () => {
      pSeed = (pSeed * 48271) % 2147483647;
      return (pSeed - 1) / 2147483646;
    };
    for (let i = 0; i < tuftCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / tuftCount);
      const th = Math.PI * (1 + Math.sqrt(5)) * i;
      const dist = 0.055 + pRand() * 0.042;
      const sc = 0.68 + pRand() * 0.52;
      pDummy.position.set(dist * Math.sin(phi) * Math.cos(th), dist * Math.cos(phi), dist * Math.sin(phi) * Math.sin(th));
      pDummy.scale.set(sc, sc * (0.85 + pRand() * 0.3), sc);
      pDummy.updateMatrix();
      pomMesh.setMatrixAt(i, pDummy.matrix);
    }
    pomMesh.instanceMatrix.needsUpdate = true;
    grp.add(pomMesh);
  } else if (type === 'mittens') {
    ([-1, 1] as const).forEach((side) => {
      const mitten = buildMittenMeshGroup(side, bodyWoolMat, ribWoolMat);
      mitten.position.set(side * 0.29, 0.04, 0);
      mitten.rotation.z = side * -0.08;
      mitten.rotation.y = side * -0.22;
      grp.add(mitten);
    });
  } else {
    ([-1, 1] as const).forEach((side) => {
      grp.add(buildSockMeshGroup(side, bodyWoolMat, ribWoolMat));
    });
  }
  return grp;
}

export function rebuild3dGarment() {
  if (!isInitialized || !garmentRoot || !mannequinGroup || !scene) return;
  ensureNanoBananaTextures();

  outerFuzzShells = [];
  transientTexs.forEach((t) => t.dispose());
  transientTexs = [];
  disposeGroup(garmentRoot);
  disposeGroup(mannequinGroup);

  const pbr = build3dGarmentTextures();
  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const fuzzRatio = Math.max(0.1, (state.yarnFuzz ?? yarnProf.fuzz) / 100);
  const vBlend = state.realisticTexture ? Math.min(1.0, 0.35 + (state.yarnLook / 100) * 0.72) : 0.2;
  const sheenColor = new THREE.Color(shadeColor(state.zones.body, 38));

  const swapTex = (prev: THREE.CanvasTexture | null, canvas: HTMLCanvasElement, srgb: boolean, repX = 1, repY = 1) => {
    prev?.dispose();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.channel = 0;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  const swapGridTex = (prev: THREE.CanvasTexture | null, canvas: HTMLCanvasElement) => {
    prev?.dispose();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  };

  currentTorsoGridTex = swapGridTex(currentTorsoGridTex, pbr.torsoColorGrid);
  currentSleeveGridTex = swapGridTex(currentSleeveGridTex, pbr.sleeveColorGrid);

  const torsoCols = pbr.torsoFrontCols * 2;
  const torsoRows = pbr.torsoRows;
  const sleeveCols = pbr.sleeveCols;
  const sleeveRows = pbr.sleeveRows;
  const useNano = !!(
    nanoReady &&
    nanoKnitAlbedoTex &&
    nanoKnitNormalTex &&
    nanoKnitAoTex &&
    nanoRibAlbedoTex &&
    nanoRibNormalTex &&
    nanoRibAoTex
  );

  currentTorsoAlbedoTex = swapTex(currentTorsoAlbedoTex, pbr.torsoAlbedo, true);
  currentTorsoBumpTex = swapTex(currentTorsoBumpTex, pbr.torsoBump, false);
  currentTorsoNormalTex = swapTex(currentTorsoNormalTex, pbr.torsoNormal, false);
  currentTorsoRoughTex = swapTex(currentTorsoRoughTex, pbr.torsoRoughness, false);
  currentTorsoAoTex = swapTex(currentTorsoAoTex, pbr.torsoAo, false);
  currentSleeveAlbedoTex = swapTex(currentSleeveAlbedoTex, pbr.sleeveAlbedo, true);
  currentSleeveBumpTex = swapTex(currentSleeveBumpTex, pbr.sleeveBump, false);
  currentSleeveNormalTex = swapTex(currentSleeveNormalTex, pbr.sleeveNormal, false);
  currentSleeveAoTex = swapTex(currentSleeveAoTex, pbr.sleeveAo, false);
  currentRibAlbedoTex = swapTex(currentRibAlbedoTex, pbr.ribAlbedo, true, 15, 1.15);
  currentRibBumpTex = swapTex(currentRibBumpTex, pbr.ribBump, false, 15, 1.15);
  currentRibNormalTex = swapTex(currentRibNormalTex, pbr.ribNormal, false, 15, 1.15);
  currentRibAoTex = swapTex(currentRibAoTex, pbr.ribAo, false, 15, 1.15);

  const torsoMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitAlbedoTex!, torsoCols / 8, torsoRows / 12)
    : currentTorsoAlbedoTex;
  const torsoNormalMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitNormalTex!, torsoCols / 8, torsoRows / 12)
    : currentTorsoNormalTex;
  const torsoAoMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitAoTex!, torsoCols / 8, torsoRows / 12)
    : currentTorsoAoTex;

  const sleeveMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitAlbedoTex!, sleeveCols / 8, sleeveRows / 12)
    : currentSleeveAlbedoTex;
  const sleeveNormalMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitNormalTex!, sleeveCols / 8, sleeveRows / 12)
    : currentSleeveNormalTex;
  const sleeveAoMap: THREE.Texture = useNano
    ? cloneNanoTex(nanoKnitAoTex!, sleeveCols / 8, sleeveRows / 12)
    : currentSleeveAoTex;

  const ribMap: THREE.Texture = useNano ? cloneNanoTex(nanoRibAlbedoTex!, 15, 1.15) : currentRibAlbedoTex;
  const ribNormalMap: THREE.Texture = useNano ? cloneNanoTex(nanoRibNormalTex!, 15, 1.15) : currentRibNormalTex;
  const ribAoMap: THREE.Texture = useNano ? cloneNanoTex(nanoRibAoTex!, 15, 1.15) : currentRibAoTex;

  const normPower = state.realisticTexture ? 1.15 + (state.yarnLook / 100) * 0.65 : 0.25;
  const torsoMat = new THREE.MeshPhysicalMaterial({
    map: torsoMap,
    normalMap: torsoNormalMap,
    normalScale: new THREE.Vector2(normPower, normPower),
    aoMap: torsoAoMap,
    aoMapIntensity: useNano ? 0.56 : 0.35,
    roughnessMap: useNano ? undefined : currentTorsoRoughTex,
    roughness: 0.94,
    metalness: 0.0,
    specularIntensity: 0.04,
    sheen: fuzzRatio * 0.65,
    sheenRoughness: 0.88,
    sheenColor,
    vertexColors: true,
  });
  applyWoolFiberShader(torsoMat, {
    fuzzAmount: fuzzRatio,
    sheenHex: shadeColor(state.zones.body, 32),
    colorGridTex: currentTorsoGridTex,
    gridCols: torsoCols,
    gridRows: torsoRows,
    vBlend,
  });

  const sleeveMat = new THREE.MeshPhysicalMaterial({
    map: sleeveMap,
    normalMap: sleeveNormalMap,
    normalScale: new THREE.Vector2(normPower, normPower),
    aoMap: sleeveAoMap,
    aoMapIntensity: useNano ? 0.56 : 0.35,
    roughness: 0.94,
    metalness: 0.0,
    specularIntensity: 0.04,
    sheen: fuzzRatio * 0.65,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(shadeColor(state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves, 32)),
    vertexColors: true,
  });
  applyWoolFiberShader(sleeveMat, {
    fuzzAmount: fuzzRatio,
    sheenHex: shadeColor(state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves, 32),
    colorGridTex: currentSleeveGridTex,
    gridCols: sleeveCols,
    gridRows: sleeveRows,
    vBlend,
  });

  const ribMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(useNano ? state.zones.rib : '#FFFFFF'),
    map: ribMap,
    normalMap: ribNormalMap,
    normalScale: new THREE.Vector2(normPower * 1.15, normPower * 1.15),
    aoMap: ribAoMap,
    aoMapIntensity: useNano ? 0.42 : 0.35,
    roughness: 0.92,
    metalness: 0.0,
    specularIntensity: 0.05,
    sheen: 0.92,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color('#E3D2BE'),
    vertexColors: true,
  });
  applyWoolFiberShader(ribMat, {
    fuzzAmount: Math.max(0.35, fuzzRatio),
    sheenHex: '#E3D2BE',
    isRib: useNano,
    vBlend,
  });

  const seamPipingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(state.zones.body),
    map: useNano && nanoKnitAlbedoTex ? cloneNanoTex(nanoKnitAlbedoTex, 4, 0.9) : null,
    normalMap: useNano && nanoKnitNormalTex ? cloneNanoTex(nanoKnitNormalTex, 4, 0.9) : currentTorsoNormalTex,
    normalScale: new THREE.Vector2(normPower * 0.9, normPower * 0.9),
    aoMap: useNano && nanoKnitAoTex ? cloneNanoTex(nanoKnitAoTex, 4, 0.9) : currentTorsoAoTex,
    aoMapIntensity: 0.36,
    roughness: 0.94,
    metalness: 0.0,
    specularIntensity: 0.04,
    sheen: fuzzRatio * 0.65,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(shadeColor(state.zones.body, 32)),
    vertexColors: true,
  });
  applyWoolFiberShader(seamPipingMat, {
    fuzzAmount: fuzzRatio,
    sheenHex: shadeColor(state.zones.body, 32),
    isKnitSolid: useNano,
    vBlend,
  });

  const makeScaledRibMat = (repX: number, repY = 1, doubleSide = false) => {
    const cloneRib = (src: THREE.Texture | null) => {
      if (!src) return null;
      const t = src.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repX, repY);
      t.anisotropy = 8;
      t.needsUpdate = true;
      transientTexs.push(t);
      return t;
    };
    const m = cloneWoolMaterial(ribMat, Math.max(0.35, fuzzRatio), '#DECBB4', doubleSide, true);
    m.map = cloneRib(ribMap);
    m.normalMap = cloneRib(ribNormalMap);
    m.aoMap = cloneRib(ribAoMap);
    return m;
  };
  const cuffRibMat = makeScaledRibMat(5.5, 0.95);
  const neckRibMat = makeScaledRibMat(11, 1.35, true);
  const bandRibMat = makeScaledRibMat(13, 1.0, true);

  const type = state.sweaterType;
  const wScale = Math.max(0.75, Math.min(1.25, (state.measurements.widthCm || 52) / 52));
  const hScale = Math.max(0.75, Math.min(1.25, (state.measurements.lengthCm || 65) / 65));

  if (type === 'beanie' || type === 'mittens' || type === 'socks') {
    const builtBust = buildMannequinBust(type === 'beanie' ? 'head' : 'none', 1, 1);
    while (builtBust.children.length) mannequinGroup.add(builtBust.children[0]);
    const acc = build3dAccessories(type, torsoMat, ribMat);
    garmentRoot.add(acc);
    return;
  }

  const builtBust = buildMannequinBust('torso', wScale, hScale);
  while (builtBust.children.length) mannequinGroup.add(builtBust.children[0]);

  const torsoP = getTorsoParams(type, wScale, hScale);
  const { isOversized, isPoncho, isVest, isBolero, isV, effW, effH, botY } = torsoP;
  const hasSleeves = !isVest && !isPoncho;

  if (isPoncho || isBolero) {
    torsoMat.side = THREE.DoubleSide;
  }

  // 1. Torso 3D + capas concéntricas de pelusa de lana (Shell Texturing)
  const torsoGeo = buildTorsoGeometry(torsoP);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  garmentRoot.add(torsoMesh);
  addFurShellLayers(torsoGeo, torsoMap, fuzzRatio, 5, 5, garmentRoot, currentTorsoGridTex, torsoCols, torsoRows);

  // 2. Pretina acanalada inferior empatada exactamente con el borde inferior del torso (v=1.0, cero aletas laterales)
  const seamLeft = evalTorsoPoint(torsoP, Math.PI, 1.0);
  const seamFront = evalTorsoPoint(torsoP, Math.PI * 0.5, 1.0);
  const rxEdge = Math.abs(seamLeft.x);
  const rzEdge = Math.abs(seamFront.z);
  const hemTopRx = rxEdge * 0.998;
  const hemBotRx = rxEdge * 0.946;
  const hemTopRz = rzEdge * 0.998;
  const hemBotRz = rzEdge * 0.946;

  const addWaistbandAo = (geo: THREE.BufferGeometry, topJoinY: number, botLipY: number) => {
    const posA = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(posA.count * 3);
    for (let i = 0; i < posA.count; i++) {
      const py = posA.getY(i);
      let ao = 1.0;
      if (py > topJoinY - 0.012) {
        ao = 0.8 + 0.2 * (1 - smoothstep01((py - (topJoinY - 0.012)) / 0.018));
      } else if (py < botLipY + 0.012) {
        ao = 0.85 + 0.15 * smoothstep01((py - botLipY) / 0.012);
      }
      cols[i * 3] = ao;
      cols[i * 3 + 1] = ao;
      cols[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  };

  if (!isPoncho && !isBolero) {
    const hemPts = [
      new THREE.Vector2(Math.max(0.1, hemBotRx - 0.022), botY - 0.092),
      new THREE.Vector2(hemBotRx, botY - 0.088),
      new THREE.Vector2(hemBotRx * 0.995 + hemTopRx * 0.005, botY - 0.068),
      new THREE.Vector2(hemBotRx * 0.55 + hemTopRx * 0.45, botY - 0.046),
      new THREE.Vector2(hemTopRx * 0.988, botY - 0.022),
      new THREE.Vector2(hemTopRx, botY + 0.002),
      new THREE.Vector2(Math.max(0.1, hemTopRx - 0.02), botY + 0.016),
    ];
    const hemGeo = new THREE.LatheGeometry(hemPts, 64);
    hemGeo.scale(1, 1, hemTopRz / Math.max(0.1, hemTopRx));
    addWaistbandAo(hemGeo, botY + 0.002, botY - 0.09);
    const hemMesh = new THREE.Mesh(hemGeo, ribMat);
    hemMesh.castShadow = true;
    hemMesh.receiveShadow = true;
    garmentRoot.add(hemMesh);
  } else if (isBolero) {
    const gapPhi = boleroOpenHalfAngleAtV(0.98) + 0.028;
    const bolHemPts = [
      new THREE.Vector2(Math.max(0.1, hemBotRx - 0.022), botY - 0.072),
      new THREE.Vector2(hemBotRx * 0.994, botY - 0.064),
      new THREE.Vector2(hemTopRx * 0.992, botY - 0.018),
      new THREE.Vector2(hemTopRx, botY + 0.004),
      new THREE.Vector2(Math.max(0.1, hemTopRx - 0.02), botY + 0.016),
    ];
    const bolHemGeo = new THREE.LatheGeometry(bolHemPts, 64, gapPhi, Math.PI * 2 - gapPhi * 2);
    bolHemGeo.scale(1, 1, hemTopRz / Math.max(0.1, hemTopRx));
    addWaistbandAo(bolHemGeo, botY + 0.004, botY - 0.072);
    const bolHemMat = cloneWoolMaterial(ribMat, Math.max(0.35, fuzzRatio), '#DECBB4', true, true);
    const bolHemMesh = new THREE.Mesh(bolHemGeo, bolHemMat);
    bolHemMesh.castShadow = true;
    bolHemMesh.receiveShadow = true;
    garmentRoot.add(bolHemMesh);
  }

  const surfaceFrontZAtY = (y: number): number => {
    const torsoZ = evalTorsoFrontZAtY(torsoP, y);
    if (isPoncho || isBolero || y > botY + 0.034) return torsoZ;
    const tHem = Math.max(0, Math.min(1, (botY + 0.034 - y) / 0.129));
    const hemZ = hemTopRz + (hemBotRz - hemTopRz) * tHem;
    return Math.max(torsoZ, hemZ);
  };

  // 3. Cuellos 3D y banda continua de ribbing
  const neckY = torsoP.topY;
  const vApexPt = evalTorsoPoint(torsoP, Math.PI * 0.5, 0);
  const bandWidth = (isBolero ? 0.056 : 0.066) * Math.min(1.12, effW);
  const bandThickness = 0.017;

  if (isPoncho) {
    // Cuello redondo ribeteado con abertura frontal henley/V remuestreada uniformemente por longitud de arco (sin quiebres en el vértice)
    const rawSegs = 128;
    const rawPts: THREE.Vector3[] = [];
    for (let k = 0; k < rawSegs; k++) {
      const theta = (k / rawSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const pt = evalTorsoPoint(torsoP, theta, 0);
      const N =
        sinT >= 0
          ? new THREE.Vector3(-cosT * 0.34, 0.28, 0.62 + 0.38 * sinT).normalize()
          : new THREE.Vector3(-cosT * 0.48, 0.56, sinT * 0.72).normalize();
      pt.y += 0.004;
      pt.addScaledVector(N, 0.005);
      rawPts.push(pt);
    }
    const ponchoCollarCurve = new THREE.CatmullRomCurve3(rawPts, true, 'centripetal', 0.45);
    const pPts = ponchoCollarCurve.getSpacedPoints(144);
    pPts.pop();
    const pNorms = pPts.map((pt) => {
      const n = new THREE.Vector3(pt.x, pt.z >= 0 ? 0.26 : 0.54, pt.z * 1.15);
      return n.lengthSq() > 1e-6 ? n.normalize() : new THREE.Vector3(0, 0.35, 0.94);
    });
    const ponchoCollarGeo = buildContouredRibStrip(pPts, pNorms, 0.05 * Math.min(1.12, effW), 0.0175, true);
    const ponchoCollarMat = makeScaledRibMat(13, 1.0, true);
    const ponchoCollar = new THREE.Mesh(ponchoCollarGeo, ponchoCollarMat);
    ponchoCollar.castShadow = true;
    ponchoCollar.receiveShadow = true;
    garmentRoot.add(ponchoCollar);
  } else if (type === 'turtleneck' || type === 'halfzip') {
    const hNeck = type === 'turtleneck' ? 0.148 : 0.132;
    const tnGeo =
      type === 'turtleneck'
        ? buildFoldedTurtleneckGeometry(effW, effH)
        : (() => {
            const g = new THREE.LatheGeometry(
              [
                new THREE.Vector2(0.198 * effW, -0.042),
                new THREE.Vector2(0.168 * effW, -0.008),
                new THREE.Vector2(0.158 * effW, 0.022),
                new THREE.Vector2(0.164 * effW, hNeck * 0.52),
                new THREE.Vector2(0.17 * effW, hNeck * 0.88),
                new THREE.Vector2(0.156 * effW, hNeck),
                new THREE.Vector2(0.144 * effW, hNeck * 0.5),
              ],
              48,
              0.088,
              Math.PI * 2 - 0.088 * 2
            );
            g.scale(1, 1, 0.76);
            return g;
          })();
    const tnMesh = new THREE.Mesh(tnGeo, neckRibMat);
    tnMesh.position.y = neckY - 0.016;
    tnMesh.castShadow = true;
    tnMesh.receiveShadow = true;
    garmentRoot.add(tnMesh);

    if (type === 'halfzip') {
      const zYTop = neckY + hNeck * 0.54;
      const zYBot = neckY - 0.22 * effH;
      const zSteps = 14;
      const zPts: THREE.Vector3[] = [];
      const zNorms: THREE.Vector3[] = [];
      for (let i = 0; i <= zSteps; i++) {
        const py = zYTop + ((zYBot - zYTop) * i) / zSteps;
        const pz = py > neckY ? 0.164 * effW * 0.76 : surfaceFrontZAtY(py) + 0.008;
        zPts.push(new THREE.Vector3(0, py, pz));
        zNorms.push(new THREE.Vector3(0, 0.04, 1).normalize());
      }
      const zipWelt = new THREE.Mesh(buildContouredRibStrip(zPts, zNorms, 0.036 * effW, 0.012, false), ribMat);
      zipWelt.castShadow = true;
      garmentRoot.add(zipWelt);

      const metalMat = new THREE.MeshStandardMaterial({ color: '#B4BAC4', metalness: 0.8, roughness: 0.28 });
      const darkBackingMat = new THREE.MeshStandardMaterial({ color: shadeColor(state.zones.rib, -20), roughness: 0.94 });
      const zTrackCurve = new THREE.CatmullRomCurve3(zPts.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z + 0.007)));
      const zipTape = new THREE.Mesh(new THREE.TubeGeometry(zTrackCurve, 18, 0.004, 8, false), darkBackingMat);
      garmentRoot.add(zipTape);

      // Dientes metálicos finos integrados en la cartera del cuello
      const teethCount = 26;
      const toothGeo = new THREE.BoxGeometry(0.0038, 0.0028, 0.0038);
      const teeth = new THREE.InstancedMesh(toothGeo, metalMat, teethCount);
      const td = new THREE.Object3D();
      for (let i = 0; i < teethCount; i++) {
        const uT = i / (teethCount - 1);
        const tp = zTrackCurve.getPointAt(uT);
        td.position.set((i % 2 === 0 ? -1 : 1) * 0.0021, tp.y, tp.z + 0.0018);
        td.rotation.set(0, 0, 0);
        td.updateMatrix();
        teeth.setMatrixAt(i, td.matrix);
      }
      teeth.instanceMatrix.needsUpdate = true;
      garmentRoot.add(teeth);

      const pullY = neckY + hNeck * 0.28;
      const pullZ = 0.164 * effW * 0.76 + 0.012;
      const slider = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.015, 0.008), metalMat);
      slider.position.set(0, pullY, pullZ);
      const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0016, 8, 16), metalMat);
      pullRing.position.set(0, pullY - 0.013, pullZ + 0.0032);
      garmentRoot.add(slider, pullRing);
    }
  } else if (type === 'hoodie') {
    // Capucha relajada de doble pared sin cuello alto marrón + cordones cruzados con gravedad + bolsillo canguro trapezoidal
    const hoodMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(state.zones.body),
      map: useNano && nanoKnitAlbedoTex ? cloneNanoTex(nanoKnitAlbedoTex, 7, 4.5) : null,
      normalMap: useNano && nanoKnitNormalTex ? cloneNanoTex(nanoKnitNormalTex, 7, 4.5) : currentTorsoNormalTex,
      normalScale: new THREE.Vector2(normPower * 0.85, normPower * 0.85),
      aoMap: useNano && nanoKnitAoTex ? cloneNanoTex(nanoKnitAoTex, 7, 4.5) : currentTorsoAoTex,
      aoMapIntensity: 0.42,
      roughness: 0.94,
      metalness: 0.0,
      specularIntensity: 0.04,
      sheen: 0.85,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color('#F3EBDC'),
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    applyWoolFiberShader(hoodMat, {
      fuzzAmount: fuzzRatio,
      sheenHex: shadeColor(state.zones.body, 32),
      isKnitSolid: useNano,
      vBlend,
    });

    const hoodGeo = buildFoldedHoodGeometry(torsoP);
    const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    garmentRoot.add(hoodMesh);

    const pocketMat = cloneWoolMaterial(torsoMat, fuzzRatio, shadeColor(state.zones.body, 32), true, true);
    const pocketMesh = new THREE.Mesh(buildContouredPocketGeometry(torsoP), pocketMat);
    pocketMesh.castShadow = true;
    pocketMesh.receiveShadow = true;
    garmentRoot.add(pocketMesh);

    // Puños diagonales ~45° en el bolsillo canguro limpiamente encuadrados arriba de la pretina
    ([-1, 1] as const).forEach((edgeSign) => {
      const wPts: THREE.Vector3[] = [];
      const wNorms: THREE.Vector3[] = [];
      const wSteps = 20;
      for (let i = 0; i <= wSteps; i++) {
        const ty = 0.08 + (i / wSteps) * 0.82;
        const vT = 0.65 + ty * 0.31;
        const slantT = Math.min(1, ty / 0.74);
        const hSpan = (0.142 + slantT * 0.102) * Math.PI;
        const th = Math.PI * 0.5 + edgeSign * hSpan;
        const pt = evalTorsoPoint(torsoP, th, vT);
        const N = new THREE.Vector3(-Math.cos(th) * 0.24, 0.02, Math.sin(th) * 0.97).normalize();
        const edgeTap = Math.sin((i / wSteps) * Math.PI);
        pt.addScaledVector(N, 0.004 + 0.0055 * Math.pow(edgeTap, 0.45));
        wPts.push(pt);
        wNorms.push(N);
      }
      const weltGeo = buildContouredRibStrip(wPts, wNorms, 0.022 * Math.min(1.12, effW), 0.012, false);
      const weltMesh = new THREE.Mesh(weltGeo, bandRibMat);
      weltMesh.castShadow = true;
      weltMesh.receiveShadow = true;
      garmentRoot?.add(weltMesh);
    });

    // Ojales metálicos orientados a la curva del pecho y cordones trenzados con nudo ahusado en lana 3-cabos
    const eyeletMat = new THREE.MeshStandardMaterial({ color: '#9DA4AE', metalness: 0.76, roughness: 0.3 });
    const cordTint = new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.48);
    const cordMat = new THREE.MeshPhysicalMaterial({
      color: nanoCordAlbedoTex ? cordTint.clone().lerp(new THREE.Color('#FFF8EC'), 0.25) : cordTint,
      map: nanoCordAlbedoTex ? cloneNanoTex(nanoCordAlbedoTex, 2.2, 8.5) : null,
      normalMap: nanoCordNormalTex ? cloneNanoTex(nanoCordNormalTex, 2.2, 8.5) : currentRibNormalTex,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.92,
      sheen: 0.88,
      sheenColor: new THREE.Color('#DECBB4'),
    });
    const knotProfile = [
      new THREE.Vector2(0.0, -0.019),
      new THREE.Vector2(0.0048, -0.017),
      new THREE.Vector2(0.0085, -0.009),
      new THREE.Vector2(0.0108, -0.001),
      new THREE.Vector2(0.0096, 0.007),
      new THREE.Vector2(0.0068, 0.014),
      new THREE.Vector2(0.0, 0.016),
    ];
    const knotGeo = new THREE.LatheGeometry(knotProfile, 14);
    ([-1, 1] as const).forEach((cSign) => {
      const cordYTop = neckY - 0.068 * effH;
      const cordYBot = neckY - 0.285 * effH;
      const eyePt = new THREE.Vector3(cSign * 0.022, cordYTop + 0.012, surfaceFrontZAtY(cordYTop + 0.012) + 0.019);
      const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.0078, 0.0022, 8, 16), eyeletMat);
      eyelet.position.copy(eyePt);
      eyelet.lookAt(eyePt.x + cSign * 0.01, eyePt.y + 0.03, eyePt.z + 0.25);
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cSign * 0.022, cordYTop + 0.012, surfaceFrontZAtY(cordYTop + 0.012) + 0.021),
        new THREE.Vector3(cSign * 0.029, cordYTop - 0.04, surfaceFrontZAtY(cordYTop - 0.04) + 0.021),
        new THREE.Vector3(cSign * 0.036, neckY - 0.18 * effH, surfaceFrontZAtY(neckY - 0.18 * effH) + 0.019),
        new THREE.Vector3(cSign * 0.039, cordYBot, surfaceFrontZAtY(cordYBot) + 0.017),
      ]);
      const cord = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 22, 0.0072, 10, false), cordMat);
      cord.castShadow = true;
      const knot = new THREE.Mesh(knotGeo, cordMat);
      knot.position.set(cSign * 0.039, cordYBot - 0.008, surfaceFrontZAtY(cordYBot) + 0.017);
      knot.castShadow = true;
      garmentRoot?.add(eyelet, cord, knot);
    });
  } else if (isBolero) {
    // Dos tapetas anchas continuas (nuca -> escote -> borde recto abierto hasta la base de la pretina sin botón)
    const bolW = bandWidth * 1.05;
    ([-1, 1] as const).forEach((sideSign) => {
      const pPts: THREE.Vector3[] = [];
      const pNorms: THREE.Vector3[] = [];
      const napeSteps = 14;
      for (let i = 0; i <= napeSteps; i++) {
        const thStart = Math.PI * 1.5 - sideSign * 0.02;
        const thEnd = sideSign > 0 ? Math.PI * 0.5 + boleroOpenHalfAngleAtV(0) : Math.PI * 2.5 - boleroOpenHalfAngleAtV(0);
        const th = thStart + (thEnd - thStart) * (i / napeSteps);
        const cosT = Math.cos(th);
        const sinT = Math.sin(th);
        const pt = evalTorsoPoint(torsoP, th, 0);
        const N =
          sinT >= 0
            ? new THREE.Vector3(-cosT * 0.3, 0.22, 0.56 + 0.44 * sinT).normalize()
            : new THREE.Vector3(-cosT * 0.48, 0.58, sinT * 0.68).normalize();
        pt.addScaledVector(N, 0.009);
        pPts.push(pt);
        pNorms.push(N);
      }
      const frontSteps = 22;
      for (let i = 1; i <= frontSteps; i++) {
        const vStep = i / frontSteps;
        const th =
          sideSign > 0
            ? Math.PI * 0.5 + boleroOpenHalfAngleAtV(vStep)
            : Math.PI * 2.5 - boleroOpenHalfAngleAtV(vStep);
        const pt = evalTorsoPoint(torsoP, th, vStep);
        const N = new THREE.Vector3(-Math.cos(th) * 0.22, 0.06, 0.97).normalize();
        pt.addScaledVector(N, 0.009);
        pPts.push(pt);
        pNorms.push(N);
      }
      // Remate inferior de la tapeta nivelado exacto con el borde inferior de la pretina abierta (-0.072)
      const thHem =
        sideSign > 0 ? Math.PI * 0.5 + boleroOpenHalfAngleAtV(1) : Math.PI * 2.5 - boleroOpenHalfAngleAtV(1);
      const bottomPt = evalTorsoPoint(torsoP, thHem, 1);
      const bottomN = new THREE.Vector3(-Math.cos(thHem) * 0.22, 0.02, 0.97).normalize();
      bottomPt.y = botY - 0.072;
      bottomPt.addScaledVector(bottomN, 0.01);
      pPts.push(bottomPt);
      pNorms.push(bottomN);

      const placketGeo = buildContouredRibStrip(pPts, pNorms, bolW, bandThickness * 1.08, false);
      const placketMesh = new THREE.Mesh(placketGeo, bandRibMat);
      placketMesh.castShadow = true;
      placketMesh.receiveShadow = true;
      garmentRoot?.add(placketMesh);
    });
  } else if (type === 'shawl') {
    const shawlMesh = new THREE.Mesh(buildShawlCollarGeometry(torsoP), bandRibMat);
    shawlMesh.castShadow = true;
    shawlMesh.receiveShadow = true;
    garmentRoot.add(shawlMesh);
  } else if (isV) {
    // Banda en V ceñida herméticamente contra el cuello del maniquí sin aletas salientes (fiel a Cuello V / Cárdigan)
    const collarSegs = 96;
    const vPts: THREE.Vector3[] = [];
    const vNorms: THREE.Vector3[] = [];
    for (let k = 0; k < collarSegs; k++) {
      const theta = (k / collarSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const edgePt = evalTorsoPoint(torsoP, theta, 0);
      // Ajusta suavemente hacia el maniquí en costados y nuca para evitar huecos de aire
      const sideGrip = 1 - Math.max(0, sinT);
      edgePt.x += cosT * 0.01 * sideGrip;
      edgePt.z -= sinT * 0.008 * sideGrip;
      const N =
        sinT >= 0
          ? new THREE.Vector3(-cosT * 0.42 * (1 - sinT * 0.5), 0.12 + 0.12 * (1 - sinT), 0.65 + 0.35 * sinT).normalize()
          : new THREE.Vector3(-cosT * 0.54, 0.28, sinT * 0.78).normalize();
      edgePt.addScaledVector(N, 0.004);
      vPts.push(edgePt);
      vNorms.push(N);
    }
    const collarGeo = buildContouredRibStrip(vPts, vNorms, bandWidth * 0.94, bandThickness * 0.96, true);
    const collarMesh = new THREE.Mesh(collarGeo, bandRibMat);
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    garmentRoot.add(collarMesh);
  } else if (type === 'polo') {
    const poloCollarMesh = new THREE.Mesh(buildPoloCollarGeometry(torsoP), bandRibMat);
    poloCollarMesh.castShadow = true;
    poloCollarMesh.receiveShadow = true;
    garmentRoot.add(poloCollarMesh);
  } else {
    // Cuello redondo toroidal mullido abrazando el cuello del maniquí sin pestañas (fiel a Cuello Redondo)
    const collarGeo = buildRolledCrewCollar(
      torsoP,
      (torsoP.isBoat ? 0.017 : 0.022) * Math.min(1.12, effW),
      (torsoP.isBoat ? 0.021 : 0.029) * Math.min(1.12, effW),
      0.004,
      torsoP.isBoat ? 0.004 : 0.009
    );
    const collarMesh = new THREE.Mesh(collarGeo, bandRibMat);
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    garmentRoot.add(collarMesh);
  }

  // Ribetes acanalados en sisas + relleno anatómico de lino del maniquí dentro de la sisa en Sin Mangas (vest)
  if (isVest) {
    const vestLinenTex = nanoLinenTex ? cloneNanoTex(nanoLinenTex, 2.2, 2.2) : createLinenMannequinTexture();
    const innerLinenCapMat = new THREE.MeshStandardMaterial({
      map: vestLinenTex,
      color: new THREE.Color(nanoLinenTex ? '#EFE6D7' : '#E8DEC8'),
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const innerArmMat = new THREE.MeshStandardMaterial({
      color: shadeColor(state.zones.rib, -36),
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    ([-1, 1] as const).forEach((side) => {
      const aPts: THREE.Vector3[] = [];
      const aNorms: THREE.Vector3[] = [];
      const sPts: THREE.Vector3[] = [];
      const mPts: THREE.Vector3[] = [];
      const steps = 36;
      const thBase = side < 0 ? 0 : Math.PI;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const vArm = 0.27 - Math.cos(ang) * 0.14;
        const th = thBase + Math.sin(ang) * 0.34;
        const pt = evalTorsoPoint(torsoP, th, vArm);
        const N = new THREE.Vector3(-Math.cos(th), 0.12, Math.sin(th)).normalize();

        const vMid = 0.27 - Math.cos(ang) * 0.075;
        const thMid = thBase + Math.sin(ang) * 0.18;
        const ptMid = evalTorsoPoint(torsoP, thMid, vMid);
        const nMid = new THREE.Vector3(-Math.cos(thMid), 0.12, Math.sin(thMid)).normalize();
        mPts.push(ptMid.addScaledVector(nMid, 0.006));

        sPts.push(pt.clone().addScaledVector(N, 0.0045));
        pt.addScaledVector(N, 0.009);
        aPts.push(pt);
        aNorms.push(N);
      }

      // Tapa curva de doble anillo de lino de maniquí ajustada exactamente sobre la sisa sin hundirse en el torso
      const holePos: number[] = [];
      const holeUv: number[] = [];
      const holeIdx: number[] = [];
      const nCenter = new THREE.Vector3(side * 0.96, 0.12, 0).normalize();
      const cPt = evalTorsoPoint(torsoP, thBase, 0.27).addScaledVector(nCenter, 0.007);
      holePos.push(cPt.x, cPt.y, cPt.z);
      holeUv.push(0.5, 0.5);
      for (let i = 0; i <= steps; i++) {
        const pm = mPts[i % steps];
        const ang = ((i % steps) / steps) * Math.PI * 2;
        holePos.push(pm.x, pm.y, pm.z);
        holeUv.push(0.5 + Math.cos(ang) * 0.25, 0.5 + Math.sin(ang) * 0.25);
      }
      for (let i = 0; i <= steps; i++) {
        const pe = sPts[i % steps];
        const ang = ((i % steps) / steps) * Math.PI * 2;
        holePos.push(pe.x, pe.y, pe.z);
        holeUv.push(0.5 + Math.cos(ang) * 0.48, 0.5 + Math.sin(ang) * 0.48);
      }
      const ringOffset = steps + 1;
      for (let i = 1; i <= steps; i++) {
        holeIdx.push(0, i, i + 1);
        const m1 = i;
        const m2 = i + 1;
        const e1 = ringOffset + i;
        const e2 = ringOffset + i + 1;
        holeIdx.push(m1, e1, m2);
        holeIdx.push(m2, e1, e2);
      }
      const holeGeo = new THREE.BufferGeometry();
      holeGeo.setAttribute('position', new THREE.Float32BufferAttribute(holePos, 3));
      holeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(holeUv, 2));
      holeGeo.setIndex(holeIdx);
      holeGeo.computeVertexNormals();
      const linenPlug = new THREE.Mesh(holeGeo, innerLinenCapMat);
      linenPlug.receiveShadow = true;

      const shadowRim = new THREE.Mesh(
        buildContouredRibStrip(sPts, aNorms, 0.018, 0.008, true),
        innerArmMat
      );
      const armTrimGeo = buildContouredRibStrip(aPts, aNorms, 0.044, 0.017, true);
      const armTrim = new THREE.Mesh(armTrimGeo, bandRibMat);
      armTrim.castShadow = true;
      armTrim.receiveShadow = true;
      garmentRoot?.add(linenPlug, shadowRim, armTrim);
    });
  }

  // 4. Tapeta central plana continua desde el vértice de la "V" hasta fundirse con la pretina inferior
  if (type === 'cardigan' || type === 'shawl') {
    const plSteps = 26;
    const yStartPl = vApexPt.y + 0.012;
    const yEndPl = botY - 0.092;
    const plPts: THREE.Vector3[] = [];
    const plNorms: THREE.Vector3[] = [];
    for (let i = 0; i <= plSteps; i++) {
      const py = yStartPl + ((yEndPl - yStartPl) * i) / plSteps;
      const pz = surfaceFrontZAtY(py) + 0.009;
      plPts.push(new THREE.Vector3(0, py, pz));
      plNorms.push(new THREE.Vector3(0, 0.06, 1).normalize());
    }
    const plGeo = buildContouredRibStrip(plPts, plNorms, bandWidth, bandThickness, false);
    const plMesh = new THREE.Mesh(plGeo, bandRibMat);
    plMesh.castShadow = true;
    plMesh.receiveShadow = true;
    garmentRoot.add(plMesh);
  } else if (type === 'polo') {
    const poloTopY = evalTorsoPoint(torsoP, Math.PI * 0.5, 0).y + 0.008;
    const poloPts: THREE.Vector3[] = [];
    const poloNorms: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const py = poloTopY - 0.029 * effH * i;
      poloPts.push(new THREE.Vector3(0, py, surfaceFrontZAtY(py) + 0.009));
      poloNorms.push(new THREE.Vector3(0, 0.06, 1).normalize());
    }
    const poloGeo = buildContouredRibStrip(poloPts, poloNorms, bandWidth * 0.85, bandThickness, false);
    const plMesh = new THREE.Mesh(poloGeo, bandRibMat);
    plMesh.castShadow = true;
    garmentRoot.add(plMesh);
  }

  // Bolsillos parche 3D tejidos con bisel limpio y puño acanalado en cárdigan, cuello chal, chaleco y túnica
  if (type === 'cardigan' || type === 'shawl' || isVest || torsoP.isTunic) {
    garmentRoot.add(buildPatchPocketGroup(torsoP, torsoMat, bandRibMat, seamPipingMat));
  }

  if (type === 'cardigan' || type === 'shawl' || type === 'polo') {
    garmentRoot.add(build3dButtons(type, effH, state.zones.buttons, state.zones.rib, vApexPt.y, botY, surfaceFrontZAtY));
  }

  // 5. Dobladillo inferior acabado + flecos trenzados anudados en lana 3-cabos para el Poncho
  if (isPoncho) {
    const hemPts: THREE.Vector3[] = [];
    const hemNorms: THREE.Vector3[] = [];
    const hemSegs = 120;
    for (let k = 0; k < hemSegs; k++) {
      const theta = (k / hemSegs) * Math.PI * 2;
      const pt = evalTorsoPoint(torsoP, theta, 0.992);
      const N = new THREE.Vector3(-Math.cos(theta), 0.12, Math.sin(theta)).normalize();
      pt.addScaledVector(N, 0.003);
      hemPts.push(pt);
      hemNorms.push(N);
    }
    const ponchoHemMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.42),
      map: useNano && nanoRibAlbedoTex ? cloneNanoTex(nanoRibAlbedoTex, 22, 0.9) : null,
      normalMap: useNano && nanoRibNormalTex ? cloneNanoTex(nanoRibNormalTex, 22, 0.9) : currentRibNormalTex,
      normalScale: new THREE.Vector2(normPower * 0.85, normPower * 0.85),
      roughness: 0.94,
      sheen: fuzzRatio * 0.65,
      sheenRoughness: 0.9,
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    applyWoolFiberShader(ponchoHemMat, {
      fuzzAmount: Math.max(0.35, fuzzRatio),
      sheenHex: '#DECBB4',
      isRib: useNano,
      vBlend,
    });
    const ponchoHem = new THREE.Mesh(
      buildContouredRibStrip(hemPts, hemNorms, 0.024 * effW, 0.0125, true),
      ponchoHemMat
    );
    ponchoHem.castShadow = true;
    ponchoHem.receiveShadow = true;
    garmentRoot.add(ponchoHem);

    const numTufts = 216;
    // Perfil con nudo superior anudado en el dobladillo + cuerpo trenzado ahusado del fleco
    const tasselProf = [
      new THREE.Vector2(0.0, -0.062),
      new THREE.Vector2(0.0048, -0.06),
      new THREE.Vector2(0.0042, -0.02),
      new THREE.Vector2(0.0062, 0.032),
      new THREE.Vector2(0.0052, 0.044),
      new THREE.Vector2(0.0094, 0.054),
      new THREE.Vector2(0.0056, 0.062),
      new THREE.Vector2(0.0, 0.063),
    ];
    const tasselGeo = new THREE.LatheGeometry(tasselProf, 10);
    const tasselTint = new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.35);
    const tasselMat = new THREE.MeshPhysicalMaterial({
      color: nanoCordAlbedoTex ? tasselTint.clone().lerp(new THREE.Color('#FFF8EC'), 0.2) : tasselTint,
      map: nanoCordAlbedoTex ? cloneNanoTex(nanoCordAlbedoTex, 1.5, 3.0) : null,
      normalMap: nanoCordNormalTex ? cloneNanoTex(nanoCordNormalTex, 1.5, 3.0) : currentRibNormalTex,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.94,
      metalness: 0.0,
      sheen: fuzzRatio * 0.72,
      sheenRoughness: 0.9,
    });
    const tassels = new THREE.InstancedMesh(tasselGeo, tasselMat, numTufts);
    tassels.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < numTufts; i++) {
      const pairIdx = Math.floor(i / 2);
      const strandSign = i % 2 === 0 ? -1 : 1;
      const ang = ((pairIdx + 0.5) / (numTufts / 2)) * Math.PI * 2 + strandSign * 0.01;
      const rimPt = evalTorsoPoint(torsoP, ang, 0.988);
      const lenScale = 0.93 + ((i % 7) - 3) * 0.03;
      dummy.position.set(rimPt.x, rimPt.y - 0.052 * lenScale, rimPt.z);
      dummy.rotation.set(Math.sin(i * 1.4) * 0.034, 0, strandSign * 0.052 + Math.cos(i * 2.1) * 0.026);
      dummy.scale.set(1, lenScale, 1);
      dummy.updateMatrix();
      tassels.setMatrixAt(i, dummy.matrix);
    }
    tassels.instanceMatrix.needsUpdate = true;
    garmentRoot.add(tassels);
  }

  // 6. Mangas esculpidas pegadas suavemente a hombros + costura remallada sastre en sisa + puños calibrados
  if (hasSleeves) {
    ([-1, 1] as const).forEach((side) => {
      const { sleeveGeo, cuffGeo } = buildTubeSleeve(side, wScale, hScale, type, isOversized);
      const sMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
      const cMesh = new THREE.Mesh(cuffGeo, cuffRibMat);
      const armSeam = buildArmholeSeamPiping(torsoP, side, seamPipingMat);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      garmentRoot?.add(sMesh, cMesh, armSeam);
      if (garmentRoot && sleeveMap) {
        addFurShellLayers(sleeveGeo, sleeveMap, fuzzRatio, 3.5, 4.5, garmentRoot, currentSleeveGridTex, sleeveCols, sleeveRows);
      }
    });
  }
}

export function init3dGarmentViewport(container: HTMLElement): boolean {
  containerEl = container;
  if (isInitialized) {
    rebuild3dGarment();
    return webglSupported;
  }

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    webglSupported = false;
    return false;
  }

  const initPr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = state.studioDarkMode ? 0.92 : 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(initPr);

  const w = Math.max(320, container.clientWidth || 620);
  const h = Math.max(320, container.clientHeight || 480);
  renderer.setSize(w, h);
  renderer.domElement.className = 'w-full h-full block outline-none';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  scene = new THREE.Scene();

  // HDRI Softbox de estudio editorial + contraste calibrado
  scene.environment = buildSoftboxEnvironmentMap(renderer);
  scene.environmentIntensity = state.studioDarkMode ? 0.22 : 0.3;

  // Cámara teleobjetivo de estudio (FOV 32) alejada proporcionalmente sin distorsión gran angular
  camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 30);
  camera.position.set(0, 0.06, 3.3);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 1.65;
  controls.maxDistance = 5.0;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.maxPolarAngle = Math.PI * 0.78;
  controls.target.set(0, 0.01, 0);
  controls.update();

  // Ciclorama de estudio 360° sincronizado con modo claro u oscuro
  backdropTex = createBackdropTexture(state.studioDarkMode);
  scene.background = backdropTex;

  // Esquema editorial: Key Softbox lateral a 45° + relleno moderado + recorte cálido-neutro
  keyLight = new THREE.DirectionalLight(0xfff5e4, state.studioDarkMode ? 2.05 : 1.92);
  keyLight.position.set(-3.1, 2.35, 1.85);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -1.6;
  keyLight.shadow.camera.right = 1.6;
  keyLight.shadow.camera.top = 1.6;
  keyLight.shadow.camera.bottom = -1.6;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.015;
  scene.add(keyLight);

  hemiLight = new THREE.HemisphereLight(
    0xebf0f7,
    state.studioDarkMode ? 0x101319 : 0xcdbca3,
    state.studioDarkMode ? 0.24 : 0.42
  );
  scene.add(hemiLight);

  rimLight = new THREE.DirectionalLight(0xeef3ff, state.studioDarkMode ? 1.25 : 0.92);
  rimLight.position.set(2.5, 1.25, -2.0);
  scene.add(rimLight);

  // Suelo invisible capturador de sombra suave debajo del mástil sastre (sin escribir profundidad para evitar recuadro SSAO)
  const floorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShadowMaterial({ opacity: state.studioDarkMode ? 0.24 : 0.14, depthWrite: false })
  );
  floorShadow.rotation.x = -Math.PI * 0.5;
  floorShadow.position.y = -1.39;
  floorShadow.receiveShadow = true;
  scene.add(floorShadow);

  mannequinGroup = new THREE.Group();
  garmentRoot = new THREE.Group();
  scene.add(mannequinGroup, garmentRoot);

  // Cadena EffectComposer: RenderPass -> WoolSSAOPass (DepthTexture) -> OutputPass (ACESFilmic)
  const rw = Math.max(1, Math.round(w * initPr));
  const rh = Math.max(1, Math.round(h * initPr));
  const rtDepth = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
  const composerTarget = new THREE.WebGLRenderTarget(rw, rh, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    depthTexture: rtDepth,
  });
  composer = new EffectComposer(renderer, composerTarget);
  composer.setPixelRatio(initPr);
  composer.setSize(w, h);
  composer.renderTarget2.depthTexture = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);

  composer.addPass(new RenderPass(scene, camera));
  woolSsaoPass = new WoolSSAOPass(camera, rw, rh);
  composer.addPass(woolSsaoPass);
  composer.addPass(new OutputPass());

  isInitialized = true;
  rebuild3dGarment();

  resizeObs = new ResizeObserver(() => {
    if (!renderer || !camera || !containerEl) return;
    const nw = Math.max(240, containerEl.clientWidth);
    const nh = Math.max(240, containerEl.clientHeight);
    const curPr = renderer.getPixelRatio();
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
    composer?.setSize(nw, nh);
    woolSsaoPass?.setSize(Math.round(nw * curPr), Math.round(nh * curPr));
  });
  resizeObs.observe(container);

  const animate = () => {
    rafId = requestAnimationFrame(animate);
    if (document.hidden || state.sweaterViewMode !== '3d' || state.layout === 'editor' || state.layout === 'swatch') {
      return;
    }
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    // Control adaptativo automático de FPS: si baja de 40 FPS limita pixelRatio a 1.5 y pelusa a 2 capas
    if (!fpsDowngraded && rawDt > 0 && rawDt < 0.25) {
      fpsAccum += rawDt;
      fpsFrames += 1;
      if (fpsFrames >= 24) {
        const avgFps = fpsFrames / Math.max(0.01, fpsAccum);
        if (avgFps < 40 && renderer && composer && containerEl) {
          fpsDowngraded = true;
          const cappedPr = Math.min(window.devicePixelRatio || 1, 1.5);
          renderer.setPixelRatio(cappedPr);
          composer.setPixelRatio(cappedPr);
          const cw = Math.max(240, containerEl.clientWidth);
          const ch = Math.max(240, containerEl.clientHeight);
          composer.setSize(cw, ch);
          woolSsaoPass?.setSize(Math.round(cw * cappedPr), Math.round(ch * cappedPr));
          outerFuzzShells.forEach((m) => {
            m.visible = false;
          });
        }
        fpsAccum = 0;
        fpsFrames = 0;
      }
    }

    if (state.autoRotate3D && garmentRoot && mannequinGroup) {
      garmentRoot.rotation.y += dt * 0.45;
      mannequinGroup.rotation.y = garmentRoot.rotation.y;
    }
    controls?.update();

    // Física 4D ligera en GPU: inercia de tela al girar y respiración natural según tensión de lana
    swayTimeAccum += dt;
    const curAz = (garmentRoot?.rotation.y || 0) + (controls?.getAzimuthalAngle() || 0);
    const deltaAz = Math.atan2(Math.sin(curAz - prevAzimuthYaw), Math.cos(curAz - prevAzimuthYaw));
    prevAzimuthYaw = curAz;
    const tensionMobility = Math.max(0.45, 1.45 - (state.yarnTension || 1.2) * 0.45);
    const impulse = Math.max(-0.08, Math.min(0.08, -deltaAz * 0.65)) * tensionMobility;
    swayVelX += (impulse - swaySpringX * 14.0 - swayVelX * 5.2) * dt;
    swaySpringX = Math.max(-0.016, Math.min(0.016, swaySpringX + swayVelX * dt));
    const microBreath = Math.sin(swayTimeAccum * 1.35) * 0.0014 * tensionMobility;
    clothSwayUniform.value.set(swaySpringX + microBreath, Math.cos(swayTimeAccum * 1.1) * 0.0009, swayTimeAccum * 1.6);
    if (composer) {
      composer.render(dt);
    } else if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  };
  animate();

  return true;
}

export function reset3dCamera() {
  if (!camera || !controls || !garmentRoot || !mannequinGroup) return;
  garmentRoot.rotation.y = 0;
  mannequinGroup.rotation.y = 0;
  camera.position.set(0, 0.06, 3.3);
  controls.target.set(0, 0.01, 0);
  controls.update();
}

export function sync3dBackdropTheme() {
  if (!scene || !renderer) return;
  const dark = state.studioDarkMode;
  backdropTex?.dispose();
  backdropTex = createBackdropTexture(dark);
  scene.background = backdropTex;
  scene.environmentIntensity = dark ? 0.22 : 0.3;
  renderer.toneMappingExposure = dark ? 0.94 : 1.02;
  if (keyLight) keyLight.intensity = dark ? 2.05 : 1.92;
  if (rimLight) rimLight.intensity = dark ? 1.25 : 0.92;
  if (hemiLight) {
    hemiLight.groundColor.setHex(dark ? 0x101319 : 0xcdbca3);
    hemiLight.intensity = dark ? 0.24 : 0.42;
  }
}

export function render3dSnapshotDataUrl(): string | null {
  if (!renderer || !scene || !camera) return null;
  if (composer) composer.render();
  else renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

// Renderiza retrato de estudio supermuestreado (alta resolución 1600×1800) preservando cada punto 3D
export function render3dHiResStudioSnapshotDataUrl(targetW = 1600, targetH = 1800): string | null {
  if (!renderer || !scene || !camera || !containerEl) return null;
  const prevW = Math.max(240, containerEl.clientWidth || 640);
  const prevH = Math.max(240, containerEl.clientHeight || 520);
  const prevPr = renderer.getPixelRatio();
  const prevAspect = camera.aspect;

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(targetW, targetH, false);
    camera.aspect = targetW / targetH;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(1);
      composer.setSize(targetW, targetH);
      woolSsaoPass?.setSize(targetW, targetH);
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
    return renderer.domElement.toDataURL('image/png');
  } finally {
    renderer.setPixelRatio(prevPr);
    renderer.setSize(prevW, prevH, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(prevPr);
      composer.setSize(prevW, prevH);
      woolSsaoPass?.setSize(Math.round(prevW * prevPr), Math.round(prevH * prevPr));
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }
}

export function dispose3dEngine() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  resizeObs?.disconnect();
  if (garmentRoot) disposeGroup(garmentRoot);
  if (mannequinGroup) disposeGroup(mannequinGroup);
  outerFuzzShells = [];
  currentTorsoAlbedoTex?.dispose();
  currentTorsoBumpTex?.dispose();
  currentTorsoNormalTex?.dispose();
  currentTorsoRoughTex?.dispose();
  currentTorsoAoTex?.dispose();
  currentTorsoGridTex?.dispose();
  currentSleeveAlbedoTex?.dispose();
  currentSleeveBumpTex?.dispose();
  currentSleeveNormalTex?.dispose();
  currentSleeveAoTex?.dispose();
  currentSleeveGridTex?.dispose();
  currentRibAlbedoTex?.dispose();
  currentRibBumpTex?.dispose();
  currentRibNormalTex?.dispose();
  currentRibAoTex?.dispose();
  nanoKnitAlbedoTex?.dispose();
  nanoKnitNormalTex?.dispose();
  nanoKnitAoTex?.dispose();
  nanoRibAlbedoTex?.dispose();
  nanoRibNormalTex?.dispose();
  nanoRibAoTex?.dispose();
  nanoLinenTex?.dispose();
  nanoKnitAlbedoTex = null;
  nanoKnitNormalTex = null;
  nanoKnitAoTex = null;
  nanoRibAlbedoTex = null;
  nanoRibNormalTex = null;
  nanoRibAoTex = null;
  nanoLinenTex = null;
  nanoLoadStarted = false;
  nanoReady = false;
  transientTexs.forEach((t) => t.dispose());
  transientTexs = [];
  furAlphaCache.forEach((arr) => arr.forEach((t) => t.dispose()));
  furAlphaCache.clear();
  furAlphaTexs.forEach((t) => t.dispose());
  furAlphaTexs = [];
  mannequinLinenTex?.dispose();
  backdropTex?.dispose();
  woolSsaoPass?.dispose();
  composer?.dispose();
  renderer?.dispose();
  isInitialized = false;
}

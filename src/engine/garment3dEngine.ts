import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

let mannequinLinenTex: THREE.CanvasTexture | null = null;
let furAlphaTexs: THREE.CanvasTexture[] = [];
let currentTorsoAlbedoTex: THREE.CanvasTexture | null = null;
let currentTorsoBumpTex: THREE.CanvasTexture | null = null;
let currentTorsoNormalTex: THREE.CanvasTexture | null = null;
let currentTorsoRoughTex: THREE.CanvasTexture | null = null;
let currentTorsoAoTex: THREE.CanvasTexture | null = null;
let currentSleeveAlbedoTex: THREE.CanvasTexture | null = null;
let currentSleeveBumpTex: THREE.CanvasTexture | null = null;
let currentSleeveNormalTex: THREE.CanvasTexture | null = null;
let currentSleeveAoTex: THREE.CanvasTexture | null = null;
let currentRibAlbedoTex: THREE.CanvasTexture | null = null;
let currentRibBumpTex: THREE.CanvasTexture | null = null;
let currentRibNormalTex: THREE.CanvasTexture | null = null;
let currentRibAoTex: THREE.CanvasTexture | null = null;
let transientTexs: THREE.Texture[] = [];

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
        uRadius: { value: 0.088 },
        uIntensity: { value: 0.56 },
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
          const int SAMPLES = 12;
          for (int i = 0; i < SAMPLES; i++) {
            float fi = float(i) + 0.5;
            float angle = fi * 2.39996323; // ángulo áureo para muestreo uniforme sin banding
            float radFrac = sqrt(fi / float(SAMPLES));
            vec2 dir2 = vec2(cos(angle), sin(angle));
            vec2 rotDir = vec2(dir2.x * cR - dir2.y * sR, dir2.x * sR + dir2.y * cR);
            vec3 offsetView = pCenter + (normal * 0.36 + vec3(rotDir * 0.92, 0.25)) * (uRadius * radFrac);

            vec4 proj = uProj * vec4(offsetView, 1.0);
            vec2 sUv = (proj.xy / max(1e-5, proj.w)) * 0.5 + 0.5;
            if (sUv.x > 0.002 && sUv.x < 0.998 && sUv.y > 0.002 && sUv.y < 0.998) {
              float sRawD;
              vec3 sPos = getViewPos(sUv, sRawD);
              float rangeCheck = smoothstep(0.0, 1.0, uRadius * 1.4 / max(0.001, abs(pCenter.z - sPos.z)));
              float isOccluded = step(offsetView.z + 0.0035, sPos.z);
              occ += isOccluded * rangeCheck;
            }
          }

          float ao = 1.0 - clamp((occ / float(SAMPLES)) * uIntensity * 1.45, 0.0, 0.65);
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
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Lienzo avena natural cálido de taller (fiel a los referentes fotográficos)
  ctx.fillStyle = '#C2B29B';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(72, 58, 44, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 3) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(58, 46, 36, 0.38)';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 256);
  ctx.moveTo(192, 0);
  ctx.lineTo(192, 256);
  ctx.stroke();

  mannequinLinenTex = new THREE.CanvasTexture(c);
  mannequinLinenTex.colorSpace = THREE.SRGBColorSpace;
  mannequinLinenTex.wrapS = THREE.RepeatWrapping;
  mannequinLinenTex.wrapT = THREE.RepeatWrapping;
  mannequinLinenTex.repeat.set(2, 2);
  return mannequinLinenTex;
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

// Caches compartidos de texturas alpha para no clonar en cada reconstrucción
const furAlphaCache = new Map<string, THREE.CanvasTexture[]>();
function getFurAlphaTextures(repX: number, repY: number): THREE.CanvasTexture[] {
  if (furAlphaTexs.length !== 3) {
    furAlphaTexs.forEach((t) => t.dispose());
    furAlphaTexs = [];
    const densityCounts = [2800, 1550, 720];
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
        const len = 1.6 + rand() * (3.8 - layer * 0.4);
        const br = Math.round(145 + rand() * 110);
        ctx.strokeStyle = `rgb(${br},${br},${br})`;
        ctx.lineWidth = layer === 0 ? 1.1 : 0.85;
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
  albedoTex: THREE.CanvasTexture,
  fuzzRatio: number,
  repX: number,
  repY: number,
  targetGroup: THREE.Group
) {
  if (!state.realisticTexture || fuzzRatio < 0.08) return;
  const posAttr = baseGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const normAttr = baseGeo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!posAttr || !normAttr) return;

  const offsets = [0.0015, 0.003, 0.0045];
  const baseOpacities = [0.16, 0.095, 0.045];
  const fuzzScale = Math.max(0.45, Math.min(1.2, 0.5 + fuzzRatio * 0.65));
  const alphaClones = getFurAlphaTextures(repX, repY);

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
      opacity: baseOpacities[layerIdx] * fuzzScale,
      depthWrite: false,
      roughness: 0.98,
      metalness: 0.0,
      side: THREE.FrontSide,
    });

    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.castShadow = false;
    shellMesh.receiveShadow = true;
    shellMesh.renderOrder = 2 + layerIdx;
    if (layerIdx === 2) {
      if (fpsDowngraded) shellMesh.visible = false;
      outerFuzzShells.push(shellMesh);
    }
    targetGroup.add(shellMesh);
  });
}

function buildMannequinBust(mode: 'torso' | 'head' | 'none', widthScale: number, heightScale: number): THREE.Group {
  const group = new THREE.Group();
  if (mode === 'none') return group;

  const linenMat = new THREE.MeshStandardMaterial({
    map: createLinenMannequinTexture(),
    roughness: 0.9,
    metalness: 0.0,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#AEB4BE',
    metalness: 0.85,
    roughness: 0.24,
  });

  if (mode === 'head') {
    const pts = [
      new THREE.Vector2(0.0, -0.56),
      new THREE.Vector2(0.14, -0.56),
      new THREE.Vector2(0.15, -0.34),
      new THREE.Vector2(0.28, -0.18),
      new THREE.Vector2(0.31, 0.05),
      new THREE.Vector2(0.29, 0.24),
      new THREE.Vector2(0.18, 0.38),
      new THREE.Vector2(0.0, 0.42),
    ];
    const headGeo = new THREE.LatheGeometry(pts, 40);
    const headMesh = new THREE.Mesh(headGeo, linenMat);
    headMesh.receiveShadow = true;
    headMesh.castShadow = true;
    group.add(headMesh);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 32), metalMat);
    base.position.y = -0.58;
    group.add(base);
    return group;
  }

  // Maniquí sastre torso + cuello + tapa metálica superior (fiel a estudio 3D)
  const wS = Math.max(0.76, Math.min(1.24, widthScale));
  const hS = Math.max(0.76, Math.min(1.22, heightScale));

  const torsoPts = [
    new THREE.Vector2(0.0, -0.77 * hS),
    new THREE.Vector2(0.326 * wS, -0.77 * hS),
    new THREE.Vector2(0.338 * wS, -0.58 * hS),
    new THREE.Vector2(0.312 * wS, -0.22 * hS),
    new THREE.Vector2(0.36 * wS, 0.14 * hS),
    new THREE.Vector2(0.346 * wS, 0.36 * hS),
    new THREE.Vector2(0.242 * wS, 0.49 * hS),
    new THREE.Vector2(0.15 * wS, 0.56 * hS),
    new THREE.Vector2(0.145 * wS, 0.78 * hS),
    new THREE.Vector2(0.0, 0.79 * hS),
  ];
  const bustGeo = new THREE.LatheGeometry(torsoPts, 48);
  bustGeo.scale(1, 1, 0.54);
  const bustMesh = new THREE.Mesh(bustGeo, linenMat);
  bustMesh.receiveShadow = true;
  bustMesh.castShadow = true;
  group.add(bustMesh);

  // Tapa metálica torneada en tope del cuello
  const capGeo = new THREE.CylinderGeometry(0.15 * wS, 0.154 * wS, 0.045, 36);
  capGeo.scale(1, 1, 0.62);
  const capMesh = new THREE.Mesh(capGeo, metalMat);
  capMesh.position.y = 0.8 * hS;
  capMesh.castShadow = true;
  group.add(capMesh);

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
    [-0.77 * hS, 0.326 * wS],
    [-0.58 * hS, 0.338 * wS],
    [-0.22 * hS, 0.312 * wS],
    [0.14 * hS, 0.36 * wS],
    [0.36 * hS, 0.346 * wS],
    [0.49 * hS, 0.242 * wS],
    [0.56 * hS, 0.15 * wS],
    [0.78 * hS, 0.145 * wS],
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
  return { mRx, mRz: mRx * 0.54 };
}

function torsoDepthAtYNorm(yNorm: number, effW: number, isPoncho: boolean, isTunic: boolean): number {
  if (isPoncho) {
    return (0.125 + 0.255 * Math.pow(yNorm, 0.76)) * effW;
  }
  // Profundidad lateral anatómica estilizada (~13-14% más esbelta sin efecto barril)
  const baseZ = sampleSmoothCurve(yNorm, [
    [0.0, 0.104],
    [0.12, 0.166],
    [0.24, 0.204],
    [0.42, 0.214],
    [0.66, 0.186],
    [0.89, isTunic ? 0.208 : 0.194],
    [1.0, isTunic ? 0.2 : 0.19],
  ]);
  return baseZ * effW;
}

function boleroOpenHalfAngleAtV(v: number): number {
  // Transición curva continua del escote y abertura frontal paralela (~6.4 cm) hasta la pretina
  const approxRx = sampleSmoothCurve(v, [
    [0.0, 0.168],
    [0.12, 0.305],
    [0.24, 0.388],
    [0.4, 0.394],
    [0.65, 0.354],
    [0.89, 0.362],
    [1.0, 0.362],
  ]);
  const halfGap = v <= 0.56 ? 0.096 - 0.062 * smoothstep01(v / 0.56) : 0.034;
  return Math.asin(Math.min(0.62, halfGap / Math.max(0.14, approxRx)));
}

function evalTorsoPoint(p: TorsoParams, theta: number, v: number): THREE.Vector3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  let rx: number;
  if (p.isPoncho) {
    // Capa poncho natural caída sobre hombros y codos sin campana rígida horizontal
    rx = (0.172 + 0.505 * Math.pow(v, 0.72)) * p.effW;
  } else {
    const neckRx = p.isBoat ? 0.222 : 0.168;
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
            [0.12, 0.296],
            [0.24, 0.372],
            [0.4, 0.386],
            [0.65, 0.352],
            [0.89, p.isTunic ? 0.384 : 0.36],
            [1.0, p.isTunic ? 0.382 : 0.36],
          ]);
    rx = baseRx * p.effW;
  }

  let yBase: number;
  if (p.isPoncho) {
    // Dobladillo en pico diamante con ondas suaves de caída textil en capa tejida
    const hemRipple = Math.sin(theta * 6 + 0.35) * 0.011 * p.effH;
    const hemAtTheta = -0.22 * p.effH - 0.36 * p.effH * Math.pow(Math.abs(sinT), 1.35) + hemRipple;
    yBase = p.topY + (hemAtTheta - p.topY) * Math.pow(v, 0.94);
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
      [0.35, 0.506 * p.effH],
      [0.72, 0.442 * p.effH],
      [1.0, 0.392 * p.effH],
    ]);
  } else {
    const shoulderY = 0.392 * p.effH;
    const tBelow = (v - 0.24) / 0.76;
    yBase = shoulderY + (p.botY - shoulderY) * tBelow;
  }

  let neckDrop = 0;
  if (p.isPoncho) {
    // Escote redondo con pequeña abertura frontal henley/V como en poncho jacquard real
    const absCos = Math.abs(cosT);
    const slitFactor = sinT > 0 && absCos < 0.22 ? 1 - smoothstep01(absCos / 0.22) : 0;
    neckDrop =
      (sinT > 0 ? 0.038 * p.effH * Math.pow(sinT, 1.5) : 0.014 * p.effH * Math.pow(-sinT, 1.4)) +
      0.095 * p.effH * slitFactor;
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
    } else if (p.type === 'hoodie') {
      neckDrop = 0.115 * p.effH * Math.pow(sinT, 1.45);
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

  // Micro-caída sutil sobre pretina sin abultar hacia los lados (se anula a 0 en v>=0.96 para empatar perfecto con la pretina)
  let blouseRadial = 0;
  if (!p.isPoncho && !p.isBolero && v > 0.78 && v < 0.96) {
    const blouseT = (v - 0.78) / 0.18;
    const blouseEnv = Math.sin(Math.max(0, Math.min(1, blouseT)) * Math.PI);
    blouseRadial =
      0.004 * p.effW * Math.pow(blouseEnv, 0.9) + Math.sin(theta * 7 + v * 26) * 0.0018 * blouseEnv;
    y -= 0.004 * p.effH * blouseEnv;
  }

  // Pliegues orgánicos en axilas + pliegues verticales profundos de capa en poncho
  const armpitCrease =
    !p.isPoncho && v > 0.22 && v < 0.52
      ? Math.sin(y * 34 + sinT * 3.5) * 0.0038 * lateralEnv * Math.sin(((v - 0.22) / 0.3) * Math.PI)
      : 0;
  const approxX = -cosT * rx;
  const approxZ = sinT * rz;
  const fbmWave = fbm3D(approxX * 4.5, y * 5.8, approxZ * 4.5) * 0.004 * midEnv;

  const ponchoFoldEnv = Math.pow(v, 1.05);
  const drapeWave = p.isPoncho
    ? (Math.sin(theta * 6 + 0.35) * 0.034 + Math.cos(theta * 9 - v * 1.1) * 0.015) * ponchoFoldEnv
    : (Math.sin(theta * 6 + v * 2.2) * 0.0034 + Math.cos(theta * 3 - v * 3.1) * 0.0022) * midEnv +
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

// Geometría paramétrica unificada de alta subdivisión (incluye apertura curva frontal de Bolero)
function buildTorsoGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 112;
  const segV = 88;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const totalSpanY = Math.max(0.2, p.topY - p.botY);

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const openHalf = p.isBolero ? boleroOpenHalfAngleAtV(v) : 0;
    const thetaStart = p.isBolero ? Math.PI * 0.5 + openHalf : 0;
    const thetaSpan = p.isBolero ? Math.PI * 2 - 2 * openHalf : Math.PI * 2;
    for (let iu = 0; iu <= segU; iu++) {
      const uRaw = iu / segU;
      const theta = thetaStart + uRaw * thetaSpan;
      const uTex = theta / (Math.PI * 2);
      const pt = evalTorsoPoint(p, theta, v);
      positions.push(pt.x, pt.y, pt.z);
      const uvY = Math.max(0.002, Math.min(0.998, 1 - (p.topY - pt.y) / totalSpanY));
      uvs.push(uTex, uvY);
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

// Banda plana biselada continua para cuellos en V y tapeta vertical sin deformaciones de escala ni z-fighting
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
  const profile: [number, number][] = [
    [hw, 0],
    [hw * 0.88, hd * 0.82],
    [hw * 0.58, hd],
    [-hw * 0.58, hd],
    [-hw * 0.88, hd * 0.82],
    [-hw, 0],
    [-hw * 0.86, -hd * 0.86],
    [hw * 0.86, -hd * 0.86],
  ];
  const pLen = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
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

    // UVs transversales finas: u avanza a lo largo de la tira creando canaletas delicadas de punto elástico
    const uAlong = accumLen * 0.95;
    for (let k = 0; k <= pLen; k++) {
      const [pw, pn] = profile[k % pLen];
      const vx = P.x + W.x * pw + N.x * pn;
      const vy = P.y + W.y * pw + N.y * pn;
      const vz = P.z + W.z * pw + N.z * pn;
      positions.push(vx, vy, vz);
      uvs.push(uAlong, k / pLen);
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Cuello redondo toroidal redondeado que abraza el cuello del maniquí sin bordes levantados ni espacios laterales
function buildRolledCrewCollar(
  p: TorsoParams,
  rxProf: number,
  ryProf: number,
  liftY: number,
  inwardPull = 0.008
): THREE.BufferGeometry {
  const segU = 84;
  const segP = 18;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  let accumLen = 0;
  let prevP: THREE.Vector3 | null = null;
  for (let iu = 0; iu <= segU; iu++) {
    const theta = (iu / segU) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const edgePt = evalTorsoPoint(p, theta, 0);
    // Centra el anillo acanalado ligeramente hacia adentro del maniquí para contacto hermético sin aire lateral
    edgePt.x += cosT * inwardPull;
    edgePt.z -= sinT * inwardPull * 0.75;
    edgePt.y += liftY;
    if (prevP) accumLen += edgePt.distanceTo(prevP);
    prevP = edgePt.clone();

    const radialOut = new THREE.Vector3(-cosT, 0, sinT).normalize();
    const tiltIn = new THREE.Vector3(cosT * 0.45, 0.89, -sinT * 0.45).normalize();

    for (let ip = 0; ip <= segP; ip++) {
      const k = ip / segP;
      const phi = k * Math.PI * 2;
      const cr = Math.cos(phi) * rxProf;
      const cy = Math.sin(phi) * ryProf;
      const vx = edgePt.x + radialOut.x * cr + tiltIn.x * cy;
      const vy = edgePt.y + radialOut.y * cr + tiltIn.y * cy;
      const vz = edgePt.z + radialOut.z * cr + tiltIn.z * cy;
      pos.push(vx, vy, vz);
      uvs.push(accumLen * 0.96, k);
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Capucha tejida acogedora estilo Image 8: borde frontal mullido sin puntas laterales y caída plegada natural sobre espalda
function buildFoldedHoodGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 64;
  const segV = 36;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const { effW, effH } = p;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    let hoodReach: number;
    let hoodThick: number;
    if (v <= 0.38) {
      const tIn = v / 0.38;
      hoodReach = Math.sin(tIn * Math.PI * 0.5);
      hoodThick = -0.003 * (1 - tIn);
    } else if (v <= 0.56) {
      const tRim = (v - 0.38) / 0.18;
      hoodReach = 1.0 + Math.sin(tRim * Math.PI) * 0.06;
      hoodThick = 0.028 * tRim;
    } else {
      const tOut = (v - 0.56) / 0.44;
      hoodReach = 1.0 - tOut * 0.08;
      hoodThick = 0.028 - tOut * 0.019;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = 0.5 * Math.PI + u * 2.0 * Math.PI;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Envolventes C∞ continuas: cero escalones en sinT=0.2 ni puntas laterales agudas
      const frontAmt = Math.pow(Math.max(0, sinT), 1.35);
      const backAmt = Math.pow(smoothstep01((-sinT + 0.55) / 1.55), 1.12);
      const sideBell = Math.sin(u * Math.PI);
      const sideShoulder = Math.pow(sideBell, 0.85) * (1 - frontAmt * 0.68);
      const basePt = evalTorsoPoint(p, theta, 0);

      // En espalda cae suavemente desde cerca del cuello hacia atrás sobre trapecio/espalda (no cilindro vertical rígido)
      const hoodCascadeFrac = smoothstep01((v - 0.14) / 0.72);
      const spreadOut =
        hoodReach * (0.056 * effW * sideShoulder + 0.082 * effW * backAmt * (0.45 + 0.55 * hoodCascadeFrac));
      const cuffRise =
        hoodReach * (0.008 * effH * (1 - backAmt * 0.45) * Math.pow(sideBell, 1.35) + 0.02 * effH * backAmt * (1 - hoodCascadeFrac * 0.78));
      const backCascade = hoodReach * backAmt * 0.245 * effH * hoodCascadeFrac;
      const frontTaperDrop = frontAmt * hoodReach * 0.016 * effH;

      const crownCrease = Math.cos((u - 0.5) * Math.PI * 2.4) * 0.014 * backAmt * hoodReach;
      const backBulgeZ = hoodReach * backAmt * (0.06 + 0.145 * hoodCascadeFrac) * effW + crownCrease;
      const frontBrimZ = hoodReach * (1 - backAmt) * 0.024 * effW;

      const nOutX = -cosT * (0.38 + 0.44 * backAmt);
      const nOutY = 0.48 + 0.2 * (1 - hoodCascadeFrac);
      const nOutZ = sinT * 0.75;
      const nLen = Math.hypot(nOutX, nOutY, nOutZ) || 1;

      const x = basePt.x - cosT * spreadOut + (nOutX / nLen) * hoodThick * (0.38 + 0.62 * sideBell);
      const y = basePt.y + 0.002 + cuffRise - backCascade - frontTaperDrop + (nOutY / nLen) * hoodThick * 0.6;
      let z = basePt.z + frontBrimZ - backBulgeZ + (nOutZ / nLen) * hoodThick;
      if (backAmt > 0.32 && v > 0.22) {
        z = Math.min(z, -0.156 * effW - backAmt * (0.042 + 0.088 * hoodCascadeFrac) * effW * hoodReach);
      }

      pos.push(x, y, z);
      uvs.push(u * 1.4, (v <= 0.5 ? v * 2 : 2 - v * 2) * 0.85);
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Cuello Chal acolchado y doblado sobre clavículas sin aletas en los lados del cuello
function buildShawlCollarGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 72;
  const segP = 16;
  const pos: number[] = [];
  const uvs: number[] = [];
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
    // Retrae suavemente el canto interno contra el cuello en costados y nuca (cero orejas laterales)
    base.x += cosT * 0.013 * (1 - Math.max(0, sinT));
    base.z -= sinT * 0.005 * (1 - Math.max(0, sinT));
    if (prevP) accumLen += base.distanceTo(prevP);
    prevP = base.clone();

    const backMix = smoothstep01((-sinT + 0.45) / 1.45);
    const sideLapel = Math.pow(Math.abs(cosT), 1.15) * smoothstep01((sinT + 0.65) / 1.45);
    const taperFront = Math.min(1, smoothstep01((1 - sinT) / 0.85));
    const collarW = (0.056 + 0.034 * sideLapel + 0.022 * backMix) * Math.min(1.12, effW);
    const rollThick = (0.014 + 0.016 * taperFront) * Math.min(1.12, effW);

    // Normal inclinada hacia clavículas y frente para que la solapa repose apoyada sobre los hombros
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
      uvs.push(accumLen * 0.94, k);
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
  const idx: number[] = [];
  const { effW, effH } = p;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = 0.58 * Math.PI + u * 1.84 * Math.PI;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const base = evalTorsoPoint(p, theta, 0);
      const edgeProx = Math.max(0, 1 - Math.min(u, 1 - u) * 3.8);

      // 0..0.24 cuello ceñido al maniquí; 0.24..1.0 solapa doblada curva sobre la caída del hombro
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bolsillos parche 3D tejidos con bisel suave + sombreado textil por vértice (sin líneas negras) y puño superior
function buildPatchPocketGroup(
  p: TorsoParams,
  torsoMat: THREE.MeshPhysicalMaterial,
  ribMat: THREE.MeshPhysicalMaterial
): THREE.Group {
  const grp = new THREE.Group();
  const pocketMat = torsoMat.clone();
  pocketMat.side = THREE.DoubleSide;
  pocketMat.vertexColors = true;
  const totalSpanY = Math.max(0.2, p.topY - p.botY);

  ([-1, 1] as const).forEach((pSide) => {
    const segU = 20;
    const segV = 18;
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
        const outOffset = 0.0012 + 0.0115 * bevel;
        pos.push(basePt.x + nx * outOffset, basePt.y, basePt.z + nz * outOffset);
        uvs.push(theta / (Math.PI * 2), Math.max(0.002, Math.min(0.998, 1 - (p.topY - basePt.y) / totalSpanY)));
        const aoShade = 0.84 + 0.16 * bevel;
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
      pt.addScaledVector(N, 0.004 + 0.006 * endDrop);
      cuffPts.push(pt);
      cuffNorms.push(N);
    }
    const topCuffMesh = new THREE.Mesh(
      buildContouredRibStrip(cuffPts, cuffNorms, 0.02 * Math.min(1.12, p.effW), 0.011, false),
      ribMat
    );
    topCuffMesh.castShadow = true;
    topCuffMesh.receiveShadow = true;
    grp.add(topCuffMesh);
  });

  return grp;
}

// Bolsillo canguro trapezoidal ancho (~45° diagonales estilo Image 8) con sombreado suave en costuras
function buildContouredPocketGeometry(p: TorsoParams): THREE.BufferGeometry {
  const segU = 30;
  const segV = 20;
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
      const seamY = smoothstep01(ty / 0.12) * (1 - smoothstep01((ty - 0.88) / 0.12));
      const seamX = Math.sin(tx * Math.PI);
      const outOffset = 0.002 + 0.0105 * seamY * (0.45 + 0.55 * seamX);
      pos.push(basePt.x + nx * outOffset, basePt.y, basePt.z + nz * outOffset);
      uvs.push(theta / (Math.PI * 2), Math.max(0.002, Math.min(0.998, 1 - (p.topY - basePt.y) / totalSpanY)));
      const aoTopEdge = ty < 0.16 ? 0.86 + 0.14 * (ty / 0.16) : 1.0;
      const aoSide = 0.91 + 0.09 * Math.sin(tx * Math.PI);
      const aoShade = aoTopEdge * aoSide;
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

  const bicepR = isOversized ? 0.128 : 0.114;
  const wristR = isOversized ? 0.098 : isBolero ? 0.086 : 0.09;

  const rootX = side * (isOversized ? 0.25 : 0.23) * effW;
  const rootY = (isOversized ? 0.24 : 0.295) * effH;
  const shX = side * (isOversized ? 0.372 : 0.338) * effW;
  const shY = (isOversized ? 0.248 : 0.295) * effH;
  const midX = side * ((isOversized ? 0.39 : 0.362) * effW + bicepR * 0.84);
  const midY = (isBolero ? -0.05 : -0.11) * effH;
  const endX = side * ((isOversized ? 0.394 : 0.372) * effW + wristR + 0.012);
  const endY = (isBolero ? -0.39 : isCropped ? -0.41 : -0.555) * effH;

  // Trayectoria caída vertical natural con mínima inclinación relajada hacia el frente
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(rootX, rootY, -0.012),
    new THREE.Vector3(shX, shY, -0.012),
    new THREE.Vector3(midX, midY, 0.014),
    new THREE.Vector3(endX, endY, 0.032),
  ]);

  const cuffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(endX, endY + 0.012, 0.032),
    new THREE.Vector3(endX + side * 0.002, endY - (isBolero ? 0.09 : 0.098), 0.036),
  ]);

  const makeTaperedTube = (c: THREE.CatmullRomCurve3, segs: number, rStart: number, rEnd: number, tuckCap: boolean) => {
    const radSegs = tuckCap ? 44 : 24;
    const frames = c.computeFrenetFrames(segs, false);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const P = c.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const capFactor = tuckCap && t < 0.08 ? 0.88 + smoothstep01(t / 0.08) * 0.12 : 1.0;

      // Arrugas horizontales en axila, cara interna del codo y apilamiento suave justo encima del puño (nulo en t=1)
      const endFade = 1 - smoothstep01((t - 0.94) / 0.06);
      const armpitEnv = tuckCap ? Math.exp(-Math.pow((t - 0.2) / 0.095, 2)) : 0;
      const elbowEnv = tuckCap ? Math.exp(-Math.pow((t - 0.54) / 0.125, 2)) : 0;
      const cuffEnv = tuckCap ? Math.exp(-Math.pow((t - 0.87) / 0.06, 2)) * endFade : 0;
      const gravitySlack = tuckCap ? Math.sin(t * Math.PI) * 0.0045 * endFade : 0;

      for (let j = 0; j <= radSegs; j++) {
        const phi = (j / radSegs) * Math.PI * 2;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const innerSide = Math.max(0, -cosP * side);
        const fbm = tuckCap ? fbm3D(P.x * 7.2 + cosP * 0.8, P.y * 8.4 + t * 2.5, P.z * 7.2 + sinP * 0.8) : 0;
        const elbowWrinkle = Math.sin(t * Math.PI * 18 + fbm * 2.0) * 0.0058 * elbowEnv * (0.28 + innerSide * 0.9);
        const armpitWrinkle = Math.sin(t * Math.PI * 14 - phi * 1.5) * 0.0046 * armpitEnv * (0.4 + innerSide * 0.75);
        const cuffStack = (0.0045 + Math.sin(t * Math.PI * 26 + cosP * 0.8) * 0.0038) * cuffEnv;
        const foldRipple = tuckCap ? elbowWrinkle + armpitWrinkle + cuffStack + fbm * 0.0024 * endFade : 0;

        const rad = ((rStart + (rEnd - rStart) * t) * capFactor + foldRipple) * (1 - 0.055 * Math.abs(sinP));
        const vx = P.x + rad * (cosP * N.x + sinP * B.x);
        const vy = P.y + rad * (cosP * N.y + sinP * B.y) - gravitySlack * (1 - Math.abs(sinP) * 0.5);
        const vz = P.z + rad * (cosP * N.z + sinP * B.z);
        pos.push(vx, vy, vz);
        uv.push(j / radSegs, 1 - t);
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
    cuffGeo: makeTaperedTube(cuffCurve, 12, wristR * 0.995, wristR * 0.94, false),
  };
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
  const mat = new THREE.MeshPhysicalMaterial({
    color: btnHex,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
  });
  const threadMat = new THREE.MeshStandardMaterial({
    color: shadeColor(btnHex, -22),
    roughness: 0.88,
  });
  const holeMat = new THREE.MeshStandardMaterial({
    color: shadeColor(btnHex, -48),
    roughness: 0.95,
  });
  const buttonholeMat = new THREE.MeshStandardMaterial({
    color: shadeColor(ribHex, -18),
    roughness: 0.95,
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

  const r = type === 'polo' ? 0.02 : 0.026;
  // Perfil cóncavo biselado de botón de asta/madera real
  const cupPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 0.94, 0),
    new THREE.Vector2(r * 1.03, 0.0028),
    new THREE.Vector2(r * 0.96, 0.0068),
    new THREE.Vector2(r * 0.76, 0.0074),
    new THREE.Vector2(r * 0.52, 0.0042),
    new THREE.Vector2(0, 0.0036),
  ];
  const cupGeo = new THREE.LatheGeometry(cupPts, 28);
  cupGeo.rotateX(Math.PI * 0.5);

  const holeGeo = new THREE.CylinderGeometry(r * 0.095, r * 0.095, 0.002, 10);
  holeGeo.rotateX(Math.PI * 0.5);

  const holeSpread = r * 0.27;
  const loopCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-holeSpread, holeSpread, 0.0036),
    new THREE.Vector3(0, 0, 0.0072),
    new THREE.Vector3(holeSpread, -holeSpread, 0.0036),
  ]);
  const loopCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(holeSpread, holeSpread, 0.0036),
    new THREE.Vector3(0, 0, 0.0074),
    new THREE.Vector3(-holeSpread, -holeSpread, 0.0036),
  ]);
  const stitchGeo1 = new THREE.TubeGeometry(loopCurve1, 8, Math.max(0.0012, r * 0.068), 6, false);
  const stitchGeo2 = new THREE.TubeGeometry(loopCurve2, 8, Math.max(0.0012, r * 0.068), 6, false);

  ys.forEach((by) => {
    const zPos = surfaceFrontZAtY(by) + 0.0175;
    // Ojal horizontal tejido sobre la tapeta debajo de cada botón
    const slitMesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.14, r * 1.15, 4, 8), buttonholeMat);
    slitMesh.rotation.z = Math.PI * 0.5;
    slitMesh.scale.set(1, 1, 0.25);
    slitMesh.position.set(0, by, zPos - 0.0008);
    grp.add(slitMesh);

    const btnMesh = new THREE.Mesh(cupGeo, mat);
    btnMesh.position.set(0, by, zPos);
    btnMesh.castShadow = true;
    grp.add(btnMesh);

    // 4 orificios oscuros del botón + hilos curvos tejidos en cruz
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

function build3dAccessories(
  type: string,
  torsoMat: THREE.MeshPhysicalMaterial,
  ribMat: THREE.MeshPhysicalMaterial
): THREE.Group {
  const grp = new THREE.Group();
  if (type === 'beanie') {
    const cuffMeshMat = torsoMat; // Reutilizamos DoubleSide limpio en gorro/accesorios
    void cuffMeshMat;
    // Doblez acanalado ancho — puntos ordenados de ABAJO hacia ARRIBA para normales exteriores correctas en LatheGeometry
    const brimPts = [
      new THREE.Vector2(0.285, -0.21),
      new THREE.Vector2(0.325, -0.21),
      new THREE.Vector2(0.352, -0.175),
      new THREE.Vector2(0.356, -0.095),
      new THREE.Vector2(0.345, -0.025),
      new THREE.Vector2(0.305, -0.015),
    ];
    const brimGeo = new THREE.LatheGeometry(brimPts, 56);
    const brimMat = ribMat.clone();
    brimMat.side = THREE.DoubleSide;
    const brim = new THREE.Mesh(brimGeo, brimMat);
    brim.castShadow = true;
    grp.add(brim);

    // Copa del gorro — puntos ordenados de ABAJO hacia ARRIBA (encima del maniquí r_max=0.31)
    const crownPts = [
      new THREE.Vector2(0.318, -0.09),
      new THREE.Vector2(0.338, 0.02),
      new THREE.Vector2(0.336, 0.14),
      new THREE.Vector2(0.312, 0.25),
      new THREE.Vector2(0.262, 0.345),
      new THREE.Vector2(0.185, 0.415),
      new THREE.Vector2(0.095, 0.455),
      new THREE.Vector2(0.0, 0.468),
    ];
    const crownMat = torsoMat.clone();
    crownMat.side = THREE.DoubleSide;
    const crown = new THREE.Mesh(new THREE.LatheGeometry(crownPts, 56), crownMat);
    crown.castShadow = true;
    grp.add(crown);

    // Pompón esponjoso compuesto por mechones 3D
    const pomGrp = new THREE.Group();
    pomGrp.position.y = 0.52;
    const basePom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 24), ribMat);
    basePom.castShadow = true;
    pomGrp.add(basePom);
    for (let i = 0; i < 22; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 22);
      const th = Math.PI * (1 + Math.sqrt(5)) * i;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), ribMat);
      puff.position.set(
        0.08 * Math.sin(phi) * Math.cos(th),
        0.08 * Math.cos(phi),
        0.08 * Math.sin(phi) * Math.sin(th)
      );
      pomGrp.add(puff);
    }
    grp.add(pomGrp);
  } else if (type === 'mittens') {
    [-1, 1].forEach((side) => {
      const mGrp = new THREE.Group();
      mGrp.position.set(side * 0.34, 0, 0);
      mGrp.rotation.z = side * -0.06;

      const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 12, 28), torsoMat);
      palm.scale.set(1, 1, 0.55);
      palm.position.y = 0.1;
      palm.castShadow = true;
      mGrp.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 8, 20), torsoMat);
      thumb.scale.set(1, 1, 0.72);
      thumb.position.set(-side * 0.18, -0.02, 0.03);
      thumb.rotation.z = side * 0.65;
      thumb.castShadow = true;
      mGrp.add(thumb);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.22, 28), ribMat);
      cuff.scale.set(1, 1, 0.62);
      cuff.position.y = -0.26;
      cuff.castShadow = true;
      mGrp.add(cuff);

      grp.add(mGrp);
    });
  } else {
    // Par de calcetines 3D
    [-1, 1].forEach((side) => {
      const sGrp = new THREE.Group();
      sGrp.position.set(side * 0.35, 0.06, 0);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.62, 28), torsoMat);
      leg.position.y = 0.14;
      leg.castShadow = true;
      sGrp.add(leg);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.148, 0.16, 28), ribMat);
      cuff.position.y = 0.49;
      cuff.castShadow = true;
      sGrp.add(cuff);

      const footCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.14, 0),
        new THREE.Vector3(side * 0.05, -0.26, 0.16),
        new THREE.Vector3(side * 0.08, -0.28, 0.42),
      ]);
      const foot = new THREE.Mesh(new THREE.TubeGeometry(footCurve, 20, 0.13, 24, false), torsoMat);
      foot.castShadow = true;
      sGrp.add(foot);

      const heel = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 20), ribMat);
      heel.position.set(0, -0.22, -0.05);
      sGrp.add(heel);

      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 20), ribMat);
      toe.position.set(side * 0.08, -0.28, 0.44);
      sGrp.add(toe);

      grp.add(sGrp);
    });
  }
  return grp;
}

export function rebuild3dGarment() {
  if (!isInitialized || !garmentRoot || !mannequinGroup || !scene) return;

  outerFuzzShells = [];
  transientTexs.forEach((t) => t.dispose());
  transientTexs = [];
  disposeGroup(garmentRoot);
  disposeGroup(mannequinGroup);

  const pbr = build3dGarmentTextures();
  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const gaugeBump = state.gauge === 'chunky' ? 0.052 : state.gauge === 'fine' ? 0.024 : 0.038;
  const bumpScale = state.realisticTexture ? gaugeBump * (0.45 + (state.yarnLook / 100) * 0.65) : 0.005;
  const fuzzRatio = Math.max(0.1, (state.yarnFuzz ?? yarnProf.fuzz) / 100);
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

  currentTorsoAlbedoTex = swapTex(currentTorsoAlbedoTex, pbr.torsoAlbedo, true);
  currentTorsoBumpTex = swapTex(currentTorsoBumpTex, pbr.torsoBump, false);
  currentTorsoNormalTex = swapTex(currentTorsoNormalTex, pbr.torsoNormal, false);
  currentTorsoRoughTex = swapTex(currentTorsoRoughTex, pbr.torsoRoughness, false);
  currentTorsoAoTex = swapTex(currentTorsoAoTex, pbr.torsoAo, false);
  currentSleeveAlbedoTex = swapTex(currentSleeveAlbedoTex, pbr.sleeveAlbedo, true);
  currentSleeveBumpTex = swapTex(currentSleeveBumpTex, pbr.sleeveBump, false);
  currentSleeveNormalTex = swapTex(currentSleeveNormalTex, pbr.sleeveNormal, false);
  currentSleeveAoTex = swapTex(currentSleeveAoTex, pbr.sleeveAo, false);
  currentRibAlbedoTex = swapTex(currentRibAlbedoTex, pbr.ribAlbedo, true, 3, 1);
  currentRibBumpTex = swapTex(currentRibBumpTex, pbr.ribBump, false, 3, 1);
  currentRibNormalTex = swapTex(currentRibNormalTex, pbr.ribNormal, false, 3, 1);
  currentRibAoTex = swapTex(currentRibAoTex, pbr.ribAo, false, 3, 1);

  const normPower = state.realisticTexture ? 0.95 + (state.yarnLook / 100) * 0.45 : 0.25;
  const torsoMat = new THREE.MeshPhysicalMaterial({
    map: currentTorsoAlbedoTex,
    normalMap: currentTorsoNormalTex,
    normalScale: new THREE.Vector2(normPower, normPower),
    bumpMap: currentTorsoBumpTex,
    bumpScale,
    aoMap: currentTorsoAoTex,
    aoMapIntensity: 0.6,
    roughnessMap: currentTorsoRoughTex,
    roughness: 0.95,
    metalness: 0.0,
    specularIntensity: 0.05,
    sheen: fuzzRatio * 0.68,
    sheenRoughness: 0.88,
    sheenColor,
  });

  const sleeveMat = new THREE.MeshPhysicalMaterial({
    map: currentSleeveAlbedoTex,
    normalMap: currentSleeveNormalTex,
    normalScale: new THREE.Vector2(normPower, normPower),
    bumpMap: currentSleeveBumpTex,
    bumpScale,
    aoMap: currentSleeveAoTex,
    aoMapIntensity: 0.6,
    roughness: 0.95,
    metalness: 0.0,
    specularIntensity: 0.05,
    sheen: fuzzRatio * 0.68,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(shadeColor(state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves, 32)),
  });

  const ribMat = new THREE.MeshPhysicalMaterial({
    map: currentRibAlbedoTex,
    normalMap: currentRibNormalTex,
    normalScale: new THREE.Vector2(normPower * 1.15, normPower * 1.15),
    bumpMap: currentRibBumpTex,
    bumpScale: bumpScale * 1.1,
    aoMap: currentRibAoTex,
    aoMapIntensity: 0.48,
    roughness: 0.92,
    metalness: 0.0,
    specularIntensity: 0.06,
    sheen: 0.9,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color('#DECBB4'),
  });

  const makeScaledRibMat = (repX: number, repY = 1, doubleSide = false) => {
    const cloneRib = (src: THREE.CanvasTexture | null) => {
      if (!src) return null;
      const t = src.clone();
      t.repeat.set(repX, repY);
      t.needsUpdate = true;
      transientTexs.push(t);
      return t;
    };
    const m = ribMat.clone();
    m.map = cloneRib(currentRibAlbedoTex);
    m.normalMap = cloneRib(currentRibNormalTex);
    m.bumpMap = cloneRib(currentRibBumpTex);
    m.aoMap = cloneRib(currentRibAoTex);
    if (doubleSide) m.side = THREE.DoubleSide;
    return m;
  };
  const cuffRibMat = makeScaledRibMat(1.55, 0.85);
  const neckRibMat = makeScaledRibMat(1.9, 0.85, true);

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

  // 1. Torso 3D + 3 capas concéntricas de pelusa de lana (Shell Texturing)
  const torsoGeo = buildTorsoGeometry(torsoP);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  garmentRoot.add(torsoMesh);
  addFurShellLayers(torsoGeo, currentTorsoAlbedoTex, fuzzRatio, 5, 5, garmentRoot);

  // 2. Pretina acanalada inferior empatada exactamente con el borde inferior del torso (v=1.0, cero aletas laterales)
  const seamLeft = evalTorsoPoint(torsoP, Math.PI, 1.0);
  const seamFront = evalTorsoPoint(torsoP, Math.PI * 0.5, 1.0);
  const rxEdge = Math.abs(seamLeft.x);
  const rzEdge = Math.abs(seamFront.z);
  const hemTopRx = rxEdge * 0.998;
  const hemBotRx = rxEdge * 0.948;
  const hemTopRz = rzEdge * 0.998;
  const hemBotRz = rzEdge * 0.948;

  if (!isPoncho && !isBolero) {
    const hemPts = [
      new THREE.Vector2(Math.max(0.1, hemBotRx - 0.022), botY - 0.092),
      new THREE.Vector2(hemBotRx, botY - 0.086),
      new THREE.Vector2(hemTopRx * 0.985, botY - 0.03),
      new THREE.Vector2(hemTopRx, botY + 0.002),
      new THREE.Vector2(Math.max(0.1, hemTopRx - 0.02), botY + 0.016),
    ];
    const hemGeo = new THREE.LatheGeometry(hemPts, 64);
    hemGeo.scale(1, 1, hemTopRz / Math.max(0.1, hemTopRx));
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
    const bolHemMat = ribMat.clone();
    bolHemMat.side = THREE.DoubleSide;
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
    // Cuello redondo ribeteado con pequeña abertura frontal henley/V contorneada como en referente Poncho Jacquard
    const pSegs = 128;
    const pPts: THREE.Vector3[] = [];
    const pNorms: THREE.Vector3[] = [];
    for (let k = 0; k < pSegs; k++) {
      const theta = (k / pSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const pt = evalTorsoPoint(torsoP, theta, 0);
      const N =
        sinT >= 0
          ? new THREE.Vector3(-cosT * 0.34, 0.28, 0.62 + 0.38 * sinT).normalize()
          : new THREE.Vector3(-cosT * 0.48, 0.56, sinT * 0.72).normalize();
      pt.y += 0.004;
      pt.addScaledVector(N, 0.005);
      pPts.push(pt);
      pNorms.push(N);
    }
    const ponchoCollarGeo = buildContouredRibStrip(pPts, pNorms, 0.048 * Math.min(1.12, effW), 0.017, true);
    const ponchoCollarMat = ribMat.clone();
    ponchoCollarMat.side = THREE.DoubleSide;
    const ponchoCollar = new THREE.Mesh(ponchoCollarGeo, ponchoCollarMat);
    ponchoCollar.castShadow = true;
    ponchoCollar.receiveShadow = true;
    garmentRoot.add(ponchoCollar);
  } else if (type === 'turtleneck' || type === 'halfzip') {
    const hNeck = type === 'turtleneck' ? 0.148 : 0.132;
    const tnPts =
      type === 'turtleneck'
        ? [
            new THREE.Vector2(0.184 * effW, -0.01),
            new THREE.Vector2(0.158 * effW, 0.01),
            new THREE.Vector2(0.162 * effW, 0.068),
            new THREE.Vector2(0.188 * effW, 0.092),
            new THREE.Vector2(0.193 * effW, 0.122),
            new THREE.Vector2(0.184 * effW, hNeck),
            new THREE.Vector2(0.164 * effW, hNeck - 0.004),
            new THREE.Vector2(0.149 * effW, 0.078),
          ]
        : [
            new THREE.Vector2(0.18 * effW, -0.008),
            new THREE.Vector2(0.156 * effW, 0.012),
            new THREE.Vector2(0.162 * effW, hNeck * 0.52),
            new THREE.Vector2(0.168 * effW, hNeck * 0.88),
            new THREE.Vector2(0.156 * effW, hNeck),
            new THREE.Vector2(0.144 * effW, hNeck * 0.5),
          ];
    const openGapZip = type === 'halfzip' ? 0.088 : 0;
    const tnGeo =
      type === 'halfzip'
        ? new THREE.LatheGeometry(tnPts, 48, openGapZip, Math.PI * 2 - openGapZip * 2)
        : new THREE.LatheGeometry(tnPts, 48);
    tnGeo.scale(1, 1, 0.76);
    const tnMesh = new THREE.Mesh(tnGeo, neckRibMat);
    tnMesh.position.y = neckY - 0.018;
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
      normalMap: currentTorsoNormalTex,
      normalScale: new THREE.Vector2(normPower * 0.72, normPower * 0.72),
      bumpMap: currentTorsoBumpTex,
      bumpScale: bumpScale * 0.75,
      aoMap: currentTorsoAoTex,
      aoMapIntensity: 0.42,
      roughness: 0.94,
      metalness: 0.0,
      specularIntensity: 0.05,
      sheen: 0.85,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color('#F3EBDC'),
      side: THREE.DoubleSide,
    });

    const hoodGeo = buildFoldedHoodGeometry(torsoP);
    const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    garmentRoot.add(hoodMesh);

    const pocketMat = torsoMat.clone();
    pocketMat.side = THREE.DoubleSide;
    pocketMat.vertexColors = true;
    const pocketMesh = new THREE.Mesh(buildContouredPocketGeometry(torsoP), pocketMat);
    pocketMesh.castShadow = true;
    pocketMesh.receiveShadow = true;
    garmentRoot.add(pocketMesh);

    // Puños diagonales ~45° en el bolsillo canguro (sin barras horizontales negras ni ojales flotantes)
    ([-1, 1] as const).forEach((edgeSign) => {
      const wPts: THREE.Vector3[] = [];
      const wNorms: THREE.Vector3[] = [];
      const wSteps = 20;
      for (let i = 0; i <= wSteps; i++) {
        const ty = 0.04 + (i / wSteps) * 0.93;
        const vT = 0.65 + ty * 0.335;
        const slantT = Math.min(1, ty / 0.74);
        const hSpan = (0.142 + slantT * 0.106) * Math.PI;
        const th = Math.PI * 0.5 + edgeSign * hSpan;
        const pt = evalTorsoPoint(torsoP, th, vT);
        const N = new THREE.Vector3(-Math.cos(th) * 0.24, 0.02, Math.sin(th) * 0.97).normalize();
        const edgeTap = Math.sin((i / wSteps) * Math.PI);
        pt.addScaledVector(N, 0.004 + 0.006 * Math.pow(edgeTap, 0.45));
        wPts.push(pt);
        wNorms.push(N);
      }
      const weltGeo = buildContouredRibStrip(wPts, wNorms, 0.024 * Math.min(1.12, effW), 0.013, false);
      const weltMesh = new THREE.Mesh(weltGeo, ribMat);
      weltMesh.castShadow = true;
      weltMesh.receiveShadow = true;
      garmentRoot?.add(weltMesh);
    });

    // Dos cordones de lana tejida saliendo del cruce frontal del escote
    const cordMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.58),
      normalMap: currentRibNormalTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      bumpMap: currentRibBumpTex,
      bumpScale: bumpScale * 0.65,
      roughness: 0.92,
      sheen: 0.88,
      sheenColor: new THREE.Color('#DECBB4'),
    });
    ([-1, 1] as const).forEach((cSign) => {
      const cordYTop = neckY - 0.068 * effH;
      const cordYBot = neckY - 0.285 * effH;
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cSign * -0.014, cordYTop + 0.012, surfaceFrontZAtY(cordYTop + 0.012) + 0.022),
        new THREE.Vector3(cSign * 0.028, cordYTop - 0.036, surfaceFrontZAtY(cordYTop - 0.036) + 0.021),
        new THREE.Vector3(cSign * 0.036, neckY - 0.18 * effH, surfaceFrontZAtY(neckY - 0.18 * effH) + 0.019),
        new THREE.Vector3(cSign * 0.039, cordYBot, surfaceFrontZAtY(cordYBot) + 0.017),
      ]);
      const cord = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 20, 0.0072, 8, false), cordMat);
      cord.castShadow = true;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0102, 10, 10), cordMat);
      knot.position.set(cSign * 0.039, cordYBot, surfaceFrontZAtY(cordYBot) + 0.017);
      knot.castShadow = true;
      garmentRoot?.add(cord, knot);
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
      const placketMat = ribMat.clone();
      placketMat.side = THREE.DoubleSide;
      const placketMesh = new THREE.Mesh(placketGeo, placketMat);
      placketMesh.castShadow = true;
      placketMesh.receiveShadow = true;
      garmentRoot?.add(placketMesh);
    });
  } else if (type === 'shawl') {
    const shawlMat = ribMat.clone();
    shawlMat.side = THREE.DoubleSide;
    const shawlMesh = new THREE.Mesh(buildShawlCollarGeometry(torsoP), shawlMat);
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
    const collarGeo = buildContouredRibStrip(vPts, vNorms, bandWidth * 0.85, bandThickness * 0.95, true);
    const collarMesh = new THREE.Mesh(collarGeo, ribMat);
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    garmentRoot.add(collarMesh);
  } else if (type === 'polo') {
    const poloCollarMat = ribMat.clone();
    poloCollarMat.side = THREE.DoubleSide;
    const poloCollarMesh = new THREE.Mesh(buildPoloCollarGeometry(torsoP), poloCollarMat);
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
    const collarMesh = new THREE.Mesh(collarGeo, ribMat);
    collarMesh.castShadow = true;
    collarMesh.receiveShadow = true;
    garmentRoot.add(collarMesh);
  }

  // Ribetes acanalados en sisas + relleno anatómico de lino del maniquí dentro de la sisa en Sin Mangas (vest)
  if (isVest) {
    const innerLinenCapMat = new THREE.MeshStandardMaterial({
      map: createLinenMannequinTexture(),
      color: new THREE.Color('#E8DEC8'),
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
      const armTrim = new THREE.Mesh(armTrimGeo, ribMat);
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
    const plMesh = new THREE.Mesh(plGeo, ribMat);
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
    const plMesh = new THREE.Mesh(poloGeo, ribMat);
    plMesh.castShadow = true;
    garmentRoot.add(plMesh);
  }

  // Bolsillos parche 3D tejidos con bisel limpio y puño acanalado en cárdigan, cuello chal, chaleco y túnica
  if (type === 'cardigan' || type === 'shawl' || isVest || torsoP.isTunic) {
    garmentRoot.add(buildPatchPocketGroup(torsoP, torsoMat, ribMat));
  }

  if (type === 'cardigan' || type === 'shawl' || type === 'polo') {
    garmentRoot.add(build3dButtons(type, effH, state.zones.buttons, state.zones.rib, vApexPt.y, botY, surfaceFrontZAtY));
  }

  // 5. Dobladillo inferior acabado + flecos densos dobles en lana torcida para el Poncho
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
      color: new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.45),
      normalMap: currentRibNormalTex,
      normalScale: new THREE.Vector2(normPower * 0.65, normPower * 0.65),
      bumpMap: currentRibBumpTex,
      bumpScale: bumpScale * 0.7,
      roughness: 0.94,
      sheen: fuzzRatio * 0.55,
      sheenRoughness: 0.9,
      side: THREE.DoubleSide,
    });
    const ponchoHem = new THREE.Mesh(
      buildContouredRibStrip(hemPts, hemNorms, 0.022 * effW, 0.012, true),
      ponchoHemMat
    );
    ponchoHem.castShadow = true;
    ponchoHem.receiveShadow = true;
    garmentRoot.add(ponchoHem);

    const numTufts = 144;
    const tasselGeo = new THREE.CylinderGeometry(0.0052, 0.0032, 0.102, 6);
    const tasselMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(state.zones.body).lerp(new THREE.Color(state.zones.rib), 0.35),
      normalMap: currentRibNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.95,
      metalness: 0.0,
      sheen: fuzzRatio * 0.65,
      sheenRoughness: 0.92,
    });
    const tassels = new THREE.InstancedMesh(tasselGeo, tasselMat, numTufts);
    tassels.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < numTufts; i++) {
      const pairIdx = Math.floor(i / 2);
      const strandSign = i % 2 === 0 ? -1 : 1;
      const ang = ((pairIdx + 0.5) / (numTufts / 2)) * Math.PI * 2 + strandSign * 0.011;
      const rimPt = evalTorsoPoint(torsoP, ang, 0.988);
      const lenScale = 0.92 + ((i % 7) - 3) * 0.032;
      dummy.position.set(rimPt.x, rimPt.y - 0.044 * lenScale, rimPt.z);
      dummy.rotation.set(Math.sin(i * 1.4) * 0.032, 0, strandSign * 0.048 + Math.cos(i * 2.1) * 0.025);
      dummy.scale.set(1, lenScale, 1);
      dummy.updateMatrix();
      tassels.setMatrixAt(i, dummy.matrix);
    }
    tassels.instanceMatrix.needsUpdate = true;
    garmentRoot.add(tassels);
  }

  // 6. Mangas esculpidas pegadas suavemente a hombros sin crestas salientes + puños calibrados
  if (hasSleeves) {
    ([-1, 1] as const).forEach((side) => {
      const { sleeveGeo, cuffGeo } = buildTubeSleeve(side, wScale, hScale, type, isOversized);
      const sMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
      const cMesh = new THREE.Mesh(cuffGeo, cuffRibMat);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      garmentRoot?.add(sMesh, cMesh);
      if (garmentRoot && currentSleeveAlbedoTex) {
        addFurShellLayers(sleeveGeo, currentSleeveAlbedoTex, fuzzRatio, 3.5, 4.5, garmentRoot);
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

  // IBL físico para suavizar reflejos lanosos en modo claro u oscuro
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environmentIntensity = state.studioDarkMode ? 0.18 : 0.36;
  roomEnv.dispose();
  pmrem.dispose();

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

  // Iluminación lateral a 45° para sombras reales de volumen en costado y bajo mangas
  keyLight = new THREE.DirectionalLight(0xfff6e8, state.studioDarkMode ? 1.92 : 1.65);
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
    state.studioDarkMode ? 0x101319 : 0xd5cbb8,
    state.studioDarkMode ? 0.26 : 0.56
  );
  scene.add(hemiLight);

  rimLight = new THREE.DirectionalLight(0xe4ecfa, state.studioDarkMode ? 1.15 : 0.75);
  rimLight.position.set(2.5, 1.25, -2.0);
  scene.add(rimLight);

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
  scene.environmentIntensity = dark ? 0.18 : 0.36;
  renderer.toneMappingExposure = dark ? 0.92 : 1.04;
  if (keyLight) keyLight.intensity = dark ? 1.92 : 1.65;
  if (rimLight) rimLight.intensity = dark ? 1.15 : 0.75;
  if (hemiLight) {
    hemiLight.groundColor.setHex(dark ? 0x101319 : 0xd5cbb8);
    hemiLight.intensity = dark ? 0.26 : 0.56;
  }
}

export function render3dSnapshotDataUrl(): string | null {
  if (!renderer || !scene || !camera) return null;
  if (composer) composer.render();
  else renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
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
  currentSleeveAlbedoTex?.dispose();
  currentSleeveBumpTex?.dispose();
  currentSleeveNormalTex?.dispose();
  currentSleeveAoTex?.dispose();
  currentRibAlbedoTex?.dispose();
  currentRibBumpTex?.dispose();
  currentRibNormalTex?.dispose();
  currentRibAoTex?.dispose();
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

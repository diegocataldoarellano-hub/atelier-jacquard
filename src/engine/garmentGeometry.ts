import { state } from '../state/store';

export interface SleeveAxis {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface GarmentGeometry {
  type: string;
  cx: number;
  pxPerCm: number;
  bodyBox: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
    ribH: number;
    armholeY: number;
  };
  totalLeft: number;
  totalRight: number;
  neckTopY: number;
  neckLeftX: number;
  neckRightX: number;
  neckDip: number;
  bodyPath: Path2D;
  sleevesPath: Path2D;
  bodyPlusSleevesPath: Path2D;
  hemRibPath: Path2D;
  neckRibPath: Path2D;
  neckBackPath: Path2D;
  neckHolePath: Path2D;
  collarFoldPath: Path2D;
  hoodPath: Path2D;
  cuffsPath: Path2D;
  cuffBands: { x: number; y: number; w: number; h: number; side: string; cx: number; cy: number }[];
  armholeRibPath: Path2D;
  placketPath: Path2D;
  pocketPath: Path2D;
  allRibPath: Path2D;
  seamLines: Path2D[];
  creaseShadows: { x: number; y: number; r: number }[];
  sleeveAxes?: { left: SleeveAxis; right: SleeveAxis };
  pompom?: { x: number; y: number; r: number };
  heelPatches?: Path2D[];
  buttons: { x: number; y: number; r: number }[];
  zipperLine: { x: number; y1: number; y2: number } | null;
  fringes: { x: number; y1: number; y2: number }[];
  hasSleeves: boolean;
  hasButtons: boolean;
  hasZipper: boolean;
  hasHood: boolean;
  hasFringes: boolean;
  isOpenFront: boolean;
  isPoncho: boolean;
  isVest: boolean;
  isBolero: boolean;
  isAccessory: boolean;
}

let cachedGeomKey = '';
let cachedGeom: GarmentGeometry | null = null;

function buildAccessoryGeometry(type: string, w: number, _h: number): GarmentGeometry {
  const cx = (w - 44) * 0.5;
  const bodyPath = new Path2D();
  const sleevesPath = new Path2D();
  const hemRibPath = new Path2D();
  const neckRibPath = new Path2D();
  const neckBackPath = new Path2D();
  const neckHolePath = new Path2D();
  const collarFoldPath = new Path2D();
  const hoodPath = new Path2D();
  const cuffsPath = new Path2D();
  const armholeRibPath = new Path2D();
  const placketPath = new Path2D();
  const pocketPath = new Path2D();
  const seamLines: Path2D[] = [];
  const creaseShadows: { x: number; y: number; r: number }[] = [];
  const heelPatches: Path2D[] = [];
  let pompom: { x: number; y: number; r: number } | undefined;

  let left = cx - 150;
  let right = cx + 150;
  let top = 130;
  let bottom = 530;
  let ribH = 68;

  if (type === 'beanie') {
    left = cx - 166;
    right = cx + 166;
    top = 172;
    bottom = 530;
    ribH = 82;
    pompom = { x: cx, y: top - 28, r: 40 };

    // Corona orgánica abombada de gorro tejido
    bodyPath.moveTo(left + 4, bottom - ribH);
    bodyPath.bezierCurveTo(left - 12, top + 68, cx - 102, top, cx, top);
    bodyPath.bezierCurveTo(cx + 102, top, right + 12, top + 68, right - 4, bottom - ribH);
    bodyPath.quadraticCurveTo(cx, bottom - ribH + 8, left + 4, bottom - ribH);
    bodyPath.closePath();

    // Doblez acanalado que abraza la frente (ligeramente más ancho + bordes suaves)
    const rTop = bottom - ribH - 4;
    const rBot = bottom;
    hemRibPath.moveTo(left - 8, rTop + 6);
    hemRibPath.quadraticCurveTo(cx, rTop + 14, right + 8, rTop + 6);
    hemRibPath.quadraticCurveTo(right + 12, (rTop + rBot) * 0.5, right + 6, rBot - 6);
    hemRibPath.quadraticCurveTo(cx, rBot + 6, left - 6, rBot - 6);
    hemRibPath.quadraticCurveTo(left - 12, (rTop + rBot) * 0.5, left - 8, rTop + 6);
    hemRibPath.closePath();

    // Pinzas de disminución en la coronilla
    [-0.5, 0, 0.5].forEach((offset) => {
      const s = new Path2D();
      s.moveTo(cx + offset * 28, top + 12);
      s.quadraticCurveTo(cx + offset * 120, top + 90, cx + offset * 195, bottom - ribH - 8);
      seamLines.push(s);
    });
  } else if (type === 'mittens') {
    left = cx - 210;
    right = cx + 210;
    top = 152;
    bottom = 550;
    ribH = 74;

    const addMitten = (mx: number, dir: number) => {
      // Palma esculpida con dedo pulgar anatómico y borde inferior ceñido
      bodyPath.moveTo(mx - 60 * dir, bottom - ribH);
      bodyPath.bezierCurveTo(mx - 74 * dir, top + 150, mx - 74 * dir, top + 18, mx, top + 8);
      bodyPath.bezierCurveTo(mx + 66 * dir, top + 10, mx + 72 * dir, top + 98, mx + 68 * dir, top + 182);
      bodyPath.bezierCurveTo(mx + 114 * dir, top + 148, mx + 126 * dir, top + 195, mx + 114 * dir, top + 240);
      bodyPath.quadraticCurveTo(mx + 96 * dir, top + 278, mx + 62 * dir, top + 266);
      bodyPath.lineTo(mx + 58 * dir, bottom - ribH);
      bodyPath.closePath();

      // Puño acanalado curvo
      const cw = 62;
      hemRibPath.moveTo(mx - cw, bottom - ribH);
      hemRibPath.quadraticCurveTo(mx, bottom - ribH + 6, mx + cw, bottom - ribH);
      hemRibPath.lineTo(mx + cw - 4, bottom);
      hemRibPath.quadraticCurveTo(mx, bottom + 6, mx - cw + 4, bottom);
      hemRibPath.closePath();

      // Costura de escudete del pulgar
      const gusset = new Path2D();
      gusset.moveTo(mx + 62 * dir, top + 266);
      gusset.quadraticCurveTo(mx + 34 * dir, top + 230, mx + 52 * dir, top + 188);
      seamLines.push(gusset);
    };

    addMitten(cx - 115, 1);
    addMitten(cx + 115, -1);
  } else {
    // Calcetines anatómicos con caña acanalada, talón gusset y puntera
    left = cx - 215;
    right = cx + 215;
    top = 132;
    bottom = 556;
    ribH = 60;

    const drawSock = (sx: number, dir: number) => {
      const ankleY = top + 250;
      const footY = bottom - 28;
      bodyPath.moveTo(sx - 44 * dir, top + ribH);
      bodyPath.quadraticCurveTo(sx - 46 * dir, top + 155, sx - 52 * dir, ankleY);
      bodyPath.bezierCurveTo(sx - 56 * dir, footY - 8, sx - 16 * dir, footY + 6, sx + 118 * dir, footY);
      bodyPath.bezierCurveTo(sx + 168 * dir, footY - 4, sx + 170 * dir, ankleY + 52, sx + 104 * dir, ankleY + 42);
      bodyPath.quadraticCurveTo(sx + 60 * dir, ankleY + 34, sx + 48 * dir, ankleY - 12);
      bodyPath.quadraticCurveTo(sx + 46 * dir, top + 155, sx + 46 * dir, top + ribH);
      bodyPath.closePath();

      // Puño superior ligeramente redondeado
      const rw = 47;
      hemRibPath.moveTo(sx - rw, top + 4);
      hemRibPath.quadraticCurveTo(sx, top - 3, sx + rw, top + 4);
      hemRibPath.lineTo(sx + rw, top + ribH);
      hemRibPath.quadraticCurveTo(sx, top + ribH + 4, sx - rw, top + ribH);
      hemRibPath.closePath();

      // Puntera redondeada & talón tejido en contraste
      const toe = new Path2D();
      toe.ellipse(sx + 132 * dir, footY - 42, 32, 39, dir * -0.15, 0, Math.PI * 2);
      heelPatches.push(toe);
      const heel = new Path2D();
      heel.ellipse(sx - 20 * dir, footY - 42, 32, 36, dir * 0.35, 0, Math.PI * 2);
      heelPatches.push(heel);

      // Costura de cierre de puntera & refuerzo talón
      const sToe = new Path2D();
      sToe.arc(sx + 126 * dir, footY - 42, 33, dir > 0 ? Math.PI * 0.65 : -Math.PI * 0.35, dir > 0 ? Math.PI * 1.35 : Math.PI * 0.35);
      seamLines.push(sToe);
    };

    drawSock(cx - 124, -1);
    drawSock(cx + 124, 1);
  }

  const allRibPath = new Path2D();
  allRibPath.addPath(hemRibPath);
  heelPatches.forEach((p) => allRibPath.addPath(p));

  const bodyPlusSleevesPath = new Path2D(bodyPath);

  return {
    type,
    cx,
    pxPerCm: 4.15,
    bodyBox: {
      left,
      right,
      top,
      bottom,
      width: right - left,
      height: bottom - top,
      ribH,
      armholeY: top + 120,
    },
    totalLeft: left,
    totalRight: right,
    neckTopY: top,
    neckLeftX: cx - 50,
    neckRightX: cx + 50,
    neckDip: 10,
    bodyPath,
    sleevesPath,
    bodyPlusSleevesPath,
    hemRibPath,
    neckRibPath,
    neckBackPath,
    neckHolePath,
    collarFoldPath,
    hoodPath,
    cuffsPath,
    cuffBands: [],
    armholeRibPath,
    placketPath,
    pocketPath,
    allRibPath,
    seamLines,
    creaseShadows,
    pompom,
    heelPatches,
    buttons: [],
    zipperLine: null,
    fringes: [],
    hasSleeves: false,
    hasButtons: false,
    hasZipper: false,
    hasHood: false,
    hasFringes: false,
    isOpenFront: false,
    isPoncho: false,
    isVest: false,
    isBolero: false,
    isAccessory: true,
  };
}

export function buildGarmentGeometry(w: number, h: number): GarmentGeometry {
  const type = state.sweaterType;
  const widthCm = Math.max(30, Math.min(85, state.measurements.widthCm || 52));
  const lengthCm = Math.max(32, Math.min(95, state.measurements.lengthCm || 65));
  const key = `${type}|${widthCm}|${lengthCm}|${w}x${h}`;

  if (!state.geomDirty && cachedGeom && cachedGeomKey === key) {
    return cachedGeom;
  }

  if (type === 'beanie' || type === 'mittens' || type === 'socks') {
    cachedGeom = buildAccessoryGeometry(type, w, h);
    cachedGeomKey = key;
    state.geomDirty = false;
    return cachedGeom;
  }

  const isVest = type === 'vest';
  const isPoncho = type === 'poncho';
  const isCropped = type === 'cropped';
  const isBolero = type === 'bolero';
  const isTunic = type === 'tunic';
  const isOversized = type === 'oversized';
  const isLopapeysa = type === 'lopapeysa';
  const isOpenFront = type === 'cardigan' || type === 'shawl' || type === 'bolero';
  const hasSleeves = !isVest && !isPoncho;
  const hasButtons = type === 'cardigan' || type === 'shawl' || type === 'polo' || type === 'bolero';
  const hasZipper = type === 'halfzip';
  const hasHood = type === 'hoodie';
  const hasFringes = isPoncho;

  const wMult = isOversized ? 1.12 : isPoncho ? 1.48 : 1.0;
  const hMult = isBolero ? 0.56 : isCropped ? 0.76 : isTunic ? 1.22 : isPoncho ? 0.92 : 1.0;

  const refScale = 4.15;
  const maxTorsoW = hasSleeves ? 305 : 440;
  const maxTorsoH = hasHood ? 395 : 455;
  const pxPerCm = Math.min(refScale, maxTorsoW / Math.max(20, widthCm * wMult), maxTorsoH / Math.max(20, lengthCm * hMult));

  const bodyW = widthCm * wMult * pxPerCm;
  const bodyH = lengthCm * hMult * pxPerCm;

  const cx = (w - 64) * 0.5;
  const topBaseY = hasHood ? 165 : type === 'turtleneck' || hasZipper ? 148 : 128;
  const yOffset = Math.max(0, (440 - bodyH) * 0.28);
  const shoulderY = topBaseY + yOffset;
  const hemY = Math.min(h - 76, shoulderY + bodyH);
  const realBodyH = hemY - shoulderY;

  const leftX = cx - bodyW * 0.5;
  const rightX = cx + bodyW * 0.5;
  const shoulderHalfW = bodyW * (isOversized ? 0.56 : isLopapeysa ? 0.51 : 0.49);
  const shLeftX = cx - shoulderHalfW;
  const shRightX = cx + shoulderHalfW;

  const ribH = isPoncho ? 0 : Math.max(20, Math.min(36, realBodyH * (isCropped ? 0.145 : 0.1)));
  const neckW = Math.min(bodyW * (type === 'boatneck' ? 0.62 : type === 'shawl' ? 0.48 : 0.37), bodyW - 34);
  const neckLeftX = cx - neckW * 0.5;
  const neckRightX = cx + neckW * 0.5;
  const neckDip =
    type === 'boatneck'
      ? 18
      : type === 'vneck'
        ? realBodyH * 0.3
        : type === 'cardigan'
          ? realBodyH * 0.35
          : type === 'shawl'
            ? realBodyH * 0.37
            : 30;
  const armholeY = shoulderY + Math.min(realBodyH * 0.42, bodyW * 0.44);

  const seamLines: Path2D[] = [];
  const creaseShadows: { x: number; y: number; r: number }[] = [];

  // 1. CUERPO ESCULPIDO CON CAÍDA NATURAL Y CINTURA LANA
  const bodyPath = new Path2D();
  if (isPoncho) {
    const topHalf = bodyW * 0.22;
    const botHalf = bodyW * 0.58;
    bodyPath.moveTo(cx - topHalf, shoulderY - 8);
    bodyPath.quadraticCurveTo(cx, shoulderY + 12, cx + topHalf, shoulderY - 8);
    bodyPath.bezierCurveTo(
      cx + botHalf * 0.55,
      shoulderY + realBodyH * 0.16,
      cx + botHalf * 0.92,
      shoulderY + realBodyH * 0.62,
      cx + botHalf,
      hemY
    );
    bodyPath.bezierCurveTo(cx + botHalf * 0.42, hemY + 28, cx - botHalf * 0.42, hemY + 28, cx - botHalf, hemY);
    bodyPath.bezierCurveTo(
      cx - botHalf * 0.92,
      shoulderY + realBodyH * 0.62,
      cx - botHalf * 0.55,
      shoulderY + realBodyH * 0.16,
      cx - topHalf,
      shoulderY - 8
    );
    bodyPath.closePath();

    // Pliegues textiles de caída del poncho
    [-0.32, 0, 0.32].forEach((f) => {
      const s = new Path2D();
      s.moveTo(cx + f * topHalf * 1.4, shoulderY + 34);
      s.quadraticCurveTo(cx + f * botHalf * 0.72, shoulderY + realBodyH * 0.55, cx + f * botHalf * 0.84, hemY + 6);
      seamLines.push(s);
    });
  } else if (isBolero) {
    bodyPath.moveTo(neckLeftX, shoulderY - 4);
    bodyPath.quadraticCurveTo((neckLeftX + shLeftX) * 0.5, shoulderY + 2, shLeftX, shoulderY + 14);
    bodyPath.bezierCurveTo(shLeftX - 2, armholeY * 0.4 + shoulderY * 0.6, leftX + 2, armholeY * 0.8, leftX, armholeY);
    bodyPath.quadraticCurveTo(leftX - 2, hemY - ribH * 0.6, leftX + 6, hemY - ribH);
    bodyPath.bezierCurveTo(cx - bodyW * 0.2, hemY - ribH, cx - bodyW * 0.1, shoulderY + realBodyH * 0.52, cx - 8, shoulderY + realBodyH * 0.44);
    bodyPath.lineTo(cx + 8, shoulderY + realBodyH * 0.44);
    bodyPath.bezierCurveTo(cx + bodyW * 0.1, shoulderY + realBodyH * 0.52, cx + bodyW * 0.2, hemY - ribH, rightX - 6, hemY - ribH);
    bodyPath.quadraticCurveTo(rightX + 2, hemY - ribH * 0.6, rightX, armholeY);
    bodyPath.bezierCurveTo(rightX - 2, armholeY * 0.8, shRightX + 2, armholeY * 0.4 + shoulderY * 0.6, shRightX, shoulderY + 14);
    bodyPath.quadraticCurveTo((neckRightX + shRightX) * 0.5, shoulderY + 2, neckRightX, shoulderY - 4);
    bodyPath.quadraticCurveTo(cx, shoulderY + 20, neckLeftX, shoulderY - 4);
    bodyPath.closePath();
  } else if (isVest) {
    const armInset = bodyW * 0.12;
    bodyPath.moveTo(neckLeftX, shoulderY - 2);
    bodyPath.quadraticCurveTo((neckLeftX + shLeftX) * 0.5, shoulderY + 4, shLeftX + 12, shoulderY + 11);
    bodyPath.bezierCurveTo(leftX + armInset, shoulderY + 34, leftX + armInset, armholeY - 18, leftX, armholeY);
    bodyPath.quadraticCurveTo(leftX + 5, (armholeY + hemY - ribH) * 0.5, leftX + 3, hemY - ribH);
    bodyPath.lineTo(rightX - 3, hemY - ribH);
    bodyPath.quadraticCurveTo(rightX - 5, (armholeY + hemY - ribH) * 0.5, rightX, armholeY);
    bodyPath.bezierCurveTo(rightX - armInset, armholeY - 18, rightX - armInset, shoulderY + 34, shRightX - 12, shoulderY + 11);
    bodyPath.quadraticCurveTo((neckRightX + shRightX) * 0.5, shoulderY + 4, neckRightX, shoulderY - 2);
    bodyPath.quadraticCurveTo(cx, shoulderY + 22, neckLeftX, shoulderY - 2);
    bodyPath.closePath();
  } else {
    const flare = isTunic ? 18 : isOversized ? 4 : -2;
    const shDrop = isOversized ? 26 : 15;
    const waistBow = isTunic ? 6 : 5;
    bodyPath.moveTo(neckLeftX, shoulderY - 3);
    bodyPath.quadraticCurveTo((neckLeftX + shLeftX) * 0.52, shoulderY + shDrop * 0.35, shLeftX, shoulderY + shDrop);
    bodyPath.bezierCurveTo(shLeftX - 3, armholeY * 0.45 + shoulderY * 0.55, leftX + 3, armholeY - 14, leftX, armholeY);
    bodyPath.quadraticCurveTo(leftX + waistBow, (armholeY + hemY - ribH) * 0.52, leftX - flare, hemY - ribH);
    bodyPath.lineTo(rightX + flare, hemY - ribH);
    bodyPath.quadraticCurveTo(rightX - waistBow, (armholeY + hemY - ribH) * 0.52, rightX, armholeY);
    bodyPath.bezierCurveTo(rightX - 3, armholeY - 14, shRightX + 3, armholeY * 0.45 + shoulderY * 0.55, shRightX, shoulderY + shDrop);
    bodyPath.quadraticCurveTo((neckRightX + shRightX) * 0.52, shoulderY + shDrop * 0.35, neckRightX, shoulderY - 3);
    bodyPath.quadraticCurveTo(cx, shoulderY + (type === 'boatneck' ? 14 : 24), neckLeftX, shoulderY - 3);
    bodyPath.closePath();
  }

  // Costuras anatómicas (Raglan / Sisas) y sombras suaves en axilas
  if (hasSleeves) {
    const shDrop = isOversized ? 26 : 15;
    if (isLopapeysa || hasHood || isOversized) {
      const rL = new Path2D();
      rL.moveTo(neckLeftX + 6, shoulderY + 4);
      rL.quadraticCurveTo((neckLeftX + leftX) * 0.5, shoulderY + (armholeY - shoulderY) * 0.56, leftX + 2, armholeY);
      const rR = new Path2D();
      rR.moveTo(neckRightX - 6, shoulderY + 4);
      rR.quadraticCurveTo((neckRightX + rightX) * 0.5, shoulderY + (armholeY - shoulderY) * 0.56, rightX - 2, armholeY);
      seamLines.push(rL, rR);
    } else {
      const sL = new Path2D();
      sL.moveTo(shLeftX, shoulderY + shDrop);
      sL.quadraticCurveTo(leftX + 12, (shoulderY + shDrop + armholeY) * 0.52, leftX, armholeY);
      const sR = new Path2D();
      sR.moveTo(shRightX, shoulderY + shDrop);
      sR.quadraticCurveTo(rightX - 12, (shoulderY + shDrop + armholeY) * 0.52, rightX, armholeY);
      seamLines.push(sL, sR);
    }
    creaseShadows.push({ x: leftX + 6, y: armholeY - 4, r: 28 }, { x: rightX - 6, y: armholeY - 4, r: 28 });
  }

  // 2. MANGAS ORGÁNICAS Y PUÑOS CEÑIDOS
  const sleevesPath = new Path2D();
  const cuffsPath = new Path2D();
  const cuffBands: GarmentGeometry['cuffBands'] = [];
  let totalLeft = isPoncho ? cx - bodyW * 0.58 : leftX;
  let totalRight = isPoncho ? cx + bodyW * 0.58 : rightX;
  let sleeveAxes: { left: SleeveAxis; right: SleeveAxis } | undefined;

  if (hasSleeves) {
    const shDrop = isOversized ? 26 : 15;
    const sleeveLen = Math.min(272, Math.max(158, bodyH * 0.88));
    const sleeveSpread = isOversized ? bodyW * 0.42 : bodyW * 0.37;
    const cuffW = isOversized ? 44 : 36;
    const cuffH = 25;
    const endY = Math.min(h - 70, shoulderY + shDrop + sleeveLen);

    const lsTopX = shLeftX;
    const lsTopY = shoulderY + shDrop;
    const lsOutEndX = Math.max(18, leftX - sleeveSpread);
    const lsInEndX = lsOutEndX + cuffW;
    const lsCuffTopY = endY - cuffH;

    // Manga izquierda con caída suave de bíceps y ligero abombado sobre el puño
    sleevesPath.moveTo(lsTopX, lsTopY);
    sleevesPath.bezierCurveTo(lsOutEndX - 14, lsTopY + sleeveLen * 0.25, lsOutEndX - 14, lsTopY + sleeveLen * 0.65, lsOutEndX - 2, lsCuffTopY);
    sleevesPath.quadraticCurveTo((lsOutEndX + lsInEndX) * 0.5, lsCuffTopY + 7, lsInEndX + 2, lsCuffTopY + 8);
    sleevesPath.quadraticCurveTo((lsInEndX + leftX) * 0.5, (lsCuffTopY + armholeY) * 0.5 + 8, leftX + 2, armholeY);
    sleevesPath.closePath();

    // Puño izquierdo ligeramente ceñido hacia la muñeca
    cuffsPath.moveTo(lsOutEndX + 1, lsCuffTopY);
    cuffsPath.quadraticCurveTo((lsOutEndX + lsInEndX) * 0.5, lsCuffTopY + 6, lsInEndX - 1, lsCuffTopY + 8);
    cuffsPath.lineTo(lsInEndX - 5, endY + 8);
    cuffsPath.quadraticCurveTo((lsOutEndX + lsInEndX) * 0.5, endY + 6, lsOutEndX + 5, endY);
    cuffsPath.closePath();

    cuffBands.push({
      x: lsOutEndX - 4,
      y: lsCuffTopY - 34,
      w: (leftX - lsOutEndX) * 0.65,
      h: 36,
      side: 'left',
      cx: (lsOutEndX + lsInEndX) * 0.5,
      cy: lsCuffTopY - 14,
    });

    const rsTopX = shRightX;
    const rsTopY = shoulderY + shDrop;
    const rsOutEndX = Math.min(w - 68, rightX + sleeveSpread);
    const rsInEndX = rsOutEndX - cuffW;
    const rsCuffTopY = endY - cuffH;

    sleevesPath.moveTo(rsTopX, rsTopY);
    sleevesPath.bezierCurveTo(rsOutEndX + 14, rsTopY + sleeveLen * 0.25, rsOutEndX + 14, rsTopY + sleeveLen * 0.65, rsOutEndX + 2, rsCuffTopY);
    sleevesPath.quadraticCurveTo((rsOutEndX + rsInEndX) * 0.5, rsCuffTopY + 7, rsInEndX - 2, rsCuffTopY + 8);
    sleevesPath.quadraticCurveTo((rsInEndX + rightX) * 0.5, (rsCuffTopY + armholeY) * 0.5 + 8, rightX - 2, armholeY);
    sleevesPath.closePath();

    cuffsPath.moveTo(rsOutEndX - 1, rsCuffTopY);
    cuffsPath.quadraticCurveTo((rsOutEndX + rsInEndX) * 0.5, rsCuffTopY + 6, rsInEndX + 1, rsCuffTopY + 8);
    cuffsPath.lineTo(rsInEndX + 5, endY + 8);
    cuffsPath.quadraticCurveTo((rsOutEndX + rsInEndX) * 0.5, endY + 6, rsOutEndX - 5, endY);
    cuffsPath.closePath();

    cuffBands.push({
      x: rsInEndX - 18,
      y: rsCuffTopY - 34,
      w: (rsOutEndX - rightX) * 0.65,
      h: 36,
      side: 'right',
      cx: (rsOutEndX + rsInEndX) * 0.5,
      cy: rsCuffTopY - 14,
    });

    sleeveAxes = {
      left: { x0: lsTopX, y0: lsTopY + 20, x1: (lsOutEndX + lsInEndX) * 0.5, y1: endY },
      right: { x0: rsTopX, y0: rsTopY + 20, x1: (rsOutEndX + rsInEndX) * 0.5, y1: endY },
    };

    totalLeft = Math.min(totalLeft, lsOutEndX - 8);
    totalRight = Math.max(totalRight, rsOutEndX + 8);
  }

  const bodyPlusSleevesPath = new Path2D(bodyPath);
  if (hasSleeves) bodyPlusSleevesPath.addPath(sleevesPath);

  // 3. PRETINA ELÁSTICA INFERIOR (con ligero ceñido y curvatura natural)
  const hemRibPath = new Path2D();
  if (!isPoncho && !isBolero) {
    const flare = isTunic ? 18 : isOversized ? 4 : -2;
    const hLeft = leftX - flare;
    const hRight = rightX + flare;
    const hTop = hemY - ribH;
    hemRibPath.moveTo(hLeft, hTop);
    hemRibPath.quadraticCurveTo(cx, hTop + 3, hRight, hTop);
    hemRibPath.lineTo(hRight - 3, hemY - 2);
    hemRibPath.quadraticCurveTo(cx, hemY + 4, hLeft + 3, hemY - 2);
    hemRibPath.closePath();
  } else if (isBolero) {
    hemRibPath.moveTo(leftX + 5, hemY - ribH);
    hemRibPath.bezierCurveTo(cx - bodyW * 0.2, hemY - ribH, cx - bodyW * 0.1, shoulderY + realBodyH * 0.52, cx - 8, shoulderY + realBodyH * 0.44);
    hemRibPath.lineTo(cx - 8, shoulderY + realBodyH * 0.44 + ribH * 0.72);
    hemRibPath.bezierCurveTo(cx - bodyW * 0.12, shoulderY + realBodyH * 0.62, cx - bodyW * 0.2, hemY, leftX + 7, hemY);
    hemRibPath.closePath();

    hemRibPath.moveTo(rightX - 5, hemY - ribH);
    hemRibPath.bezierCurveTo(cx + bodyW * 0.2, hemY - ribH, cx + bodyW * 0.1, shoulderY + realBodyH * 0.52, cx + 8, shoulderY + realBodyH * 0.44);
    hemRibPath.lineTo(cx + 8, shoulderY + realBodyH * 0.44 + ribH * 0.72);
    hemRibPath.bezierCurveTo(cx + bodyW * 0.12, shoulderY + realBodyH * 0.62, cx + bodyW * 0.2, hemY, rightX - 7, hemY);
    hemRibPath.closePath();
  }

  // 4. ESCOTES, CUELLOS 3D (con espalda interior visible!) Y DOBLECES
  const neckRibPath = new Path2D();
  const neckBackPath = new Path2D();
  const neckHolePath = new Path2D();
  const collarFoldPath = new Path2D();
  const hoodPath = new Path2D();
  let neckTopY = shoulderY - 6;

  if (hasHood) {
    neckTopY = shoulderY - 88;
    hoodPath.moveTo(neckLeftX - 20, shoulderY + 8);
    hoodPath.bezierCurveTo(neckLeftX - 42, shoulderY - 46, cx - neckW * 0.38, neckTopY - 4, cx, neckTopY);
    hoodPath.bezierCurveTo(cx + neckW * 0.38, neckTopY - 4, neckRightX + 42, shoulderY - 46, neckRightX + 20, shoulderY + 8);
    hoodPath.quadraticCurveTo(cx, shoulderY + 34, neckLeftX - 20, shoulderY + 8);
    hoodPath.closePath();

    neckHolePath.moveTo(neckLeftX + 6, shoulderY + 2);
    neckHolePath.bezierCurveTo(neckLeftX - 6, shoulderY - 38, neckRightX + 6, shoulderY - 38, neckRightX - 6, shoulderY + 2);
    neckHolePath.quadraticCurveTo(cx, shoulderY + 28, neckLeftX + 6, shoulderY + 2);
    neckHolePath.closePath();

    const hoodSeam = new Path2D();
    hoodSeam.moveTo(cx, neckTopY + 2);
    hoodSeam.quadraticCurveTo(cx + 8, shoulderY - 42, cx, shoulderY - 6);
    seamLines.push(hoodSeam);
  } else if (type === 'turtleneck' || hasZipper) {
    const collarH = type === 'turtleneck' ? 50 : 38;
    neckTopY = shoulderY - collarH;
    neckRibPath.moveTo(neckLeftX - 5, shoulderY + 7);
    neckRibPath.quadraticCurveTo(neckLeftX - 4, shoulderY - collarH * 0.5, neckLeftX + 4, neckTopY);
    neckRibPath.quadraticCurveTo(cx, neckTopY - 9, neckRightX - 4, neckTopY);
    neckRibPath.quadraticCurveTo(neckRightX + 4, shoulderY - collarH * 0.5, neckRightX + 5, shoulderY + 7);
    neckRibPath.quadraticCurveTo(cx, shoulderY + 24, neckLeftX - 5, shoulderY + 7);
    neckRibPath.closePath();

    if (type === 'turtleneck') {
      // Línea de doblez horizontal del cuello tortuga
      const foldY = neckTopY + collarH * 0.44;
      collarFoldPath.moveTo(neckLeftX + 2, foldY);
      collarFoldPath.quadraticCurveTo(cx, foldY + 8, neckRightX - 2, foldY);
      collarFoldPath.lineTo(neckRightX - 4, neckTopY);
      collarFoldPath.quadraticCurveTo(cx, neckTopY - 9, neckLeftX + 4, neckTopY);
      collarFoldPath.closePath();
    } else {
      // Interior oscuro sutil al borde superior del cierre
      neckHolePath.moveTo(neckLeftX + 10, neckTopY + 2);
      neckHolePath.quadraticCurveTo(cx, neckTopY - 6, neckRightX - 10, neckTopY + 2);
      neckHolePath.quadraticCurveTo(cx, neckTopY + 9, neckLeftX + 10, neckTopY + 2);
      neckHolePath.closePath();
    }
  } else if (type === 'shawl') {
    // Cuello chal envolvente con solapas redondeadas que bajan a los botones
    const band = 26;
    neckTopY = shoulderY - 14;
    neckRibPath.moveTo(neckLeftX - 6, shoulderY - 4);
    neckRibPath.bezierCurveTo(neckLeftX - 24, shoulderY + 34, cx - 26, shoulderY + neckDip - 16, cx - 8, shoulderY + neckDip + band * 0.65);
    neckRibPath.lineTo(cx + 8, shoulderY + neckDip + band * 0.65);
    neckRibPath.bezierCurveTo(cx + 26, shoulderY + neckDip - 16, neckRightX + 24, shoulderY + 34, neckRightX + 6, shoulderY - 4);
    neckRibPath.quadraticCurveTo(cx, shoulderY - 18, neckLeftX - 6, shoulderY - 4);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + 12, shoulderY - 4);
    neckHolePath.lineTo(cx, shoulderY + neckDip - 4);
    neckHolePath.lineTo(neckRightX - 12, shoulderY - 4);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 12, neckLeftX + 12, shoulderY - 4);
    neckHolePath.closePath();

    neckBackPath.moveTo(neckLeftX + 6, shoulderY - 6);
    neckBackPath.quadraticCurveTo(cx, shoulderY + 8, neckRightX - 6, shoulderY - 6);
    neckBackPath.quadraticCurveTo(cx, shoulderY - 17, neckLeftX + 6, shoulderY - 6);
    neckBackPath.closePath();
  } else if (type === 'vneck' || type === 'cardigan' || isBolero) {
    const band = 15;
    neckRibPath.moveTo(neckLeftX - 3, shoulderY - 6);
    neckRibPath.lineTo(cx, shoulderY + neckDip + band);
    neckRibPath.lineTo(neckRightX + 3, shoulderY - 6);
    neckRibPath.lineTo(neckRightX - band + 3, shoulderY - 6);
    neckRibPath.lineTo(cx, shoulderY + neckDip);
    neckRibPath.lineTo(neckLeftX + band - 3, shoulderY - 6);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + band - 3, shoulderY - 6);
    neckHolePath.lineTo(cx, shoulderY + neckDip);
    neckHolePath.lineTo(neckRightX - band + 3, shoulderY - 6);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 2, neckLeftX + band - 3, shoulderY - 6);
    neckHolePath.closePath();

    neckBackPath.moveTo(neckLeftX + band - 3, shoulderY - 6);
    neckBackPath.quadraticCurveTo(cx, shoulderY + 8, neckRightX - band + 3, shoulderY - 6);
    neckBackPath.quadraticCurveTo(cx, shoulderY - 14, neckLeftX + band - 3, shoulderY - 6);
    neckBackPath.closePath();
  } else if (type === 'polo') {
    neckTopY = shoulderY - 22;
    // Dos solapas de polo bien definidas
    neckRibPath.moveTo(neckLeftX - 4, shoulderY - 2);
    neckRibPath.lineTo(neckLeftX + 2, neckTopY);
    neckRibPath.quadraticCurveTo(cx, neckTopY - 4, neckRightX - 2, neckTopY);
    neckRibPath.lineTo(neckRightX + 4, shoulderY - 2);
    neckRibPath.lineTo(cx + 28, shoulderY + 30);
    neckRibPath.lineTo(cx + 4, shoulderY + 12);
    neckRibPath.lineTo(cx - 4, shoulderY + 12);
    neckRibPath.lineTo(cx - 28, shoulderY + 30);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + 8, shoulderY - 8);
    neckHolePath.quadraticCurveTo(cx, shoulderY + 14, neckRightX - 8, shoulderY - 8);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 18, neckLeftX + 8, shoulderY - 8);
    neckHolePath.closePath();
  } else {
    const depth = type === 'boatneck' ? 16 : 27;
    const band = 15;
    neckTopY = shoulderY - 11;
    neckRibPath.moveTo(neckLeftX - 6, shoulderY - 2);
    neckRibPath.quadraticCurveTo(cx, shoulderY + depth + band, neckRightX + 6, shoulderY - 2);
    neckRibPath.quadraticCurveTo(cx, shoulderY - 15, neckLeftX - 6, shoulderY - 2);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + 9, shoulderY - 2);
    neckHolePath.quadraticCurveTo(cx, shoulderY + depth - 1, neckRightX - 9, shoulderY - 2);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 11, neckLeftX + 9, shoulderY - 2);
    neckHolePath.closePath();

    // Ribete interior de espalda visible tras el cuello redondo/bote
    neckBackPath.moveTo(neckLeftX + 8, shoulderY - 2);
    neckBackPath.quadraticCurveTo(cx, shoulderY + 7, neckRightX - 8, shoulderY - 2);
    neckBackPath.quadraticCurveTo(cx, shoulderY - 12, neckLeftX + 8, shoulderY - 2);
    neckBackPath.closePath();
  }

  // 5. TAPETA DE BOTONES / CIERRE METÁLICO
  const placketPath = new Path2D();
  const buttons: { x: number; y: number; r: number }[] = [];
  let zipperLine: { x: number; y1: number; y2: number } | null = null;
  const placketW = 22;

  if (type === 'cardigan' || type === 'shawl') {
    const pTop = shoulderY + neckDip - 2;
    placketPath.rect(cx - placketW * 0.5, pTop, placketW, hemY - pTop);
    const btnCount = 5;
    for (let i = 0; i < btnCount; i++) {
      const by = pTop + 20 + i * ((hemY - ribH - pTop - 28) / Math.max(1, btnCount - 1));
      buttons.push({ x: cx, y: by, r: 7 });
    }
  } else if (type === 'polo') {
    const pTop = shoulderY + 12;
    const pBot = shoulderY + Math.min(115, realBodyH * 0.36);
    placketPath.rect(cx - 11, pTop, 22, pBot - pTop);
    buttons.push({ x: cx, y: pTop + 22, r: 4.8 });
    buttons.push({ x: cx, y: pTop + 48, r: 4.8 });
    buttons.push({ x: cx, y: pTop + 74, r: 4.8 });
  } else if (type === 'bolero') {
    buttons.push({ x: cx, y: shoulderY + realBodyH * 0.44, r: 6.5 });
  } else if (hasZipper) {
    zipperLine = { x: cx, y1: neckTopY + 3, y2: shoulderY + realBodyH * 0.36 };
  }

  // 6. SISAS EN SÍN MANGAS & BOLSILLO HOODIE
  const armholeRibPath = new Path2D();
  if (isVest) {
    const armInset = bodyW * 0.12;
    armholeRibPath.moveTo(shLeftX + 12, shoulderY + 11);
    armholeRibPath.bezierCurveTo(leftX + armInset, shoulderY + 34, leftX + armInset, armholeY - 18, leftX, armholeY);
    armholeRibPath.lineTo(leftX + 11, armholeY - 4);
    armholeRibPath.bezierCurveTo(leftX + armInset + 11, armholeY - 22, leftX + armInset + 11, shoulderY + 36, shLeftX + 22, shoulderY + 13);
    armholeRibPath.closePath();

    armholeRibPath.moveTo(shRightX - 12, shoulderY + 11);
    armholeRibPath.bezierCurveTo(rightX - armInset, shoulderY + 34, rightX - armInset, armholeY - 18, rightX, armholeY);
    armholeRibPath.lineTo(rightX - 11, armholeY - 4);
    armholeRibPath.bezierCurveTo(rightX - armInset - 11, armholeY - 22, rightX - armInset - 11, shoulderY + 36, shRightX - 22, shoulderY + 13);
    armholeRibPath.closePath();
  }

  const pocketPath = new Path2D();
  if (hasHood) {
    const pw = bodyW * 0.56;
    const ph = Math.min(76, realBodyH * 0.25);
    const py = hemY - ribH - ph - 10;
    pocketPath.moveTo(cx - pw * 0.38, py);
    pocketPath.lineTo(cx + pw * 0.38, py);
    pocketPath.quadraticCurveTo(cx + pw * 0.48, py + ph * 0.35, cx + pw * 0.5, py + ph);
    pocketPath.lineTo(cx - pw * 0.5, py + ph);
    pocketPath.quadraticCurveTo(cx - pw * 0.48, py + ph * 0.35, cx - pw * 0.38, py);
    pocketPath.closePath();
  }

  const fringes: { x: number; y1: number; y2: number }[] = [];
  if (hasFringes) {
    const botHalf = bodyW * 0.58;
    const count = 26;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const fx = cx - botHalf + t * botHalf * 2;
      const curveY = hemY + Math.sin(t * Math.PI) * 18;
      fringes.push({ x: fx, y1: curveY - 3, y2: curveY + 28 + (i % 3) * 4 });
    }
  }

  const allRibPath = new Path2D();
  allRibPath.addPath(hemRibPath);
  allRibPath.addPath(neckRibPath);
  if (hasSleeves) allRibPath.addPath(cuffsPath);
  if (isVest) allRibPath.addPath(armholeRibPath);
  if (type === 'cardigan' || type === 'shawl' || type === 'polo') allRibPath.addPath(placketPath);

  cachedGeom = {
    type,
    cx,
    pxPerCm,
    bodyBox: {
      left: leftX,
      right: rightX,
      top: shoulderY,
      bottom: hemY,
      width: bodyW,
      height: realBodyH,
      ribH,
      armholeY,
    },
    totalLeft,
    totalRight,
    neckTopY,
    neckLeftX,
    neckRightX,
    neckDip,
    bodyPath,
    sleevesPath,
    bodyPlusSleevesPath,
    hemRibPath,
    neckRibPath,
    neckBackPath,
    neckHolePath,
    collarFoldPath,
    hoodPath,
    cuffsPath,
    cuffBands,
    armholeRibPath,
    placketPath,
    pocketPath,
    allRibPath,
    seamLines,
    creaseShadows,
    sleeveAxes,
    buttons,
    zipperLine,
    fringes,
    hasSleeves,
    hasButtons,
    hasZipper,
    hasHood,
    hasFringes,
    isOpenFront,
    isPoncho,
    isVest,
    isBolero,
    isAccessory: false,
  };
  cachedGeomKey = key;
  state.geomDirty = false;
  return cachedGeom;
}

export function hitTestMotif(x: number, y: number): boolean {
  if (state.placement !== 'big_center' || !state.lastMotifRect) return false;
  const r = state.lastMotifRect;
  const pad = 8;
  return x >= r.left - pad && x <= r.left + r.width + pad && y >= r.top - pad && y <= r.top + r.height + pad;
}

export function hitTestSweater(ctx: CanvasRenderingContext2D, x: number, y: number): string | null {
  const geom = state.lastGeom as GarmentGeometry | null;
  if (!geom) return null;

  if (geom.hasButtons) {
    for (const btn of geom.buttons) {
      const dx = x - btn.x;
      const dy = y - btn.y;
      if (dx * dx + dy * dy <= (btn.r + 8) * (btn.r + 8)) return 'buttons';
    }
  }
  if (geom.hasZipper && geom.zipperLine) {
    const zl = geom.zipperLine;
    if (Math.abs(x - zl.x) <= 10 && y >= zl.y1 && y <= zl.y2) return 'buttons';
  }
  if (ctx.isPointInPath(geom.allRibPath, x, y)) return 'rib';
  if (geom.hasSleeves && ctx.isPointInPath(geom.sleevesPath, x, y)) return 'sleeves';
  if (ctx.isPointInPath(geom.bodyPath, x, y)) return 'body';
  if (geom.hasHood && ctx.isPointInPath(geom.hoodPath, x, y)) return 'body';
  return null;
}

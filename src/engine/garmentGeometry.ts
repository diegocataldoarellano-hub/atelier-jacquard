import { state } from '../state/store';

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
  neckHolePath: Path2D;
  hoodPath: Path2D;
  cuffsPath: Path2D;
  cuffBands: { x: number; y: number; w: number; h: number; side: string; cx: number; cy: number }[];
  armholeRibPath: Path2D;
  placketPath: Path2D;
  pocketPath: Path2D;
  allRibPath: Path2D;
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
  const neckHolePath = new Path2D();
  const hoodPath = new Path2D();
  const cuffsPath = new Path2D();
  const armholeRibPath = new Path2D();
  const placketPath = new Path2D();
  const pocketPath = new Path2D();
  const heelPatches: Path2D[] = [];
  let pompom: { x: number; y: number; r: number } | undefined;

  let left = cx - 150;
  let right = cx + 150;
  let top = 130;
  let bottom = 530;
  let ribH = 68;

  if (type === 'beanie') {
    left = cx - 160;
    right = cx + 160;
    top = 175;
    bottom = 520;
    ribH = 74;
    pompom = { x: cx, y: top - 28, r: 34 };

    bodyPath.moveTo(left, bottom - ribH);
    bodyPath.bezierCurveTo(left - 6, top + 60, cx - 95, top, cx, top);
    bodyPath.bezierCurveTo(cx + 95, top, right + 6, top + 60, right, bottom - ribH);
    bodyPath.closePath();

    hemRibPath.rect(left - 4, bottom - ribH, right - left + 8, ribH);
  } else if (type === 'mittens') {
    left = cx - 205;
    right = cx + 205;
    top = 155;
    bottom = 545;
    ribH = 66;

    // Manopla izquierda (con pulgar hacia adentro)
    const lx = cx - 110;
    bodyPath.moveTo(lx - 62, bottom - ribH);
    bodyPath.lineTo(lx - 68, top + 120);
    bodyPath.bezierCurveTo(lx - 68, top - 10, lx + 68, top - 10, lx + 68, top + 120);
    bodyPath.lineTo(lx + 68, top + 195);
    bodyPath.quadraticCurveTo(lx + 108, top + 155, lx + 114, top + 205);
    bodyPath.quadraticCurveTo(lx + 114, top + 255, lx + 64, top + 270);
    bodyPath.lineTo(lx + 62, bottom - ribH);
    bodyPath.closePath();
    hemRibPath.rect(lx - 64, bottom - ribH, 128, ribH);

    // Manopla derecha (espejo)
    const rx = cx + 110;
    bodyPath.moveTo(rx + 62, bottom - ribH);
    bodyPath.lineTo(rx + 68, top + 120);
    bodyPath.bezierCurveTo(rx + 68, top - 10, rx - 68, top - 10, rx - 68, top + 120);
    bodyPath.lineTo(rx - 68, top + 195);
    bodyPath.quadraticCurveTo(rx - 108, top + 155, rx - 114, top + 205);
    bodyPath.quadraticCurveTo(rx - 114, top + 255, rx - 64, top + 270);
    bodyPath.lineTo(rx - 62, bottom - ribH);
    bodyPath.closePath();
    hemRibPath.rect(rx - 64, bottom - ribH, 128, ribH);
  } else {
    // Calcetines (Par)
    left = cx - 210;
    right = cx + 210;
    top = 135;
    bottom = 555;
    ribH = 54;

    const drawSock = (sx: number, dir: number) => {
      const ankleY = top + 260;
      const footY = bottom - 30;
      bodyPath.moveTo(sx - 46 * dir, top + ribH);
      bodyPath.lineTo(sx - 50 * dir, ankleY);
      bodyPath.quadraticCurveTo(sx - 54 * dir, footY, sx + 118 * dir, footY);
      bodyPath.bezierCurveTo(sx + 165 * dir, footY, sx + 165 * dir, ankleY + 55, sx + 105 * dir, ankleY + 46);
      bodyPath.lineTo(sx + 46 * dir, ankleY);
      bodyPath.lineTo(sx + 46 * dir, top + ribH);
      bodyPath.closePath();

      // Puño superior
      hemRibPath.rect(Math.min(sx - 48 * dir, sx + 48 * dir), top, 96, ribH);

      // Puntera & talón en color ribete
      const toe = new Path2D();
      toe.ellipse(sx + 132 * dir, footY - 40, 28, 36, 0, 0, Math.PI * 2);
      heelPatches.push(toe);
      const heel = new Path2D();
      heel.ellipse(sx - 24 * dir, footY - 38, 28, 32, 0, 0, Math.PI * 2);
      heelPatches.push(heel);
    };

    drawSock(cx - 125, -1);
    drawSock(cx + 125, 1);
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
    neckHolePath,
    hoodPath,
    cuffsPath,
    cuffBands: [],
    armholeRibPath,
    placketPath,
    pocketPath,
    allRibPath,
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
  const shoulderHalfW = bodyW * (isOversized ? 0.55 : 0.49);
  const shLeftX = cx - shoulderHalfW;
  const shRightX = cx + shoulderHalfW;

  const ribH = isPoncho ? 0 : Math.max(18, Math.min(34, realBodyH * (isCropped ? 0.14 : 0.095)));
  const neckW = Math.min(bodyW * (type === 'boatneck' ? 0.62 : type === 'shawl' ? 0.46 : 0.36), bodyW - 36);
  const neckLeftX = cx - neckW * 0.5;
  const neckRightX = cx + neckW * 0.5;
  const neckDip =
    type === 'boatneck'
      ? 18
      : type === 'vneck'
        ? realBodyH * 0.3
        : type === 'cardigan'
          ? realBodyH * 0.34
          : type === 'shawl'
            ? realBodyH * 0.36
            : 30;
  const armholeY = shoulderY + Math.min(realBodyH * 0.42, bodyW * 0.44);

  const bodyPath = new Path2D();
  if (isPoncho) {
    const topHalf = bodyW * 0.24;
    const botHalf = bodyW * 0.58;
    bodyPath.moveTo(cx - topHalf, shoulderY - 8);
    bodyPath.lineTo(cx + topHalf, shoulderY - 8);
    bodyPath.quadraticCurveTo(cx + botHalf * 0.72, shoulderY + realBodyH * 0.28, cx + botHalf, hemY);
    bodyPath.quadraticCurveTo(cx, hemY + 26, cx - botHalf, hemY);
    bodyPath.quadraticCurveTo(cx - botHalf * 0.72, shoulderY + realBodyH * 0.28, cx - topHalf, shoulderY - 8);
    bodyPath.closePath();
  } else if (isBolero) {
    bodyPath.moveTo(neckLeftX, shoulderY - 4);
    bodyPath.lineTo(shLeftX, shoulderY + 12);
    bodyPath.lineTo(leftX, armholeY);
    bodyPath.lineTo(leftX + 4, hemY - ribH);
    bodyPath.quadraticCurveTo(cx - bodyW * 0.14, hemY - ribH, cx - 10, shoulderY + realBodyH * 0.46);
    bodyPath.lineTo(cx + 10, shoulderY + realBodyH * 0.46);
    bodyPath.quadraticCurveTo(cx + bodyW * 0.14, hemY - ribH, rightX - 4, hemY - ribH);
    bodyPath.lineTo(rightX, armholeY);
    bodyPath.lineTo(shRightX, shoulderY + 12);
    bodyPath.lineTo(neckRightX, shoulderY - 4);
    bodyPath.quadraticCurveTo(cx, shoulderY + 20, neckLeftX, shoulderY - 4);
    bodyPath.closePath();
  } else if (isVest) {
    const armInset = bodyW * 0.1;
    bodyPath.moveTo(neckLeftX, shoulderY - 2);
    bodyPath.lineTo(shLeftX + 12, shoulderY + 10);
    bodyPath.quadraticCurveTo(leftX + armInset, armholeY * 0.52 + shoulderY * 0.48, leftX, armholeY);
    bodyPath.lineTo(leftX + 2, hemY - ribH);
    bodyPath.lineTo(rightX - 2, hemY - ribH);
    bodyPath.lineTo(rightX, armholeY);
    bodyPath.quadraticCurveTo(rightX - armInset, armholeY * 0.52 + shoulderY * 0.48, shRightX - 12, shoulderY + 10);
    bodyPath.lineTo(neckRightX, shoulderY - 2);
    bodyPath.quadraticCurveTo(cx, shoulderY + 22, neckLeftX, shoulderY - 2);
    bodyPath.closePath();
  } else {
    const flare = isTunic ? 16 : 0;
    const shDrop = isOversized ? 26 : 14;
    bodyPath.moveTo(neckLeftX, shoulderY - 2);
    bodyPath.lineTo(shLeftX, shoulderY + shDrop);
    bodyPath.lineTo(leftX, armholeY);
    bodyPath.lineTo(leftX - flare, hemY - ribH);
    bodyPath.lineTo(rightX + flare, hemY - ribH);
    bodyPath.lineTo(rightX, armholeY);
    bodyPath.lineTo(shRightX, shoulderY + shDrop);
    bodyPath.lineTo(neckRightX, shoulderY - 2);
    bodyPath.quadraticCurveTo(cx, shoulderY + (type === 'boatneck' ? 14 : 24), neckLeftX, shoulderY - 2);
    bodyPath.closePath();
  }

  const sleevesPath = new Path2D();
  const cuffsPath = new Path2D();
  const cuffBands: GarmentGeometry['cuffBands'] = [];
  let totalLeft = isPoncho ? cx - bodyW * 0.58 : leftX;
  let totalRight = isPoncho ? cx + bodyW * 0.58 : rightX;

  if (hasSleeves) {
    const shDrop = isOversized ? 26 : 14;
    const sleeveLen = Math.min(270, Math.max(155, bodyH * 0.88));
    const sleeveSpread = isOversized ? bodyW * 0.4 : bodyW * 0.36;
    const cuffW = isOversized ? 42 : 34;
    const cuffH = 22;
    const endY = Math.min(h - 70, shoulderY + shDrop + sleeveLen);

    const lsTopX = shLeftX;
    const lsTopY = shoulderY + shDrop;
    const lsOutEndX = Math.max(20, leftX - sleeveSpread);
    const lsInEndX = lsOutEndX + cuffW;
    const lsCuffTopY = endY - cuffH;

    sleevesPath.moveTo(lsTopX, lsTopY);
    sleevesPath.quadraticCurveTo(lsOutEndX - 10, lsTopY + sleeveLen * 0.38, lsOutEndX, lsCuffTopY);
    sleevesPath.lineTo(lsInEndX, lsCuffTopY + 8);
    sleevesPath.lineTo(leftX, armholeY);
    sleevesPath.closePath();

    cuffsPath.moveTo(lsOutEndX, lsCuffTopY);
    cuffsPath.lineTo(lsInEndX, lsCuffTopY + 8);
    cuffsPath.lineTo(lsInEndX - 3, endY + 7);
    cuffsPath.lineTo(lsOutEndX + 3, endY);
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
    sleevesPath.quadraticCurveTo(rsOutEndX + 10, rsTopY + sleeveLen * 0.38, rsOutEndX, rsCuffTopY);
    sleevesPath.lineTo(rsInEndX, rsCuffTopY + 8);
    sleevesPath.lineTo(rightX, armholeY);
    sleevesPath.closePath();

    cuffsPath.moveTo(rsOutEndX, rsCuffTopY);
    cuffsPath.lineTo(rsInEndX, rsCuffTopY + 8);
    cuffsPath.lineTo(rsInEndX + 3, endY + 7);
    cuffsPath.lineTo(rsOutEndX - 3, endY);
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

    totalLeft = Math.min(totalLeft, lsOutEndX);
    totalRight = Math.max(totalRight, rsOutEndX);
  }

  const bodyPlusSleevesPath = new Path2D(bodyPath);
  if (hasSleeves) bodyPlusSleevesPath.addPath(sleevesPath);

  const hemRibPath = new Path2D();
  if (!isPoncho && !isBolero) {
    const flare = isTunic ? 16 : 0;
    hemRibPath.rect(leftX - flare + 2, hemY - ribH, bodyW + flare * 2 - 4, ribH);
  } else if (isBolero) {
    hemRibPath.moveTo(leftX + 4, hemY - ribH);
    hemRibPath.quadraticCurveTo(cx - bodyW * 0.14, hemY - ribH, cx - 10, shoulderY + realBodyH * 0.46);
    hemRibPath.lineTo(cx - 10, shoulderY + realBodyH * 0.46 + ribH * 0.72);
    hemRibPath.quadraticCurveTo(cx - bodyW * 0.14, hemY, leftX + 6, hemY);
    hemRibPath.closePath();

    hemRibPath.moveTo(rightX - 4, hemY - ribH);
    hemRibPath.quadraticCurveTo(cx + bodyW * 0.14, hemY - ribH, cx + 10, shoulderY + realBodyH * 0.46);
    hemRibPath.lineTo(cx + 10, shoulderY + realBodyH * 0.46 + ribH * 0.72);
    hemRibPath.quadraticCurveTo(cx + bodyW * 0.14, hemY, rightX - 6, hemY);
    hemRibPath.closePath();
  }

  const neckRibPath = new Path2D();
  const neckHolePath = new Path2D();
  const hoodPath = new Path2D();
  let neckTopY = shoulderY - 6;

  if (hasHood) {
    neckTopY = shoulderY - 82;
    hoodPath.moveTo(neckLeftX - 18, shoulderY + 6);
    hoodPath.quadraticCurveTo(neckLeftX - 36, shoulderY - 56, cx, neckTopY);
    hoodPath.quadraticCurveTo(neckRightX + 36, shoulderY - 56, neckRightX + 18, shoulderY + 6);
    hoodPath.quadraticCurveTo(cx, shoulderY + 34, neckLeftX - 18, shoulderY + 6);
    hoodPath.closePath();

    neckHolePath.moveTo(neckLeftX + 6, shoulderY - 4);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 60, neckRightX - 6, shoulderY - 4);
    neckHolePath.quadraticCurveTo(cx, shoulderY + 28, neckLeftX + 6, shoulderY - 4);
    neckHolePath.closePath();
  } else if (type === 'turtleneck' || hasZipper) {
    const collarH = type === 'turtleneck' ? 46 : 36;
    neckTopY = shoulderY - collarH;
    neckRibPath.moveTo(neckLeftX - 4, shoulderY + 6);
    neckRibPath.lineTo(neckLeftX + 4, neckTopY);
    neckRibPath.quadraticCurveTo(cx, neckTopY - 8, neckRightX - 4, neckTopY);
    neckRibPath.lineTo(neckRightX + 4, shoulderY + 6);
    neckRibPath.quadraticCurveTo(cx, shoulderY + 24, neckLeftX - 4, shoulderY + 6);
    neckRibPath.closePath();
  } else if (type === 'vneck' || isOpenFront) {
    const band = type === 'shawl' ? 24 : 14;
    neckRibPath.moveTo(neckLeftX - 2, shoulderY - 6);
    neckRibPath.lineTo(cx, shoulderY + neckDip + band);
    neckRibPath.lineTo(neckRightX + 2, shoulderY - 6);
    neckRibPath.lineTo(neckRightX - band + 4, shoulderY - 6);
    neckRibPath.lineTo(cx, shoulderY + neckDip);
    neckRibPath.lineTo(neckLeftX + band - 4, shoulderY - 6);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + band - 4, shoulderY - 6);
    neckHolePath.lineTo(cx, shoulderY + neckDip);
    neckHolePath.lineTo(neckRightX - band + 4, shoulderY - 6);
    neckHolePath.quadraticCurveTo(cx, shoulderY + 4, neckLeftX + band - 4, shoulderY - 6);
    neckHolePath.closePath();
  } else if (type === 'polo') {
    neckTopY = shoulderY - 22;
    neckRibPath.moveTo(neckLeftX - 6, shoulderY - 2);
    neckRibPath.lineTo(neckLeftX + 2, neckTopY);
    neckRibPath.lineTo(cx, shoulderY + 14);
    neckRibPath.lineTo(neckRightX - 2, neckTopY);
    neckRibPath.lineTo(neckRightX + 6, shoulderY - 2);
    neckRibPath.lineTo(cx + 26, shoulderY + 28);
    neckRibPath.lineTo(cx, shoulderY + 12);
    neckRibPath.lineTo(cx - 26, shoulderY + 28);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + 8, shoulderY - 8);
    neckHolePath.quadraticCurveTo(cx, shoulderY + 12, neckRightX - 8, shoulderY - 8);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 18, neckLeftX + 8, shoulderY - 8);
    neckHolePath.closePath();
  } else {
    const depth = type === 'boatneck' ? 16 : 26;
    const band = 14;
    neckTopY = shoulderY - 10;
    neckRibPath.moveTo(neckLeftX - 6, shoulderY - 2);
    neckRibPath.quadraticCurveTo(cx, shoulderY + depth + band, neckRightX + 6, shoulderY - 2);
    neckRibPath.quadraticCurveTo(cx, shoulderY - 16, neckLeftX - 6, shoulderY - 2);
    neckRibPath.closePath();

    neckHolePath.moveTo(neckLeftX + 8, shoulderY - 2);
    neckHolePath.quadraticCurveTo(cx, shoulderY + depth - 2, neckRightX - 8, shoulderY - 2);
    neckHolePath.quadraticCurveTo(cx, shoulderY - 12, neckLeftX + 8, shoulderY - 2);
    neckHolePath.closePath();
  }

  const placketPath = new Path2D();
  const buttons: { x: number; y: number; r: number }[] = [];
  let zipperLine: { x: number; y1: number; y2: number } | null = null;
  const placketW = 20;

  if (type === 'cardigan' || type === 'shawl') {
    const pTop = shoulderY + neckDip - 2;
    placketPath.rect(cx - placketW * 0.5, pTop, placketW, hemY - pTop);
    const btnCount = 5;
    for (let i = 0; i < btnCount; i++) {
      const by = pTop + 20 + i * ((hemY - ribH - pTop - 28) / Math.max(1, btnCount - 1));
      buttons.push({ x: cx, y: by, r: 6.5 });
    }
  } else if (type === 'polo') {
    const pTop = shoulderY + 12;
    const pBot = shoulderY + Math.min(115, realBodyH * 0.36);
    placketPath.rect(cx - 10, pTop, 20, pBot - pTop);
    buttons.push({ x: cx, y: pTop + 22, r: 4.5 });
    buttons.push({ x: cx, y: pTop + 48, r: 4.5 });
    buttons.push({ x: cx, y: pTop + 74, r: 4.5 });
  } else if (type === 'bolero') {
    buttons.push({ x: cx, y: shoulderY + realBodyH * 0.44, r: 6 });
  } else if (hasZipper) {
    zipperLine = { x: cx, y1: neckTopY + 2, y2: shoulderY + realBodyH * 0.34 };
  }

  const armholeRibPath = new Path2D();
  if (isVest) {
    const armInset = bodyW * 0.1;
    armholeRibPath.moveTo(shLeftX + 12, shoulderY + 10);
    armholeRibPath.quadraticCurveTo(leftX + armInset, armholeY * 0.52 + shoulderY * 0.48, leftX, armholeY);
    armholeRibPath.lineTo(leftX + 9, armholeY - 4);
    armholeRibPath.quadraticCurveTo(leftX + armInset + 10, armholeY * 0.52 + shoulderY * 0.48, shLeftX + 22, shoulderY + 13);
    armholeRibPath.closePath();

    armholeRibPath.moveTo(shRightX - 12, shoulderY + 10);
    armholeRibPath.quadraticCurveTo(rightX - armInset, armholeY * 0.52 + shoulderY * 0.48, rightX, armholeY);
    armholeRibPath.lineTo(rightX - 9, armholeY - 4);
    armholeRibPath.quadraticCurveTo(rightX - armInset - 10, armholeY * 0.52 + shoulderY * 0.48, shRightX - 22, shoulderY + 13);
    armholeRibPath.closePath();
  }

  const pocketPath = new Path2D();
  if (hasHood) {
    const pw = bodyW * 0.56;
    const ph = Math.min(72, realBodyH * 0.24);
    const py = hemY - ribH - ph - 10;
    pocketPath.moveTo(cx - pw * 0.42, py);
    pocketPath.lineTo(cx + pw * 0.42, py);
    pocketPath.lineTo(cx + pw * 0.5, py + ph * 0.48);
    pocketPath.lineTo(cx + pw * 0.5, py + ph);
    pocketPath.lineTo(cx - pw * 0.5, py + ph);
    pocketPath.lineTo(cx - pw * 0.5, py + ph * 0.48);
    pocketPath.closePath();
  }

  const fringes: { x: number; y1: number; y2: number }[] = [];
  if (hasFringes) {
    const botHalf = bodyW * 0.58;
    const count = 24;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const fx = cx - botHalf + t * botHalf * 2;
      const curveY = hemY + Math.sin(t * Math.PI) * 14;
      fringes.push({ x: fx, y1: curveY - 2, y2: curveY + 26 + (i % 2) * 4 });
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
    neckHolePath,
    hoodPath,
    cuffsPath,
    cuffBands,
    armholeRibPath,
    placketPath,
    pocketPath,
    allRibPath,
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

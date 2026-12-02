import { ResetGestureMode } from '../types/models';

export interface GesturePoint {
  x: number;
  y: number;
}

export type DrawnStroke = GesturePoint[];

export type RecognizedResetGesture = 'circle' | 'cross' | null;

export type SwipeDirection = 'left' | 'right' | null;

function distance(a: GesturePoint, b: GesturePoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function strokeLength(stroke: DrawnStroke): number {
  let total = 0;
  for (let i = 1; i < stroke.length; i += 1) {
    total += distance(stroke[i - 1], stroke[i]);
  }
  return total;
}

function getBounds(points: DrawnStroke): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Checks if two line segments (p1-p2) and (p3-p4) intersect strictly inside their spans.
 */
export function segmentsIntersect(
  p1: GesturePoint,
  p2: GesturePoint,
  p3: GesturePoint,
  p4: GesturePoint
): boolean {
  const ccw = (a: GesturePoint, b: GesturePoint, c: GesturePoint) =>
    (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x);

  const d1 = ccw(p3, p4, p1);
  const d2 = ccw(p3, p4, p2);
  const d3 = ccw(p1, p2, p3);
  const d4 = ccw(p1, p2, p4);

  return (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  );
}

/**
 * Detects a clean horizontal swipe left/right (distinct from a circle or diagonal cross stroke).
 */
export function detectHorizontalSwipe(stroke: DrawnStroke): SwipeDirection {
  if (stroke.length < 3) {
    return null;
  }
  const first = stroke[0];
  const last = stroke[stroke.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx < 58) {
    return null;
  }

  const bounds = getBounds(stroke);
  // Horizontal swipe should be mostly flat and mostly monotonic
  if (bounds.height > Math.max(48, absDx * 0.45)) {
    return null;
  }
  if (absDy > absDx * 0.4) {
    return null;
  }

  const len = strokeLength(stroke);
  if (len > absDx * 1.45) {
    return null;
  }

  return dx < 0 ? 'left' : 'right';
}

/**
 * Recognizes a drawn Circle (◯) reset gesture.
 */
export function isCircleGesture(stroke: DrawnStroke): boolean {
  if (stroke.length < 10) {
    return false;
  }

  const bounds = getBounds(stroke);
  const minDim = Math.min(bounds.width, bounds.height);
  const maxDim = Math.max(bounds.width, bounds.height);

  if (minDim < 42 || maxDim < 48) {
    return false;
  }

  // Aspect ratio should be roughly circular/oval (not flat line)
  const aspectRatio = minDim / maxDim;
  if (aspectRatio < 0.5) {
    return false;
  }

  // Start and end should come reasonably close to closing the loop
  const startEndDist = distance(stroke[0], stroke[stroke.length - 1]);
  if (startEndDist > maxDim * 0.58) {
    return false;
  }

  // Cumulative angular sweep around bounding-box center must be >= ~250 deg
  let totalAngle = 0;
  let prevAngle = Math.atan2(
    stroke[0].y - bounds.centerY,
    stroke[0].x - bounds.centerX
  );

  for (let i = 1; i < stroke.length; i += 1) {
    const currAngle = Math.atan2(
      stroke[i].y - bounds.centerY,
      stroke[i].x - bounds.centerX
    );
    let delta = currAngle - prevAngle;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    totalAngle += delta;
    prevAngle = currAngle;
  }

  const totalDegrees = (Math.abs(totalAngle) * 180) / Math.PI;
  if (totalDegrees < 250 || totalDegrees > 540) {
    return false;
  }

  // Radii from centroid should stay relatively consistent (avoid messy scribbles)
  const avgRadius = (bounds.width + bounds.height) / 4;
  let radialDeviationSum = 0;
  for (const p of stroke) {
    const r = Math.hypot(p.x - bounds.centerX, p.y - bounds.centerY);
    radialDeviationSum += Math.abs(r - avgRadius);
  }
  const meanDeviationRatio = radialDeviationSum / stroke.length / avgRadius;
  return meanDeviationRatio < 0.42;
}

function isDiagonalStroke(stroke: DrawnStroke): {
  valid: boolean;
  slopeSign: 1 | -1 | 0;
  start: GesturePoint;
  end: GesturePoint;
} {
  if (stroke.length < 3) {
    return {
      valid: false,
      slopeSign: 0,
      start: { x: 0, y: 0 },
      end: { x: 0, y: 0 },
    };
  }
  const start = stroke[0];
  const end = stroke[stroke.length - 1];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const straightDist = Math.hypot(dx, dy);
  const pathLen = strokeLength(stroke);

  if (straightDist < 42) {
    return { valid: false, slopeSign: 0, start, end };
  }
  // Should be fairly straight
  if (pathLen > straightDist * 1.4) {
    return { valid: false, slopeSign: 0, start, end };
  }

  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  // Diagonal: neither purely horizontal nor purely vertical
  if (absDx < 18 || absDy < 18) {
    return { valid: false, slopeSign: 0, start, end };
  }
  const ratio = Math.min(absDx, absDy) / Math.max(absDx, absDy);
  if (ratio < 0.35) {
    return { valid: false, slopeSign: 0, start, end };
  }

  const slopeSign: 1 | -1 = dx * dy >= 0 ? 1 : -1;
  return { valid: true, slopeSign, start, end };
}

/**
 * Recognizes a drawn Cross (✕) reset gesture from two intersecting opposite-diagonal strokes.
 */
export function isTwoStrokeCrossGesture(
  firstStroke: DrawnStroke,
  secondStroke: DrawnStroke
): boolean {
  const a = isDiagonalStroke(firstStroke);
  const b = isDiagonalStroke(secondStroke);

  if (!a.valid || !b.valid) {
    return false;
  }
  if (a.slopeSign === b.slopeSign) {
    return false;
  }

  return segmentsIntersect(a.start, a.end, b.start, b.end);
}

/**
 * Evaluates strokes against the user's configured resetGestureMode.
 */
export function recognizeResetGesture(
  strokes: readonly DrawnStroke[],
  mode: ResetGestureMode
): RecognizedResetGesture {
  if (mode === 'off' || strokes.length === 0) {
    return null;
  }

  const latest = strokes[strokes.length - 1];

  if ((mode === 'both' || mode === 'circle') && isCircleGesture(latest)) {
    return 'circle';
  }

  if (
    (mode === 'both' || mode === 'cross') &&
    strokes.length >= 2 &&
    isTwoStrokeCrossGesture(strokes[strokes.length - 2], latest)
  ) {
    return 'cross';
  }

  return null;
}

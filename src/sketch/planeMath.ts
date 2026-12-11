import type {
  OriginPlaneId,
  SketchAnchorKind,
  SketchDimension,
  SketchDimensionKind,
  SketchEntity,
  SketchFeature,
  SketchPlaneFrame,
  SketchVariable,
} from '../types/cad';
import { evaluateExpression } from '../utils/expressionEval';

type Vec3 = [number, number, number];

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-12) return [0, 0, 1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function getOriginPlaneFrame(planeId: OriginPlaneId): SketchPlaneFrame {
  switch (planeId) {
    case 'XY':
      return {
        origin: [0, 0, 0],
        xDir: [1, 0, 0],
        yDir: [0, 1, 0],
        normal: [0, 0, 1],
      };
    case 'XZ':
      return {
        origin: [0, 0, 0],
        xDir: [1, 0, 0],
        yDir: [0, 0, 1],
        normal: [0, -1, 0],
      };
    case 'YZ':
      return {
        origin: [0, 0, 0],
        xDir: [0, 1, 0],
        yDir: [0, 0, 1],
        normal: [1, 0, 0],
      };
  }
}

/**
 * Builds a right-handed orthonormal frame where yDir = normal × xDir,
 * matching replicad's `new Plane(origin, xDir, normal)` convention.
 */
export function buildOrthonormalFrame(
  origin: Vec3,
  normalInput: Vec3,
): SketchPlaneFrame {
  const normal = normalize(normalInput);

  // Follow replicad's makePlaneFromFace convention when near Z, otherwise Z × normal
  const worldZ: Vec3 = [0, 0, 1];
  let xCandidate = cross(worldZ, normal);
  if (Math.hypot(xCandidate[0], xCandidate[1], xCandidate[2]) < 1e-6) {
    xCandidate = [1, 0, 0];
  }
  const xDir = normalize(xCandidate);
  const yDir = normalize(cross(normal, xDir));

  return {
    origin: [origin[0], origin[1], origin[2]],
    xDir,
    yDir,
    normal,
  };
}

function rotateVecAroundAxis(v: Vec3, axisUnit: Vec3, angleRad: number): Vec3 {
  if (Math.abs(angleRad) < 1e-9) return v;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const kdv = dot(axisUnit, v);
  const kxv = cross(axisUnit, v);
  return [
    v[0] * c + kxv[0] * s + axisUnit[0] * kdv * (1 - c),
    v[1] * c + kxv[1] * s + axisUnit[1] * kdv * (1 - c),
    v[2] * c + kxv[2] * s + axisUnit[2] * kdv * (1 - c),
  ];
}

export function computePlaneFeatureFrame(
  baseFrame: SketchPlaneFrame,
  offsetMm: number,
  angleDeg = 0,
  tiltAxis: 'U' | 'V' = 'U',
): SketchPlaneFrame {
  const shiftedOrigin: Vec3 = [
    baseFrame.origin[0] + baseFrame.normal[0] * offsetMm,
    baseFrame.origin[1] + baseFrame.normal[1] * offsetMm,
    baseFrame.origin[2] + baseFrame.normal[2] * offsetMm,
  ];
  const rad = (angleDeg * Math.PI) / 180;
  if (Math.abs(rad) < 1e-7) {
    return {
      origin: shiftedOrigin,
      xDir: [...baseFrame.xDir],
      yDir: [...baseFrame.yDir],
      normal: [...baseFrame.normal],
    };
  }
  const axisVec = tiltAxis === 'V' ? baseFrame.yDir : baseFrame.xDir;
  const xDir = normalize(rotateVecAroundAxis(baseFrame.xDir, axisVec, rad));
  const normal = normalize(rotateVecAroundAxis(baseFrame.normal, axisVec, rad));
  const yDir = normalize(cross(normal, xDir));
  return {
    origin: shiftedOrigin,
    xDir,
    yDir,
    normal,
  };
}

export function plane2DToWorld(
  frame: SketchPlaneFrame,
  u: number,
  v: number,
  normalOffset = 0,
): Vec3 {
  return [
    frame.origin[0] +
      u * frame.xDir[0] +
      v * frame.yDir[0] +
      normalOffset * frame.normal[0],
    frame.origin[1] +
      u * frame.xDir[1] +
      v * frame.yDir[1] +
      normalOffset * frame.normal[1],
    frame.origin[2] +
      u * frame.xDir[2] +
      v * frame.yDir[2] +
      normalOffset * frame.normal[2],
  ];
}

export function worldToPlane2D(
  frame: SketchPlaneFrame,
  worldPoint: Vec3,
): [number, number] {
  const delta: Vec3 = [
    worldPoint[0] - frame.origin[0],
    worldPoint[1] - frame.origin[1],
    worldPoint[2] - frame.origin[2],
  ];
  return [dot(delta, frame.xDir), dot(delta, frame.yDir)];
}

export function resolveSketchEntityDimensions(
  entity: SketchEntity,
  variables: SketchVariable[],
): SketchEntity {
  if (variables.length === 0) return entity;
  const varMap = new Map(variables.map((v) => [v.id, v.value]));

  if (entity.kind === 'rectangle') {
    const width =
      entity.widthVar && varMap.has(entity.widthVar)
        ? Math.max(0.1, varMap.get(entity.widthVar)!)
        : entity.width;
    const height =
      entity.heightVar && varMap.has(entity.heightVar)
        ? Math.max(0.1, varMap.get(entity.heightVar)!)
        : entity.height;
    return { ...entity, width, height };
  }

  if (entity.kind === 'circle') {
    const radius =
      entity.radiusVar && varMap.has(entity.radiusVar)
        ? Math.max(0.1, varMap.get(entity.radiusVar)!)
        : entity.radius;
    return { ...entity, radius };
  }

  if (entity.kind === 'line') {
    if (entity.lengthVar && varMap.has(entity.lengthVar)) {
      const targetLen = Math.max(0.1, varMap.get(entity.lengthVar)!);
      const dx = entity.x2 - entity.x1;
      const dy = entity.y2 - entity.y1;
      const currentLen = Math.hypot(dx, dy);
      if (currentLen > 1e-8) {
        const scale = targetLen / currentLen;
        return {
          ...entity,
          x2: entity.x1 + dx * scale,
          y2: entity.y1 + dy * scale,
        };
      }
      return { ...entity, x2: entity.x1 + targetLen, y2: entity.y1 };
    }
    return entity;
  }

  if (entity.kind === 'polygon') {
    const radius =
      entity.radiusVar && varMap.has(entity.radiusVar)
        ? Math.max(0.1, varMap.get(entity.radiusVar)!)
        : entity.radius;
    return { ...entity, radius };
  }

  if (entity.kind === 'ellipse') {
    const rx =
      entity.rxVar && varMap.has(entity.rxVar)
        ? Math.max(0.1, varMap.get(entity.rxVar)!)
        : entity.rx;
    const ry =
      entity.ryVar && varMap.has(entity.ryVar)
        ? Math.max(0.1, varMap.get(entity.ryVar)!)
        : entity.ry;
    return { ...entity, rx, ry };
  }

  if (entity.kind === 'slot') {
    const width =
      entity.widthVar && varMap.has(entity.widthVar)
        ? Math.max(0.2, varMap.get(entity.widthVar)!)
        : entity.width;
    return { ...entity, width };
  }

  return entity;
}

export interface ArcGeometry2D {
  cx: number;
  cy: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  ccw: boolean;
}

/**
 * Computes circle center, radius, and sweep direction for a 3-point arc
 * passing from (x1, y1) through (mx, my) to (x2, y2).
 */
export function computeArcFromThreePoints(
  x1: number,
  y1: number,
  mx: number,
  my: number,
  x2: number,
  y2: number,
): ArcGeometry2D | null {
  const d =
    2 * (x1 * (my - y2) + mx * (y2 - y1) + x2 * (y1 - my));
  if (Math.abs(d) < 1e-7) {
    return null;
  }

  const x1Sq = x1 * x1 + y1 * y1;
  const mxSq = mx * mx + my * my;
  const x2Sq = x2 * x2 + y2 * y2;

  const cx =
    (x1Sq * (my - y2) + mxSq * (y2 - y1) + x2Sq * (y1 - my)) / d;
  const cy =
    (x1Sq * (x2 - mx) + mxSq * (x1 - x2) + x2Sq * (mx - x1)) / d;
  const radius = Math.hypot(x1 - cx, y1 - cy);

  const aStart = Math.atan2(y1 - cy, x1 - cx);
  const aMid = Math.atan2(my - cy, mx - cx);
  const aEnd = Math.atan2(y2 - cy, x2 - cx);

  const normAngle = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const s = normAngle(aStart);
  const m = normAngle(aMid);
  const e = normAngle(aEnd);

  const ccwSweepEnd = normAngle(e - s);
  const ccwSweepMid = normAngle(m - s);
  const ccw = ccwSweepMid < ccwSweepEnd;

  return {
    cx,
    cy,
    radius,
    startAngle: aStart,
    endAngle: aEnd,
    ccw,
  };
}

/**
 * Computes circle center & radius passing through three non-collinear 2D points.
 */
export function computeCircleFromThreePoints(
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
): { cx: number; cy: number; radius: number } | null {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(d) < 1e-6) return null;
  const sq1 = x1 * x1 + y1 * y1;
  const sq2 = x2 * x2 + y2 * y2;
  const sq3 = x3 * x3 + y3 * y3;
  const cx = (sq1 * (y2 - y3) + sq2 * (y3 - y1) + sq3 * (y1 - y2)) / d;
  const cy = (sq1 * (x3 - x2) + sq2 * (x1 - x3) + sq3 * (x2 - x1)) / d;
  const radius = Math.hypot(x1 - cx, y1 - cy);
  if (!Number.isFinite(radius) || radius < 0.05) return null;
  return { cx, cy, radius };
}

export function computeMidpointLineEndpoints(
  center: [number, number],
  endPt: [number, number],
): { x1: number; y1: number; x2: number; y2: number } {
  return {
    x1: Number((2 * center[0] - endPt[0]).toFixed(3)),
    y1: Number((2 * center[1] - endPt[1]).toFixed(3)),
    x2: Number(endPt[0].toFixed(3)),
    y2: Number(endPt[1].toFixed(3)),
  };
}

export function computeCornerRectangle(
  p1: [number, number],
  p2: [number, number],
): { cx: number; cy: number; width: number; height: number } {
  return {
    cx: Number(((p1[0] + p2[0]) / 2).toFixed(3)),
    cy: Number(((p1[1] + p2[1]) / 2).toFixed(3)),
    width: Number(Math.abs(p2[0] - p1[0]).toFixed(3)),
    height: Number(Math.abs(p2[1] - p1[1]).toFixed(3)),
  };
}

export function computeCenterPointArc(
  center: [number, number],
  startPt: [number, number],
  endPt: [number, number],
): { x1: number; y1: number; mx: number; my: number; x2: number; y2: number } {
  const r = Math.hypot(startPt[0] - center[0], startPt[1] - center[1]);
  const aStart = Math.atan2(startPt[1] - center[1], startPt[0] - center[0]);
  const aEnd = Math.atan2(endPt[1] - center[1], endPt[0] - center[0]);
  let sweep = aEnd - aStart;
  while (sweep <= 0) sweep += Math.PI * 2;
  const aMid = aStart + sweep / 2;
  return {
    x1: Number(startPt[0].toFixed(3)),
    y1: Number(startPt[1].toFixed(3)),
    x2: Number((center[0] + Math.cos(aEnd) * r).toFixed(3)),
    y2: Number((center[1] + Math.sin(aEnd) * r).toFixed(3)),
    mx: Number((center[0] + Math.cos(aMid) * r).toFixed(3)),
    my: Number((center[1] + Math.sin(aMid) * r).toFixed(3)),
  };
}

export function computeTangentArcFromPoint(
  startPt: [number, number],
  tangentDir: [number, number],
  endPt: [number, number],
): { x1: number; y1: number; mx: number; my: number; x2: number; y2: number } {
  const tLen = Math.hypot(tangentDir[0], tangentDir[1]) || 1;
  const tx = tangentDir[0] / tLen;
  const ty = tangentDir[1] / tLen;
  const nx = -ty;
  const ny = tx;
  const dx = endPt[0] - startPt[0];
  const dy = endPt[1] - startPt[1];
  const denom = 2 * (dx * nx + dy * ny);
  if (Math.abs(denom) < 1e-6) {
    return {
      x1: startPt[0],
      y1: startPt[1],
      mx: (startPt[0] + endPt[0]) / 2,
      my: (startPt[1] + endPt[1]) / 2,
      x2: endPt[0],
      y2: endPt[1],
    };
  }
  const signedR = (dx * dx + dy * dy) / denom;
  const cx = startPt[0] + nx * signedR;
  const cy = startPt[1] + ny * signedR;
  const r = Math.abs(signedR);
  const aStart = Math.atan2(startPt[1] - cy, startPt[0] - cx);
  const aEnd = Math.atan2(endPt[1] - cy, endPt[0] - cx);
  const aMid = (() => {
    let diff = aEnd - aStart;
    if (signedR > 0) {
      while (diff <= 0) diff += Math.PI * 2;
    } else {
      while (diff >= 0) diff -= Math.PI * 2;
    }
    return aStart + diff / 2;
  })();
  return {
    x1: Number(startPt[0].toFixed(3)),
    y1: Number(startPt[1].toFixed(3)),
    x2: Number(endPt[0].toFixed(3)),
    y2: Number(endPt[1].toFixed(3)),
    mx: Number((cx + Math.cos(aMid) * r).toFixed(3)),
    my: Number((cy + Math.sin(aMid) * r).toFixed(3)),
  };
}

/**
 * Inserts a new midpoint control point on a Spline or Bezier entity.
 */
export function insertControlPointOnCurve<
  T extends { points: Array<[number, number]> },
>(entity: T): T {
  const pts = entity.points;
  if (pts.length < 2) return entity;
  const midIdx = Math.floor(pts.length / 2);
  const a = pts[midIdx - 1];
  const b = pts[midIdx];
  const inserted: [number, number] = [
    Number(((a[0] + b[0]) / 2).toFixed(3)),
    Number(((a[1] + b[1]) / 2).toFixed(3)),
  ];
  const nextPts = [
    ...pts.slice(0, midIdx),
    inserted,
    ...pts.slice(midIdx),
  ];
  return { ...entity, points: nextPts };
}

export function sampleEntityPoints2D(
  entity: SketchEntity,
  segments = 48,
): Array<[number, number]> {
  if (entity.kind === 'line') {
    return [
      [entity.x1, entity.y1],
      [entity.x2, entity.y2],
    ];
  }

  if (entity.kind === 'rectangle') {
    const hw = entity.width / 2;
    const hh = entity.height / 2;
    const rotRad = ((entity.rotationDeg ?? 0) * Math.PI) / 180;
    const rc = Math.cos(rotRad);
    const rs = Math.sin(rotRad);
    const rotPt = (lx: number, ly: number): [number, number] => [
      entity.cx + lx * rc - ly * rs,
      entity.cy + lx * rs + ly * rc,
    ];
    const ch = Math.max(
      0,
      Math.min(entity.cornerChamfer ?? 0, hw - 0.05, hh - 0.05),
    );
    const r = Math.max(
      0,
      Math.min(entity.cornerRadius ?? 0, hw - 0.05, hh - 0.05),
    );
    if (ch > 0.05) {
      return [
        rotPt(-hw + ch, -hh),
        rotPt(hw - ch, -hh),
        rotPt(hw, -hh + ch),
        rotPt(hw, hh - ch),
        rotPt(hw - ch, hh),
        rotPt(-hw + ch, hh),
        rotPt(-hw, hh - ch),
        rotPt(-hw, -hh + ch),
        rotPt(-hw + ch, -hh),
      ];
    }
    if (r > 0.05) {
      const pts: Array<[number, number]> = [];
      const corners: Array<{ lx: number; ly: number; start: number }> = [
        { lx: hw - r, ly: -hh + r, start: -Math.PI / 2 },
        { lx: hw - r, ly: hh - r, start: 0 },
        { lx: -hw + r, ly: hh - r, start: Math.PI / 2 },
        { lx: -hw + r, ly: -hh + r, start: Math.PI },
      ];
      for (const c of corners) {
        for (let i = 0; i <= 6; i++) {
          const a = c.start + (i / 6) * (Math.PI / 2);
          pts.push(rotPt(c.lx + Math.cos(a) * r, c.ly + Math.sin(a) * r));
        }
      }
      pts.push(pts[0]);
      return pts;
    }
    return [
      rotPt(-hw, -hh),
      rotPt(hw, -hh),
      rotPt(hw, hh),
      rotPt(-hw, hh),
      rotPt(-hw, -hh),
    ];
  }

  if (entity.kind === 'point') {
    return [[entity.x, entity.y]];
  }

  if (entity.kind === 'bezier') {
    const ctrl = entity.closed && entity.points.length >= 3
      ? [...entity.points, entity.points[0]]
      : entity.points;
    if (ctrl.length < 2) return ctrl;
    const pts: Array<[number, number]> = [];
    const steps = Math.max(16, segments);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      let layer = ctrl.map((p) => [...p] as [number, number]);
      while (layer.length > 1) {
        const next: Array<[number, number]> = [];
        for (let i = 0; i < layer.length - 1; i++) {
          next.push([
            (1 - t) * layer[i][0] + t * layer[i + 1][0],
            (1 - t) * layer[i][1] + t * layer[i + 1][1],
          ]);
        }
        layer = next;
      }
      pts.push(layer[0]);
    }
    return pts;
  }

  if (entity.kind === 'conic') {
    const rho = Math.max(0.05, Math.min(0.95, entity.rho));
    const w = rho / (1 - rho);
    const pts: Array<[number, number]> = [];
    const steps = Math.max(16, Math.round(segments / 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const b0 = omt * omt;
      const b1 = 2 * omt * t * w;
      const b2 = t * t;
      const denom = b0 + b1 + b2;
      pts.push([
        (b0 * entity.x1 + b1 * entity.cx + b2 * entity.x2) / denom,
        (b0 * entity.y1 + b1 * entity.cy + b2 * entity.y2) / denom,
      ]);
    }
    return pts;
  }

  if (entity.kind === 'text') {
    const label = entity.text || 'TEXT';
    const h = Math.max(2, entity.fontSize);
    const w = Math.max(h * 0.6, label.length * h * 0.62);
    const rotRad = ((entity.rotationDeg ?? 0) * Math.PI) / 180;
    const rc = Math.cos(rotRad);
    const rs = Math.sin(rotRad);
    const rotPt = (lx: number, ly: number): [number, number] => [
      entity.x + lx * rc - ly * rs,
      entity.y + lx * rs + ly * rc,
    ];
    return [
      rotPt(0, 0),
      rotPt(w, 0),
      rotPt(w, h),
      rotPt(0, h),
      rotPt(0, 0),
    ];
  }

  if (entity.kind === 'spline') {
    const ctrl = entity.points;
    if (ctrl.length < 2) return ctrl;
    if (ctrl.length === 2) {
      return entity.closed ? [ctrl[0], ctrl[1], ctrl[0]] : [ctrl[0], ctrl[1]];
    }
    const pts: Array<[number, number]> = [];
    const n = ctrl.length;
    const segCount = entity.closed ? n : n - 1;
    const subSteps = Math.max(6, Math.round(segments / Math.max(2, segCount)));

    const getPt = (idx: number): [number, number] => {
      if (entity.closed) return ctrl[((idx % n) + n) % n];
      return ctrl[Math.max(0, Math.min(n - 1, idx))];
    };

    for (let i = 0; i < segCount; i++) {
      const p0 = getPt(i - 1);
      const p1 = getPt(i);
      const p2 = getPt(i + 1);
      const p3 = getPt(i + 2);
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const t2 = t * t;
        const t3 = t2 * t;
        const x =
          0.5 *
          (2 * p1[0] +
            (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const y =
          0.5 *
          (2 * p1[1] +
            (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        pts.push([x, y]);
      }
    }
    pts.push(entity.closed ? pts[0] : ctrl[n - 1]);
    return pts;
  }

  if (entity.kind === 'circle') {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push([
        entity.cx + Math.cos(theta) * entity.radius,
        entity.cy + Math.sin(theta) * entity.radius,
      ]);
    }
    return pts;
  }

  if (entity.kind === 'polygon') {
    const sides = Math.max(3, Math.round(entity.sides));
    const effectiveR = entity.circumscribed
      ? entity.radius / Math.cos(Math.PI / sides)
      : entity.radius;
    const rotRad = ((entity.rotationDeg ?? 0) * Math.PI) / 180;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= sides; i++) {
      const theta = rotRad + (i / sides) * Math.PI * 2;
      pts.push([
        entity.cx + Math.cos(theta) * effectiveR,
        entity.cy + Math.sin(theta) * effectiveR,
      ]);
    }
    return pts;
  }

  if (entity.kind === 'ellipse') {
    const rotRad = ((entity.rotationDeg ?? 0) * Math.PI) / 180;
    const cr = Math.cos(rotRad);
    const sr = Math.sin(rotRad);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const lx = Math.cos(theta) * entity.rx;
      const ly = Math.sin(theta) * entity.ry;
      pts.push([
        entity.cx + lx * cr - ly * sr,
        entity.cy + lx * sr + ly * cr,
      ]);
    }
    return pts;
  }

  if (entity.kind === 'elliptical-arc') {
    const rotRad = ((entity.rotationDeg ?? 0) * Math.PI) / 180;
    const cr = Math.cos(rotRad);
    const sr = Math.sin(rotRad);
    const sRad = (entity.startAngleDeg * Math.PI) / 180;
    let eRad = (entity.endAngleDeg * Math.PI) / 180;
    while (eRad <= sRad) eRad += Math.PI * 2;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const th = sRad + ((eRad - sRad) * i) / segments;
      const lx = Math.cos(th) * entity.rx;
      const ly = Math.sin(th) * entity.ry;
      pts.push([
        entity.cx + lx * cr - ly * sr,
        entity.cy + lx * sr + ly * cr,
      ]);
    }
    return pts;
  }

  if (entity.kind === 'slot') {
    const r = Math.max(0.1, entity.width / 2);
    const dx = entity.x2 - entity.x1;
    const dy = entity.y2 - entity.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        pts.push([entity.x1 + Math.cos(theta) * r, entity.y1 + Math.sin(theta) * r]);
      }
      return pts;
    }
    const baseAngle = Math.atan2(dy, dx);
    const halfSegs = Math.max(12, Math.round(segments / 2));
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= halfSegs; i++) {
      const a = baseAngle - Math.PI / 2 + (i / halfSegs) * Math.PI;
      pts.push([entity.x2 + Math.cos(a) * r, entity.y2 + Math.sin(a) * r]);
    }
    for (let i = 0; i <= halfSegs; i++) {
      const a = baseAngle + Math.PI / 2 + (i / halfSegs) * Math.PI;
      pts.push([entity.x1 + Math.cos(a) * r, entity.y1 + Math.sin(a) * r]);
    }
    pts.push(pts[0]);
    return pts;
  }

  const arc = computeArcFromThreePoints(
    entity.x1,
    entity.y1,
    entity.mx,
    entity.my,
    entity.x2,
    entity.y2,
  );
  if (!arc) {
    return [
      [entity.x1, entity.y1],
      [entity.mx, entity.my],
      [entity.x2, entity.y2],
    ];
  }

  let sweep = arc.endAngle - arc.startAngle;
  if (arc.ccw && sweep < 0) sweep += Math.PI * 2;
  if (!arc.ccw && sweep > 0) sweep -= Math.PI * 2;

  const arcSegs = Math.max(12, Math.round((Math.abs(sweep) / (Math.PI * 2)) * segments));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= arcSegs; i++) {
    const angle = arc.startAngle + (i / arcSegs) * sweep;
    pts.push([
      arc.cx + Math.cos(angle) * arc.radius,
      arc.cy + Math.sin(angle) * arc.radius,
    ]);
  }
  return pts;
}

export function applyDimensionValueToEntity(
  entity: SketchEntity,
  kind: SketchDimensionKind,
  targetVal: number,
): SketchEntity {
  const safeVal = Math.max(0.1, Number.isFinite(targetVal) ? targetVal : 1);

  if (entity.kind === 'rectangle') {
    if (kind === 'rect-width') {
      return { ...entity, width: safeVal };
    }
    if (kind === 'rect-height') {
      return { ...entity, height: safeVal };
    }
  }

  if (entity.kind === 'circle') {
    if (kind === 'circle-radius') {
      return { ...entity, radius: safeVal };
    }
    if (kind === 'circle-diameter') {
      return { ...entity, radius: Math.max(0.1, safeVal / 2) };
    }
  }

  if (entity.kind === 'line' && kind === 'line-length') {
    const dx = entity.x2 - entity.x1;
    const dy = entity.y2 - entity.y1;
    const len = Math.hypot(dx, dy);
    if (len > 1e-8) {
      const scale = safeVal / len;
      return {
        ...entity,
        x2: entity.x1 + dx * scale,
        y2: entity.y1 + dy * scale,
      };
    }
    return { ...entity, x2: entity.x1 + safeVal, y2: entity.y1 };
  }

  if (entity.kind === 'arc' && kind === 'arc-radius') {
    const cx = (entity.x1 + entity.x2) / 2;
    const cy = (entity.y1 + entity.y2) / 2;
    const dx = entity.x2 - entity.x1;
    const dy = entity.y2 - entity.y1;
    const chord = Math.hypot(dx, dy);
    if (chord < 1e-6) return entity;

    const r = Math.max(chord / 2 + 0.05, safeVal);
    const nx = -dy / chord;
    const ny = dx / chord;
    const sideDot = (entity.mx - cx) * nx + (entity.my - cy) * ny;
    const sign = sideDot >= 0 ? 1 : -1;

    const halfChord = chord / 2;
    const sagitta = r - Math.sqrt(Math.max(0, r * r - halfChord * halfChord));
    return {
      ...entity,
      mx: cx + sign * nx * sagitta,
      my: cy + sign * ny * sagitta,
    };
  }

  if (entity.kind === 'polygon' && kind === 'polygon-radius') {
    return { ...entity, radius: safeVal };
  }

  if (entity.kind === 'ellipse') {
    if (kind === 'ellipse-rx') return { ...entity, rx: safeVal };
    if (kind === 'ellipse-ry') return { ...entity, ry: safeVal };
  }

  if (entity.kind === 'slot') {
    if (kind === 'slot-width') return { ...entity, width: Math.max(0.2, safeVal) };
    if (kind === 'slot-length') {
      const dx = entity.x2 - entity.x1;
      const dy = entity.y2 - entity.y1;
      const len = Math.hypot(dx, dy);
      if (len > 1e-8) {
        const s = safeVal / len;
        return { ...entity, x2: entity.x1 + dx * s, y2: entity.y1 + dy * s };
      }
      return { ...entity, x2: entity.x1 + safeVal, y2: entity.y1 };
    }
  }

  return entity;
}

export function isInterEntityDimensionKind(kind: SketchDimensionKind): boolean {
  return (
    kind === 'point-distance' ||
    kind === 'distance-x' ||
    kind === 'distance-y'
  );
}

function rotatePoint2D(
  x: number,
  y: number,
  cx: number,
  cy: number,
  angleDeg = 0,
): [number, number] {
  if (!angleDeg) return [x, y];
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

export function getEntityAnchorPoint(
  entity: SketchEntity | null | undefined,
  anchor: SketchAnchorKind = 'center',
): [number, number] | null {
  if (anchor === 'origin') return [0, 0];
  if (!entity) return null;

  if (entity.kind === 'rectangle') {
    const hw = entity.width / 2;
    const hh = entity.height / 2;
    const rot = entity.rotationDeg ?? 0;
    if (anchor === 'left') return rotatePoint2D(entity.cx - hw, entity.cy, entity.cx, entity.cy, rot);
    if (anchor === 'right') return rotatePoint2D(entity.cx + hw, entity.cy, entity.cx, entity.cy, rot);
    if (anchor === 'top') return rotatePoint2D(entity.cx, entity.cy + hh, entity.cx, entity.cy, rot);
    if (anchor === 'bottom') return rotatePoint2D(entity.cx, entity.cy - hh, entity.cx, entity.cy, rot);
    return [entity.cx, entity.cy];
  }

  if (entity.kind === 'circle') {
    if (anchor === 'left') return [entity.cx - entity.radius, entity.cy];
    if (anchor === 'right') return [entity.cx + entity.radius, entity.cy];
    if (anchor === 'top') return [entity.cx, entity.cy + entity.radius];
    if (anchor === 'bottom') return [entity.cx, entity.cy - entity.radius];
    return [entity.cx, entity.cy];
  }

  if (entity.kind === 'polygon') {
    if (anchor === 'left') return [entity.cx - entity.radius, entity.cy];
    if (anchor === 'right') return [entity.cx + entity.radius, entity.cy];
    if (anchor === 'top') return [entity.cx, entity.cy + entity.radius];
    if (anchor === 'bottom') return [entity.cx, entity.cy - entity.radius];
    return [entity.cx, entity.cy];
  }

  if (entity.kind === 'ellipse' || entity.kind === 'elliptical-arc') {
    const rot = entity.rotationDeg ?? 0;
    if (anchor === 'left') return rotatePoint2D(entity.cx - entity.rx, entity.cy, entity.cx, entity.cy, rot);
    if (anchor === 'right') return rotatePoint2D(entity.cx + entity.rx, entity.cy, entity.cx, entity.cy, rot);
    if (anchor === 'top') return rotatePoint2D(entity.cx, entity.cy + entity.ry, entity.cx, entity.cy, rot);
    if (anchor === 'bottom') return rotatePoint2D(entity.cx, entity.cy - entity.ry, entity.cx, entity.cy, rot);
    return [entity.cx, entity.cy];
  }

  if (entity.kind === 'line' || entity.kind === 'slot') {
    if (anchor === 'start') return [entity.x1, entity.y1];
    if (anchor === 'end') return [entity.x2, entity.y2];
    return [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2];
  }

  if (entity.kind === 'arc') {
    if (anchor === 'start') return [entity.x1, entity.y1];
    if (anchor === 'end') return [entity.x2, entity.y2];
    if (anchor === 'mid') return [entity.mx, entity.my];
    const arc = computeArcFromThreePoints(
      entity.x1,
      entity.y1,
      entity.mx,
      entity.my,
      entity.x2,
      entity.y2,
    );
    return arc ? [arc.cx, arc.cy] : [entity.mx, entity.my];
  }

  if (entity.kind === 'point' || entity.kind === 'text') {
    return [entity.x, entity.y];
  }

  if (entity.kind === 'conic') {
    if (anchor === 'start') return [entity.x1, entity.y1];
    if (anchor === 'end') return [entity.x2, entity.y2];
    return [entity.cx, entity.cy];
  }

  if (entity.kind === 'spline' || entity.kind === 'bezier') {
    if (entity.points.length === 0) return null;
    if (anchor === 'start') return entity.points[0];
    if (anchor === 'end') return entity.points[entity.points.length - 1];
    const sum = entity.points.reduce(
      (acc, p) => [acc[0] + p[0], acc[1] + p[1]],
      [0, 0],
    );
    return [sum[0] / entity.points.length, sum[1] / entity.points.length];
  }

  return null;
}

export function translateSketchEntityBy(
  entity: SketchEntity,
  dx: number,
  dy: number,
): SketchEntity {
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return entity;
  switch (entity.kind) {
    case 'rectangle':
    case 'circle':
    case 'polygon':
    case 'ellipse':
    case 'elliptical-arc':
      return { ...entity, cx: entity.cx + dx, cy: entity.cy + dy };
    case 'line':
    case 'slot':
      return {
        ...entity,
        x1: entity.x1 + dx,
        y1: entity.y1 + dy,
        x2: entity.x2 + dx,
        y2: entity.y2 + dy,
      };
    case 'arc':
      return {
        ...entity,
        x1: entity.x1 + dx,
        y1: entity.y1 + dy,
        mx: entity.mx + dx,
        my: entity.my + dy,
        x2: entity.x2 + dx,
        y2: entity.y2 + dy,
      };
    case 'conic':
      return {
        ...entity,
        x1: entity.x1 + dx,
        y1: entity.y1 + dy,
        cx: entity.cx + dx,
        cy: entity.cy + dy,
        x2: entity.x2 + dx,
        y2: entity.y2 + dy,
      };
    case 'point':
    case 'text':
      return { ...entity, x: entity.x + dx, y: entity.y + dy };
    case 'spline':
    case 'bezier':
      return {
        ...entity,
        points: entity.points.map(([px, py]) => [px + dx, py + dy]),
      };
  }
}

export function applyInterEntityDimension(
  entityA: SketchEntity | null | undefined,
  entityB: SketchEntity,
  dim: Pick<SketchDimension, 'kind' | 'entityId' | 'anchorA' | 'anchorB'>,
  targetVal: number,
): SketchEntity {
  if (!Number.isFinite(targetVal)) return entityB;
  const ptA: [number, number] | null =
    dim.entityId === '__origin__'
      ? [0, 0]
      : getEntityAnchorPoint(entityA, dim.anchorA ?? 'center');
  const ptB = getEntityAnchorPoint(entityB, dim.anchorB ?? 'center');
  if (!ptA || !ptB) return entityB;

  if (dim.kind === 'distance-x') {
    const sign = targetVal < 0 ? -1 : ptB[0] >= ptA[0] ? 1 : -1;
    const desiredX = ptA[0] + sign * Math.abs(targetVal);
    return translateSketchEntityBy(entityB, desiredX - ptB[0], 0);
  }

  if (dim.kind === 'distance-y') {
    const sign = targetVal < 0 ? -1 : ptB[1] >= ptA[1] ? 1 : -1;
    const desiredY = ptA[1] + sign * Math.abs(targetVal);
    return translateSketchEntityBy(entityB, 0, desiredY - ptB[1]);
  }

  if (dim.kind === 'point-distance') {
    const d = Math.max(0, Math.abs(targetVal));
    const vx = ptB[0] - ptA[0];
    const vy = ptB[1] - ptA[1];
    const cur = Math.hypot(vx, vy);
    const ux = cur > 1e-6 ? vx / cur : 1;
    const uy = cur > 1e-6 ? vy / cur : 0;
    const desiredX = ptA[0] + ux * d;
    const desiredY = ptA[1] + uy * d;
    return translateSketchEntityBy(entityB, desiredX - ptB[0], desiredY - ptB[1]);
  }

  return entityB;
}

export function resolveSketchEntitiesWithDimensions(
  sketch: SketchFeature,
  globalScope: Record<string, number> = {},
): SketchEntity[] {
  const localScope: Record<string, number> = { ...globalScope };
  for (const sv of sketch.variables) {
    if (sv.name.trim()) {
      localScope[sv.name.trim()] = sv.value;
    }
  }

  const combinedVars: SketchVariable[] = [
    ...Object.entries(globalScope).map(([name, value]) => ({
      id: name,
      name,
      value,
    })),
    ...sketch.variables,
  ];

  const resolvedMap = new Map<string, SketchEntity>();
  const orderedIds: string[] = [];

  for (const raw of sketch.entities) {
    const withVars = resolveSketchEntityDimensions(raw, combinedVars);
    resolvedMap.set(withVars.id, withVars);
    orderedIds.push(withVars.id);
  }

  for (const dim of sketch.dimensions ?? []) {
    const cleanExpr = dim.expression.trim().replace(/^=/, '');
    const evalRes = evaluateExpression(cleanExpr, localScope);
    const val = 'value' in evalRes ? evalRes.value : dim.value;
    if (!Number.isFinite(val)) continue;

    if (isInterEntityDimensionKind(dim.kind) && dim.entityBId) {
      const entityB = resolvedMap.get(dim.entityBId);
      if (!entityB) continue;
      const entityA =
        dim.entityId === '__origin__'
          ? null
          : resolvedMap.get(dim.entityId) ?? null;
      if (dim.entityId !== '__origin__' && !entityA) continue;
      resolvedMap.set(
        dim.entityBId,
        applyInterEntityDimension(entityA, entityB, dim, val),
      );
      continue;
    }

    const targetEnt = resolvedMap.get(dim.entityId);
    if (!targetEnt) continue;
    if (val > 0) {
      resolvedMap.set(
        dim.entityId,
        applyDimensionValueToEntity(targetEnt, dim.kind, val),
      );
    }
  }

  return orderedIds.map((id) => resolvedMap.get(id)!);
}

export function createOffsetSketchEntity(
  entity: SketchEntity,
  offsetMm: number,
  newId: string,
): SketchEntity | null {
  if (entity.kind === 'rectangle') {
    return {
      ...entity,
      id: newId,
      widthVar: undefined,
      heightVar: undefined,
      width: Math.max(0.2, entity.width + 2 * offsetMm),
      height: Math.max(0.2, entity.height + 2 * offsetMm),
    };
  }
  if (entity.kind === 'circle') {
    return {
      ...entity,
      id: newId,
      radiusVar: undefined,
      radius: Math.max(0.2, entity.radius + offsetMm),
    };
  }
  if (entity.kind === 'polygon') {
    return {
      ...entity,
      id: newId,
      radiusVar: undefined,
      radius: Math.max(0.2, entity.radius + offsetMm),
    };
  }
  if (entity.kind === 'ellipse') {
    return {
      ...entity,
      id: newId,
      rxVar: undefined,
      ryVar: undefined,
      rx: Math.max(0.2, entity.rx + offsetMm),
      ry: Math.max(0.2, entity.ry + offsetMm),
    };
  }
  if (entity.kind === 'slot') {
    return {
      ...entity,
      id: newId,
      widthVar: undefined,
      width: Math.max(0.4, entity.width + 2 * offsetMm),
    };
  }
  if (entity.kind === 'line') {
    const dx = entity.x2 - entity.x1;
    const dy = entity.y2 - entity.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * offsetMm;
    const ny = (dx / len) * offsetMm;
    return {
      ...entity,
      id: newId,
      lengthVar: undefined,
      x1: Number((entity.x1 + nx).toFixed(3)),
      y1: Number((entity.y1 + ny).toFixed(3)),
      x2: Number((entity.x2 + nx).toFixed(3)),
      y2: Number((entity.y2 + ny).toFixed(3)),
    };
  }
  return null;
}

export function createMirrorSketchEntity(
  entity: SketchEntity,
  axis: 'U' | 'V',
  newId: string,
): SketchEntity {
  const mirrorPt = (x: number, y: number): [number, number] =>
    axis === 'U' ? [x, -y] : [-x, y];

  if (entity.kind === 'line') {
    const [x1, y1] = mirrorPt(entity.x1, entity.y1);
    const [x2, y2] = mirrorPt(entity.x2, entity.y2);
    return { ...entity, id: newId, lengthVar: undefined, x1, y1, x2, y2 };
  }
  if (entity.kind === 'arc') {
    const [x1, y1] = mirrorPt(entity.x1, entity.y1);
    const [x2, y2] = mirrorPt(entity.x2, entity.y2);
    const [mx, my] = mirrorPt(entity.mx, entity.my);
    return { ...entity, id: newId, x1, y1, x2, y2, mx, my };
  }
  if (entity.kind === 'slot') {
    const [x1, y1] = mirrorPt(entity.x1, entity.y1);
    const [x2, y2] = mirrorPt(entity.x2, entity.y2);
    return { ...entity, id: newId, widthVar: undefined, x1, y1, x2, y2 };
  }
  if (entity.kind === 'spline' || entity.kind === 'bezier') {
    return {
      ...entity,
      id: newId,
      points: entity.points.map(([x, y]) => mirrorPt(x, y)),
    };
  }
  if (entity.kind === 'conic') {
    const [x1, y1] = mirrorPt(entity.x1, entity.y1);
    const [x2, y2] = mirrorPt(entity.x2, entity.y2);
    const [cx, cy] = mirrorPt(entity.cx, entity.cy);
    return { ...entity, id: newId, x1, y1, x2, y2, cx, cy };
  }
  if (entity.kind === 'point') {
    const [x, y] = mirrorPt(entity.x, entity.y);
    return { ...entity, id: newId, x, y };
  }
  if (entity.kind === 'text') {
    const [x, y] = mirrorPt(entity.x, entity.y);
    return { ...entity, id: newId, x, y };
  }
  const [cx, cy] = mirrorPt(entity.cx, entity.cy);
  if (
    entity.kind === 'polygon' ||
    entity.kind === 'ellipse' ||
    entity.kind === 'elliptical-arc'
  ) {
    return {
      ...entity,
      id: newId,
      cx,
      cy,
      rotationDeg:
        axis === 'U'
          ? -(entity.rotationDeg ?? 0)
          : 180 - (entity.rotationDeg ?? 0),
    };
  }
  return { ...entity, id: newId, cx, cy };
}

function translateOrRotateSketchEntity(
  entity: SketchEntity,
  dx: number,
  dy: number,
  angleDeg: number,
  newId: string,
): SketchEntity {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const xformPt = (x: number, y: number): [number, number] => [
    Number((x * c - y * s + dx).toFixed(3)),
    Number((x * s + y * c + dy).toFixed(3)),
  ];

  if (entity.kind === 'line') {
    const [x1, y1] = xformPt(entity.x1, entity.y1);
    const [x2, y2] = xformPt(entity.x2, entity.y2);
    return { ...entity, id: newId, lengthVar: undefined, x1, y1, x2, y2 };
  }
  if (entity.kind === 'arc') {
    const [x1, y1] = xformPt(entity.x1, entity.y1);
    const [x2, y2] = xformPt(entity.x2, entity.y2);
    const [mx, my] = xformPt(entity.mx, entity.my);
    return { ...entity, id: newId, x1, y1, x2, y2, mx, my };
  }
  if (entity.kind === 'slot') {
    const [x1, y1] = xformPt(entity.x1, entity.y1);
    const [x2, y2] = xformPt(entity.x2, entity.y2);
    return { ...entity, id: newId, widthVar: undefined, x1, y1, x2, y2 };
  }
  if (entity.kind === 'spline' || entity.kind === 'bezier') {
    return {
      ...entity,
      id: newId,
      points: entity.points.map(([x, y]) => xformPt(x, y)),
    };
  }
  if (entity.kind === 'conic') {
    const [x1, y1] = xformPt(entity.x1, entity.y1);
    const [x2, y2] = xformPt(entity.x2, entity.y2);
    const [cx, cy] = xformPt(entity.cx, entity.cy);
    return { ...entity, id: newId, x1, y1, x2, y2, cx, cy };
  }
  if (entity.kind === 'point') {
    const [x, y] = xformPt(entity.x, entity.y);
    return { ...entity, id: newId, x, y };
  }
  if (entity.kind === 'text') {
    const [x, y] = xformPt(entity.x, entity.y);
    return {
      ...entity,
      id: newId,
      x,
      y,
      rotationDeg: (entity.rotationDeg ?? 0) + angleDeg,
    };
  }
  const [cx, cy] = xformPt(entity.cx, entity.cy);
  if (
    entity.kind === 'polygon' ||
    entity.kind === 'ellipse' ||
    entity.kind === 'elliptical-arc'
  ) {
    return {
      ...entity,
      id: newId,
      cx,
      cy,
      rotationDeg: (entity.rotationDeg ?? 0) + angleDeg,
    };
  }
  return { ...entity, id: newId, cx, cy };
}

export function createPatternSketchEntities(
  entity: SketchEntity,
  kind: 'linear' | 'circular',
  count: number,
  stepVal: number,
  makeId: (idx: number) => string,
): SketchEntity[] {
  const safeCount = Math.max(2, Math.min(20, Math.round(count)));
  const created: SketchEntity[] = [];
  for (let k = 1; k < safeCount; k++) {
    if (kind === 'linear') {
      created.push(
        translateOrRotateSketchEntity(entity, stepVal * k, 0, 0, makeId(k)),
      );
    } else {
      const stepDeg = stepVal / safeCount;
      created.push(
        translateOrRotateSketchEntity(entity, 0, 0, stepDeg * k, makeId(k)),
      );
    }
  }
  return created;
}

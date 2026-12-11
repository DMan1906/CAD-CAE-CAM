import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import {
  computeArcFromThreePoints,
  computeCenterPointArc,
  computeCircleFromThreePoints,
  computeCornerRectangle,
  computeMidpointLineEndpoints,
  computeTangentArcFromPoint,
  getEntityAnchorPoint,
  getOriginPlaneFrame,
  isInterEntityDimensionKind,
  resolveSketchEntitiesWithDimensions,
  sampleEntityPoints2D,
  worldToPlane2D,
} from '../../sketch/planeMath';
import { useCadStore } from '../../store/useCadStore';
import { evaluateExpression } from '../../utils/expressionEval';
import type {
  SketchAnchorKind,
  SketchArcEntity,
  SketchBezierEntity,
  SketchCircleEntity,
  SketchConicEntity,
  SketchDimension,
  SketchDimensionKind,
  SketchEllipseEntity,
  SketchEllipticalArcEntity,
  SketchEntity,
  SketchFeature,
  SketchImageOverlay,
  SketchLineEntity,
  SketchPlaneFrame,
  SketchPolygonEntity,
  SketchRectEntity,
  SketchSlotEntity,
  SketchSplineEntity,
} from '../../types/cad';

export interface SketchHudState {
  u: number;
  v: number;
  snapKind: 'origin' | 'vertex' | 'grid' | 'free';
  dimensionText: string | null;
}

interface SketchCanvas3DProps {
  onHudUpdate: (hud: SketchHudState | null) => void;
}

export interface DimensionAnchorHit {
  entityId: string;
  anchor: SketchAnchorKind;
  point: [number, number];
  label: string;
  edgeOrientation?: 'horizontal' | 'vertical';
}

interface DimensionHitCandidate {
  entity: SketchEntity;
  kind: SketchDimensionKind;
  currentValue: number;
  labelPos: [number, number];
  anchor?: SketchAnchorKind;
  anchorPoint?: [number, number];
  edgeOrientation?: 'horizontal' | 'vertical';
}

interface EditingDimDraft {
  id: string;
  entityId: string;
  entityBId?: string;
  anchorA?: SketchAnchorKind;
  anchorB?: SketchAnchorKind;
  kind: SketchDimensionKind;
  expression: string;
  labelPos: [number, number];
  isNew: boolean;
}

type DragTarget =
  | {
      kind: 'rect-center';
      entityId: string;
      offsetU: number;
      offsetV: number;
    }
  | {
      kind: 'circle-center';
      entityId: string;
      offsetU: number;
      offsetV: number;
    }
  | { kind: 'line-p1'; entityId: string }
  | { kind: 'line-p2'; entityId: string }
  | { kind: 'arc-mid'; entityId: string }
  | { kind: 'slot-p1'; entityId: string }
  | { kind: 'slot-p2'; entityId: string };

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeBasisQuaternion(frame: SketchPlaneFrame): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...frame.xDir),
    new THREE.Vector3(...frame.yDir),
    new THREE.Vector3(...frame.normal),
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

function collectSnapVertices(
  entities: SketchEntity[],
  chainPoints: Array<[number, number]>,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [[0, 0], ...chainPoints];
  for (const ent of entities) {
    if (ent.kind === 'line') {
      pts.push([ent.x1, ent.y1], [ent.x2, ent.y2]);
    } else if (ent.kind === 'rectangle') {
      const hw = ent.width / 2;
      const hh = ent.height / 2;
      pts.push(
        [ent.cx, ent.cy],
        [ent.cx - hw, ent.cy - hh],
        [ent.cx + hw, ent.cy - hh],
        [ent.cx + hw, ent.cy + hh],
        [ent.cx - hw, ent.cy + hh],
      );
    } else if (ent.kind === 'circle' || ent.kind === 'polygon' || ent.kind === 'ellipse') {
      pts.push([ent.cx, ent.cy]);
    } else if (ent.kind === 'slot') {
      pts.push([ent.x1, ent.y1], [ent.x2, ent.y2]);
    } else if (ent.kind === 'spline') {
      pts.push(...ent.points);
    } else if (ent.kind === 'arc') {
      pts.push([ent.x1, ent.y1], [ent.x2, ent.y2], [ent.mx, ent.my]);
    }
  }
  return pts;
}

function snapCoordinate(
  rawU: number,
  rawV: number,
  vertices: Array<[number, number]>,
  gridSnap: boolean,
  snapSize: number,
): { u: number; v: number; snapKind: SketchHudState['snapKind'] } {
  const vertexThreshold = 2.0;
  let bestDist = vertexThreshold;
  let bestPt: [number, number] | null = null;
  let isOrigin = false;

  for (let i = 0; i < vertices.length; i++) {
    const [vx, vy] = vertices[i];
    const d = Math.hypot(rawU - vx, rawV - vy);
    if (d < bestDist) {
      bestDist = d;
      bestPt = [vx, vy];
      isOrigin = i === 0;
    }
  }

  if (bestPt) {
    return {
      u: bestPt[0],
      v: bestPt[1],
      snapKind: isOrigin ? 'origin' : 'vertex',
    };
  }

  if (gridSnap && snapSize > 0) {
    return {
      u: Math.round(rawU / snapSize) * snapSize,
      v: Math.round(rawV / snapSize) * snapSize,
      snapKind: 'grid',
    };
  }

  return { u: rawU, v: rawV, snapKind: 'free' };
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function findNearestEntityId(
  entities: SketchEntity[],
  u: number,
  v: number,
): string | null {
  let bestId: string | null = null;
  let bestDist = 3.5;

  for (const ent of entities) {
    if (
      ent.kind === 'rectangle' ||
      ent.kind === 'circle' ||
      ent.kind === 'polygon' ||
      ent.kind === 'ellipse'
    ) {
      if (Math.hypot(u - ent.cx, v - ent.cy) < 3.0) {
        return ent.id;
      }
    }
    const pts = sampleEntityPoints2D(ent, 32);
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distPointToSegment(
        u,
        v,
        pts[i][0],
        pts[i][1],
        pts[i + 1][0],
        pts[i + 1][1],
      );
      if (d < bestDist) {
        bestDist = d;
        bestId = ent.id;
      }
    }
  }
  return bestId;
}

function rotate2DAround(
  u: number,
  v: number,
  cx: number,
  cy: number,
  angleDeg: number,
): [number, number] {
  if (!angleDeg) return [u, v];
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const du = u - cx;
  const dv = v - cy;
  return [cx + du * cos - dv * sin, cy + du * sin + dv * cos];
}

export function findDimensionAnchor(
  entities: SketchEntity[],
  u: number,
  v: number,
  hitTolerance = 8.0,
): DimensionAnchorHit | null {
  let best: DimensionAnchorHit | null = null;
  let bestDist = hitTolerance;

  const originDist = Math.hypot(u, v);
  if (originDist < hitTolerance * 0.7) {
    bestDist = originDist;
    best = {
      entityId: '__origin__',
      anchor: 'origin',
      point: [0, 0],
      label: 'Origin (0,0)',
    };
  }

  const considerPt = (
    entityId: string,
    anchor: SketchAnchorKind,
    pt: [number, number],
    label: string,
    bias = 1,
    edgeOrientation?: 'horizontal' | 'vertical',
  ) => {
    const d = Math.hypot(u - pt[0], v - pt[1]) * bias;
    if (d < bestDist) {
      bestDist = d;
      best = { entityId, anchor, point: pt, label, edgeOrientation };
    }
  };

  for (const ent of entities) {
    if (ent.kind === 'point' || ent.kind === 'text') {
      considerPt(ent.id, 'center', [ent.x, ent.y], ent.kind, 0.85);
    } else if (ent.kind === 'circle') {
      considerPt(ent.id, 'center', [ent.cx, ent.cy], 'Circle center', 0.85);
      const ringD = Math.abs(Math.hypot(u - ent.cx, v - ent.cy) - ent.radius);
      if (ringD < bestDist) {
        bestDist = ringD;
        best = {
          entityId: ent.id,
          anchor: 'center',
          point: [ent.cx, ent.cy],
          label: 'Circle center',
        };
      }
    } else if (ent.kind === 'rectangle') {
      const rot = ent.rotationDeg ?? 0;
      const [lu, lv] = rotate2DAround(u, v, ent.cx, ent.cy, -rot);
      const hw = ent.width / 2;
      const hh = ent.height / 2;
      considerPt(ent.id, 'center', [ent.cx, ent.cy], 'Rect center', 0.85);
      const edges: Array<{
        anchor: SketchAnchorKind;
        d: number;
        pt: [number, number];
        orient: 'horizontal' | 'vertical';
        label: string;
      }> = [
        {
          anchor: 'top',
          d: distPointToSegment(lu, lv, ent.cx - hw, ent.cy + hh, ent.cx + hw, ent.cy + hh),
          pt: rotate2DAround(ent.cx, ent.cy + hh, ent.cx, ent.cy, rot),
          orient: 'horizontal',
          label: 'Rect top edge',
        },
        {
          anchor: 'bottom',
          d: distPointToSegment(lu, lv, ent.cx - hw, ent.cy - hh, ent.cx + hw, ent.cy - hh),
          pt: rotate2DAround(ent.cx, ent.cy - hh, ent.cx, ent.cy, rot),
          orient: 'horizontal',
          label: 'Rect bottom edge',
        },
        {
          anchor: 'left',
          d: distPointToSegment(lu, lv, ent.cx - hw, ent.cy - hh, ent.cx - hw, ent.cy + hh),
          pt: rotate2DAround(ent.cx - hw, ent.cy, ent.cx, ent.cy, rot),
          orient: 'vertical',
          label: 'Rect left edge',
        },
        {
          anchor: 'right',
          d: distPointToSegment(lu, lv, ent.cx + hw, ent.cy - hh, ent.cx + hw, ent.cy + hh),
          pt: rotate2DAround(ent.cx + hw, ent.cy, ent.cx, ent.cy, rot),
          orient: 'vertical',
          label: 'Rect right edge',
        },
      ];
      for (const edge of edges) {
        if (edge.d < bestDist) {
          bestDist = edge.d;
          best = {
            entityId: ent.id,
            anchor: edge.anchor,
            point: edge.pt,
            label: edge.label,
            edgeOrientation: edge.orient,
          };
        }
      }
    } else if (ent.kind === 'line') {
      considerPt(ent.id, 'start', [ent.x1, ent.y1], 'Line start', 0.85);
      considerPt(ent.id, 'end', [ent.x2, ent.y2], 'Line end', 0.85);
      const orient: 'horizontal' | 'vertical' | undefined =
        Math.abs(ent.y2 - ent.y1) < 1e-3
          ? 'horizontal'
          : Math.abs(ent.x2 - ent.x1) < 1e-3
            ? 'vertical'
            : undefined;
      const dSeg = distPointToSegment(u, v, ent.x1, ent.y1, ent.x2, ent.y2);
      if (dSeg < bestDist) {
        bestDist = dSeg;
        best = {
          entityId: ent.id,
          anchor: 'mid',
          point: [(ent.x1 + ent.x2) / 2, (ent.y1 + ent.y2) / 2],
          label: 'Line midpoint',
          edgeOrientation: orient,
        };
      }
    } else if (ent.kind === 'slot') {
      considerPt(ent.id, 'start', [ent.x1, ent.y1], 'Slot start', 0.9);
      considerPt(ent.id, 'end', [ent.x2, ent.y2], 'Slot end', 0.9);
      considerPt(
        ent.id,
        'center',
        [(ent.x1 + ent.x2) / 2, (ent.y1 + ent.y2) / 2],
        'Slot center',
        0.95,
      );
    } else if (ent.kind === 'polygon' || ent.kind === 'ellipse' || ent.kind === 'elliptical-arc') {
      considerPt(ent.id, 'center', [ent.cx, ent.cy], `${ent.kind} center`, 0.9);
    } else if (ent.kind === 'arc') {
      considerPt(ent.id, 'start', [ent.x1, ent.y1], 'Arc start', 0.9);
      considerPt(ent.id, 'end', [ent.x2, ent.y2], 'Arc end', 0.9);
      const arc = computeArcFromThreePoints(ent.x1, ent.y1, ent.mx, ent.my, ent.x2, ent.y2);
      if (arc) {
        considerPt(ent.id, 'center', [arc.cx, arc.cy], 'Arc center', 0.9);
      }
    }
  }

  return best;
}

export function findDimensionCandidate(
  entities: SketchEntity[],
  existingDims: SketchDimension[],
  u: number,
  v: number,
  hitTolerance = 8.0,
): DimensionHitCandidate | null {
  let best: DimensionHitCandidate | null = null;
  let bestDist = hitTolerance;

  for (const ent of entities) {
    if (ent.kind === 'rectangle') {
      const rot = ent.rotationDeg ?? 0;
      const [lu, lv] = rotate2DAround(u, v, ent.cx, ent.cy, -rot);
      const hw = ent.width / 2;
      const hh = ent.height / 2;
      const dTop = distPointToSegment(
        lu,
        lv,
        ent.cx - hw,
        ent.cy + hh,
        ent.cx + hw,
        ent.cy + hh,
      );
      const dBottom = distPointToSegment(
        lu,
        lv,
        ent.cx - hw,
        ent.cy - hh,
        ent.cx + hw,
        ent.cy - hh,
      );
      const dRight = distPointToSegment(
        lu,
        lv,
        ent.cx + hw,
        ent.cy - hh,
        ent.cx + hw,
        ent.cy + hh,
      );
      const dLeft = distPointToSegment(
        lu,
        lv,
        ent.cx - hw,
        ent.cy - hh,
        ent.cx - hw,
        ent.cy + hh,
      );

      const minH = Math.min(dTop, dBottom);
      const minV = Math.min(dLeft, dRight);
      const d = Math.min(minH, minV);
      if (d < bestDist) {
        bestDist = d;
        if (minH <= minV) {
          const sign = dTop <= dBottom ? 1 : -1;
          const edgeAnchor: SketchAnchorKind = dTop <= dBottom ? 'top' : 'bottom';
          best = {
            entity: ent,
            kind: 'rect-width',
            currentValue: ent.width,
            labelPos: rotate2DAround(
              ent.cx,
              ent.cy + sign * (hh + 7),
              ent.cx,
              ent.cy,
              rot,
            ),
            anchor: edgeAnchor,
            anchorPoint: rotate2DAround(ent.cx, ent.cy + sign * hh, ent.cx, ent.cy, rot),
            edgeOrientation: 'horizontal',
          };
        } else {
          const sign = dRight <= dLeft ? 1 : -1;
          const edgeAnchor: SketchAnchorKind = dRight <= dLeft ? 'right' : 'left';
          best = {
            entity: ent,
            kind: 'rect-height',
            currentValue: ent.height,
            labelPos: rotate2DAround(
              ent.cx + sign * (hw + 9),
              ent.cy,
              ent.cx,
              ent.cy,
              rot,
            ),
            anchor: edgeAnchor,
            anchorPoint: rotate2DAround(ent.cx + sign * hw, ent.cy, ent.cx, ent.cy, rot),
            edgeOrientation: 'vertical',
          };
        }
      }
    } else if (ent.kind === 'circle') {
      const distCenter = Math.hypot(u - ent.cx, v - ent.cy);
      const distToRing = Math.abs(distCenter - ent.radius);
      // Allow clicking ring OR clicking inside the circle as a soft fallback
      const effectiveDist =
        distToRing < bestDist
          ? distToRing
          : distCenter <= ent.radius
            ? Math.min(bestDist - 0.1, hitTolerance * 0.7)
            : distToRing;
      if (effectiveDist < bestDist) {
        bestDist = effectiveDist;
        const hasRadiusDim = existingDims.some(
          (d) => d.entityId === ent.id && d.kind === 'circle-radius',
        );
        const kind: SketchDimensionKind = hasRadiusDim
          ? 'circle-radius'
          : 'circle-diameter';
        best = {
          entity: ent,
          kind,
          currentValue: kind === 'circle-radius' ? ent.radius : ent.radius * 2,
          labelPos: [ent.cx + ent.radius * 0.7 + 7, ent.cy + ent.radius * 0.7 + 5],
          anchor: 'center',
          anchorPoint: [ent.cx, ent.cy],
        };
      }
    } else if (ent.kind === 'line') {
      const d = distPointToSegment(u, v, ent.x1, ent.y1, ent.x2, ent.y2);
      if (d < bestDist) {
        bestDist = d;
        const len = Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1);
        const mx = (ent.x1 + ent.x2) / 2;
        const my = (ent.y1 + ent.y2) / 2;
        const nx = len > 1e-6 ? -(ent.y2 - ent.y1) / len : 0;
        const ny = len > 1e-6 ? (ent.x2 - ent.x1) / len : 1;
        const edgeOrientation: 'horizontal' | 'vertical' | undefined =
          Math.abs(ent.y2 - ent.y1) < 1e-3
            ? 'horizontal'
            : Math.abs(ent.x2 - ent.x1) < 1e-3
              ? 'vertical'
              : undefined;
        best = {
          entity: ent,
          kind: 'line-length',
          currentValue: len,
          labelPos: [mx + nx * 7, my + ny * 7],
          anchor: 'mid',
          anchorPoint: [mx, my],
          edgeOrientation,
        };
      }
    } else if (ent.kind === 'arc') {
      const pts = sampleEntityPoints2D(ent, 24);
      let dMin = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        dMin = Math.min(
          dMin,
          distPointToSegment(u, v, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]),
        );
      }
      if (dMin < bestDist) {
        bestDist = dMin;
        const arc = computeArcFromThreePoints(
          ent.x1,
          ent.y1,
          ent.mx,
          ent.my,
          ent.x2,
          ent.y2,
        );
        best = {
          entity: ent,
          kind: 'arc-radius',
          currentValue: arc?.radius ?? 10,
          labelPos: [ent.mx + 6, ent.my + 6],
        };
      }
    } else if (ent.kind === 'polygon') {
      const pts = sampleEntityPoints2D(ent, 16);
      let dMin = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        dMin = Math.min(
          dMin,
          distPointToSegment(u, v, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]),
        );
      }
      if (dMin < bestDist) {
        bestDist = dMin;
        best = {
          entity: ent,
          kind: 'polygon-radius',
          currentValue: ent.radius,
          labelPos: [ent.cx + ent.radius + 7, ent.cy + 5],
        };
      }
    } else if (ent.kind === 'ellipse') {
      const pts = sampleEntityPoints2D(ent, 32);
      let dMin = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        dMin = Math.min(
          dMin,
          distPointToSegment(u, v, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]),
        );
      }
      if (dMin < bestDist) {
        bestDist = dMin;
        const dx = Math.abs(u - ent.cx) / Math.max(0.1, ent.rx);
        const dy = Math.abs(v - ent.cy) / Math.max(0.1, ent.ry);
        const isX = dx >= dy;
        best = {
          entity: ent,
          kind: isX ? 'ellipse-rx' : 'ellipse-ry',
          currentValue: isX ? ent.rx : ent.ry,
          labelPos: isX
            ? [ent.cx + ent.rx + 8, ent.cy]
            : [ent.cx, ent.cy + ent.ry + 8],
        };
      }
    } else if (ent.kind === 'slot') {
      const pts = sampleEntityPoints2D(ent, 32);
      let dMin = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        dMin = Math.min(
          dMin,
          distPointToSegment(u, v, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]),
        );
      }
      if (dMin < bestDist) {
        bestDist = dMin;
        const len = Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1);
        const hasLenDim = existingDims.some(
          (d) => d.entityId === ent.id && d.kind === 'slot-length',
        );
        const kind: SketchDimensionKind = hasLenDim ? 'slot-width' : 'slot-length';
        best = {
          entity: ent,
          kind,
          currentValue: kind === 'slot-width' ? ent.width : len,
          labelPos: [(ent.x1 + ent.x2) / 2, (ent.y1 + ent.y2) / 2 + ent.width / 2 + 8],
        };
      }
    }
  }

  return best;
}

export function getDimensionVisualGeometry(
  dim: SketchDimension,
  entities: SketchEntity[],
): {
  labelPos: [number, number];
  leaderPoints: Array<[number, number]>;
  prefix: string;
} | null {
  const off = dim.offsetMm || 8;

  if (isInterEntityDimensionKind(dim.kind) && dim.entityBId) {
    const entityA =
      dim.entityId === '__origin__'
        ? null
        : entities.find((e) => e.id === dim.entityId) ?? null;
    const entityB = entities.find((e) => e.id === dim.entityBId) ?? null;
    if (!entityB || (dim.entityId !== '__origin__' && !entityA)) return null;
    const ptA =
      dim.entityId === '__origin__'
        ? ([0, 0] as [number, number])
        : getEntityAnchorPoint(entityA, dim.anchorA ?? 'center') ?? dim.pointA;
    const ptB =
      getEntityAnchorPoint(entityB, dim.anchorB ?? 'center') ?? dim.pointB;
    if (!ptA || !ptB) return null;

    if (dim.kind === 'distance-x') {
      const yLevel = Math.max(ptA[1], ptB[1]) + off;
      return {
        labelPos: [(ptA[0] + ptB[0]) / 2, yLevel],
        leaderPoints: [ptA, [ptA[0], yLevel], [ptB[0], yLevel], ptB],
        prefix: 'ΔX ',
      };
    }
    if (dim.kind === 'distance-y') {
      const xLevel = Math.max(ptA[0], ptB[0]) + off;
      return {
        labelPos: [xLevel, (ptA[1] + ptB[1]) / 2],
        leaderPoints: [ptA, [xLevel, ptA[1]], [xLevel, ptB[1]], ptB],
        prefix: 'ΔY ',
      };
    }
    const dx = ptB[0] - ptA[0];
    const dy = ptB[1] - ptA[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (off * 0.6);
    const ny = (dx / len) * (off * 0.6);
    return {
      labelPos: [(ptA[0] + ptB[0]) / 2 + nx, (ptA[1] + ptB[1]) / 2 + ny],
      leaderPoints: [
        ptA,
        [ptA[0] + nx, ptA[1] + ny],
        [ptB[0] + nx, ptB[1] + ny],
        ptB,
      ],
      prefix: 'Dist ',
    };
  }

  const ent = entities.find((e) => e.id === dim.entityId);
  if (!ent) return null;

  if (ent.kind === 'rectangle') {
    const hw = ent.width / 2;
    const hh = ent.height / 2;
    const rot = ent.rotationDeg ?? 0;
    const rotPt = (x: number, y: number): [number, number] =>
      rotate2DAround(x, y, ent.cx, ent.cy, rot);
    if (dim.kind === 'rect-width') {
      const yLine = ent.cy + hh + off;
      return {
        labelPos: rotPt(ent.cx, yLine),
        leaderPoints: [
          rotPt(ent.cx - hw, ent.cy + hh),
          rotPt(ent.cx - hw, yLine),
          rotPt(ent.cx + hw, yLine),
          rotPt(ent.cx + hw, ent.cy + hh),
        ],
        prefix: 'W ',
      };
    }
    const xLine = ent.cx + hw + off;
    return {
      labelPos: rotPt(xLine, ent.cy),
      leaderPoints: [
        rotPt(ent.cx + hw, ent.cy - hh),
        rotPt(xLine, ent.cy - hh),
        rotPt(xLine, ent.cy + hh),
        rotPt(ent.cx + hw, ent.cy + hh),
      ],
      prefix: 'H ',
    };
  }

  if (ent.kind === 'circle') {
    const pEdge: [number, number] = [
      ent.cx + ent.radius * 0.707,
      ent.cy + ent.radius * 0.707,
    ];
    const pLabel: [number, number] = [pEdge[0] + off, pEdge[1] + off * 0.7];
    return {
      labelPos: pLabel,
      leaderPoints: [[ent.cx, ent.cy], pEdge, pLabel],
      prefix: dim.kind === 'circle-radius' ? 'R ' : 'Ø ',
    };
  }

  if (ent.kind === 'line') {
    const dx = ent.x2 - ent.x1;
    const dy = ent.y2 - ent.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * off;
    const ny = (dx / len) * off;
    return {
      labelPos: [(ent.x1 + ent.x2) / 2 + nx, (ent.y1 + ent.y2) / 2 + ny],
      leaderPoints: [
        [ent.x1, ent.y1],
        [ent.x1 + nx, ent.y1 + ny],
        [ent.x2 + nx, ent.y2 + ny],
        [ent.x2, ent.y2],
      ],
      prefix: '',
    };
  }

  if (ent.kind === 'arc') {
    const pLabel: [number, number] = [ent.mx + off, ent.my + off];
    return {
      labelPos: pLabel,
      leaderPoints: [[ent.mx, ent.my], pLabel],
      prefix: 'R ',
    };
  }

  if (ent.kind === 'polygon') {
    const pEdge: [number, number] = [ent.cx + ent.radius, ent.cy];
    const pLabel: [number, number] = [ent.cx + ent.radius + off, ent.cy + off * 0.6];
    return {
      labelPos: pLabel,
      leaderPoints: [[ent.cx, ent.cy], pEdge, pLabel],
      prefix: `Poly(${ent.sides}) R `,
    };
  }

  if (ent.kind === 'ellipse') {
    const isX = dim.kind === 'ellipse-rx';
    const pLabel: [number, number] = isX
      ? [ent.cx + ent.rx + off, ent.cy]
      : [ent.cx, ent.cy + ent.ry + off];
    return {
      labelPos: pLabel,
      leaderPoints: [[ent.cx, ent.cy], pLabel],
      prefix: isX ? 'Rx ' : 'Ry ',
    };
  }

  if (ent.kind === 'slot') {
    const mx = (ent.x1 + ent.x2) / 2;
    const my = (ent.y1 + ent.y2) / 2;
    const pLabel: [number, number] = [mx, my + ent.width / 2 + off];
    return {
      labelPos: pLabel,
      leaderPoints: [[ent.x1, ent.y1], [ent.x2, ent.y2], pLabel],
      prefix: dim.kind === 'slot-width' ? 'Slot W ' : 'Slot L ',
    };
  }

  return null;
}

function EntityPolyline({
  entity,
  color,
  zOffset = 0.08,
}: {
  entity: SketchEntity;
  color: string;
  zOffset?: number;
}) {
  const lineObject = useMemo(() => {
    const pts2d = sampleEntityPoints2D(entity, 56);
    const pts3d = pts2d.map(([x, y]) => new THREE.Vector3(x, y, zOffset));
    const geom = new THREE.BufferGeometry().setFromPoints(pts3d);
    const mat = entity.construction
      ? new THREE.LineDashedMaterial({
          color,
          dashSize: 2.5,
          gapSize: 1.5,
        })
      : new THREE.LineBasicMaterial({ color });
    const line = new THREE.Line(geom, mat);
    if (entity.construction) {
      line.computeLineDistances();
    }
    return line;
  }, [entity, color, zOffset]);

  useEffect(() => {
    return () => {
      lineObject.geometry.dispose();
      (lineObject.material as THREE.Material).dispose();
    };
  }, [lineObject]);

  return <primitive object={lineObject} />;
}

function LeaderPolyline({
  points,
  color,
}: {
  points: Array<[number, number]>;
  color: string;
}) {
  const lineObject = useMemo(() => {
    const pts3d = points.map(([x, y]) => new THREE.Vector3(x, y, 0.14));
    const geom = new THREE.BufferGeometry().setFromPoints(pts3d);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.6,
    });
    return new THREE.Line(geom, mat);
  }, [points, color]);

  useEffect(() => {
    return () => {
      lineObject.geometry.dispose();
      (lineObject.material as THREE.Material).dispose();
    };
  }, [lineObject]);

  return <primitive object={lineObject} />;
}

function SketchImageOverlayPlane({ overlay }: { overlay: SketchImageOverlay }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    let active = true;
    loader.load(overlay.dataUrl, (tex) => {
      if (active) setTexture(tex);
    });
    return () => {
      active = false;
    };
  }, [overlay.dataUrl]);
  if (!texture) return null;
  return (
    <mesh position={[overlay.cx, overlay.cy, -0.02]}>
      <planeGeometry args={[overlay.width, overlay.height]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={overlay.opacity ?? 0.65}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function PassiveSketchPreview({
  sketch,
  frame,
  globalScope,
  isSelected,
  onSelect,
}: {
  sketch: SketchFeature;
  frame: SketchPlaneFrame;
  globalScope: Record<string, number>;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const quat = useMemo(() => makeBasisQuaternion(frame), [frame]);
  const resolvedEntities = useMemo(
    () => resolveSketchEntitiesWithDimensions(sketch, globalScope),
    [sketch, globalScope],
  );

  if (resolvedEntities.length === 0) return null;

  return (
    <group
      position={frame.origin}
      quaternion={quat}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {resolvedEntities.map((ent) => {
        const color = ent.construction
          ? '#64748b'
          : isSelected
            ? '#facc15'
            : '#38bdf8';
        return (
          <EntityPolyline key={ent.id} entity={ent} color={color} zOffset={0.05} />
        );
      })}
    </group>
  );
}

export function SketchCanvas3D({ onHudUpdate }: SketchCanvas3DProps) {
  const features = useCadStore((s) => s.history.present.features);
  const globalVariables = useCadStore((s) => s.history.present.globalVariables);
  const activeSketchId = useCadStore((s) => s.activeSketchId);
  const sketchTool = useCadStore((s) => s.sketchTool);
  const selectedSketchEntityId = useCadStore((s) => s.selectedSketchEntityId);
  const selectedSketchEntityIds = useCadStore((s) => s.selectedSketchEntityIds);
  const sketchGridSnap = useCadStore((s) => s.sketchGridSnap);
  const sketchSnapSize = useCadStore((s) => s.sketchSnapSize);
  const showSketchConstraints = useCadStore((s) => s.showSketchConstraints);
  const showSketchExpressions = useCadStore((s) => s.showSketchExpressions);
  const resolvedSketchFrames = useCadStore((s) => s.resolvedSketchFrames);
  const constructionPlanes = useCadStore((s) => s.constructionPlanes);
  const selection = useCadStore((s) => s.selection);

  const setSelection = useCadStore((s) => s.setSelection);
  const setSelectedSketchEntityId = useCadStore(
    (s) => s.setSelectedSketchEntityId,
  );
  const toggleSketchEntitySelection = useCadStore(
    (s) => s.toggleSketchEntitySelection,
  );
  const trimSketchLineAt = useCadStore((s) => s.trimSketchLineAt);
  const extendSketchLineAt = useCadStore((s) => s.extendSketchLineAt);
  const splitSketchEntityById = useCadStore((s) => s.splitSketchEntityById);
  const setIsDraggingSketchEntity = useCadStore(
    (s) => s.setIsDraggingSketchEntity,
  );
  const addSketchEntity = useCadStore((s) => s.addSketchEntity);
  const updateSketchEntity = useCadStore((s) => s.updateSketchEntity);
  const snapshotForUndo = useCadStore((s) => s.snapshotForUndo);
  const upsertSketchDimension = useCadStore((s) => s.upsertSketchDimension);
  const deleteSketchDimension = useCadStore((s) => s.deleteSketchDimension);

  const [cursor, setCursor] = useState<{
    u: number;
    v: number;
    snapKind: SketchHudState['snapKind'];
  } | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [dimHover, setDimHover] = useState<DimensionHitCandidate | null>(null);
  const [dimFirstPick, setDimFirstPick] = useState<DimensionAnchorHit | null>(null);
  const [dimHoverAnchor, setDimHoverAnchor] = useState<DimensionAnchorHit | null>(null);
  const [editingDim, setEditingDim] = useState<EditingDimDraft | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const dimInputRef = useRef<HTMLInputElement | null>(null);
  const { camera } = useThree();

  useEffect(() => {
    if (!editingDim) return;
    const raf = requestAnimationFrame(() => {
      dimInputRef.current?.focus();
      dimInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [editingDim?.id, editingDim?.kind]);

  const globalScope = useMemo(() => {
    const scope: Record<string, number> = {};
    for (const gv of globalVariables) {
      if (!gv.error && gv.name.trim()) scope[gv.name.trim()] = gv.value;
    }
    return scope;
  }, [globalVariables]);

  useEffect(() => {
    setDraftPoints([]);
    setDimHover(null);
    setDimFirstPick(null);
    setDimHoverAnchor(null);
    setDragTarget(null);
    setIsDraggingSketchEntity(false);
  }, [activeSketchId, sketchTool, setIsDraggingSketchEntity]);

  useEffect(() => {
    if (!activeSketchId) {
      onHudUpdate(null);
      setEditingDim(null);
      setDimFirstPick(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraftPoints([]);
        setEditingDim(null);
        setDimFirstPick(null);
        setDimHoverAnchor(null);
        setDragTarget(null);
        setIsDraggingSketchEntity(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSketchId, onHudUpdate, setIsDraggingSketchEntity]);

  const getFrameForSketch = (sketch: SketchFeature): SketchPlaneFrame => {
    if (resolvedSketchFrames[sketch.id]) {
      return resolvedSketchFrames[sketch.id];
    }
    if (sketch.plane.kind === 'origin') {
      return getOriginPlaneFrame(sketch.plane.planeId);
    }
    if (sketch.plane.kind === 'plane-feature') {
      const planeFeatId = sketch.plane.planeFeatureId;
      return (
        constructionPlanes.find((p) => p.featureId === planeFeatId)?.frame ??
        sketch.plane.fallbackFrame
      );
    }
    return sketch.plane.fallbackFrame;
  };

  const activeSketch = useMemo(
    () =>
      activeSketchId
        ? (features.find(
            (f): f is SketchFeature => f.id === activeSketchId && f.type === 'sketch',
          ) ?? null)
        : null,
    [features, activeSketchId],
  );

  const activeFrame = useMemo(
    () => (activeSketch ? getFrameForSketch(activeSketch) : null),
    [activeSketch, resolvedSketchFrames],
  );

  const activeQuat = useMemo(
    () => (activeFrame ? makeBasisQuaternion(activeFrame) : null),
    [activeFrame],
  );

  const activeResolvedEntities = useMemo(() => {
    if (!activeSketch) return [];
    return resolveSketchEntitiesWithDimensions(activeSketch, globalScope);
  }, [activeSketch, globalScope]);

  const activeLocalScope = useMemo(() => {
    const s = { ...globalScope };
    if (activeSketch) {
      for (const sv of activeSketch.variables) {
        if (sv.name.trim()) s[sv.name.trim()] = sv.value;
      }
    }
    return s;
  }, [globalScope, activeSketch]);

  const snapVertices = useMemo(() => {
    return collectSnapVertices(activeResolvedEntities, draftPoints);
  }, [activeResolvedEntities, draftPoints]);

  const activeAxesGeom = useMemo(() => {
    const mk = (a: [number, number], b: [number, number]) =>
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a[0], a[1], 0.04),
        new THREE.Vector3(b[0], b[1], 0.04),
      ]);
    return {
      u: mk([-100, 0], [100, 0]),
      v: mk([0, -100], [0, 100]),
    };
  }, []);

  useEffect(() => {
    return () => {
      activeAxesGeom.u.dispose();
      activeAxesGeom.v.dispose();
    };
  }, [activeAxesGeom]);

  const computeSnappedUV = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    if (!activeFrame) return null;
    const worldPt: [number, number, number] = [
      e.point.x,
      e.point.y,
      e.point.z,
    ];
    const [rawU, rawV] = worldToPlane2D(activeFrame, worldPt);
    const snapped = snapCoordinate(
      rawU,
      rawV,
      snapVertices,
      sketchGridSnap,
      sketchSnapSize,
    );
    return { ...snapped, rawU, rawV };
  };

  const buildPreviewEntity = (): {
    entity: SketchEntity | null;
    dimensionText: string | null;
  } => {
    if (!cursor || draftPoints.length === 0) {
      return { entity: null, dimensionText: null };
    }
    const p0 = draftPoints[0];

    if (sketchTool === 'rectangle' || sketchTool === 'corner-rectangle') {
      const rbox = computeCornerRectangle(p0, [cursor.u, cursor.v]);
      if (rbox.width < 0.05 || rbox.height < 0.05) {
        return {
          entity: null,
          dimensionText: `${rbox.width.toFixed(1)} × ${rbox.height.toFixed(1)} mm`,
        };
      }
      const preview: SketchRectEntity = {
        id: 'preview',
        kind: 'rectangle',
        ...rbox,
      };
      return {
        entity: preview,
        dimensionText: `${rbox.width.toFixed(1)} × ${rbox.height.toFixed(1)} mm`,
      };
    }

    if (sketchTool === 'aligned-rectangle') {
      if (draftPoints.length === 1) {
        const w = Math.hypot(cursor.u - p0[0], cursor.v - p0[1]);
        const ang = (Math.atan2(cursor.v - p0[1], cursor.u - p0[0]) * 180) / Math.PI;
        return {
          entity: {
            id: 'preview',
            kind: 'rectangle',
            cx: (p0[0] + cursor.u) / 2,
            cy: (p0[1] + cursor.v) / 2,
            width: Math.max(0.2, w),
            height: 12,
            rotationDeg: ang,
          },
          dimensionText: `W ${w.toFixed(1)} mm @ ${ang.toFixed(1)}°`,
        };
      }
      if (draftPoints.length === 2) {
        const p1 = draftPoints[1];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const w = Math.max(0.2, Math.hypot(dx, dy));
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const nx = -dy / w;
        const ny = dx / w;
        const signedH = (cursor.u - p0[0]) * nx + (cursor.v - p0[1]) * ny;
        const h = Math.max(0.5, Math.abs(signedH));
        return {
          entity: {
            id: 'preview',
            kind: 'rectangle',
            cx: (p0[0] + p1[0]) / 2 + nx * (signedH / 2),
            cy: (p0[1] + p1[1]) / 2 + ny * (signedH / 2),
            width: w,
            height: h,
            rotationDeg: ang,
          },
          dimensionText: `${w.toFixed(1)} × ${h.toFixed(1)} mm`,
        };
      }
    }

    if (sketchTool === 'circle') {
      const r = Math.hypot(cursor.u - p0[0], cursor.v - p0[1]);
      if (r < 0.05) {
        return { entity: null, dimensionText: `R ${r.toFixed(1)} mm` };
      }
      const preview: SketchCircleEntity = {
        id: 'preview',
        kind: 'circle',
        cx: p0[0],
        cy: p0[1],
        radius: r,
      };
      return {
        entity: preview,
        dimensionText: `R ${r.toFixed(1)} mm (Ø ${(r * 2).toFixed(1)})`,
      };
    }

    if (sketchTool === 'circle-3pt') {
      if (draftPoints.length === 1) {
        return {
          entity: {
            id: 'preview',
            kind: 'line',
            x1: p0[0],
            y1: p0[1],
            x2: cursor.u,
            y2: cursor.v,
          },
          dimensionText: '3-Pt Circle: click 2nd point',
        };
      }
      if (draftPoints.length === 2) {
        const c3 = computeCircleFromThreePoints(p0, draftPoints[1], [cursor.u, cursor.v]);
        if (c3) {
          return {
            entity: {
              id: 'preview',
              kind: 'circle',
              cx: c3.cx,
              cy: c3.cy,
              radius: c3.radius,
            },
            dimensionText: `3-Pt Circle R ${c3.radius.toFixed(1)} mm`,
          };
        }
      }
    }

    if (sketchTool === 'line' || sketchTool === 'midpoint-line') {
      const last = draftPoints[draftPoints.length - 1];
      const segPts =
        sketchTool === 'midpoint-line'
          ? computeMidpointLineEndpoints(p0, [cursor.u, cursor.v])
          : { x1: last[0], y1: last[1], x2: cursor.u, y2: cursor.v };
      const len = Math.hypot(segPts.x2 - segPts.x1, segPts.y2 - segPts.y1);
      if (len < 0.05) {
        return { entity: null, dimensionText: 'L 0.0 mm' };
      }
      const preview: SketchLineEntity = {
        id: 'preview',
        kind: 'line',
        ...segPts,
      };
      return {
        entity: preview,
        dimensionText: `L ${len.toFixed(1)} mm`,
      };
    }

    if (sketchTool === 'elliptical-arc') {
      const rx = Math.max(0.5, Math.abs(cursor.u - p0[0]));
      const ry = Math.max(0.5, Math.abs(cursor.v - p0[1]));
      const preview: SketchEllipticalArcEntity = {
        id: 'preview',
        kind: 'elliptical-arc',
        cx: p0[0],
        cy: p0[1],
        rx,
        ry,
        startAngleDeg: 0,
        endAngleDeg: 180,
      };
      return {
        entity: preview,
        dimensionText: `Elliptical Arc RX ${rx.toFixed(1)} × RY ${ry.toFixed(1)} mm`,
      };
    }

    if (sketchTool === 'arc' || sketchTool === 'center-arc' || sketchTool === 'tangent-arc') {
      if (draftPoints.length === 1) {
        const chord = Math.hypot(cursor.u - p0[0], cursor.v - p0[1]);
        const preview: SketchLineEntity = {
          id: 'preview',
          kind: 'line',
          x1: p0[0],
          y1: p0[1],
          x2: cursor.u,
          y2: cursor.v,
        };
        return {
          entity: preview,
          dimensionText: `Chord ${chord.toFixed(1)} mm (click end pt)`,
        };
      }
      if (draftPoints.length === 2) {
        const p1 = draftPoints[1];
        const preview: SketchArcEntity = {
          id: 'preview',
          kind: 'arc',
          x1: p0[0],
          y1: p0[1],
          x2: p1[0],
          y2: p1[1],
          mx: cursor.u,
          my: cursor.v,
        };
        return {
          entity: preview,
          dimensionText: 'Click 3rd point on arc',
        };
      }
    }

    if (sketchTool === 'conic') {
      if (draftPoints.length === 1) {
        return {
          entity: {
            id: 'preview',
            kind: 'line',
            x1: p0[0],
            y1: p0[1],
            x2: cursor.u,
            y2: cursor.v,
          },
          dimensionText: 'Conic: click end point',
        };
      }
      if (draftPoints.length === 2) {
        const p1 = draftPoints[1];
        const preview: SketchConicEntity = {
          id: 'preview',
          kind: 'conic',
          x1: p0[0],
          y1: p0[1],
          x2: p1[0],
          y2: p1[1],
          cx: cursor.u,
          cy: cursor.v,
          rho: 0.55,
        };
        return { entity: preview, dimensionText: 'Conic rho=0.55 (click vertex)' };
      }
    }

    if (sketchTool === 'polygon' || sketchTool === 'circumscribed-polygon') {
      const r = Math.hypot(cursor.u - p0[0], cursor.v - p0[1]);
      if (r < 0.05) return { entity: null, dimensionText: 'R 0.0 mm' };
      const rotDeg = (Math.atan2(cursor.v - p0[1], cursor.u - p0[0]) * 180) / Math.PI;
      const preview: SketchPolygonEntity = {
        id: 'preview',
        kind: 'polygon',
        cx: p0[0],
        cy: p0[1],
        radius: r,
        sides: 6,
        circumscribed: sketchTool === 'circumscribed-polygon',
        rotationDeg: rotDeg,
      };
      return {
        entity: preview,
        dimensionText: `${sketchTool === 'circumscribed-polygon' ? 'Circumscribed' : 'Hexagon'} R ${r.toFixed(1)} mm`,
      };
    }

    if (sketchTool === 'ellipse') {
      const rx = Math.max(0.2, Math.abs(cursor.u - p0[0]));
      const ry = Math.max(0.2, Math.abs(cursor.v - p0[1]));
      const preview: SketchEllipseEntity = {
        id: 'preview',
        kind: 'ellipse',
        cx: p0[0],
        cy: p0[1],
        rx,
        ry,
      };
      return {
        entity: preview,
        dimensionText: `Rx ${rx.toFixed(1)} × Ry ${ry.toFixed(1)} mm`,
      };
    }

    if (sketchTool === 'slot') {
      const len = Math.hypot(cursor.u - p0[0], cursor.v - p0[1]);
      if (len < 0.05) return { entity: null, dimensionText: 'Slot L 0.0 mm' };
      const preview: SketchSlotEntity = {
        id: 'preview',
        kind: 'slot',
        x1: p0[0],
        y1: p0[1],
        x2: cursor.u,
        y2: cursor.v,
        width: 10,
      };
      return {
        entity: preview,
        dimensionText: `Slot C-C ${len.toFixed(1)} × W 10.0 mm`,
      };
    }

    if (sketchTool === 'spline' || sketchTool === 'bezier') {
      const pts: Array<[number, number]> = [...draftPoints, [cursor.u, cursor.v]];
      if (sketchTool === 'bezier') {
        const preview: SketchBezierEntity = {
          id: 'preview',
          kind: 'bezier',
          points: pts,
          closed: false,
        };
        return {
          entity: preview,
          dimensionText: `Bezier (${draftPoints.length} ctrl pts — click start to close, right-click open)`,
        };
      }
      const preview: SketchSplineEntity = {
        id: 'preview',
        kind: 'spline',
        points: pts,
        closed: false,
      };
      return {
        entity: preview,
        dimensionText: `Spline (${draftPoints.length} pts — click start to close, right-click open)`,
      };
    }

    return { entity: null, dimensionText: null };
  };

  const previewResult = buildPreviewEntity();

  const handlePlanePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!activeSketch) return;
    e.stopPropagation();
    const snapped = computeSnappedUV(e);
    if (!snapped) return;

    setCursor(snapped);

    if (dragTarget && sketchTool === 'select') {
      const u = Number(snapped.u.toFixed(2));
      const v = Number(snapped.v.toFixed(2));
      if (dragTarget.kind === 'rect-center') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { cx: u - dragTarget.offsetU, cy: v - dragTarget.offsetV },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'circle-center') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { cx: u - dragTarget.offsetU, cy: v - dragTarget.offsetV },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'line-p1') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { x1: u, y1: v },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'line-p2') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { x2: u, y2: v },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'arc-mid') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { mx: u, my: v },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'slot-p1') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { x1: u, y1: v },
          { recordHistory: false },
        );
      } else if (dragTarget.kind === 'slot-p2') {
        updateSketchEntity(
          activeSketch.id,
          dragTarget.entityId,
          { x2: u, y2: v },
          { recordHistory: false },
        );
      }
      onHudUpdate({
        u: snapped.u,
        v: snapped.v,
        snapKind: snapped.snapKind,
        dimensionText: 'Dragging geometry…',
      });
      return;
    }

    if (sketchTool === 'dimension') {
      const camDist = activeFrame
        ? camera.position.distanceTo(new THREE.Vector3(...activeFrame.origin))
        : camera.position.length();
      const pickTol = Math.max(5.5, Math.min(30, camDist * 0.06));
      const anchorHit = findDimensionAnchor(
        activeResolvedEntities,
        snapped.rawU,
        snapped.rawV,
        pickTol,
      );
      const cand = findDimensionCandidate(
        activeResolvedEntities,
        activeSketch.dimensions ?? [],
        snapped.rawU,
        snapped.rawV,
        pickTol,
      );
      setDimHover(cand);
      setDimHoverAnchor(anchorHit);

      let dimMsg =
        'Click 1 entity to size it, or click 2 entities / Origin (0,0) to set distance';
      if (dimFirstPick && anchorHit && anchorHit.entityId !== dimFirstPick.entityId) {
        const dx = anchorHit.point[0] - dimFirstPick.point[0];
        const dy = anchorHit.point[1] - dimFirstPick.point[1];
        const d = Math.hypot(dx, dy);
        dimMsg = `${dimFirstPick.label} → ${anchorHit.label}: Dist ${d.toFixed(1)} | ΔX ${Math.abs(dx).toFixed(1)} | ΔY ${Math.abs(dy).toFixed(1)} mm (Click to set)`;
      } else if (dimFirstPick) {
        dimMsg = `From ${dimFirstPick.label}: click a 2nd entity, edge, center, or Origin`;
      } else if (anchorHit?.entityId === '__origin__') {
        dimMsg = 'Origin (0,0) — click to measure from Origin';
      } else if (cand) {
        dimMsg = `Smart Dim: ${cand.kind.replace('-', ' ')} (${cand.currentValue.toFixed(1)} mm) — Click to edit or pick 2nd entity for distance`;
      }

      onHudUpdate({
        u: snapped.u,
        v: snapped.v,
        snapKind: snapped.snapKind,
        dimensionText: dimMsg,
      });
      return;
    }

    onHudUpdate({
      u: snapped.u,
      v: snapped.v,
      snapKind: snapped.snapKind,
      dimensionText: previewResult.dimensionText,
    });
  };

  const handlePlanePointerUp = () => {
    if (dragTarget) {
      setDragTarget(null);
      setIsDraggingSketchEntity(false);
    }
  };

  const handlePlanePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!activeSketch || e.button !== 0) return;
    e.stopPropagation();
    const snapped = computeSnappedUV(e);
    if (!snapped) return;

    const { u, v, rawU, rawV } = snapped;

    if (sketchTool === 'dimension') {
      const camDist = activeFrame
        ? camera.position.distanceTo(new THREE.Vector3(...activeFrame.origin))
        : camera.position.length();
      const pickTol = Math.max(5.5, Math.min(30, camDist * 0.06));
      const anchorHit = findDimensionAnchor(
        activeResolvedEntities,
        rawU,
        rawV,
        pickTol,
      );
      const cand = findDimensionCandidate(
        activeResolvedEntities,
        activeSketch.dimensions ?? [],
        rawU,
        rawV,
        pickTol,
      );

      const secondPick: DimensionAnchorHit | null =
        anchorHit && anchorHit.entityId !== dimFirstPick?.entityId
          ? anchorHit
          : cand && cand.entity.id !== dimFirstPick?.entityId
            ? {
                entityId: cand.entity.id,
                anchor: cand.anchor ?? 'center',
                point: cand.anchorPoint ?? cand.labelPos,
                label: cand.entity.kind,
                edgeOrientation: cand.edgeOrientation,
              }
            : null;

      // Second click on another sketch part or Origin -> Inter-Entity Distance (Dist / ΔX / ΔY)
      if (dimFirstPick && secondPick && secondPick.entityId !== dimFirstPick.entityId) {
        const swapForOrigin = secondPick.entityId === '__origin__';
        const refA = swapForOrigin ? secondPick : dimFirstPick;
        const refB = swapForOrigin ? dimFirstPick : secondPick;
        const dx = refB.point[0] - refA.point[0];
        const dy = refB.point[1] - refA.point[1];
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        let kind: SketchDimensionKind = 'point-distance';
        if (refA.edgeOrientation === 'vertical' && refB.edgeOrientation === 'vertical') {
          kind = 'distance-x';
        } else if (refA.edgeOrientation === 'horizontal' && refB.edgeOrientation === 'horizontal') {
          kind = 'distance-y';
        } else if (absDx > absDy * 2.5) {
          kind = 'distance-x';
        } else if (absDy > absDx * 2.5) {
          kind = 'distance-y';
        }

        const curVal =
          kind === 'distance-x'
            ? absDx
            : kind === 'distance-y'
              ? absDy
              : Math.hypot(dx, dy);

        const existing = (activeSketch.dimensions ?? []).find(
          (d) =>
            d.entityId === refA.entityId &&
            d.entityBId === refB.entityId &&
            d.anchorA === refA.anchor &&
            d.anchorB === refB.anchor &&
            d.kind === kind,
        );

        setEditingDim({
          id: existing?.id ?? createId('dim'),
          entityId: refA.entityId,
          entityBId: refB.entityId,
          anchorA: refA.anchor,
          anchorB: refB.anchor,
          kind,
          expression: existing?.expression ?? String(Number(curVal.toFixed(2))),
          labelPos: [
            (refA.point[0] + refB.point[0]) / 2,
            (refA.point[1] + refB.point[1]) / 2 + 8,
          ],
          isNew: !existing,
        });
        setDimFirstPick(null);
        setSelectedSketchEntityId(
          refB.entityId === '__origin__' ? refA.entityId : refB.entityId,
        );
        return;
      }

      // First click on Origin or standalone Point -> start 2-click distance mode
      if (
        anchorHit &&
        (anchorHit.entityId === '__origin__' ||
          activeResolvedEntities.find((ent) => ent.id === anchorHit.entityId)?.kind === 'point')
      ) {
        setDimFirstPick(anchorHit);
        setEditingDim(null);
        return;
      }

      if (cand) {
        const existing = (activeSketch.dimensions ?? []).find(
          (d) => d.entityId === cand.entity.id && d.kind === cand.kind,
        );
        setDimFirstPick({
          entityId: cand.entity.id,
          anchor: cand.anchor ?? 'center',
          point: cand.anchorPoint ?? cand.labelPos,
          label: cand.entity.kind,
          edgeOrientation: cand.edgeOrientation,
        });
        setEditingDim({
          id: existing?.id ?? createId('dim'),
          entityId: cand.entity.id,
          kind: cand.kind,
          expression:
            existing?.expression ?? String(Number(cand.currentValue.toFixed(2))),
          labelPos: cand.labelPos,
          isNew: !existing,
        });
        setSelectedSketchEntityId(cand.entity.id);
      } else {
        setEditingDim(null);
        setDimFirstPick(null);
      }
      return;
    }

    if (sketchTool === 'select') {
      setEditingDim(null);
      // Check vertex/center handles on selected entity or all entities
      for (const ent of activeResolvedEntities) {
        if (ent.kind === 'line') {
          if (Math.hypot(rawU - ent.x1, rawV - ent.y1) < 2.8) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({ kind: 'line-p1', entityId: ent.id });
            setIsDraggingSketchEntity(true);
            return;
          }
          if (Math.hypot(rawU - ent.x2, rawV - ent.y2) < 2.8) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({ kind: 'line-p2', entityId: ent.id });
            setIsDraggingSketchEntity(true);
            return;
          }
        } else if (ent.kind === 'rectangle') {
          if (Math.hypot(rawU - ent.cx, rawV - ent.cy) < 3.2) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({
              kind: 'rect-center',
              entityId: ent.id,
              offsetU: rawU - ent.cx,
              offsetV: rawV - ent.cy,
            });
            setIsDraggingSketchEntity(true);
            return;
          }
        } else if (ent.kind === 'circle' || ent.kind === 'polygon' || ent.kind === 'ellipse') {
          if (Math.hypot(rawU - ent.cx, rawV - ent.cy) < 3.2) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({
              kind: 'circle-center',
              entityId: ent.id,
              offsetU: rawU - ent.cx,
              offsetV: rawV - ent.cy,
            });
            setIsDraggingSketchEntity(true);
            return;
          }
        } else if (ent.kind === 'slot') {
          if (Math.hypot(rawU - ent.x1, rawV - ent.y1) < 2.8) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({ kind: 'slot-p1', entityId: ent.id });
            setIsDraggingSketchEntity(true);
            return;
          }
          if (Math.hypot(rawU - ent.x2, rawV - ent.y2) < 2.8) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({ kind: 'slot-p2', entityId: ent.id });
            setIsDraggingSketchEntity(true);
            return;
          }
        } else if (ent.kind === 'arc') {
          if (Math.hypot(rawU - ent.mx, rawV - ent.my) < 2.8) {
            snapshotForUndo();
            setSelectedSketchEntityId(ent.id);
            setDragTarget({ kind: 'arc-mid', entityId: ent.id });
            setIsDraggingSketchEntity(true);
            return;
          }
        }
      }

      const hitId = findNearestEntityId(activeResolvedEntities, rawU, rawV);
      toggleSketchEntitySelection(hitId, e.nativeEvent.shiftKey);
      return;
    }

    if (sketchTool === 'trim' || sketchTool === 'extend' || sketchTool === 'split') {
      const hitId = findNearestEntityId(activeResolvedEntities, rawU, rawV);
      if (hitId) {
        if (sketchTool === 'trim') trimSketchLineAt(activeSketch.id, hitId, rawU, rawV);
        else if (sketchTool === 'extend') extendSketchLineAt(activeSketch.id, hitId, rawU, rawV);
        else splitSketchEntityById(activeSketch.id, hitId);
      }
      return;
    }

    if (sketchTool === 'point') {
      addSketchEntity(activeSketch.id, {
        id: createId('ent'),
        kind: 'point',
        x: Number(u.toFixed(2)),
        y: Number(v.toFixed(2)),
      });
      return;
    }

    if (sketchTool === 'text') {
      addSketchEntity(activeSketch.id, {
        id: createId('ent'),
        kind: 'text',
        x: Number(u.toFixed(2)),
        y: Number(v.toFixed(2)),
        text: 'CAD',
        fontSize: 8,
      });
      return;
    }

    if (sketchTool === 'rectangle' || sketchTool === 'corner-rectangle') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const rbox = computeCornerRectangle(draftPoints[0], [u, v]);
        if (rbox.width >= 0.2 && rbox.height >= 0.2) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'rectangle',
            ...rbox,
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'aligned-rectangle') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else if (draftPoints.length === 1) {
        if (Math.hypot(u - draftPoints[0][0], v - draftPoints[0][1]) >= 0.2) {
          setDraftPoints([...draftPoints, [u, v]]);
        }
      } else {
        const [p0, p1] = draftPoints;
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const w = Math.hypot(dx, dy);
        if (w >= 0.2) {
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          const nx = -dy / w;
          const ny = dx / w;
          const signedH = (u - p0[0]) * nx + (v - p0[1]) * ny;
          const h = Math.max(0.5, Math.abs(signedH));
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'rectangle',
            cx: Number(((p0[0] + p1[0]) / 2 + nx * (signedH / 2)).toFixed(2)),
            cy: Number(((p0[1] + p1[1]) / 2 + ny * (signedH / 2)).toFixed(2)),
            width: Number(w.toFixed(2)),
            height: Number(h.toFixed(2)),
            rotationDeg: Number(ang.toFixed(1)),
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'circle') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const [cx, cy] = draftPoints[0];
        const radius = Math.hypot(u - cx, v - cy);
        if (radius >= 0.2) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'circle',
            cx: Number(cx.toFixed(2)),
            cy: Number(cy.toFixed(2)),
            radius: Number(radius.toFixed(2)),
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'circle-3pt') {
      if (draftPoints.length < 2) {
        setDraftPoints([...draftPoints, [u, v]]);
      } else {
        const c3 = computeCircleFromThreePoints(draftPoints[0], draftPoints[1], [u, v]);
        if (c3) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'circle',
            cx: Number(c3.cx.toFixed(2)),
            cy: Number(c3.cy.toFixed(2)),
            radius: Number(c3.radius.toFixed(2)),
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'midpoint-line') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const ep = computeMidpointLineEndpoints(draftPoints[0], [u, v]);
        if (Math.hypot(ep.x2 - ep.x1, ep.y2 - ep.y1) >= 0.2) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'line',
            ...ep,
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'line') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const last = draftPoints[draftPoints.length - 1];
        const segLen = Math.hypot(u - last[0], v - last[1]);
        if (segLen >= 0.2) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'line',
            x1: Number(last[0].toFixed(2)),
            y1: Number(last[1].toFixed(2)),
            x2: Number(u.toFixed(2)),
            y2: Number(v.toFixed(2)),
          });

          const first = draftPoints[0];
          const closedLoop =
            draftPoints.length >= 2 &&
            Math.hypot(u - first[0], v - first[1]) < 0.25;
          if (closedLoop) {
            setDraftPoints([]);
          } else {
            setDraftPoints([...draftPoints, [u, v]]);
          }
        }
      }
      return;
    }

    if (sketchTool === 'elliptical-arc') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const [cx, cy] = draftPoints[0];
        const rx = Math.max(0.5, Math.abs(u - cx));
        const ry = Math.max(0.5, Math.abs(v - cy));
        addSketchEntity(activeSketch.id, {
          id: createId('ent'),
          kind: 'elliptical-arc',
          cx: Number(cx.toFixed(2)),
          cy: Number(cy.toFixed(2)),
          rx: Number(rx.toFixed(2)),
          ry: Number(ry.toFixed(2)),
          startAngleDeg: 0,
          endAngleDeg: 180,
        });
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'arc' || sketchTool === 'center-arc' || sketchTool === 'tangent-arc') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else if (draftPoints.length === 1) {
        if (sketchTool === 'tangent-arc') {
          const lastLine = [...activeResolvedEntities]
            .reverse()
            .find((ent): ent is SketchLineEntity => ent.kind === 'line');
          const tDir: [number, number] = lastLine
            ? [lastLine.x2 - lastLine.x1, lastLine.y2 - lastLine.y1]
            : [1, 0];
          const ta = computeTangentArcFromPoint(draftPoints[0], tDir, [u, v]);
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'arc',
            ...ta,
          });
          setDraftPoints([]);
        } else if (Math.hypot(u - draftPoints[0][0], v - draftPoints[0][1]) >= 0.2) {
          setDraftPoints([...draftPoints, [u, v]]);
        }
      } else if (draftPoints.length === 2) {
        const [p0, p1] = draftPoints;
        if (sketchTool === 'center-arc') {
          const ca = computeCenterPointArc(p0, p1, [u, v]);
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'arc',
            ...ca,
          });
        } else {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'arc',
            x1: Number(p0[0].toFixed(2)),
            y1: Number(p0[1].toFixed(2)),
            x2: Number(p1[0].toFixed(2)),
            y2: Number(p1[1].toFixed(2)),
            mx: Number(u.toFixed(2)),
            my: Number(v.toFixed(2)),
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'conic') {
      if (draftPoints.length < 2) {
        setDraftPoints([...draftPoints, [u, v]]);
      } else {
        const [p0, p1] = draftPoints;
        addSketchEntity(activeSketch.id, {
          id: createId('ent'),
          kind: 'conic',
          x1: Number(p0[0].toFixed(2)),
          y1: Number(p0[1].toFixed(2)),
          x2: Number(p1[0].toFixed(2)),
          y2: Number(p1[1].toFixed(2)),
          cx: Number(u.toFixed(2)),
          cy: Number(v.toFixed(2)),
          rho: 0.55,
        });
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'polygon' || sketchTool === 'circumscribed-polygon') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const [cx, cy] = draftPoints[0];
        const radius = Math.hypot(u - cx, v - cy);
        if (radius >= 0.2) {
          const rotationDeg = Number(
            ((Math.atan2(v - cy, u - cx) * 180) / Math.PI).toFixed(1),
          );
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'polygon',
            cx: Number(cx.toFixed(2)),
            cy: Number(cy.toFixed(2)),
            radius: Number(radius.toFixed(2)),
            sides: 6,
            circumscribed: sketchTool === 'circumscribed-polygon',
            rotationDeg,
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'ellipse') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const [cx, cy] = draftPoints[0];
        const rx = Math.max(0.5, Math.abs(u - cx));
        const ry = Math.max(0.5, Math.abs(v - cy));
        addSketchEntity(activeSketch.id, {
          id: createId('ent'),
          kind: 'ellipse',
          cx: Number(cx.toFixed(2)),
          cy: Number(cy.toFixed(2)),
          rx: Number(rx.toFixed(2)),
          ry: Number(ry.toFixed(2)),
          rotationDeg: 0,
        });
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'slot') {
      if (draftPoints.length === 0) {
        setDraftPoints([[u, v]]);
      } else {
        const [x1, y1] = draftPoints[0];
        if (Math.hypot(u - x1, v - y1) >= 0.2) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: 'slot',
            x1: Number(x1.toFixed(2)),
            y1: Number(y1.toFixed(2)),
            x2: Number(u.toFixed(2)),
            y2: Number(v.toFixed(2)),
            width: 10,
          });
        }
        setDraftPoints([]);
      }
      return;
    }

    if (sketchTool === 'spline' || sketchTool === 'bezier') {
      if (draftPoints.length >= 3) {
        const first = draftPoints[0];
        if (Math.hypot(u - first[0], v - first[1]) < 1.5) {
          addSketchEntity(activeSketch.id, {
            id: createId('ent'),
            kind: sketchTool === 'bezier' ? 'bezier' : 'spline',
            points: draftPoints.map(([px, py]) => [
              Number(px.toFixed(2)),
              Number(py.toFixed(2)),
            ]),
            closed: true,
          });
          setDraftPoints([]);
          return;
        }
      }
      setDraftPoints([...draftPoints, [u, v]]);
    }
  };

  const commitEditingDim = () => {
    if (!activeSketch || !editingDim) return;
    const clean = editingDim.expression.trim().replace(/^=/, '');
    const res = evaluateExpression(clean, activeLocalScope);
    const isInter =
      isInterEntityDimensionKind(editingDim.kind) && Boolean(editingDim.entityBId);
    const val =
      'value' in res && Number.isFinite(res.value) && (isInter || res.value > 0)
        ? res.value
        : isInter
          ? 0
          : 10;
    const entA =
      editingDim.entityId === '__origin__'
        ? null
        : activeResolvedEntities.find((e) => e.id === editingDim.entityId) ?? null;
    const entB = editingDim.entityBId
      ? activeResolvedEntities.find((e) => e.id === editingDim.entityBId) ?? null
      : null;
    const pA =
      editingDim.entityId === '__origin__'
        ? ([0, 0] as [number, number])
        : getEntityAnchorPoint(entA, editingDim.anchorA ?? 'center') ?? undefined;
    const pB = entB
      ? getEntityAnchorPoint(entB, editingDim.anchorB ?? 'center') ?? undefined
      : undefined;

    upsertSketchDimension(activeSketch.id, {
      id: editingDim.id,
      kind: editingDim.kind,
      entityId: editingDim.entityId,
      entityBId: editingDim.entityBId,
      anchorA: editingDim.anchorA,
      anchorB: editingDim.anchorB,
      pointA: pA,
      pointB: pB,
      expression: clean || String(val),
      value: val,
      offsetMm: 8,
    });
    setEditingDim(null);
    setDimFirstPick(null);
  };

  const editingEvalPreview = useMemo(() => {
    if (!editingDim) return null;
    const clean = editingDim.expression.trim().replace(/^=/, '');
    if (!clean) return null;
    return evaluateExpression(clean, activeLocalScope);
  }, [editingDim, activeLocalScope]);

  const passiveSketches = features.filter(
    (f): f is SketchFeature =>
      f.type === 'sketch' && !f.suppressed && f.id !== activeSketchId,
  );

  return (
    <group name="sketch-overlay-layer">
      {/* Passive 3D previews for non-active sketches */}
      {passiveSketches.map((sketch) => {
        const frame = getFrameForSketch(sketch);
        const isSel =
          selection?.kind === 'feature' && selection.featureId === sketch.id;
        return (
          <PassiveSketchPreview
            key={sketch.id}
            sketch={sketch}
            frame={frame}
            globalScope={globalScope}
            isSelected={isSel}
            onSelect={() => {
              if (!activeSketchId) {
                setSelection({ kind: 'feature', featureId: sketch.id });
              }
            }}
          />
        );
      })}

      {/* Active Interactive Sketch Plane */}
      {activeSketch && activeFrame && activeQuat && (
        <group position={activeFrame.origin} quaternion={activeQuat}>
          <mesh
            position={[0, 0, 0.06]}
            onPointerMove={handlePlanePointerMove}
            onPointerDown={handlePlanePointerDown}
            onPointerUp={handlePlanePointerUp}
            onContextMenu={(e) => {
              e.stopPropagation();
              e.nativeEvent.preventDefault();
              if (
                (sketchTool === 'spline' || sketchTool === 'bezier') &&
                draftPoints.length >= 2
              ) {
                addSketchEntity(activeSketch.id, {
                  id: createId('ent'),
                  kind: sketchTool === 'bezier' ? 'bezier' : 'spline',
                  points: draftPoints.map(([px, py]) => [
                    Number(px.toFixed(2)),
                    Number(py.toFixed(2)),
                  ]),
                  closed: false,
                });
              }
              setDraftPoints([]);
              setEditingDim(null);
              setDimFirstPick(null);
              setDimHoverAnchor(null);
            }}
          >
            <planeGeometry args={[2000, 2000]} />
            <meshBasicMaterial
              color="#0ea5e9"
              transparent
              opacity={0.035}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          <gridHelper
            args={[200, 40, '#2a4159', '#19222e']}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, 0.02]}
          />

          <lineSegments geometry={activeAxesGeom.u}>
            <lineBasicMaterial color="#ef4444" transparent opacity={0.65} />
          </lineSegments>
          <lineSegments geometry={activeAxesGeom.v}>
            <lineBasicMaterial color="#22c55e" transparent opacity={0.65} />
          </lineSegments>

          {/* Existing Sketch Entities */}
          {activeResolvedEntities.map((ent) => {
            const isDimHover = dimHover?.entity.id === ent.id;
            const isSel =
              selectedSketchEntityId === ent.id ||
              selectedSketchEntityIds.includes(ent.id);
            const color = isDimHover
              ? '#ec4899'
              : isSel
                ? '#facc15'
                : ent.construction
                  ? '#64748b'
                  : '#38bdf8';
            return ent.kind === 'point' ? (
              <mesh key={ent.id} position={[ent.x, ent.y, 0.16]}>
                <sphereGeometry args={[0.9, 12, 12]} />
                <meshBasicMaterial color={color} />
              </mesh>
            ) : (
              <EntityPolyline
                key={ent.id}
                entity={ent}
                color={color}
                zOffset={0.12}
              />
            );
          })}

          {/* Calibrated Reference Images */}
          {(activeSketch.referenceImages ?? []).map((img) => (
            <SketchImageOverlayPlane key={img.id} overlay={img} />
          ))}

          {/* Saved Sketch Constraint Glyph Badges (Show Constraints toggle) */}
          {showSketchConstraints &&
            (activeSketch.appliedConstraints ?? []).map((cst) => {
              const target = activeResolvedEntities.find(
                (e) => e.id === cst.entityIds[0],
              );
              if (!target) return null;
              const bx =
                target.kind === 'line'
                  ? (target.x1 + target.x2) / 2
                  : 'cx' in target
                    ? target.cx
                    : 'x' in target
                      ? target.x
                      : 0;
              const by =
                target.kind === 'line'
                  ? (target.y1 + target.y2) / 2
                  : 'cy' in target
                    ? target.cy
                    : 'y' in target
                      ? target.y
                      : 0;
              return (
                <Html key={cst.id} position={[bx, by + 2.2, 0.24]} center zIndexRange={[18, 0]}>
                  <span className="rounded bg-teal-600/90 px-1 py-0.5 text-[9px] font-bold text-white shadow">
                    {cst.label}
                  </span>
                </Html>
              );
            })}

          {/* Saved Smart Dimension Callouts & Leader Lines */}
          {(activeSketch.dimensions ?? []).map((dim) => {
            const vis = getDimensionVisualGeometry(dim, activeResolvedEntities);
            if (!vis) return null;
            const isFormula = Number.isNaN(Number(dim.expression));
            const evalRes = evaluateExpression(
              dim.expression.trim().replace(/^=/, ''),
              activeLocalScope,
            );
            const displayVal = 'value' in evalRes ? evalRes.value : dim.value;
            const isCurrentlyEditing = editingDim?.id === dim.id;

            return (
              <group key={dim.id}>
                <LeaderPolyline points={vis.leaderPoints} color="#ec4899" />
                {!isCurrentlyEditing && (
                  <Html
                    position={[vis.labelPos[0], vis.labelPos[1], 0.25]}
                    center
                    zIndexRange={[20, 0]}
                  >
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 rounded border border-pink-500/50 bg-[#15181e]/95 px-1.5 py-0.5 text-[10px] font-medium text-pink-200 shadow-md whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingDim({
                            id: dim.id,
                            entityId: dim.entityId,
                            entityBId: dim.entityBId,
                            anchorA: dim.anchorA,
                            anchorB: dim.anchorB,
                            kind: dim.kind,
                            expression: dim.expression,
                            labelPos: vis.labelPos,
                            isNew: false,
                          });
                        }}
                        title="Click to edit Smart Dimension or formula"
                        className="cursor-pointer hover:text-white tabular-nums"
                      >
                        {vis.prefix}
                        {isFormula && showSketchExpressions ? (
                          <span className="font-mono text-amber-300">
                            {dim.expression} = {displayVal.toFixed(1)}
                          </span>
                        ) : (
                          <span>{displayVal.toFixed(1)} mm</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSketchDimension(activeSketch.id, dim.id);
                        }}
                        title="Delete dimension"
                        className="ml-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </Html>
                )}
              </group>
            );
          })}

          {/* Inline Smart Dimension Input Box */}
          {editingDim && (
            <Html
              position={[editingDim.labelPos[0], editingDim.labelPos[1], 0.35]}
              center
              zIndexRange={[40, 10]}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitEditingDim();
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 rounded-md border border-pink-400 bg-[#15181e] p-1.5 text-[11px] shadow-2xl"
              >
                <span className="text-[10px] font-semibold uppercase text-pink-300">
                  {editingDim.kind === 'circle-diameter'
                    ? 'Ø'
                    : editingDim.kind === 'circle-radius'
                      ? 'R'
                      : editingDim.kind === 'distance-x'
                        ? 'ΔX'
                        : editingDim.kind === 'distance-y'
                          ? 'ΔY'
                          : editingDim.kind === 'point-distance'
                            ? 'Dist'
                            : 'Dim'}
                </span>
                {isInterEntityDimensionKind(editingDim.kind) &&
                  editingDim.entityBId && (
                    <div className="flex items-center gap-0.5">
                      {(
                        [
                          { id: 'point-distance', label: 'Dist' },
                          { id: 'distance-x', label: 'ΔX' },
                          { id: 'distance-y', label: 'ΔY' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            const entA =
                              editingDim.entityId === '__origin__'
                                ? null
                                : activeResolvedEntities.find(
                                    (e) => e.id === editingDim.entityId,
                                  ) ?? null;
                            const entB =
                              activeResolvedEntities.find(
                                (e) => e.id === editingDim.entityBId,
                              ) ?? null;
                            const ptA =
                              editingDim.entityId === '__origin__'
                                ? ([0, 0] as [number, number])
                                : getEntityAnchorPoint(
                                    entA,
                                    editingDim.anchorA ?? 'center',
                                  );
                            const ptB = getEntityAnchorPoint(
                              entB,
                              editingDim.anchorB ?? 'center',
                            );
                            let nextExpr = editingDim.expression;
                            if (ptA && ptB && !Number.isNaN(Number(editingDim.expression))) {
                              const dx = Math.abs(ptB[0] - ptA[0]);
                              const dy = Math.abs(ptB[1] - ptA[1]);
                              const nextVal =
                                mode.id === 'distance-x'
                                  ? dx
                                  : mode.id === 'distance-y'
                                    ? dy
                                    : Math.hypot(dx, dy);
                              nextExpr = String(Number(nextVal.toFixed(2)));
                            }
                            setEditingDim({
                              ...editingDim,
                              kind: mode.id,
                              expression: nextExpr,
                            });
                          }}
                          className={`rounded border px-1 py-0.5 text-[9px] font-semibold cursor-pointer ${
                            editingDim.kind === mode.id
                              ? 'border-pink-400 bg-pink-600/35 text-white'
                              : 'border-[#2a303c] bg-[#0f1115] text-slate-400 hover:text-white'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  )}
                {(editingDim.kind === 'circle-diameter' ||
                  editingDim.kind === 'circle-radius') && (
                  <button
                    type="button"
                    title="Toggle Diameter / Radius"
                    onClick={() => {
                      const nextKind: SketchDimensionKind =
                        editingDim.kind === 'circle-diameter'
                          ? 'circle-radius'
                          : 'circle-diameter';
                      const num = Number(editingDim.expression);
                      const nextExpr =
                        Number.isFinite(num) && num > 0
                          ? String(
                              Number(
                                (nextKind === 'circle-radius'
                                  ? num / 2
                                  : num * 2
                                ).toFixed(2),
                              ),
                            )
                          : editingDim.expression;
                      setEditingDim({
                        ...editingDim,
                        kind: nextKind,
                        expression: nextExpr,
                      });
                    }}
                    className="rounded border border-pink-500/40 bg-[#0f1115] px-1 py-0.5 text-[10px] font-semibold text-pink-200 hover:bg-pink-600/30 cursor-pointer"
                  >
                    Ø/R
                  </button>
                )}
                <input
                  ref={dimInputRef}
                  autoFocus
                  type="text"
                  value={editingDim.expression}
                  placeholder="e.g. 40 or plate_w / 2"
                  onChange={(e) =>
                    setEditingDim({
                      ...editingDim,
                      expression: e.target.value,
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setEditingDim(null);
                    }
                  }}
                  className="w-28 rounded border border-[#2a303c] bg-[#0f1115] px-1.5 py-0.5 font-mono text-[11px] text-white outline-none focus:border-pink-400"
                />
                {editingEvalPreview && 'value' in editingEvalPreview && (
                  <span className="text-[10px] text-emerald-300 tabular-nums whitespace-nowrap">
                    = {editingEvalPreview.value.toFixed(1)} mm
                  </span>
                )}
                {editingEvalPreview && 'error' in editingEvalPreview && (
                  <span className="text-[10px] text-rose-400">err</span>
                )}
                <button
                  type="submit"
                  className="rounded bg-pink-600/35 px-2 py-0.5 text-[10px] font-semibold text-pink-100 hover:bg-pink-600/55 cursor-pointer"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDim(null);
                    setDimFirstPick(null);
                  }}
                  className="rounded px-1 py-0.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  ×
                </button>
              </form>
            </Html>
          )}

          {/* 2-Click Smart Dimension First Anchor & Rubber-Band Preview */}
          {sketchTool === 'dimension' && dimFirstPick && (
            <group>
              <mesh position={[dimFirstPick.point[0], dimFirstPick.point[1], 0.24]}>
                <circleGeometry args={[1.6, 20]} />
                <meshBasicMaterial color="#ec4899" side={THREE.DoubleSide} />
              </mesh>
              {dimHoverAnchor &&
                dimHoverAnchor.entityId !== dimFirstPick.entityId && (
                  <>
                    <mesh
                      position={[
                        dimHoverAnchor.point[0],
                        dimHoverAnchor.point[1],
                        0.24,
                      ]}
                    >
                      <ringGeometry args={[1.2, 2.0, 20]} />
                      <meshBasicMaterial color="#f472b6" side={THREE.DoubleSide} />
                    </mesh>
                    <LeaderPolyline
                      points={[dimFirstPick.point, dimHoverAnchor.point]}
                      color="#f472b6"
                    />
                  </>
                )}
            </group>
          )}

          {/* Live Drawing Rubber-band Preview */}
          {previewResult.entity && (
            <EntityPolyline
              entity={previewResult.entity}
              color="#fbbf24"
              zOffset={0.16}
            />
          )}

          {/* Snap / Cursor Reticle */}
          {cursor && (
            <mesh position={[cursor.u, cursor.v, 0.2]}>
              <ringGeometry args={[0.9, 1.4, 20]} />
              <meshBasicMaterial
                color={
                  sketchTool === 'dimension'
                    ? '#ec4899'
                    : cursor.snapKind === 'origin' || cursor.snapKind === 'vertex'
                      ? '#34d399'
                      : '#f59e0b'
                }
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

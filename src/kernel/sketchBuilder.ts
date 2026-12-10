import {
  assembleWire,
  CompoundSketch,
  draw,
  drawCircle,
  drawEllipse,
  drawPointsInterpolation,
  drawPolysides,
  drawRectangle,
  drawRoundedRectangle,
  genericSweep,
  isShape3D,
  loft,
  makeCompound,
  makeLine,
  makeThreePointArc,
  Plane,
  Sketch,
  Sketches,
  type Drawing,
  type Edge,
  type Shape3D,
  type Wire,
} from 'replicad';
import {
  computeArcFromThreePoints,
  plane2DToWorld,
  resolveSketchEntitiesWithDimensions,
  sampleEntityPoints2D,
} from '../sketch/planeMath';
import type {
  GlobalVariable,
  RevolveAxisKind,
  SketchArcEntity,
  SketchFeature,
  SketchLineEntity,
  SketchPlaneFrame,
} from '../types/cad';

const MIN_SKETCH_DIM_MM = 0.1;
const SNAP_EPS = 1e-3;

interface ChainEdge {
  id: string;
  entity: SketchLineEntity | SketchArcEntity;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  used: boolean;
}

function pointKey(x: number, y: number): string {
  return `${Math.round(x / SNAP_EPS)},${Math.round(y / SNAP_EPS)}`;
}

function pointsClose(ax: number, ay: number, bx: number, by: number): boolean {
  return Math.hypot(ax - bx, ay - by) <= SNAP_EPS;
}

function extractClosedChainDrawings(
  segments: Array<SketchLineEntity | SketchArcEntity>,
  sketchName: string,
  warnings: string[],
): Drawing[] {
  if (segments.length === 0) return [];

  const edges: ChainEdge[] = segments
    .filter((ent) => !pointsClose(ent.x1, ent.y1, ent.x2, ent.y2))
    .map((ent) => ({
      id: ent.id,
      entity: ent,
      ax: ent.x1,
      ay: ent.y1,
      bx: ent.x2,
      by: ent.y2,
      used: false,
    }));

  const drawings: Drawing[] = [];
  let hasOpenSegments = false;

  for (let i = 0; i < edges.length; i++) {
    if (edges[i].used) continue;
    edges[i].used = true;

    const orderedSteps: Array<{
      entity: SketchLineEntity | SketchArcEntity;
      forward: boolean;
    }> = [{ entity: edges[i].entity, forward: true }];

    const startKey = pointKey(edges[i].ax, edges[i].ay);
    let currX = edges[i].bx;
    let currY = edges[i].by;
    let closed = false;

    for (let guard = 0; guard < edges.length; guard++) {
      if (pointKey(currX, currY) === startKey && orderedSteps.length >= 2) {
        closed = true;
        break;
      }

      const currKey = pointKey(currX, currY);
      const nextIdx = edges.findIndex(
        (e) =>
          !e.used &&
          (pointKey(e.ax, e.ay) === currKey ||
            pointKey(e.bx, e.by) === currKey),
      );

      if (nextIdx === -1) break;
      const nextEdge = edges[nextIdx];
      nextEdge.used = true;

      if (pointKey(nextEdge.ax, nextEdge.ay) === currKey) {
        orderedSteps.push({ entity: nextEdge.entity, forward: true });
        currX = nextEdge.bx;
        currY = nextEdge.by;
      } else {
        orderedSteps.push({ entity: nextEdge.entity, forward: false });
        currX = nextEdge.ax;
        currY = nextEdge.ay;
      }

      if (pointKey(currX, currY) === startKey && orderedSteps.length >= 2) {
        closed = true;
        break;
      }
    }

    if (!closed) {
      hasOpenSegments = true;
      continue;
    }

    const first = orderedSteps[0];
    const startX = first.forward ? first.entity.x1 : first.entity.x2;
    const startY = first.forward ? first.entity.y1 : first.entity.y2;

    const pen = draw([startX, startY]);
    for (let s = 0; s < orderedSteps.length; s++) {
      const step = orderedSteps[s];
      const isLast = s === orderedSteps.length - 1;
      const endX = step.forward ? step.entity.x2 : step.entity.x1;
      const endY = step.forward ? step.entity.y2 : step.entity.y1;

      if (step.entity.kind === 'arc') {
        const arcValid = computeArcFromThreePoints(
          step.entity.x1,
          step.entity.y1,
          step.entity.mx,
          step.entity.my,
          step.entity.x2,
          step.entity.y2,
        );
        if (arcValid) {
          pen.threePointsArcTo([endX, endY], [step.entity.mx, step.entity.my]);
          continue;
        }
      }

      if (!isLast) {
        pen.lineTo([endX, endY]);
      }
    }

    try {
      drawings.push(pen.close());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(`Sketch "${sketchName}": failed to close loop (${msg}).`);
    }
  }

  if (hasOpenSegments) {
    warnings.push(
      `Sketch "${sketchName}" has open line/arc segments that were skipped during extrusion.`,
    );
  }

  return drawings;
}

function getDrawingBBoxArea(d: Drawing): {
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  // Drawing.boundingBox returns a cached BoundingBox2d on the inner Blueprint; do not delete it.
  const [[minX, minY], [maxX, maxY]] = d.boundingBox.bounds;
  return {
    area: Math.max(0, maxX - minX) * Math.max(0, maxY - minY),
    minX,
    minY,
    maxX,
    maxY,
  };
}

function mergeNestedHoles(rawDrawings: Drawing[]): Drawing[] {
  if (rawDrawings.length <= 1) return rawDrawings;

  const items = rawDrawings
    .map((drawing) => ({
      drawing,
      box: getDrawingBBoxArea(drawing),
      consumed: false,
    }))
    .sort((a, b) => b.box.area - a.box.area);

  for (let i = 0; i < items.length; i++) {
    if (items[i].consumed) continue;
    const outer = items[i];

    for (let j = i + 1; j < items.length; j++) {
      const inner = items[j];
      if (inner.consumed) continue;

      const strictlyInside =
        inner.box.minX > outer.box.minX + 1e-4 &&
        inner.box.maxX < outer.box.maxX - 1e-4 &&
        inner.box.minY > outer.box.minY + 1e-4 &&
        inner.box.maxY < outer.box.maxY - 1e-4;

      if (strictlyInside) {
        try {
          outer.drawing = outer.drawing.cut(inner.drawing);
          inner.consumed = true;
        } catch {
          // Keep independent profile if 2D cut fails
        }
      }
    }
  }

  return items.filter((item) => !item.consumed).map((item) => item.drawing);
}

/**
 * Converts a SketchFeature's closed 2D profiles into replicad Drawings,
 * resolving dimensional variables and subtracting nested inner loops as holes.
 */
export function buildSketchDrawings(
  sketch: SketchFeature,
  warnings: string[],
  globalVariables: GlobalVariable[] = [],
  globalScope: Record<string, number> = {},
): Drawing[] {
  const drawings: Drawing[] = [];
  const openChainSegments: Array<SketchLineEntity | SketchArcEntity> = [];
  const mergedScope: Record<string, number> = { ...globalScope };
  for (const gv of globalVariables) {
    if (!gv.error && gv.name.trim()) {
      mergedScope[gv.name.trim()] = gv.value;
    }
  }

  const resolvedEntities = resolveSketchEntitiesWithDimensions(
    sketch,
    mergedScope,
  );

  for (const entity of resolvedEntities) {
    if (entity.construction) continue;

    if (entity.kind === 'point') {
      continue;
    } else if (entity.kind === 'rectangle') {
      const w = Math.max(MIN_SKETCH_DIM_MM, entity.width);
      const h = Math.max(MIN_SKETCH_DIM_MM, entity.height);
      const ch = Math.max(
        0,
        Math.min(entity.cornerChamfer ?? 0, w / 2 - 0.05, h / 2 - 0.05),
      );
      const cr = Math.max(
        0,
        Math.min(entity.cornerRadius ?? 0, w / 2 - 0.05, h / 2 - 0.05),
      );
      let rect =
        ch > 0.05
          ? draw([-w / 2 + ch, -h / 2])
              .lineTo([w / 2 - ch, -h / 2])
              .lineTo([w / 2, -h / 2 + ch])
              .lineTo([w / 2, h / 2 - ch])
              .lineTo([w / 2 - ch, h / 2])
              .lineTo([-w / 2 + ch, h / 2])
              .lineTo([-w / 2, h / 2 - ch])
              .lineTo([-w / 2, -h / 2 + ch])
              .close()
          : cr > 0.05
            ? drawRoundedRectangle(w, h, cr)
            : drawRectangle(w, h);
      if (entity.rotationDeg && Math.abs(entity.rotationDeg) > 1e-6) {
        rect = rect.rotate(entity.rotationDeg);
      }
      drawings.push(rect.translate([entity.cx, entity.cy]));
    } else if (entity.kind === 'spline' || entity.kind === 'bezier') {
      if (entity.closed && entity.points.length >= 3) {
        try {
          if (entity.kind === 'spline') {
            drawings.push(
              drawPointsInterpolation(entity.points, undefined, {
                closeShape: true,
              }),
            );
          } else {
            const pts = sampleEntityPoints2D(entity, 36);
            const pen = draw(pts[0]);
            for (let i = 1; i < pts.length - 1; i++) pen.lineTo(pts[i]);
            drawings.push(pen.close());
          }
        } catch (err) {
          const pts = sampleEntityPoints2D(entity, 36);
          if (pts.length >= 3) {
            const pen = draw(pts[0]);
            for (let i = 1; i < pts.length - 1; i++) pen.lineTo(pts[i]);
            drawings.push(pen.close());
          } else {
            warnings.push(`Curve skipped: ${String(err)}`);
          }
        }
      }
    } else if (entity.kind === 'text') {
      const label = entity.text || 'TEXT';
      const h = Math.max(2, entity.fontSize);
      const w = Math.max(h * 0.6, label.length * h * 0.62);
      let rect = drawRectangle(w, h).translate([w / 2, h / 2]);
      if (entity.rotationDeg && Math.abs(entity.rotationDeg) > 1e-6) {
        rect = rect.rotate(entity.rotationDeg);
      }
      drawings.push(rect.translate([entity.x, entity.y]));
    } else if (entity.kind === 'circle') {
      const r = Math.max(MIN_SKETCH_DIM_MM, entity.radius);
      const circle = drawCircle(r).translate([entity.cx, entity.cy]);
      drawings.push(circle);
    } else if (entity.kind === 'polygon') {
      const r = Math.max(MIN_SKETCH_DIM_MM, entity.radius);
      const sides = Math.max(3, Math.min(24, Math.round(entity.sides)));
      const effectiveR = entity.circumscribed
        ? r / Math.cos(Math.PI / sides)
        : r;
      let poly = drawPolysides(effectiveR, sides);
      if (entity.rotationDeg && Math.abs(entity.rotationDeg) > 1e-6) {
        poly = poly.rotate(entity.rotationDeg);
      }
      drawings.push(poly.translate([entity.cx, entity.cy]));
    } else if (entity.kind === 'ellipse') {
      const rx = Math.max(MIN_SKETCH_DIM_MM, entity.rx);
      const ry = Math.max(MIN_SKETCH_DIM_MM, entity.ry);
      let ell = drawEllipse(rx, ry);
      if (entity.rotationDeg && Math.abs(entity.rotationDeg) > 1e-6) {
        ell = ell.rotate(entity.rotationDeg);
      }
      drawings.push(ell.translate([entity.cx, entity.cy]));
    } else if (entity.kind === 'slot') {
      const w = Math.max(MIN_SKETCH_DIM_MM * 2, entity.width);
      const dx = entity.x2 - entity.x1;
      const dy = entity.y2 - entity.y1;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) {
        drawings.push(drawCircle(w / 2).translate([entity.x1, entity.y1]));
      } else {
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const r = Math.min(w / 2 - 1e-4, w * 0.499);
        const cx = (entity.x1 + entity.x2) / 2;
        const cy = (entity.y1 + entity.y2) / 2;
        const slot = drawRoundedRectangle(len + w, w, r)
          .rotate(angleDeg)
          .translate([cx, cy]);
        drawings.push(slot);
      }
    } else if (entity.kind === 'line' || entity.kind === 'arc') {
      openChainSegments.push(entity);
    }
  }

  const chainDrawings = extractClosedChainDrawings(
    openChainSegments,
    sketch.name,
    warnings,
  );
  drawings.push(...chainDrawings);

  return mergeNestedHoles(drawings);
}

export function createReplicadPlane(frame: SketchPlaneFrame): Plane {
  return new Plane(frame.origin, frame.xDir, frame.normal);
}

export interface ExtrudeSketchOptions {
  depth: number;
  symmetric: boolean;
  reverseDirection: boolean;
  startNormalOffset?: number;
  draftAngleDeg?: number;
  twistAngleDeg?: number;
}

function combineShapesIntoSolid(shapes: Shape3D[]): Shape3D | null {
  if (shapes.length === 0) return null;
  if (shapes.length === 1) return shapes[0];

  let acc = shapes[0];
  for (let i = 1; i < shapes.length; i++) {
    try {
      const fused = acc.fuse(shapes[i]);
      acc.delete();
      shapes[i].delete();
      acc = fused;
    } catch {
      const remaining = [acc, ...shapes.slice(i)];
      return makeCompound(remaining) as Shape3D;
    }
  }
  return acc;
}

export function extrudeSketchDrawings(
  drawings: Drawing[],
  frame: SketchPlaneFrame,
  options: ExtrudeSketchOptions,
): Shape3D | null {
  if (drawings.length === 0) return null;

  const depth = Math.max(MIN_SKETCH_DIM_MM, options.depth);
  const sign = options.reverseDirection ? -1 : 1;
  const startOffset = options.startNormalOffset ?? 0;

  const shiftedOrigin: [number, number, number] = [
    frame.origin[0] + frame.normal[0] * startOffset,
    frame.origin[1] + frame.normal[1] * startOffset,
    frame.origin[2] + frame.normal[2] * startOffset,
  ];

  const plane = createReplicadPlane({ ...frame, origin: shiftedOrigin });
  const shapes: Shape3D[] = [];
  const draftDeg = options.draftAngleDeg ?? 0;
  const twistDeg = options.twistAngleDeg ?? 0;
  const hasDraft = Math.abs(draftDeg) > 0.05;
  const endFactor = hasDraft
    ? Math.max(0.05, 1 - Math.tan((draftDeg * Math.PI) / 180) * 0.5)
    : undefined;

  try {
    for (const drawing of drawings) {
      const sketched = drawing.sketchOnPlane(plane);
      const extruded = sketched.extrude(depth * sign, {
        ...(Math.abs(twistDeg) > 0.05 ? { twistAngle: twistDeg } : {}),
      });
      if (!isShape3D(extruded)) continue;

      let finalShape: Shape3D = extruded;
      if (hasDraft) {
        try {
          const drafted = finalShape.draft(
            draftDeg * sign,
            (f) =>
              f
                .not((ff) => ff.inPlane(plane, 0))
                .not((ff) => ff.inPlane(plane, depth * sign)),
            plane,
          );
          finalShape.delete();
          finalShape = drafted;
        } catch {
          // Fallback cleanly via tapered linear extrusion profile if OCCT draft fails
          try {
            finalShape.delete();
            const resketch = drawing.sketchOnPlane(plane);
            const tapered = resketch.extrude(depth * sign, {
              extrusionProfile: {
                profile: 'linear',
                endFactor: endFactor ?? 1,
              },
            });
            if (isShape3D(tapered)) {
              finalShape = tapered;
            }
          } catch {
            // Skip fallback failure
          }
        }
      }

      if (options.symmetric) {
        const halfShift = -(depth * sign) / 2;
        const translated = finalShape.translate([
          frame.normal[0] * halfShift,
          frame.normal[1] * halfShift,
          frame.normal[2] * halfShift,
        ]);
        finalShape.delete();
        finalShape = translated;
      }

      shapes.push(finalShape);
    }
  } finally {
    plane.delete();
  }

  return combineShapesIntoSolid(shapes);
}

export interface RevolveSketchOptions {
  axis: RevolveAxisKind;
  axisOffsetMm: number;
  angleDeg: number;
}

export function revolveSketchDrawings(
  drawings: Drawing[],
  frame: SketchPlaneFrame,
  options: RevolveSketchOptions,
): Shape3D | null {
  if (drawings.length === 0) return null;

  const angle = Math.max(1, Math.min(360, options.angleDeg || 360));
  const plane = createReplicadPlane(frame);
  const shapes: Shape3D[] = [];

  let axisDir: [number, number, number];
  let offsetDir: [number, number, number];
  if (options.axis === 'U') {
    axisDir = frame.xDir;
    offsetDir = frame.yDir;
  } else if (options.axis === 'V') {
    axisDir = frame.yDir;
    offsetDir = frame.xDir;
  } else if (options.axis === 'X') {
    axisDir = [1, 0, 0];
    offsetDir = [0, 1, 0];
  } else if (options.axis === 'Y') {
    axisDir = [0, 1, 0];
    offsetDir = [1, 0, 0];
  } else {
    axisDir = [0, 0, 1];
    offsetDir = [1, 0, 0];
  }

  const originPoint: [number, number, number] = [
    frame.origin[0] + offsetDir[0] * options.axisOffsetMm,
    frame.origin[1] + offsetDir[1] * options.axisOffsetMm,
    frame.origin[2] + offsetDir[2] * options.axisOffsetMm,
  ];

  try {
    for (const drawing of drawings) {
      const sketched = drawing.sketchOnPlane(plane);
      const revolved = sketched.revolve(axisDir, {
        origin: originPoint,
        angle,
      });
      if (isShape3D(revolved)) {
        shapes.push(revolved);
      }
    }
  } finally {
    plane.delete();
  }

  return combineShapesIntoSolid(shapes);
}

function extractSketchesFromDrawing(drawing: Drawing, plane: Plane): Sketch[] {
  const sk = drawing.sketchOnPlane(plane);
  const out: Sketch[] = [];
  if (sk instanceof Sketch) {
    out.push(sk);
  } else if (sk instanceof CompoundSketch) {
    out.push(sk.outerSketch);
    for (const inner of sk.innerSketches) {
      inner.delete();
    }
  } else if (sk instanceof Sketches) {
    for (const child of sk.sketches) {
      if (child instanceof Sketch) {
        out.push(child);
      } else if (child instanceof CompoundSketch) {
        out.push(child.outerSketch);
        for (const inner of child.innerSketches) {
          inner.delete();
        }
      }
    }
  }
  return out;
}

export function loftSketchEntries(
  entries: Array<{ drawings: Drawing[]; frame: SketchPlaneFrame }>,
  ruled: boolean,
): Shape3D | null {
  if (entries.length < 2) return null;

  const planes = entries.map((e) => createReplicadPlane(e.frame));
  const wires: Wire[] = [];
  const holders: Array<{ delete: () => void }> = [];

  try {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.drawings.length === 0) return null;
      const skList = extractSketchesFromDrawing(entry.drawings[0], planes[i]);
      if (skList.length === 0) return null;
      wires.push(skList[0].wire);
      holders.push(...skList);
    }

    if (wires.length < 2) return null;
    const lofted = loft(wires, { ruled });
    return isShape3D(lofted) ? lofted : null;
  } finally {
    for (const h of holders) {
      try {
        h.delete();
      } catch {
        // Ignore already consumed
      }
    }
    for (const p of planes) {
      p.delete();
    }
  }
}

export function buildOpenOrClosedPathWire(
  sketch: SketchFeature,
  frame: SketchPlaneFrame,
  globalVariables: GlobalVariable[],
  globalScope: Record<string, number>,
  warnings: string[],
): Wire | null {
  const mergedScope: Record<string, number> = { ...globalScope };
  for (const gv of globalVariables) {
    if (!gv.error && gv.name.trim()) {
      mergedScope[gv.name.trim()] = gv.value;
    }
  }

  const resolved = resolveSketchEntitiesWithDimensions(sketch, mergedScope);
  const active = resolved.filter((e) => !e.construction);
  if (active.length === 0) return null;

  const lineOrArcs = active.filter(
    (e): e is SketchLineEntity | SketchArcEntity =>
      e.kind === 'line' || e.kind === 'arc',
  );

  if (lineOrArcs.length > 0) {
    const edges: Edge[] = [];
    try {
      for (const seg of lineOrArcs) {
        if (pointsClose(seg.x1, seg.y1, seg.x2, seg.y2)) continue;
        const p1 = plane2DToWorld(frame, seg.x1, seg.y1);
        const p2 = plane2DToWorld(frame, seg.x2, seg.y2);
        if (seg.kind === 'arc') {
          const arcValid = computeArcFromThreePoints(
            seg.x1,
            seg.y1,
            seg.mx,
            seg.my,
            seg.x2,
            seg.y2,
          );
          if (arcValid) {
            const pm = plane2DToWorld(frame, seg.mx, seg.my);
            edges.push(makeThreePointArc(p1, pm, p2));
            continue;
          }
        }
        edges.push(makeLine(p1, p2));
      }
      if (edges.length > 0) {
        return assembleWire(edges);
      }
    } finally {
      for (const edge of edges) {
        edge.delete();
      }
    }
  }

  const openCurveEnt = active.find(
    (e) =>
      e.kind === 'spline' ||
      e.kind === 'bezier' ||
      e.kind === 'conic' ||
      e.kind === 'elliptical-arc',
  );
  if (openCurveEnt) {
    const pts = sampleEntityPoints2D(openCurveEnt, 32);
    const edges: Edge[] = [];
    try {
      for (let i = 0; i < pts.length - 1; i++) {
        if (pointsClose(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])) {
          continue;
        }
        edges.push(
          makeLine(
            plane2DToWorld(frame, pts[i][0], pts[i][1]),
            plane2DToWorld(frame, pts[i + 1][0], pts[i + 1][1]),
          ),
        );
      }
      if (edges.length > 0) return assembleWire(edges);
    } finally {
      for (const edge of edges) edge.delete();
    }
  }

  // Fallback to closed drawings (e.g. rectangle/circle/slot as closed sweep rail)
  const drawings = buildSketchDrawings(sketch, warnings, globalVariables, globalScope);
  if (drawings.length > 0) {
    const plane = createReplicadPlane(frame);
    try {
      const skList = extractSketchesFromDrawing(drawings[0], plane);
      if (skList.length > 0) {
        const w = skList[0].wire.clone();
        for (const h of skList) h.delete();
        return w;
      }
    } finally {
      plane.delete();
    }
  }
  return null;
}

export function sweepSketchAlongPath(
  profileDrawings: Drawing[],
  profileFrame: SketchPlaneFrame,
  pathSketch: SketchFeature,
  pathFrame: SketchPlaneFrame,
  globalVariables: GlobalVariable[],
  globalScope: Record<string, number>,
  frenet: boolean,
  warnings: string[],
): Shape3D | null {
  if (profileDrawings.length === 0) return null;

  const pathWire = buildOpenOrClosedPathWire(
    pathSketch,
    pathFrame,
    globalVariables,
    globalScope,
    warnings,
  );
  if (!pathWire) {
    warnings.push(
      `Sweep path sketch "${pathSketch.name}" has no valid path edges.`,
    );
    return null;
  }

  const profilePlane = createReplicadPlane(profileFrame);
  const shapes: Shape3D[] = [];
  try {
    for (const drawing of profileDrawings) {
      const skList = extractSketchesFromDrawing(drawing, profilePlane);
      try {
        for (const sk of skList) {
          const swept = genericSweep(
            sk.wire,
            pathWire,
            { frenet, transitionMode: 'round' },
            false,
          );
          if (isShape3D(swept)) {
            shapes.push(swept);
          }
        }
      } finally {
        for (const h of skList) h.delete();
      }
    }
  } finally {
    profilePlane.delete();
    pathWire.delete();
  }

  return combineShapesIntoSolid(shapes);
}

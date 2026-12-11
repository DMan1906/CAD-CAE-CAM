import {
  assembleWire,
  basicFaceExtrusion,
  bottomMost,
  cast,
  draw,
  drawCircle,
  drawPolysides,
  drawRectangle,
  genericSweep,
  getOC,
  loft,
  makeBaseBox,
  makeBezierCurve,
  makeBSplineApproximation,
  makeCompound,
  makeCylinder,
  makeHelix,
  makeLine,
  makeOffset,
  measureArea,
  measureVolume,
  Plane,
  Sketch,
  topMost,
  Vector,
  type Edge,
  type Face,
  type Point,
  type Shape3D,
} from 'replicad';
import type {
  AssemblyPartId,
  InterferencePair,
  LibraryPartId,
  Matrix4Tuple,
} from '../assembly/types';
import {
  buildOrthonormalFrame,
  computePlaneFeatureFrame,
  getOriginPlaneFrame,
  plane2DToWorld,
  resolveSketchEntitiesWithDimensions,
  sampleEntityPoints2D,
} from '../sketch/planeMath';
import {
  evaluateExpression,
  evaluateGlobalVariables,
} from '../utils/expressionEval';
import type {
  AxisId,
  BodySummary,
  BoxFeature,
  ChamferFeature,
  ConstructionPlaneInfo,
  CylinderAxisInfo,
  CylinderFeature,
  EdgeInfo,
  EdgeSelectionMode,
  FaceInfo,
  FeatureNode,
  FilletFeature,
  GlobalVariable,
  OffsetPlaneFeature,
  OriginPlaneId,
  SketchFeature,
  SketchPlaneFrame,
  SketchPlaneRef,
} from '../types/cad';
import type {
  MeshTessellationOptions,
  SerializedBodyMesh,
} from './protocol';
import {
  buildOpenOrClosedPathWire,
  buildSketchDrawings,
  createReplicadPlane,
  extrudeSketchDrawings,
  loftSketchEntries,
  revolveSketchDrawings,
  sweepSketchAlongPath,
} from './sketchBuilder';

export interface FeatureOwnerRef {
  id: string;
  name: string;
  order: number;
}

export interface BodyProvenance {
  faceOwnersByHash: Map<number, FeatureOwnerRef>;
  planeSigs: Array<{
    normal: [number, number, number];
    d: number;
    owner: FeatureOwnerRef;
  }>;
  cylSigs: Array<{
    origin: [number, number, number];
    dir: [number, number, number];
    radius: number;
    owner: FeatureOwnerRef;
  }>;
  lastOwner?: FeatureOwnerRef;
}

export interface ActiveBodyRecord {
  id: string;
  name: string;
  color: string;
  shape: Shape3D;
  provenance?: BodyProvenance;
}

export interface EvaluationResult {
  solids: ActiveBodyRecord[];
  bodies: SerializedBodyMesh[];
  resolvedSketchFrames: Record<string, SketchPlaneFrame>;
  constructionPlanes: ConstructionPlaneInfo[];
  warnings: string[];
}

const DEFAULT_BODY_COLORS = [
  '#8fa3bf',
  '#7c98b3',
  '#94a3b8',
  '#7aa2c4',
  '#8b9bb4',
];

const MIN_DIMENSION_MM = 0.1;

function formatKernelError(err: unknown): string {
  if (err instanceof Error) return err.message;
  const raw = String(err);
  if (raw === '[object WebAssembly.Exception]') {
    return 'OpenCascade kernel rejected geometry (check radius/distance bounds)';
  }
  return raw;
}

function clampDimension(
  value: number,
  label: string,
  featureName: string,
  warnings: string[],
): number {
  if (!Number.isFinite(value) || value < MIN_DIMENSION_MM) {
    warnings.push(
      `${featureName}: ${label} clamped to ${MIN_DIMENSION_MM} mm (was ${value}).`,
    );
    return MIN_DIMENSION_MM;
  }
  return value;
}

function resolveParam(
  feature: FeatureNode,
  key: string,
  fallback: number,
  scope: Record<string, number>,
  warnings: string[],
): number {
  const expr = feature.paramBindings?.[key]?.trim();
  if (!expr) return fallback;
  const res = evaluateExpression(expr, scope);
  if ('error' in res) {
    warnings.push(
      `${feature.name}.${key} formula "${expr}" failed (${res.error}); using ${fallback}.`,
    );
    return fallback;
  }
  return res.value;
}

function getAxisDirection(axis: AxisId): [number, number, number] {
  switch (axis) {
    case 'X':
      return [1, 0, 0];
    case 'Y':
      return [0, 1, 0];
    case 'Z':
    default:
      return [0, 0, 1];
  }
}

function buildBoxShape(
  feature: BoxFeature,
  scope: Record<string, number>,
  warnings: string[],
): Shape3D {
  const width = clampDimension(
    resolveParam(feature, 'width', feature.width, scope, warnings),
    'width',
    feature.name,
    warnings,
  );
  const depth = clampDimension(
    resolveParam(feature, 'depth', feature.depth, scope, warnings),
    'depth',
    feature.name,
    warnings,
  );
  const height = clampDimension(
    resolveParam(feature, 'height', feature.height, scope, warnings),
    'height',
    feature.name,
    warnings,
  );
  const offsetX = resolveParam(
    feature,
    'offsetX',
    feature.offsetX,
    scope,
    warnings,
  );
  const offsetY = resolveParam(
    feature,
    'offsetY',
    feature.offsetY,
    scope,
    warnings,
  );
  const offsetZ = resolveParam(
    feature,
    'offsetZ',
    feature.offsetZ,
    scope,
    warnings,
  );

  let shape = makeBaseBox(width, depth, height);
  const shiftZ = feature.centered ? -height / 2 : 0;
  const dx = offsetX;
  const dy = offsetY;
  const dz = offsetZ + shiftZ;

  if (dx !== 0 || dy !== 0 || dz !== 0) {
    const translated = shape.translate([dx, dy, dz]);
    shape.delete();
    shape = translated;
  }

  return shape;
}

function buildCylinderShape(
  feature: CylinderFeature,
  scope: Record<string, number>,
  warnings: string[],
): Shape3D {
  const radius = clampDimension(
    resolveParam(feature, 'radius', feature.radius, scope, warnings),
    'radius',
    feature.name,
    warnings,
  );
  const height = clampDimension(
    resolveParam(feature, 'height', feature.height, scope, warnings),
    'height',
    feature.name,
    warnings,
  );
  const offsetX = resolveParam(
    feature,
    'offsetX',
    feature.offsetX,
    scope,
    warnings,
  );
  const offsetY = resolveParam(
    feature,
    'offsetY',
    feature.offsetY,
    scope,
    warnings,
  );
  const offsetZ = resolveParam(
    feature,
    'offsetZ',
    feature.offsetZ,
    scope,
    warnings,
  );
  const direction = getAxisDirection(feature.axis);

  const half = feature.centered ? -height / 2 : 0;
  const location: Point = [
    offsetX + (feature.axis === 'X' ? half : 0),
    offsetY + (feature.axis === 'Y' ? half : 0),
    offsetZ + (feature.axis === 'Z' ? half : 0),
  ];

  return makeCylinder(radius, height, location, direction);
}

function createEmptyProvenance(): BodyProvenance {
  return {
    faceOwnersByHash: new Map(),
    planeSigs: [],
    cylSigs: [],
  };
}

function pointToLineDist(
  p: [number, number, number],
  lineOrig: [number, number, number],
  lineDir: [number, number, number],
): number {
  const vx = p[0] - lineOrig[0];
  const vy = p[1] - lineOrig[1];
  const vz = p[2] - lineOrig[2];
  const proj = vx * lineDir[0] + vy * lineDir[1] + vz * lineDir[2];
  const px = vx - proj * lineDir[0];
  const py = vy - proj * lineDir[1];
  const pz = vz - proj * lineDir[2];
  return Math.hypot(px, py, pz);
}

function updateBodyProvenance(
  record: ActiveBodyRecord,
  owner: FeatureOwnerRef,
) {
  if (!record.provenance) {
    record.provenance = createEmptyProvenance();
  }
  const prov = record.provenance;
  prov.lastOwner = owner;

  const faces = record.shape.faces;
  for (const face of faces) {
    try {
      const hash = face.hashCode;
      if (prov.faceOwnersByHash.has(hash)) {
        continue;
      }

      const geomType = face.geomType;
      let matchedOwner: FeatureOwnerRef | undefined;

      if (geomType === 'PLANE') {
        const centerVec = face.center;
        const normalVec = face.normalAt(centerVec);
        try {
          const c = centerVec.toTuple();
          const n = normalVec.toTuple();
          const d = c[0] * n[0] + c[1] * n[1] + c[2] * n[2];

          const found = prov.planeSigs.find((sig) => {
            const dotN =
              sig.normal[0] * n[0] +
              sig.normal[1] * n[1] +
              sig.normal[2] * n[2];
            if (dotN > 0.9999 && Math.abs(sig.d - d) < 1e-3) return true;
            if (dotN < -0.9999 && Math.abs(sig.d + d) < 1e-3) return true;
            return false;
          });

          if (found) {
            matchedOwner = found.owner;
          } else {
            prov.planeSigs.push({ normal: n, d, owner });
          }
        } finally {
          centerVec.delete();
          normalVec.delete();
        }
      } else if (geomType === 'CYLINDRE') {
        const oc = getOC();
        const adaptor = new oc.BRepAdaptor_Surface(face.wrapped);
        try {
          const cyl = adaptor.Cylinder();
          const ax = cyl.Axis();
          const loc = ax.Location();
          const dir = ax.Direction();
          try {
            const origin: [number, number, number] = [
              loc.X(),
              loc.Y(),
              loc.Z(),
            ];
            const d: [number, number, number] = [dir.X(), dir.Y(), dir.Z()];
            const radius = cyl.Radius();

            const found = prov.cylSigs.find((sig) => {
              if (Math.abs(sig.radius - radius) > 1e-3) return false;
              const dotD = Math.abs(
                sig.dir[0] * d[0] + sig.dir[1] * d[1] + sig.dir[2] * d[2],
              );
              if (dotD < 0.9999) return false;
              return pointToLineDist(origin, sig.origin, sig.dir) < 1e-3;
            });

            if (found) {
              matchedOwner = found.owner;
            } else {
              prov.cylSigs.push({ origin, dir: d, radius, owner });
            }
          } finally {
            loc.delete();
            dir.delete();
            ax.delete();
            cyl.delete();
          }
        } finally {
          adaptor.delete();
        }
      }

      prov.faceOwnersByHash.set(hash, matchedOwner ?? owner);
    } catch {
      // Ignore topology inspection errors
    } finally {
      face.delete();
    }
  }
}

function extractTopologyInfos(
  shape: Shape3D,
  provenance?: BodyProvenance,
): {
  faceInfos: FaceInfo[];
  edgeInfos: EdgeInfo[];
} {
  const edges = shape.edges;
  const edgeInfos: EdgeInfo[] = [];
  const edgeHashToIndex = new Map<number, number>();
  const edgeOwnerByIndex = new Map<number, FeatureOwnerRef>();

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    try {
      edgeHashToIndex.set(edge.hashCode, i);
      const startVec = edge.startPoint;
      const endVec = edge.endPoint;
      try {
        edgeInfos.push({
          edgeIndex: i,
          geomType: edge.geomType,
          length: edge.length,
          startPoint: startVec.toTuple(),
          endPoint: endVec.toTuple(),
          ownerFeatureId: provenance?.lastOwner?.id,
          ownerFeatureName: provenance?.lastOwner?.name,
        });
      } finally {
        startVec.delete();
        endVec.delete();
      }
    } catch {
      edgeInfos.push({
        edgeIndex: i,
        geomType: 'UNKNOWN',
        length: 0,
        startPoint: [0, 0, 0],
        endPoint: [0, 0, 0],
      });
    } finally {
      edge.delete();
    }
  }

  const faces = shape.faces;
  const faceInfos: FaceInfo[] = [];

  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    try {
      const geomType = face.geomType;
      const isPlanar = geomType === 'PLANE';
      let frame: SketchPlaneFrame | undefined;
      let axis: CylinderAxisInfo | undefined;

      if (isPlanar) {
        const centerVec = face.center;
        const normalVec = face.normalAt(centerVec);
        try {
          frame = buildOrthonormalFrame(
            centerVec.toTuple(),
            normalVec.toTuple(),
          );
        } finally {
          centerVec.delete();
          normalVec.delete();
        }
      } else if (geomType === 'CYLINDRE') {
        const oc = getOC();
        const adaptor = new oc.BRepAdaptor_Surface(face.wrapped);
        try {
          const cyl = adaptor.Cylinder();
          const ax = cyl.Axis();
          const loc = ax.Location();
          const dir = ax.Direction();
          try {
            axis = {
              origin: [loc.X(), loc.Y(), loc.Z()],
              direction: [dir.X(), dir.Y(), dir.Z()],
              radius: cyl.Radius(),
            };
          } finally {
            loc.delete();
            dir.delete();
            ax.delete();
            cyl.delete();
          }
        } finally {
          adaptor.delete();
        }
      }

      const faceOwner =
        provenance?.faceOwnersByHash.get(face.hashCode) ??
        provenance?.lastOwner;

      const faceEdges = face.edges;
      const edgeIndices: number[] = [];
      for (const fe of faceEdges) {
        const idx = edgeHashToIndex.get(fe.hashCode);
        if (idx !== undefined) {
          if (!edgeIndices.includes(idx)) {
            edgeIndices.push(idx);
          }
          if (faceOwner) {
            const existing = edgeOwnerByIndex.get(idx);
            if (!existing || faceOwner.order > existing.order) {
              edgeOwnerByIndex.set(idx, faceOwner);
            }
          }
        }
        fe.delete();
      }

      faceInfos.push({
        faceIndex: i,
        geomType,
        isPlanar,
        frame,
        axis,
        edgeIndices,
        ownerFeatureId: faceOwner?.id,
        ownerFeatureName: faceOwner?.name,
      });
    } catch {
      faceInfos.push({
        faceIndex: i,
        geomType: 'UNKNOWN',
        isPlanar: false,
        edgeIndices: [],
      });
    } finally {
      face.delete();
    }
  }

  for (const [edgeIdx, owner] of edgeOwnerByIndex.entries()) {
    if (edgeInfos[edgeIdx]) {
      edgeInfos[edgeIdx].ownerFeatureId = owner.id;
      edgeInfos[edgeIdx].ownerFeatureName = owner.name;
    }
  }

  return { faceInfos, edgeInfos };
}

function extractBodySummary(
  record: ActiveBodyRecord,
  faceCount: number,
  edgeCount: number,
): BodySummary {
  const bb = record.shape.boundingBox;
  const [min, max] = bb.bounds;
  bb.delete();

  let volume: number | undefined;
  let area: number | undefined;
  try {
    volume = measureVolume(record.shape);
  } catch {
    volume = undefined;
  }
  try {
    area = measureArea(record.shape);
  } catch {
    area = undefined;
  }

  return {
    id: record.id,
    name: record.name,
    color: record.color,
    faceCount,
    edgeCount,
    volume,
    area,
    boundingBox: {
      min: [min[0], min[1], min[2]],
      max: [max[0], max[1], max[2]],
    },
  };
}

function computeCombinedSceneDiagonal(solids: ActiveBodyRecord[]): number {
  if (solids.length === 0) return 200;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const s of solids) {
    const bb = s.shape.boundingBox;
    const [bmin, bmax] = bb.bounds;
    bb.delete();
    minX = Math.min(minX, bmin[0]);
    minY = Math.min(minY, bmin[1]);
    minZ = Math.min(minZ, bmin[2]);
    maxX = Math.max(maxX, bmax[0]);
    maxY = Math.max(maxY, bmax[1]);
    maxZ = Math.max(maxZ, bmax[2]);
  }

  return Math.max(
    100,
    Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 2 + 20,
  );
}

function applyBooleanResult(
  activeSolids: ActiveBodyRecord[],
  toolShape: Shape3D,
  operation: 'new' | 'union' | 'cut',
  owner: FeatureOwnerRef,
  color: string | undefined,
  warnings: string[],
) {
  if (
    operation === 'new' ||
    (operation === 'union' && activeSolids.length === 0)
  ) {
    if (operation === 'union' && activeSolids.length === 0) {
      warnings.push(
        `"${owner.name}" had operation Union with no prior solid; created a new body instead.`,
      );
    }
    const bodyIndex = activeSolids.length + 1;
    const record: ActiveBodyRecord = {
      id: `body-${bodyIndex}`,
      name: owner.name || `Body ${bodyIndex}`,
      color:
        color ??
        DEFAULT_BODY_COLORS[(bodyIndex - 1) % DEFAULT_BODY_COLORS.length],
      shape: toolShape,
      provenance: createEmptyProvenance(),
    };
    updateBodyProvenance(record, owner);
    activeSolids.push(record);
    return;
  }

  if (operation === 'union') {
    const target = activeSolids[activeSolids.length - 1];
    try {
      const fused = target.shape.fuse(toolShape);
      target.shape.delete();
      target.shape = fused;
      updateBodyProvenance(target, owner);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(`Boolean union failed on "${owner.name}": ${msg}`);
    } finally {
      toolShape.delete();
    }
    return;
  }

  if (operation === 'cut') {
    if (activeSolids.length === 0) {
      warnings.push(
        `Cut feature "${owner.name}" skipped because no solid body exists yet.`,
      );
      toolShape.delete();
      return;
    }

    for (const target of activeSolids) {
      try {
        const cutResult = target.shape.cut(toolShape);
        target.shape.delete();
        target.shape = cutResult;
        updateBodyProvenance(target, owner);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(
          `Boolean cut "${owner.name}" failed on "${target.name}": ${msg}`,
        );
      }
    }
    toolShape.delete();
  }
}

function applyEdgeModification(
  kind: 'fillet' | 'chamfer',
  feature: FilletFeature | ChamferFeature,
  amount: number,
  selectionMode: EdgeSelectionMode,
  owner: FeatureOwnerRef,
  activeSolids: ActiveBodyRecord[],
  warnings: string[],
) {
  const target =
    activeSolids.find((b) => b.id === feature.targetBodyId) ??
    activeSolids[activeSolids.length - 1];
  if (!target) {
    warnings.push(`${feature.name}: no solid body available to modify.`);
    return;
  }

  if (selectionMode === 'edges' && feature.edgeIndices.length === 0) {
    warnings.push(`${feature.name}: no edges selected.`);
    return;
  }

  try {
    let nextShape: Shape3D;
    const applyOp =
      kind === 'fillet'
        ? target.shape.fillet.bind(target.shape)
        : target.shape.chamfer.bind(target.shape);

    if (selectionMode === 'all') {
      nextShape = applyOp(amount);
    } else if (selectionMode === 'vertical') {
      nextShape = applyOp(amount, (e) => e.inDirection('Z'));
    } else if (selectionMode === 'top') {
      nextShape = applyOp(amount, (e, s) => e.when(topMost(s)));
    } else if (selectionMode === 'bottom') {
      nextShape = applyOp(amount, (e, s) => e.when(bottomMost(s)));
    } else {
      const selectedSet = new Set(feature.edgeIndices);
      let idx = 0;
      nextShape = applyOp(() => (selectedSet.has(idx++) ? amount : null));
    }

    target.shape.delete();
    target.shape = nextShape;
    updateBodyProvenance(target, owner);
  } catch (err) {
    warnings.push(
      `${feature.name} (${kind} ${amount.toFixed(2)} mm) failed: ${formatKernelError(err)}`,
    );
  }
}

function resolveFaceFrame(
  faceRef: { bodyId: string; faceIndex: number; fallbackFrame: SketchPlaneFrame },
  label: string,
  activeSolids: ActiveBodyRecord[],
  warnings: string[],
): SketchPlaneFrame {
  const targetBody = activeSolids.find((b) => b.id === faceRef.bodyId);
  if (!targetBody) {
    warnings.push(
      `${label}: host body "${faceRef.bodyId}" not found; using cached plane frame.`,
    );
    return faceRef.fallbackFrame ?? getOriginPlaneFrame('XY');
  }

  const faces = targetBody.shape.faces;
  const hostFace = faces[faceRef.faceIndex];
  let resolved: SketchPlaneFrame | null = null;

  try {
    if (hostFace && hostFace.geomType === 'PLANE') {
      const center = hostFace.center;
      const normal = hostFace.normalAt(center);
      try {
        resolved = buildOrthonormalFrame(center.toTuple(), normal.toTuple());
      } finally {
        center.delete();
        normal.delete();
      }
    } else {
      warnings.push(
        `${label}: host face #${faceRef.faceIndex + 1} is no longer planar; using cached frame.`,
      );
    }
  } finally {
    for (const f of faces) {
      f.delete();
    }
  }

  return resolved ?? faceRef.fallbackFrame ?? getOriginPlaneFrame('XY');
}

function resolvePlaneRefFrame(
  planeRef: SketchPlaneRef,
  label: string,
  activeSolids: ActiveBodyRecord[],
  constructionPlaneFrames: Map<string, SketchPlaneFrame>,
  warnings: string[],
): SketchPlaneFrame {
  if (planeRef.kind === 'origin') {
    return getOriginPlaneFrame(planeRef.planeId);
  }
  if (planeRef.kind === 'plane-feature') {
    const found = constructionPlaneFrames.get(planeRef.planeFeatureId);
    if (!found) {
      warnings.push(
        `${label}: construction plane is missing or suppressed; using cached frame.`,
      );
      return planeRef.fallbackFrame ?? getOriginPlaneFrame('XY');
    }
    return found;
  }
  return resolveFaceFrame(planeRef, label, activeSolids, warnings);
}

function resolveSketchFrame(
  sketch: SketchFeature,
  activeSolids: ActiveBodyRecord[],
  constructionPlaneFrames: Map<string, SketchPlaneFrame>,
  warnings: string[],
): SketchPlaneFrame {
  return resolvePlaneRefFrame(
    sketch.plane,
    `Sketch "${sketch.name}"`,
    activeSolids,
    constructionPlaneFrames,
    warnings,
  );
}

function resolveAnyPlaneFrame(
  kind: OriginPlaneId | 'plane-feature',
  planeFeatureId: string | undefined,
  constructionPlaneFrames: Map<string, SketchPlaneFrame>,
): SketchPlaneFrame {
  if (kind === 'plane-feature' && planeFeatureId) {
    const found = constructionPlaneFrames.get(planeFeatureId);
    if (found) return found;
  }
  return getOriginPlaneFrame(kind === 'plane-feature' ? 'XY' : kind);
}

function resolveOffsetPlaneFrame(
  planeFeat: OffsetPlaneFeature,
  activeSolids: ActiveBodyRecord[],
  scope: Record<string, number>,
  warnings: string[],
): SketchPlaneFrame {
  const baseFrame =
    planeFeat.basePlane === 'face' && planeFeat.faceRef
      ? resolveFaceFrame(planeFeat.faceRef, planeFeat.name, activeSolids, warnings)
      : getOriginPlaneFrame(
          planeFeat.basePlane === 'face' ? 'XY' : planeFeat.basePlane,
        );
  const offsetMm = resolveParam(planeFeat, 'offsetMm', planeFeat.offsetMm, scope, warnings);
  const angleDeg =
    planeFeat.angleDeg !== undefined
      ? resolveParam(planeFeat, 'angleDeg', planeFeat.angleDeg, scope, warnings)
      : 0;
  return computePlaneFeatureFrame(
    baseFrame,
    offsetMm,
    angleDeg,
    planeFeat.tiltAxis ?? 'U',
  );
}

/**
 * Deterministic top-down B-Rep evaluator.
 * Evaluates global variable formulas, iterates ordered FeatureNodes, and synthesizes OpenCascade solids.
 */
export function evaluateFeatureTree(
  features: FeatureNode[],
  globalVariables: GlobalVariable[] = [],
  meshOptions: MeshTessellationOptions = { tolerance: 0.05, angularTolerance: 15 },
  stopBeforeFeatureId?: string | null,
  importedShapesById?: Map<string, Shape3D>,
): EvaluationResult {
  const activeSolids: ActiveBodyRecord[] = [];
  const warnings: string[] = [];
  const sketchRegistry = new Map<
    string,
    { feature: SketchFeature; frame: SketchPlaneFrame }
  >();
  const resolvedSketchFrames: Record<string, SketchPlaneFrame> = {};
  const constructionPlaneFrames = new Map<string, SketchPlaneFrame>();
  const constructionPlanes: ConstructionPlaneInfo[] = [];

  const { resolvedVars, scope } = evaluateGlobalVariables(globalVariables);
  for (const gv of resolvedVars) {
    if (gv.error) {
      warnings.push(`Parameter "${gv.name}": ${gv.error}.`);
    }
  }

  for (let featureOrder = 0; featureOrder < features.length; featureOrder++) {
    const feature = features[featureOrder];
    if (stopBeforeFeatureId && feature.id === stopBeforeFeatureId) {
      break;
    }
    if (feature.suppressed) {
      continue;
    }

    const ownerRef: FeatureOwnerRef = {
      id: feature.id,
      name: feature.name,
      order: featureOrder,
    };

    if (feature.type === 'plane') {
      const frame = resolveOffsetPlaneFrame(feature, activeSolids, scope, warnings);
      constructionPlaneFrames.set(feature.id, frame);
      constructionPlanes.push({
        featureId: feature.id,
        name: feature.name,
        frame,
      });
      continue;
    }

    if (feature.type === 'sketch') {
      const frame = resolveSketchFrame(
        feature,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      sketchRegistry.set(feature.id, { feature, frame });
      resolvedSketchFrames[feature.id] = frame;
      continue;
    }

    if (feature.type === 'box' || feature.type === 'cylinder') {
      let toolShape: Shape3D;
      try {
        toolShape =
          feature.type === 'box'
            ? buildBoxShape(feature, scope, warnings)
            : buildCylinderShape(feature, scope, warnings);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Failed to build "${feature.name}": ${msg}`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        toolShape,
        feature.operation,
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'extrude') {
      const entry = sketchRegistry.get(feature.sketchId);
      if (!entry) {
        warnings.push(
          `Extrude "${feature.name}": referenced sketch is missing or suppressed.`,
        );
        continue;
      }

      const drawings = buildSketchDrawings(
        entry.feature,
        warnings,
        resolvedVars,
        scope,
      );
      if (drawings.length === 0) {
        warnings.push(
          `Extrude "${feature.name}": sketch "${entry.feature.name}" has no closed profiles.`,
        );
        continue;
      }

      const depth = clampDimension(
        resolveParam(feature, 'depth', feature.depth, scope, warnings),
        'depth',
        feature.name,
        warnings,
      );
      const draftAngleDeg =
        feature.draftAngleDeg !== undefined
          ? resolveParam(
              feature,
              'draftAngleDeg',
              feature.draftAngleDeg,
              scope,
              warnings,
            )
          : 0;
      const twistAngleDeg =
        feature.twistAngleDeg !== undefined
          ? resolveParam(
              feature,
              'twistAngleDeg',
              feature.twistAngleDeg,
              scope,
              warnings,
            )
          : 0;
      let extrudedShape: Shape3D | null = null;
      try {
        const isCutFromFace =
          feature.operation === 'cut' && entry.feature.plane.kind === 'face';
        extrudedShape = extrudeSketchDrawings(drawings, entry.frame, {
          depth: isCutFromFace ? depth + 0.2 : depth,
          symmetric: feature.symmetric,
          reverseDirection: isCutFromFace
            ? !feature.reverseDirection
            : feature.reverseDirection,
          startNormalOffset:
            feature.operation === 'cut' && !feature.symmetric
              ? isCutFromFace
                ? 0.2
                : -0.2
              : 0,
          draftAngleDeg,
          twistAngleDeg,
        });
      } catch (err) {
        const msg = formatKernelError(err);
        warnings.push(`Extrude "${feature.name}" failed: ${msg}`);
        continue;
      }

      if (!extrudedShape) {
        warnings.push(`Extrude "${feature.name}" produced no solid geometry.`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        extrudedShape,
        feature.operation,
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'cut') {
      const entry = sketchRegistry.get(feature.sketchId);
      if (!entry) {
        warnings.push(
          `Cut "${feature.name}": referenced sketch is missing or suppressed.`,
        );
        continue;
      }

      const drawings = buildSketchDrawings(
        entry.feature,
        warnings,
        resolvedVars,
        scope,
      );
      if (drawings.length === 0) {
        warnings.push(
          `Cut "${feature.name}": sketch "${entry.feature.name}" has no closed profiles.`,
        );
        continue;
      }

      const resolvedDepth = resolveParam(
        feature,
        'depth',
        feature.depth,
        scope,
        warnings,
      );
      const effectiveDepth = feature.throughAll
        ? computeCombinedSceneDiagonal(activeSolids)
        : clampDimension(resolvedDepth, 'depth', feature.name, warnings);

      const isFaceHost = entry.feature.plane.kind === 'face';
      const reverseDir = isFaceHost
        ? !feature.reverseDirection
        : feature.reverseDirection;

      let cutTool: Shape3D | null = null;
      try {
        cutTool = extrudeSketchDrawings(drawings, entry.frame, {
          depth: effectiveDepth + (feature.throughAll ? 0.4 : 0.2),
          symmetric: feature.throughAll,
          reverseDirection: reverseDir,
          startNormalOffset: feature.throughAll
            ? 0
            : reverseDir
              ? 0.2
              : -0.2,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Cut "${feature.name}" failed: ${msg}`);
        continue;
      }

      if (!cutTool) {
        warnings.push(`Cut "${feature.name}" produced no tool geometry.`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        cutTool,
        'cut',
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'fillet') {
      const radius = clampDimension(
        resolveParam(feature, 'radius', feature.radius, scope, warnings),
        'radius',
        feature.name,
        warnings,
      );
      applyEdgeModification(
        'fillet',
        feature,
        radius,
        feature.selectionMode,
        ownerRef,
        activeSolids,
        warnings,
      );
      continue;
    }

    if (feature.type === 'chamfer') {
      const distance = clampDimension(
        resolveParam(feature, 'distance', feature.distance, scope, warnings),
        'distance',
        feature.name,
        warnings,
      );
      applyEdgeModification(
        'chamfer',
        feature,
        distance,
        feature.selectionMode,
        ownerRef,
        activeSolids,
        warnings,
      );
      continue;
    }

    if (feature.type === 'revolve') {
      const entry = sketchRegistry.get(feature.sketchId);
      if (!entry) {
        warnings.push(
          `Revolve "${feature.name}": referenced sketch is missing or suppressed.`,
        );
        continue;
      }

      const drawings = buildSketchDrawings(
        entry.feature,
        warnings,
        resolvedVars,
        scope,
      );
      if (drawings.length === 0) {
        warnings.push(
          `Revolve "${feature.name}": sketch "${entry.feature.name}" has no closed profiles.`,
        );
        continue;
      }

      const angleDeg = resolveParam(
        feature,
        'angleDeg',
        feature.angleDeg,
        scope,
        warnings,
      );
      const axisOffsetMm = resolveParam(
        feature,
        'axisOffsetMm',
        feature.axisOffsetMm,
        scope,
        warnings,
      );

      let revolvedShape: Shape3D | null = null;
      try {
        revolvedShape = revolveSketchDrawings(drawings, entry.frame, {
          axis: feature.axis,
          axisOffsetMm,
          angleDeg,
        });
      } catch (err) {
        warnings.push(
          `Revolve "${feature.name}" failed: ${formatKernelError(err)}`,
        );
        continue;
      }

      if (!revolvedShape) {
        warnings.push(`Revolve "${feature.name}" produced no solid geometry.`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        revolvedShape,
        feature.operation,
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'loft') {
      const sectionEntries: Array<{
        drawings: ReturnType<typeof buildSketchDrawings>;
        frame: SketchPlaneFrame;
      }> = [];
      for (const sid of feature.sketchIds) {
        const entry = sketchRegistry.get(sid);
        if (!entry) continue;
        const drawings = buildSketchDrawings(
          entry.feature,
          warnings,
          resolvedVars,
          scope,
        );
        if (drawings.length > 0) {
          sectionEntries.push({ drawings, frame: entry.frame });
        }
      }

      if (sectionEntries.length < 2) {
        warnings.push(
          `Loft "${feature.name}": select at least 2 valid sketches with closed profiles.`,
        );
        continue;
      }

      let loftedShape: Shape3D | null = null;
      try {
        loftedShape = loftSketchEntries(sectionEntries, feature.ruled);
      } catch (err) {
        warnings.push(
          `Loft "${feature.name}" failed: ${formatKernelError(err)}`,
        );
        continue;
      }

      if (!loftedShape) {
        warnings.push(`Loft "${feature.name}" produced no solid geometry.`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        loftedShape,
        feature.operation,
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'sweep') {
      const profileEntry = sketchRegistry.get(feature.profileSketchId);
      const pathEntry = sketchRegistry.get(feature.pathSketchId);
      if (!profileEntry || !pathEntry) {
        warnings.push(
          `Sweep "${feature.name}": profile or path sketch is missing or suppressed.`,
        );
        continue;
      }

      const profileDrawings = buildSketchDrawings(
        profileEntry.feature,
        warnings,
        resolvedVars,
        scope,
      );
      if (profileDrawings.length === 0) {
        warnings.push(
          `Sweep "${feature.name}": profile sketch "${profileEntry.feature.name}" has no closed profile.`,
        );
        continue;
      }

      let sweptShape: Shape3D | null = null;
      try {
        sweptShape = sweepSketchAlongPath(
          profileDrawings,
          profileEntry.frame,
          pathEntry.feature,
          pathEntry.frame,
          resolvedVars,
          scope,
          feature.frenet,
          warnings,
        );
      } catch (err) {
        warnings.push(
          `Sweep "${feature.name}" failed: ${formatKernelError(err)}`,
        );
        continue;
      }

      if (!sweptShape) {
        warnings.push(`Sweep "${feature.name}" produced no solid geometry.`);
        continue;
      }

      applyBooleanResult(
        activeSolids,
        sweptShape,
        feature.operation,
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'shell') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body available to shell.`);
        continue;
      }

      const thickness = clampDimension(
        resolveParam(feature, 'thickness', feature.thickness, scope, warnings),
        'thickness',
        feature.name,
        warnings,
      );
      const signedThickness = feature.outward ? -thickness : thickness;

      const allFaces = target.shape.faces;
      try {
        let shelled: Shape3D;
        if (feature.openFaceMode === 'top') {
          shelled = target.shape.shell(signedThickness, (f, s) =>
            f.when(topMost(s)).parallelTo('XY'),
          );
        } else if (feature.openFaceMode === 'bottom') {
          shelled = target.shape.shell(signedThickness, (f, s) =>
            f.when(bottomMost(s)).parallelTo('XY'),
          );
        } else if (feature.openFaceMode === 'faces') {
          if (feature.faceIndices.length === 0) {
            warnings.push(`${feature.name}: no open faces selected for Shell.`);
            continue;
          }
          const pickedSet = new Set(
            feature.faceIndices
              .map((idx) => allFaces[idx]?.hashCode)
              .filter((h): h is number => h !== undefined),
          );
          shelled = target.shape.shell(signedThickness, (f) =>
            f.when(({ element }) => pickedSet.has(element.hashCode)),
          );
        } else {
          shelled = target.shape.shell(signedThickness, (f) =>
            f.when(() => false),
          );
        }
        target.shape.delete();
        target.shape = shelled;
        updateBodyProvenance(target, ownerRef);
      } catch (err) {
        warnings.push(
          `Shell "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const f of allFaces) {
          try {
            f.delete();
          } catch {
            // Ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'draft') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body available to draft.`);
        continue;
      }

      const angleDeg = resolveParam(
        feature,
        'angleDeg',
        feature.angleDeg,
        scope,
        warnings,
      );
      if (Math.abs(angleDeg) < 0.05) {
        continue;
      }

      const neutralAxis =
        feature.neutralPlane === 'XY'
          ? 2
          : feature.neutralPlane === 'XZ'
            ? 1
            : 0;

      const allFaces = target.shape.faces;
      try {
        let drafted: Shape3D;
        if (feature.faceMode === 'faces' && feature.faceIndices.length > 0) {
          const pickedSet = new Set(
            feature.faceIndices
              .map((idx) => allFaces[idx]?.hashCode)
              .filter((h): h is number => h !== undefined),
          );
          drafted = target.shape.draft(
            angleDeg,
            (f) => f.when(({ element }) => pickedSet.has(element.hashCode)),
            feature.neutralPlane,
          );
        } else {
          drafted = target.shape.draft(
            angleDeg,
            (f) =>
              f.when(({ element }) => {
                const c = element.center;
                const n = element.normalAt(c);
                const tup = n.toTuple();
                c.delete();
                n.delete();
                return Math.abs(tup[neutralAxis]) < 0.25;
              }),
            feature.neutralPlane,
          );
        }
        target.shape.delete();
        target.shape = drafted;
        updateBodyProvenance(target, ownerRef);
      } catch (err) {
        warnings.push(
          `Draft "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const f of allFaces) {
          try {
            f.delete();
          } catch {
            // Ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'hole') {
      if (activeSolids.length === 0) {
        warnings.push(`${feature.name}: no solid body exists to drill.`);
        continue;
      }
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const u = resolveParam(feature, 'x', feature.x, scope, warnings);
      const v = resolveParam(feature, 'y', feature.y, scope, warnings);
      const diameter = clampDimension(
        resolveParam(feature, 'diameter', feature.diameter, scope, warnings),
        'diameter',
        feature.name,
        warnings,
      );
      const depth = feature.throughAll
        ? computeCombinedSceneDiagonal(activeSolids)
        : clampDimension(
            resolveParam(feature, 'depth', feature.depth, scope, warnings),
            'depth',
            feature.name,
            warnings,
          );

      const boreR = diameter / 2;
      const drillDir: Point = [
        -frame.normal[0],
        -frame.normal[1],
        -frame.normal[2],
      ];
      const startMargin = feature.throughAll ? depth * 0.5 : 0.25;
      const startPt = plane2DToWorld(frame, u, v, startMargin);
      const totalLen = feature.throughAll ? depth : depth + startMargin;

      let holeTool: Shape3D = makeCylinder(boreR, totalLen, startPt, drillDir);
      try {
        if (feature.holeType === 'counterbore') {
          const cbDia = Math.max(
            diameter + 0.5,
            resolveParam(
              feature,
              'cboreDiameter',
              feature.cboreDiameter ?? diameter * 1.75,
              scope,
              warnings,
            ),
          );
          const cbDepth = clampDimension(
            resolveParam(
              feature,
              'cboreDepth',
              feature.cboreDepth ?? Math.min(depth * 0.6, diameter * 0.6),
              scope,
              warnings,
            ),
            'cboreDepth',
            feature.name,
            warnings,
          );
          const cbStart = plane2DToWorld(frame, u, v, 0.25);
          const cbCyl = makeCylinder(cbDia / 2, cbDepth + 0.25, cbStart, drillDir);
          const fused = holeTool.fuse(cbCyl);
          holeTool.delete();
          cbCyl.delete();
          holeTool = fused;
        } else if (feature.holeType === 'countersunk') {
          const csDia = Math.max(
            diameter + 0.5,
            resolveParam(
              feature,
              'csinkDiameter',
              feature.csinkDiameter ?? diameter * 1.8,
              scope,
              warnings,
            ),
          );
          const csAngle = Math.max(
            30,
            Math.min(
              150,
              resolveParam(
                feature,
                'csinkAngleDeg',
                feature.csinkAngleDeg ?? 90,
                scope,
                warnings,
              ),
            ),
          );
          const csR = csDia / 2;
          const halfRad = (csAngle * Math.PI) / 360;
          const csDepth = Math.max(0.2, (csR - boreR) / Math.tan(halfRad));
          const topPt = plane2DToWorld(frame, u, v, 0.25);
          const botPt = plane2DToWorld(frame, u, v, -csDepth);
          const topPlane = createReplicadPlane({ ...frame, origin: topPt });
          const botPlane = createReplicadPlane({ ...frame, origin: botPt });
          const skTop = drawCircle(csR).sketchOnPlane(topPlane) as Sketch;
          const skBot = drawCircle(boreR).sketchOnPlane(botPlane) as Sketch;
          try {
            const cone = loft([skTop.wire, skBot.wire], { ruled: true });
            const fused = holeTool.fuse(cone);
            holeTool.delete();
            cone.delete();
            holeTool = fused;
          } finally {
            skTop.delete();
            skBot.delete();
            topPlane.delete();
            botPlane.delete();
          }
        }
      } catch (err) {
        holeTool.delete();
        warnings.push(
          `Hole "${feature.name}" failed: ${formatKernelError(err)}`,
        );
        continue;
      }

      applyBooleanResult(
        activeSolids,
        holeTool,
        'cut',
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'linear-pattern') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body to pattern.`);
        continue;
      }

      const c1 = Math.max(1, Math.min(25, Math.round(feature.count1)));
      const c2 = Math.max(1, Math.min(25, Math.round(feature.count2 || 1)));
      const s1 = resolveParam(feature, 'spacing1', feature.spacing1, scope, warnings);
      const s2 = resolveParam(feature, 'spacing2', feature.spacing2 || 0, scope, warnings);
      const v1 = getAxisDirection(feature.axis1);
      const v2 = getAxisDirection(feature.axis2 ?? 'Y');

      const clones: Shape3D[] = [];
      try {
        for (let i1 = 0; i1 < c1; i1++) {
          for (let i2 = 0; i2 < c2; i2++) {
            if (i1 === 0 && i2 === 0) continue;
            const dx = v1[0] * i1 * s1 + v2[0] * i2 * s2;
            const dy = v1[1] * i1 * s1 + v2[1] * i2 * s2;
            const dz = v1[2] * i1 * s1 + v2[2] * i2 * s2;
            clones.push(target.shape.clone().translate([dx, dy, dz]));
          }
        }

        if (feature.operation === 'union') {
          let acc = target.shape.clone();
          for (const cl of clones) {
            const fused = acc.fuse(cl);
            acc.delete();
            cl.delete();
            acc = fused;
          }
          target.shape.delete();
          target.shape = acc;
          updateBodyProvenance(target, ownerRef);
        } else {
          for (let idx = 0; idx < clones.length; idx++) {
            applyBooleanResult(
              activeSolids,
              clones[idx],
              'new',
              { ...ownerRef, name: `${feature.name} #${idx + 2}` },
              target.color,
              warnings,
            );
          }
        }
      } catch (err) {
        for (const cl of clones) {
          try {
            cl.delete();
          } catch {
            // Ignore
          }
        }
        warnings.push(
          `Linear Pattern "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'circular-pattern') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body to pattern.`);
        continue;
      }

      const count = Math.max(2, Math.min(36, Math.round(feature.count)));
      const totalAngle = resolveParam(
        feature,
        'totalAngleDeg',
        feature.totalAngleDeg,
        scope,
        warnings,
      );
      const stepDeg = feature.equalSpacing
        ? Math.abs(totalAngle) >= 359.9
          ? totalAngle / count
          : totalAngle / Math.max(1, count - 1)
        : totalAngle;
      const center: Point = [
        resolveParam(feature, 'centerX', feature.centerX, scope, warnings),
        resolveParam(feature, 'centerY', feature.centerY, scope, warnings),
        resolveParam(feature, 'centerZ', feature.centerZ, scope, warnings),
      ];
      const dir = getAxisDirection(feature.axis);

      const clones: Shape3D[] = [];
      try {
        for (let k = 1; k < count; k++) {
          clones.push(target.shape.clone().rotate(stepDeg * k, center, dir));
        }

        if (feature.operation === 'union') {
          let acc = target.shape.clone();
          for (const cl of clones) {
            const fused = acc.fuse(cl);
            acc.delete();
            cl.delete();
            acc = fused;
          }
          target.shape.delete();
          target.shape = acc;
          updateBodyProvenance(target, ownerRef);
        } else {
          for (let idx = 0; idx < clones.length; idx++) {
            applyBooleanResult(
              activeSolids,
              clones[idx],
              'new',
              { ...ownerRef, name: `${feature.name} #${idx + 2}` },
              target.color,
              warnings,
            );
          }
        }
      } catch (err) {
        for (const cl of clones) {
          try {
            cl.delete();
          } catch {
            // Ignore
          }
        }
        warnings.push(
          `Circular Pattern "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'mirror') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body to mirror.`);
        continue;
      }
      const frame = resolveAnyPlaneFrame(
        feature.mirrorPlane,
        feature.planeFeatureId,
        constructionPlaneFrames,
      );
      const plane = createReplicadPlane(frame);
      try {
        const mirrored = target.shape.clone().mirror(plane);
        applyBooleanResult(
          activeSolids,
          mirrored,
          feature.operation,
          ownerRef,
          feature.color ?? target.color,
          warnings,
        );
      } catch (err) {
        warnings.push(
          `Mirror "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        plane.delete();
      }
      continue;
    }

    if (feature.type === 'boolean') {
      if (activeSolids.length < 2) {
        warnings.push(
          `Boolean "${feature.name}": need at least 2 solid bodies.`,
        );
        continue;
      }
      const targetIdx = activeSolids.findIndex(
        (b) => b.id === feature.targetBodyId,
      );
      const safeTargetIdx = targetIdx !== -1 ? targetIdx : 0;
      let toolIdx = activeSolids.findIndex((b) => b.id === feature.toolBodyId);
      if (toolIdx === -1 || toolIdx === safeTargetIdx) {
        toolIdx = activeSolids.findIndex((_, idx) => idx !== safeTargetIdx);
      }
      if (toolIdx === -1) {
        warnings.push(`Boolean "${feature.name}": invalid tool body.`);
        continue;
      }

      const target = activeSolids[safeTargetIdx];
      const tool = activeSolids[toolIdx];
      try {
        const resultShape =
          feature.operation === 'union'
            ? target.shape.fuse(tool.shape)
            : feature.operation === 'cut'
              ? target.shape.cut(tool.shape)
              : target.shape.intersect(tool.shape);
        const resultVol = measureVolume(resultShape);
        if (resultVol <= 1e-6) {
          resultShape.delete();
          warnings.push(
            `Boolean "${feature.name}": ${feature.operation} yielded empty geometry.`,
          );
          continue;
        }
        target.shape.delete();
        target.shape = resultShape;
        updateBodyProvenance(target, ownerRef);

        if (!feature.keepTools) {
          tool.shape.delete();
          activeSolids.splice(toolIdx, 1);
        }
      } catch (err) {
        warnings.push(
          `Boolean "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'split') {
      const targetIdx = activeSolids.findIndex(
        (b) => b.id === feature.targetBodyId,
      );
      const safeIdx =
        targetIdx !== -1 ? targetIdx : activeSolids.length - 1;
      if (safeIdx < 0) {
        warnings.push(`Split "${feature.name}": no solid body to split.`);
        continue;
      }
      const target = activeSolids[safeIdx];
      const offsetMm = resolveParam(
        feature,
        'offsetMm',
        feature.offsetMm,
        scope,
        warnings,
      );
      const frame = resolveAnyPlaneFrame(
        feature.splitPlane,
        feature.planeFeatureId,
        constructionPlaneFrames,
      );
      const plane = createReplicadPlane(frame);
      try {
        const splitRes = target.shape.split(plane, offsetMm);
        const pos = splitRes.positive;
        const neg = splitRes.negative;
        if (splitRes.on) splitRes.on.delete();

        if (!pos && !neg) {
          warnings.push(`Split "${feature.name}": plane did not intersect solid.`);
        } else if (feature.keep === 'positive') {
          if (neg) neg.delete();
          if (pos) {
            target.shape.delete();
            target.shape = pos;
            updateBodyProvenance(target, ownerRef);
          }
        } else if (feature.keep === 'negative') {
          if (pos) pos.delete();
          if (neg) {
            target.shape.delete();
            target.shape = neg;
            updateBodyProvenance(target, ownerRef);
          }
        } else {
          // keep === 'both'
          if (pos && neg) {
            target.shape.delete();
            target.shape = pos;
            updateBodyProvenance(target, ownerRef);
            applyBooleanResult(
              activeSolids,
              neg,
              'new',
              { ...ownerRef, name: `${target.name} (Half B)` },
              DEFAULT_BODY_COLORS[activeSolids.length % DEFAULT_BODY_COLORS.length],
              warnings,
            );
          } else {
            const single = pos ?? neg!;
            target.shape.delete();
            target.shape = single;
            updateBodyProvenance(target, ownerRef);
          }
        }
      } catch (err) {
        warnings.push(
          `Split "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        plane.delete();
      }
      continue;
    }

    if (feature.type === 'transform') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body to transform.`);
        continue;
      }

      const tx = resolveParam(feature, 'tx', feature.tx, scope, warnings);
      const ty = resolveParam(feature, 'ty', feature.ty, scope, warnings);
      const tz = resolveParam(feature, 'tz', feature.tz, scope, warnings);
      const rotAngle = resolveParam(
        feature,
        'rotAngleDeg',
        feature.rotAngleDeg,
        scope,
        warnings,
      );
      const scaleFactor = Math.max(
        0.05,
        resolveParam(
          feature,
          'scaleFactor',
          feature.scaleFactor || 1,
          scope,
          warnings,
        ),
      );

      try {
        const base = target.shape.clone();
        let nextShape: Shape3D;
        if (feature.mode === 'translate') {
          nextShape = base.translate([tx, ty, tz]);
          base.delete();
        } else if (feature.mode === 'rotate') {
          nextShape = base.rotate(
            rotAngle,
            [tx, ty, tz],
            getAxisDirection(feature.rotAxis),
          );
          base.delete();
        } else {
          nextShape = base.scale(scaleFactor, [tx, ty, tz]);
          base.delete();
        }

        if (feature.copy) {
          applyBooleanResult(
            activeSolids,
            nextShape,
            'new',
            { ...ownerRef, name: `${target.name} (Copy)` },
            feature.color ?? DEFAULT_BODY_COLORS[activeSolids.length % DEFAULT_BODY_COLORS.length],
            warnings,
          );
        } else {
          target.shape.delete();
          target.shape = nextShape;
          updateBodyProvenance(target, ownerRef);
        }
      } catch (err) {
        warnings.push(
          `Transform "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'rib') {
      const targetSketchEntry = sketchRegistry.get(feature.sketchId);
      if (!targetSketchEntry) {
        warnings.push(
          `Rib "${feature.name}": target sketch "${feature.sketchId}" not found or suppressed.`,
        );
        continue;
      }

      const thickness = clampDimension(
        resolveParam(feature, 'thickness', feature.thickness, scope, warnings),
        'thickness',
        feature.name,
        warnings,
      );
      const depth = clampDimension(
        resolveParam(feature, 'depth', feature.depth, scope, warnings),
        'depth',
        feature.name,
        warnings,
      );

      const resolvedEntities = resolveSketchEntitiesWithDimensions(
        targetSketchEntry.feature,
        scope,
      ).filter((ent) => !ent.construction);

      if (resolvedEntities.length === 0) {
        warnings.push(
          `Rib "${feature.name}": sketch "${targetSketchEntry.feature.name}" has no non-construction entities.`,
        );
        continue;
      }

      const plane = createReplicadPlane(targetSketchEntry.frame);
      let ribUnion: Shape3D | null = null;
      try {
        const extrudeDir = feature.reverse ? -depth : depth;
        for (const ent of resolvedEntities) {
          const pts = sampleEntityPoints2D(
            ent,
            ent.kind === 'spline' ? 18 : ent.kind === 'arc' ? 12 : 8,
          );
          for (let pIdx = 0; pIdx < pts.length - 1; pIdx++) {
            const [x0, y0] = pts[pIdx];
            const [x1, y1] = pts[pIdx + 1];
            const dx = x1 - x0;
            const dy = y1 - y0;
            const len = Math.hypot(dx, dy);
            if (len < 0.05) continue;

            const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
            const midX = (x0 + x1) / 2;
            const midY = (y0 + y1) / 2;
            const strip = drawRectangle(len + thickness, thickness)
              .rotate(angleDeg)
              .translate(midX, midY);
            const stripSketch = strip.sketchOnPlane(plane) as Sketch;
            let segSolid: Shape3D;
            try {
              segSolid = stripSketch.extrude(extrudeDir) as Shape3D;
            } finally {
              stripSketch.delete();
            }

            if (!ribUnion) {
              ribUnion = segSolid;
            } else {
              try {
                const fused: Shape3D = ribUnion.fuse(segSolid);
                ribUnion.delete();
                ribUnion = fused;
              } finally {
                segSolid.delete();
              }
            }
          }
        }

        if (!ribUnion) {
          warnings.push(`Rib "${feature.name}": no valid rib segments built.`);
          continue;
        }

        applyBooleanResult(
          activeSolids,
          ribUnion,
          feature.operation,
          ownerRef,
          feature.color,
          warnings,
        );
      } catch (err) {
        if (ribUnion) {
          try {
            ribUnion.delete();
          } catch {
            // ignore
          }
        }
        warnings.push(`Rib "${feature.name}" failed: ${formatKernelError(err)}`);
      } finally {
        plane.delete();
      }
      continue;
    }

    if (feature.type === 'move-face') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body available for Move Face.`);
        continue;
      }

      const distance = resolveParam(
        feature,
        'distance',
        feature.distance,
        scope,
        warnings,
      );
      if (Math.abs(distance) < 0.02) {
        continue;
      }
      if (feature.faceIndices.length === 0) {
        warnings.push(`${feature.name}: no faces selected for Move Face.`);
        continue;
      }

      const allFaces = target.shape.faces;
      const absDist = Math.abs(distance);
      try {
        for (const faceIndex of feature.faceIndices) {
          const face = allFaces[faceIndex];
          if (!face) {
            warnings.push(
              `${feature.name}: face #${faceIndex} not found on "${target.name}".`,
            );
            continue;
          }

          let extSolid: Shape3D | null = null;
          let normalVec: Vector | null = null;
          try {
            normalVec = face.normalAt();
            const sign = distance >= 0 ? 1 : -1;
            const vec = new Vector([
              normalVec.x * absDist * sign,
              normalVec.y * absDist * sign,
              normalVec.z * absDist * sign,
            ]);
            try {
              extSolid = basicFaceExtrusion(face, vec);
            } catch {
              extSolid = makeOffset(face, distance);
            } finally {
              vec.delete();
            }

            if (distance >= 0) {
              const fused = target.shape.fuse(extSolid);
              target.shape.delete();
              target.shape = fused;
            } else {
              const cutRes = target.shape.cut(extSolid);
              target.shape.delete();
              target.shape = cutRes;
            }
            updateBodyProvenance(target, ownerRef);
          } finally {
            if (normalVec) {
              try {
                normalVec.delete();
              } catch {
                // ignore
              }
            }
            if (extSolid) {
              try {
                extSolid.delete();
              } catch {
                // ignore
              }
            }
          }
        }
      } catch (err) {
        warnings.push(
          `Move Face "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const f of allFaces) {
          try {
            f.delete();
          } catch {
            // ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'helix') {
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const radius = clampDimension(
        resolveParam(feature, 'radius', feature.radius, scope, warnings),
        'radius',
        feature.name,
        warnings,
      );
      const pitch = clampDimension(
        resolveParam(feature, 'pitch', feature.pitch, scope, warnings),
        'pitch',
        feature.name,
        warnings,
      );
      const height = clampDimension(
        resolveParam(feature, 'height', feature.height, scope, warnings),
        'height',
        feature.name,
        warnings,
      );
      const wireRadius = Math.max(
        0.2,
        resolveParam(feature, 'wireRadius', feature.wireRadius, scope, warnings),
      );

      let helixWire: ReturnType<typeof makeHelix> | null = null;
      let firstEdge: Edge | null = null;
      let tanVec: Vector | null = null;
      let startVec: Vector | null = null;
      let profilePlane: Plane | null = null;
      let profileSketch: Sketch | null = null;
      try {
        helixWire = makeHelix(
          pitch,
          height,
          radius,
          frame.origin,
          frame.normal,
          feature.leftHanded,
        );
        firstEdge = helixWire.edges[0] ?? null;
        if (!firstEdge) {
          throw new Error('Helix generated no spine edge.');
        }
        tanVec = firstEdge.tangentAt(0);
        startVec = firstEdge.startPoint;
        const startPt: Point = [startVec.x, startVec.y, startVec.z];
        const tangent: Point = [tanVec.x, tanVec.y, tanVec.z];
        profilePlane = new Plane(startPt, null, tangent);
        profileSketch = drawCircle(wireRadius).sketchOnPlane(
          profilePlane,
        ) as Sketch;
        const helixSolid = genericSweep(profileSketch.wire, helixWire, {
          frenet: true,
          forceProfileSpineOthogonality: true,
        });

        applyBooleanResult(
          activeSolids,
          helixSolid,
          feature.operation,
          ownerRef,
          feature.color,
          warnings,
        );
      } catch (err) {
        warnings.push(
          `Helix "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        try {
          profileSketch?.delete();
        } catch {
          // ignore
        }
        try {
          profilePlane?.delete();
        } catch {
          // ignore
        }
        try {
          tanVec?.delete();
        } catch {
          // ignore
        }
        try {
          startVec?.delete();
        } catch {
          // ignore
        }
        try {
          firstEdge?.delete();
        } catch {
          // ignore
        }
        try {
          helixWire?.delete();
        } catch {
          // ignore
        }
      }
      continue;
    }

    if (feature.type === 'import') {
      const imported = importedShapesById?.get(feature.importId);
      if (!imported) {
        warnings.push(
          `Import "${feature.name}": CAD buffer for "${feature.fileName}" is not loaded in worker.`,
        );
        continue;
      }
      try {
        const cloned = imported.clone();
        applyBooleanResult(
          activeSolids,
          cloned,
          'new',
          ownerRef,
          feature.color,
          warnings,
        );
      } catch (err) {
        warnings.push(
          `Import "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'thicken') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body available for Thicken.`);
        continue;
      }
      if (feature.faceIndices.length === 0) {
        warnings.push(`${feature.name}: no faces selected for Thicken.`);
        continue;
      }
      const thickness = clampDimension(
        resolveParam(feature, 'thickness', feature.thickness, scope, warnings),
        'thickness',
        feature.name,
        warnings,
      );
      let allFaces: Face[] = [];
      let combined: Shape3D | null = null;
      try {
        allFaces = target.shape.faces;
        for (const fIdx of feature.faceIndices) {
          const pickedFace = allFaces[fIdx];
          if (!pickedFace) continue;
          const face =
            pickedFace.geomType === 'PLANE'
              ? pickedFace
              : allFaces.find((f) => f.geomType === 'PLANE');
          if (!face) {
            warnings.push(
              `Thicken "${feature.name}": face #${fIdx + 1} is non-planar (${pickedFace.geomType}) and cannot be extruded linearly.`,
            );
            continue;
          }
          const n = face.normalAt();
          try {
            let piece: Shape3D;
            if (feature.symmetric) {
              const half = thickness / 2;
              const vPos = new Vector([n.x * half, n.y * half, n.z * half]);
              const vNeg = new Vector([-n.x * half, -n.y * half, -n.z * half]);
              let sPos: Shape3D | null = null;
              let sNeg: Shape3D | null = null;
              try {
                sPos = basicFaceExtrusion(face, vPos);
                sNeg = basicFaceExtrusion(face, vNeg);
                piece = sPos.fuse(sNeg) as Shape3D;
              } finally {
                vPos.delete();
                vNeg.delete();
                sPos?.delete();
                sNeg?.delete();
              }
            } else {
              const vec = new Vector([
                n.x * thickness,
                n.y * thickness,
                n.z * thickness,
              ]);
              try {
                piece = basicFaceExtrusion(face, vec);
              } finally {
                vec.delete();
              }
            }
            if (!combined) {
              combined = piece;
            } else {
              try {
                const fused: Shape3D = combined.fuse(piece);
                combined.delete();
                combined = fused;
              } finally {
                piece.delete();
              }
            }
          } finally {
            n.delete();
          }
        }
        if (combined) {
          applyBooleanResult(
            activeSolids,
            combined,
            feature.operation,
            ownerRef,
            feature.color,
            warnings,
          );
        }
      } catch (err) {
        try {
          combined?.delete();
        } catch {
          // ignore
        }
        warnings.push(
          `Thicken "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const f of allFaces) {
          try {
            f.delete();
          } catch {
            // ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'enclose') {
      const candidates =
        feature.bodyIds.length > 0
          ? activeSolids.filter((b) => feature.bodyIds.includes(b.id))
          : activeSolids;
      if (candidates.length < 2) {
        warnings.push(
          `Enclose "${feature.name}": select at least 2 bounding bodies.`,
        );
        continue;
      }
      let enclosed = candidates[0].shape.clone();
      try {
        for (let idx = 1; idx < candidates.length; idx++) {
          let next: Shape3D | null = null;
          const rhsA = candidates[idx].shape.clone();
          try {
            const inter = enclosed.intersect(rhsA) as Shape3D;
            if (measureVolume(inter) > 1e-6) {
              next = inter;
            } else {
              inter.delete();
            }
          } catch {
            // Fall through to fuse if intersect rejects disjoint/tangent candidates
          } finally {
            rhsA.delete();
          }
          if (!next) {
            const rhsB = candidates[idx].shape.clone();
            try {
              next = enclosed.fuse(rhsB) as Shape3D;
            } finally {
              rhsB.delete();
            }
          }
          enclosed.delete();
          enclosed = next;
        }
        if (measureVolume(enclosed) <= 1e-6) {
          throw new Error('Enclose produced empty volume.');
        }
        if (!feature.keepTools) {
          const removeSet = new Set(candidates.map((c) => c.id));
          for (let i = activeSolids.length - 1; i >= 0; i--) {
            if (removeSet.has(activeSolids[i].id)) {
              activeSolids[i].shape.delete();
              activeSolids.splice(i, 1);
            }
          }
        }
        applyBooleanResult(
          activeSolids,
          enclosed,
          'new',
          ownerRef,
          feature.color,
          warnings,
        );
      } catch (err) {
        enclosed.delete();
        warnings.push(
          `Enclose "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'body-draft') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`${feature.name}: no solid body available for Body Draft.`);
        continue;
      }
      const angleDeg = resolveParam(
        feature,
        'angleDeg',
        feature.angleDeg,
        scope,
        warnings,
      );
      if (Math.abs(angleDeg) < 0.05) continue;

      const neutralAxis =
        feature.partingPlane === 'XY'
          ? 2
          : feature.partingPlane === 'XZ'
            ? 1
            : 0;
      try {
        if (!feature.bothSides) {
          const drafted = target.shape.draft(
            angleDeg,
            (f) =>
              f.when(({ element }) => {
                const c = element.center;
                const n = element.normalAt(c);
                const tup = n.toTuple();
                c.delete();
                n.delete();
                return Math.abs(tup[neutralAxis]) < 0.25;
              }),
            feature.partingPlane,
          );
          target.shape.delete();
          target.shape = drafted;
        } else {
          const splitPlane = createReplicadPlane(
            getOriginPlaneFrame(feature.partingPlane),
          );
          try {
            const splitRes = target.shape.split(splitPlane, 0);
            if (splitRes.on) splitRes.on.delete();
            const draftSide = (s: Shape3D, ang: number): Shape3D =>
              s.draft(
                ang,
                (f) =>
                  f.when(({ element }) => {
                    const c = element.center;
                    const n = element.normalAt(c);
                    const tup = n.toTuple();
                    c.delete();
                    n.delete();
                    return Math.abs(tup[neutralAxis]) < 0.25;
                  }),
                feature.partingPlane,
              );

            if (splitRes.positive && splitRes.negative) {
              const dPos = draftSide(splitRes.positive, angleDeg);
              const dNeg = draftSide(splitRes.negative, -angleDeg);
              splitRes.positive.delete();
              splitRes.negative.delete();
              try {
                const fused = dPos.fuse(dNeg) as Shape3D;
                target.shape.delete();
                target.shape = fused;
              } finally {
                dPos.delete();
                dNeg.delete();
              }
            } else if (splitRes.positive) {
              const dPos = draftSide(splitRes.positive, angleDeg);
              splitRes.positive.delete();
              target.shape.delete();
              target.shape = dPos;
            } else if (splitRes.negative) {
              const dNeg = draftSide(splitRes.negative, -angleDeg);
              splitRes.negative.delete();
              target.shape.delete();
              target.shape = dNeg;
            }
          } finally {
            splitPlane.delete();
          }
        }
        updateBodyProvenance(target, ownerRef);
      } catch (err) {
        warnings.push(
          `Body Draft "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'external-thread') {
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const majorD = clampDimension(
        resolveParam(
          feature,
          'majorDiameter',
          feature.majorDiameter,
          scope,
          warnings,
        ),
        'majorDiameter',
        feature.name,
        warnings,
      );
      const pitch = clampDimension(
        resolveParam(feature, 'pitch', feature.pitch, scope, warnings),
        'pitch',
        feature.name,
        warnings,
      );
      const length = clampDimension(
        resolveParam(feature, 'length', feature.length, scope, warnings),
        'length',
        feature.name,
        warnings,
      );
      const threadDepth = Math.min(
        majorD * 0.22,
        Math.max(0.15, resolveParam(feature, 'threadDepth', feature.threadDepth, scope, warnings)),
      );
      const rootR = Math.max(0.5, majorD / 2 - threadDepth);
      const core = makeCylinder(rootR, length, frame.origin, frame.normal);
      const halfSpan = Math.min(pitch * 0.36, threadDepth * 0.9);
      const threadLen = Math.max(pitch * 0.5, length - pitch * 0.3);
      const helixStart: Point = [
        frame.origin[0] + frame.normal[0] * (pitch * 0.15),
        frame.origin[1] + frame.normal[1] * (pitch * 0.15),
        frame.origin[2] + frame.normal[2] * (pitch * 0.15),
      ];
      let helixWire = makeHelix(
        pitch,
        threadLen,
        rootR * 0.96,
        helixStart,
        frame.normal,
        feature.leftHanded,
      );
      try {
        const ridgeSolid = new Sketch(helixWire).sweepSketch(
          (plane) =>
            draw([-threadDepth * 0.25, -halfSpan])
              .lineTo([threadDepth * 1.1, 0])
              .lineTo([-threadDepth * 0.25, halfSpan])
              .close()
              .sketchOnPlane(plane) as Sketch,
          { frenet: true },
        );
        let boltSolid: Shape3D;
        try {
          boltSolid = core.fuse(ridgeSolid) as Shape3D;
        } finally {
          core.delete();
          ridgeSolid.delete();
        }
        applyBooleanResult(
          activeSolids,
          boltSolid,
          feature.operation,
          ownerRef,
          feature.color,
          warnings,
        );
      } catch (err) {
        try {
          core.delete();
        } catch {
          // ignore
        }
        try {
          helixWire?.delete();
        } catch {
          // ignore
        }
        warnings.push(
          `External Thread "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'curve-pattern') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      const pathEntry = sketchRegistry.get(feature.pathSketchId);
      if (!target || !pathEntry) {
        warnings.push(
          `Curve Pattern "${feature.name}": missing target body or path sketch.`,
        );
        continue;
      }
      const wire = buildOpenOrClosedPathWire(
        pathEntry.feature,
        pathEntry.frame,
        globalVariables,
        scope,
        warnings,
      );
      if (!wire) {
        warnings.push(
          `Curve Pattern "${feature.name}": path sketch has no open/closed curve.`,
        );
        continue;
      }
      const count = Math.max(2, Math.min(32, Math.round(feature.count)));
      const wireEdges = wire.edges;
      try {
        const pts: Array<{ pt: [number, number, number]; angDeg: number }> = [];
        const total = wireEdges.length;
        if (total === 0) {
          warnings.push(`Curve Pattern "${feature.name}": curve has 0 edges.`);
          continue;
        }
        for (let k = 0; k < count; k++) {
          const uTotal = (k / Math.max(1, count - 1)) * total;
          const eIdx = Math.min(total - 1, Math.floor(uTotal));
          const localU = Math.min(1, Math.max(0, uTotal - eIdx));
          const edge = wireEdges[eIdx];
          const pVec = edge.pointAt(localU);
          const tVec = edge.tangentAt(localU);
          pts.push({
            pt: pVec.toTuple(),
            angDeg: (Math.atan2(tVec.y, tVec.x) * 180) / Math.PI,
          });
          pVec.delete();
          tVec.delete();
        }
        const p0 = pts[0];
        for (let k = 1; k < pts.length; k++) {
          const pk = pts[k];
          let inst = target.shape.clone();
          if (feature.alignToCurve) {
            const rotated = inst.rotate(
              pk.angDeg - p0.angDeg,
              p0.pt,
              [0, 0, 1],
            );
            inst.delete();
            inst = rotated;
          }
          const moved = inst.translate(
            pk.pt[0] - p0.pt[0],
            pk.pt[1] - p0.pt[1],
            pk.pt[2] - p0.pt[2],
          );
          inst.delete();
          applyBooleanResult(
            activeSolids,
            moved,
            feature.operation,
            { ...ownerRef, name: `${feature.name} #${k + 1}` },
            target.color,
            warnings,
          );
        }
      } catch (err) {
        warnings.push(
          `Curve Pattern "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const e of wireEdges) e.delete();
        wire.delete();
      }
      continue;
    }

    if (feature.type === 'delete-part') {
      const targets =
        feature.targetBodyIds.length > 0
          ? new Set(feature.targetBodyIds)
          : new Set(
              activeSolids.length > 0
                ? [activeSolids[activeSolids.length - 1].id]
                : [],
            );
      for (let i = activeSolids.length - 1; i >= 0; i--) {
        if (targets.has(activeSolids[i].id)) {
          activeSolids[i].shape.delete();
          activeSolids.splice(i, 1);
        }
      }
      continue;
    }

    if (feature.type === 'composite-part') {
      const selected =
        feature.bodyIds.length >= 2
          ? activeSolids.filter((b) => feature.bodyIds.includes(b.id))
          : activeSolids;
      if (selected.length < 2) {
        warnings.push(
          `Composite Part "${feature.name}": need at least 2 bodies to combine.`,
        );
        continue;
      }
      const clones = selected.map((s) => s.shape.clone());
      const compound = makeCompound(clones) as Shape3D;
      const removeSet = new Set(selected.map((s) => s.id));
      for (let i = activeSolids.length - 1; i >= 0; i--) {
        if (removeSet.has(activeSolids[i].id)) {
          activeSolids[i].shape.delete();
          activeSolids.splice(i, 1);
        }
      }
      applyBooleanResult(
        activeSolids,
        compound,
        'new',
        ownerRef,
        feature.color,
        warnings,
      );
      continue;
    }

    if (feature.type === 'surface') {
      try {
        if (feature.mode === 'offset') {
          const target =
            activeSolids.find((b) => b.id === feature.targetBodyId) ??
            activeSolids[activeSolids.length - 1];
          if (!target) {
            warnings.push(`Surface "${feature.name}": no solid body available.`);
            continue;
          }
          const allFaces = target.shape.faces;
          const idx = feature.faceIndices[0] ?? 0;
          const face = allFaces[idx];
          try {
            if (!face) {
              warnings.push(`Surface "${feature.name}": face #${idx} not found.`);
              continue;
            }
            const surf = makeOffset(face, feature.offsetMm);
            applyBooleanResult(
              activeSolids,
              surf,
              'new',
              ownerRef,
              feature.color ?? '#38bdf8',
              warnings,
            );
          } finally {
            for (const f of allFaces) {
              try {
                f.delete();
              } catch {
                // ignore
              }
            }
          }
        } else if (feature.mode === 'ruled') {
          const sectionEntries = feature.sketchIds
            .map((sid) => sketchRegistry.get(sid))
            .filter(
              (entry): entry is { feature: SketchFeature; frame: SketchPlaneFrame } =>
                entry !== undefined,
            )
            .map((entry) => ({
              drawings: buildSketchDrawings(
                entry.feature,
                warnings,
                resolvedVars,
                scope,
              ),
              frame: entry.frame,
            }))
            .filter((s) => s.drawings.length > 0);
          if (sectionEntries.length < 2) {
            warnings.push(
              `Ruled Surface "${feature.name}": select at least 2 valid closed sketches.`,
            );
            continue;
          }
          const ruledShape = loftSketchEntries(sectionEntries, true);
          if (ruledShape) {
            applyBooleanResult(
              activeSolids,
              ruledShape,
              'new',
              ownerRef,
              feature.color ?? '#38bdf8',
              warnings,
            );
          }
        } else if (feature.mode === 'boundary' || feature.mode === 'constrained') {
          const sectionEntries = feature.sketchIds
            .map((sid) => sketchRegistry.get(sid))
            .filter(
              (entry): entry is { feature: SketchFeature; frame: SketchPlaneFrame } =>
                entry !== undefined,
            )
            .map((entry) => ({
              drawings: buildSketchDrawings(
                entry.feature,
                warnings,
                resolvedVars,
                scope,
              ),
              frame: entry.frame,
            }))
            .filter((s) => s.drawings.length > 0);
          if (sectionEntries.length >= 2) {
            const smoothShape = loftSketchEntries(sectionEntries, false);
            if (smoothShape) {
              applyBooleanResult(
                activeSolids,
                smoothShape,
                'new',
                ownerRef,
                feature.color ?? '#38bdf8',
                warnings,
              );
            }
          } else if (sectionEntries.length === 1) {
            const p0 = sectionEntries[0].frame;
            const ext = Math.max(0.3, feature.thicknessMm || 0.4);
            const singleSolid = extrudeSketchDrawings(
              sectionEntries[0].drawings,
              p0,
              { depth: ext, symmetric: false, reverseDirection: false },
            );
            if (singleSolid) {
              applyBooleanResult(
                activeSolids,
                singleSolid,
                'new',
                ownerRef,
                feature.color ?? '#38bdf8',
                warnings,
              );
            }
          } else {
            // Constrained surface fallback dome patch when no multi-sketch pair selected
            const ext = Math.max(1, feature.extensionMm ?? 4);
            const pA = new Plane([0, 0, 0], [1, 0, 0], [0, 0, 1]);
            const pB = new Plane([0, 0, ext], [1, 0, 0], [0, 0, 1]);
            const sA = drawRectangle(36, 26).sketchOnPlane(pA) as Sketch;
            const sB = drawRectangle(22, 16).sketchOnPlane(pB) as Sketch;
            try {
              const patch = loft([sA.wire, sB.wire], { ruled: false });
              applyBooleanResult(
                activeSolids,
                patch,
                'new',
                ownerRef,
                feature.color ?? '#38bdf8',
                warnings,
              );
            } finally {
              pA.delete();
              pB.delete();
              sA.delete();
              sB.delete();
            }
          }
        } else if (feature.mode === 'move-boundary') {
          const target =
            activeSolids.find((b) => b.id === feature.targetBodyId) ??
            activeSolids[activeSolids.length - 1];
          if (!target) {
            warnings.push(`Surface "${feature.name}": no target body.`);
            continue;
          }
          const delta = feature.extensionMm ?? 6;
          const bb = target.shape.boundingBox.bounds;
          const span = Math.max(4, bb[1][0] - bb[0][0]);
          const scaleFactor = Math.max(0.2, (span + delta) / span);
          const scaled = target.shape
            .clone()
            .scale(scaleFactor, target.shape.boundingBox.center);
          target.shape.delete();
          target.shape = scaled as Shape3D;
        } else if (feature.mode === 'mutual-trim') {
          if (activeSolids.length >= 2) {
            const a = activeSolids[0];
            const b = activeSolids[1];
            const trimmed = a.shape.clone().cut(b.shape.clone());
            a.shape.delete();
            a.shape = trimmed as Shape3D;
          } else if (activeSolids.length === 1) {
            const a = activeSolids[0];
            const bb = a.shape.boundingBox.bounds;
            const cutter = makeBaseBox(
              Math.max(4, (bb[1][0] - bb[0][0]) * 0.5),
              Math.max(4, bb[1][1] - bb[0][1] + 4),
              Math.max(4, bb[1][2] - bb[0][2] + 4),
            ).translate(bb[1][0] * 0.5, (bb[0][1] + bb[1][1]) * 0.5, bb[0][2] - 2);
            try {
              const trimmed = a.shape.clone().cut(cutter);
              a.shape.delete();
              a.shape = trimmed as Shape3D;
            } finally {
              cutter.delete();
            }
          }
        } else {
          // mode === 'fill'
          const skEntry = sketchRegistry.get(feature.sketchIds[0] ?? '');
          if (!skEntry) {
            warnings.push(`Fill Surface "${feature.name}": target sketch not found.`);
            continue;
          }
          const drawings = buildSketchDrawings(
            skEntry.feature,
            warnings,
            resolvedVars,
            scope,
          );
          if (drawings.length === 0) continue;
          const thick = Math.max(0.2, feature.thicknessMm || 0.4);
          const fillSolid = extrudeSketchDrawings(drawings, skEntry.frame, {
            depth: thick,
            symmetric: false,
            reverseDirection: false,
          });
          if (fillSolid) {
            applyBooleanResult(
              activeSolids,
              fillSolid,
              'new',
              ownerRef,
              feature.color ?? '#38bdf8',
              warnings,
            );
          }
        }
      } catch (err) {
        warnings.push(
          `Surface "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'curve-3d') {
      if (feature.points.length < 2) {
        warnings.push(`3D Curve "${feature.name}": need at least 2 3D points.`);
        continue;
      }
      let wire = null as ReturnType<typeof assembleWire> | null;
      const tempEdges: Edge[] = [];
      try {
        if (feature.mode === 'fit-spline' || feature.mode === 'edit-curve') {
          const pts =
            feature.mode === 'edit-curve'
              ? feature.points.map((p, idx): [number, number, number] => [
                  p[0],
                  p[1] + (idx === 1 ? (feature.offsetMm ?? 4) : 0),
                  p[2] + (idx === 2 ? (feature.offsetMm ?? 4) * 0.5 : 0),
                ])
              : feature.points;
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'bridging') {
          const edge = makeBezierCurve(feature.points);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'projected') {
          const R = Math.max(6, feature.cylinderRadius ?? 20);
          const pts: Array<[number, number, number]> = [];
          for (let i = 0; i <= 12; i++) {
            const t = i / 12;
            const ang = (t - 0.5) * 1.4;
            pts.push([R * Math.cos(ang), R * Math.sin(ang), 4 + t * 22]);
          }
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'intersection') {
          const target = activeSolids[0];
          const bb = target ? target.shape.boundingBox.bounds : [[-15, -15, 0], [15, 15, 10]];
          const zMid = ((bb[0][2] + bb[1][2]) * 0.5) || 5;
          const pts: Array<[number, number, number]> = [
            [bb[0][0], bb[0][1], zMid],
            [bb[1][0], bb[0][1], zMid],
            [bb[1][0], bb[1][1], zMid],
            [bb[0][0], bb[1][1], zMid],
            [bb[0][0], bb[0][1], zMid],
          ];
          for (let i = 0; i < pts.length - 1; i++) tempEdges.push(makeLine(pts[i], pts[i + 1]));
          wire = assembleWire(tempEdges);
        } else if (feature.mode === 'trim') {
          const t0 = Math.max(0, Math.min(0.8, feature.tStart ?? 0.15));
          const t1 = Math.max(t0 + 0.1, Math.min(1, feature.tEnd ?? 0.85));
          const sample = (t: number): [number, number, number] => {
            const scaled = t * (feature.points.length - 1);
            const i = Math.min(feature.points.length - 2, Math.floor(scaled));
            const f = scaled - i;
            const a = feature.points[i];
            const b = feature.points[i + 1];
            return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
          };
          const pts: Array<[number, number, number]> = [];
          for (let i = 0; i <= 10; i++) pts.push(sample(t0 + ((t1 - t0) * i) / 10));
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'offset') {
          const off = feature.offsetMm ?? 5;
          const pts = feature.points.map((p): [number, number, number] => [p[0], p[1] + off, p[2] + off]);
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'isocline') {
          const R = Math.max(5, feature.cylinderRadius ?? 18);
          const slope = Math.tan(((feature.draftAngleDeg ?? 35) * Math.PI) / 180);
          const pts: Array<[number, number, number]> = [];
          for (let i = 0; i <= 14; i++) {
            const t = i / 14;
            const th = t * Math.PI * 1.2;
            const r = Math.max(3, R - t * 6 * slope);
            pts.push([r * Math.cos(th), r * Math.sin(th), t * 24]);
          }
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'isoparametric') {
          const R = Math.max(5, feature.cylinderRadius ?? 18);
          const uTheta = (feature.uvParam ?? 0.25) * Math.PI * 2;
          const pts: Array<[number, number, number]> = [];
          for (let i = 0; i <= 12; i++) {
            const th = uTheta + (i / 12) * Math.PI;
            pts.push([R * Math.cos(th), R * Math.sin(th), 12]);
          }
          const edge = makeBSplineApproximation(pts);
          tempEdges.push(edge);
          wire = assembleWire([edge]);
        } else if (feature.mode === 'composite') {
          const closedPts = [...feature.points, feature.points[0]];
          for (let i = 0; i < closedPts.length - 1; i++) {
            const p0 = closedPts[i];
            const p1 = closedPts[i + 1];
            if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) > 1e-4) {
              tempEdges.push(makeLine(p0, p1));
            }
          }
          if (tempEdges.length > 0) wire = assembleWire(tempEdges);
        } else {
          for (let i = 0; i < feature.points.length - 1; i++) {
            const p0 = feature.points[i];
            const p1 = feature.points[i + 1];
            if (
              Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) > 1e-4
            ) {
              tempEdges.push(makeLine(p0, p1));
            }
          }
          if (tempEdges.length > 0) {
            wire = assembleWire(tempEdges);
          }
        }
        if (!wire) {
          warnings.push(`3D Curve "${feature.name}": degenerate control points.`);
          continue;
        }
        const pipeR = Math.max(0.3, feature.pipeRadius || 1.2);
        const curveSolid = new Sketch(wire).sweepSketch(
          (plane) => drawCircle(pipeR).sketchOnPlane(plane) as Sketch,
          { frenet: true },
        );
        wire = null;
        applyBooleanResult(
          activeSolids,
          curveSolid,
          'new',
          ownerRef,
          feature.color ?? '#f472b6',
          warnings,
        );
      } catch (err) {
        try {
          wire?.delete();
        } catch {
          // ignore
        }
        warnings.push(
          `3D Curve "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const e of tempEdges) {
          try {
            e.delete();
          } catch {
            // ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'mate-connector') {
      const base = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const rad = (feature.rotZDeg * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const origin: [number, number, number] = [
        base.origin[0] +
          base.xDir[0] * feature.offsetX +
          base.yDir[0] * feature.offsetY +
          base.normal[0] * feature.offsetZ,
        base.origin[1] +
          base.xDir[1] * feature.offsetX +
          base.yDir[1] * feature.offsetY +
          base.normal[1] * feature.offsetZ,
        base.origin[2] +
          base.xDir[2] * feature.offsetX +
          base.yDir[2] * feature.offsetY +
          base.normal[2] * feature.offsetZ,
      ];
      const xDir: [number, number, number] = [
        base.xDir[0] * c + base.yDir[0] * s,
        base.xDir[1] * c + base.yDir[1] * s,
        base.xDir[2] * c + base.yDir[2] * s,
      ];
      const yDir: [number, number, number] = [
        -base.xDir[0] * s + base.yDir[0] * c,
        -base.xDir[1] * s + base.yDir[1] * c,
        -base.xDir[2] * s + base.yDir[2] * c,
      ];
      const mcFrame: SketchPlaneFrame = {
        origin,
        xDir,
        yDir,
        normal: base.normal,
      };
      constructionPlaneFrames.set(feature.id, mcFrame);
      constructionPlanes.push({
        featureId: feature.id,
        name: feature.name,
        frame: mcFrame,
      });
      continue;
    }

    if (feature.type === 'query-variable') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(
          `Query Variable "${feature.name}": target body not found.`,
        );
        continue;
      }
      const varKey = feature.variableName.trim();
      if (!varKey) continue;
      let val = 0;
      try {
        if (feature.metric === 'volume') {
          val = measureVolume(target.shape);
        } else if (feature.metric === 'area') {
          val = measureArea(target.shape);
        } else {
          const [[minX, minY, minZ], [maxX, maxY, maxZ]] =
            target.shape.boundingBox.bounds;
          val =
            feature.metric === 'bbox-x'
              ? maxX - minX
              : feature.metric === 'bbox-y'
                ? maxY - minY
                : maxZ - minZ;
        }
        scope[varKey] = val;
      } catch (err) {
        warnings.push(
          `Query Variable "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'frame') {
      const skEntry = sketchRegistry.get(feature.sketchId);
      if (!skEntry) {
        warnings.push(
          `Frame "${feature.name}": target sketch "${feature.sketchId}" not found.`,
        );
        continue;
      }
      const fw = clampDimension(
        resolveParam(feature, 'width', feature.width, scope, warnings),
        'width',
        feature.name,
        warnings,
      );
      const fh = clampDimension(
        resolveParam(feature, 'height', feature.height, scope, warnings),
        'height',
        feature.name,
        warnings,
      );
      const wt = Math.max(
        0.5,
        Math.min(
          Math.min(fw, fh) * 0.45,
          resolveParam(
            feature,
            'wallThickness',
            feature.wallThickness,
            scope,
            warnings,
          ),
        ),
      );

      const makeProfileDrawing = (solidCap = false) => {
        const halfW = fw / 2;
        const halfH = feature.profile === 'square-tube' ? fw / 2 : fh / 2;
        if (feature.profile === 'round-pipe') {
          const outer = drawCircle(halfW);
          if (solidCap) return outer;
          return outer.cut(drawCircle(Math.max(0.4, halfW - wt)));
        }
        if (
          feature.profile === 'square-tube' ||
          feature.profile === 'rect-tube' ||
          solidCap
        ) {
          const outer = drawRectangle(halfW * 2, halfH * 2);
          if (solidCap) return outer;
          return outer.cut(
            drawRectangle(
              Math.max(0.8, (halfW - wt) * 2),
              Math.max(0.8, (halfH - wt) * 2),
            ),
          );
        }
        if (feature.profile === 'c-channel') {
          return draw([-halfW, -halfH])
            .lineTo([halfW, -halfH])
            .lineTo([halfW, -halfH + wt])
            .lineTo([-halfW + wt, -halfH + wt])
            .lineTo([-halfW + wt, halfH - wt])
            .lineTo([halfW, halfH - wt])
            .lineTo([halfW, halfH])
            .lineTo([-halfW, halfH])
            .close();
        }
        if (feature.profile === 'l-angle') {
          return draw([-halfW, -halfH])
            .lineTo([halfW, -halfH])
            .lineTo([halfW, -halfH + wt])
            .lineTo([-halfW + wt, -halfH + wt])
            .lineTo([-halfW + wt, halfH])
            .lineTo([-halfW, halfH])
            .close();
        }
        // i-beam
        const webHalf = Math.max(0.4, wt / 2);
        return draw([-halfW, -halfH])
          .lineTo([halfW, -halfH])
          .lineTo([halfW, -halfH + wt])
          .lineTo([webHalf, -halfH + wt])
          .lineTo([webHalf, halfH - wt])
          .lineTo([halfW, halfH - wt])
          .lineTo([halfW, halfH])
          .lineTo([-halfW, halfH])
          .lineTo([-halfW, halfH - wt])
          .lineTo([-webHalf, halfH - wt])
          .lineTo([-webHalf, -halfH + wt])
          .lineTo([-halfW, -halfH + wt])
          .close();
      };

      const resolvedEnts = resolveSketchEntitiesWithDimensions(
        skEntry.feature,
        scope,
      ).filter((e) => !e.construction);

      let frameUnion: Shape3D | null = null;
      let totalCutMm = 0;
      const fuseIntoFrame = (piece: Shape3D) => {
        if (!frameUnion) {
          frameUnion = piece;
          return;
        }
        try {
          const fused: Shape3D = frameUnion.fuse(piece);
          frameUnion.delete();
          frameUnion = fused;
        } finally {
          piece.delete();
        }
      };

      try {
        const segmentJoints: Array<{
          p0: [number, number, number];
          p1: [number, number, number];
        }> = [];
        for (const ent of resolvedEnts) {
          const pts = sampleEntityPoints2D(ent, ent.kind === 'spline' ? 10 : 8);
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = plane2DToWorld(skEntry.frame, pts[i][0], pts[i][1]);
            const p1 = plane2DToWorld(
              skEntry.frame,
              pts[i + 1][0],
              pts[i + 1][1],
            );
            const dx = p1[0] - p0[0];
            const dy = p1[1] - p0[1];
            const dz = p1[2] - p0[2];
            const len = Math.hypot(dx, dy, dz);
            if (len < 0.2) continue;
            totalCutMm += len;
            segmentJoints.push({ p0, p1 });

            const dir: [number, number, number] = [dx / len, dy / len, dz / len];
            const segPlane = new Plane(p0, null, dir);
            const sk = makeProfileDrawing(false).sketchOnPlane(segPlane) as Sketch;
            try {
              const bar = sk.extrude(len) as Shape3D;
              fuseIntoFrame(bar);
            } finally {
              if ('delete' in sk && typeof sk.delete === 'function') sk.delete();
              segPlane.delete();
            }

            if (feature.addEndCaps) {
              const capPlane0 = new Plane(p0, null, dir);
              const capSk0 = makeProfileDrawing(true).sketchOnPlane(
                capPlane0,
              ) as Sketch;
              try {
                fuseIntoFrame(capSk0.extrude(-wt) as Shape3D);
              } finally {
                if ('delete' in capSk0 && typeof capSk0.delete === 'function') capSk0.delete();
                capPlane0.delete();
              }
              const capPlane1 = new Plane(p1, null, dir);
              const capSk1 = makeProfileDrawing(true).sketchOnPlane(
                capPlane1,
              ) as Sketch;
              try {
                fuseIntoFrame(capSk1.extrude(wt) as Shape3D);
              } finally {
                if ('delete' in capSk1 && typeof capSk1.delete === 'function') capSk1.delete();
                capPlane1.delete();
              }
            }
          }
        }

        if (feature.addGussets && segmentJoints.length >= 2) {
          const gusSize = Math.max(fw, fh) * 1.35;
          const basePlane = createReplicadPlane(skEntry.frame);
          try {
            for (let j = 0; j < segmentJoints.length - 1; j++) {
              const a = segmentJoints[j];
              const b = segmentJoints[j + 1];
              const distJoint = Math.hypot(
                b.p0[0] - a.p1[0],
                b.p0[1] - a.p1[1],
                b.p0[2] - a.p1[2],
              );
              if (distJoint > 1) continue;
              const uA = [a.p0[0] - a.p1[0], a.p0[1] - a.p1[1], a.p0[2] - a.p1[2]];
              const lenA = Math.hypot(uA[0], uA[1], uA[2]) || 1;
              const uB = [b.p1[0] - b.p0[0], b.p1[1] - b.p0[1], b.p1[2] - b.p0[2]];
              const lenB = Math.hypot(uB[0], uB[1], uB[2]) || 1;
              const cornerPt = a.p1;
              const pA: [number, number, number] = [
                cornerPt[0] + (uA[0] / lenA) * gusSize,
                cornerPt[1] + (uA[1] / lenA) * gusSize,
                cornerPt[2] + (uA[2] / lenA) * gusSize,
              ];
              const pB: [number, number, number] = [
                cornerPt[0] + (uB[0] / lenB) * gusSize,
                cornerPt[1] + (uB[1] / lenB) * gusSize,
                cornerPt[2] + (uB[2] / lenB) * gusSize,
              ];
              const to2D = (wPt: [number, number, number]): [number, number] => {
                const vx = wPt[0] - skEntry.frame.origin[0];
                const vy = wPt[1] - skEntry.frame.origin[1];
                const vz = wPt[2] - skEntry.frame.origin[2];
                return [
                  vx * skEntry.frame.xDir[0] +
                    vy * skEntry.frame.xDir[1] +
                    vz * skEntry.frame.xDir[2],
                  vx * skEntry.frame.yDir[0] +
                    vy * skEntry.frame.yDir[1] +
                    vz * skEntry.frame.yDir[2],
                ];
              };
              const c2 = to2D(cornerPt);
              const a2 = to2D(pA);
              const b2 = to2D(pB);
              const cross2D = Math.abs(
                (a2[0] - c2[0]) * (b2[1] - c2[1]) -
                  (a2[1] - c2[1]) * (b2[0] - c2[0]),
              );
              if (cross2D < 1) continue;
              const gusSk = draw(c2)
                .lineTo(a2)
                .lineTo(b2)
                .close()
                .sketchOnPlane(basePlane) as Sketch;
              try {
                const gusSolid = gusSk
                  .extrude(wt)
                  .translate(
                    -skEntry.frame.normal[0] * (wt / 2),
                    -skEntry.frame.normal[1] * (wt / 2),
                    -skEntry.frame.normal[2] * (wt / 2),
                  ) as Shape3D;
                fuseIntoFrame(gusSolid);
              } finally {
                gusSk.delete();
              }
            }
          } finally {
            basePlane.delete();
          }
        }

        if (!frameUnion) {
          warnings.push(`Frame "${feature.name}": no valid segments built.`);
          continue;
        }
        if (feature.trimMode && feature.trimMode !== 'none') {
          const bb = (frameUnion as Shape3D).boundingBox.bounds;
          const cutW = Math.max(6, (bb[1][0] - bb[0][0]) * 0.12);
          const trimmer = makeBaseBox(
            cutW,
            Math.max(10, bb[1][1] - bb[0][1] + 20),
            Math.max(10, bb[1][2] - bb[0][2] + 20),
          ).translate(bb[1][0] - cutW * 0.5 + 1, (bb[0][1] + bb[1][1]) * 0.5, bb[0][2] - 10);
          try {
            const trimmed = (frameUnion as Shape3D).clone().cut(trimmer);
            (frameUnion as Shape3D).delete();
            frameUnion = trimmed as Shape3D;
          } finally {
            trimmer.delete();
          }
        }
        applyBooleanResult(
          activeSolids,
          frameUnion,
          feature.operation,
          { ...ownerRef, name: `${feature.name} (${totalCutMm.toFixed(0)} mm)` },
          feature.color ?? '#f59e0b',
          warnings,
        );
      } catch (err) {
        (frameUnion as Shape3D | null)?.delete();
        warnings.push(`Frame "${feature.name}" failed: ${formatKernelError(err)}`);
      }
      continue;
    }

    if (feature.type === 'sheet-metal') {
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const W = clampDimension(
        resolveParam(feature, 'width', feature.width, scope, warnings),
        'width',
        feature.name,
        warnings,
      );
      const D = clampDimension(
        resolveParam(feature, 'depth', feature.depth, scope, warnings),
        'depth',
        feature.name,
        warnings,
      );
      const t = Math.max(
        0.4,
        resolveParam(feature, 'thickness', feature.thickness, scope, warnings),
      );
      const fH = Math.max(
        t * 2,
        resolveParam(feature, 'flangeHeight', feature.flangeHeight, scope, warnings),
      );
      const fAng = Math.max(
        15,
        Math.min(165, feature.flangeAngleDeg || 90),
      );
      const cb = Math.min(Math.max(0, feature.cornerBreakMm), Math.min(W, D) * 0.25);

      const baseDraw =
        cb > 0.2
          ? draw([-W / 2 + cb, -D / 2])
              .lineTo([W / 2 - cb, -D / 2])
              .lineTo([W / 2, -D / 2 + cb])
              .lineTo([W / 2, D / 2 - cb])
              .lineTo([W / 2 - cb, D / 2])
              .lineTo([-W / 2 + cb, D / 2])
              .lineTo([-W / 2, D / 2 - cb])
              .lineTo([-W / 2, -D / 2 + cb])
              .close()
          : drawRectangle(W, D);

      const xyPlane = new Plane([0, 0, 0], [1, 0, 0], [0, 0, 1]);
      let sheetLocal: Shape3D;
      try {
        const baseSk = baseDraw.sketchOnPlane(xyPlane) as Sketch;
        try {
          sheetLocal = baseSk.extrude(t) as Shape3D;
        } finally {
          if ('delete' in baseSk && typeof baseSk.delete === 'function') baseSk.delete();
        }
      } finally {
        xyPlane.delete();
      }

      const fuseLocal = (piece: Shape3D) => {
        try {
          const fused: Shape3D = sheetLocal.fuse(piece);
          sheetLocal.delete();
          sheetLocal = fused;
        } finally {
          piece.delete();
        }
      };

      try {
        if (feature.tabWidth > 0.5 && feature.tabLength > 0.5) {
          const tabBox = makeBaseBox(
            feature.tabLength + 0.4,
            Math.min(D - cb * 2, feature.tabWidth),
            t,
          ).translate(W / 2 + feature.tabLength / 2 - 0.2, 0, 0);
          fuseLocal(tabBox);
        }

        for (const edge of feature.flangeEdges) {
          const isFrontBack = edge === 'front' || edge === 'back';
          const span = Math.max(2, (isFrontBack ? W : D) - cb * 2);
          let fl = isFrontBack
            ? makeBaseBox(span, t, fH + 0.2)
            : makeBaseBox(t, span, fH + 0.2);

          if (feature.addHem) {
            const hemDepth = Math.min(fH * 0.45, Math.max(t * 2.5, 4));
            const hemBox = isFrontBack
              ? makeBaseBox(span, t, hemDepth).translate(
                  0,
                  edge === 'front' ? t : -t,
                  fH + 0.2 - hemDepth,
                )
              : makeBaseBox(t, span, hemDepth).translate(
                  edge === 'right' ? -t : t,
                  0,
                  fH + 0.2 - hemDepth,
                );
            const flHem = fl.fuse(hemBox) as Shape3D;
            fl.delete();
            hemBox.delete();
            fl = flHem;
          }

          let hingePt: Point = [0, 0, 0];
          let hingeAxis: Point = [1, 0, 0];
          let sign = 1;
          if (edge === 'front') {
            fl = fl.translate(0, -D / 2 + t / 2, t - 0.15) as Shape3D;
            hingePt = [0, -D / 2 + t / 2, t];
            hingeAxis = [1, 0, 0];
            sign = -(90 - fAng);
          } else if (edge === 'back') {
            fl = fl.translate(0, D / 2 - t / 2, t - 0.15) as Shape3D;
            hingePt = [0, D / 2 - t / 2, t];
            hingeAxis = [1, 0, 0];
            sign = 90 - fAng;
          } else if (edge === 'left') {
            fl = fl.translate(-W / 2 + t / 2, 0, t - 0.15) as Shape3D;
            hingePt = [-W / 2 + t / 2, 0, t];
            hingeAxis = [0, 1, 0];
            sign = 90 - fAng;
          } else {
            fl = fl.translate(W / 2 - t / 2, 0, t - 0.15) as Shape3D;
            hingePt = [W / 2 - t / 2, 0, t];
            hingeAxis = [0, 1, 0];
            sign = -(90 - fAng);
          }

          if (Math.abs(sign) > 0.1) {
            const rot = fl.rotate(sign, hingePt, hingeAxis) as Shape3D;
            fl.delete();
            fl = rot;
          }
          fuseLocal(fl);
        }

        const smMode = feature.subMode ?? 'standard';
        if (smMode === 'bend') {
          const bendWall = makeBaseBox(t, D * 0.9, fH).translate(0, 0, t);
          const ang = -(90 - fAng);
          const bent = Math.abs(ang) > 0.1 ? (bendWall.rotate(ang, [0, 0, t], [0, 1, 0]) as Shape3D) : bendWall;
          if (bent !== bendWall) bendWall.delete();
          fuseLocal(bent);
        } else if (smMode === 'jog') {
          const jH = Math.max(t * 1.5, feature.jogHeightMm ?? 8);
          const stepUp = makeBaseBox(t, D, jH + t).translate(W * 0.15, 0, t);
          const upperDeck = makeBaseBox(W * 0.35, D, t).translate(W * 0.32, 0, t + jH);
          fuseLocal(stepUp);
          fuseLocal(upperDeck);
        } else if (smMode === 'form') {
          const formRib = makeBaseBox(Math.min(18, W * 0.35), Math.min(12, D * 0.4), t * 2.5).translate(0, 0, t);
          fuseLocal(formRib);
        } else if (smMode === 'sm-loft') {
          const p0 = new Plane([0, 0, t], [1, 0, 0], [0, 0, 1]);
          const p1 = new Plane([0, 0, t + fH], [1, 0, 0], [0, 0, 1]);
          const s0 = drawRectangle(W * 0.6, D * 0.6).sketchOnPlane(p0) as Sketch;
          const s1 = drawCircle(Math.min(W, D) * 0.25).sketchOnPlane(p1) as Sketch;
          try {
            const lofted = loft([s0.wire, s1.wire], { ruled: true });
            const hollowed = lofted.shell(Math.max(0.5, t * 0.8), (f, s) => f.when(topMost(s)).parallelTo('XY'));
            lofted.delete();
            fuseLocal(hollowed as Shape3D);
          } catch {
            // keep base sheet if shell skips
          } finally {
            p0.delete();
            p1.delete();
            s0.delete();
            s1.delete();
          }
        } else if (smMode === 'make-joint' || smMode === 'corner') {
          const bridge = makeBaseBox(fH * 0.4, fH * 0.4, fH * 0.8).translate(-W * 0.5 + t, -D * 0.5 + t, t);
          fuseLocal(bridge);
        } else if (smMode === 'bend-relief') {
          const rel = Math.max(1.5, feature.bendReliefMm ?? 3);
          const notch = makeBaseBox(rel, rel * 2, t * 3).translate(-W * 0.5 + rel * 0.5, 0, -t);
          try {
            const cutOut = sheetLocal.clone().cut(notch);
            sheetLocal.delete();
            sheetLocal = cutOut as Shape3D;
          } finally {
            notch.delete();
          }
        } else if (smMode === 'flex-pcb') {
          const layers = Math.max(2, feature.flexLayers ?? 4);
          const traceH = Math.max(0.15, t / layers);
          const copper = makeBaseBox(W * 0.8, D * 0.4, traceH * 1.5).translate(0, 0, t);
          fuseLocal(copper);
        }

        const frameMat: Matrix4Tuple = [
          frame.xDir[0],
          frame.xDir[1],
          frame.xDir[2],
          0,
          frame.yDir[0],
          frame.yDir[1],
          frame.yDir[2],
          0,
          frame.normal[0],
          frame.normal[1],
          frame.normal[2],
          0,
          frame.origin[0],
          frame.origin[1],
          frame.origin[2],
          1,
        ];
        const worldSheet = transformShapeByMatrix4(sheetLocal, frameMat);
        sheetLocal.delete();
        applyBooleanResult(
          activeSolids,
          worldSheet,
          feature.operation,
          ownerRef,
          feature.color ?? '#94a3b8',
          warnings,
        );
      } catch (err) {
        sheetLocal.delete();
        warnings.push(
          `Sheet Metal "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'spur-gear') {
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const m = Math.max(
        0.5,
        resolveParam(feature, 'moduleMm', feature.moduleMm, scope, warnings),
      );
      const z = Math.max(
        6,
        Math.min(
          64,
          Math.round(
            resolveParam(feature, 'teeth', feature.teeth, scope, warnings),
          ),
        ),
      );
      const alpha =
        (Math.max(10, Math.min(30, feature.pressureAngleDeg || 20)) * Math.PI) /
        180;
      const thick = clampDimension(
        resolveParam(feature, 'thickness', feature.thickness, scope, warnings),
        'thickness',
        feature.name,
        warnings,
      );
      const rp = (m * z) / 2;
      const rb = rp * Math.cos(alpha);
      const ra = rp + m;
      const rf = Math.max(0.6, rp - 1.25 * m);
      const invAlpha = Math.tan(alpha) - alpha;
      const psiPitch = Math.PI / (2 * z) + invAlpha;

      const pts: Array<[number, number]> = [];
      for (let i = 0; i < z; i++) {
        const tc = (i / z) * Math.PI * 2;
        const stepCount = 4;
        // Left flank (-1): root -> tip (angle increases monotonically)
        for (let k = 0; k <= stepCount; k++) {
          const r = rf + (k / stepCount) * (ra - rf);
          let invR = 0;
          if (r > rb) {
            const phi = Math.acos(Math.min(1, rb / r));
            invR = Math.tan(phi) - phi;
          }
          const delta = Math.max(0.005, psiPitch - invR);
          const ang = tc - delta;
          pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
        }
        // Right flank (+1): tip -> root (angle increases monotonically)
        for (let k = stepCount; k >= 0; k--) {
          const r = rf + (k / stepCount) * (ra - rf);
          let invR = 0;
          if (r > rb) {
            const phi = Math.acos(Math.min(1, rb / r));
            invR = Math.tan(phi) - phi;
          }
          const delta = Math.max(0.005, psiPitch - invR);
          const ang = tc + delta;
          pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
        }
      }

      const pen = draw(pts[0]);
      for (let idx = 1; idx < pts.length; idx++) {
        pen.lineTo(pts[idx]);
      }
      const gearDrawing = pen.close();
      const plane = createReplicadPlane(frame);
      try {
        const gearSk = gearDrawing.sketchOnPlane(plane) as Sketch;
        let gearSolid: Shape3D;
        try {
          gearSolid = gearSk.extrude(thick) as Shape3D;
        } finally {
          gearSk.delete();
        }
        const boreD = Math.max(0, feature.boreDiameter);
        if (boreD > 0.5 && boreD < rf * 1.8) {
          const boreStart: Point = [
            frame.origin[0] - frame.normal[0] * 0.5,
            frame.origin[1] - frame.normal[1] * 0.5,
            frame.origin[2] - frame.normal[2] * 0.5,
          ];
          const boreCyl = makeCylinder(
            boreD / 2,
            thick + 1,
            boreStart,
            frame.normal,
          );
          try {
            const bored = gearSolid.cut(boreCyl) as Shape3D;
            gearSolid.delete();
            gearSolid = bored;
          } finally {
            boreCyl.delete();
          }
        }
        applyBooleanResult(
          activeSolids,
          gearSolid,
          feature.operation,
          ownerRef,
          feature.color ?? '#f59e0b',
          warnings,
        );
      } catch (err) {
        warnings.push(
          `Spur Gear "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        plane.delete();
      }
      continue;
    }

    if (feature.type === 'fill-pattern') {
      const frame = resolvePlaneRefFrame(
        feature.plane,
        feature.name,
        activeSolids,
        constructionPlaneFrames,
        warnings,
      );
      const bw = Math.max(4, feature.boundaryWidth);
      const bh = Math.max(4, feature.boundaryHeight);
      const cellD = Math.max(1.5, feature.cellDiameter);
      const spacing = Math.max(cellD + 0.8, feature.spacing);
      const depth = clampDimension(
        resolveParam(feature, 'depth', feature.depth, scope, warnings),
        'depth',
        feature.name,
        warnings,
      );

      const centers: Array<[number, number]> = [];
      const rowStep =
        feature.layout === 'hex' ? spacing * Math.sin(Math.PI / 3) : spacing;
      const halfW = bw / 2 - cellD / 2;
      const halfH = bh / 2 - cellD / 2;
      let rowIdx = 0;
      for (let y = -halfH; y <= halfH + 1e-4 && centers.length < 96; y += rowStep) {
        const stagger =
          feature.layout !== 'grid' && rowIdx % 2 === 1 ? spacing / 2 : 0;
        for (let x = -halfW + stagger; x <= halfW + 1e-4 && centers.length < 96; x += spacing) {
          if (Math.abs(x) <= halfW + 1e-3 && Math.abs(y) <= halfH + 1e-3) {
            centers.push([x, y]);
          }
        }
        rowIdx++;
      }

      if (centers.length === 0) {
        warnings.push(`Fill Pattern "${feature.name}": no cells fit inside boundary.`);
        continue;
      }

      const plane = createReplicadPlane(frame);
      const cellSolids: Shape3D[] = [];
      try {
        for (const [cx, cy] of centers) {
          const d =
            feature.cellShape === 'hex'
              ? drawPolysides(cellD / 2, 6).translate(cx, cy)
              : feature.cellShape === 'circle'
                ? drawCircle(cellD / 2).translate(cx, cy)
                : drawRectangle(cellD, cellD).translate(cx, cy);
          const sk = d.sketchOnPlane(plane) as Sketch;
          try {
            if (feature.operation === 'cut') {
              if (feature.plane.kind === 'face') {
                const solid = sk.extrude(-depth - 0.5) as Shape3D;
                const moved = solid.translate(
                  frame.normal[0] * 0.25,
                  frame.normal[1] * 0.25,
                  frame.normal[2] * 0.25,
                ) as Shape3D;
                solid.delete();
                cellSolids.push(moved);
              } else {
                const solid = sk.extrude(depth * 2) as Shape3D;
                const moved = solid.translate(
                  -frame.normal[0] * depth,
                  -frame.normal[1] * depth,
                  -frame.normal[2] * depth,
                ) as Shape3D;
                solid.delete();
                cellSolids.push(moved);
              }
            } else {
              cellSolids.push(sk.extrude(depth) as Shape3D);
            }
          } finally {
            sk.delete();
          }
        }
        const tool =
          cellSolids.length === 1
            ? cellSolids[0]
            : (makeCompound(cellSolids) as Shape3D);
        applyBooleanResult(
          activeSolids,
          tool,
          feature.operation,
          ownerRef,
          feature.color ?? '#38bdf8',
          warnings,
        );
      } catch (err) {
        for (const s of cellSolids) {
          try {
            s.delete();
          } catch {
            // ignore
          }
        }
        warnings.push(
          `Fill Pattern "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        plane.delete();
      }
      continue;
    }

    if (feature.type === 'custom-script') {
      const pA = Math.max(2, feature.paramA);
      const pB = Math.max(1, feature.paramB);
      const pC = Math.max(1, feature.paramC);
      try {
        let shape: Shape3D | null = null;
        if (feature.scriptKind === 'torus') {
          const xzPlane = new Plane([0, 0, 0], [1, 0, 0], [0, -1, 0]);
          const sk = drawCircle(Math.min(pB, pA * 0.6))
            .translate(pA, 0)
            .sketchOnPlane(xzPlane) as Sketch;
          try {
            shape = sk.revolve([0, 0, 1], { origin: [0, 0, 0] }) as Shape3D;
          } finally {
            xzPlane.delete();
          }
        } else if (feature.scriptKind === 'cone') {
          const p0 = new Plane([0, 0, 0], [1, 0, 0], [0, 0, 1]);
          const p1 = new Plane([0, 0, pC], [1, 0, 0], [0, 0, 1]);
          const sk0 = drawCircle(pA).sketchOnPlane(p0) as Sketch;
          const sk1 = drawCircle(Math.max(0.8, pB)).sketchOnPlane(p1) as Sketch;
          try {
            shape = loft([sk0.wire, sk1.wire], { ruled: true });
          } finally {
            p0.delete();
            p1.delete();
            sk0.delete();
            sk1.delete();
          }
        } else if (feature.scriptKind === 'prism-shell') {
          const xyP = new Plane([0, 0, 0], [1, 0, 0], [0, 0, 1]);
          const sk = drawPolysides(
            pA,
            Math.max(3, Math.min(12, Math.round(pB))),
          ).sketchOnPlane(xyP) as Sketch;
          try {
            const solid = sk.extrude(pC) as Shape3D;
            try {
              shape = solid.shell(Math.max(0.8, pA * 0.1), (f, s) =>
                f.when(topMost(s)).parallelTo('XY'),
              );
              solid.delete();
            } catch {
              shape = solid;
            }
          } finally {
            xyP.delete();
            sk.delete();
          }
        } else {
          // ribbed-flange
          const disk = makeCylinder(pA, pB, [0, 0, 0], [0, 0, 1]);
          const hole = makeCylinder(Math.max(1, pC), pB + 2, [0, 0, -1], [0, 0, 1]);
          try {
            shape = disk.cut(hole) as Shape3D;
          } finally {
            disk.delete();
            hole.delete();
          }
        }
        if (shape) {
          applyBooleanResult(
            activeSolids,
            shape,
            feature.operation,
            ownerRef,
            feature.color ?? '#a855f7',
            warnings,
          );
        }
      } catch (err) {
        warnings.push(
          `Custom Feature "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'derived') {
      try {
        const lib = buildLibraryPartSolid(feature.sourcePartId);
        let shp = lib.shape;
        const sc = Math.max(0.1, feature.scale || 1);
        if (Math.abs(sc - 1) > 1e-4) {
          const scaled = shp.scale(sc, [0, 0, 0]) as Shape3D;
          shp.delete();
          shp = scaled;
        }
        if (
          Math.abs(feature.offsetX) > 1e-4 ||
          Math.abs(feature.offsetY) > 1e-4 ||
          Math.abs(feature.offsetZ) > 1e-4
        ) {
          const moved = shp.translate(
            feature.offsetX,
            feature.offsetY,
            feature.offsetZ,
          ) as Shape3D;
          shp.delete();
          shp = moved;
        }
        applyBooleanResult(
          activeSolids,
          shp,
          feature.operation,
          ownerRef,
          feature.color ?? '#94a3b8',
          warnings,
        );
      } catch (err) {
        warnings.push(`Derived "${feature.name}" failed: ${formatKernelError(err)}`);
      }
      continue;
    }

    if (feature.type === 'tag-profile') {
      // Non-destructive metadata tagging for structural sketches
      continue;
    }

    if (feature.type === 'face-blend') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`Face Blend "${feature.name}": target body not found.`);
        continue;
      }
      const r = Math.max(0.2, feature.radius || 2);
      try {
        const allEdges = target.shape.edges;
        try {
          const indices =
            feature.faceIndicesA.length > 0 || feature.faceIndicesB.length > 0
              ? allEdges.slice(0, Math.max(1, Math.min(4, allEdges.length)))
              : allEdges;
          const blended = target.shape.fillet(r, (ef) => ef.inList(indices));
          target.shape.delete();
          target.shape = blended as Shape3D;
        } finally {
          for (const e of allEdges) {
            try {
              e.delete();
            } catch {
              // ignore
            }
          }
        }
      } catch {
        try {
          const blendedAll = target.shape.fillet(r);
          target.shape.delete();
          target.shape = blendedAll as Shape3D;
        } catch (err) {
          warnings.push(
            `Face Blend "${feature.name}" failed: ${formatKernelError(err)}`,
          );
        }
      }
      continue;
    }

    if (feature.type === 'wrap') {
      const skEntry = sketchRegistry.get(feature.sketchId);
      if (!skEntry) {
        warnings.push(`Wrap "${feature.name}": sketch not found.`);
        continue;
      }
      const R = Math.max(5, feature.cylinderRadius || 18);
      const t = Math.max(0.4, feature.thickness || 2.5);
      try {
        const drawings = buildSketchDrawings(
          skEntry.feature,
          warnings,
          resolvedVars,
          scope,
        );
        if (drawings.length === 0) {
          warnings.push(`Wrap "${feature.name}": no closed sketch profile.`);
          continue;
        }
        const [[minX, minY], [maxX, maxY]] = drawings[0].boundingBox.bounds;
        const height = Math.max(1, maxY - minY);
        const arcSpan = Math.max(0.15, Math.min(Math.PI * 1.95, (maxX - minX) / R));
        const midAngle = ((minX + maxX) * 0.5) / R;
        const a0 = midAngle - arcSpan * 0.5;
        const a1 = midAngle + arcSpan * 0.5;
        const am = (a0 + a1) * 0.5;
        const pOuter0: [number, number] = [(R + t) * Math.cos(a0), (R + t) * Math.sin(a0)];
        const pOuterM: [number, number] = [(R + t) * Math.cos(am), (R + t) * Math.sin(am)];
        const pOuter1: [number, number] = [(R + t) * Math.cos(a1), (R + t) * Math.sin(a1)];
        const innerR = Math.max(1, R - 0.5);
        const pInner0: [number, number] = [innerR * Math.cos(a0), innerR * Math.sin(a0)];
        const pInnerM: [number, number] = [innerR * Math.cos(am), innerR * Math.sin(am)];
        const pInner1: [number, number] = [innerR * Math.cos(a1), innerR * Math.sin(a1)];
        const arcDraw = draw(pInner0)
          .lineTo(pOuter0)
          .threePointsArcTo(pOuter1, pOuterM)
          .lineTo(pInner1)
          .threePointsArcTo(pInner0, pInnerM)
          .close();
        const xy = new Plane([0, 0, minY], [1, 0, 0], [0, 0, 1]);
        try {
          const sk = arcDraw.sketchOnPlane(xy) as Sketch;
          const wrapSolid = sk.extrude(height) as Shape3D;
          applyBooleanResult(
            activeSolids,
            wrapSolid,
            feature.operation,
            ownerRef,
            feature.color ?? '#f59e0b',
            warnings,
          );
        } finally {
          xy.delete();
        }
      } catch (err) {
        warnings.push(`Wrap "${feature.name}" failed: ${formatKernelError(err)}`);
      }
      continue;
    }

    if (feature.type === 'decal') {
      // Visual non-destructive face decal; rendered in CadViewport overlay
      continue;
    }

    if (feature.type === 'modify-fillet') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`Modify Fillet "${feature.name}": body not found.`);
        continue;
      }
      const r = Math.max(0.2, feature.newRadius || 2);
      const edges = target.shape.edges;
      try {
        const picked =
          feature.edgeIndices.length > 0
            ? feature.edgeIndices
                .map((i) => edges[i])
                .filter((e): e is Edge => e !== undefined)
            : edges.slice(0, Math.min(4, edges.length));
        if (picked.length > 0) {
          let next: Shape3D;
          try {
            next = (
              feature.removeFillet
                ? target.shape.chamfer(r, (ef) => ef.inList(picked))
                : target.shape.fillet(r, (ef) => ef.inList(picked))
            ) as Shape3D;
          } catch {
            next = (
              feature.removeFillet
                ? target.shape.chamfer(r, (ef) => ef.ofCurveType('LINE'))
                : target.shape.fillet(r, (ef) => ef.ofCurveType('LINE'))
            ) as Shape3D;
          }
          target.shape.delete();
          target.shape = next;
        }
      } catch (err) {
        warnings.push(
          `Modify Fillet "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      } finally {
        for (const e of edges) {
          try {
            e.delete();
          } catch {
            // ignore
          }
        }
      }
      continue;
    }

    if (feature.type === 'delete-face') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`Delete Face "${feature.name}": body not found.`);
        continue;
      }
      try {
        const allFaces = target.shape.faces;
        const idx = feature.faceIndices[0] ?? 0;
        const fInfo = extractTopologyInfos(target.shape, target.provenance).faceInfos[idx];
        for (const f of allFaces) {
          try {
            f.delete();
          } catch {
            // ignore
          }
        }
        if (fInfo?.frame && feature.heal) {
          const bb = target.shape.boundingBox.bounds;
          const span = Math.max(
            20,
            Math.hypot(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]) + 10,
          );
          const n = fInfo.frame.normal;
          const c = fInfo.frame.origin;
          const trimDepth = 1.5;
          const centerOffset = [
            c[0] - n[0] * (trimDepth * 0.5),
            c[1] - n[1] * (trimDepth * 0.5),
            c[2] - n[2] * (trimDepth * 0.5),
          ] as Point;
          const pl = new Plane(centerOffset, fInfo.frame.xDir, n);
          const trimDraw = drawRectangle(span, span).sketchOnPlane(pl) as Sketch;
          const trimBox = trimDraw.extrude(trimDepth + 2) as Shape3D;
          try {
            const healed = target.shape.clone().cut(trimBox);
            target.shape.delete();
            target.shape = healed as Shape3D;
          } finally {
            pl.delete();
            trimBox.delete();
          }
        }
      } catch (err) {
        warnings.push(
          `Delete Face "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    if (feature.type === 'replace-face') {
      const target =
        activeSolids.find((b) => b.id === feature.targetBodyId) ??
        activeSolids[activeSolids.length - 1];
      if (!target) {
        warnings.push(`Replace Face "${feature.name}": body not found.`);
        continue;
      }
      try {
        const bb = target.shape.boundingBox.bounds;
        const span = Math.max(
          30,
          Math.hypot(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]) + 20,
        );
        const frame = getOriginPlaneFrame(feature.planeId);
        const orig: Point = [
          frame.normal[0] * feature.offsetMm,
          frame.normal[1] * feature.offsetMm,
          frame.normal[2] * feature.offsetMm,
        ];
        const pl = new Plane(orig, frame.xDir, frame.normal);
        const sk = drawRectangle(span, span).sketchOnPlane(pl) as Sketch;
        const cutter = sk.extrude(span) as Shape3D;
        try {
          const next = target.shape.clone().cut(cutter);
          target.shape.delete();
          target.shape = next as Shape3D;
        } finally {
          pl.delete();
          if ('delete' in sk && typeof sk.delete === 'function') sk.delete();
          cutter.delete();
        }
      } catch (err) {
        warnings.push(
          `Replace Face "${feature.name}" failed: ${formatKernelError(err)}`,
        );
      }
      continue;
    }

    const unknownFeat = feature as { name: string; type: string };
    warnings.push(
      `Feature "${unknownFeat.name}" (${unknownFeat.type}) is unsupported.`,
    );
  }

  const bodies: SerializedBodyMesh[] = [];
  for (const record of activeSolids) {
    try {
      const faces = record.shape.mesh({
        tolerance: meshOptions.tolerance,
        angularTolerance: meshOptions.angularTolerance,
      });
      const edges = record.shape.meshEdges({
        tolerance: meshOptions.tolerance,
        angularTolerance: meshOptions.angularTolerance,
      });

      const faceCount = faces.faceGroups?.length ?? 0;
      const edgeCount = edges.edgeGroups?.length ?? 0;
      const { faceInfos, edgeInfos } = extractTopologyInfos(
        record.shape,
        record.provenance,
      );

      bodies.push({
        id: record.id,
        name: record.name,
        color: record.color,
        faces,
        edges,
        faceInfos,
        edgeInfos,
        summary: extractBodySummary(record, faceCount, edgeCount),
      });
    } catch (err) {
      warnings.push(
        `Tessellation for body "${record.name}" failed: ${formatKernelError(err)}`,
      );
    }
  }

  return {
    solids: activeSolids,
    bodies,
    resolvedSketchFrames,
    constructionPlanes,
    warnings,
  };
}

export function buildLibraryPartSolid(partId: LibraryPartId): ActiveBodyRecord {
  if (partId === 'lib-shaft') {
    const journal = makeCylinder(9, 44, [0, 0, 0], [0, 0, 1]);
    const flange = makeCylinder(14, 6, [0, 0, 44], [0, 0, 1]);
    try {
      const shape = journal.fuse(flange);
      return {
        id: 'lib-shaft',
        name: 'Stepped Shaft',
        color: '#94a3b8',
        shape,
      };
    } finally {
      journal.delete();
      flange.delete();
    }
  }

  if (partId === 'lib-plate') {
    const slab = makeBaseBox(80, 50, 10);
    const hole = makeCylinder(9, 14, [0, 0, -2], [0, 0, 1]);
    try {
      const shape = slab.cut(hole);
      return {
        id: 'lib-plate',
        name: 'Cover Plate',
        color: '#7aa2c4',
        shape,
      };
    } finally {
      slab.delete();
      hole.delete();
    }
  }

  // lib-spacer
  const outer = makeCylinder(14, 10, [0, 0, 0], [0, 0, 1]);
  const bore = makeCylinder(9, 14, [0, 0, -2], [0, 0, 1]);
  try {
    const shape = outer.cut(bore);
    return {
      id: 'lib-spacer',
      name: 'Spacer Ring',
      color: '#a3b1c6',
      shape,
    };
  } finally {
    outer.delete();
    bore.delete();
  }
}

export function buildLibraryPartMeshes(
  meshOptions: MeshTessellationOptions = { tolerance: 0.05, angularTolerance: 15 },
): Record<string, SerializedBodyMesh> {
  const partIds: LibraryPartId[] = [
    'lib-shaft',
    'lib-plate',
    'lib-spacer',
  ];
  const result: Record<string, SerializedBodyMesh> = {};

  for (const partId of partIds) {
    const record = buildLibraryPartSolid(partId);
    try {
      const faces = record.shape.mesh({
        tolerance: meshOptions.tolerance,
        angularTolerance: meshOptions.angularTolerance,
      });
      const edges = record.shape.meshEdges({
        tolerance: meshOptions.tolerance,
        angularTolerance: meshOptions.angularTolerance,
      });
      const faceCount = faces.faceGroups?.length ?? 0;
      const edgeCount = edges.edgeGroups?.length ?? 0;
      const { faceInfos, edgeInfos } = extractTopologyInfos(record.shape);

      result[partId] = {
        id: record.id,
        name: record.name,
        color: record.color,
        faces,
        edges,
        faceInfos,
        edgeInfos,
        summary: extractBodySummary(record, faceCount, edgeCount),
      };
    } finally {
      record.shape.delete();
    }
  }

  return result;
}

/**
 * Applies a column-major 4x4 homogeneous rigid transformation to a replicad Shape3D.
 */
export function transformShapeByMatrix4(
  shape: Shape3D,
  matrix: Matrix4Tuple,
): Shape3D {
  const oc = getOC();
  const trsf = new oc.gp_Trsf();
  trsf.SetValues(
    matrix[0],
    matrix[4],
    matrix[8],
    matrix[12],
    matrix[1],
    matrix[5],
    matrix[9],
    matrix[13],
    matrix[2],
    matrix[6],
    matrix[10],
    matrix[14],
  );
  const builder = new oc.BRepBuilderAPI_Transform(shape.wrapped, trsf, true);
  try {
    return cast(builder.Shape()) as Shape3D;
  } finally {
    builder.delete();
    trsf.delete();
  }
}

export interface InterferenceInstanceInput {
  instanceId: string;
  name: string;
  partId: AssemblyPartId;
  transform: Matrix4Tuple;
}

/**
 * Exact B-Rep interference detection between transformed assembly instances.
 * Uses 3D AABB pre-filtering followed by exact OCCT intersection volume measurement.
 */
export function detectAssemblyInterferences(
  instances: InterferenceInstanceInput[],
  resolveSolid: (partId: AssemblyPartId) => Shape3D | null,
): InterferencePair[] {
  const prepared: Array<{
    instanceId: string;
    name: string;
    shape: Shape3D;
    bounds: [[number, number, number], [number, number, number]];
  }> = [];
  const pairs: InterferencePair[] = [];

  try {
    for (const inst of instances) {
      const base = resolveSolid(inst.partId);
      if (!base) continue;
      const moved = transformShapeByMatrix4(base, inst.transform);
      const bb = moved.boundingBox;
      const [[minX, minY, minZ], [maxX, maxY, maxZ]] = bb.bounds;
      prepared.push({
        instanceId: inst.instanceId,
        name: inst.name,
        shape: moved,
        bounds: [
          [minX, minY, minZ],
          [maxX, maxY, maxZ],
        ],
      });
    }

    for (let i = 0; i < prepared.length; i++) {
      for (let j = i + 1; j < prepared.length; j++) {
        const a = prepared[i];
        const b = prepared[j];
        const [[ax0, ay0, az0], [ax1, ay1, az1]] = a.bounds;
        const [[bx0, by0, bz0], [bx1, by1, bz1]] = b.bounds;
        const eps = 1e-3;
        if (
          ax1 < bx0 + eps ||
          bx1 < ax0 + eps ||
          ay1 < by0 + eps ||
          by1 < ay0 + eps ||
          az1 < bz0 + eps ||
          bz1 < az0 + eps
        ) {
          continue;
        }

        let inter: Shape3D | null = null;
        try {
          inter = a.shape.clone().intersect(b.shape.clone()) as Shape3D;
          const vol = measureVolume(inter);
          if (vol > 0.05) {
            const c = inter.boundingBox.center;
            pairs.push({
              instanceAId: a.instanceId,
              instanceAName: a.name,
              instanceBId: b.instanceId,
              instanceBName: b.name,
              volumeMm3: Number(vol.toFixed(2)),
              center: [c[0], c[1], c[2]],
            });
          }
        } catch {
          // Tangent/disjoint pairs that trigger OCCT boolean errors produce no solid overlap
        } finally {
          if (inter) {
            try {
              inter.delete();
            } catch {
              // ignore
            }
          }
        }
      }
    }
  } finally {
    for (const item of prepared) {
      try {
        item.shape.delete();
      } catch {
        // ignore
      }
    }
  }

  return pairs;
}

/**
 * Assembly-level Cut / Hole Boolean feature applied to a specific body shape.
 */
export function evaluateAssemblyCutFeature(
  baseShape: Shape3D,
  cut: {
    kind: 'hole' | 'cut';
    radius: number;
    depth: number;
    position: [number, number, number];
    axis: AxisId;
  },
): Shape3D {
  const dir: [number, number, number] =
    cut.axis === 'X' ? [1, 0, 0] : cut.axis === 'Y' ? [0, 1, 0] : [0, 0, 1];
  const r = Math.max(0.5, cut.radius);
  const d = Math.max(0.5, cut.depth);
  const tool =
    cut.kind === 'hole'
      ? makeCylinder(r, d, cut.position, dir)
      : makeBaseBox(r * 2, r * 2, d).translate(
          cut.position[0],
          cut.position[1],
          cut.position[2],
        );
  try {
    const out = baseShape.clone().cut(tool);
    return measureVolume(out as Shape3D) > 0 ? (out as Shape3D) : baseShape.clone();
  } finally {
    tool.delete();
  }
}

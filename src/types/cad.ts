import type { SketchConstraint2D } from '../sketch/solver/types';

export type StudioMode = 'part' | 'assembly';

export type BooleanOperation = 'new' | 'union' | 'cut';

export type AxisId = 'X' | 'Y' | 'Z';

export type OriginPlaneId = 'XY' | 'XZ' | 'YZ';

export type DisplayMode = 'shaded-edges' | 'shaded' | 'wireframe';

export type ProjectionMode = 'perspective' | 'orthographic';

export type CameraPreset =
  | 'iso'
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'right'
  | 'left';

export type SelectionFilterMode = 'auto' | 'feature' | 'face' | 'edge';

export interface GlobalVariable {
  id: string;
  name: string;
  expression: string;
  value: number;
  unit: 'mm' | 'deg' | 'unitless';
  comment?: string;
  error?: string;
}

export interface ConfigurationPreset {
  id: string;
  name: string;
  variableOverrides: Record<string, string>;
}

export interface SketchPlaneFrame {
  origin: [number, number, number];
  xDir: [number, number, number];
  yDir: [number, number, number];
  normal: [number, number, number];
}

export interface CylinderAxisInfo {
  origin: [number, number, number];
  direction: [number, number, number];
  radius: number;
}

export interface FaceInfo {
  faceIndex: number;
  geomType: string;
  isPlanar: boolean;
  frame?: SketchPlaneFrame;
  axis?: CylinderAxisInfo;
  edgeIndices: number[];
  ownerFeatureId?: string;
  ownerFeatureName?: string;
}

export interface EdgeInfo {
  edgeIndex: number;
  geomType: string;
  length: number;
  startPoint: [number, number, number];
  endPoint: [number, number, number];
  ownerFeatureId?: string;
  ownerFeatureName?: string;
}

export type SketchTool =
  | 'select'
  | 'dimension'
  | 'line'
  | 'midpoint-line'
  | 'rectangle'
  | 'corner-rectangle'
  | 'aligned-rectangle'
  | 'circle'
  | 'circle-3pt'
  | 'arc'
  | 'center-arc'
  | 'tangent-arc'
  | 'elliptical-arc'
  | 'conic'
  | 'polygon'
  | 'circumscribed-polygon'
  | 'ellipse'
  | 'slot'
  | 'spline'
  | 'bezier'
  | 'trim'
  | 'extend'
  | 'split'
  | 'point'
  | 'text';

export type SketchDimensionKind =
  | 'line-length'
  | 'rect-width'
  | 'rect-height'
  | 'circle-radius'
  | 'circle-diameter'
  | 'arc-radius'
  | 'point-distance'
  | 'distance-x'
  | 'distance-y'
  | 'polygon-radius'
  | 'ellipse-rx'
  | 'ellipse-ry'
  | 'slot-width'
  | 'slot-length';

export type SketchAnchorKind =
  | 'origin'
  | 'center'
  | 'start'
  | 'end'
  | 'mid'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom';

export interface SketchDimension {
  id: string;
  kind: SketchDimensionKind;
  entityId: string;
  expression: string;
  value: number;
  offsetMm: number;
  pointA?: [number, number];
  pointB?: [number, number];
  entityBId?: string;
  anchorA?: SketchAnchorKind;
  anchorB?: SketchAnchorKind;
}

export type SketchPlaneRef =
  | { kind: 'origin'; planeId: OriginPlaneId }
  | {
      kind: 'face';
      bodyId: string;
      faceIndex: number;
      fallbackFrame: SketchPlaneFrame;
    }
  | {
      kind: 'plane-feature';
      planeFeatureId: string;
      fallbackFrame: SketchPlaneFrame;
    };

export interface ConstructionPlaneInfo {
  featureId: string;
  name: string;
  frame: SketchPlaneFrame;
}

export interface SketchVariable {
  id: string;
  name: string;
  value: number;
}

export interface SketchRectEntity {
  id: string;
  kind: 'rectangle';
  cx: number;
  cy: number;
  width: number;
  height: number;
  cornerRadius?: number;
  cornerChamfer?: number;
  rotationDeg?: number;
  widthVar?: string;
  heightVar?: string;
  construction?: boolean;
}

export interface SketchCircleEntity {
  id: string;
  kind: 'circle';
  cx: number;
  cy: number;
  radius: number;
  radiusVar?: string;
  construction?: boolean;
}

export interface SketchLineEntity {
  id: string;
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthVar?: string;
  construction?: boolean;
}

export interface SketchArcEntity {
  id: string;
  kind: 'arc';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
  construction?: boolean;
}

export interface SketchPolygonEntity {
  id: string;
  kind: 'polygon';
  cx: number;
  cy: number;
  radius: number;
  sides: number;
  circumscribed?: boolean;
  rotationDeg?: number;
  radiusVar?: string;
  construction?: boolean;
}

export interface SketchEllipseEntity {
  id: string;
  kind: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotationDeg?: number;
  rxVar?: string;
  ryVar?: string;
  construction?: boolean;
}

export interface SketchSlotEntity {
  id: string;
  kind: 'slot';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  widthVar?: string;
  construction?: boolean;
}

export interface SketchSplineEntity {
  id: string;
  kind: 'spline';
  points: Array<[number, number]>;
  closed: boolean;
  construction?: boolean;
}

export interface SketchBezierEntity {
  id: string;
  kind: 'bezier';
  points: Array<[number, number]>;
  closed: boolean;
  construction?: boolean;
}

export interface SketchConicEntity {
  id: string;
  kind: 'conic';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  rho: number;
  construction?: boolean;
}

export interface SketchPointEntity {
  id: string;
  kind: 'point';
  x: number;
  y: number;
  fixed?: boolean;
  construction?: boolean;
}

export interface SketchTextEntity {
  id: string;
  kind: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
  rotationDeg?: number;
  construction?: boolean;
}

export interface SketchEllipticalArcEntity {
  id: string;
  kind: 'elliptical-arc';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  startAngleDeg: number;
  endAngleDeg: number;
  rotationDeg?: number;
  construction?: boolean;
}

export type SketchEntity =
  | SketchRectEntity
  | SketchCircleEntity
  | SketchLineEntity
  | SketchArcEntity
  | SketchEllipticalArcEntity
  | SketchPolygonEntity
  | SketchEllipseEntity
  | SketchSlotEntity
  | SketchSplineEntity
  | SketchBezierEntity
  | SketchConicEntity
  | SketchPointEntity
  | SketchTextEntity;

export interface BaseFeatureNode {
  id: string;
  name: string;
  suppressed: boolean;
  color?: string;
  /** Maps parameter keys (e.g. 'width', 'radius', 'depth') to formula expressions / GlobalVariable names */
  paramBindings?: Record<string, string>;
}

export interface BoxFeature extends BaseFeatureNode {
  type: 'box';
  width: number;
  depth: number;
  height: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  centered: boolean;
  operation: BooleanOperation;
}

export interface CylinderFeature extends BaseFeatureNode {
  type: 'cylinder';
  radius: number;
  height: number;
  axis: AxisId;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  centered: boolean;
  operation: BooleanOperation;
}

export interface SketchAppliedConstraint {
  id: string;
  type: string;
  entityIds: string[];
  label: string;
}

export interface SketchImageOverlay {
  id: string;
  name: string;
  dataUrl: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  opacity?: number;
}

export interface SketchFeature extends BaseFeatureNode {
  type: 'sketch';
  plane: SketchPlaneRef;
  entities: SketchEntity[];
  variables: SketchVariable[];
  constraints: SketchConstraint2D[];
  dimensions?: SketchDimension[];
  appliedConstraints?: SketchAppliedConstraint[];
  referenceImages?: SketchImageOverlay[];
}

export interface OffsetPlaneFeature extends BaseFeatureNode {
  type: 'plane';
  basePlane: OriginPlaneId | 'face';
  faceRef?: {
    bodyId: string;
    faceIndex: number;
    fallbackFrame: SketchPlaneFrame;
  };
  offsetMm: number;
  angleDeg?: number;
  tiltAxis?: 'U' | 'V';
}

export interface ExtrudeFeature extends BaseFeatureNode {
  type: 'extrude';
  sketchId: string;
  depth: number;
  symmetric: boolean;
  reverseDirection: boolean;
  draftAngleDeg?: number;
  twistAngleDeg?: number;
  operation: BooleanOperation;
}

export interface CutFeature extends BaseFeatureNode {
  type: 'cut';
  sketchId: string;
  depth: number;
  throughAll: boolean;
  reverseDirection: boolean;
}

export type EdgeSelectionMode = 'edges' | 'all' | 'vertical' | 'top' | 'bottom';

export interface FilletFeature extends BaseFeatureNode {
  type: 'fillet';
  targetBodyId: string;
  selectionMode: EdgeSelectionMode;
  edgeIndices: number[];
  radius: number;
}

export interface ChamferFeature extends BaseFeatureNode {
  type: 'chamfer';
  targetBodyId: string;
  selectionMode: EdgeSelectionMode;
  edgeIndices: number[];
  distance: number;
}

export type RevolveAxisKind = 'U' | 'V' | 'X' | 'Y' | 'Z';

export interface RevolveFeature extends BaseFeatureNode {
  type: 'revolve';
  sketchId: string;
  axis: RevolveAxisKind;
  axisOffsetMm: number;
  angleDeg: number;
  operation: BooleanOperation;
}

export interface LoftFeature extends BaseFeatureNode {
  type: 'loft';
  sketchIds: string[];
  ruled: boolean;
  operation: BooleanOperation;
}

export interface SweepFeature extends BaseFeatureNode {
  type: 'sweep';
  profileSketchId: string;
  pathSketchId: string;
  frenet: boolean;
  operation: BooleanOperation;
}

export interface BooleanFeature extends BaseFeatureNode {
  type: 'boolean';
  operation: 'union' | 'cut' | 'intersect';
  targetBodyId: string;
  toolBodyId: string;
  keepTools?: boolean;
}

export interface ShellFeature extends BaseFeatureNode {
  type: 'shell';
  targetBodyId: string;
  thickness: number;
  openFaceMode: 'faces' | 'top' | 'bottom' | 'none';
  faceIndices: number[];
  outward?: boolean;
}

export interface DraftFeature extends BaseFeatureNode {
  type: 'draft';
  targetBodyId: string;
  angleDeg: number;
  neutralPlane: OriginPlaneId;
  faceMode: 'vertical' | 'faces';
  faceIndices: number[];
}

export type HoleType = 'simple' | 'counterbore' | 'countersunk';

export interface HoleFeature extends BaseFeatureNode {
  type: 'hole';
  holeType: HoleType;
  plane: SketchPlaneRef;
  x: number;
  y: number;
  diameter: number;
  depth: number;
  throughAll: boolean;
  cboreDiameter?: number;
  cboreDepth?: number;
  csinkDiameter?: number;
  csinkAngleDeg?: number;
}

export interface LinearPatternFeature extends BaseFeatureNode {
  type: 'linear-pattern';
  targetBodyId: string;
  axis1: AxisId;
  count1: number;
  spacing1: number;
  axis2?: AxisId;
  count2: number;
  spacing2: number;
  operation: 'new' | 'union';
}

export interface CircularPatternFeature extends BaseFeatureNode {
  type: 'circular-pattern';
  targetBodyId: string;
  axis: AxisId;
  centerX: number;
  centerY: number;
  centerZ: number;
  count: number;
  totalAngleDeg: number;
  equalSpacing: boolean;
  operation: 'new' | 'union';
}

export interface MirrorFeature extends BaseFeatureNode {
  type: 'mirror';
  targetBodyId: string;
  mirrorPlane: OriginPlaneId | 'plane-feature';
  planeFeatureId?: string;
  operation: 'new' | 'union';
}

export interface SplitFeature extends BaseFeatureNode {
  type: 'split';
  targetBodyId: string;
  splitPlane: OriginPlaneId | 'plane-feature';
  planeFeatureId?: string;
  offsetMm: number;
  keep: 'both' | 'positive' | 'negative';
}

export interface TransformFeature extends BaseFeatureNode {
  type: 'transform';
  targetBodyId: string;
  mode: 'translate' | 'rotate' | 'scale';
  tx: number;
  ty: number;
  tz: number;
  rotAxis: AxisId;
  rotAngleDeg: number;
  scaleFactor: number;
  copy: boolean;
}

export interface RibFeature extends BaseFeatureNode {
  type: 'rib';
  sketchId: string;
  thickness: number;
  depth: number;
  reverse?: boolean;
  operation: 'union' | 'new';
  thicknessVar?: string;
  depthVar?: string;
}

export interface MoveFaceFeature extends BaseFeatureNode {
  type: 'move-face';
  targetBodyId: string;
  faceIndices: number[];
  distance: number;
  distanceVar?: string;
}

export interface HelixFeature extends BaseFeatureNode {
  type: 'helix';
  plane: SketchPlaneRef;
  radius: number;
  pitch: number;
  height: number;
  wireRadius: number;
  leftHanded: boolean;
  operation: BooleanOperation;
  radiusVar?: string;
  pitchVar?: string;
  heightVar?: string;
}

export interface ImportedBodyFeature extends BaseFeatureNode {
  type: 'import';
  importId: string;
  fileName: string;
  format: 'step' | 'stl';
}

export interface ThickenFeature extends BaseFeatureNode {
  type: 'thicken';
  targetBodyId: string;
  faceIndices: number[];
  thickness: number;
  symmetric: boolean;
  operation: BooleanOperation;
}

export interface EncloseFeature extends BaseFeatureNode {
  type: 'enclose';
  bodyIds: string[];
  keepTools: boolean;
}

export interface BodyDraftFeature extends BaseFeatureNode {
  type: 'body-draft';
  targetBodyId: string;
  partingPlane: OriginPlaneId;
  angleDeg: number;
  bothSides: boolean;
}

export interface ExternalThreadFeature extends BaseFeatureNode {
  type: 'external-thread';
  plane: SketchPlaneRef;
  majorDiameter: number;
  pitch: number;
  length: number;
  threadDepth: number;
  leftHanded: boolean;
  operation: BooleanOperation;
}

export interface CurvePatternFeature extends BaseFeatureNode {
  type: 'curve-pattern';
  targetBodyId: string;
  pathSketchId: string;
  count: number;
  alignToCurve: boolean;
  operation: 'new' | 'union';
}

export interface DeletePartFeature extends BaseFeatureNode {
  type: 'delete-part';
  targetBodyIds: string[];
}

export interface CompositePartFeature extends BaseFeatureNode {
  type: 'composite-part';
  bodyIds: string[];
  closed: boolean;
}

export interface SurfaceFeature extends BaseFeatureNode {
  type: 'surface';
  mode:
    | 'offset'
    | 'ruled'
    | 'fill'
    | 'boundary'
    | 'move-boundary'
    | 'mutual-trim'
    | 'constrained';
  targetBodyId?: string;
  faceIndices: number[];
  sketchIds: string[];
  offsetMm: number;
  thicknessMm: number;
  extensionMm?: number;
}

export interface FaceBlendFeature extends BaseFeatureNode {
  type: 'face-blend';
  targetBodyId: string;
  faceIndicesA: number[];
  faceIndicesB: number[];
  radius: number;
}

export interface WrapFeature extends BaseFeatureNode {
  type: 'wrap';
  sketchId: string;
  targetBodyId: string;
  cylinderRadius: number;
  thickness: number;
  operation: BooleanOperation;
}

export interface DecalFeature extends BaseFeatureNode {
  type: 'decal';
  targetBodyId: string;
  faceIndex: number;
  label: string;
  width: number;
  height: number;
  rotationDeg?: number;
  imageDataUrl?: string;
}

export interface ModifyFilletFeature extends BaseFeatureNode {
  type: 'modify-fillet';
  targetBodyId: string;
  edgeIndices: number[];
  newRadius: number;
  removeFillet?: boolean;
}

export interface DeleteFaceFeature extends BaseFeatureNode {
  type: 'delete-face';
  targetBodyId: string;
  faceIndices: number[];
  heal: boolean;
}

export interface ReplaceFaceFeature extends BaseFeatureNode {
  type: 'replace-face';
  targetBodyId: string;
  faceIndex: number;
  planeId: OriginPlaneId;
  offsetMm: number;
}

export interface Curve3DFeature extends BaseFeatureNode {
  type: 'curve-3d';
  mode:
    | 'fit-spline'
    | 'bridging'
    | 'routing'
    | 'projected'
    | 'composite'
    | 'intersection'
    | 'trim'
    | 'offset'
    | 'isocline'
    | 'isoparametric'
    | 'edit-curve';
  points: Array<[number, number, number]>;
  pipeRadius: number;
  offsetMm?: number;
  tStart?: number;
  tEnd?: number;
  draftAngleDeg?: number;
  uvParam?: number;
  cylinderRadius?: number;
}

export interface DerivedFeature extends BaseFeatureNode {
  type: 'derived';
  sourcePartId: 'lib-shaft' | 'lib-plate' | 'lib-spacer';
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  operation: BooleanOperation;
}

export interface TagProfileFeature extends BaseFeatureNode {
  type: 'tag-profile';
  sketchId: string;
  standard: string;
  profileName: string;
  material: string;
}

export interface MateConnectorFeature extends BaseFeatureNode {
  type: 'mate-connector';
  plane: SketchPlaneRef;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotZDeg: number;
}

export interface QueryVariableFeature extends BaseFeatureNode {
  type: 'query-variable';
  variableName: string;
  targetBodyId: string;
  metric: 'volume' | 'area' | 'bbox-x' | 'bbox-y' | 'bbox-z';
}

export type FrameProfileKind =
  | 'square-tube'
  | 'rect-tube'
  | 'round-pipe'
  | 'c-channel'
  | 'l-angle'
  | 'i-beam';

export interface FrameFeature extends BaseFeatureNode {
  type: 'frame';
  sketchId: string;
  profile: FrameProfileKind;
  width: number;
  height: number;
  wallThickness: number;
  addEndCaps: boolean;
  addGussets: boolean;
  trimMode?: 'none' | 'miter' | 'butt' | 'trim-to-face';
  operation: BooleanOperation;
}

export type SheetMetalEdgeId = 'front' | 'back' | 'left' | 'right';

export interface SheetMetalFeature extends BaseFeatureNode {
  type: 'sheet-metal';
  plane: SketchPlaneRef;
  width: number;
  depth: number;
  thickness: number;
  bendRadius: number;
  kFactor: number;
  flangeHeight: number;
  flangeAngleDeg: number;
  flangeEdges: SheetMetalEdgeId[];
  addHem: boolean;
  cornerBreakMm: number;
  tabWidth: number;
  tabLength: number;
  subMode?:
    | 'standard'
    | 'bend'
    | 'jog'
    | 'form'
    | 'sm-loft'
    | 'make-joint'
    | 'corner'
    | 'bend-relief'
    | 'flex-pcb';
  jogHeightMm?: number;
  bendReliefMm?: number;
  flexLayers?: number;
  finished?: boolean;
  operation: BooleanOperation;
}

export interface SpurGearFeature extends BaseFeatureNode {
  type: 'spur-gear';
  plane: SketchPlaneRef;
  moduleMm: number;
  teeth: number;
  pressureAngleDeg: number;
  thickness: number;
  boreDiameter: number;
  operation: BooleanOperation;
}

export interface FillPatternFeature extends BaseFeatureNode {
  type: 'fill-pattern';
  plane: SketchPlaneRef;
  layout: 'hex' | 'grid' | 'staggered';
  boundaryWidth: number;
  boundaryHeight: number;
  cellDiameter: number;
  spacing: number;
  depth: number;
  cellShape: 'hex' | 'circle' | 'square';
  operation: BooleanOperation;
}

export interface CustomScriptFeature extends BaseFeatureNode {
  type: 'custom-script';
  scriptKind: 'torus' | 'cone' | 'prism-shell' | 'ribbed-flange';
  paramA: number;
  paramB: number;
  paramC: number;
  operation: BooleanOperation;
}

export type FeatureNode =
  | BoxFeature
  | CylinderFeature
  | OffsetPlaneFeature
  | SketchFeature
  | ExtrudeFeature
  | CutFeature
  | FilletFeature
  | ChamferFeature
  | RevolveFeature
  | LoftFeature
  | SweepFeature
  | BooleanFeature
  | ShellFeature
  | DraftFeature
  | HoleFeature
  | LinearPatternFeature
  | CircularPatternFeature
  | MirrorFeature
  | SplitFeature
  | TransformFeature
  | RibFeature
  | MoveFaceFeature
  | HelixFeature
  | ImportedBodyFeature
  | ThickenFeature
  | EncloseFeature
  | BodyDraftFeature
  | ExternalThreadFeature
  | CurvePatternFeature
  | DeletePartFeature
  | CompositePartFeature
  | SurfaceFeature
  | Curve3DFeature
  | MateConnectorFeature
  | QueryVariableFeature
  | FrameFeature
  | SheetMetalFeature
  | SpurGearFeature
  | FillPatternFeature
  | CustomScriptFeature
  | FaceBlendFeature
  | WrapFeature
  | DecalFeature
  | ModifyFilletFeature
  | DeleteFaceFeature
  | ReplaceFaceFeature
  | DerivedFeature
  | TagProfileFeature;

export type SelectionTarget =
  | { kind: 'feature'; featureId: string }
  | { kind: 'plane'; planeId: OriginPlaneId }
  | { kind: 'face'; bodyId: string; faceIndex: number }
  | { kind: 'edges'; bodyId: string; edgeIndices: number[] }
  | { kind: 'body'; bodyId: string }
  | null;

export interface HoveredFaceTarget {
  bodyId: string;
  faceIndex: number;
}

export interface HoveredEdgeTarget {
  bodyId: string;
  edgeIndex: number;
}

export interface BodyBoundingBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface BodySummary {
  id: string;
  name: string;
  color: string;
  faceCount: number;
  edgeCount: number;
  volume?: number;
  area?: number;
  boundingBox: BodyBoundingBox;
}

export type ExportFormat = 'step' | 'stl';

export type KernelStatus = 'booting' | 'ready' | 'regenerating' | 'error';

export interface CameraCommand {
  preset: CameraPreset | 'fit' | 'align-plane';
  frame?: SketchPlaneFrame;
  nonce: number;
}

export interface SectionViewConfig {
  enabled: boolean;
  plane: OriginPlaneId;
  offsetMm: number;
  flipped: boolean;
}

export interface MeasurePick {
  id: string;
  label: string;
  point: [number, number, number];
  normal?: [number, number, number];
  axisDir?: [number, number, number];
  length?: number;
  radius?: number;
}

export interface MeasureToolState {
  active: boolean;
  picks: MeasurePick[];
}

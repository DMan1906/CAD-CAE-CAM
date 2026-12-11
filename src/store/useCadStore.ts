import { create } from 'zustand';
import {
  composeMatrix4,
  computeGroupRelativeTransforms,
  expandAssemblyPatterns,
  IDENTITY_MATRIX4,
  interpolateNamedPositions,
  solveAssemblyMates,
} from '../assembly/mateSolver';
import {
  getMateTypeMeta,
  isLibraryPartId,
  type AssemblyConfiguration,
  type AssemblyCutFeature,
  type AssemblyDocument,
  type AssemblyGroup,
  type AssemblyMeshesMap,
  type AssemblyMirror,
  type AssemblyNamedPosition,
  type AssemblyPartId,
  type AssemblyPattern,
  type AssemblyRelation,
  type AssemblyRelationKind,
  type AssemblySelectionTarget,
  type ExplodeConfig,
  type InterferencePair,
  type MateConstraint,
  type MateCreationDraft,
  type MateDiagnostic,
  type MateReference,
  type MateType,
  type Matrix4Tuple,
  type PartInstance,
} from '../assembly/types';
import type { MaterialPresetId } from '../utils/materials';
import { DEMO_PRESETS, type DemoPresetId } from '../utils/demoPresets';
import { cadClient } from '../kernel/cadClient';
import type { SerializedBodyMesh } from '../kernel/protocol';
import {
  applyDimensionValueToEntity,
  applyInterEntityDimension,
  createMirrorSketchEntity,
  createOffsetSketchEntity,
  createPatternSketchEntities,
  getOriginPlaneFrame,
  insertControlPointOnCurve,
  isInterEntityDimensionKind,
} from '../sketch/planeMath';
import { newtonSketchSolver } from '../sketch/solver/newtonSolver';
import type { SketchEntity2D as SolverEntity2D } from '../sketch/solver/types';
import {
  applyCornerBetweenLines,
  extendSketchLine,
  intersectBodyMeshWithSketchPlane,
  parseDxfToSketchEntities,
  projectBRepEdgesToSketch,
  splitSketchEntity,
  transformSketchEntities,
  trimSketchLine,
} from '../sketch/sketchModifiers';
import {
  evaluateExpression,
  evaluateGlobalVariables,
} from '../utils/expressionEval';
import {
  loadWorkspaceFromLocalStorage,
  mergeImportedTabs,
  parseWorkspaceProject,
  saveWorkspaceToLocalStorage,
  serializeWorkspaceProject,
} from '../utils/projectFiles';
import type {
  WorkspaceAssemblyTab,
  WorkspacePartStudioTab,
  WorkspaceTab,
} from '../types/workspace';
import type {
  BodyDraftFeature,
  BooleanFeature,
  BoxFeature,
  CameraCommand,
  CameraPreset,
  ChamferFeature,
  CircularPatternFeature,
  CompositePartFeature,
  ConfigurationPreset,
  ConstructionPlaneInfo,
  CurvePatternFeature,
  CutFeature,
  CylinderFeature,
  DecalFeature,
  DeleteFaceFeature,
  DeletePartFeature,
  DerivedFeature,
  DisplayMode,
  DraftFeature,
  EncloseFeature,
  ExportFormat,
  ExternalThreadFeature,
  ExtrudeFeature,
  FaceBlendFeature,
  FeatureNode,
  FilletFeature,
  FillPatternFeature,
  FrameFeature,
  GlobalVariable,
  HelixFeature,
  HoleFeature,
  HoveredEdgeTarget,
  HoveredFaceTarget,
  ImportedBodyFeature,
  KernelStatus,
  LinearPatternFeature,
  LoftFeature,
  MateConnectorFeature,
  MeasurePick,
  MeasureToolState,
  MirrorFeature,
  ModifyFilletFeature,
  MoveFaceFeature,
  OffsetPlaneFeature,
  OriginPlaneId,
  ProjectionMode,
  QueryVariableFeature,
  ReplaceFaceFeature,
  RevolveFeature,
  RibFeature,
  SectionViewConfig,
  SelectionFilterMode,
  SelectionTarget,
  SheetMetalFeature,
  ShellFeature,
  SketchDimension,
  SketchEntity,
  SketchFeature,
  SketchImageOverlay,
  SketchPlaneFrame,
  SketchPlaneRef,
  SketchTool,
  SketchVariable,
  SplitFeature,
  SpurGearFeature,
  StudioMode,
  SurfaceFeature,
  SweepFeature,
  TagProfileFeature,
  ThickenFeature,
  WrapFeature,
  TransformFeature,
  Curve3DFeature,
  CustomScriptFeature,
} from '../types/cad';

const MAX_HISTORY_DEPTH = 50;

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const RAW_INITIAL_VARIABLES: GlobalVariable[] = [
  {
    id: 'gv-plate-w',
    name: 'plate_w',
    expression: '80',
    value: 80,
    unit: 'mm',
    comment: 'Base plate width (X)',
  },
  {
    id: 'gv-plate-d',
    name: 'plate_d',
    expression: '50',
    value: 50,
    unit: 'mm',
    comment: 'Base plate depth (Y)',
  },
  {
    id: 'gv-plate-h',
    name: 'plate_h',
    expression: '12',
    value: 12,
    unit: 'mm',
    comment: 'Base plate thickness (Z)',
  },
  {
    id: 'gv-boss-r',
    name: 'boss_r',
    expression: '16',
    value: 16,
    unit: 'mm',
    comment: 'Center boss outer radius',
  },
  {
    id: 'gv-bore-r',
    name: 'bore_r',
    expression: 'boss_r * 0.5625',
    value: 9,
    unit: 'mm',
    comment: 'Proportional through-bore radius',
  },
];

const INITIAL_GLOBAL_VARIABLES = evaluateGlobalVariables(
  RAW_INITIAL_VARIABLES,
).resolvedVars;

const INITIAL_CONFIGURATIONS: ConfigurationPreset[] = [
  {
    id: 'cfg-standard',
    name: 'Standard',
    variableOverrides: {
      plate_w: '80',
      plate_d: '50',
      plate_h: '12',
      boss_r: '16',
    },
  },
  {
    id: 'cfg-compact',
    name: 'Compact',
    variableOverrides: {
      plate_w: '55',
      plate_d: '38',
      plate_h: '9',
      boss_r: '12',
    },
  },
  {
    id: 'cfg-heavy',
    name: 'Heavy Duty',
    variableOverrides: {
      plate_w: '110',
      plate_d: '70',
      plate_h: '18',
      boss_r: '22',
    },
  },
];

const INITIAL_FEATURES: FeatureNode[] = [
  {
    id: 'feat-base-plate',
    name: 'Base Plate',
    type: 'box',
    width: 80,
    depth: 50,
    height: 12,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    centered: false,
    operation: 'new',
    suppressed: false,
    paramBindings: {
      width: 'plate_w',
      depth: 'plate_d',
      height: 'plate_h',
    },
  },
  {
    id: 'feat-center-boss',
    name: 'Center Boss',
    type: 'cylinder',
    radius: 16,
    height: 24,
    axis: 'Z',
    offsetX: 0,
    offsetY: 0,
    offsetZ: 12,
    centered: false,
    operation: 'union',
    suppressed: false,
    paramBindings: {
      radius: 'boss_r',
      offsetZ: 'plate_h',
    },
  },
  {
    id: 'feat-through-bore',
    name: 'Through Bore',
    type: 'cylinder',
    radius: 9,
    height: 44,
    axis: 'Z',
    offsetX: 0,
    offsetY: 0,
    offsetZ: -4,
    centered: false,
    operation: 'cut',
    suppressed: false,
    paramBindings: {
      radius: 'bore_r',
    },
  },
];

const INITIAL_ASSEMBLY: AssemblyDocument = {
  id: 'asm-1',
  name: 'Assembly 1',
  instances: [
    {
      id: 'inst-base-1',
      partId: 'part-studio-1',
      name: 'Base Part 1',
      materialId: 'aluminum-6061',
      grounded: true,
      suppressed: false,
      transform: IDENTITY_MATRIX4,
    },
    {
      id: 'inst-shaft-1',
      partId: 'lib-shaft',
      name: 'Stepped Shaft 1',
      materialId: 'steel-1018',
      grounded: false,
      suppressed: false,
      transform: composeMatrix4([68, 28, 16], [0, 0, 0]),
    },
  ],
  mates: [],
  relations: [],
  groups: [],
  patterns: [],
  mirrors: [],
  namedPositions: [],
  configurations: [],
  assemblyFeatures: [],
  explode: {
    enabled: false,
    factor: 0.65,
    distanceScale: 55,
    customVectors: {},
  },
};

const INITIAL_MATE_CREATOR: MateCreationDraft = {
  active: false,
  type: 'fastened',
  refA: null,
  refB: null,
  offsetMm: 0,
  flipped: false,
};

export interface DocumentSnapshot {
  features: FeatureNode[];
  globalVariables: GlobalVariable[];
}

interface HistoryState {
  past: DocumentSnapshot[];
  present: DocumentSnapshot;
  future: DocumentSnapshot[];
}

export type EditableFeaturePatch =
  | Partial<BoxFeature>
  | Partial<CylinderFeature>
  | Partial<OffsetPlaneFeature>
  | Partial<SketchFeature>
  | Partial<ExtrudeFeature>
  | Partial<CutFeature>
  | Partial<FilletFeature>
  | Partial<ChamferFeature>
  | Partial<RevolveFeature>
  | Partial<LoftFeature>
  | Partial<SweepFeature>
  | Partial<BooleanFeature>
  | Partial<ShellFeature>
  | Partial<DraftFeature>
  | Partial<HoleFeature>
  | Partial<LinearPatternFeature>
  | Partial<CircularPatternFeature>
  | Partial<MirrorFeature>
  | Partial<SplitFeature>
  | Partial<TransformFeature>
  | Partial<RibFeature>
  | Partial<MoveFaceFeature>
  | Partial<HelixFeature>
  | Partial<ImportedBodyFeature>
  | Partial<ThickenFeature>
  | Partial<EncloseFeature>
  | Partial<BodyDraftFeature>
  | Partial<ExternalThreadFeature>
  | Partial<CurvePatternFeature>
  | Partial<DeletePartFeature>
  | Partial<CompositePartFeature>
  | Partial<SurfaceFeature>
  | Partial<Curve3DFeature>
  | Partial<MateConnectorFeature>
  | Partial<QueryVariableFeature>
  | Partial<FrameFeature>
  | Partial<SheetMetalFeature>
  | Partial<SpurGearFeature>
  | Partial<FillPatternFeature>
  | Partial<CustomScriptFeature>
  | Partial<FaceBlendFeature>
  | Partial<WrapFeature>
  | Partial<DecalFeature>
  | Partial<ModifyFilletFeature>
  | Partial<DeleteFaceFeature>
  | Partial<ReplaceFaceFeature>
  | Partial<DerivedFeature>
  | Partial<TagProfileFeature>;

export interface CadStoreState {
  studioMode: StudioMode;
  history: HistoryState;
  selection: SelectionTarget;
  hoveredFace: HoveredFaceTarget | null;
  hoveredEdge: HoveredEdgeTarget | null;
  hoveredFeatureId: string | null;
  pickingEdgesForFeatureId: string | null;
  pickingFacesForFeatureId: string | null;
  rollbackAfterFeatureId: string | null;
  prevSelectionFilterBeforePick: SelectionFilterMode;
  selectionFilter: SelectionFilterMode;
  showParametersPanel: boolean;
  configurations: ConfigurationPreset[];
  activeConfigurationId: string | null;
  isDraggingSketchEntity: boolean;

  // Phase 2+: 2D Sketcher & Construction Plane state
  activeSketchId: string | null;
  pickingSketchPlane: boolean;
  sketchTool: SketchTool;
  selectedSketchEntityId: string | null;
  selectedSketchEntityIds: string[];
  sketchGridSnap: boolean;
  sketchSnapSize: number;
  showSketchConstraints: boolean;
  showSketchExpressions: boolean;
  resolvedSketchFrames: Record<string, SketchPlaneFrame>;
  constructionPlanes: ConstructionPlaneInfo[];

  // Phase 4 & Onshape Assembly Studio state
  libraryMeshes: Record<string, SerializedBodyMesh>;
  assembly: AssemblyDocument;
  solvedAssemblyTransforms: Record<string, Matrix4Tuple>;
  mateDiagnostics: Record<string, MateDiagnostic>;
  assemblySelection: AssemblySelectionTarget;
  hoveredAssemblyFace: { instanceId: string; faceIndex: number } | null;
  mateCreator: MateCreationDraft;
  assemblyTransformMode: 'none' | 'translate' | 'rotate';
  inContextAssemblyPreview: boolean;
  renderStudioPreset: 'cad-default' | 'studio-dark' | 'softbox-light' | 'blueprint-clay';
  motionStudy: {
    playing: boolean;
    t: number;
    startPosId: string | null;
    endPosId: string | null;
  };
  showBomPanel: boolean;
  interferencePairs: InterferencePair[];
  checkingInterference: boolean;
  partMaterialId: MaterialPresetId;
  sectionView: SectionViewConfig;
  measureTool: MeasureToolState;

  // Viewport settings
  displayMode: DisplayMode;
  projectionMode: ProjectionMode;
  showOriginPlanes: boolean;
  planeVisibility: Record<OriginPlaneId, boolean>;
  cameraCommand: CameraCommand;

  // Kernel & B-Rep state
  kernelStatus: KernelStatus;
  kernelError: string | null;
  lastRegenMs: number | null;
  warnings: string[];
  bodies: SerializedBodyMesh[];
  exportingFormat: ExportFormat | null;

  // Wave 18: Multi-file / Multi-tab workspace state
  projectName: string;
  workspaceTabs: WorkspaceTab[];
  activeTabId: string;
  partStudioMeshesById: Record<string, SerializedBodyMesh[]>;
  lastSavedAt: string | null;

  // General & Viewport Actions
  setStudioMode: (mode: StudioMode) => void;
  setProjectName: (name: string) => void;
  switchWorkspaceTab: (tabId: string) => void;
  createPartStudioTab: (name?: string, featuresOverride?: FeatureNode[]) => string;
  createAssemblyTab: (name?: string) => string;
  duplicateWorkspaceTab: (tabId: string) => string | null;
  renameWorkspaceTab: (tabId: string, name: string) => void;
  deleteWorkspaceTab: (tabId: string) => void;
  exportCurrentProjectJson: () => string;
  loadProjectFromJson: (rawJson: string, mode?: 'replace' | 'merge') => { addedCount: number; error?: string };
  hydrateSavedWorkspace: () => boolean;
  persistWorkspaceSnapshot: () => void;
  setSelection: (selection: SelectionTarget) => void;
  setHoveredFace: (hovered: HoveredFaceTarget | null) => void;
  setHoveredEdge: (hovered: HoveredEdgeTarget | null) => void;
  setHoveredFeatureId: (featureId: string | null) => void;
  setSelectionFilter: (mode: SelectionFilterMode) => void;
  setIsDraggingSketchEntity: (dragging: boolean) => void;
  startPickingEdgesForFeature: (featureId: string) => void;
  stopPickingEdgesForFeature: () => void;
  toggleFeatureEdgeIndex: (
    featureId: string,
    bodyId: string,
    edgeIndex: number,
  ) => void;
  startPickingFacesForFeature: (featureId: string) => void;
  stopPickingFacesForFeature: () => void;
  toggleFeatureFaceIndex: (
    featureId: string,
    bodyId: string,
    faceIndex: number,
  ) => void;
  setRollbackAfterFeatureId: (featureId: string | null) => void;
  applyConfiguration: (configId: string) => void;
  addConfiguration: (name: string) => void;
  deleteConfiguration: (configId: string) => void;
  toggleEdgeSelection: (
    bodyId: string,
    edgeIndex: number,
    additive: boolean,
  ) => void;
  toggleParametersPanel: () => void;
  setDisplayMode: (mode: DisplayMode) => void;
  toggleProjectionMode: () => void;
  setProjectionMode: (mode: ProjectionMode) => void;
  toggleAllOriginPlanes: () => void;
  toggleOriginPlaneVisibility: (planeId: OriginPlaneId) => void;
  triggerCameraCommand: (preset: CameraPreset | 'fit') => void;
  alignCameraToPlane: (frame: SketchPlaneFrame) => void;

  // Phase 4: Assembly Studio Actions
  setLibraryMeshes: (parts: Record<string, SerializedBodyMesh>) => void;
  setAssemblySelection: (selection: AssemblySelectionTarget) => void;
  setHoveredAssemblyFace: (
    target: { instanceId: string; faceIndex: number } | null,
  ) => void;
  insertAssemblyInstance: (partId: AssemblyPartId) => void;
  deleteAssemblyInstance: (instanceId: string) => void;
  toggleInstanceGrounded: (instanceId: string) => void;
  toggleInstanceSuppressed: (instanceId: string) => void;
  updateInstancePose: (
    instanceId: string,
    pos: [number, number, number],
    rotDeg: [number, number, number],
  ) => void;
  renameAssemblyInstance: (instanceId: string, name: string) => void;
  startMateCreation: (type: MateType, initialRefA?: MateReference | null) => void;
  cancelMateCreation: () => void;
  pickMateFace: (instanceId: string, faceIndex: number) => void;
  updateMateConstraint: (
    mateId: string,
    patch: Partial<MateConstraint>,
  ) => void;
  deleteMateConstraint: (mateId: string) => void;
  toggleMateSuppressed: (mateId: string) => void;
  updateInstanceMaterial: (instanceId: string, materialId: MaterialPresetId) => void;
  updateInstanceColor: (instanceId: string, color: string) => void;
  addAssemblyGroup: (instanceIds?: string[]) => void;
  deleteAssemblyGroup: (groupId: string) => void;
  toggleAssemblyGroupSuppressed: (groupId: string) => void;
  addAssemblyPattern: (
    kind: 'linear' | 'circular' | 'curve' | 'fill',
    sourceInstanceId?: string,
  ) => void;
  updateAssemblyPattern: (patternId: string, patch: Partial<AssemblyPattern>) => void;
  deleteAssemblyPattern: (patternId: string) => void;
  toggleAssemblyPatternSuppressed: (patternId: string) => void;
  addAssemblyMirror: (plane?: 'XY' | 'XZ' | 'YZ', offsetMm?: number) => void;
  updateAssemblyMirror: (mirrorId: string, patch: Partial<AssemblyMirror>) => void;
  toggleAssemblyMirrorSuppressed: (mirrorId: string) => void;
  deleteAssemblyMirror: (mirrorId: string) => void;
  captureNamedPosition: (name?: string) => string;
  applyNamedPosition: (posId: string) => void;
  deleteNamedPosition: (posId: string) => void;
  setMotionStudy: (patch: { playing?: boolean; t?: number; startPosId?: string | null; endPosId?: string | null }) => void;
  stepMotionStudy: (dtSec: number) => void;
  setAssemblyTransformMode: (mode: 'none' | 'translate' | 'rotate') => void;
  toggleInContextAssemblyPreview: () => void;
  setRenderStudioPreset: (
    preset: 'cad-default' | 'studio-dark' | 'softbox-light' | 'blueprint-clay',
  ) => void;
  addAssemblyFeature: (kind?: 'hole' | 'cut') => void;
  updateAssemblyFeature: (
    featureId: string,
    patch: Partial<AssemblyCutFeature>,
  ) => void;
  toggleAssemblyFeatureSuppressed: (featureId: string) => void;
  deleteAssemblyFeature: (featureId: string) => void;
  addAssemblyConfiguration: (name?: string) => string;
  applyAssemblyConfiguration: (configId: string) => void;
  toggleExplodeView: () => void;
  setExplodeConfig: (patch: Partial<ExplodeConfig>) => void;
  toggleBomPanel: () => void;
  toggleInstanceHidden: (instanceId: string) => void;
  toggleInstanceTransparent: (instanceId: string) => void;
  isolateAssemblyInstance: (instanceId: string | null) => void;
  replicateAssemblyInstance: (instanceId: string) => void;
  addAssemblyRelation: (kind?: AssemblyRelationKind) => void;
  updateAssemblyRelation: (
    relationId: string,
    patch: Partial<AssemblyRelation>,
  ) => void;
  deleteAssemblyRelation: (relationId: string) => void;
  runInterferenceCheck: () => Promise<void>;
  clearInterference: () => void;
  setPartMaterialId: (materialId: MaterialPresetId) => void;
  toggleSectionView: () => void;
  setSectionView: (patch: Partial<SectionViewConfig>) => void;
  toggleMeasureTool: () => void;
  addMeasurePick: (pick: MeasurePick) => void;
  clearMeasurePicks: () => void;
  stepAnimatedMates: (dtSec: number) => void;

  // Phase 3: Global Variables & Fillet/Chamfer Actions
  addGlobalVariable: (name?: string, expression?: string) => void;
  updateGlobalVariable: (
    id: string,
    patch: Partial<Pick<GlobalVariable, 'name' | 'expression' | 'unit' | 'comment'>>,
    options?: { recordHistory?: boolean },
  ) => void;
  deleteGlobalVariable: (id: string) => void;
  setFeatureParamBinding: (
    featureId: string,
    paramKey: string,
    expression: string | undefined,
  ) => void;
  addFillet: () => void;
  addChamfer: () => void;
  addShell: () => void;
  addDraft: () => void;
  addHole: () => void;
  addLinearPattern: () => void;
  addCircularPattern: () => void;
  addMirror: () => void;
  addBoolean: (operation?: 'union' | 'cut' | 'intersect') => void;
  addSplit: () => void;
  addTransform: () => void;
  addRib: (sketchId?: string) => void;
  addMoveFace: () => void;
  addHelix: () => void;
  addImportedBody: (
    importId: string,
    fileName: string,
    format: ExportFormat,
  ) => void;
  addThicken: () => void;
  addEnclose: () => void;
  addBodyDraft: () => void;
  addExternalThread: () => void;
  addCurvePattern: () => void;
  addDeletePart: () => void;
  addCompositePart: () => void;
  addSurface: (mode?: SurfaceFeature['mode']) => void;
  addFaceBlend: () => void;
  addWrap: () => void;
  addDecal: () => void;
  addModifyFillet: () => void;
  addDeleteFace: () => void;
  addReplaceFace: () => void;
  addCurve3D: (mode?: Curve3DFeature['mode']) => void;
  addDerived: () => void;
  addTagProfile: () => void;
  addMateConnector: () => void;
  addQueryVariable: () => void;
  addFrame: () => void;
  addSheetMetal: () => void;
  addSpurGear: () => void;
  addFillPattern: () => void;
  addCustomScript: () => void;

  // Phase 2 & Onshape Solid Creation Actions
  startSketchPicking: () => void;
  cancelSketchPicking: () => void;
  createSketchOnOriginPlane: (planeId: OriginPlaneId) => void;
  createSketchOnFace: (
    bodyId: string,
    faceIndex: number,
    frame: SketchPlaneFrame,
  ) => void;
  createSketchOnPlaneFeature: (planeFeatureId: string) => void;
  addOffsetPlane: (basePlane?: OriginPlaneId | 'face') => void;
  addRevolveFromSketch: (sketchId?: string) => void;
  addLoft: () => void;
  addSweep: () => void;
  enterSketchEdit: (sketchId: string) => void;
  exitSketchEdit: () => void;
  setSketchTool: (tool: SketchTool) => void;
  setSelectedSketchEntityId: (entityId: string | null) => void;
  toggleSketchEntitySelection: (entityId: string | null, additive: boolean) => void;
  toggleSketchGridSnap: () => void;
  toggleShowSketchConstraints: () => void;
  toggleShowSketchExpressions: () => void;
  addSketchEntity: (sketchId: string, entity: SketchEntity) => void;
  updateSketchEntity: (
    sketchId: string,
    entityId: string,
    patch: Partial<SketchEntity>,
    options?: { recordHistory?: boolean },
  ) => void;
  deleteSketchEntity: (sketchId: string, entityId: string) => void;
  offsetSketchEntity: (sketchId: string, entityId: string, offsetMm: number) => void;
  mirrorSketchEntity: (sketchId: string, entityId: string, axis: 'U' | 'V') => void;
  patternSketchEntity: (
    sketchId: string,
    entityId: string,
    kind: 'linear' | 'circular',
    count: number,
    stepVal: number,
  ) => void;
  insertSplineControlPoint: (sketchId: string, entityId: string) => void;
  trimSketchLineAt: (sketchId: string, lineId: string, u: number, v: number) => void;
  extendSketchLineAt: (sketchId: string, lineId: string, u: number, v: number) => void;
  splitSketchEntityById: (sketchId: string, entityId: string) => void;
  cornerBetweenSketchLines: (
    sketchId: string,
    mode: 'fillet' | 'chamfer',
    size: number,
  ) => void;
  transformSketchSelection: (
    sketchId: string,
    dx: number,
    dy: number,
    rotDeg: number,
  ) => void;
  useBodyEdgesInSketch: (sketchId: string) => number;
  intersectBodyIntoSketch: (sketchId: string) => number;
  addSketchImageOverlay: (sketchId: string, overlay: SketchImageOverlay) => void;
  updateSketchImageOverlay: (
    sketchId: string,
    imageId: string,
    patch: Partial<Omit<SketchImageOverlay, 'id'>>,
  ) => void;
  deleteSketchImageOverlay: (sketchId: string, imageId: string) => void;
  importDxfIntoSketch: (sketchId: string, dxfText: string) => number;
  runAdvancedSketchConstraint: (
    sketchId: string,
    type:
      | 'concentric'
      | 'tangent'
      | 'midpoint'
      | 'normal'
      | 'symmetric'
      | 'fix'
      | 'pierce'
      | 'curvature'
      | 'equal_curvature',
    entityIds: string[],
  ) => Promise<void>;
  runMultiSketchConstraint: (
    sketchId: string,
    type: 'parallel' | 'perpendicular' | 'equal' | 'coincident',
    entityIds: string[],
  ) => Promise<void>;
  addSketchVariable: (sketchId: string, name: string, value: number) => string;
  updateSketchVariable: (
    sketchId: string,
    varId: string,
    patch: Partial<SketchVariable>,
    options?: { recordHistory?: boolean },
  ) => void;
  deleteSketchVariable: (sketchId: string, varId: string) => void;
  upsertSketchDimension: (sketchId: string, dim: SketchDimension) => void;
  deleteSketchDimension: (sketchId: string, dimId: string) => void;
  runSketchConstraint: (
    sketchId: string,
    type: 'horizontal' | 'vertical',
    entityId: string,
  ) => Promise<void>;
  addExtrudeFromSketch: (sketchId?: string) => void;
  addCutFromSketch: (sketchId?: string) => void;

  // Parametric Feature Tree CRUD + Undo/Redo
  addBox: () => void;
  addCylinder: () => void;
  updateFeature: (
    id: string,
    patch: EditableFeaturePatch,
    options?: { recordHistory?: boolean },
  ) => void;
  snapshotForUndo: () => void;
  deleteFeature: (id: string) => void;
  toggleSuppressFeature: (id: string) => void;
  moveFeature: (id: string, direction: 'up' | 'down') => void;
  undo: () => void;
  redo: () => void;
  loadDemoPreset: (presetId: DemoPresetId) => void;

  // Kernel lifecycle setters
  setKernelStatus: (status: KernelStatus, error?: string | null) => void;
  setRegenerationResult: (payload: {
    bodies: SerializedBodyMesh[];
    resolvedSketchFrames: Record<string, SketchPlaneFrame>;
    constructionPlanes?: ConstructionPlaneInfo[];
    durationMs: number;
    warnings: string[];
  }) => void;
  setExportingFormat: (format: ExportFormat | null) => void;
}

function pushHistory(
  history: HistoryState,
  nextPresent: DocumentSnapshot,
): HistoryState {
  const past = [...history.past, history.present];
  if (past.length > MAX_HISTORY_DEPTH) {
    past.shift();
  }
  return {
    past,
    present: nextPresent,
    future: [],
  };
}

function replaceSketchEntities(
  set: (fn: (state: CadStoreState) => Partial<CadStoreState>) => void,
  get: () => CadStoreState,
  sketchId: string,
  fn: (entities: SketchEntity[]) => SketchEntity[] | null,
): void {
  const feat = get().history.present.features.find((f) => f.id === sketchId);
  if (!feat || feat.type !== 'sketch') return;
  const next = fn(feat.entities);
  if (!next) return;
  set((state) => {
    const nextFeatures = state.history.present.features.map((f) =>
      f.id === sketchId && f.type === 'sketch' ? { ...f, entities: next } : f,
    );
    return { history: pushFeaturesHistory(state.history, nextFeatures) };
  });
}

function pushFeaturesHistory(
  history: HistoryState,
  nextFeatures: FeatureNode[],
): HistoryState {
  return pushHistory(history, {
    ...history.present,
    features: nextFeatures,
  });
}

export function insertFeatureRespectingRollback(
  features: FeatureNode[],
  rollbackAfterFeatureId: string | null,
  newFeature: FeatureNode,
): { nextFeatures: FeatureNode[]; nextRollbackId: string | null } {
  if (!rollbackAfterFeatureId) {
    return { nextFeatures: [...features, newFeature], nextRollbackId: null };
  }
  const idx = features.findIndex((f) => f.id === rollbackAfterFeatureId);
  if (idx === -1) {
    return { nextFeatures: [...features, newFeature], nextRollbackId: null };
  }
  const copy = [...features];
  copy.splice(idx + 1, 0, newFeature);
  return { nextFeatures: copy, nextRollbackId: newFeature.id };
}

export function computeEffectiveStopBeforeFeatureId(
  features: FeatureNode[],
  rollbackAfterFeatureId: string | null,
  pickingEdgesForFeatureId: string | null,
  pickingFacesForFeatureId: string | null,
): string | null {
  if (pickingEdgesForFeatureId) return pickingEdgesForFeatureId;
  if (pickingFacesForFeatureId) return pickingFacesForFeatureId;
  if (!rollbackAfterFeatureId) return null;
  const idx = features.findIndex((f) => f.id === rollbackAfterFeatureId);
  if (idx === -1 || idx + 1 >= features.length) return null;
  return features[idx + 1].id;
}

function appendFeatureWithRollback(
  state: CadStoreState,
  newFeature: FeatureNode,
): { history: HistoryState; rollbackAfterFeatureId: string | null } {
  const { nextFeatures, nextRollbackId } = insertFeatureRespectingRollback(
    state.history.present.features,
    state.rollbackAfterFeatureId,
    newFeature,
  );
  return {
    history: pushFeaturesHistory(state.history, nextFeatures),
    rollbackAfterFeatureId: nextRollbackId,
  };
}

function createSketchFeature(
  features: FeatureNode[],
  plane: SketchPlaneRef,
): SketchFeature {
  const count = features.filter((f) => f.type === 'sketch').length + 1;
  return {
    id: createId('sketch'),
    name: `Sketch ${count}`,
    type: 'sketch',
    plane,
    entities: [],
    variables: [],
    constraints: [],
    suppressed: false,
  };
}

function resolveTargetSketchId(
  state: CadStoreState,
  explicitId?: string,
): string | null {
  if (explicitId) return explicitId;
  if (state.activeSketchId) return state.activeSketchId;
  if (state.selection?.kind === 'feature') {
    const selFeatureId = state.selection.featureId;
    const selFeat = state.history.present.features.find(
      (f) => f.id === selFeatureId,
    );
    if (selFeat?.type === 'sketch') return selFeat.id;
  }
  const sketches = state.history.present.features.filter(
    (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
  );
  return sketches.length > 0 ? sketches[sketches.length - 1].id : null;
}

function hasAnySolidProducer(features: FeatureNode[]): boolean {
  return features.some(
    (f) =>
      !f.suppressed &&
      (f.type === 'box' ||
        f.type === 'cylinder' ||
        f.type === 'extrude' ||
        f.type === 'revolve' ||
        f.type === 'loft' ||
        f.type === 'sweep'),
  );
}

function resolveEdgeTargetFromSelection(state: CadStoreState): {
  targetBodyId: string;
  selectionMode: 'edges' | 'top';
  edgeIndices: number[];
  hasExplicitSelection: boolean;
} {
  const defaultBodyId = state.bodies[0]?.id ?? 'body-1';
  if (state.selection?.kind === 'edges') {
    return {
      targetBodyId: state.selection.bodyId,
      selectionMode: 'edges',
      edgeIndices: [...state.selection.edgeIndices],
      hasExplicitSelection: true,
    };
  }
  if (state.selection?.kind === 'face') {
    const selBodyId = state.selection.bodyId;
    const selFaceIdx = state.selection.faceIndex;
    const body = state.bodies.find((b) => b.id === selBodyId);
    const faceEdges = body?.faceInfos[selFaceIdx]?.edgeIndices ?? [];
    if (faceEdges.length > 0) {
      return {
        targetBodyId: selBodyId,
        selectionMode: 'edges',
        edgeIndices: [...faceEdges],
        hasExplicitSelection: true,
      };
    }
  }
  return {
    targetBodyId: defaultBodyId,
    selectionMode: 'edges',
    edgeIndices: [],
    hasExplicitSelection: false,
  };
}

function solveAssemblyForState(
  assembly: AssemblyDocument,
  bodies: SerializedBodyMesh[],
  libraryMeshes: Record<string, SerializedBodyMesh>,
  partStudioMeshesById: Record<string, SerializedBodyMesh[]> = {},
  activePartTabId = 'part-studio-1',
) {
  const meshesByPartId: AssemblyMeshesMap = {
    ...libraryMeshes,
  };
  for (const [tabId, tabBodies] of Object.entries(partStudioMeshesById)) {
    if (tabBodies[0]) meshesByPartId[tabId] = tabBodies[0];
  }
  if (bodies[0]) {
    meshesByPartId[activePartTabId] = bodies[0];
    if (!meshesByPartId['part-studio-1']) {
      meshesByPartId['part-studio-1'] = bodies[0];
    }
  }
  return solveAssemblyMates(
    assembly.instances,
    assembly.mates,
    meshesByPartId,
    assembly.groups,
    assembly.relations ?? [],
  );
}

function makeDefaultPartTab(
  id = 'part-studio-1',
  name = 'Part Studio 1',
): WorkspacePartStudioTab {
  return {
    id,
    kind: 'part-studio',
    name,
    features: structuredClone(INITIAL_FEATURES),
    globalVariables: structuredClone(INITIAL_GLOBAL_VARIABLES),
    configurations: structuredClone(INITIAL_CONFIGURATIONS),
    activeConfigurationId: 'cfg-standard',
    partMaterialId: 'aluminum-6061',
  };
}

function makeDefaultAssemblyTab(
  id = 'asm-tab-1',
  name = 'Assembly 1',
): WorkspaceAssemblyTab {
  return {
    id,
    kind: 'assembly',
    name,
    assembly: structuredClone(INITIAL_ASSEMBLY),
  };
}

function syncActiveTabSnapshot(state: {
  activeTabId: string;
  workspaceTabs: WorkspaceTab[];
  history: HistoryState;
  configurations: ConfigurationPreset[];
  activeConfigurationId: string | null;
  partMaterialId: MaterialPresetId;
  assembly: AssemblyDocument;
}): WorkspaceTab[] {
  return state.workspaceTabs.map((tab) => {
    if (tab.id !== state.activeTabId) return tab;
    if (tab.kind === 'part-studio') {
      return {
        ...tab,
        features: state.history.present.features,
        globalVariables: state.history.present.globalVariables,
        configurations: state.configurations,
        activeConfigurationId: state.activeConfigurationId,
        partMaterialId: state.partMaterialId,
      };
    }
    return {
      ...tab,
      assembly: state.assembly,
    };
  });
}

export const useCadStore = create<CadStoreState>((set, get) => ({
  studioMode: 'part',
  history: {
    past: [],
    present: {
      features: INITIAL_FEATURES,
      globalVariables: INITIAL_GLOBAL_VARIABLES,
    },
    future: [],
  },
  selection: { kind: 'feature', featureId: 'feat-base-plate' },
  hoveredFace: null,
  hoveredEdge: null,
  hoveredFeatureId: null,
  pickingEdgesForFeatureId: null,
  pickingFacesForFeatureId: null,
  rollbackAfterFeatureId: null,
  prevSelectionFilterBeforePick: 'auto',
  selectionFilter: 'auto',
  showParametersPanel: false,
  configurations: INITIAL_CONFIGURATIONS,
  activeConfigurationId: 'cfg-standard',
  isDraggingSketchEntity: false,

  activeSketchId: null,
  pickingSketchPlane: false,
  sketchTool: 'rectangle',
  selectedSketchEntityId: null,
  selectedSketchEntityIds: [],
  sketchGridSnap: true,
  sketchSnapSize: 2.5,
  showSketchConstraints: true,
  showSketchExpressions: true,
  resolvedSketchFrames: {},
  constructionPlanes: [],

  libraryMeshes: {},
  assembly: INITIAL_ASSEMBLY,
  solvedAssemblyTransforms: {
    'inst-base-1': INITIAL_ASSEMBLY.instances[0].transform,
    'inst-shaft-1': INITIAL_ASSEMBLY.instances[1].transform,
  },
  mateDiagnostics: {},
  assemblySelection: { kind: 'instance', instanceId: 'inst-base-1' },
  hoveredAssemblyFace: null,
  mateCreator: INITIAL_MATE_CREATOR,
  assemblyTransformMode: 'none',
  inContextAssemblyPreview: false,
  renderStudioPreset: 'cad-default',
  motionStudy: { playing: false, t: 0, startPosId: null, endPosId: null },
  showBomPanel: false,
  interferencePairs: [],
  checkingInterference: false,
  partMaterialId: 'aluminum-6061',
  sectionView: {
    enabled: false,
    plane: 'XZ',
    offsetMm: 0,
    flipped: false,
  },
  measureTool: {
    active: false,
    picks: [],
  },

  displayMode: 'shaded-edges',
  projectionMode: 'perspective',
  showOriginPlanes: true,
  planeVisibility: {
    XY: true,
    XZ: true,
    YZ: true,
  },
  cameraCommand: {
    preset: 'iso',
    nonce: 0,
  },

  kernelStatus: 'booting',
  kernelError: null,
  lastRegenMs: null,
  warnings: [],
  bodies: [],
  exportingFormat: null,

  projectName: 'VektorCAD Assembly Project',
  workspaceTabs: [makeDefaultPartTab(), makeDefaultAssemblyTab()],
  activeTabId: 'part-studio-1',
  partStudioMeshesById: {},
  lastSavedAt: null,

  setProjectName: (projectName) => set({ projectName }),

  switchWorkspaceTab: (tabId) =>
    set((state) => {
      if (tabId === state.activeTabId) return state;
      const syncedTabs = syncActiveTabSnapshot(state);
      const target = syncedTabs.find((t) => t.id === tabId);
      if (!target) return state;

      if (target.kind === 'part-studio') {
        const cachedBodies = state.partStudioMeshesById[target.id] ?? state.bodies;
        const safeFeatures = Array.isArray(target.features) ? target.features : [];
        const safeVars = Array.isArray(target.globalVariables)
          ? target.globalVariables
          : [];
        const safeConfigs = Array.isArray(target.configurations)
          ? target.configurations
          : [];
        return {
          workspaceTabs: syncedTabs,
          activeTabId: target.id,
          studioMode: 'part',
          history: {
            past: [],
            present: {
              features: structuredClone(safeFeatures),
              globalVariables: structuredClone(safeVars),
            },
            future: [],
          },
          configurations: structuredClone(safeConfigs),
          activeConfigurationId: target.activeConfigurationId ?? null,
          partMaterialId: target.partMaterialId ?? 'aluminum-6061',
          bodies: cachedBodies,
          activeSketchId: null,
          pickingSketchPlane: false,
          pickingEdgesForFeatureId: null,
          pickingFacesForFeatureId: null,
          rollbackAfterFeatureId: null,
          selection: safeFeatures[0]
            ? { kind: 'feature', featureId: safeFeatures[0].id }
            : null,
        };
      }

      const solved = solveAssemblyForState(
        target.assembly,
        state.bodies,
        state.libraryMeshes,
        state.partStudioMeshesById,
        'part-studio-1',
      );
      return {
        workspaceTabs: syncedTabs,
        activeTabId: target.id,
        studioMode: 'assembly',
        assembly: structuredClone(target.assembly),
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: target.assembly.instances[0]
          ? { kind: 'instance', instanceId: target.assembly.instances[0].id }
          : null,
      };
    }),

  createPartStudioTab: (name, featuresOverride) => {
    const state = get();
    const partCount = state.workspaceTabs.filter((t) => t.kind === 'part-studio').length + 1;
    let nextId = `part-studio-${partCount}`;
    const existingIds = new Set(state.workspaceTabs.map((t) => t.id));
    while (existingIds.has(nextId)) {
      nextId = `part-studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    }
    const newTab = makeDefaultPartTab(
      nextId,
      name?.trim() || `Part Studio ${partCount}`,
    );
    if (featuresOverride) {
      newTab.features = structuredClone(featuresOverride);
    } else {
      newTab.features = [
        {
          id: createId('sk'),
          name: 'Base Sketch',
          type: 'sketch',
          plane: { kind: 'origin', planeId: 'XY' },
          entities: [
            {
              id: createId('rect'),
              kind: 'rectangle',
              cx: 0,
              cy: 0,
              width: 50,
              height: 36,
              cornerRadius: 4,
            },
          ],
          variables: [],
          constraints: [],
          suppressed: false,
        },
        {
          id: createId('ext'),
          name: 'Base Extrude',
          type: 'extrude',
          sketchId: '',
          depth: 16,
          symmetric: false,
          reverseDirection: false,
          operation: 'new',
          suppressed: false,
        },
      ];
      (newTab.features[1] as ExtrudeFeature).sketchId = newTab.features[0].id;
    }
    const syncedTabs = syncActiveTabSnapshot(state);
    set({
      workspaceTabs: [...syncedTabs, newTab],
    });
    get().switchWorkspaceTab(newTab.id);
    return newTab.id;
  },

  createAssemblyTab: (name) => {
    const state = get();
    const asmCount = state.workspaceTabs.filter((t) => t.kind === 'assembly').length + 1;
    const firstPart = state.workspaceTabs.find((t) => t.kind === 'part-studio');
    const newTab = makeDefaultAssemblyTab(
      createId('asm-tab'),
      name?.trim() || `Assembly ${asmCount}`,
    );
    newTab.assembly = {
      ...structuredClone(INITIAL_ASSEMBLY),
      id: createId('asm'),
      name: newTab.name,
      instances: firstPart
        ? [
            {
              id: createId('inst'),
              partId: firstPart.id,
              name: `${firstPart.name} 1`,
              materialId: 'aluminum-6061',
              grounded: true,
              suppressed: false,
              transform: IDENTITY_MATRIX4,
            },
          ]
        : [],
      mates: [],
      relations: [],
      groups: [],
      patterns: [],
    };
    const syncedTabs = syncActiveTabSnapshot(state);
    set({ workspaceTabs: [...syncedTabs, newTab] });
    get().switchWorkspaceTab(newTab.id);
    return newTab.id;
  },

  duplicateWorkspaceTab: (tabId) => {
    const state = get();
    const synced = syncActiveTabSnapshot(state);
    const src = synced.find((t) => t.id === tabId);
    if (!src) return null;
    const copy = structuredClone(src);
    copy.id = createId(copy.kind === 'part-studio' ? 'part-studio' : 'asm-tab');
    copy.name = `${src.name} Copy`;
    set({ workspaceTabs: [...synced, copy] });
    get().switchWorkspaceTab(copy.id);
    return copy.id;
  },

  renameWorkspaceTab: (tabId, name) =>
    set((state) => ({
      workspaceTabs: state.workspaceTabs.map((t) =>
        t.id === tabId ? { ...t, name: name.trim() || t.name } : t,
      ),
    })),

  deleteWorkspaceTab: (tabId) => {
    const state = get();
    if (state.workspaceTabs.length <= 1) return;
    const synced = syncActiveTabSnapshot(state);
    const remaining = synced.filter((t) => t.id !== tabId);
    const nextActiveId =
      state.activeTabId === tabId ? remaining[0].id : state.activeTabId;
    set({ workspaceTabs: remaining });
    if (nextActiveId !== state.activeTabId) {
      const target = remaining.find((t) => t.id === nextActiveId);
      if (target?.kind === 'part-studio') {
        set({
          activeTabId: target.id,
          studioMode: 'part',
          history: {
            past: [],
            present: {
              features: structuredClone(target.features),
              globalVariables: structuredClone(target.globalVariables),
            },
            future: [],
          },
          configurations: structuredClone(target.configurations),
          activeConfigurationId: target.activeConfigurationId,
          partMaterialId: target.partMaterialId,
          bodies: state.partStudioMeshesById[target.id] ?? [],
        });
      } else if (target?.kind === 'assembly') {
        set({
          activeTabId: target.id,
          studioMode: 'assembly',
          assembly: structuredClone(target.assembly),
        });
      }
    }
  },

  exportCurrentProjectJson: () => {
    const state = get();
    const synced = syncActiveTabSnapshot(state);
    return serializeWorkspaceProject(
      state.projectName,
      state.activeTabId,
      synced,
    );
  },

  loadProjectFromJson: (rawJson, mode = 'replace') => {
    try {
      const parsed = parseWorkspaceProject(rawJson);
      const state = get();
      if (mode === 'merge') {
        const synced = syncActiveTabSnapshot(state);
        const merged = mergeImportedTabs(synced, parsed.tabs);
        const addedCount = merged.length - synced.length;
        set({ workspaceTabs: merged });
        get().persistWorkspaceSnapshot();
        return { addedCount };
      }
      const first =
        parsed.tabs.find((t) => t.id === parsed.activeTabId) ?? parsed.tabs[0];
      set({
        projectName: parsed.projectName,
        workspaceTabs: parsed.tabs,
        activeTabId: '__reload__',
      });
      get().switchWorkspaceTab(first.id);
      set({ activeTabId: first.id, workspaceTabs: parsed.tabs });
      get().persistWorkspaceSnapshot();
      return { addedCount: parsed.tabs.length };
    } catch (err) {
      return {
        addedCount: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },

  hydrateSavedWorkspace: () => {
    try {
      const saved = loadWorkspaceFromLocalStorage();
      if (!saved) return false;
      const first =
        saved.tabs.find((t) => t.id === saved.activeTabId) ?? saved.tabs[0];
      if (!first) return false;
      set({
        projectName: saved.projectName,
        workspaceTabs: saved.tabs,
        activeTabId: '__reload__',
        lastSavedAt: saved.savedAt,
      });
      get().switchWorkspaceTab(first.id);
      return true;
    } catch (err) {
      console.error('Failed to hydrate saved workspace, resetting:', err);
      try {
        window.localStorage.removeItem('vektorcad.workspace.v2');
      } catch {
        // ignore storage errors
      }
      return false;
    }
  },

  persistWorkspaceSnapshot: () => {
    const state = get();
    const synced = syncActiveTabSnapshot(state);
    const savedAt = new Date().toISOString();
    saveWorkspaceToLocalStorage({
      format: 'vektorcad-project',
      version: 2,
      projectName: state.projectName,
      savedAt,
      activeTabId: state.activeTabId,
      tabs: synced,
    });
    set({ lastSavedAt: savedAt });
  },

  setStudioMode: (studioMode) => {
    const state = get();
    const desiredKind = studioMode === 'part' ? 'part-studio' : 'assembly';
    const currentTab = state.workspaceTabs.find(
      (t) => t.id === state.activeTabId,
    );
    if (currentTab?.kind === desiredKind) {
      set({ studioMode });
      return;
    }
    const matching = state.workspaceTabs.find((t) => t.kind === desiredKind);
    if (matching) {
      get().switchWorkspaceTab(matching.id);
    } else if (desiredKind === 'assembly') {
      get().createAssemblyTab();
    } else {
      get().createPartStudioTab();
    }
  },

  setSelection: (selection) => set({ selection }),

  setHoveredFace: (hoveredFace) => set({ hoveredFace }),

  setHoveredEdge: (hoveredEdge) => set({ hoveredEdge }),

  setHoveredFeatureId: (hoveredFeatureId) => set({ hoveredFeatureId }),

  setSelectionFilter: (selectionFilter) =>
    set({ selectionFilter, hoveredFace: null, hoveredEdge: null }),

  setIsDraggingSketchEntity: (isDraggingSketchEntity) =>
    set({ isDraggingSketchEntity }),

  startPickingEdgesForFeature: (featureId) =>
    set((state) => ({
      pickingEdgesForFeatureId: featureId,
      pickingFacesForFeatureId: null,
      prevSelectionFilterBeforePick:
        state.pickingEdgesForFeatureId !== null ||
        state.pickingFacesForFeatureId !== null
          ? state.prevSelectionFilterBeforePick
          : state.selectionFilter,
      selectionFilter: 'edge',
      selection: { kind: 'feature', featureId },
      hoveredFace: null,
      hoveredEdge: null,
    })),

  stopPickingEdgesForFeature: () =>
    set((state) => ({
      pickingEdgesForFeatureId: null,
      selectionFilter: state.prevSelectionFilterBeforePick,
      hoveredEdge: null,
    })),

  startPickingFacesForFeature: (featureId) =>
    set((state) => ({
      pickingFacesForFeatureId: featureId,
      pickingEdgesForFeatureId: null,
      prevSelectionFilterBeforePick:
        state.pickingEdgesForFeatureId !== null ||
        state.pickingFacesForFeatureId !== null
          ? state.prevSelectionFilterBeforePick
          : state.selectionFilter,
      selectionFilter: 'face',
      selection: { kind: 'feature', featureId },
      hoveredFace: null,
      hoveredEdge: null,
    })),

  stopPickingFacesForFeature: () =>
    set((state) => ({
      pickingFacesForFeatureId: null,
      selectionFilter: state.prevSelectionFilterBeforePick,
      hoveredFace: null,
    })),

  toggleFeatureFaceIndex: (featureId, bodyId, faceIndex) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== featureId) return feat;
        if (feat.type === 'face-blend') {
          const current = feat.targetBodyId === bodyId ? feat.faceIndicesA : [];
          const exists = current.includes(faceIndex);
          const nextIndices = exists
            ? current.filter((i) => i !== faceIndex)
            : [...current, faceIndex];
          return { ...feat, targetBodyId: bodyId, faceIndicesA: nextIndices };
        }
        if (feat.type === 'delete-face') {
          const current = feat.targetBodyId === bodyId ? feat.faceIndices : [];
          const exists = current.includes(faceIndex);
          const nextIndices = exists
            ? current.filter((i) => i !== faceIndex)
            : [...current, faceIndex];
          return { ...feat, targetBodyId: bodyId, faceIndices: nextIndices };
        }
        if (feat.type === 'replace-face' || feat.type === 'decal') {
          return { ...feat, targetBodyId: bodyId, faceIndex };
        }
        if (
          feat.type !== 'shell' &&
          feat.type !== 'draft' &&
          feat.type !== 'move-face' &&
          feat.type !== 'thicken' &&
          feat.type !== 'surface'
        ) {
          return feat;
        }
        const sameBody = feat.targetBodyId === bodyId;
        const current = sameBody ? feat.faceIndices : [];
        const exists = current.includes(faceIndex);
        const nextIndices = exists
          ? current.filter((i) => i !== faceIndex)
          : [...current, faceIndex];
        if (feat.type === 'shell') {
          return {
            ...feat,
            targetBodyId: bodyId,
            openFaceMode: 'faces' as const,
            faceIndices: nextIndices,
          };
        }
        if (
          feat.type === 'move-face' ||
          feat.type === 'thicken' ||
          feat.type === 'surface'
        ) {
          return {
            ...feat,
            targetBodyId: bodyId,
            faceIndices: nextIndices,
          };
        }
        return {
          ...feat,
          targetBodyId: bodyId,
          faceMode: 'faces' as const,
          faceIndices: nextIndices,
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  setRollbackAfterFeatureId: (rollbackAfterFeatureId) =>
    set({ rollbackAfterFeatureId }),

  applyConfiguration: (configId) =>
    set((state) => {
      const cfg = state.configurations.find((c) => c.id === configId);
      if (!cfg) return state;
      const updated = state.history.present.globalVariables.map((gv) => {
        const override = cfg.variableOverrides[gv.name.trim()];
        return override !== undefined ? { ...gv, expression: override } : gv;
      });
      const resolvedVars = evaluateGlobalVariables(updated).resolvedVars;
      return {
        activeConfigurationId: configId,
        history: pushHistory(state.history, {
          ...state.history.present,
          globalVariables: resolvedVars,
        }),
      };
    }),

  addConfiguration: (name) =>
    set((state) => {
      const overrides: Record<string, string> = {};
      for (const gv of state.history.present.globalVariables) {
        if (gv.name.trim()) overrides[gv.name.trim()] = gv.expression;
      }
      const cfg: ConfigurationPreset = {
        id: createId('cfg'),
        name: name.trim() || `Config ${state.configurations.length + 1}`,
        variableOverrides: overrides,
      };
      return {
        configurations: [...state.configurations, cfg],
        activeConfigurationId: cfg.id,
      };
    }),

  deleteConfiguration: (configId) =>
    set((state) => ({
      configurations: state.configurations.filter((c) => c.id !== configId),
      activeConfigurationId:
        state.activeConfigurationId === configId
          ? null
          : state.activeConfigurationId,
    })),

  toggleFeatureEdgeIndex: (featureId, bodyId, edgeIndex) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id === featureId && feat.type === 'modify-fillet') {
          const current = feat.targetBodyId === bodyId ? feat.edgeIndices : [];
          const exists = current.includes(edgeIndex);
          const nextIndices = exists
            ? current.filter((i) => i !== edgeIndex)
            : [...current, edgeIndex];
          return { ...feat, targetBodyId: bodyId, edgeIndices: nextIndices };
        }
        if (
          feat.id !== featureId ||
          (feat.type !== 'fillet' && feat.type !== 'chamfer')
        ) {
          return feat;
        }
        const sameBody = feat.targetBodyId === bodyId;
        const current = sameBody ? feat.edgeIndices : [];
        const exists = current.includes(edgeIndex);
        const nextIndices = exists
          ? current.filter((i) => i !== edgeIndex)
          : [...current, edgeIndex];
        return {
          ...feat,
          targetBodyId: bodyId,
          selectionMode: 'edges' as const,
          edgeIndices: nextIndices,
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  toggleEdgeSelection: (bodyId, edgeIndex, additive) =>
    set((state) => {
      if (
        additive &&
        state.selection?.kind === 'edges' &&
        state.selection.bodyId === bodyId
      ) {
        const exists = state.selection.edgeIndices.includes(edgeIndex);
        const nextEdges = exists
          ? state.selection.edgeIndices.filter((i) => i !== edgeIndex)
          : [...state.selection.edgeIndices, edgeIndex];
        return {
          selection:
            nextEdges.length > 0
              ? { kind: 'edges', bodyId, edgeIndices: nextEdges }
              : null,
        };
      }
      return {
        selection: { kind: 'edges', bodyId, edgeIndices: [edgeIndex] },
      };
    }),

  toggleParametersPanel: () =>
    set((state) => ({ showParametersPanel: !state.showParametersPanel })),

  setDisplayMode: (displayMode) => set({ displayMode }),

  toggleProjectionMode: () =>
    set((state) => ({
      projectionMode:
        state.projectionMode === 'perspective' ? 'orthographic' : 'perspective',
    })),

  setProjectionMode: (projectionMode) => set({ projectionMode }),

  toggleAllOriginPlanes: () =>
    set((state) => ({ showOriginPlanes: !state.showOriginPlanes })),

  toggleOriginPlaneVisibility: (planeId) =>
    set((state) => ({
      planeVisibility: {
        ...state.planeVisibility,
        [planeId]: !state.planeVisibility[planeId],
      },
    })),

  triggerCameraCommand: (preset) =>
    set((state) => ({
      cameraCommand: {
        preset,
        nonce: state.cameraCommand.nonce + 1,
      },
    })),

  alignCameraToPlane: (frame) =>
    set((state) => ({
      cameraCommand: {
        preset: 'align-plane',
        frame,
        nonce: state.cameraCommand.nonce + 1,
      },
    })),

  setLibraryMeshes: (libraryMeshes) =>
    set((state) => {
      const solved = solveAssemblyForState(
        state.assembly,
        state.bodies,
        libraryMeshes,
      );
      return {
        libraryMeshes,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  setAssemblySelection: (assemblySelection) => set({ assemblySelection }),

  setHoveredAssemblyFace: (hoveredAssemblyFace) =>
    set({ hoveredAssemblyFace }),

  insertAssemblyInstance: (partId) =>
    set((state) => {
      const partTab = state.workspaceTabs.find(
        (t): t is WorkspacePartStudioTab =>
          t.id === partId && t.kind === 'part-studio',
      );
      const baseLabel = partTab
        ? partTab.name
        : isLibraryPartId(partId)
          ? partId === 'lib-shaft'
            ? 'Stepped Shaft'
            : partId === 'lib-plate'
              ? 'Cover Plate'
              : 'Spacer Ring'
          : 'Part Studio';
      const count =
        state.assembly.instances.filter((i) => i.partId === partId).length + 1;
      const idx = state.assembly.instances.length;
      const newInst: PartInstance = {
        id: createId('inst'),
        partId,
        name: `${baseLabel} ${count}`,
        grounded: false,
        suppressed: false,
        transform: composeMatrix4([55 + idx * 18, -30 + idx * 14, 15], [0, 0, 0]),
      };
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: [...state.assembly.instances, newInst],
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: { kind: 'instance', instanceId: newInst.id },
      };
    }),

  deleteAssemblyInstance: (instanceId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: state.assembly.instances.filter((i) => i.id !== instanceId),
        mates: state.assembly.mates.filter(
          (m) =>
            m.referenceA.instanceId !== instanceId &&
            m.referenceB.instanceId !== instanceId,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      const nextSel =
        state.assemblySelection &&
        ((state.assemblySelection.kind === 'instance' &&
          state.assemblySelection.instanceId === instanceId) ||
          (state.assemblySelection.kind === 'face' &&
            state.assemblySelection.instanceId === instanceId))
          ? null
          : state.assemblySelection;
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: nextSel,
      };
    }),

  toggleInstanceGrounded: (instanceId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, grounded: !i.grounded } : i,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  toggleInstanceSuppressed: (instanceId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, suppressed: !i.suppressed } : i,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  updateInstancePose: (instanceId, pos, rotDeg) =>
    set((state) => {
      const nextTransform = composeMatrix4(pos, rotDeg);
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, transform: nextTransform } : i,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  renameAssemblyInstance: (instanceId, name) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, name } : i,
        ),
      },
    })),

  startMateCreation: (type, initialRefA = null) =>
    set({
      mateCreator: {
        active: true,
        type,
        refA: initialRefA,
        refB: null,
        offsetMm: type === 'offset' ? 5 : 0,
        flipped: false,
      },
    }),

  cancelMateCreation: () => set({ mateCreator: INITIAL_MATE_CREATOR }),

  pickMateFace: (instanceId, faceIndex) =>
    set((state) => {
      if (!state.mateCreator.active) return state;
      const meta = getMateTypeMeta(state.mateCreator.type);
      const topologyKind =
        meta.requires === 'cylindrical' ? 'axis' : 'face';
      const pickedRef: MateReference = {
        instanceId,
        topologyKind,
        topologyIndex: faceIndex,
      };

      if (!state.mateCreator.refA) {
        return {
          mateCreator: {
            ...state.mateCreator,
            refA: pickedRef,
          },
        };
      }

      // Require picking on a different instance for Reference B
      if (state.mateCreator.refA.instanceId === instanceId) {
        return state;
      }

      const mateCount = state.assembly.mates.length + 1;
      const newMate: MateConstraint = {
        id: createId('mate'),
        name: `${meta.label} ${mateCount}`,
        type: state.mateCreator.type,
        suppressed: false,
        referenceA: state.mateCreator.refA,
        referenceB: pickedRef,
        offsetMm:
          meta.supportsOffset
            ? state.mateCreator.type === 'offset'
              ? state.mateCreator.offsetMm
              : 0
            : undefined,
        flipped: state.mateCreator.flipped,
        angleDeg: meta.supportsAngle ? 0 : undefined,
        travelMm: meta.supportsTravel ? 0 : undefined,
        minAngleDeg: meta.supportsAngle ? -180 : undefined,
        maxAngleDeg: meta.supportsAngle ? 180 : undefined,
        minTravelMm: meta.supportsTravel ? -50 : undefined,
        maxTravelMm: meta.supportsTravel ? 50 : undefined,
        animate: false,
        animateSpeed: 0.4,
      };

      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: [...state.assembly.mates, newMate],
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );

      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        mateCreator: INITIAL_MATE_CREATOR,
        assemblySelection: { kind: 'mate', mateId: newMate.id },
      };
    }),

  updateMateConstraint: (mateId, patch) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: state.assembly.mates.map((m) =>
          m.id === mateId ? { ...m, ...patch } : m,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  deleteMateConstraint: (mateId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: state.assembly.mates.filter((m) => m.id !== mateId),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection:
          state.assemblySelection?.kind === 'mate' &&
          state.assemblySelection.mateId === mateId
            ? null
            : state.assemblySelection,
      };
    }),

  toggleMateSuppressed: (mateId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: state.assembly.mates.map((m) =>
          m.id === mateId ? { ...m, suppressed: !m.suppressed } : m,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  updateInstanceMaterial: (instanceId, materialId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, materialId } : i,
        ),
      },
    })),

  updateInstanceColor: (instanceId, color) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, color } : i,
        ),
      },
    })),

  addAssemblyGroup: (explicitIds) =>
    set((state) => {
      const ids =
        explicitIds && explicitIds.length >= 2
          ? explicitIds
          : state.assembly.instances.filter((i) => !i.suppressed).map((i) => i.id);
      if (ids.length < 2) return state;

      const count = state.assembly.groups.length + 1;
      const group: AssemblyGroup = {
        id: createId('grp'),
        name: `Group ${count}`,
        instanceIds: ids,
        relativeTransforms: computeGroupRelativeTransforms(
          ids,
          state.solvedAssemblyTransforms,
        ),
        suppressed: false,
      };
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        groups: [...state.assembly.groups, group],
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: { kind: 'group', groupId: group.id },
      };
    }),

  deleteAssemblyGroup: (groupId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        groups: state.assembly.groups.filter((g) => g.id !== groupId),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection:
          state.assemblySelection?.kind === 'group' &&
          state.assemblySelection.groupId === groupId
            ? null
            : state.assemblySelection,
      };
    }),

  toggleAssemblyGroupSuppressed: (groupId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        groups: state.assembly.groups.map((g) =>
          g.id === groupId ? { ...g, suppressed: !g.suppressed } : g,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  addAssemblyPattern: (kind, explicitSourceId) =>
    set((state) => {
      const active = state.assembly.instances.filter((i) => !i.suppressed);
      if (active.length === 0) return state;
      const sourceInstanceId =
        explicitSourceId ??
        (state.assemblySelection?.kind === 'instance' ||
        state.assemblySelection?.kind === 'face'
          ? state.assemblySelection.instanceId
          : active[active.length - 1].id);
      const count = state.assembly.patterns.length + 1;
      const patLabel =
        kind === 'linear'
          ? 'Linear'
          : kind === 'circular'
            ? 'Circular'
            : kind === 'curve'
              ? 'Curve'
              : 'Fill';
      const pattern: AssemblyPattern = {
        id: createId('apat'),
        name: `${patLabel} Pat ${count}`,
        kind,
        sourceInstanceId,
        count: kind === 'linear' || kind === 'curve' ? 3 : 4,
        spacingMm: 45,
        axis: kind === 'linear' ? 'X' : 'Z',
        totalAngleDeg: 360,
        curveRadiusMm: 65,
        fillRows: 2,
        fillCols: 2,
        fillSpacingY: 40,
        suppressed: false,
      };
      return {
        assembly: {
          ...state.assembly,
          patterns: [...state.assembly.patterns, pattern],
        },
        assemblySelection: { kind: 'pattern', patternId: pattern.id },
      };
    }),

  updateAssemblyPattern: (patternId, patch) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        patterns: state.assembly.patterns.map((p) =>
          p.id === patternId ? { ...p, ...patch } : p,
        ),
      },
    })),

  deleteAssemblyPattern: (patternId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        patterns: state.assembly.patterns.filter((p) => p.id !== patternId),
      },
      assemblySelection:
        state.assemblySelection?.kind === 'pattern' &&
        state.assemblySelection.patternId === patternId
          ? null
          : state.assemblySelection,
    })),

  toggleAssemblyPatternSuppressed: (patternId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        patterns: state.assembly.patterns.map((p) =>
          p.id === patternId ? { ...p, suppressed: !p.suppressed } : p,
        ),
      },
    })),

  addAssemblyMirror: (plane = 'YZ', offsetMm = 0) =>
    set((state) => {
      const active = state.assembly.instances.filter((i) => !i.suppressed);
      if (active.length === 0) return state;
      const sourceInstanceId =
        state.assemblySelection?.kind === 'instance' ||
        state.assemblySelection?.kind === 'face'
          ? state.assemblySelection.instanceId
          : active[active.length - 1].id;
      const count = (state.assembly.mirrors ?? []).length + 1;
      const mir: AssemblyMirror = {
        id: createId('amir'),
        name: `Mirror ${count} (${plane})`,
        sourceInstanceId,
        plane,
        offsetMm,
        suppressed: false,
      };
      return {
        assembly: {
          ...state.assembly,
          mirrors: [...(state.assembly.mirrors ?? []), mir],
        },
      };
    }),

  updateAssemblyMirror: (mirrorId, patch) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        mirrors: (state.assembly.mirrors ?? []).map((m) =>
          m.id === mirrorId ? { ...m, ...patch } : m,
        ),
      },
    })),

  toggleAssemblyMirrorSuppressed: (mirrorId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        mirrors: (state.assembly.mirrors ?? []).map((m) =>
          m.id === mirrorId ? { ...m, suppressed: !m.suppressed } : m,
        ),
      },
    })),

  deleteAssemblyMirror: (mirrorId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        mirrors: (state.assembly.mirrors ?? []).filter((m) => m.id !== mirrorId),
      },
    })),

  captureNamedPosition: (name) => {
    const id = createId('npos');
    set((state) => {
      const mateValues: AssemblyNamedPosition['mateValues'] = {};
      for (const m of state.assembly.mates) {
        mateValues[m.id] = {
          angleDeg: m.angleDeg,
          travelMm: m.travelMm,
          offsetMm: m.offsetMm,
        };
      }
      const instanceTransforms: Record<string, Matrix4Tuple> = {};
      for (const inst of state.assembly.instances) {
        instanceTransforms[inst.id] =
          state.solvedAssemblyTransforms[inst.id] ?? inst.transform;
      }
      const count = (state.assembly.namedPositions ?? []).length + 1;
      const pos: AssemblyNamedPosition = {
        id,
        name: name?.trim() || `Position ${count}`,
        mateValues,
        instanceTransforms,
      };
      return {
        assembly: {
          ...state.assembly,
          namedPositions: [...(state.assembly.namedPositions ?? []), pos],
        },
      };
    });
    return id;
  },

  applyNamedPosition: (posId) =>
    set((state) => {
      const pos = (state.assembly.namedPositions ?? []).find(
        (p) => p.id === posId,
      );
      if (!pos) return state;
      const nextMates = state.assembly.mates.map((m) => {
        const mv = pos.mateValues[m.id];
        return mv ? { ...m, ...mv } : m;
      });
      const nextInstances = state.assembly.instances.map((i) => ({
        ...i,
        transform: pos.instanceTransforms[i.id] ?? i.transform,
      }));
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: nextMates,
        instances: nextInstances,
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  deleteNamedPosition: (posId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        namedPositions: (state.assembly.namedPositions ?? []).filter(
          (p) => p.id !== posId,
        ),
      },
    })),

  setMotionStudy: (patch) =>
    set((state) => {
      const nextStudy = { ...state.motionStudy, ...patch };
      const list = state.assembly.namedPositions ?? [];
      if (patch.t !== undefined && list.length >= 2) {
        const pA =
          list.find((p) => p.id === nextStudy.startPosId) ?? list[0];
        const pB =
          list.find((p) => p.id === nextStudy.endPosId) ?? list[list.length - 1];
        const interp = interpolateNamedPositions(pA, pB, nextStudy.t);
        const nextMates = state.assembly.mates.map((m) => {
          const mv = interp.mateValues[m.id];
          return mv ? { ...m, ...mv } : m;
        });
        const nextAssembly: AssemblyDocument = {
          ...state.assembly,
          mates: nextMates,
        };
        const solved = solveAssemblyForState(
          nextAssembly,
          state.bodies,
          state.libraryMeshes,
        );
        return {
          motionStudy: nextStudy,
          assembly: nextAssembly,
          solvedAssemblyTransforms: solved.transforms,
          mateDiagnostics: solved.diagnostics,
        };
      }
      return { motionStudy: nextStudy };
    }),

  stepMotionStudy: (dtSec) => {
    const st = get().motionStudy;
    if (!st.playing) return;
    const nextT = (st.t + dtSec * 0.4) % 1;
    get().setMotionStudy({ t: nextT });
  },

  setAssemblyTransformMode: (assemblyTransformMode) =>
    set({ assemblyTransformMode }),

  setRenderStudioPreset: (renderStudioPreset) => set({ renderStudioPreset }),

  toggleInContextAssemblyPreview: () =>
    set((state) => ({
      inContextAssemblyPreview: !state.inContextAssemblyPreview,
      studioMode: !state.inContextAssemblyPreview ? 'part' : state.studioMode,
    })),

  addAssemblyFeature: (kind = 'hole') =>
    set((state) => {
      const target =
        state.assemblySelection?.kind === 'instance' ||
        state.assemblySelection?.kind === 'face'
          ? state.assemblySelection.instanceId
          : state.assembly.instances[0]?.id;
      if (!target) return state;
      const count = (state.assembly.assemblyFeatures ?? []).length + 1;
      const feat: AssemblyCutFeature = {
        id: createId('af'),
        name: `Asm ${kind === 'hole' ? 'Hole' : 'Cut'} ${count}`,
        kind,
        targetInstanceId: target,
        radius: 5,
        depth: 18,
        position: [0, 0, 0],
        axis: 'Z',
        suppressed: false,
      };
      return {
        assembly: {
          ...state.assembly,
          assemblyFeatures: [
            ...(state.assembly.assemblyFeatures ?? []),
            feat,
          ],
        },
      };
    }),

  updateAssemblyFeature: (featureId, patch) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        assemblyFeatures: (state.assembly.assemblyFeatures ?? []).map((f) =>
          f.id === featureId ? { ...f, ...patch } : f,
        ),
      },
    })),

  toggleAssemblyFeatureSuppressed: (featureId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        assemblyFeatures: (state.assembly.assemblyFeatures ?? []).map((f) =>
          f.id === featureId ? { ...f, suppressed: !f.suppressed } : f,
        ),
      },
    })),

  deleteAssemblyFeature: (featureId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        assemblyFeatures: (state.assembly.assemblyFeatures ?? []).filter(
          (f) => f.id !== featureId,
        ),
      },
    })),

  addAssemblyConfiguration: (name) => {
    const id = createId('acfg');
    set((state) => {
      const overrides: AssemblyConfiguration['overrides'] = {};
      for (const m of state.assembly.mates) {
        overrides[m.id] = {
          suppressed: m.suppressed,
          offsetMm: m.offsetMm,
          angleDeg: m.angleDeg,
        };
      }
      const count = (state.assembly.configurations ?? []).length + 1;
      const cfg: AssemblyConfiguration = {
        id,
        name: name?.trim() || `Asm Config ${count}`,
        overrides,
      };
      return {
        assembly: {
          ...state.assembly,
          configurations: [...(state.assembly.configurations ?? []), cfg],
          activeConfigurationId: id,
        },
      };
    });
    return id;
  },

  applyAssemblyConfiguration: (configId) =>
    set((state) => {
      const cfg = (state.assembly.configurations ?? []).find(
        (c) => c.id === configId,
      );
      if (!cfg) return state;
      const nextMates = state.assembly.mates.map((m) => {
        const ov = cfg.overrides[m.id];
        return ov ? { ...m, ...ov } : m;
      });
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: nextMates,
        activeConfigurationId: configId,
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  toggleExplodeView: () =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        explode: {
          ...state.assembly.explode,
          enabled: !state.assembly.explode.enabled,
        },
      },
    })),

  setExplodeConfig: (patch) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        explode: { ...state.assembly.explode, ...patch },
      },
    })),

  toggleBomPanel: () =>
    set((state) => ({ showBomPanel: !state.showBomPanel })),

  toggleInstanceHidden: (instanceId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, hidden: !i.hidden } : i,
        ),
      },
    })),

  toggleInstanceTransparent: (instanceId) =>
    set((state) => ({
      assembly: {
        ...state.assembly,
        instances: state.assembly.instances.map((i) =>
          i.id === instanceId ? { ...i, transparent: !i.transparent } : i,
        ),
      },
    })),

  isolateAssemblyInstance: (instanceId) =>
    set((state) => {
      if (!instanceId) {
        return {
          assembly: {
            ...state.assembly,
            instances: state.assembly.instances.map((i) => ({
              ...i,
              hidden: false,
            })),
          },
        };
      }
      const others = state.assembly.instances.filter((i) => i.id !== instanceId);
      const alreadyIsolated =
        others.length > 0 &&
        others.every((i) => i.hidden) &&
        !state.assembly.instances.find((i) => i.id === instanceId)?.hidden;
      return {
        assembly: {
          ...state.assembly,
          instances: state.assembly.instances.map((i) => ({
            ...i,
            hidden: alreadyIsolated ? false : i.id !== instanceId,
          })),
        },
      };
    }),

  replicateAssemblyInstance: (instanceId) =>
    set((state) => {
      const src = state.assembly.instances.find((i) => i.id === instanceId);
      if (!src) return state;
      const baseTransform =
        state.solvedAssemblyTransforms[src.id] ?? src.transform;
      const nextTransform: Matrix4Tuple = [...baseTransform] as Matrix4Tuple;
      nextTransform[12] += 36;
      const copyCount =
        state.assembly.instances.filter((i) => i.partId === src.partId).length + 1;
      const nextInst: PartInstance = {
        ...src,
        id: createId('inst'),
        name: `${src.name.replace(/\s+\d+$/, '')} ${copyCount}`,
        grounded: false,
        hidden: false,
        transform: nextTransform,
      };
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        instances: [...state.assembly.instances, nextInst],
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: { kind: 'instance', instanceId: nextInst.id },
      };
    }),

  addAssemblyRelation: (kind = 'gear') =>
    set((state) => {
      const activeMates = state.assembly.mates.filter((m) => !m.suppressed);
      const mateAId = activeMates[0]?.id ?? '';
      const mateBId = activeMates[1]?.id ?? mateAId;
      const count = (state.assembly.relations ?? []).length + 1;
      const rel: AssemblyRelation = {
        id: createId('rel'),
        name: `Relation ${count}`,
        kind,
        mateAId,
        mateBId,
        ratio: kind === 'screw' ? 4 : kind === 'rack_pinion' ? 12 : 1,
        reverse: false,
        suppressed: false,
      };
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        relations: [...(state.assembly.relations ?? []), rel],
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: { kind: 'relation', relationId: rel.id },
      };
    }),

  updateAssemblyRelation: (relationId, patch) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        relations: (state.assembly.relations ?? []).map((r) =>
          r.id === relationId ? { ...r, ...patch } : r,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  deleteAssemblyRelation: (relationId) =>
    set((state) => {
      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        relations: (state.assembly.relations ?? []).filter(
          (r) => r.id !== relationId,
        ),
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection:
          state.assemblySelection?.kind === 'relation' &&
          state.assemblySelection.relationId === relationId
            ? null
            : state.assemblySelection,
      };
    }),

  runInterferenceCheck: async () => {
    const state = get();
    set({ checkingInterference: true });
    try {
      const visibleInstances = state.assembly.instances.filter(
        (i) => !i.suppressed && !i.hidden,
      );
      const expanded = expandAssemblyPatterns(
        visibleInstances,
        state.assembly.patterns,
        state.solvedAssemblyTransforms,
      );
      const pairs = await cadClient.checkInterference(
        expanded.map((item) => ({
          instanceId: item.renderKey,
          name: item.displayName,
          partId: item.sourceInstance.partId,
          transform: item.transform,
        })),
      );
      set({ interferencePairs: pairs, checkingInterference: false });
    } catch (err) {
      console.error('Interference check failed:', err);
      set({ checkingInterference: false });
    }
  },

  clearInterference: () => set({ interferencePairs: [] }),

  setPartMaterialId: (partMaterialId) => set({ partMaterialId }),

  toggleSectionView: () =>
    set((state) => ({
      sectionView: {
        ...state.sectionView,
        enabled: !state.sectionView.enabled,
      },
    })),

  setSectionView: (patch) =>
    set((state) => ({
      sectionView: { ...state.sectionView, ...patch },
    })),

  toggleMeasureTool: () =>
    set((state) => ({
      measureTool: {
        active: !state.measureTool.active,
        picks: state.measureTool.active ? [] : state.measureTool.picks,
      },
    })),

  addMeasurePick: (pick) =>
    set((state) => ({
      measureTool: {
        ...state.measureTool,
        picks:
          state.measureTool.picks.length >= 2
            ? [pick]
            : [...state.measureTool.picks, pick],
      },
    })),

  clearMeasurePicks: () =>
    set((state) => ({
      measureTool: { ...state.measureTool, picks: [] },
    })),

  stepAnimatedMates: (dtSec) =>
    set((state) => {
      const hasAnim = state.assembly.mates.some(
        (m) => !m.suppressed && m.animate,
      );
      if (!hasAnim) return state;

      const tNow = performance.now() / 1000;
      const nextMates = state.assembly.mates.map((m) => {
        if (m.suppressed || !m.animate) return m;
        const speed = m.animateSpeed ?? 0.4;
        const meta = getMateTypeMeta(m.type);
        const phase = (Math.sin(tNow * speed * Math.PI * 2) + 1) / 2;

        if (meta.supportsAngle && !meta.supportsTravel) {
          const minA = m.minAngleDeg ?? -180;
          const maxA = m.maxAngleDeg ?? 180;
          const isFull = maxA - minA >= 359;
          const raw = (m.angleDeg ?? 0) + dtSec * speed * 180;
          const wrapped = (((raw + 180) % 360) + 360) % 360 - 180;
          const nextAngle = isFull ? wrapped : minA + phase * (maxA - minA);
          return { ...m, angleDeg: nextAngle };
        }

        if (meta.supportsTravel) {
          const minT = m.minTravelMm ?? -30;
          const maxT = m.maxTravelMm ?? 30;
          const nextTravel = minT + phase * (maxT - minT);
          const raw = (m.angleDeg ?? 0) + dtSec * speed * 120;
          const wrapped = (((raw + 180) % 360) + 360) % 360 - 180;
          const nextAngle = meta.supportsAngle ? wrapped : m.angleDeg;
          return { ...m, travelMm: nextTravel, angleDeg: nextAngle };
        }
        return m;
      });

      const nextAssembly: AssemblyDocument = {
        ...state.assembly,
        mates: nextMates,
      };
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );
      return {
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  addGlobalVariable: (name, expression = '10') =>
    set((state) => {
      const idx = state.history.present.globalVariables.length + 1;
      const newVar: GlobalVariable = {
        id: createId('gv'),
        name: name ?? `param_${idx}`,
        expression,
        value: 10,
        unit: 'mm',
      };
      const resolvedVars = evaluateGlobalVariables([
        ...state.history.present.globalVariables,
        newVar,
      ]).resolvedVars;
      return {
        history: pushHistory(state.history, {
          ...state.history.present,
          globalVariables: resolvedVars,
        }),
      };
    }),

  updateGlobalVariable: (id, patch, options = { recordHistory: true }) =>
    set((state) => {
      const updated = state.history.present.globalVariables.map((gv) =>
        gv.id === id ? { ...gv, ...patch } : gv,
      );
      const resolvedVars = evaluateGlobalVariables(updated).resolvedVars;
      const nextPresent: DocumentSnapshot = {
        ...state.history.present,
        globalVariables: resolvedVars,
      };
      return {
        history: options.recordHistory
          ? pushHistory(state.history, nextPresent)
          : { ...state.history, present: nextPresent },
      };
    }),

  deleteGlobalVariable: (id) =>
    set((state) => {
      const remaining = state.history.present.globalVariables.filter(
        (gv) => gv.id !== id,
      );
      const resolvedVars = evaluateGlobalVariables(remaining).resolvedVars;
      return {
        history: pushHistory(state.history, {
          ...state.history.present,
          globalVariables: resolvedVars,
        }),
      };
    }),

  setFeatureParamBinding: (featureId, paramKey, expression) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== featureId) return feat;
        const nextBindings = { ...(feat.paramBindings ?? {}) };
        if (expression && expression.trim()) {
          nextBindings[paramKey] = expression.trim();
        } else {
          delete nextBindings[paramKey];
        }
        return {
          ...feat,
          paramBindings:
            Object.keys(nextBindings).length > 0 ? nextBindings : undefined,
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  addFillet: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'fillet')
          .length + 1;
      const target = resolveEdgeTargetFromSelection(state);
      const fillet: FilletFeature = {
        id: createId('fillet'),
        name: `Fillet ${count}`,
        type: 'fillet',
        targetBodyId: target.targetBodyId,
        selectionMode: target.selectionMode,
        edgeIndices: target.edgeIndices,
        radius: 2,
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          fillet,
        ]),
        selection: { kind: 'feature', featureId: fillet.id },
        pickingEdgesForFeatureId: target.hasExplicitSelection
          ? null
          : fillet.id,
        prevSelectionFilterBeforePick: target.hasExplicitSelection
          ? state.prevSelectionFilterBeforePick
          : state.selectionFilter,
        selectionFilter: target.hasExplicitSelection
          ? state.selectionFilter
          : 'edge',
      };
    }),

  addChamfer: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'chamfer')
          .length + 1;
      const target = resolveEdgeTargetFromSelection(state);
      const chamfer: ChamferFeature = {
        id: createId('chamfer'),
        name: `Chamfer ${count}`,
        type: 'chamfer',
        targetBodyId: target.targetBodyId,
        selectionMode: target.selectionMode,
        edgeIndices: target.edgeIndices,
        distance: 1.5,
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          chamfer,
        ]),
        selection: { kind: 'feature', featureId: chamfer.id },
        pickingEdgesForFeatureId: target.hasExplicitSelection
          ? null
          : chamfer.id,
        prevSelectionFilterBeforePick: target.hasExplicitSelection
          ? state.prevSelectionFilterBeforePick
          : state.selectionFilter,
        selectionFilter: target.hasExplicitSelection
          ? state.selectionFilter
          : 'edge',
      };
    }),

  startSketchPicking: () =>
    set({
      pickingSketchPlane: true,
      activeSketchId: null,
      selectedSketchEntityId: null,
    }),

  cancelSketchPicking: () => set({ pickingSketchPlane: false }),

  createSketchOnOriginPlane: (planeId) =>
    set((state) => {
      const sketch = createSketchFeature(state.history.present.features, {
        kind: 'origin',
        planeId,
      });
      const frame = getOriginPlaneFrame(planeId);
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          sketch,
        ]),
        activeSketchId: sketch.id,
        pickingSketchPlane: false,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: sketch.id },
        resolvedSketchFrames: {
          ...state.resolvedSketchFrames,
          [sketch.id]: frame,
        },
        cameraCommand: {
          preset: 'align-plane',
          frame,
          nonce: state.cameraCommand.nonce + 1,
        },
      };
    }),

  createSketchOnFace: (bodyId, faceIndex, frame) =>
    set((state) => {
      const sketch = createSketchFeature(state.history.present.features, {
        kind: 'face',
        bodyId,
        faceIndex,
        fallbackFrame: frame,
      });
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          sketch,
        ]),
        activeSketchId: sketch.id,
        pickingSketchPlane: false,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: sketch.id },
        resolvedSketchFrames: {
          ...state.resolvedSketchFrames,
          [sketch.id]: frame,
        },
        cameraCommand: {
          preset: 'align-plane',
          frame,
          nonce: state.cameraCommand.nonce + 1,
        },
      };
    }),

  createSketchOnPlaneFeature: (planeFeatureId) =>
    set((state) => {
      const cPlane = state.constructionPlanes.find(
        (p) => p.featureId === planeFeatureId,
      );
      const planeFeat = state.history.present.features.find(
        (f): f is OffsetPlaneFeature =>
          f.id === planeFeatureId && f.type === 'plane',
      );
      const fallbackFrame =
        cPlane?.frame ??
        getOriginPlaneFrame(
          planeFeat && planeFeat.basePlane !== 'face' ? planeFeat.basePlane : 'XY',
        );
      const sketch = createSketchFeature(state.history.present.features, {
        kind: 'plane-feature',
        planeFeatureId,
        fallbackFrame,
      });
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          sketch,
        ]),
        activeSketchId: sketch.id,
        pickingSketchPlane: false,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: sketch.id },
        resolvedSketchFrames: {
          ...state.resolvedSketchFrames,
          [sketch.id]: fallbackFrame,
        },
        cameraCommand: {
          preset: 'align-plane',
          frame: fallbackFrame,
          nonce: state.cameraCommand.nonce + 1,
        },
      };
    }),

  addOffsetPlane: (explicitBase) =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'plane').length +
        1;
      let basePlane: OriginPlaneId | 'face' = explicitBase ?? 'XY';
      let faceRef: OffsetPlaneFeature['faceRef'];

      if (!explicitBase && state.selection?.kind === 'plane') {
        basePlane = state.selection.planeId;
      } else if (!explicitBase && state.selection?.kind === 'face') {
        const selBodyId = state.selection.bodyId;
        const body = state.bodies.find((b) => b.id === selBodyId);
        const faceInfo = body?.faceInfos[state.selection.faceIndex];
        if (faceInfo?.isPlanar && faceInfo.frame) {
          basePlane = 'face';
          faceRef = {
            bodyId: selBodyId,
            faceIndex: state.selection.faceIndex,
            fallbackFrame: faceInfo.frame,
          };
        }
      }

      const planeFeat: OffsetPlaneFeature = {
        id: createId('plane'),
        name: `Plane ${count}`,
        type: 'plane',
        basePlane,
        faceRef,
        offsetMm: 25,
        angleDeg: 0,
        tiltAxis: 'U',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          planeFeat,
        ]),
        selection: { kind: 'feature', featureId: planeFeat.id },
      };
    }),

  addRevolveFromSketch: (explicitSketchId) =>
    set((state) => {
      const sketchId = resolveTargetSketchId(state, explicitSketchId);
      if (!sketchId) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'revolve')
          .length + 1;
      const rev: RevolveFeature = {
        id: createId('revolve'),
        name: `Revolve ${count}`,
        type: 'revolve',
        sketchId,
        axis: 'V',
        axisOffsetMm: 0,
        angleDeg: 360,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          rev,
        ]),
        activeSketchId: null,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: rev.id },
      };
    }),

  addLoft: () =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      if (sketches.length < 2) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'loft').length +
        1;
      const loftFeat: LoftFeature = {
        id: createId('loft'),
        name: `Loft ${count}`,
        type: 'loft',
        sketchIds: sketches.slice(-2).map((s) => s.id),
        ruled: false,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          loftFeat,
        ]),
        activeSketchId: null,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: loftFeat.id },
      };
    }),

  addSweep: () =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      if (sketches.length < 2) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'sweep')
          .length + 1;
      const sweepFeat: SweepFeature = {
        id: createId('sweep'),
        name: `Sweep ${count}`,
        type: 'sweep',
        profileSketchId: sketches[sketches.length - 2].id,
        pathSketchId: sketches[sketches.length - 1].id,
        frenet: false,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          sweepFeat,
        ]),
        activeSketchId: null,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: sweepFeat.id },
      };
    }),

  enterSketchEdit: (sketchId) =>
    set((state) => {
      const feat = state.history.present.features.find(
        (f) => f.id === sketchId,
      );
      if (!feat || feat.type !== 'sketch') return state;
      const frame =
        state.resolvedSketchFrames[sketchId] ??
        (feat.plane.kind === 'origin'
          ? getOriginPlaneFrame(feat.plane.planeId)
          : feat.plane.kind === 'plane-feature'
            ? (state.constructionPlanes.find(
                (p) => p.featureId === (feat.plane as Extract<SketchPlaneRef, { kind: 'plane-feature' }>).planeFeatureId,
              )?.frame ?? feat.plane.fallbackFrame)
            : feat.plane.fallbackFrame);

      return {
        activeSketchId: sketchId,
        pickingSketchPlane: false,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: sketchId },
        cameraCommand: {
          preset: 'align-plane',
          frame,
          nonce: state.cameraCommand.nonce + 1,
        },
      };
    }),

  exitSketchEdit: () =>
    set({
      activeSketchId: null,
      selectedSketchEntityId: null,
      selectedSketchEntityIds: [],
    }),

  setSketchTool: (sketchTool) => set({ sketchTool }),

  setSelectedSketchEntityId: (selectedSketchEntityId) =>
    set({
      selectedSketchEntityId,
      selectedSketchEntityIds: selectedSketchEntityId
        ? [selectedSketchEntityId]
        : [],
    }),

  toggleSketchEntitySelection: (entityId, additive) =>
    set((state) => {
      if (!entityId) {
        return { selectedSketchEntityId: null, selectedSketchEntityIds: [] };
      }
      if (!additive) {
        return {
          selectedSketchEntityId: entityId,
          selectedSketchEntityIds: [entityId],
        };
      }
      const exists = state.selectedSketchEntityIds.includes(entityId);
      const next = exists
        ? state.selectedSketchEntityIds.filter((id) => id !== entityId)
        : [...state.selectedSketchEntityIds, entityId];
      return {
        selectedSketchEntityIds: next,
        selectedSketchEntityId: next.length > 0 ? next[next.length - 1] : null,
      };
    }),

  toggleSketchGridSnap: () =>
    set((state) => ({ sketchGridSnap: !state.sketchGridSnap })),

  toggleShowSketchConstraints: () =>
    set((state) => ({ showSketchConstraints: !state.showSketchConstraints })),

  toggleShowSketchExpressions: () =>
    set((state) => ({ showSketchExpressions: !state.showSketchExpressions })),

  addSketchEntity: (sketchId, entity) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          entities: [...feat.entities, entity],
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
        selectedSketchEntityId: entity.id,
      };
    }),

  updateSketchEntity: (
    sketchId,
    entityId,
    patch,
    options = { recordHistory: true },
  ) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          entities: feat.entities.map((ent) =>
            ent.id === entityId ? ({ ...ent, ...patch } as SketchEntity) : ent,
          ),
        };
      });
      return {
        history: options.recordHistory
          ? pushFeaturesHistory(state.history, nextFeatures)
          : {
              ...state.history,
              present: { ...state.history.present, features: nextFeatures },
            },
      };
    }),

  deleteSketchEntity: (sketchId, entityId) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          entities: feat.entities.filter((ent) => ent.id !== entityId),
        };
      });
      const nextIds = state.selectedSketchEntityIds.filter(
        (id) => id !== entityId,
      );
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
        selectedSketchEntityIds: nextIds,
        selectedSketchEntityId:
          state.selectedSketchEntityId === entityId
            ? (nextIds[nextIds.length - 1] ?? null)
            : state.selectedSketchEntityId,
      };
    }),

  offsetSketchEntity: (sketchId, entityId, offsetMm) =>
    set((state) => {
      let createdId: string | null = null;
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        const src = feat.entities.find((e) => e.id === entityId);
        if (!src) return feat;
        const nextEnt = createOffsetSketchEntity(
          src,
          offsetMm,
          createId('ent'),
        );
        if (!nextEnt) return feat;
        createdId = nextEnt.id;
        return { ...feat, entities: [...feat.entities, nextEnt] };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
        selectedSketchEntityId: createdId ?? state.selectedSketchEntityId,
        selectedSketchEntityIds: createdId
          ? [createdId]
          : state.selectedSketchEntityIds,
      };
    }),

  mirrorSketchEntity: (sketchId, entityId, axis) =>
    set((state) => {
      let createdId: string | null = null;
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        const src = feat.entities.find((e) => e.id === entityId);
        if (!src) return feat;
        const mirrored = createMirrorSketchEntity(src, axis, createId('ent'));
        createdId = mirrored.id;
        return { ...feat, entities: [...feat.entities, mirrored] };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
        selectedSketchEntityId: createdId ?? state.selectedSketchEntityId,
        selectedSketchEntityIds: createdId
          ? [createdId]
          : state.selectedSketchEntityIds,
      };
    }),

  patternSketchEntity: (sketchId, entityId, kind, count, stepVal) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        const src = feat.entities.find((e) => e.id === entityId);
        if (!src) return feat;
        const clones = createPatternSketchEntities(
          src,
          kind,
          count,
          stepVal,
          () => createId('ent'),
        );
        return { ...feat, entities: [...feat.entities, ...clones] };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  insertSplineControlPoint: (sketchId, entityId) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          entities: feat.entities.map((e) =>
            e.id === entityId && (e.kind === 'spline' || e.kind === 'bezier')
              ? insertControlPointOnCurve(e)
              : e,
          ),
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  trimSketchLineAt: (sketchId, lineId, u, v) =>
    replaceSketchEntities(set, get, sketchId, (ents) =>
      trimSketchLine(ents, lineId, u, v),
    ),

  extendSketchLineAt: (sketchId, lineId, u, v) =>
    replaceSketchEntities(set, get, sketchId, (ents) =>
      extendSketchLine(ents, lineId, u, v),
    ),

  splitSketchEntityById: (sketchId, entityId) =>
    replaceSketchEntities(set, get, sketchId, (ents) =>
      splitSketchEntity(ents, entityId),
    ),

  cornerBetweenSketchLines: (sketchId, mode, size) => {
    const ids = get().selectedSketchEntityIds;
    if (ids.length < 2) return;
    replaceSketchEntities(set, get, sketchId, (ents) =>
      applyCornerBetweenLines(ents, ids[0], ids[1], mode, size),
    );
  },

  transformSketchSelection: (sketchId, dx, dy, rotDeg) => {
    const ids = get().selectedSketchEntityIds;
    if (ids.length === 0) return;
    replaceSketchEntities(set, get, sketchId, (ents) =>
      transformSketchEntities(ents, ids, dx, dy, rotDeg),
    );
  },

  useBodyEdgesInSketch: (sketchId) => {
    const sel = get().selection;
    const frame = get().resolvedSketchFrames[sketchId];
    if (!sel || sel.kind !== 'edges' || !frame) return 0;
    const edgeSel = sel;
    const body = get().bodies.find((b) => b.id === edgeSel.bodyId);
    if (!body) return 0;
    const projected = projectBRepEdgesToSketch(
      frame,
      body.edgeInfos,
      edgeSel.edgeIndices,
      body.edges.lines,
      body.edges.edgeGroups,
    );
    if (projected.length === 0) return 0;
    replaceSketchEntities(set, get, sketchId, (ents) => [
      ...ents,
      ...projected,
    ]);
    return projected.length;
  },

  intersectBodyIntoSketch: (sketchId) => {
    const frame = get().resolvedSketchFrames[sketchId];
    const body = get().bodies[0];
    if (!frame || !body) return 0;
    const intersected = intersectBodyMeshWithSketchPlane(
      frame,
      body.faces.vertices,
      body.faces.triangles,
    );
    if (intersected.length === 0) return 0;
    replaceSketchEntities(set, get, sketchId, (ents) => [
      ...ents,
      ...intersected,
    ]);
    return intersected.length;
  },

  addSketchImageOverlay: (sketchId, overlay) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) =>
        feat.id === sketchId && feat.type === 'sketch'
          ? {
              ...feat,
              referenceImages: [...(feat.referenceImages ?? []), overlay],
            }
          : feat,
      );
      return { history: pushFeaturesHistory(state.history, nextFeatures) };
    }),

  updateSketchImageOverlay: (sketchId, imageId, patch) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) =>
        feat.id === sketchId && feat.type === 'sketch'
          ? {
              ...feat,
              referenceImages: (feat.referenceImages ?? []).map((img) =>
                img.id === imageId ? { ...img, ...patch } : img,
              ),
            }
          : feat,
      );
      return { history: pushFeaturesHistory(state.history, nextFeatures) };
    }),

  deleteSketchImageOverlay: (sketchId, imageId) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) =>
        feat.id === sketchId && feat.type === 'sketch'
          ? {
              ...feat,
              referenceImages: (feat.referenceImages ?? []).filter(
                (img) => img.id !== imageId,
              ),
            }
          : feat,
      );
      return { history: pushFeaturesHistory(state.history, nextFeatures) };
    }),

  importDxfIntoSketch: (sketchId, dxfText) => {
    const parsed = parseDxfToSketchEntities(dxfText);
    if (parsed.length === 0) return 0;
    replaceSketchEntities(set, get, sketchId, (ents) => [...ents, ...parsed]);
    return parsed.length;
  },

  runAdvancedSketchConstraint: async (sketchId, type, entityIds) => {
    const feat = get().history.present.features.find((f) => f.id === sketchId);
    if (!feat || feat.type !== 'sketch') return;
    const ents = entityIds.map((id) => feat.entities.find((e) => e.id === id));
    if (ents.some((e) => !e)) return;
    const solverEnts: SolverEntity2D[] = [];
    const pushPt = (id: string, x: number, y: number, fixed: boolean) =>
      solverEnts.push({ id, kind: 'point', x, y, fixed });
    const idMap: Record<string, string> = {};
    const roleIds: string[] = [];
    ents.forEach((e, i) => {
      if (!e) return;
      const sid = `s${i}`;
      idMap[sid] = e.id;
      roleIds.push(sid);
      const fixed =
        type === 'fix'
          ? false
          : type === 'pierce' || type === 'equal_curvature'
            ? i > 0
            : i === 0;
      if (e.kind === 'point') pushPt(sid, e.x, e.y, fixed);
      else if (e.kind === 'line') {
        pushPt(`${sid}a`, e.x1, e.y1, fixed);
        pushPt(`${sid}b`, e.x2, e.y2, fixed);
        solverEnts.push({ id: sid, kind: 'line', startId: `${sid}a`, endId: `${sid}b` });
      } else if (e.kind === 'circle') {
        pushPt(`${sid}c`, e.cx, e.cy, fixed);
        solverEnts.push({ id: sid, kind: 'circle', centerId: `${sid}c`, radius: e.radius });
      }
    });
    const lastIsAxis = type === 'symmetric';
    if (lastIsAxis) {
      for (const se of solverEnts) {
        if (se.kind === 'point' && se.id.startsWith(`s${ents.length - 1}`)) se.fixed = true;
      }
    }
    if (type === 'midpoint' && ents[1]?.kind === 'line') {
      for (const se of solverEnts) {
        if (se.kind === 'point' && se.id.startsWith('s1')) se.fixed = true;
      }
    }
    const constraintValue =
      type === 'curvature' && ents[0]?.kind === 'circle'
        ? 1 / Math.max(1, ents[0].radius)
        : undefined;
    const res = await newtonSketchSolver.solve(solverEnts, [
      { id: 'k', type, entityIds: roleIds, value: constraintValue },
    ]);
    const CONSTRAINT_BADGES: Record<string, string> = {
      concentric: '◎',
      tangent: 'T',
      midpoint: 'M',
      normal: '⊥n',
      symmetric: 'Sym',
      fix: 'Fix',
      pierce: 'Pr',
      curvature: 'κ',
      equal_curvature: '=κ',
    };
    const nextApplied = {
      id: createId('cst'),
      type,
      entityIds,
      label: CONSTRAINT_BADGES[type] ?? type.slice(0, 3),
    };
    set((state) => {
      const targetFeat = state.history.present.features.find(
        (f) => f.id === sketchId,
      );
      if (!targetFeat || targetFeat.type !== 'sketch') return state;
      const updatedEntities = targetFeat.entities.map((orig) => {
        const sid = Object.keys(idMap).find((k) => idMap[k] === orig.id);
        if (!sid) return orig;
        const pick = (id: string) => res.entities.find((e) => e.id === id);
        const r3 = (n: number) => Number(n.toFixed(3));
        if (orig.kind === 'point') {
          const p = pick(sid);
          return p && p.kind === 'point'
            ? { ...orig, x: r3(p.x), y: r3(p.y), fixed: type === 'fix' ? true : orig.fixed }
            : orig;
        }
        if (orig.kind === 'line') {
          const a = pick(`${sid}a`);
          const b = pick(`${sid}b`);
          return a && b && a.kind === 'point' && b.kind === 'point'
            ? { ...orig, x1: r3(a.x), y1: r3(a.y), x2: r3(b.x), y2: r3(b.y) }
            : orig;
        }
        if (orig.kind === 'circle') {
          const c = pick(`${sid}c`);
          const ci = pick(sid);
          return c && c.kind === 'point' && ci && ci.kind === 'circle'
            ? { ...orig, cx: r3(c.x), cy: r3(c.y), radius: r3(ci.radius) }
            : orig;
        }
        return orig;
      });
      const nextFeatures = state.history.present.features.map((f) =>
        f.id === sketchId && f.type === 'sketch'
          ? {
              ...f,
              entities: updatedEntities,
              appliedConstraints: [...(f.appliedConstraints ?? []), nextApplied],
            }
          : f,
      );
      return { history: pushFeaturesHistory(state.history, nextFeatures) };
    });
  },

  runMultiSketchConstraint: async (sketchId, type, entityIds) => {
    if (entityIds.length < 2) return;
    const feat = get().history.present.features.find((f) => f.id === sketchId);
    if (!feat || feat.type !== 'sketch') return;
    const e1 = feat.entities.find((e) => e.id === entityIds[0]);
    const e2 = feat.entities.find((e) => e.id === entityIds[1]);
    if (!e1 || !e2) return;

    if (type === 'equal' && e1.kind === 'circle' && e2.kind === 'circle') {
      const res = await newtonSketchSolver.solve(
        [
          { id: 'cp1', kind: 'point', x: e1.cx, y: e1.cy, fixed: true },
          { id: 'cp2', kind: 'point', x: e2.cx, y: e2.cy, fixed: true },
          { id: 'c1', kind: 'circle', centerId: 'cp1', radius: e1.radius },
          { id: 'c2', kind: 'circle', centerId: 'cp2', radius: e2.radius },
        ],
        [{ id: 'k1', type: 'equal', entityIds: ['c1', 'c2'] }],
      );
      const solvedC2 = res.entities.find((e) => e.id === 'c2');
      if (solvedC2 && solvedC2.kind === 'circle') {
        get().updateSketchEntity(sketchId, e2.id, {
          radius: Number(solvedC2.radius.toFixed(3)),
        });
      }
      return;
    }

    if (e1.kind === 'line' && e2.kind === 'line') {
      if (type === 'coincident') {
        const res = await newtonSketchSolver.solve(
          [
            { id: 'p2a', kind: 'point', x: e2.x1, y: e2.y1, fixed: false },
            { id: 'p1b', kind: 'point', x: e1.x2, y: e1.y2, fixed: true },
          ],
          [{ id: 'k1', type: 'coincident', entityIds: ['p2a', 'p1b'] }],
        );
        const p2a = res.entities.find((e) => e.id === 'p2a');
        if (p2a && p2a.kind === 'point') {
          get().updateSketchEntity(sketchId, e2.id, {
            x1: Number(p2a.x.toFixed(3)),
            y1: Number(p2a.y.toFixed(3)),
          });
        }
        return;
      }

      const res = await newtonSketchSolver.solve(
        [
          { id: 'a1', kind: 'point', x: e1.x1, y: e1.y1, fixed: true },
          { id: 'a2', kind: 'point', x: e1.x2, y: e1.y2, fixed: true },
          { id: 'b1', kind: 'point', x: e2.x1, y: e2.y1, fixed: true },
          { id: 'b2', kind: 'point', x: e2.x2, y: e2.y2, fixed: false },
          { id: 'l1', kind: 'line', startId: 'a1', endId: 'a2' },
          { id: 'l2', kind: 'line', startId: 'b1', endId: 'b2' },
        ],
        [{ id: 'k1', type, entityIds: ['l1', 'l2'] }],
      );
      const b2 = res.entities.find((e) => e.id === 'b2');
      if (b2 && b2.kind === 'point') {
        get().updateSketchEntity(sketchId, e2.id, {
          x2: Number(b2.x.toFixed(3)),
          y2: Number(b2.y.toFixed(3)),
        });
      }
    }
  },

  addSketchVariable: (sketchId, name, value) => {
    const varId = createId('var');
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          variables: [...feat.variables, { id: varId, name, value }],
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    });
    return varId;
  },

  updateSketchVariable: (
    sketchId,
    varId,
    patch,
    options = { recordHistory: true },
  ) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          variables: feat.variables.map((v) =>
            v.id === varId ? { ...v, ...patch } : v,
          ),
        };
      });
      return {
        history: options.recordHistory
          ? pushFeaturesHistory(state.history, nextFeatures)
          : {
              ...state.history,
              present: { ...state.history.present, features: nextFeatures },
            },
      };
    }),

  deleteSketchVariable: (sketchId, varId) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          variables: feat.variables.filter((v) => v.id !== varId),
          entities: feat.entities.map((ent) => {
            if (ent.kind === 'rectangle') {
              return {
                ...ent,
                widthVar: ent.widthVar === varId ? undefined : ent.widthVar,
                heightVar: ent.heightVar === varId ? undefined : ent.heightVar,
              };
            }
            if (ent.kind === 'circle') {
              return {
                ...ent,
                radiusVar: ent.radiusVar === varId ? undefined : ent.radiusVar,
              };
            }
            if (ent.kind === 'line') {
              return {
                ...ent,
                lengthVar: ent.lengthVar === varId ? undefined : ent.lengthVar,
              };
            }
            if (ent.kind === 'polygon') {
              return {
                ...ent,
                radiusVar: ent.radiusVar === varId ? undefined : ent.radiusVar,
              };
            }
            if (ent.kind === 'ellipse') {
              return {
                ...ent,
                rxVar: ent.rxVar === varId ? undefined : ent.rxVar,
                ryVar: ent.ryVar === varId ? undefined : ent.ryVar,
              };
            }
            if (ent.kind === 'slot') {
              return {
                ...ent,
                widthVar: ent.widthVar === varId ? undefined : ent.widthVar,
              };
            }
            return ent;
          }),
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  upsertSketchDimension: (sketchId, dim) =>
    set((state) => {
      const scope: Record<string, number> = {};
      for (const gv of state.history.present.globalVariables) {
        if (!gv.error && gv.name.trim()) scope[gv.name.trim()] = gv.value;
      }

      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        const localScope = { ...scope };
        for (const sv of feat.variables) {
          if (sv.name.trim()) localScope[sv.name.trim()] = sv.value;
        }
        const cleanExpr = dim.expression.trim().replace(/^=/, '');
        const evalRes = evaluateExpression(cleanExpr, localScope);
        const isInter =
          isInterEntityDimensionKind(dim.kind) && Boolean(dim.entityBId);
        const resolvedVal =
          'value' in evalRes &&
          Number.isFinite(evalRes.value) &&
          (isInter || evalRes.value > 0)
            ? evalRes.value
            : isInter
              ? dim.value
              : Math.max(0.1, dim.value);
        const nextDim: SketchDimension = {
          ...dim,
          expression: cleanExpr || String(resolvedVal),
          value: resolvedVal,
        };

        const matchesDim = (d: SketchDimension) =>
          d.id === nextDim.id ||
          (d.entityId === nextDim.entityId &&
            (d.entityBId ?? '') === (nextDim.entityBId ?? '') &&
            (d.anchorA ?? '') === (nextDim.anchorA ?? '') &&
            (d.anchorB ?? '') === (nextDim.anchorB ?? '') &&
            d.kind === nextDim.kind);

        const existing = feat.dimensions ?? [];
        const hasDim = existing.some(matchesDim);
        const nextDimensions = hasDim
          ? existing.map((d) => (matchesDim(d) ? { ...nextDim, id: d.id } : d))
          : [...existing, nextDim];

        let nextEntities = feat.entities;
        if (isInter && nextDim.entityBId) {
          const entityA =
            nextDim.entityId === '__origin__'
              ? null
              : feat.entities.find((e) => e.id === nextDim.entityId) ?? null;
          nextEntities = feat.entities.map((ent) =>
            ent.id === nextDim.entityBId
              ? applyInterEntityDimension(entityA, ent, nextDim, resolvedVal)
              : ent,
          );
        } else {
          nextEntities = feat.entities.map((ent) =>
            ent.id === nextDim.entityId
              ? applyDimensionValueToEntity(ent, nextDim.kind, resolvedVal)
              : ent,
          );
        }

        return {
          ...feat,
          entities: nextEntities,
          dimensions: nextDimensions,
        };
      });

      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  deleteSketchDimension: (sketchId, dimId) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feat) => {
        if (feat.id !== sketchId || feat.type !== 'sketch') return feat;
        return {
          ...feat,
          dimensions: (feat.dimensions ?? []).filter((d) => d.id !== dimId),
        };
      });
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  runSketchConstraint: async (sketchId, type, entityId) => {
    const feat = get().history.present.features.find((f) => f.id === sketchId);
    if (!feat || feat.type !== 'sketch') return;
    const ent = feat.entities.find((e) => e.id === entityId);
    if (!ent || ent.kind !== 'line') return;

    const result = await newtonSketchSolver.solve(
      [
        { id: 'p1', kind: 'point', x: ent.x1, y: ent.y1, fixed: true },
        { id: 'p2', kind: 'point', x: ent.x2, y: ent.y2, fixed: false },
        { id: 'l1', kind: 'line', startId: 'p1', endId: 'p2' },
      ],
      [{ id: 'c1', type, entityIds: ['l1'] }],
    );

    const solvedP2 = result.entities.find((e) => e.id === 'p2');
    if (solvedP2 && solvedP2.kind === 'point') {
      get().updateSketchEntity(sketchId, entityId, {
        x2: Number(solvedP2.x.toFixed(3)),
        y2: Number(solvedP2.y.toFixed(3)),
      });
      set((state) => {
        const nextFeatures = state.history.present.features.map((f) =>
          f.id === sketchId && f.type === 'sketch'
            ? {
                ...f,
                appliedConstraints: [
                  ...(f.appliedConstraints ?? []),
                  {
                    id: createId('cst'),
                    type,
                    entityIds: [entityId],
                    label: type === 'horizontal' ? 'H' : 'V',
                  },
                ],
              }
            : f,
        );
        return { history: { ...state.history, present: { ...state.history.present, features: nextFeatures } } };
      });
    }
  },

  addExtrudeFromSketch: (explicitSketchId) =>
    set((state) => {
      const sketchId = resolveTargetSketchId(state, explicitSketchId);
      if (!sketchId) return state;

      const count =
        state.history.present.features.filter((f) => f.type === 'extrude')
          .length + 1;
      const extrude: ExtrudeFeature = {
        id: createId('extrude'),
        name: `Extrude ${count}`,
        type: 'extrude',
        sketchId,
        depth: 15,
        symmetric: false,
        reverseDirection: false,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, extrude),
        activeSketchId: null,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: extrude.id },
      };
    }),

  addCutFromSketch: (explicitSketchId) =>
    set((state) => {
      const sketchId = resolveTargetSketchId(state, explicitSketchId);
      if (!sketchId) return state;

      const count =
        state.history.present.features.filter((f) => f.type === 'cut').length +
        1;
      const cutFeat: CutFeature = {
        id: createId('cut'),
        name: `Cut ${count}`,
        type: 'cut',
        sketchId,
        depth: 12,
        throughAll: false,
        reverseDirection: false,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, cutFeat),
        activeSketchId: null,
        selectedSketchEntityId: null,
        selection: { kind: 'feature', featureId: cutFeat.id },
      };
    }),

  addBox: () =>
    set((state) => {
      const boxCount =
        state.history.present.features.filter((f) => f.type === 'box').length +
        1;
      const newBox: BoxFeature = {
        id: createId('feat'),
        name: `Box ${boxCount}`,
        type: 'box',
        width: 30,
        depth: 30,
        height: 20,
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        centered: false,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, newBox),
        selection: { kind: 'feature', featureId: newBox.id },
      };
    }),

  addCylinder: () =>
    set((state) => {
      const cylCount =
        state.history.present.features.filter((f) => f.type === 'cylinder')
          .length + 1;
      const newCyl: CylinderFeature = {
        id: createId('feat'),
        name: `Cylinder ${cylCount}`,
        type: 'cylinder',
        radius: 12,
        height: 30,
        axis: 'Z',
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        centered: false,
        operation: hasAnySolidProducer(state.history.present.features)
          ? 'union'
          : 'new',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, newCyl),
        selection: { kind: 'feature', featureId: newCyl.id },
      };
    }),

  addShell: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'shell').length +
        1;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const targetBodyId =
        faceSel?.bodyId ??
        (state.selection?.kind === 'body' ? state.selection.bodyId : null) ??
        state.bodies[0].id;
      const shellFeat: ShellFeature = {
        id: createId('shell'),
        name: `Shell ${count}`,
        type: 'shell',
        targetBodyId,
        thickness: 2,
        openFaceMode: faceSel ? 'faces' : 'top',
        faceIndices: faceSel ? [faceSel.faceIndex] : [],
        outward: false,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, shellFeat),
        selection: { kind: 'feature', featureId: shellFeat.id },
      };
    }),

  addDraft: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'draft').length +
        1;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const targetBodyId =
        faceSel?.bodyId ??
        (state.selection?.kind === 'body' ? state.selection.bodyId : null) ??
        state.bodies[0].id;
      const draftFeat: DraftFeature = {
        id: createId('draft'),
        name: `Draft ${count}`,
        type: 'draft',
        targetBodyId,
        angleDeg: 5,
        neutralPlane: 'XY',
        faceMode: faceSel ? 'faces' : 'vertical',
        faceIndices: faceSel ? [faceSel.faceIndex] : [],
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, draftFeat),
        selection: { kind: 'feature', featureId: draftFeat.id },
      };
    }),

  addHole: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'hole').length +
        1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'plane') {
        plane = { kind: 'origin', planeId: sel.planeId };
      } else if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const holeFeat: HoleFeature = {
        id: createId('hole'),
        name: `Hole ${count}`,
        type: 'hole',
        holeType: 'counterbore',
        plane,
        x: 0,
        y: 0,
        diameter: 8,
        depth: 15,
        throughAll: true,
        cboreDiameter: 14,
        cboreDepth: 4,
        csinkDiameter: 14,
        csinkAngleDeg: 90,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, holeFeat),
        selection: { kind: 'feature', featureId: holeFeat.id },
      };
    }),

  addLinearPattern: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'linear-pattern',
        ).length + 1;
      const targetBodyId =
        state.selection?.kind === 'body' ||
        state.selection?.kind === 'face' ||
        state.selection?.kind === 'edges'
          ? state.selection.bodyId
          : state.bodies[0].id;
      const lp: LinearPatternFeature = {
        id: createId('lpat'),
        name: `Linear Pattern ${count}`,
        type: 'linear-pattern',
        targetBodyId,
        axis1: 'X',
        count1: 3,
        spacing1: 40,
        axis2: 'Y',
        count2: 1,
        spacing2: 40,
        operation: 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          lp,
        ]),
        selection: { kind: 'feature', featureId: lp.id },
      };
    }),

  addCircularPattern: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'circular-pattern',
        ).length + 1;
      const targetBodyId =
        state.selection?.kind === 'body' ||
        state.selection?.kind === 'face' ||
        state.selection?.kind === 'edges'
          ? state.selection.bodyId
          : state.bodies[0].id;
      const cp: CircularPatternFeature = {
        id: createId('cpat'),
        name: `Circular Pattern ${count}`,
        type: 'circular-pattern',
        targetBodyId,
        axis: 'Z',
        centerX: 0,
        centerY: 0,
        centerZ: 0,
        count: 4,
        totalAngleDeg: 360,
        equalSpacing: true,
        operation: 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          cp,
        ]),
        selection: { kind: 'feature', featureId: cp.id },
      };
    }),

  addMirror: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'mirror')
          .length + 1;
      const targetBodyId =
        state.selection?.kind === 'body' ||
        state.selection?.kind === 'face' ||
        state.selection?.kind === 'edges'
          ? state.selection.bodyId
          : state.bodies[0].id;
      const mir: MirrorFeature = {
        id: createId('mirror'),
        name: `Mirror ${count}`,
        type: 'mirror',
        targetBodyId,
        mirrorPlane:
          state.selection?.kind === 'plane' ? state.selection.planeId : 'YZ',
        operation: 'new',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          mir,
        ]),
        selection: { kind: 'feature', featureId: mir.id },
      };
    }),

  addBoolean: (operation = 'union') =>
    set((state) => {
      if (state.bodies.length < 2) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'boolean')
          .length + 1;
      const boolFeat: BooleanFeature = {
        id: createId('bool'),
        name: `Boolean ${count}`,
        type: 'boolean',
        operation,
        targetBodyId: state.bodies[0].id,
        toolBodyId: state.bodies[1].id,
        keepTools: false,
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          boolFeat,
        ]),
        selection: { kind: 'feature', featureId: boolFeat.id },
      };
    }),

  addSplit: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'split')
          .length + 1;
      const targetBodyId =
        state.selection?.kind === 'body' ||
        state.selection?.kind === 'face' ||
        state.selection?.kind === 'edges'
          ? state.selection.bodyId
          : state.bodies[0].id;
      const sp: SplitFeature = {
        id: createId('split'),
        name: `Split ${count}`,
        type: 'split',
        targetBodyId,
        splitPlane:
          state.selection?.kind === 'plane' ? state.selection.planeId : 'XY',
        offsetMm: 6,
        keep: 'both',
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          sp,
        ]),
        selection: { kind: 'feature', featureId: sp.id },
      };
    }),

  addTransform: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'transform')
          .length + 1;
      const targetBodyId =
        state.selection?.kind === 'body' ||
        state.selection?.kind === 'face' ||
        state.selection?.kind === 'edges'
          ? state.selection.bodyId
          : state.bodies[0].id;
      const tr: TransformFeature = {
        id: createId('xform'),
        name: `Transform ${count}`,
        type: 'transform',
        targetBodyId,
        mode: 'translate',
        tx: 50,
        ty: 0,
        tz: 0,
        rotAxis: 'Z',
        rotAngleDeg: 45,
        scaleFactor: 1,
        copy: false,
        suppressed: false,
      };
      return {
        history: pushFeaturesHistory(state.history, [
          ...state.history.present.features,
          tr,
        ]),
        selection: { kind: 'feature', featureId: tr.id },
      };
    }),

  addRib: (sketchId) =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      const selFeatureId =
        state.selection?.kind === 'feature'
          ? state.selection.featureId
          : undefined;
      const pickedSketchId =
        sketchId ??
        sketches.find((s) => s.id === selFeatureId)?.id ??
        sketches[sketches.length - 1]?.id;
      if (!pickedSketchId) return state;

      const count =
        state.history.present.features.filter((f) => f.type === 'rib').length + 1;
      const ribFeat: RibFeature = {
        id: createId('rib'),
        name: `Rib ${count}`,
        type: 'rib',
        sketchId: pickedSketchId,
        thickness: 4,
        depth: 12,
        reverse: false,
        operation: state.bodies.length > 0 ? 'union' : 'new',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, ribFeat),
        selection: { kind: 'feature', featureId: ribFeat.id },
      };
    }),

  addMoveFace: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'move-face')
          .length + 1;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const targetBodyId =
        faceSel?.bodyId ??
        (state.selection?.kind === 'body' ? state.selection.bodyId : null) ??
        state.bodies[0].id;
      const mfFeat: MoveFaceFeature = {
        id: createId('move-face'),
        name: `Move Face ${count}`,
        type: 'move-face',
        targetBodyId,
        faceIndices: faceSel ? [faceSel.faceIndex] : [],
        distance: 5,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, mfFeat),
        selection: { kind: 'feature', featureId: mfFeat.id },
      };
    }),

  addHelix: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'helix')
          .length + 1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'plane') {
        plane = { kind: 'origin', planeId: sel.planeId };
      } else if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const helixFeat: HelixFeature = {
        id: createId('helix'),
        name: `Helix ${count}`,
        type: 'helix',
        plane,
        radius: 14,
        pitch: 8,
        height: 28,
        wireRadius: 2.2,
        leftHanded: false,
        operation: 'new',
        color: '#22d3ee',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, helixFeat),
        selection: { kind: 'feature', featureId: helixFeat.id },
      };
    }),

  addImportedBody: (importId, fileName, format) =>
    set((state) => {
      const feat: ImportedBodyFeature = {
        id: createId('import'),
        name: fileName.replace(/\.(step|stp|stl)$/i, '') || 'Imported Solid',
        type: 'import',
        importId,
        fileName,
        format,
        color: '#84cc16',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addThicken: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'thicken')
          .length + 1;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const targetBodyId =
        faceSel?.bodyId ??
        (state.selection?.kind === 'body' ? state.selection.bodyId : null) ??
        state.bodies[0].id;
      const feat: ThickenFeature = {
        id: createId('thicken'),
        name: `Thicken ${count}`,
        type: 'thicken',
        targetBodyId,
        faceIndices: faceSel ? [faceSel.faceIndex] : [0],
        thickness: 4,
        symmetric: false,
        operation: 'union',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addEnclose: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'enclose')
          .length + 1;
      const feat: EncloseFeature = {
        id: createId('enclose'),
        name: `Enclose ${count}`,
        type: 'enclose',
        bodyIds: state.bodies.map((b) => b.id),
        keepTools: false,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addBodyDraft: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'body-draft')
          .length + 1;
      const targetBodyId =
        (state.selection?.kind === 'body' || state.selection?.kind === 'face'
          ? state.selection.bodyId
          : null) ?? state.bodies[0].id;
      const feat: BodyDraftFeature = {
        id: createId('body-draft'),
        name: `Body Draft ${count}`,
        type: 'body-draft',
        targetBodyId,
        partingPlane: 'XY',
        angleDeg: 4,
        bothSides: false,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addExternalThread: () =>
    set((state) => {
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'external-thread',
        ).length + 1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'plane') {
        plane = { kind: 'origin', planeId: sel.planeId };
      } else if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const feat: ExternalThreadFeature = {
        id: createId('thread'),
        name: `External Thread ${count}`,
        type: 'external-thread',
        plane,
        majorDiameter: 16,
        pitch: 2.5,
        length: 22,
        threadDepth: 1.2,
        leftHanded: false,
        operation: 'new',
        color: '#94a3b8',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addCurvePattern: () =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      if (state.bodies.length === 0 || sketches.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'curve-pattern')
          .length + 1;
      const feat: CurvePatternFeature = {
        id: createId('curve-pat'),
        name: `Curve Pattern ${count}`,
        type: 'curve-pattern',
        targetBodyId: state.bodies[0].id,
        pathSketchId: sketches[sketches.length - 1].id,
        count: 4,
        alignToCurve: true,
        operation: 'new',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addDeletePart: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'delete-part')
          .length + 1;
      const targetBodyId =
        (state.selection?.kind === 'body' || state.selection?.kind === 'face'
          ? state.selection.bodyId
          : null) ?? state.bodies[state.bodies.length - 1].id;
      const feat: DeletePartFeature = {
        id: createId('del-part'),
        name: `Delete Part ${count}`,
        type: 'delete-part',
        targetBodyIds: [targetBodyId],
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addCompositePart: () =>
    set((state) => {
      if (state.bodies.length < 2) return state;
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'composite-part',
        ).length + 1;
      const feat: CompositePartFeature = {
        id: createId('comp-part'),
        name: `Composite Part ${count}`,
        type: 'composite-part',
        bodyIds: state.bodies.map((b) => b.id),
        closed: true,
        color: '#a855f7',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addSurface: (mode = 'offset') =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      const count =
        state.history.present.features.filter((f) => f.type === 'surface')
          .length + 1;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const feat: SurfaceFeature = {
        id: createId('surface'),
        name: `${mode.charAt(0).toUpperCase() + mode.slice(1)} Surface ${count}`,
        type: 'surface',
        mode,
        targetBodyId: faceSel?.bodyId ?? state.bodies[0]?.id,
        faceIndices: faceSel ? [faceSel.faceIndex] : [0],
        sketchIds:
          mode === 'ruled' || mode === 'boundary'
            ? sketches.slice(-2).map((s) => s.id)
            : sketches.length > 0
              ? [sketches[sketches.length - 1].id]
              : [],
        offsetMm: 5,
        thicknessMm: 0.4,
        extensionMm: 6,
        color: '#38bdf8',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addCurve3D: (mode = 'fit-spline') =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'curve-3d')
          .length + 1;
      const points: Array<[number, number, number]> =
        mode === 'routing'
          ? [
              [0, 0, 12],
              [0, 0, 32],
              [35, 0, 32],
              [35, 25, 32],
            ]
          : mode === 'bridging'
            ? [
                [-20, 0, 12],
                [-5, 18, 28],
                [15, -12, 34],
                [30, 8, 18],
              ]
            : [
                [-25, 0, 10],
                [-8, 15, 22],
                [12, 12, 30],
                [28, -8, 20],
              ];
      const feat: Curve3DFeature = {
        id: createId('curve3d'),
        name: `3D ${mode} ${count}`,
        type: 'curve-3d',
        mode,
        points,
        pipeRadius: 1.5,
        offsetMm: 5,
        tStart: 0.15,
        tEnd: 0.85,
        draftAngleDeg: 30,
        uvParam: 0.25,
        cylinderRadius: 18,
        color: '#f472b6',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addMateConnector: () =>
    set((state) => {
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'mate-connector',
        ).length + 1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'plane') {
        plane = { kind: 'origin', planeId: sel.planeId };
      } else if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const feat: MateConnectorFeature = {
        id: createId('mc'),
        name: `Mate Connector ${count}`,
        type: 'mate-connector',
        plane,
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        rotZDeg: 0,
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addQueryVariable: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const count =
        state.history.present.features.filter(
          (f) => f.type === 'query-variable',
        ).length + 1;
      const targetBodyId =
        (state.selection?.kind === 'body' || state.selection?.kind === 'face'
          ? state.selection.bodyId
          : null) ?? state.bodies[0].id;
      const feat: QueryVariableFeature = {
        id: createId('qvar'),
        name: `Query Var ${count}`,
        type: 'query-variable',
        variableName: `q_measure_${count}`,
        targetBodyId,
        metric: 'bbox-x',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addFrame: () =>
    set((state) => {
      const sketches = state.history.present.features.filter(
        (f): f is SketchFeature => f.type === 'sketch' && !f.suppressed,
      );
      if (sketches.length === 0) return state;
      const count =
        state.history.present.features.filter((f) => f.type === 'frame')
          .length + 1;
      const feat: FrameFeature = {
        id: createId('frame'),
        name: `Frame ${count}`,
        type: 'frame',
        sketchId: sketches[sketches.length - 1].id,
        profile: 'square-tube',
        width: 12,
        height: 18,
        wallThickness: 2,
        addEndCaps: true,
        addGussets: true,
        operation: 'new',
        color: '#f59e0b',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addSheetMetal: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'sheet-metal')
          .length + 1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'plane') {
        plane = { kind: 'origin', planeId: sel.planeId };
      } else if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const feat: SheetMetalFeature = {
        id: createId('sm'),
        name: `Sheet Metal ${count}`,
        type: 'sheet-metal',
        plane,
        width: 60,
        depth: 40,
        thickness: 2,
        bendRadius: 2.5,
        kFactor: 0.42,
        flangeHeight: 16,
        flangeAngleDeg: 90,
        flangeEdges: ['front', 'back'],
        addHem: false,
        cornerBreakMm: 3,
        tabWidth: 16,
        tabLength: 8,
        operation: 'new',
        color: '#94a3b8',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addSpurGear: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'spur-gear')
          .length + 1;
      const feat: SpurGearFeature = {
        id: createId('gear'),
        name: `Spur Gear ${count}`,
        type: 'spur-gear',
        plane: { kind: 'origin', planeId: 'XY' },
        moduleMm: 2,
        teeth: 18,
        pressureAngleDeg: 20,
        thickness: 8,
        boreDiameter: 8,
        operation: 'new',
        color: '#f59e0b',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addFillPattern: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'fill-pattern')
          .length + 1;
      let plane: SketchPlaneRef = { kind: 'origin', planeId: 'XY' };
      const sel = state.selection;
      if (sel?.kind === 'face') {
        const body = state.bodies.find((b) => b.id === sel.bodyId);
        const fInfo = body?.faceInfos[sel.faceIndex];
        if (fInfo?.isPlanar && fInfo.frame) {
          plane = {
            kind: 'face',
            bodyId: sel.bodyId,
            faceIndex: sel.faceIndex,
            fallbackFrame: fInfo.frame,
          };
        }
      }
      const feat: FillPatternFeature = {
        id: createId('fillpat'),
        name: `Fill Pattern ${count}`,
        type: 'fill-pattern',
        plane,
        layout: 'hex',
        boundaryWidth: 50,
        boundaryHeight: 34,
        cellDiameter: 6,
        spacing: 9,
        depth: 16,
        cellShape: 'hex',
        operation: state.bodies.length > 0 ? 'cut' : 'new',
        color: '#38bdf8',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addCustomScript: () =>
    set((state) => {
      const count =
        state.history.present.features.filter((f) => f.type === 'custom-script')
          .length + 1;
      const feat: CustomScriptFeature = {
        id: createId('custom'),
        name: `Custom Feature ${count}`,
        type: 'custom-script',
        scriptKind: 'torus',
        paramA: 18,
        paramB: 5,
        paramC: 20,
        operation: 'new',
        color: '#a855f7',
        suppressed: false,
      };
      return {
        ...appendFeatureWithRollback(state, feat),
        selection: { kind: 'feature', featureId: feat.id },
      };
    }),

  addFaceBlend: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const bodyId = state.selection?.kind === 'face' ? state.selection.bodyId : state.bodies[0].id;
      const faceIdx = state.selection?.kind === 'face' ? state.selection.faceIndex : 0;
      const count = state.history.present.features.filter((f) => f.type === 'face-blend').length + 1;
      const feat: FaceBlendFeature = {
        id: createId('fblend'),
        name: `Face Blend ${count}`,
        type: 'face-blend',
        targetBodyId: bodyId,
        faceIndicesA: [faceIdx],
        faceIndicesB: [],
        radius: 2,
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addWrap: () =>
    set((state) => {
      const sketches = state.history.present.features.filter((f): f is SketchFeature => f.type === 'sketch' && !f.suppressed);
      if (sketches.length === 0) return state;
      const count = state.history.present.features.filter((f) => f.type === 'wrap').length + 1;
      const feat: WrapFeature = {
        id: createId('wrap'),
        name: `Wrap ${count}`,
        type: 'wrap',
        sketchId: sketches[sketches.length - 1].id,
        targetBodyId: state.bodies[0]?.id ?? '',
        cylinderRadius: 18,
        thickness: 2.5,
        operation: state.bodies.length > 0 ? 'union' : 'new',
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addDecal: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const bodyId = state.selection?.kind === 'face' ? state.selection.bodyId : state.bodies[0].id;
      const faceIdx = state.selection?.kind === 'face' ? state.selection.faceIndex : 0;
      const count = state.history.present.features.filter((f) => f.type === 'decal').length + 1;
      const feat: DecalFeature = {
        id: createId('decal'),
        name: `Decal ${count}`,
        type: 'decal',
        targetBodyId: bodyId,
        faceIndex: faceIdx,
        label: `PART-${count}`,
        width: 24,
        height: 12,
        rotationDeg: 0,
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addModifyFillet: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const edgeSel = state.selection?.kind === 'edges' ? state.selection : null;
      const count = state.history.present.features.filter((f) => f.type === 'modify-fillet').length + 1;
      const feat: ModifyFilletFeature = {
        id: createId('mfillet'),
        name: `Modify Fillet ${count}`,
        type: 'modify-fillet',
        targetBodyId: edgeSel?.bodyId ?? state.bodies[0].id,
        edgeIndices: edgeSel?.edgeIndices ?? [],
        newRadius: 2.5,
        removeFillet: false,
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addDeleteFace: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const count = state.history.present.features.filter((f) => f.type === 'delete-face').length + 1;
      const feat: DeleteFaceFeature = {
        id: createId('dface'),
        name: `Delete Face ${count}`,
        type: 'delete-face',
        targetBodyId: faceSel?.bodyId ?? state.bodies[0].id,
        faceIndices: faceSel ? [faceSel.faceIndex] : [0],
        heal: true,
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addReplaceFace: () =>
    set((state) => {
      if (state.bodies.length === 0) return state;
      const faceSel = state.selection?.kind === 'face' ? state.selection : null;
      const count = state.history.present.features.filter((f) => f.type === 'replace-face').length + 1;
      const feat: ReplaceFaceFeature = {
        id: createId('rface'),
        name: `Replace Face ${count}`,
        type: 'replace-face',
        targetBodyId: faceSel?.bodyId ?? state.bodies[0].id,
        faceIndex: faceSel?.faceIndex ?? 0,
        planeId: 'XY',
        offsetMm: 10,
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addDerived: () =>
    set((state) => {
      const count = state.history.present.features.filter((f) => f.type === 'derived').length + 1;
      const feat: DerivedFeature = {
        id: createId('derived'),
        name: `Derived Part ${count}`,
        type: 'derived',
        sourcePartId: 'lib-shaft',
        scale: 1,
        offsetX: 40,
        offsetY: 0,
        offsetZ: 0,
        operation: 'new',
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  addTagProfile: () =>
    set((state) => {
      const sketches = state.history.present.features.filter((f): f is SketchFeature => f.type === 'sketch' && !f.suppressed);
      if (sketches.length === 0) return state;
      const count = state.history.present.features.filter((f) => f.type === 'tag-profile').length + 1;
      const feat: TagProfileFeature = {
        id: createId('tagp'),
        name: `Tag Profile ${count}`,
        type: 'tag-profile',
        sketchId: sketches[sketches.length - 1].id,
        standard: 'ISO 10799',
        profileName: 'SHS 40x40x3',
        material: 'S355 Steel',
        suppressed: false,
      };
      return { ...appendFeatureWithRollback(state, feat), selection: { kind: 'feature', featureId: feat.id } };
    }),

  updateFeature: (id, patch, options = { recordHistory: true }) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feature) => {
        if (feature.id !== id) return feature;
        return { ...feature, ...patch } as FeatureNode;
      });
      return {
        history: options.recordHistory
          ? pushFeaturesHistory(state.history, nextFeatures)
          : {
              ...state.history,
              present: { ...state.history.present, features: nextFeatures },
            },
      };
    }),

  snapshotForUndo: () =>
    set((state) => ({
      history: pushHistory(state.history, state.history.present),
    })),

  deleteFeature: (id) =>
    set((state) => {
      const nextFeatures = state.history.present.features.filter(
        (f) => f.id !== id,
      );
      const nextSelection =
        state.selection?.kind === 'feature' && state.selection.featureId === id
          ? null
          : state.selection;
      const nextActiveSketchId =
        state.activeSketchId === id ? null : state.activeSketchId;
      const nextPickId =
        state.pickingEdgesForFeatureId === id
          ? null
          : state.pickingEdgesForFeatureId;
      const nextFacePickId =
        state.pickingFacesForFeatureId === id
          ? null
          : state.pickingFacesForFeatureId;
      let nextRollback = state.rollbackAfterFeatureId;
      if (nextRollback === id) {
        const oldIdx = state.history.present.features.findIndex(
          (f) => f.id === id,
        );
        nextRollback =
          oldIdx > 0 ? state.history.present.features[oldIdx - 1].id : null;
      }
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
        selection: nextSelection,
        activeSketchId: nextActiveSketchId,
        pickingEdgesForFeatureId: nextPickId,
        pickingFacesForFeatureId: nextFacePickId,
        rollbackAfterFeatureId: nextRollback,
      };
    }),

  toggleSuppressFeature: (id) =>
    set((state) => {
      const nextFeatures = state.history.present.features.map((feature) =>
        feature.id === id
          ? { ...feature, suppressed: !feature.suppressed }
          : feature,
      );
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  moveFeature: (id, direction) =>
    set((state) => {
      const idx = state.history.present.features.findIndex((f) => f.id === id);
      if (idx === -1) return state;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (
        targetIdx < 0 ||
        targetIdx >= state.history.present.features.length
      ) {
        return state;
      }
      const nextFeatures = [...state.history.present.features];
      const [item] = nextFeatures.splice(idx, 1);
      nextFeatures.splice(targetIdx, 0, item);
      return {
        history: pushFeaturesHistory(state.history, nextFeatures),
      };
    }),

  undo: () =>
    set((state) => {
      if (state.history.past.length === 0) return state;
      const previous = state.history.past[state.history.past.length - 1];
      const newPast = state.history.past.slice(0, -1);
      const activeStillExists =
        state.activeSketchId !== null &&
        previous.features.some(
          (f) => f.id === state.activeSketchId && f.type === 'sketch',
        );
      return {
        history: {
          past: newPast,
          present: previous,
          future: [state.history.present, ...state.history.future],
        },
        activeSketchId: activeStillExists ? state.activeSketchId : null,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.history.future.length === 0) return state;
      const next = state.history.future[0];
      const newFuture = state.history.future.slice(1);
      const activeStillExists =
        state.activeSketchId !== null &&
        next.features.some(
          (f) => f.id === state.activeSketchId && f.type === 'sketch',
        );
      return {
        history: {
          past: [...state.history.past, state.history.present],
          present: next,
          future: newFuture,
        },
        activeSketchId: activeStillExists ? state.activeSketchId : null,
      };
    }),

  setKernelStatus: (kernelStatus, kernelError = null) =>
    set({ kernelStatus, kernelError }),

  setRegenerationResult: ({
    bodies,
    resolvedSketchFrames,
    constructionPlanes,
    durationMs,
    warnings,
  }) =>
    set((state) => {
      const currentTab = state.workspaceTabs.find(
        (t) => t.id === state.activeTabId,
      );
      const activePartId =
        currentTab?.kind === 'part-studio' ? currentTab.id : 'part-studio-1';
      const nextCache: Record<string, SerializedBodyMesh[]> = {
        ...state.partStudioMeshesById,
        [activePartId]: bodies,
      };
      const solved = solveAssemblyForState(
        state.assembly,
        bodies,
        state.libraryMeshes,
        nextCache,
        activePartId,
      );
      return {
        bodies,
        partStudioMeshesById: nextCache,
        resolvedSketchFrames,
        constructionPlanes: constructionPlanes ?? state.constructionPlanes,
        lastRegenMs: durationMs,
        warnings,
        kernelStatus: 'ready',
        kernelError: null,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
      };
    }),

  setExportingFormat: (exportingFormat) => set({ exportingFormat }),

  loadDemoPreset: (presetId) =>
    set((state) => {
      const preset = DEMO_PRESETS.find((p) => p.id === presetId);
      if (!preset) return state;

      const nextFeatures = structuredClone(preset.features);
      const nextVars = structuredClone(preset.globalVariables);
      const nextAssembly = preset.assembly
        ? structuredClone(preset.assembly)
        : state.assembly;
      const solved = solveAssemblyForState(
        nextAssembly,
        state.bodies,
        state.libraryMeshes,
      );

      return {
        studioMode: preset.studioMode,
        history: pushHistory(state.history, {
          features: nextFeatures,
          globalVariables: nextVars,
        }),
        selection: nextFeatures[0]
          ? { kind: 'feature', featureId: nextFeatures[0].id }
          : null,
        activeSketchId: null,
        pickingSketchPlane: false,
        pickingEdgesForFeatureId: null,
        pickingFacesForFeatureId: null,
        rollbackAfterFeatureId: null,
        interferencePairs: [],
        assembly: nextAssembly,
        solvedAssemblyTransforms: solved.transforms,
        mateDiagnostics: solved.diagnostics,
        assemblySelection: nextAssembly.instances[0]
          ? { kind: 'instance', instanceId: nextAssembly.instances[0].id }
          : null,
        cameraCommand: {
          preset: 'iso',
          nonce: state.cameraCommand.nonce + 1,
        },
      };
    }),
}));
